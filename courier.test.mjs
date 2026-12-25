import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'node:net'
import {createServer as httpServer} from 'node:http'
import {createSecureContext,TLSSocket} from 'node:tls'
import {once} from 'node:events'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {generate} from 'selfsigned'
import {application} from './server.mjs'
import {smtp,mime,address} from './smtp.mjs'
import {secretBox} from './outbound.mjs'

process.env.LOGIS_PRIVATE_HOSTS='localhost'
const cert=await generate([{name:'commonName',value:'localhost'}],{days:2,keySize:2048,extensions:[{name:'subjectAltName',altNames:[{type:2,value:'localhost'}]}]})
// Serveur SMTP d’essai : dialogue réel par le réseau local, STARTTLS et AUTH compris.
async function mailbox({tls=true,refuse=()=>false,cut=false,inject=false}={}){
  const seen=[],server=createServer(raw=>{
    raw.unref()
    let s=raw,buffer='',data=null,mail={},login=null
    const say=t=>s.write(t+'\r\n')
    const bind=()=>{s.on('error',()=>{});s.on('data',c=>{buffer+=c;let i;while((i=buffer.indexOf('\r\n'))>=0){const l=buffer.slice(0,i);buffer=buffer.slice(i+2);line(l)}})}
    function line(l){
      if(data!==null){
        if(l!=='.'){data+=l.replace(/^\./,'')+'\r\n';return}
        if(cut){s.destroy();return}
        seen.push({...mail,login,secure:s!==raw,data});data=null;return say('250 2.0.0 accepté '+seen.length)
      }
      if(/^EHLO/.test(l))return s.write('250-essai\r\n'+(tls&&s===raw?'250-STARTTLS\r\n':'')+'250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n')
      if(l==='STARTTLS'){say('220 allez-y'+(inject?'\r\n250 glissé':''));raw.removeAllListeners('data');s=new TLSSocket(raw,{isServer:true,secureContext:createSecureContext({key:cert.private,cert:cert.cert})});buffer='';return bind()}
      if(/^AUTH PLAIN /.test(l)){login=Buffer.from(l.slice(11),'base64').toString().split('\0').slice(1);return say(login[1]==='secret é'?'235 ok':'535 5.7.8 identifiants refusés')}
      if(/^MAIL FROM/.test(l)){mail={from:l.slice(11,-1)};return say('250 ok')}
      if(/^RCPT TO/.test(l)){mail.to=l.slice(9,-1);return say(refuse(mail.to)?'550 5.1.1 boîte inconnue':'250 ok')}
      if(l==='DATA'){data='';return say('354 dictez')}
      if(l==='RSET')return say('250 ok')
      if(l==='QUIT'){say('221 au revoir');return s.end()}
      say('500 inconnu')
    }
    bind();say('220 essai')
  })
  server.listen(0,'127.0.0.1');await once(server,'listening');server.unref()
  return {port:server.address().port,seen,close:()=>server.close()}
}
const body=m=>Buffer.from(m.data.split('\r\n\r\n')[1],'base64').toString()

