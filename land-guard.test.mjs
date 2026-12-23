// Double visa et journal en chaîne : chaque contournement connu a son essai.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {auditChain,verifyExport} from './audit-chain.mjs'
const {application}=await import('./server.mjs')

export async function open(t,path=':memory:'){
  const app=await application(path)
  const http=createServer((q,r)=>app.respond(q,r).catch(e=>{if(!e.status)console.error(e);r.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))}))
  http.listen(0,'127.0.0.1');await once(http,'listening')
  const stop=()=>{http.closeAllConnections();http.close();app.close()};t.after(()=>{try{stop()}catch{}})
  const base='http://127.0.0.1:'+http.address().port+'/api/'
  const agent=()=>{let cookie='';return async(p,body,method=body?'POST':'GET',more={})=>{
    const r=await fetch(base+p,{method,headers:{cookie,'User-Agent':'Mozilla/5.0 (Windows NT 10.0) Chrome/130',...(body?{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()}:{}),...more},body:body?JSON.stringify(body):undefined})
    const c=r.headers.get('set-cookie');if(c)cookie=c.split(';')[0];return {status:r.status,data:await r.json().catch(()=>({})),headers:r.headers}}}
  const boss=agent(),root=agent(),staff=agent()
  await boss('auth/login',{login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026',space:'land'})
  await root('auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026',space:'land'})
  await root('admin/users',{login:'terrain',name:'Agent Essai',role:'foncier',agencyId:1,password:'MotDePasse!2026'})
  await staff('auth/login',{login:'terrain',password:'MotDePasse!2026',space:'land'})
  const add=async(call,sheet,cells)=>{const r=await call('land-rows',{ops:[{op:'add',sheet,cells}]});assert.equal(r.status,200,JSON.stringify(r.data));return r.data.rows[0].id}
  return {boss,root,staff,agent,add,stop,base}
}
const visa=(call,body)=>call('land-visa',body)

test('double visa : suppression et émission passent par une seconde personne, sur toutes les routes',async t=>{
  const {boss,root,staff,add}=await open(t)
  const plot=await add(staff,'parcelles',{designation:'Terrain visa'}),plan=await add(staff,'plans',{titre:'Plan visa',etat:'Brouillon'}),bill=await add(boss,'factures',{reference:'FA-VISA',type:'Facture',ht:100000,etat:'Brouillon'})
  assert.equal((await visa(staff,{action:'rule',rule:'delete',active:true})).status,403)
  for(const rule of ['delete','issue'])assert.equal((await visa(boss,{action:'rule',rule,active:true})).status,200)
  // Refus direct, même pour la direction.
  for(const who of [staff,boss,root])assert.equal((await who('land-rows',{ops:[{op:'del',id:plot}]})).status,428)
  assert.equal((await staff('land-rows',{ops:[{op:'set',id:plan,cells:{etat:'Validé'}}]})).status,428)
  assert.equal((await staff('land-rows',{ops:[{op:'set',id:plan,cells:{etat:'valide'}}]})).status,428,'variante d’écriture')
  assert.equal((await staff('land-rows',{ops:[{op:'add',sheet:'plans',cells:{titre:'Direct',etat:'Validé'}}]})).status,428,'création déjà émise')
  // Clé d’API en écriture : même règle.
  const key=(await boss('open',{action:'key',label:'Essai',scope:['plans'],days:7,writable:true})).data.secret
  assert.equal((await staff('v1/plans',{lignes:[{titre:'API',etat:'Validé'}]},'POST',{Authorization:'Bearer '+key})).status,428)
  // Demande, puis accord : ni par l’auteur, ni par un agent, ni deux fois.
  assert.equal((await visa(staff,{action:'ask',ops:[{op:'set',id:plan,cells:{etat:'Validé'}}]})).status,422,'motif requis')
  const ask=(await visa(staff,{action:'ask',reason:'Plan relu',ops:[{op:'set',id:plan,cells:{etat:'Validé'}}]})).data.id;assert.ok(ask)
  assert.equal((await visa(staff,{action:'approve',id:ask})).status,403)
  const seen=(await visa(boss)).data.visas.find(v=>v.id===ask);assert.equal(seen.detail[0].cells[0].apres,'Validé');assert.equal((await boss('state')).data.landGuard.waiting,1)
  assert.equal((await visa(boss,{action:'approve',id:ask})).status,200);assert.equal((await visa(boss,{action:'approve',id:ask})).status,409)
  assert.equal((await boss('land-rows')).data.find(r=>r.id===plan).cells.etat,'Validé')
  // Demande de la direction : l’auteur ne l’accorde pas lui-même.
  const own=(await visa(boss,{action:'ask',reason:'Facture prête',ops:[{op:'set',id:bill,cells:{etat:'Émise'}}]})).data.id
  assert.equal((await visa(boss,{action:'approve',id:own})).status,403)
  // Contenu changé après la demande : l’accord ne vaut plus.
  assert.equal((await boss('land-rows',{ops:[{op:'set',id:bill,cells:{ht:900000}}]})).status,200)
  assert.equal((await visa(root,{action:'approve',id:own})).status,409);assert.equal((await boss('land-rows')).data.find(r=>r.id===bill).cells.etat,'Brouillon')
  const again=(await visa(boss,{action:'ask',reason:'Facture prête',ops:[{op:'set',id:bill,cells:{etat:'Émise'}}]})).data.id;assert.equal((await visa(root,{action:'approve',id:again})).status,200)
  // Modifier une pièce émise, y compris en repassant par Brouillon dans le même envoi.
  assert.equal((await boss('land-rows',{ops:[{op:'set',id:bill,cells:{ht:1}}]})).status,428)
  assert.equal((await boss('land-rows',{ops:[{op:'set',id:bill,cells:{etat:'Brouillon'}},{op:'set',id:bill,cells:{ht:1}},{op:'set',id:bill,cells:{etat:'Émise'}}]})).status,428)
  assert.equal((await boss('land-rows',{ops:[{op:'set',id:bill,cells:{note:'Relance faite'}}]})).status,200)
  // Une demande impossible est refusée tout de suite ; un essai à blanc n’écrit rien.
  assert.equal((await visa(staff,{action:'ask',reason:'Essai',ops:[{op:'del',id:plan}]})).status,409)
  const drop=(await visa(staff,{action:'ask',reason:'Doublon',ops:[{op:'del',id:plot}]})).data.id
  assert.ok((await boss('land-rows')).data.some(r=>r.id===plot));assert.equal((await visa(boss,{action:'refuse',id:drop,note:'À garder'})).status,200)
  assert.ok((await boss('land-rows')).data.some(r=>r.id===plot))
  // Fiches communes : contacts, lots et lotissements suivent la même règle.
  const person=(await boss('contacts',{name:'Contact visa',role:'Prospect',phone:'0700000000'})).data.id
  assert.equal((await boss('contacts/'+person,null,'DELETE')).status,428)
  const p=(await visa(boss,{action:'ask',kind:'contacts',id:person,reason:'Doublon'})).data.id;assert.equal((await visa(root,{action:'approve',id:p})).status,200);assert.equal((await boss('contacts/'+person)).status,404)
  // La règle elle-même ne se retire pas seul.
  assert.equal((await visa(boss,{action:'rule',rule:'delete',active:false})).data.asked,true)
  assert.equal((await boss('land-rows',{ops:[{op:'del',id:plot}]})).status,428)
  const off=(await visa(root)).data.visas.find(v=>v.target==='rules'&&v.state==='attente');assert.equal((await visa(root,{action:'approve',id:off.id})).status,200)
  assert.equal((await boss('land-rows',{ops:[{op:'del',id:plot}]})).status,200)
})

