import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'node:http'
import {application} from './server.mjs'
import {seed} from './seed.mjs'
await import('./public/land-core.js')
await import('./public/land-schema.js')
const {landCore:core,landSheets:land}=globalThis
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<=e,a+' ≠ '+b)

async function agency(t){
  const app=await application(':memory:')
  const server=createServer((req,res)=>app.respond(req,res).catch(err=>{
    res.statusCode=err.status||500
    res.end(JSON.stringify({error:err.message}))
  }))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>{server.close();app.close()})
  const url='http://127.0.0.1:'+server.address().port+'/api/'
  const connect=async body=>{
    const r=await fetch(url+'auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    const cookie=r.headers.get('set-cookie').split(';')[0]
    return async(path,data,{method=data?'POST':'GET',status=200,key}={})=>{
      const r=await fetch(url+path,{method,headers:{cookie,'Content-Type':'application/json',...(key?{'Idempotency-Key':key}:{})},body:data&&JSON.stringify(data)})
      const value=await r.json()
      assert.equal(r.status,status,path+' '+value.error)
      return value
    }
  }
  const admin=await connect({login:'admin',password:'ImmoVia!2026',code:'IMMO-DEMO-2026'})
  let n=0
  const send=(api,ops,status=200,key='essai-foncier-'+(++n))=>api('land-rows',{ops},{status,key})
  return {admin,connect,send}
}

test('géodésie · UTM 29N et 30N, DMS et systèmes Clarke 1880 aller-retour',()=>{
  for(const [lon,lat,zone] of [[-4.0083,5.3599,30],[-7.55,7.4,29],[-5.99,9.4,30]]){
    const p=core.fromUtm(...core.toUtm(lon,lat,zone),zone)
    near(p[0],lon,2e-8);near(p[1],lat,2e-8)
  }
  // Le méridien central tombe exactement sur l’abscisse 500 000.
  near(core.toUtm(-3,0,30)[0],500000);near(core.toUtm(-3,0,30)[1],0)
  // Concordance avec la conversion inverse indépendante du registre cadastral.
  const local=core.fromWgs84(-4.0083,5.3599,'abidjan87'),back=core.toWgs84(...local,'abidjan87')
  near(back[0],-4.0083,1e-9);near(back[1],5.3599,1e-9)
  assert.ok(core.distance(core.toUtm(...local,30,'clarke'),core.toUtm(-4.0083,5.3599,30))>100)
  near(core.parseAngle(core.dms(-4.0083,'lon')),-4.0083,1e-8)
  assert.throws(()=>core.parseAngle('5 75 00'),/inférieures/)
})

test('géométrie · surfaces, gisements, croisements et partage en parts égales',()=>{
  const r=[[0,0],[40,0],[40,25],[0,25]]
  assert.equal(core.area(r),1000);assert.equal(core.perimeter(r),130)
  near(core.bearing([0,0],[0,1]),0);near(core.bearing([0,0],[1,0]),100)
  assert.equal(core.contenance(12345),'1 ha 23 a 45 ca')
  assert.ok(core.defects([[0,0],[1,1],[1,0],[0,1]]).some(d=>/croisent/.test(d)))
  const trapeze=[[0,0],[60,5],[52,40],[4,33]],parts=core.divide(trapeze,7)
  for(const p of parts)near(core.area(p),core.area(trapeze)/7,1e-3)
  assert.throws(()=>core.divide([[0,0],[10,0],[10,10],[5,2],[0,10]],2),/convexe/)
})

test('cheminement compensé, cubature et contrôle d’implantation',()=>{
  const t=core.traverse({start:[0,0],legs:[{bearing:0,distance:100},{bearing:100,distance:100},{bearing:200,distance:100},{bearing:300,distance:100.04}]})
  near(t.error,.04,1e-6);near(t.points.at(-1)[0],0);near(t.points.at(-1)[1],0)
  assert.deepEqual(core.earthwork([{at:0,cut:10,fill:0},{at:20,cut:20,fill:4}]),{cut:300,fill:40,balance:260})
  const gap=core.compare(core.readPoints('B1;100000;500000\nB2;100010;500000'),core.readPoints('b1;100000.03;500000.04'))
  near(gap[0].gap,.05,1e-9);assert.equal(gap[1].missing,true)
})

