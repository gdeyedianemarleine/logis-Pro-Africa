import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {DatabaseSync} from 'node:sqlite'
import {createJobs} from './jobs.mjs'
import {landWatches} from './land-watch.mjs'
// Vraies réponses Sentinel-2 enregistrées à Akouédo (fixtures/terre).
const real=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/terre/akouedo.json.gz',import.meta.url)))),W=globalThis.landWatch
const answer=log=>async q=>{log?.push(q);const key=Object.keys(real).find(k=>q.what==='clear'?k.startsWith('what=clear')&&k.includes('year='+q.year+'&'):k.startsWith('what=scene')&&k.includes('id='+q.id)&&k.endsWith('bands=1'));return key?real[key]:{scene:null}}
const plot={id:7,designation:'Akouédo',lat:5.370201,lon:-3.940185}

test('comparaison · deux vraies images de la même saison, surface mesurée et limites dites',async()=>{
  const log=[],r=await W.check(answer(log),plot,{today:'2026-01-30',since:2017})
  assert.deepEqual([r.before,r.after],['2017-12-01','2026-01-28']);assert.ok(r.area>7000&&r.area<8000&&r.changed>=0&&r.changed<=r.area&&r.seen>.6);assert.equal(r.season,1);assert.equal(r.real,false)
  // La source ne reçoit que la position, l’étendue et des dates : ni nom, ni contour.
  assert.ok(log.every(q=>Object.keys(q).every(k=>['what','lat','lon','size','year','near','id','bands'].includes(k))))
  const same=await W.check(answer(),plot,{today:'2026-01-30',since:2017,last:r.ids[1]});assert.equal(same.same,true)
  assert.match((await W.check(async()=>({scene:null}),plot,{today:'2026-01-30'})).wait,/Aucune image/);await assert.rejects(W.check(answer(),{id:1},{today:'2026-01-30'}),/sans contour/)
  const watch={id:3,parcelle:7,seuil:100},high=W.ops(watch,{...r,changed:5000},'2026-01-30'),low=W.ops(watch,{...r,changed:50},'2026-01-30');assert.equal(high.length,2);assert.equal(low.length,1);assert.equal(high[1].cells.etat,'À vérifier');assert.match(high[1].cells.note,/à vérifier sur place/)
  landSheets.clean('constats',high[1].cells);landSheets.clean('surveillances',high[0].cells);assert.deepEqual(W.ops(watch,{wait:'Voile'},'2026-01-30'),[{op:'set',id:3,cells:{passage:'2026-01-30',bilan:'Voile'}}])
})
test('passages · une fois par période, reprise après erreur, arrêt respecté',async()=>{
  const db=new DatabaseSync(':memory:');let clock=Date.parse('2026-01-30T10:00:00Z'),broken=false,reads=0
  const rows=[{id:7,sheet:'parcelles',cells:{designation:'A',lat:plot.lat,lon:plot.lon}},{id:8,sheet:'surveillances',cells:{parcelle:7,frequence:'Chaque semaine',seuil:100,depuis:2017,active:true}}],jobs=createJobs(db,{now:()=>clock}),reply=answer()
  const w=landWatches({list:()=>rows,jobs,agencyId:1,now:()=>new Date(clock),earth:{read:q=>{reads++;if(broken)throw Error('panne');return reply(Object.fromEntries(q))}},batch:(ops,key,user)=>{assert.equal(user.role,'foncier');assert.match(key,/^[a-zA-Z0-9-]{8,80}$/);for(const o of ops)if(o.op==='set')Object.assign(rows.find(r=>r.id===o.id).cells,o.cells);else rows.push({id:100+rows.length,sheet:o.sheet,cells:o.cells})}})
  const pass=()=>{w.sync();return jobs.run({veille:w.follow})}
  await pass();assert.equal(rows[1].cells.passage,'2026-01-30');const first=reads;assert.ok(first>0);await pass();assert.equal(reads,first)
  // Huit jours plus tard, même image : aucun second constat.
  const n=rows.length;clock+=8*864e5;await pass();assert.ok(reads>first);assert.equal(rows.length,n);assert.match(rows[1].cells.bilan,/Pas de nouvelle image/)
  broken=true;clock+=8*864e5;await pass();assert.equal(jobs.list()[0].tries,1);broken=false;clock+=120000;await pass();assert.equal(jobs.list()[0].tries,0)
  rows[1].cells.active=false;clock+=9*864e5;const before=reads;await pass();assert.equal(reads,before);assert.equal(jobs.list().length,0)
})
