import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'

test('EX001 · accueil transaction, menu, raccourcis mobiles et route directe',()=>{
  const nodes={}
  const el=id=>nodes[id]??={querySelector:()=>({}),style:{}}
  const no=()=>false
  const sandbox=vm.createContext({
    addEventListener:no,el,icon:()=>'',esc:String,navigator:{onLine:true},boot:no,sessionUser:{name:'Direction'},
    location:{hash:'#dues'},history:{replaceState(a,b,hash){sandbox.location.hash=hash}},
    document:{addEventListener:no,documentElement:{getAttribute:no}},
    onPlatform:no,isAdmin:no,canFinance:no,canDelete:no,canWrite:()=>true,allows:()=>true,landSheets:{groups:{},right:()=>true},landPilot:{has:()=>false},landGrid:{readable:()=>[],current:no},roleTitle:()=>'',api:no
  })
  sandbox.window=sandbox
  const run=js=>vm.runInContext(js,sandbox)
  for(const file of ['field','logis-modules','dashboard','app'])run(readFileSync(new URL('./public/'+file+'.js',import.meta.url),'utf8'))
  run("state={transactionOnly:true,agency:[{name:'Siège'}],properties:[],lots:[{status:'Disponible'}],developments:[],visits:[]};page='dues';render()")
  assert.equal(sandbox.location.hash,'#dashboard')
  assert.match(el('content').innerHTML,/Lots disponibles/)
  assert.match(el('bottomNav').innerHTML,/Prospects/)
  for(const id of ['bottomNav','side','content','heading'])
    assert.doesNotMatch(el(id).innerHTML,/loyer|locative|paiements|bail|locataire|collect\(/i)
  run('state.transactionOnly=false;renderBottomNav()')
  assert.match(el('bottomNav').innerHTML,/Loyers/)
})