test('tableur · calcul saisi, dates françaises, choix sans accent et partage au franc près',()=>{
  assert.equal(core.formula('=500*25 000'),12500000)
  near(core.formula('=(12+3)/2+10%'),7.6)
  for(const bad of ['=2**3','=1/0','=(2','=alert(1)','='])assert.throws(()=>core.formula(bad))
  assert.deepEqual(land.clean('parcelles',{surface:'1 250,5 m²',piece:'05/03/2026',litige:'oui',prix:'=2*10',lat:null}),{surface:1250.5,piece:'2026-03-05',litige:'Oui',prix:20,lat:null})
  assert.throws(()=>land.clean('parcelles',{piece:'31/02/2026'}),/date invalide/)
  assert.throws(()=>land.clean('parcelles',{indice:0}),/calculée/)
  assert.throws(()=>land.clean('parcelles',{surface:-4}),/positive/)
  assert.throws(()=>land.clean('constructor',{}),/inconnu/)
  assert.deepEqual(core.shares(100,[1,1,1]),[34,33,33])
})

test('exports · DXF, KML et GeoJSON fermés et échappés',()=>{
  const plot={name:'Lot <1> "é"',ring:[[0,0],[0,10],[10,10],[10,0]]}
  assert.match(core.dxf([plot]),/POLYLINE[\s\S]*SEQEND[\s\S]*EOF\r\n$/)
  assert.doesNotMatch(core.kml([plot]),/<1>/)
  const ring=JSON.parse(core.geojson([plot])).features[0].geometry.coordinates[0]
  assert.deepEqual(ring[0],ring.at(-1));assert.equal(ring.length,5)
})

test('risque · doublon îlot 2/02, homonymie, litige et indice borné',()=>{
  const row=(id,cells)=>({id,sheet:'parcelles',cells})
  const good={commune:'Cocody',lotissement:'Test',ilot:'1',lot:'1',titre:'ACD',numero:'1',controle:'Conforme',approuve:'Oui',surface:500,levee:500}
  let ctx=land.context([row(1,good)],'2026-01-01')
  assert.equal(ctx.get('parcelles','indice',ctx.rows('parcelles')[0]),0)
  ctx=land.context([row(1,good),row(2,{...good,ilot:'01',lot:'001'}),row(3,{...good,commune:'Songon',lot:'9'})],'2026-01-01')
  const [a,,c]=ctx.rows('parcelles')
  assert.ok(ctx.risk(a).flags.some(f=>/Même lot/.test(f)));assert.ok(ctx.risk(c).flags.some(f=>/Homonymie/.test(f)))
  ctx=land.context([row(1,{designation:'x',litige:'Oui',zone:'Bas-fond ou marécage',approuve:'Non'})],'2026-01-01')
  assert.equal(ctx.risk(ctx.rows('parcelles')[0]).score,100)
})

test('échéancier, solde, publicité de trois mois et valeur médiane',()=>{
  const sale={prix:1000000,apport:100000,mois:7,date:'2026-01-31',etat:'Réservation'}
  const plan=land.schedule(sale)
  assert.equal(plan.reduce((n,e)=>n+e.amount,0),900000);assert.equal(plan[0].date,'2026-02-28');assert.equal(plan[1].date,'2026-03-31')
  const ctx=land.context([{id:1,sheet:'ventes',cells:sale},{id:2,sheet:'reglements',cells:{vente:1,montant:150000}},{id:3,sheet:'reglements',cells:{vente:1,montant:-50000}},
    {id:4,sheet:'ruraux',cells:{publicite:'2026-01-31'}},...[70,60,90].map((p,i)=>({id:5+i,sheet:'comparables',cells:{commune:'Cocody',type:'Villa',surface:1,prix:p}})),
    {id:9,sheet:'expertises',cells:{commune:'cocody',type:'Villa',surface:10}}],'2026-03-01')
  const s=ctx.rows('ventes')[0]
  assert.equal(ctx.get('ventes','solde',s),900000);assert.equal(ctx.get('ventes','exigible',s),plan[0].amount)
  assert.equal(ctx.get('ruraux','fin',ctx.rows('ruraux')[0]),'2026-04-30')
  assert.equal(ctx.get('expertises','comparaison',ctx.rows('expertises')[0]),700)
})

test('exemples · toutes les lignes de démonstration respectent le schéma',()=>{
  for(const r of seed.landRows){const cells=land.clean(r.sheet,r.cells);land.complete(r.sheet,cells);assert.deepEqual(cells,r.cells,r.sheet+' '+r.id)}
  const ctx=land.context(seed.landRows,'2026-06-01')
  for(const def of Object.values(land.sheets))for(const row of ctx.rows(def.key))for(const col of def.columns.filter(c=>c.calc)){
    const v=ctx.get(def.key,col.key,row)
    assert.ok(v===null||v===undefined||['string','number'].includes(typeof v)&&!Number.isNaN(v),def.key+'.'+col.key)
  }
})

