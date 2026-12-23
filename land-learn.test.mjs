// Modèles appris : refus sous le seuil, refus sans gain sur la médiane, signal retrouvé, phrases et contrats. Données tirées au sort pour l’essai.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-learn.js'
import './public/land-vision.js'
import {open} from './fixtures/agence-essai.mjs'
const land=globalThis.landSheets,learn=globalThis.landLearn,TODAY='2026-12-01'
const make=rows=>land.context(rows.map(([sheet,cells],i)=>({id:i+1,sheet,cells})),TODAY)
const dice=seed=>()=>{seed=Math.imul(seed^seed>>>15,1|seed)+0x6D2B79F5|0;return ((seed^seed>>>14)>>>0)/4294967296}

test('prix : refus sous 20 ventes, effet de la commune retrouvé, bruit pur refusé',()=>{
  const r=dice(7),sale=(i,noise)=>{const c=['Songon','Cocody'][i%2],s=300+Math.round(r()*700);return ['comparables',{reference:'V'+i,commune:c,type:'Terrain nu',surface:s,date:'2026-0'+(1+i%9)+'-10',prix:Math.round(s*(noise?20000*Math.exp((r()-.5)*2):(c==='Cocody'?120000:20000)*Math.exp((r()-.5)*.2)))}]}
  const few=learn.price(make(Array.from({length:19},(_,i)=>sale(i))),{commune:'Songon'});assert.equal(few.ready,false);assert.match(few.why,/20 cas.*19/);assert.equal(few.value,undefined)
  const c=make(Array.from({length:60},(_,i)=>sale(i))),a=learn.price(c,{commune:'Songon',type:'Terrain nu',surface:500}),b=learn.price(c,{commune:'Cocody',type:'Terrain nu',surface:500})
  assert.ok(a.ready&&a.value>15000&&a.value<27000,String(a.value));assert.ok(b.value>90000&&b.value<150000);assert.ok(a.error<.12&&a.simple>.5);assert.ok(a.low<a.value&&a.high>a.value);assert.equal(b.effects[0].name,'Commune')
  const blank=learn.price(c,{type:'Terrain nu',surface:500});assert.ok(blank.missing.includes('Commune')&&!blank.effects.some(e=>e.name==='Commune'))
  assert.deepEqual(learn.price(c,{commune:'Bouaké',surface:500}).unknown,['BOUAKE'])
  const n=learn.price(make(Array.from({length:40},(_,i)=>sale(i,true))),{commune:'Songon',surface:500});if(!n.ready)assert.match(n.why,/médiane/);else assert.ok(n.error<n.simple)
  // Un prix demandé n’est jamais pris pour une vente.
  assert.equal(learn.price(make(Array.from({length:30},(_,i)=>['parcelles',{designation:'P'+i,surface:500,prix:1e7,commune:'Songon'}])),{commune:'Songon'}).count,0)
})
test('délai : procédure et charge apprises, dossiers ouverts anciens signalés',()=>{
  const r=dice(3),rows=Array.from({length:50},(_,i)=>{const p=i%2?'ACD':'Mutation',d=land.addDays('2025-01-01',i*7);return ['dossiers',{objet:'D'+i,procedure:p,commune:'Songon',etape:'Obtenu',depot:d,obtenu:land.addDays(d,Math.round((i%2?200:60)*(1+(r()-.5)*.2)))}]})
  const c=make([...rows,['dossiers',{objet:'Vieux',procedure:'ACD',etape:'En instruction',depot:'2025-01-01',objectif:90}]]),a=learn.delay(c,{procedure:'ACD',commune:'Songon'}),m=learn.delay(c,{procedure:'Mutation',commune:'Songon'})
  assert.ok(a.ready&&a.value>150&&a.value<260,String(a.value));assert.ok(m.value>45&&m.value<85);assert.deepEqual([a.waiting,a.old],[1,1])
  const d=learn.drift(c);assert.equal(d.time.rows[0].row.objet,'Vieux');assert.ok(d.time.rows[0].expected>=land.days('2025-01-01',TODAY));assert.equal(d.budget.ready,false);assert.match(d.budget.why,/10 postes/)
})
test('budget : ratio des postes terminés, jamais sous le montant déjà engagé',()=>{
  const c=make([...Array.from({length:12},(_,i)=>['travaux',{poste:'Bornage',budget:1000000,engage:1200000+i*10000,etat:'Réceptionné'}]),['travaux',{poste:'Bornage',budget:2000000,engage:100000,etat:'En cours'}],['travaux',{poste:'Clôture',budget:100,engage:900,etat:'En cours'}]]),b=learn.drift(c).budget
  assert.ok(b.ready&&b.error<.06);const [x]=b.rows.filter(r=>r.row.poste==='Bornage');assert.ok(x.expected>2400000&&x.expected<2650000);assert.equal(x.over,1);assert.equal(b.rows.find(r=>r.row.poste==='Clôture').expected,900)
})
test('retards : seuils, payeur jamais vu, avance future ignorée, annulation comptée',()=>{
  const r=dice(11),people=(n,signal)=>Array.from({length:n},(_,i)=>{const bad=signal?i%3===0:false,dues=Array.from({length:12},(_,k)=>({date:land.addMonths('2026-01-05',k),amount:1000})),pays=dues.filter(d=>d.date<TODAY).map(d=>({date:land.addDays(d.date,(signal?bad?r()<.85:r()<.05:r()<.4)?60:3),amount:1000}));return {id:i+1,label:'P'+i,first:0,dues,pays}})
  assert.match(learn.unpaid(people(5,true),TODAY).why,/15 payeurs/)
  const g=learn.unpaid(people(30,true),TODAY);assert.ok(g.ready,g.why);assert.ok(g.error<g.simple);const risk=new Map(g.rows.map(x=>[x.id,x.risk]));assert.ok(risk.get(1)>risk.get(2)+.3);assert.ok(g.rows[0].reasons.length)
  const flat=learn.unpaid(people(30,false),TODAY);if(flat.ready)assert.ok(flat.error<flat.simple);else assert.match(flat.why,/taux moyen/)
  const [a]=learn.saleAccounts(make([['ventes',{reference:'A',date:'2026-01-01',prix:3000,apport:1000,mois:2,etat:'Promesse'}],['reglements',{reference:'R1',date:'2026-01-01',vente:1,montant:1000}],['reglements',{reference:'R2',date:'2026-01-02',vente:1,montant:-1000,motif:'x'}]]));assert.deepEqual(a.pays.map(p=>p.amount),[1000,-1000]);assert.deepEqual(a.dues.map(d=>d.amount),[1000,1000,1000])
  const rent=learn.rentAccounts({leases:[{id:1}],rentCalls:[{leaseId:1,month:'2026-10',dueDate:'2026-10-05',amount:50},{leaseId:1,month:'2026-11',dueDate:'2026-11-05',amount:50,stale:true}],payments:[{leaseId:1,month:'2026-09',date:'2026-10-01',amount:50},{leaseId:1,month:'2026-10',date:'2026-10-06',amount:50},{leaseId:1,month:'2026-10',date:'2026-10-06',amount:50,rejectedAt:'x'}]},TODAY)
  assert.deepEqual([rent[0].pays.length,rent[0].dues.map(d=>d.date)],[1,['2026-10-05','2026-12-05']])
})
test('phrases sur les registres : états, montants, dates, noms, mots non compris',()=>{
  const c=make([['dossiers',{objet:'Kouassi ACD',procedure:'ACD',commune:'Songon',etape:'En instruction',depot:'2026-01-10',objectif:30,client:7}],['dossiers',{objet:'Autre',procedure:'Mutation',commune:'Cocody',etape:'Obtenu',depot:'2026-11-02',obtenu:'2026-11-20'}],['factures',{reference:'F1',type:'Facture',date:'2026-11-03',ht:1500000,etat:'Émise'}],['factures',{reference:'F2',type:'Devis',date:'2026-10-03',ht:10000,etat:'Envoyé'}]])
  const q=(t,o={})=>learn.ask(c,t,{name:(s,id)=>s==='contacts'&&id===7?'Kouassi Aya':'',...o}),ids=r=>r.rows.map(x=>x.id)
  let r=q('dossiers en retard à Songon');assert.deepEqual([r.sheet,ids(r)],['dossiers',[1]]);assert.deepEqual(r.left,[])
  assert.deepEqual(ids(q('factures de plus de 1 million en novembre 2026')),[3]);assert.deepEqual(ids(q('devis d’octobre 2026')),[4]);assert.deepEqual(ids(q('dossiers obtenus')),[2]);assert.deepEqual(ids(q('dossiers de Kouassi Aya')),[1])
  assert.deepEqual(q('dossiers violets').left,['VIOLETS']);assert.equal(q('bonjour'),null);assert.equal(q('factures',{allowed:['dossiers']}),null)
})
test('contrat : écarts de surface, lot, commune et prix ; silence non pris pour un accord',()=>{
  const p={surface:500,lot:'12',ilot:'4',commune:'Songon',prix:10000000,numero:'01234'},check=t=>Object.fromEntries(learn.contract(t,p,{owner:'Kouassi Aya',place:['Songon','Cocody']}).map(r=>[r.what,r.ok]))
  assert.deepEqual(check('Lot n° 12, îlot 4, à Songon, d’une contenance de 5 a 00 ca soit 500 m², titre foncier n° 1234, prix 10 000 000 FCFA, Mme Aya KOUASSI'),{'Surface':true,'Lot':true,'Îlot':true,'N° du titre':true,'Commune':true,'Prix':true,'Propriétaire':true})
  const bad=check('Lot 21 à Cocody, 0 ha 6 a 00 ca, prix 9 000 000 FCFA');assert.deepEqual([bad.Surface,bad.Lot,bad.Commune,bad.Prix,bad['Îlot'],bad['Propriétaire']],[false,false,false,false,null,null])
  assert.equal(check('Contenance 500 m².').Surface,true);assert.equal(check('Surface 500 m² puis 550 m²').Surface,false)
})
test('champs proposés et fournisseur : cinq fiches et 70 % au moins',()=>{
  const rows=Array.from({length:6},(_,i)=>['dossiers',{objet:'D'+i,procedure:'ACD',service:i<5?'MCLU':'GUFH',objectif:90}]),s=learn.suggest(make(rows),'dossiers',{procedure:'ACD'});assert.deepEqual(s.map(x=>[x.key,x.value]),[['service','MCLU'],['objectif',90]])
  assert.deepEqual(learn.suggest(make(rows.slice(0,4)),'dossiers',{procedure:'ACD'}),[])
  const spent=make(['a','b','c'].map(x=>['depenses',{objet:'Station Alpha · '+x,nature:'Carburant'}]));assert.equal(learn.supplier(spent,'STATION ALPHA').nature,'Carburant');assert.equal(learn.supplier(spent,'Beta'),null)
  const inv=t=>{const V=globalThis.landVision,{total}=V.invoice(t),o=V.taxes(t,total);return [o.ht,o.tva,total,o.coherent]}
  assert.deepEqual(inv('Magasin Essai\nFACTURE N° A12\nTotal HT 100 000\nTVA 18 % 18 000\nTotal TTC 118 000'),[100000,18000,118000,true]);assert.equal(inv('Total HT 100 000\nTVA 18 % 18 000\nTotal TTC 128 000')[3],false)
})
test('signaux internes : seuil, écart retrouvé, avis, droits, sauvegarde',async t=>{
  const {boss,staff,add}=await open(t),ids=[];for(let i=0;i<22;i++)ids.push(await add(boss,'parcelles',{designation:'S'+i,prix:1000000}))
  const set=(id,prix)=>boss('land-rows',{ops:[{op:'set',id,cells:{prix}}]})
  const first=await set(ids[0],1010000);assert.equal(first.status,200,JSON.stringify(first.data));let r=(await boss('land-signals')).data;assert.equal(r.prices[0].ready,false);assert.equal(r.signals.length,0)
  for(let i=1;i<21;i++)await set(ids[i],1000000+10000*(1+i%3));await set(ids[21],100000)
  r=(await boss('land-signals')).data;const s=r.signals.filter(x=>x.type==='Prix modifié');assert.equal(s.length,1,JSON.stringify(r.prices));assert.deepEqual([s[0].ref,s[0].before,s[0].after],[ids[21],1000000,100000])
  assert.equal((await staff('land-signals')).status,403);assert.equal((await boss('land-signals',{key:'prix:999999',verdict:'fonde'})).status,404)
  r=(await boss('land-signals',{key:s[0].key,verdict:'fonde'})).data;assert.deepEqual([r.judged,r.right],[1,1])
  const snap=(await boss('backup/export',{})).data
  if(snap?.data?.valueMoves)assert.equal(snap.data.valueMoves.moves.length,22);else{const g=(await boss('backup/export')).data;assert.equal(g.data.valueMoves.moves.length,22)}
})
