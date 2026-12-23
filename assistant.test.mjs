import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {passages,rank,terms} from './assistant.mjs'
import {application} from './server.mjs'

// Règlement fictif, écrit pour l’essai : aucun texte de loi n’est imité.
const TEXTE=`RÈGLEMENT FICTIF D’ESSAI DU CABINET
Texte inventé pour les tests automatiques.
CHAPITRE I
Des archives
Article premier. - Les plans d’essai sont rangés dans l’armoire verte.
Article 2 : Une réclamation d’essai est déposée dans un délai de 17 jours ouvrés.
Elle est signée par le client. Voir l’article 1 pour le rangement.
Article 3
Le registre des clés fictives est relu chaque vendredi.`

test('Textes : découpage par article, contenu exact et recherche',()=>{
  const p=passages(TEXTE);assert.deepEqual(p.map(x=>x.label),['Préambule','Article premier','Article 2','Article 3'])
  for(const x of p)for(const l of x.text.split('\n'))assert.ok(TEXTE.includes(l))
  const long='a'.repeat(5000)+'. '+'mot '.repeat(1200);assert.equal(passages(long).map(x=>x.text).join('').replace(/\s/g,''),long.replace(/\s/g,''));assert.ok(passages(long).every(x=>x.text.length<=1600))
  const docs=p.map(x=>{const w=terms(x.label+' '+x.text),count=new Map();w.forEach(t=>count.set(t,(count.get(t)||0)+1));return {...x,size:w.length,count}})
  assert.equal(rank(docs,'Quel est le délai pour une réclamation ?')[0].label,'Article 2');assert.equal(rank(docs,'Que dit l’article 3 ?')[0].label,'Article 3');assert.deepEqual(rank(docs,'recette de gâteau au chocolat'),[]);assert.deepEqual(rank(docs,'le de la'),[])
})
test('Assistant : désactivé sans modèle, citations contrôlées, brouillon limité aux fiches choisies',async()=>{
  const seen=[];let reply='',code=200
  const llm=createServer((q,r)=>{let b='';q.on('data',c=>b+=c).on('end',()=>{seen.push({url:q.url,auth:q.headers.authorization,body:JSON.parse(b)});if(code===302)return r.writeHead(302,{Location:'http://169.254.169.254/'}).end();r.writeHead(code,{'Content-Type':'application/json'}).end(JSON.stringify({choices:[{message:{content:reply}}]}))})});llm.listen(0,'127.0.0.1');await once(llm,'listening')
  const port=llm.address().port;process.env.LOGIS_PRIVATE_HOSTS='127.0.0.1:'+port
  const app=await application(':memory:'),http=createServer((q,r)=>app.respond(q,r).catch(e=>r.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))));http.listen(0,'127.0.0.1');await once(http,'listening')
  try{
    const base='http://127.0.0.1:'+http.address().port+'/api/'
    const r=await fetch(base+'auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({space:'land',login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})}),cookie=r.headers.get('set-cookie').split(';')[0]
    const call=async(path,data,want=200)=>{const x=await fetch(base+path,{method:data?'POST':'GET',headers:{cookie,...(data?{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()}:{})},body:data&&JSON.stringify(data)}),b=await x.json();assert.equal(x.status,want,JSON.stringify(b));return b},ask=(d,w)=>call('assistant-query',d,w)
    assert.equal((await call('assistant')).model,null);assert.match((await ask({action:'answer',question:'délai de réclamation'})).why,/Aucun texte/)
    await call('assistant',{action:'import',title:'Règlement fictif',source:'',body:TEXTE},422);await call('assistant',{action:'import',title:'Règlement fictif',source:'Écrit pour l’essai',body:TEXTE});await call('assistant',{action:'import',title:'Double',source:'x',body:TEXTE},409)
    const hit=await ask({action:'search',question:'délai de réclamation'});assert.equal(hit.found[0].label,'Article 2');assert.ok(TEXTE.includes(hit.found[0].text))
    await ask({action:'answer',question:'délai de réclamation'},409);assert.equal(seen.length,0)
    // Adresses : privée non inscrite, autre port, http public et redirection refusés.
    for(const url of ['http://169.254.169.254/v1','http://127.0.0.1:1/v1','http://example.com/v1']){await call('assistant',{action:'model',url,model:'m'});assert.equal((await call('assistant',{action:'test'})).model.tested.ok,false)}
    await call('assistant',{action:'model',url:'ftp://x/v1',model:'m'},422)
    const set=await call('assistant',{action:'model',url:'http://127.0.0.1:'+port,model:'libre',token:'jeton-secret'});assert.equal(set.model.url,'http://127.0.0.1:'+port+'/v1');assert.ok(!JSON.stringify(set).includes('jeton-secret'))
    code=302;assert.equal((await call('assistant',{action:'test'})).model.tested.ok,false);code=200;reply='prêt';assert.equal((await call('assistant',{action:'test'})).model.tested.reply,'prêt');assert.equal(seen.at(-1).auth,'Bearer jeton-secret');assert.equal(seen.at(-1).url,'/v1/chat/completions')
    const n=seen.length;assert.match((await ask({action:'answer',question:'recette de gâteau au chocolat'})).why,/Aucun passage/);assert.equal(seen.length,n)
    reply='Le délai est de 17 jours ouvrés [1].';const good=await ask({action:'answer',question:'délai de réclamation'});assert.equal(good.answer,reply);assert.deepEqual(good.unsure,[]);assert.ok(good.found[0].text.includes('17 jours'))
    reply='Le délai est de 30 jours [1].';assert.deepEqual((await ask({action:'answer',question:'délai de réclamation'})).unsure,['30'])
    for(reply of ['Le délai est de 17 jours.','Voir [9].'])assert.match((await ask({action:'answer',question:'délai de réclamation'})).why,/écartée/)
    reply='AUCUNE REPONSE';assert.match((await ask({action:'answer',question:'délai de réclamation'})).why,/ne trouve pas/)
    // Brouillon : seules les fiches choisies partent, sans téléphone ni pièce.
    const person=await call('contacts',{name:'Awa Essai',role:'Prospect',phone:'0700000099',email:'awa@exemple.ci',idNumber:'CI-SECRET-1'},201)
    const line=(await call('land-rows',{ops:[{op:'add',sheet:'dossiers',cells:{objet:'ACD Bingerville',client:person.id,etape:'Constitution',note:'Note interne secrète'}}]})).rows[0]
    const list=(await ask({action:'records',q:'bingerville acd'})).records;assert.ok(list.some(x=>x.key==='l:'+line.id));const keys=['l:'+line.id,'contacts:'+person.id]
    reply='Bonjour Awa Essai, votre dossier coûte 450 000 FCFA.';const d=await ask({action:'draft',type:'courrier',wish:'Informer le client',records:keys}),sent=JSON.stringify(seen.at(-1).body);assert.deepEqual(d.unsure,['450000']);assert.match(sent,/ACD Bingerville/);assert.match(sent,/Awa Essai/);assert.ok(!/0700000099|awa@|CI-SECRET|secrète/.test(sent))
    await ask({action:'draft',type:'courrier',wish:'x',records:['l:999999']},404);await ask({action:'draft',type:'courrier',wish:'x',records:['users:1']},404);await ask({action:'draft',type:'courrier',wish:'x',records:[]},422)
    // Compte de consultation : interroge, ne règle rien.
    code=500;await ask({action:'draft',type:'rapport',wish:'x',records:keys},502)
    // Sauvegarde complète et restauration.
    const kept=await call('assistant');const removed=await call('assistant',{action:'remove',id:kept.texts[0].id});assert.equal(removed.texts.length,0)
  }finally{http.closeAllConnections();http.close();app.close();llm.closeAllConnections();llm.close()}
})
test('Textes et accords : sauvegarde complète, contrôle et restauration',async()=>{
  const {DatabaseSync}=await import('node:sqlite'),{createBackupService}=await import('./backup.mjs'),{createAssistant}=await import('./assistant.mjs'),{createCourier}=await import('./courier.mjs'),{secretBox}=await import('./outbound.mjs')
  const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE records(kind TEXT,id INTEGER,data TEXT,PRIMARY KEY(kind,id));CREATE TABLE counters(kind TEXT PRIMARY KEY,n INTEGER);CREATE TABLE receipts(seq INTEGER PRIMARY KEY,token TEXT,payload TEXT,paymentId INTEGER);CREATE TABLE audit(seq INTEGER PRIMARY KEY,at TEXT DEFAULT CURRENT_TIMESTAMP,action TEXT,kind TEXT,id TEXT,actor TEXT)')
  const add=(k,d)=>db.prepare('INSERT INTO records VALUES(?,?,?)').run(k,d.id,JSON.stringify(d)),list=k=>db.prepare('SELECT data FROM records WHERE kind=?').all(k).map(r=>JSON.parse(r.data)),me={login:'d',name:'D'}
  add('agency',{id:1,name:'A'});add('contacts',{id:5,name:'Awa',email:'awa@exemple.ci'})
  const box=secretBox(),a=createAssistant(db,{list,secrets:box,can:()=>true,service:()=>null,rows:()=>[]}),c=createCourier(db,{list,agencyId:1,secrets:box,service:()=>null})
  await a.manage({action:'import',title:'Règlement fictif',source:'Essai',body:TEXTE},me);await c.manage({action:'allow',contacts:[5],purposes:['dossier'],source:'Fiche'},me)
  const service=createBackupService(db,{agencyName:'A',agencyId:1,kinds:['agency','contacts']}),copy=JSON.parse(JSON.stringify(service.createSnapshot({actor:'Essai'})))
  assert.equal(copy.data.lawTexts.length,1);await a.manage({action:'remove',id:1},me);db.exec('DELETE FROM courier_accords')
  service.restoreSnapshot(copy,{mode:'replace',actor:'Essai'});assert.equal(a.overview().texts[0].passages,4);assert.equal(c.overview().accords.length,1)
})