test('serveur · lot atomique, rejeu, conflit de cellule et lignes liées',async t=>{
  const {admin,send}=await agency(t)
  const before=(await admin('state')).landRows.length
  await send(admin,[{op:'add',sheet:'parcelles',cells:{designation:'A'}},{op:'add',sheet:'parcelles',cells:{commune:'Cocody'}}],422)
  assert.equal((await admin('land-rows')).length,before)
  const ops=[{op:'add',sheet:'parcelles',cells:{designation:'A',surface:'500'}}]
  const {rows:[a]}=await send(admin,ops,200,'cle-unique-1')
  assert.equal((await send(admin,ops,200,'cle-unique-1')).rows[0].id,a.id)
  await send(admin,[{op:'add',sheet:'parcelles',cells:{designation:'B'}}],409,'cle-unique-1')
  assert.equal((await admin('land-rows')).length,before+1)
  // Deux postes modifient la même ligne · cellules différentes acceptées, même cellule refusée.
  await send(admin,[{op:'set',id:a.id,cells:{lot:'7'},was:{lot:null}}])
  const {rows:[merged]}=await send(admin,[{op:'set',id:a.id,cells:{ilot:'2'},was:{ilot:null}}])
  assert.equal(merged.cells.lot,'7');assert.equal(merged.cells.ilot,'2')
  await send(admin,[{op:'set',id:a.id,cells:{lot:'9'},was:{lot:null}}],409)
  const {rows:[file]}=await send(admin,[{op:'add',sheet:'dossiers',cells:{objet:'D',parcelle:a.id,client:27}}])
  await send(admin,[{op:'del',id:a.id}],409)
  await send(admin,[{op:'set',id:file.id,cells:{parcelle:file.id}}],422)
  await send(admin,[{op:'del',id:file.id}]);await send(admin,[{op:'del',id:a.id}])
  await send(admin,[{op:'del',id:a.id}],404)
  for(const [path,method] of [['landRows','POST'],['landRows/1','DELETE'],['landRows','GET']])await admin(path,method==='POST'?{sheet:'parcelles',cells:{}}:undefined,{method,status:404})
})

test('serveur · règlements définitifs, plan validé verrouillé et contact cité conservé',async t=>{
  const {admin,send}=await agency(t)
  const {rows:[bill]}=await send(admin,[{op:'add',sheet:'factures',cells:{reference:'F1',type:'Facture',ht:100000}}])
  await send(admin,[{op:'add',sheet:'reglements',cells:{reference:'R0',date:'2026-01-02',montant:5,mode:'Espèces'}}],422)
  const {rows:[paid]}=await send(admin,[{op:'add',sheet:'reglements',cells:{reference:'R1',date:'2026-01-02',montant:100000,mode:'Espèces',facture:bill.id}}])
  await send(admin,[{op:'set',id:paid.id,cells:{montant:1}}],409);await send(admin,[{op:'del',id:paid.id}],403)
  const {rows:[plan]}=await send(admin,[{op:'add',sheet:'plans',cells:{titre:'P',etat:'Validé'}}])
  await send(admin,[{op:'set',id:plan.id,cells:{titre:'Autre'}}],409)
  await send(admin,[{op:'set',id:plan.id,cells:{etat:'Remplacé'}}])
  const person=await admin('contacts',{name:'Requérant Foncier',role:'Prospect',phone:'0190909090'},{status:201,key:'contact-foncier'})
  await send(admin,[{op:'add',sheet:'dossiers',cells:{objet:'Lié',client:person.id}}])
  assert.match((await admin('contacts/'+person.id,undefined,{method:'DELETE',status:409})).error,/tableur foncier/)
})

test('serveur · droits par rôle et service locatif fermé au foncier',async t=>{
  const {admin,connect,send}=await agency(t)
  const user=async(login,role,restrictions=[])=>{
    const r=await admin('admin/users',{agencyId:1,login,name:login,role,password:'Essai-Foncier!2026',restrictions})
    return connect({login,password:'Essai-Foncier!2026',code:r.code})
  }
  const add=(sheet,cells)=>[{op:'add',sheet,cells}]
  const surveyor=await user('geo.essai','foncier'),viewer=await user('lecture.essai','viewer'),account=await user('compta.essai','comptable')
  await send(surveyor,add('parcelles',{designation:'Terrain'}));await send(surveyor,add('factures',{reference:'X'}),403)
  await send(viewer,add('parcelles',{designation:'Terrain'}),403)
  await send(account,add('factures',{reference:'X'}));await send(account,add('parcelles',{designation:'X'}),403)
  const lawyer=await user('droit.essai','juriste')
  assert.ok(!(await lawyer('state')).landRows.some(r=>land.sheets[r.sheet].finance))
  await admin('agency-service',{service:'rental'})
  assert.deepEqual((await admin('state')).landRows,[])
  await admin('land-rows',undefined,{status:403});await send(admin,add('parcelles',{designation:'X'}),403)
})
