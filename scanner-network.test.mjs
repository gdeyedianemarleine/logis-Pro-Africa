import assert from 'node:assert/strict'
import {test} from 'node:test'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {request} from 'node:https'
import {connect} from 'node:tls'
import {X509Certificate} from 'node:crypto'
import {application} from './server.mjs'
import {networks,sameNetwork,webQr,createScannerNetwork} from './scanner-network.mjs'

test('Scanner · seulement les interfaces privées et les pairs du même sous-réseau',()=>{
  assert.ok(sameNetwork('192.168.1.89','192.168.1.96','255.255.255.192'))
  for(const ip of ['192.168.1.8','192.168.2.96','127.0.0.1','::1','8.8.8.8','localhost'])
    assert.equal(sameNetwork('192.168.1.89',ip,'255.255.255.192'),false)
  const nic=address=>[{address,netmask:'255.255.255.0'}]
  assert.deepEqual(networks({Ethernet:nic('10.0.0.1'),public:nic('8.8.8.8'),wifi:nic('192.168.1.2')}).map(x=>x.label),['wifi','Ethernet'])
  const qr=webQr({headers:{host:'gestlocatif.vercel.app'}},'test')
  assert.equal(qr.qrText,'https://gestlocatif.vercel.app/scanner.html#token=test')
})

test('Scanner · même règle que le mobile pour les masques et adresses réservées',()=>{
  assert.ok(sameNetwork('172.16.0.1','172.31.255.254','255.240.0.0'))
  assert.equal(sameNetwork('172.16.0.1','172.31.255.254','255.224.0.0'),false)
  for(const ip of ['10.1.0.64','10.1.0.127']){
    assert.equal(sameNetwork('10.1.0.65',ip,'255.255.255.192'),false)
    assert.equal(sameNetwork(ip,'10.1.0.65','255.255.255.192'),false)
  }
})

async function peer({host,port,fingerprint}){
  // Le premier contact ne transporte aucune donnée applicative.
  const socket=connect({host,port,rejectUnauthorized:false})
  try{
    await once(socket,'secureConnect')
    const cert=new X509Certificate(socket.getPeerCertificate().raw)
    assert.equal(cert.fingerprint256.toLowerCase().replaceAll(':',''),fingerprint)
    return cert.toString()
  }finally{socket.destroy()}
}

