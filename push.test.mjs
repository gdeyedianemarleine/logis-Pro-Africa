import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {createDecipheriv,createECDH,createHmac,createPublicKey,randomBytes,verify} from 'node:crypto'
import {encrypt,endpointUrl,vapid} from './push.mjs'
import {application} from './server.mjs'

const raw=s=>Buffer.from(s,'base64url'),mac=(k,...p)=>{const h=createHmac('sha256',k);p.forEach(x=>h.update(x));return h.digest()}
// Lecture côté navigateur, écrite à part de l’envoi.
function open(data,ec,auth){
  const salt=data.subarray(0,16),n=data[20],as=data.subarray(21,21+n),body=data.subarray(21+n),ikm=mac(mac(auth,ec.computeSecret(as)),'WebPush: info\0',ec.getPublicKey(),as,Buffer.from([1])),prk=mac(salt,ikm)
  const d=createDecipheriv('aes-128-gcm',mac(prk,'Content-Encoding: aes128gcm\0\x01').subarray(0,16),mac(prk,'Content-Encoding: nonce\0\x01').subarray(0,12));d.setAuthTag(body.subarray(-16))
  const text=Buffer.concat([d.update(body.subarray(0,-16)),d.final()]);assert.equal(text.at(-1),2);return text.subarray(0,-1).toString()
}
test('Web Push : vecteur officiel RFC 8291, annexe A',()=>{
  const out=encrypt('When I grow up, I want to be a watermelon',{p256dh:'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',auth:'BTBZMqHH6r4Tts7J_aSIgg'},{salt:raw('DGv6ra1nlYgDCS1FRnbzlw'),secret:raw('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw')})
  assert.equal(out.toString('base64url'),'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN')
})
test('Web Push : une mission prévient les comptes de l’équipe affectée',async()=>{
  const {DatabaseSync}=await import('node:sqlite'),db=new DatabaseSync(':memory:'),sent=[],{createPush}=await import('./push.mjs'),{secretBox}=await import('./outbound.mjs'),{createECDH,randomBytes}=await import('node:crypto'),ec=createECDH('prime256v1');ec.generateKeys()
  const p=createPush(db,{secrets:secretBox(),account:id=>({id,login:['','awa','bak'][id]}),contact:()=>'mailto:a@b.ci',sheetVisible:()=>true,kindVisible:()=>true,crew:ids=>ids.includes(5)?['awa']:[],send:async url=>{sent.push(url);return {status:201}}})
  await p.manage({action:'key'},{id:1});for(const id of [1,2])await p.manage({action:'subscribe',endpoint:'https://fcm.googleapis.com/x'+id,p256dh:ec.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')},{id})
  const row=c=>[{id:9,sheet:'missions',cells:c}];p.rows([{op:'add',sheet:'missions'}],row({operateur:5}),7);await p.flush();assert.deepEqual(sent,['https://fcm.googleapis.com/x1'])
  p.rows([{op:'set',cells:{note:'x'}}],row({operateur:5}),7);p.rows([{op:'add',sheet:'missions'}],row({chef:6}),7);assert.equal(await p.flush(),0);p.rows([{op:'set',cells:{debut:'2026-05-02'}}],row({operateur:5}),7);assert.equal(await p.flush(),1)
})
test('Web Push : services connus seulement',()=>{
  for(const ok of ['https://fcm.googleapis.com/fcm/send/x','https://updates.push.services.mozilla.com/wpush/v2/x','https://web.push.apple.com/x','https://wns2-par02p.notify.windows.com/w/?token=x'])assert.ok(endpointUrl(ok))
  for(const bad of ['http://fcm.googleapis.com/x','https://fcm.googleapis.com.pirate.ci/x','https://169.254.169.254/x','https://localhost/x','https://a@fcm.googleapis.com/x','https://fcm.googleapis.com:444/x','x'])assert.throws(()=>endpointUrl(bad),/notification|invalide/)
})
test('Web Push : abonnement, essai, avis sans donnée, droits et expiration',async()=>{
  const seen=[];let status=201
  const service=createServer((q,r)=>{const b=[];q.on('data',c=>b.push(c)).on('end',()=>{seen.push({url:q.url,headers:q.headers,body:Buffer.concat(b)});r.writeHead(status).end()})});service.listen(0,'127.0.0.1');await once(service,'listening')
  process.env.LOGIS_PRIVATE_HOSTS='127.0.0.1:'+service.address().port
  const app=await application(':memory:'),http=createServer((q,r)=>app.respond(q,r).catch(e=>r.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))));http.listen(0,'127.0.0.1');await once(http,'listening')
  try{
    const base='http://127.0.0.1:'+http.address().port+'/api/'
    const client=async who=>{const r=await fetch(base+'auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(who)});assert.equal(r.status,200);const cookie=r.headers.get('set-cookie').split(';')[0]
      return async(path,data,want=200)=>{const x=await fetch(base+path,{method:data?'POST':'GET',headers:{cookie,...(data?{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()}:{})},body:data&&JSON.stringify(data)}),b=await x.json();assert.equal(x.status,want,JSON.stringify(b));return b}}
    const who={space:'land',login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'},lead=await client(who)
    assert.equal((await lead('push',{action:'state'})).key,null)
    const {key}=await lead('push',{action:'key'}),ec=createECDH('prime256v1'),auth=randomBytes(16);ec.generateKeys()
    const sub={action:'subscribe',endpoint:'http://127.0.0.1:'+service.address().port+'/a',p256dh:ec.getPublicKey('base64url'),auth:auth.toString('base64url'),label:'Essai'}
    await lead('push',{...sub,endpoint:'https://interne.exemple.ci/x'},422);await lead('push',{...sub,p256dh:'AAAA'},422)
    const on=await lead('push',sub),id=on.devices[0].id;assert.equal(on.devices[0].here,true);assert.ok(!JSON.stringify(on).includes(sub.auth))
    assert.equal((await lead('push',{action:'test',id})).essai.ok,true)
    const got=seen[0],[,jwt,k]=/^vapid t=([^,]+), k=(.+)$/.exec(got.headers.authorization),[h,c,s]=jwt.split('.'),p=raw(k),claims=JSON.parse(raw(c));assert.equal(k,key)
    assert.ok(verify('sha256',Buffer.from(h+'.'+c),{key:createPublicKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:p.subarray(1,33).toString('base64url'),y:p.subarray(33).toString('base64url')}}),dsaEncoding:'ieee-p1363'},raw(s)))
    assert.equal(claims.aud,new URL(sub.endpoint).origin);assert.match(claims.sub,/^mailto:/);assert.ok(claims.exp*1000<Date.now()+864e5);assert.equal(got.headers['content-encoding'],'aes128gcm')
    assert.equal(JSON.parse(open(got.body,ec,auth)).url,'/#messagerie')
    // L’auteur n’est pas averti de sa propre saisie ; une demande extérieure l’est, sans aucune donnée.
    await lead('land-rows',{ops:[{op:'add',sheet:'attentes',cells:{demandeur:'Awa Secrète'}}]});await new Promise(r=>setTimeout(r,150));assert.equal(seen.length,1)
    const files=(await lead('land-rows')).filter(r=>r.sheet==='dossiers'),a=await lead('open',{action:'invite',profile:'Notaire',name:'Étude Discrète',days:30,scope:{dossiers:[files[0].id]}})
    const ask={token:a.token,code:a.code,action:'demander',type:'Demande',nature:'Bornage',texte:'Texte secret',key:'essai-push-0001'}
    const portal=await fetch(base+'portal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(ask)});assert.equal(portal.status,200,await portal.text())
    for(let i=0;i<20&&seen.length<2;i++)await new Promise(r=>setTimeout(r,50))
    assert.equal(seen.length,2);const text=open(seen[1].body,ec,auth);assert.equal(JSON.parse(text).title,'Nouvel échange avec un partenaire');assert.ok(!/secret|Discrète|Bornage/i.test(text))
    status=410;const end=await lead('push',{action:'test',id});assert.equal(end.essai.gone,true);assert.equal(end.devices.length,0)
    status=201;await lead('push',sub);assert.equal((await lead('push',{action:'unsubscribe',endpoint:sub.endpoint})).devices.length,0)
    assert.equal((await fetch(base+'push',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,401)
  }finally{http.closeAllConnections();http.close();app.close();service.closeAllConnections();service.close()}
})
