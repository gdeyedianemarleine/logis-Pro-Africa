import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'

function setup(){
  const calls=[]
  const lot={id:123,number:'A-98',developmentId:3,area:472,price:1000,status:'Disponible'}
  const ctx=createContext({
    URL,location:{origin:'https://logis.example',hash:'#lots/4/123'},
    localStorage:{getItem:()=>null},
    history:{replaceState:(_,title,hash)=>{ctx.location.hash=hash}},
    state:{agency:[{name:'Agence privée'}],lots:[lot],developments:[{id:3,name:'Lotissement'}]},
    sessionUser:{agencyId:4},allows:()=>true,deniedForAccount:()=>false,canExport:()=>true,
    esc:String,money:String,toast:msg=>calls.push(['toast',msg]),
    printSheet:(...args)=>calls.push(['print',...args]),showRecord:(...args)=>calls.push(['show',...args])
  })
  ctx.window=ctx
  for(const name of ['qrcode','lot-qr'])runInContext(readFileSync(new URL('./public/'+name+'.js',import.meta.url),'utf8'),ctx)
  const generate=ctx.qrcode
  ctx.qrcode=(...args)=>{
    const qr=generate(...args),original=qr.addData
    qr.addData=(text,mode)=>{calls.push(['url',text]);original(text,mode)}
    return qr
  }
  return {ctx,calls,lot}
}

test('EX258 · QR de lot sans données métier, résolu après authentification',()=>{
  const {ctx,calls,lot}=setup()
  ctx.printLotQr(lot)
  assert.deepEqual(calls.shift(),['url','https://logis.example/#lots/4/123'])
  assert.match(calls.shift()[2],/Lotissement.*<svg.*<path /)
  const user=ctx.sessionUser
  ctx.sessionUser=null
  ctx.followLotQr()
  assert.deepEqual(calls,[])
  ctx.sessionUser=user
  ctx.followLotQr()
  ctx.followLotQr()
  assert.deepEqual(calls,[['show','lots',123]])
})
test('EX258 · aucun accès transversal, absent, restreint ou non exportable',()=>{
  const {ctx,calls,lot}=setup()
  ctx.canExport=()=>false
  ctx.printLotQr(lot)
  ctx.location.hash='#lots/7/123'
  ctx.followLotQr()
  ctx.location.hash='#lots/4/999'
  ctx.followLotQr()
  ctx.location.hash='#lots/4/123'
  ctx.deniedForAccount=()=>true
  ctx.followLotQr()
  assert.deepEqual(calls.map(c=>c[0]),['toast','toast','toast','toast'])
})
test('EX474 · seul le jeton opaque et son espace agence sont encodés',()=>{
  const {ctx,calls}=setup()
  const verificationToken='4.'+'f'.repeat(64)
  ctx.LOGIS_API_BASE='https://mobile.example/?secret=interdit'
  const svg=ctx.receiptQr({verificationToken,amount:7000,tenant:'Privé'})
  assert.match(svg,/<svg.*<path /)
  assert.deepEqual(calls,[['url','https://mobile.example/api/verify-receipt/'+verificationToken]])
  assert.equal(ctx.receiptQr({}),'')
  assert.equal(ctx.receiptQr({verificationToken:'../données'}),'')
  ctx.LOGIS_API_BASE='javascript:alert(1)'
  assert.equal(ctx.receiptQr({verificationToken}),'')
})
