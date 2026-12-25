// Badges de pointage : signature, jour, remplacement, lecteur, position et sauvegarde.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {open} from './fixtures/agence-essai.mjs'
import {landBadges} from './land-badges.mjs'

test('un badge ne vaut que son jour, sa personne et son agence',()=>{
  const make=(agencyId,db=new DatabaseSync(':memory:'))=>{db.exec('CREATE TABLE IF NOT EXISTS audit(action,kind,id,actor)');let at=Date.parse('2026-03-10T07:55:00Z'),n=100;const rows=[{id:1,sheet:'personnel',cells:{nom:'Ali Essai',actif:true}},{id:2,sheet:'personnel',cells:{nom:'Chef',compte:'chef',actif:true}}]
    const apply=ops=>({rows:ops.map(o=>{if(o.op==='add'){const r={id:++n,sheet:o.sheet,cells:o.cells};rows.push(r);return r}const r=rows.find(x=>x.id===o.id);Object.assign(r.cells,o.cells);return r})})
    return {rows,go:iso=>{at=Date.parse(iso)},b:landBadges(db,{list:()=>rows,transaction:f=>f(),apply,agencyId,clock:()=>at,secrets:{seal:(u,v)=>v,open:(u,v)=>v}})}}
  const x=make(1),boss={id:1,login:'dir',name:'Direction',role:'manager'},chef={id:2,login:'chef',name:'Chef',role:'agent'}
  const [a,b]=x.b.cards({people:[1],from:'2026-03-10',days:2},boss).cards[0].days;assert.throws(()=>x.b.cards({people:[1],from:'2026-03-10',days:1},chef),/direction/)
  const read=(token,way='arrivee',more={})=>x.b.scan({token,way,...more},chef)
  assert.throws(()=>read(b.token),/11\/03\/2026 seulement/);assert.throws(()=>read(a.token.replace('.1.2026','.2.2026')),/non reconnu/);assert.throws(()=>read(a.token.replace('20260310','20260311')),/non reconnu/);assert.throws(()=>read('https://exemple.ci'),/pas un badge/);assert.throws(()=>make(2).b.scan({token:a.token,way:'arrivee'},chef),/non reconnu/)
  assert.throws(()=>read(a.token,'depart'),/Aucune arrivée/)
  // Sans accord, la position envoyée n’est pas gardée.
  assert.equal(read(a.token,'arrivee',{lat:5.3,lon:-4}).located,false);assert.equal(x.rows.at(-1).cells.arrivee,'07:55');assert.equal(x.rows.at(-1).cells.lat,undefined);assert.throws(()=>read(a.token),/déjà pointé/)
  x.go('2026-03-10T17:05:00Z');assert.equal(read(a.token,'depart',{accord:true,lat:5.31,lon:-4.01,precision:9}).hour,'17:05');const c=x.rows.at(-1).cells;assert.deepEqual([c.depart,c.latfin,c.lonfin,c.precisionfin],['17:05',5.31,-4.01,9])
  x.go('2026-03-11T07:50:00Z');assert.throws(()=>read(a.token),/10\/03\/2026 seulement/);assert.equal(read(b.token).ok,true);assert.equal(x.b.overview(chef).scans.length,3)
  // Badge remplacé, badge de la personne qui lit, personne inactive.
  x.go('2026-03-10T18:00:00Z');x.b.renew({person:1},boss);assert.throws(()=>read(a.token),/remplacé/)
  const own=x.b.overview(chef).mine;assert.equal(own.name,'Chef');assert.throws(()=>read(own.token),/Une autre personne/)
  const next=x.b.cards({people:[1],from:'2026-03-10',days:1},boss).cards[0].days[0].token;x.rows[0].cells.actif=null;assert.throws(()=>read(next),/plus active/)
})
test('route : droits, écriture au registre, remplacement gardé après restauration',async t=>{
  const {boss,staff,add}=await open(t),ali=await add(boss,'personnel',{nom:'Ali Essai',actif:true}),from=new Date().toISOString().slice(0,10)
  assert.equal((await staff('land-badges',{action:'cards',people:[ali],from,days:1})).status,403)
  const cards=async()=>(await boss('land-badges',{action:'cards',people:[ali],from,days:1})).data.cards[0].days[0].token,old=await cards(),done=await staff('land-badges',{action:'scan',token:old,way:'arrivee'});assert.equal(done.status,200,JSON.stringify(done.data))
  assert.equal((await boss('land-badges')).data.scans[0].by,'Agent Essai');const copy=(await boss('backup/export')).data
  await boss('land-badges',{action:'renew',person:ali});const back=await boss('backup/restore',{mode:'replace',snapshot:copy});assert.equal(back.status,200);assert.equal((await staff('land-badges',{action:'scan',token:old,way:'depart'})).status,409);assert.equal((await staff('land-badges',{action:'scan',token:await cards(),way:'depart'})).status,200)
})