test('Message : en-têtes protégés, accents et adresses',()=>{
  const m=mime({from:'a@cabinet.ci',fromName:'Cabinet Éburnie',to:'b@exemple.ci',subject:'Étape\r\nBcc: x@y.z '+'é'.repeat(90),text:'Bonjour\n.\nFin'})
  assert.ok(!/^Bcc:/m.test(m.data));assert.ok(m.data.split('\r\n').every(l=>l.length<=200&&/^[\x00-\x7f]*$/.test(l)))
  for(const bad of ['a@b','a b@c.ci','a@c.ci>\r\nRCPT TO:<x@y.z','é@c.ci',''])assert.equal(address(bad),false)
  const box=secretBox(),s=box.seal('smtp','mot de passe');assert.equal(box.open('smtp',s),'mot de passe');assert.throws(()=>box.open('autre',s),/Secret illisible/)
})
test('SMTP : STARTTLS vérifié, identifiants, refus et coupures',async()=>{
  const m=await mailbox({refuse:to=>/^refus/.test(to)}),cfg={host:'localhost',port:m.port,user:'agence',password:'secret é',from:'a@cabinet.ci',ca:cert.cert}
  const line=await smtp(cfg)
  assert.match((await line.send({to:'b@exemple.ci',subject:'Bonjour',text:'Été\n.\nfin'})).reply,/^250 2\.0\.0/)
  await assert.rejects(line.send({to:'refus@exemple.ci',subject:'x',text:'y'}),e=>e.kind==='refus'&&/boîte inconnue/.test(e.message))
  assert.match((await line.send({to:'c@exemple.ci',subject:'x',text:'y'})).reply,/^250/);await line.close()
  assert.equal(m.seen.length,2);assert.ok(m.seen.every(x=>x.secure));assert.equal(body(m.seen[0]),'Été\r\n.\r\nfin')
  await assert.rejects(smtp({...cfg,ca:undefined}),/Connexion au serveur de courriel impossible/)
  await assert.rejects(smtp({...cfg,password:'faux'}),/Identifiants refusés/);m.close()
  const cut=await mailbox({cut:true}),l2=await smtp({...cfg,port:cut.port});await assert.rejects(l2.send({to:'b@exemple.ci',subject:'x',text:'y'}),e=>e.kind==='incertain');cut.close()
  const bad=await mailbox({inject:true});await assert.rejects(smtp({...cfg,port:bad.port}),/inattendue|impossible/);bad.close()
  // Sans chiffrement : toléré sur ce poste seulement s’il est inscrit, jamais ailleurs.
  const clear=await mailbox({tls:false});await (await smtp({...cfg,port:clear.port})).close()
  process.env.LOGIS_PRIVATE_HOSTS='';await assert.rejects(smtp({...cfg,port:clear.port}),/Port SMTP|privée/);await assert.rejects(smtp({...cfg,host:'10.0.0.5',port:587}),/privée/);await assert.rejects(smtp({...cfg,host:'169.254.169.254',port:25}),/privée/)
  process.env.LOGIS_PRIVATE_HOSTS='localhost';clear.close()
})

