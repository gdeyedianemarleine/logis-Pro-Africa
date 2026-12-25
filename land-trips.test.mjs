// Carnet de bord, position au départ et cadres de bailleur : règles des registres.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {open} from './fixtures/agence-essai.mjs'
const L=globalThis.landSheets

test('le compteur ne recule pas sans motif',async t=>{
  const {boss,add}=await open(t),car=await add(boss,'vehicules',{immatriculation:'ESSAI 1',km:10000,vidange:10300}),put=(cells,op='add',id)=>boss('land-rows',{ops:[op==='add'?{op,sheet:'trajets',cells:{objet:'Mission',vehicule:car,...cells}}:{op,id,cells}]})
  const no=async(r,re)=>{const x=await r;assert.equal(x.status,422,JSON.stringify(x.data));assert.match(x.data.error,re)},yes=async r=>{const x=await r;assert.equal(x.status,200,JSON.stringify(x.data));return x.data.rows[0].id}
  await no(put({date:'2026-03-01',depart:9999}),/recule/);const one=await yes(put({date:'2026-03-01',depart:10000,estime:80}));await no(put({date:'2026-03-01',depart:10000}),/sans compteur de retour/);await no(put({retour:9990},'set',one),/recule/);await yes(put({retour:10120},'set',one))
  await no(put({date:'2026-03-02',depart:10100,retour:10130}),/10.120 km relevés le 01\/03\/2026/);await yes(put({date:'2026-03-04',depart:10150,retour:10200}));await no(put({date:'2026-03-03',depart:10130,retour:10160}),/trajet suivant/);await yes(put({date:'2026-03-05',depart:5,retour:20,motif:'Compteur remplacé'}))
  const c=L.context((await boss('land-rows')).data,'2026-03-06'),trips=c.rows('trajets'),get=(k,r)=>c.get('trajets',k,r);assert.deepEqual([get('parcouru',trips[0]),get('ecart',trips[0])],[120,40]);assert.deepEqual(trips.map(r=>get('suivi',r)),['Cohérent','Kilomètres non notés','Compteur en recul'])
  const v=c.rows('vehicules').find(x=>x.id===car);assert.equal(c.get('vehicules','compteur',v),20)
})
test('position au départ et cadre d’un bailleur',()=>{
  const row=(id,sheet,cells)=>({id,sheet,cells}),c=L.context([row(1,'parcelles',{designation:'P',lat:5,lon:-4}),row(2,'missions',{objet:'M',parcelle:1}),row(3,'pointages',{objet:'x',mission:2,lat:5,lon:-4,latfin:5.001,lonfin:-4})],'2026-01-01'),p=c.rows('pointages')[0]
  assert.deepEqual([c.get('pointages','distance',p),c.get('pointages','distancefin',p)],[0,111]);assert.throws(()=>L.clean('pointages',{latfin:95}),/coordonnée/)
  const ok=r=>L.sheets.cadres.validate({rubriques:JSON.stringify(r)});ok([{titre:'Résultat',champ:'nom'},{titre:'Hypothèses',champ:'libre',cle:'h1'}]);for(const r of [[],[{titre:'',champ:'nom'}],[{titre:'x',champ:'autre'}],[{titre:'x',champ:'libre'}],[{titre:'a',champ:'libre',cle:'h'},{titre:'b',champ:'libre',cle:'h'}]])assert.throws(()=>ok(r))
  assert.throws(()=>L.sheets.indicateurs.validate({libres:'[1]'}))
})