test('une sauvegarde ne permet pas d’alléger la règle, et une ancienne sauvegarde reste acceptée',async t=>{
  const {boss,root}=await open(t),before=(await root('backup/export')).data
  assert.equal((await visa(boss,{action:'rule',rule:'issue',active:true})).status,200)
  const r=await root('backup/restore',{mode:'replace',snapshot:before});assert.equal(r.status,200,JSON.stringify(r.data))
  assert.equal((await visa(boss)).data.rules.issue,true)
  assert.equal((await root('backup/export')).data.data.guardRules.find(x=>x.rule==='issue').active,1)
})

test('journal : consultations, appareil, export vérifiable et altérations détectées',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'logis-journal-'));t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const path=join(dir,'essai.sqlite'),{boss,staff,add,stop}=await open(t,path),plot=await add(staff,'parcelles',{designation:'Terrain journal'})
  const lines=async()=>(await boss('open',{action:'audit-export'})).data
  await staff('land-exports',{view:plot});assert.ok(!(await lines()).lignes.some(l=>l.action==='read'&&l.id===String(plot)),'trace choisie par la direction')
  assert.equal((await visa(boss,{action:'rule',rule:'trace',active:true})).status,200);assert.equal((await staff('land-exports',{view:plot})).status,200);assert.equal((await staff('land-exports',{view:999999})).status,404)
  const out=await lines(),read=out.lignes.find(l=>l.action==='read'&&l.id===String(plot));assert.equal(read.actor,'terrain');assert.match(read.device,/Windows · Chrome/)
  assert.equal(out.controle.ok,true);assert.equal(verifyExport(out.lignes),true);out.lignes[3].actor='autre';assert.equal(verifyExport(out.lignes),false)
  assert.equal((await staff('open',{action:'audit-verify'})).status,403)
  stop()
  // Altérations faites directement dans le fichier de la base.
  const tamper=(sql,kind)=>{const db=new DatabaseSync(path);db.exec('SAVEPOINT s');db.exec(sql);const c=auditChain(db).verify();db.exec('ROLLBACK TO s');db.close();assert.equal(c.ok,false,sql);assert.ok(c.faults.some(f=>f.kind===kind),sql+' '+JSON.stringify(c.faults[0]))}
  tamper("UPDATE audit SET actor='x' WHERE seq=5",'modifiee');tamper('DELETE FROM audit WHERE seq=5','retiree')
  tamper("INSERT INTO audit(action,kind,id,actor) VALUES('update','x','1','y')",'ajoutee')
  tamper('DELETE FROM audit WHERE seq>(SELECT max(seq)-2 FROM audit);DELETE FROM audit_chain WHERE n>(SELECT max(n)-2 FROM audit_chain)','tronquee')
  tamper("UPDATE audit_chain SET device='autre' WHERE n=4",'modifiee')
  const db=new DatabaseSync(path),c=auditChain(db);assert.equal(c.verify().ok,true);assert.equal(c.holds(out.controle.head),true);assert.equal(c.holds('0'.repeat(64)),false);db.close()
})