async function open(run){
  const dir=mkdtempSync(join(tmpdir(),'courrier-')),ca=join(dir,'ca.pem');writeFileSync(ca,cert.cert);process.env.SMTP_CA_FILE=ca
  const app=await application(':memory:'),http=httpServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  http.listen(0,'127.0.0.1');await once(http,'listening')
  const base='http://127.0.0.1:'+http.address().port
  const login=async who=>{
    const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(who)}),{user}=await r.json(),cookie=r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')
    return async(path,data,headers={})=>{const x=await fetch(base+'/api/'+path,{method:data?'POST':'GET',headers:{Cookie:cookie,'X-User-Id':user.id,...(data?{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()}:{}),...headers},body:data&&JSON.stringify(data)});return {status:x.status,body:await x.json().catch(()=>null)}}
  }
  try{await run({base,login})}finally{http.closeAllConnections();http.close();app.close();rmSync(dir,{recursive:true});delete process.env.SMTP_CA_FILE}
}
test('Parcours : rien par défaut, accord, étape, campagne, plafond et désinscription',()=>open(async({base,login})=>{
  const m=await mailbox({refuse:to=>/^refus/.test(to)}),call=await login({space:'land',login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})
  const act=async d=>{const r=await call('courier',d);assert.equal(r.status,200,JSON.stringify(r.body));return r.body},no=async(d,re)=>{const r=await call('courier',d);assert.ok(r.status>=400);assert.match(r.body.error,re)}
  const first=(await call('courier')).body;assert.equal(first.server,null);assert.deepEqual(first.rules,{});assert.equal(first.digest.active,false)
  await no({action:'options',rules:{etape:true}},/Réglez d’abord/);await no({action:'server',host:'10.0.0.1',port:22,from:'a@b.ci'},/Port attendu/)
  const srv={action:'server',host:'localhost',port:m.port,user:'agence',password:'secret é',from:'info@cabinet.ci',fromName:'Cabinet'}
  const set=await act(srv);assert.ok(!JSON.stringify(set).includes('secret é')&&!('secret' in set.server))
  assert.equal((await act({action:'test',to:'moi@cabinet.ci'})).essai.ok,true);assert.equal((await act({action:'test',to:'refus@cabinet.ci'})).essai.ok,false);assert.equal(m.seen.length,1)
  const state=(await call('state?photos=0')).body,mail=[];for(const c of state.contacts.slice(0,3)){const r=await call('contacts',{name:'Essai '+c.id,role:'Prospect',phone:'070000000'+c.id,email:'p'+c.id+'@exemple.ci'});assert.equal(r.status,201);mail.push(r.body)}
  const [a,b,c]=mail
  // Campagne refusée sans adresse publique, sans accord, ou si le nombre annoncé est faux.
  const camp={action:'campaign',title:'Lotissement',subject:'Nouveau lotissement, {nom}',body:'Bonjour {nom}\n{cabinet}',audience:'prospects',confirmed:1}
  await no(camp,/adresse publique/);await act({action:'options',site:'https://gestion.exemple.ci/x'});await no(camp,/n’a donné son accord/)
  await no({action:'allow',contacts:[a.id],purposes:['annonces'],source:''},/Origine/)
  await act({action:'allow',contacts:[a.id,b.id],purposes:['annonces','dossier'],source:'Fiche signée à l’agence'});await no(camp,/a changé : 2/);await no({...camp,body:'{solde}'},/Champ inconnu/)
  await act({...camp,confirmed:2});assert.equal(m.seen.length,1)
  await act({action:'options',cap:2});let lot=await act({action:'claim'});assert.equal(lot.count,1);let sent=await act({action:'deliver',batch:lot.batch});assert.equal(sent.sent,1);assert.equal((await act({action:'claim'})).count,0)
  assert.equal((await act({action:'deliver',batch:lot.batch})).sent,0)
  const got=m.seen.at(-1);assert.match(body(got),/^Bonjour Essai/);assert.ok(!got.data.includes(b.email)||got.to===b.email)
  const link=/https:\/\/gestion\.exemple\.ci\/desinscription\.html#(\S+)/.exec(body(got))[1];assert.match(got.data,/List-Unsubscribe-Post: List-Unsubscribe=One-Click/)
  // Le second destinataire se désinscrit avant son envoi : son message est annulé.
  const other=got.to===a.email?b:a,rest=(await call('courier')).body
  assert.equal(rest.counts.attente,1);assert.ok(!JSON.stringify(rest).includes(link))
  const pub=(t,confirm)=>fetch(base+'/api/unsubscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:t,confirm})})
  const view=await (await pub(link)).json();assert.equal(view.fait,false);assert.ok(!JSON.stringify(view).includes('@'))
  const one=await fetch(base+'/api/unsubscribe/'+link,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'List-Unsubscribe=One-Click'});assert.equal(one.status,200);assert.equal((await pub('1.'+'0'.repeat(48))).status,404)
  await act({action:'disallow',contact:other.id,purpose:'annonces'});await act({action:'options',cap:50});assert.equal((await act({action:'claim'})).count,0)
  const after=(await call('courier')).body;assert.equal(after.audiences.find(x=>x.key==='prospects').count,0);assert.equal(after.counts['annulé'],1)
  // Changement d’étape : rien si la règle est coupée, un message différé sinon.
  const line=(await call('land-rows',{ops:[{op:'add',sheet:'dossiers',cells:{objet:'ACD Bingerville',client:a.id,etape:'Constitution'}}]})).body.rows[0]
  const step=etape=>call('land-rows',{ops:[{op:'set',id:line.id,cells:{etape}}]});await step('Levé');assert.equal((await call('courier')).body.counts.attente,undefined)
  await act({action:'options',rules:{etape:true}});await step('Dessin');await step('Déposé');const wait=(await call('courier')).body.log.filter(l=>l.state==='attente');assert.equal(wait.length,1);assert.match(wait[0].subject,/Déposé/);assert.equal((await act({action:'claim'})).count,0)
  await act({action:'cancel',id:wait[0].id})
  // Passages programmés : jeton obligatoire, comme pour la sauvegarde.
  assert.equal((await fetch(base+'/api/cron/messages')).status,503);process.env.CRON_SECRET='x'.repeat(40)
  for(const p of ['messages','messages/envoi']){assert.equal((await fetch(base+'/api/cron/'+p)).status,403);assert.deepEqual(await (await fetch(base+'/api/cron/'+p,{headers:{Authorization:'Bearer '+process.env.CRON_SECRET}})).json(),{ok:true,count:0})}
  delete process.env.CRON_SECRET
  // Droits : un agent n’accède pas à la messagerie.
  assert.equal((await fetch(base+'/api/courier')).status,401)
  const d=await act({action:'digest'});assert.match(d.body,/SERVICE FONCIER/);assert.ok(!d.body.includes('Essai'));void c
  m.close()
}))