test('Scanner Windows · QR, connexion TLS locale, droits, deux faces, unicité et annulation',async t=>{
  const app=await application(':memory:',false,null,true)
  const pc=createServer((req,res)=>app.respond(req,res).catch(err=>res.writeHead(err.status||500).end('{}')))
  t.after(()=>{pc.close();app.close()})
  pc.listen(0,'127.0.0.1')
  await once(pc,'listening')
  const origin='http://127.0.0.1:'+pc.address().port
  const login=await fetch(origin+'/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})})
  assert.equal(login.status,200)
  const cookie=login.headers.get('set-cookie').split(';')[0]
  const call=(suffix='',method='GET')=>fetch(origin+'/api/scanner/sessions'+suffix,{method,headers:{cookie,'content-type':'application/json'},body:method==='POST'?'{}':undefined})
  const session=await call('','POST')
  if(!networks().length){
    assert.equal(session.status,409)
    t.diagnostic('Aucune interface privée. Refus du QR sans réseau vérifié.')
    return
  }
  assert.equal(session.status,201)
  const {qrText,localNetwork,localNetworks}=await session.json()
  assert.ok(localNetwork&&localNetworks.length)
  const target=JSON.parse(qrText)
  const {host,port,token}=target
  assert.deepEqual(Object.keys(target).sort(),['fingerprint','host','port','token','v'])
  assert.equal(target.v,1)
  assert.match(token,/^[a-f0-9]{64}$/)
  const ca=await peer(target)
  const path='/api/scanner/pair/'+token
  function phone(path,body){
    return new Promise((resolve,reject)=>{
      const req=request({host,port,ca,agent:false,path,method:body?'POST':'GET',headers:{'Content-Type':'application/json'}},res=>{
        let raw=''
        res.on('data',chunk=>raw+=chunk)
        res.on('end',()=>resolve({status:res.statusCode,data:JSON.parse(raw)}))
      })
      req.on('error',reject)
      req.end(body?JSON.stringify(body):undefined)
    })
  }
  assert.equal((await fetch(origin+path)).status,404)
  assert.equal((await phone('/api/state')).status,404)
  assert.equal((await phone(path+'0')).status,404)
  assert.equal((await phone(path+'/upload',{})).status,404)
  assert.equal((await call('/'+token).then(r=>r.json())).paired,false)
  assert.equal((await phone(path)).status,200)
  assert.equal((await call('/'+token).then(r=>r.json())).paired,true)
  assert.equal((await phone(path+'/upload',{category:'document'})).status,422)
  const data={imageDataUrl:'data:image/png;base64,AA==',backImageDataUrl:'data:image/png;base64,AQ==',pages:[{text:'Nom : KOUASSI'}]}
  assert.equal((await phone(path+'/upload',data)).status,200)
  const poll=await (await call('/'+token)).json()
  assert.equal(poll.status,'received')
  assert.equal(poll.result.imageDataUrl,data.imageDataUrl)
  assert.equal(poll.result.backImageDataUrl,data.backImageDataUrl)
  await assert.rejects(peer(target),{code:'ECONNREFUSED'})
  assert.equal((await call('/'+token,'DELETE')).status,200)
  assert.equal((await call('/'+token)).status,404)
  const again=JSON.parse((await (await call('','POST')).json()).qrText)
  assert.notEqual(again.fingerprint,target.fingerprint)
  assert.equal((await call('/'+again.token,'DELETE')).status,200)
  await assert.rejects(peer(again),{code:'ECONNREFUSED'})
  t.diagnostic('Transfert HTTPS vérifié sur une interface IPv4 privée de la machine de test.')
})

test('QR · interface physique avant les adaptateurs Hyper-V et origine HTTPS avec port standard',()=>{
  const nic=address=>[{address,netmask:'255.255.255.0'}]
  const interfaces=networks({'vEthernet (Wi-Fi)':nic('172.30.2.1'),Ethernet:nic('10.0.1.2'),'Wi‑Fi':nic('192.168.10.1')})
  assert.deepEqual(interfaces.map(n=>n.label),['Wi‑Fi','Ethernet','vEthernet (Wi-Fi)'])
  const origin=host=>webQr({headers:{host}},'test').qrText
  assert.equal(origin('GESTLOCATIF.vercel.app:443'),'https://gestlocatif.vercel.app/scanner.html#token=test')
  assert.equal(origin('127.0.0.1:80'),'http://127.0.0.1/scanner.html#token=test')
  for(const invalid of ['domaine.test:0','test@domaine.test','domaine.test/','domaine.test:98765'])
    assert.throws(()=>origin(invalid),{status:400})
})

test('QR · un refus HTTPS ne masque pas le QR et ne permet aucun transfert avant connexion',async t=>{
  if(!networks().length)return t.skip('Aucune interface IPv4 privée')
  let ready=false
  const scanner=createScannerNetwork(async(req,res)=>{
    if(!ready)throw Object.assign(Error('Terminal désactivé'),{status:403})
    res.writeHead(200).end('{}')
  })
  t.after(()=>scanner.close())
  const token='a'.repeat(64)
  const opened=await scanner.open({token,expiresAt:Date.now()+120000},()=>true)
  const target=JSON.parse(opened.qrText)
  const ca=await peer(target)
  const send=upload=>new Promise((resolve,reject)=>{
    const req=request({host:target.host,port:target.port,ca,agent:false,
      method:upload?'POST':'GET',path:'/api/scanner/pair/'+token+(upload?'/upload':'')},res=>{
      res.resume()
      res.on('end',()=>resolve(res.statusCode))
    })
    req.on('error',reject)
    req.end()
  })
  assert.equal(await send(false),403)
  assert.equal(scanner.paired(token),false)
  ready=true
  assert.equal(await send(true),404)
  assert.equal(await send(false),200)
  assert.equal(scanner.paired(token),true)
  assert.equal(await send(true),200)
  assert.equal(scanner.paired(token),false)
})
