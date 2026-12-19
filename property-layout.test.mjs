import {test} from 'node:test'
import assert from 'node:assert/strict'
import './public/property-layout.js'
const {prepare,normalize,summary,validate,mergeType}=globalThis.propertyLayout

test('Studio · une pièce, cuisine et douche uniques, terrasse facultative',()=>{
 const studio={type:'Studio'}
 assert.deepEqual(normalize(studio),{type:'Studio',rooms:1,kitchens:1,bathrooms:1,bedrooms:0,salons:0})
 assert.deepEqual(studio,{type:'Studio'})
 assert.deepEqual(validate({...studio,garages:1}),[])
 for(const terraces of [undefined,0,1])assert.deepEqual(validate({...studio,terraces}),[])
 for(const patch of [{rooms:2},{salons:1},{bedrooms:1},{kitchens:2},{bathrooms:0},{terraces:2}])assert.ok(validate({...studio,...patch}).length)
 assert.equal(prepare({...studio,unitCount:3,rooms:3}).row.rooms,1)
 assert.equal(mergeType(studio,studio),'Appartement')
})
test('Maison · dénominations de deux à cinq pièces et salons multiples',()=>{
 for(let rooms=2;rooms<=5;rooms++){
   const home={type:'Maison',rooms}
   assert.deepEqual(validate(home),[])
   assert.equal(summary(home),rooms+' pièces · '+(rooms===2?'Chambre':rooms-1+' chambres')+' salon')
 }
 assert.ok(validate({type:'Maison',rooms:1}).length)
 assert.ok(validate({type:'Maison',rooms:4,salons:2,bedrooms:3}).length)
 for(const type of ['Maison','Immeuble','Villa','Villa duplex','Villa triplex','Duplex','Triplex']){
   const data={type,bedrooms:3,salons:2,bathrooms:4,kitchens:2,terraces:2,toilets:2,frontYards:1,backYards:1,gardens:1,garages:2,pools:1}
   assert.deepEqual(prepare(data),{row:{...data,rooms:5},errors:[]})
   assert.equal(summary(data),'5 pièces · 3 chambres et 2 salons')
 }
})
test('Configuration des pièces · bornes, nombres texte, valeurs nulles et commerce',()=>{
 for(const value of [-1,1.5,true,{},[1],Infinity,NaN,'500.5','2e3','-1',Number.MAX_SAFE_INTEGER+1])
   assert.ok(validate({type:'Villa',gardens:value}).length)
 assert.equal(normalize({type:'Villa',rooms:'4',bedrooms:null}).bedrooms,3)
 assert.deepEqual(normalize({type:'Commerce',rooms:1}),{type:'Commerce',rooms:1})
 assert.ok(validate({type:'constructor'}).length)
 assert.deepEqual(validate({type:'Chambre salon',rooms:2}),[])
})