test('Synthèse programmée, passage en ligne en deux temps, sauvegarde et retraits',async()=>{
  const {DatabaseSync}=await import('node:sqlite'),{createCourier,attachCourier,restoreCourier}=await import('./courier.mjs')
  const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE audit(action TEXT,kind TEXT,id TEXT,actor TEXT)')
  const people=[{id:7,name:'Awa',role:'Prospect',email:'awa@exemple.ci',birthDate:'1990-12-28'}],lists={agency:[{id:1,name:'Cabinet',phone:'07'}],contacts:people,payments:[{id:1,date:'2026-12-27',amount:150000}]}
  let now=Date.parse('2026-12-28T07:59:00Z'),fail=null;const sent=[],me={login:'dir',name:'Direction'}
  const c=createCourier(db,{list:k=>lists[k]||[],cloud:true,secrets:secretBox(),service:()=>'rental',clock:()=>now,transport:async()=>({alive:true,send:async m=>{if(fail)throw Object.assign(Error('perdu'),{kind:fail});sent.push(m);return {reply:'250 ok'}},close:async()=>{}})})
  await c.manage({action:'server',host:'smtp.exemple.ci',port:587,from:'a@cabinet.ci'},me);await c.manage({action:'options',site:'https://x.exemple.ci',rules:{anniversaire:true},digest:{active:true,day:1,hour:8,to:['associe@cabinet.ci']}},me)
  await c.manage({action:'allow',contacts:[7],purposes:['annonces'],source:'Fiche'},me)
  assert.equal(c.schedule(),0);now+=120000
  // Passage réservé puis envoyé, sans doublon si l’on repasse.
  assert.deepEqual(c.prepare(),{count:2});assert.equal(sent.length,0);assert.deepEqual(await c.dispatch(),{sent:2});assert.deepEqual(await c.dispatch(),{sent:0});assert.deepEqual(c.prepare(),{count:0})
  assert.match(sent.find(m=>m.to==='associe@cabinet.ci').text,/150 000 FCFA, 1 reçu/);assert.ok(!sent[0].text.includes('FONCIER'));assert.match(sent.find(m=>m.to==='awa@exemple.ci').text,/joyeux anniversaire/)
  // Confirmation perdue : jamais renvoyé sans décision.
  now+=7*86400000;fail='incertain';c.prepare();await c.dispatch();fail=null;now+=60000;assert.equal((await c.tick()),null);const odd=c.overview().log.find(r=>r.state==='incertain');assert.ok(odd)
  await c.manage({action:'again',id:odd.id},me);assert.equal((await c.tick()).sent,1)
  // Une restauration ne rétablit pas un accord retiré depuis.
  const saved={};attachCourier(db,saved);const token=saved.courier.accords[0].token
  assert.equal(c.unsubscribe(token,false).fait,false);c.unsubscribe(token,true);restoreCourier(db,JSON.parse(JSON.stringify(saved.courier)))
  assert.equal(c.overview().audiences.find(a=>a.key==='tous').count,0);now+=1000;await c.manage({action:'allow',contacts:[7],purposes:['annonces'],source:'Nouvelle fiche'},me);assert.equal(c.overview().audiences.find(a=>a.key==='tous').count,1);assert.equal(c.unsubscribe(token,false).fait,false)
  people[0].email='autre@exemple.ci';assert.equal(c.overview().audiences.find(a=>a.key==='tous').count,0);c.forget(7);assert.equal(c.overview().accords.length,0)
})

test('Préproduction : le message attend puis s’annule, seul l’essai part',()=>open(async({login})=>{
  const m=await mailbox(),call=await login({space:'land',login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'}),act=async d=>{const r=await call('courier',d);assert.equal(r.status,200,JSON.stringify(r.body));return r.body}
  process.env.APP_STAGE='preproduction'
  try{
    await act({action:'server',host:'localhost',port:m.port,user:'agence',password:'secret é',from:'info@cabinet.ci',fromName:'Cabinet'});assert.equal((await act({action:'test',to:'moi@cabinet.ci'})).essai.ok,true);assert.equal(m.seen.length,1)
    const c=(await call('contacts',{name:'Essai préprod',role:'Prospect',phone:'0700000099',email:'preprod@exemple.ci'})).body;await act({action:'options',site:'https://gestion.exemple.ci/x'});await act({action:'allow',contacts:[c.id],purposes:['annonces'],source:'Fiche signée'})
    await act({action:'campaign',title:'Essai',subject:'Essai',body:'Bonjour {nom}',audience:'prospects',confirmed:1});const lot=await act({action:'claim'});assert.equal(lot.count,1);assert.equal((await act({action:'deliver',batch:lot.batch})).sent,0);assert.equal(m.seen.length,1,'rien ne sort')
  }finally{delete process.env.APP_STAGE}
}))
