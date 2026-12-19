import test from 'node:test'
import assert from 'node:assert/strict'
import './public/navigation.js'
const {scope,read,rank}=globalThis.logisNavigation
const catalog=new Map(['contacts','payments','dues','leases','properties','reports'].map(key=>[key,key]))

test('Raccourcis isolés par compte, agence et espace',()=>{
  const keys=[[1,2,false],[2,2,false],[1,3,false],[1,2,true]].map(([id,agencyId,admin])=>scope({id,agencyId},admin))
  assert.equal(new Set(keys).size,4)
  assert.equal(keys[0],scope({id:1,agencyId:2,name:'Nom modifié'},false))
})
test('Épingles dans leur ordre, pertinence par fréquence et filtrage des pages interdites',()=>{
  const prefs={auto:true,pins:['leases','admin','dues'],counts:{admin:99,reports:8,properties:2}}
  assert.deepEqual(rank(prefs,catalog),['leases','dues','reports','properties'])
  assert.deepEqual(rank({...prefs,auto:false},catalog),['leases','dues'])
  assert.deepEqual(rank({...prefs,pins:[...catalog.keys()]},catalog),[...catalog.keys()])
  assert.deepEqual(rank({auto:true,pins:[],counts:{}},catalog),['payments','contacts','properties','dues'])
})
test('Préférences altérées, absentes et stockage indisponible',()=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  try{
    let value=JSON.stringify({pins:['a','a','<b>','b','c','d','e','f','g'],counts:{a:3,b:0,c:-3,d:1.5,e:'4'},closed:[1,'Gestion','Gestion']})
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem(){return value}}})
    const prefs=read('test')
    assert.deepEqual(prefs.pins,['a','b','c','d','e','f'])
    assert.deepEqual(prefs.closed,['Gestion'])
    assert.deepEqual({...prefs.counts},{a:3})
    value='{'
    assert.deepEqual(read('test').pins,[])
    value=null
    assert.equal(read('test').auto,true)
    Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('Storage refused')}})
    assert.deepEqual(read('test').closed,[])
  }finally{
    if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor)
    else delete globalThis.localStorage
  }
})
