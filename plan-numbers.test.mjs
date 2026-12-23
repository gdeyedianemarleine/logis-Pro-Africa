import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {planNumbers,attachPlans,restorePlans,place} from './plan-numbers.mjs'
import {landSheets} from './land-sheets.mjs'
import {application} from './server.mjs'

const boss={id:1,name:'Direction',login:'chef',role:'manager'}
function base(){
  const db=new DatabaseSync(':memory:')
  db.exec("CREATE TABLE records(kind TEXT,id TEXT,data TEXT,PRIMARY KEY(kind,id));CREATE TABLE counters(kind TEXT PRIMARY KEY,n INTEGER);INSERT INTO counters VALUES('landRows',0);CREATE TABLE audit(action,kind,id,actor);CREATE TABLE idempotency_keys(kind,token,payload,recordId)")
  const list=k=>db.prepare('SELECT data FROM records WHERE kind=?').all(k).map(r=>JSON.parse(r.data)),land=landSheets(db,list);let n=0
  return {db,land,send:(ops,user=boss)=>land.batch(ops,'essai-plan-'+(++n),user).rows}
}
const year=new Date().getUTCFullYear()

test('numéro attribué à la validation, version suivante, suite sans trou et non réutilisable',()=>{
  const {db,land,send}=base(),[plot]=send([{op:'add',sheet:'parcelles',cells:{designation:'P',commune:'Cocody'}}])
  const [draft]=send([{op:'add',sheet:'plans',cells:{titre:'Brouillon',parcelle:plot.id,etat:'Brouillon'}}]);assert.equal(draft.cells.emission,undefined)
  assert.throws(()=>send([{op:'add',sheet:'plans',cells:{titre:'Faux',emission:'CAB-1'}}]),/Colonne inconnue/)
  assert.throws(()=>send([{op:'set',id:draft.id,cells:{emission:'CAB-1'}}]),/Colonne inconnue/)
  const [one]=send([{op:'set',id:draft.id,cells:{etat:'Validé'}}]);assert.equal(one.cells.emission,`CAB-${year}-ABJ-00001-V1`)
  const [two]=send([{op:'add',sheet:'plans',cells:{titre:'Autre',etat:'Validé'}}]);assert.equal(two.cells.emission,`CAB-${year}-CIV-00002-V1`)
  const [v2]=send([{op:'add',sheet:'plans',cells:{titre:'Corrigé',parcelle:plot.id,remplace:one.id,version:9,etat:'Validé'}}]);assert.equal(v2.cells.emission,`CAB-${year}-ABJ-00001-V2`);assert.equal(v2.cells.version,2)
  send([{op:'set',id:one.id,cells:{etat:'Remplacé'}}])
  let r=land.numbers.audit();assert.deepEqual([r.ok,r.last,r.count],[true,2,3])
  assert.throws(()=>send([{op:'del',id:two.id}]),/verrouillée/)
  assert.throws(()=>land.numbers.setPrefix('XYZ',{role:'agent'}),/direction/);assert.throws(()=>land.numbers.setPrefix('é',boss),/Préfixe/)
  land.numbers.setPrefix('geo1',boss);assert.match(send([{op:'add',sheet:'plans',cells:{titre:'Z',etat:'Validé'}}])[0].cells.emission,/^GEO1-.*-00003-V1$/)
  // Modification directe en base : signalée.
  const row=JSON.parse(db.prepare('SELECT data FROM records WHERE id=?').get(String(two.id)).data);row.cells.titre='Falsifié';db.prepare('UPDATE records SET data=? WHERE id=?').run(JSON.stringify(row),String(two.id))
  r=land.numbers.audit();assert.equal(r.ok,false);assert.match(r.problems[0].what,/modifié depuis/)
  db.exec('DELETE FROM plan_numbers WHERE id=2');assert.ok(land.numbers.audit().problems.some(p=>/incomplet/.test(p.what)));assert.ok(land.numbers.audit().problems.some(p=>/manquant/.test(p.what)))
})
test('sauvegarde : numéros conservés, compteur jamais reculé, copie altérée refusée',()=>{
  const a=base();a.send([1,2].map(i=>({op:'add',sheet:'plans',cells:{titre:'P'+i,etat:'Validé'}})))
  const data={};attachPlans(a.db,data);a.send([{op:'add',sheet:'plans',cells:{titre:'P3',etat:'Validé'}}])
  restorePlans(a.db,data.planNumbers);assert.equal(a.land.numbers.audit().last,3)
  const b=base();restorePlans(b.db,undefined);restorePlans(b.db,data.planNumbers);assert.equal(b.land.numbers.audit().count,2)
  assert.match(b.send([{op:'add',sheet:'plans',cells:{titre:'N',etat:'Validé'}}])[0].cells.emission,/-00003-V1$/)
  const bad=structuredClone(data.planNumbers);bad.rows[0].author='Autre';assert.throws(()=>restorePlans(base().db,bad),/incohérent/)
})
test('code du lieu',()=>{assert.deepEqual(['Port-Bouët','Bouaké','San-Pédro',undefined].map(place),['ABJ','BOU','SAN','CIV'])})
test('serveur · contrôle d’intégrité et droits',async t=>{
  const app=await application(':memory:'),server=createServer((q,r)=>app.respond(q,r).catch(e=>r.writeHead(e.status||500).end(JSON.stringify({error:e.message}))))
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));t.after(()=>{server.close();app.close()})
  const url='http://127.0.0.1:'+server.address().port+'/api/',login=await fetch(url+'auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({login:'admin',password:'ImmoVia!2026',code:'IMMO-DEMO-2026'})}),cookie=login.headers.get('set-cookie').split(';')[0]
  const get=async(path,body)=>{const r=await fetch(url+path,{method:body?'POST':'GET',headers:{cookie,'Content-Type':'application/json'},body:body&&JSON.stringify(body)});return [r.status,await r.json()]}
  assert.equal((await fetch(url+'land-plans')).status,401)
  const [s,r]=await get('land-plans');assert.equal(s,200);assert.equal(r.ok,true);assert.ok(r.older>=1)
  assert.equal((await get('land-plans',{prefix:'KFG'}))[1].prefix,'KFG');assert.equal((await get('land-plans',{prefix:'../'}))[0],422)
})
