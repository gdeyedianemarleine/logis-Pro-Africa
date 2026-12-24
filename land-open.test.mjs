import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {createHmac,createHash,randomBytes} from 'node:crypto'
import {application} from './server.mjs'
import {publicAddress,hookUrl,landOpen,OPEN} from './land-open.mjs'

async function open(t){
  const app=await application(':memory:'),http=createServer((q,r)=>app.respond(q,r).catch(e=>r.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  http.listen(0,'127.0.0.1');await once(http,'listening');t.after(()=>{http.closeAllConnections();http.close();app.close()})
  const base='http://127.0.0.1:'+http.address().port
  const client=(device=randomBytes(16).toString('hex'))=>{
    let cookie=''
    const call=async(path,data,status=200,headers={})=>{
      const r=await fetch(base+'/api/'+path,{method:data?'POST':'GET',headers:{...(cookie?{cookie}:{}),...(data?{'Content-Type':'application/json'}:{}),'X-Logis-Device':device,...headers},body:data?JSON.stringify(data):undefined})
      const set=r.headers.get('set-cookie');if(set)cookie=set.split(';')[0]
      const raw=await r.text();let out;try{out=JSON.parse(raw)}catch{out=raw}
      assert.equal(r.status,status,path+' '+JSON.stringify(data||'').slice(0,120)+' → '+(out.error||raw.slice(0,200)));return out
    }
    call.device=device;return call
  }
  const lead=client();await lead('auth/login',{space:'land',login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})
  const rows=async sheet=>(await lead('land-rows')).filter(r=>r.sheet===sheet)
  return {client,lead,rows,base}
}
const pdf='data:application/pdf;base64,'+Buffer.from('%PDF-1.4 essai de fichier').toString('base64')

test('portail · périmètre, code, demande sans doublon, réponse, fichiers et révocation',async t=>{
  const {client,lead,rows}=await open(t),guest=client(),plots=await rows('parcelles'),files=await rows('dossiers')
  const scope={parcelles:[plots[0].id],dossiers:[files[0].id]}
  await lead('open',{action:'invite',profile:'Notaire',name:'Étude démo',days:30,scope:{}},422);await lead('open',{action:'invite',profile:'Notaire',name:'Étude démo',days:30,scope:{parcelles:[files[0].id]}},404)
  await lead('open',{action:'invite',profile:'Inconnu',name:'X',days:30,scope},422)
  const a=await lead('open',{action:'invite',profile:'Notaire',name:'Étude démo',days:30,scope}),key={token:a.token,code:a.code}
  await guest('portal',{token:a.token,code:'00000000'},404);await guest('portal',{token:a.token.replace(/^\d+/,'99'),code:a.code},404);await guest('portal',{},404)
  const seen=await guest('portal',key)
  assert.deepEqual([seen.parcelles.length,seen.dossiers.length,seen.ventes.length],[1,1,0]);assert.ok(seen.parcelles[0].niveau&&Array.isArray(seen.parcelles[0].alertes))
  // Rien du propriétaire, du prix ni des autres terrains.
  assert.ok(!/proprietaire|prix"|"note"/.test(JSON.stringify(seen.parcelles)));assert.ok(!JSON.stringify(seen).includes(plots[1].cells.designation))
  const ask={...key,action:'demander',type:'Demande',nature:'Bornage',texte:'Avant signature',parcelle:plots[0].id,key:'essai-0001-abcdef'}
  const first=await guest('portal',ask);await guest('portal',ask);assert.equal((await rows('echanges')).length,1);assert.equal(first.echanges[0].etat,'Nouveau')
  await guest('portal',{...ask,key:'essai-0002-abcdef',parcelle:plots[1].id},403);await guest('portal',{...ask,key:'essai-0003-abcdef',nature:'Expertise immobilière'},422)
  const line=(await rows('echanges'))[0];await lead('land-rows',{ops:[{op:'set',id:line.id,cells:{etat:'Traité',reponse:'Intervention le 12.'}}]},200,{'Idempotency-Key':'reponse-0001'})
  assert.equal((await guest('portal',key)).echanges[0].reponse,'Intervention le 12.')
  await guest('portal',{...key,action:'deposer',file:{name:'cni.pdf',data:pdf}});await guest('portal',{...key,action:'deposer',file:{name:'x.png',data:pdf.replace('application/pdf','image/png')}},422);await guest('portal',{...key,action:'deposer',file:{name:'x.html',data:'data:text/html;base64,PGI+'}},422)
  const sent=await lead('open',{action:'send',id:a.id,file:{name:'plan.pdf',data:pdf}});assert.equal((await guest('portal',{...key,action:'fichier',id:sent.id})).name,'plan.pdf')
  const b=await lead('open',{action:'invite',profile:'Client',name:'Autre',days:7,scope}),other={token:b.token,code:b.code};await guest('portal',{...other,action:'fichier',id:sent.id},404)
  const plain=await guest('portal',other);assert.equal(plain.parcelles[0].niveau,undefined);assert.equal(plain.fichiers.length+plain.echanges.length,0)
  const view=await lead('open');assert.equal(view.partners.length,2);assert.ok(view.log.some(l=>l.action==='Téléchargement'));assert.ok(!JSON.stringify(view).includes(a.token))
  await lead('open',{action:'uninvite',id:a.id});await guest('portal',key,404)
})
test('document vérifiable · public, sans nom ni montant, évolution et révocation',async t=>{
  const {client,lead,rows}=await open(t),guest=client(),plan=(await rows('plans')).find(p=>p.cells.etat==='Validé'),draft=(await rows('plans')).find(p=>p.cells.etat!=='Validé')
  if(draft)await lead('open',{action:'seal',sheet:'plans',ref:draft.id},409)
  const bill=(await rows('factures'))[0],hash=createHash('sha256').update('fichier').digest('hex')
  const s=await lead('open',{action:'seal',sheet:'factures',ref:bill.id,file:hash}),v=await guest('verify-document/'+s.token)
  assert.deepEqual([v.etat,v.reference,v.empreinte,v.evolution],['Émis par le cabinet',bill.cells.reference,hash,false]);assert.ok(!JSON.stringify(v).includes(String(bill.cells.ht)))
  await lead('land-rows',{ops:[{op:'set',id:bill.id,cells:{note:'modifiée'}}]},200,{'Idempotency-Key':'facture-0001'});assert.equal((await guest('verify-document/'+s.token)).evolution,true)
  await lead('open',{action:'unseal',id:s.id,reason:'Remplacée'});const gone=await guest('verify-document/'+s.token);assert.deepEqual([gone.etat,gone.motif],['Révoqué','Remplacée'])
  await guest('verify-document/1.'+'0'.repeat(32),null,404);await guest('verify-document/abc',null,404);await lead('open',{action:'seal',sheet:'variables',ref:1},422)
  if(plan)assert.ok((await lead('open',{action:'seal',sheet:'plans',ref:plan.id})).reference)
})
test('API · clé, registres autorisés, pages, CSV, écriture idempotente et quota',async t=>{
  const {client,lead,rows}=await open(t),bot=client(),head=k=>({Authorization:'Bearer '+k})
  await bot('v1/parcelles',null,401);await bot('v1/parcelles',null,401,head('lpa_1_'+'0'.repeat(48)))
  await lead('open',{action:'key',label:'BI',scope:['variables'],days:30},422);assert.ok(!OPEN.includes('evaluations')&&!OPEN.includes('messages')&&!OPEN.includes('personnel'))
  const ro=(await lead('open',{action:'key',label:'BI',scope:['parcelles','factures'],days:30})).secret,rw=(await lead('open',{action:'key',label:'ERP',scope:['parcelles','factures'],writable:true,days:30})).secret
  const all=(await rows('parcelles')).length,p1=await bot('v1/parcelles?limit=2',null,200,head(ro)),p2=await bot('v1/parcelles?limit=1000&after='+p1.suivant,null,200,head(ro))
  assert.equal(p1.donnees.length+p2.donnees.length,all);assert.equal(p2.suivant,null);assert.ok(typeof p1.donnees[0].indice==='number')
  assert.equal((await bot('v1/parcelles?since=2999-01-01',null,200,head(ro))).donnees.length,0);await bot('v1/parcelles?limit=0',null,400,head(ro));await bot('v1/dossiers',null,403,head(ro))
  const post={lignes:[{designation:'=1+1',commune:'Cocody'}]};await bot('v1/parcelles',post,403,{...head(ro),'Idempotency-Key':'envoi-0001'});await bot('v1/factures',{lignes:[{reference:'X'}]},403,{...head(rw),'Idempotency-Key':'envoi-0002'})
  await bot('v1/parcelles',post,400,head(rw));const w=await bot('v1/parcelles',post,200,{...head(rw),'Idempotency-Key':'envoi-0003'}),again=await bot('v1/parcelles',post,200,{...head(rw),'Idempotency-Key':'envoi-0003'})
  assert.deepEqual([again.rejoue,again.lignes],[true,w.lignes]);assert.equal((await rows('parcelles')).length,all+1)
  await bot('v1/parcelles',{lignes:[{id:(await rows('dossiers'))[0].id,designation:'x'}]},404,{...head(rw),'Idempotency-Key':'envoi-0004'})
  assert.match(await bot('v1/parcelles?format=csv',null,200,head(ro)),/"'=1\+1"/)
  const doc=await bot('v1/openapi.json',null,200,head(ro));assert.equal(doc.openapi,'3.1.0');assert.ok(doc.paths['/parcelles'].post&&!doc.paths['/factures'].post&&!doc.paths['/variables'])
  for(const k of (await lead('open')).keys)await lead('open',{action:'unkey',id:k.id});await bot('v1/parcelles',null,401,head(ro))
})
test('quota · 121e appel refusé',async t=>{
  const {client,lead}=await open(t),bot=client(),{secret}=await lead('open',{action:'key',label:'BI',scope:['zones'],days:7}),h={Authorization:'Bearer '+secret}
  for(let i=0;i<120;i+=20)await Promise.all(Array.from({length:20},()=>bot('v1/zones?limit=1',null,200,h)))
  await bot('v1/zones?limit=1',null,429,h)
})
test('notifications · adresses internes refusées, signature, reprise après échec',async t=>{
  for(const a of ['127.0.0.1','10.1.2.3','172.20.0.1','192.168.1.1','169.254.169.254','100.64.0.1','0.0.0.0','224.0.0.1','::1','::ffff:10.0.0.1','fe80::1','fc00::1','64:ff9b::a00:1','2002:a00:1::','2001:db8::1','x'])assert.equal(publicAddress(a),false,a)
  for(const a of ['8.8.8.8','172.32.0.1','2a00:1450:4007::1'])assert.equal(publicAddress(a),true,a)
  for(const u of ['http://exemple.ci/x','https://localhost/x','https://127.0.0.1/x','https://[::1]/x','https://2130706433/x','https://serveur/x','https://a.internal/x','https://u:p@exemple.ci/','https://exemple.ci:8443/','ftp://exemple.ci'])assert.throws(()=>hookUrl(u),undefined,u)
  assert.equal(hookUrl('https://erp.exemple.ci/avis'),'https://erp.exemple.ci/avis')
  const {DatabaseSync}=await import('node:sqlite'),db=new DatabaseSync(':memory:');t.after(()=>db.close());db.exec('CREATE TABLE audit(action,kind,id,actor);CREATE TABLE idempotency_keys(kind,token)')
  const out=[];let fail=true
  const o=landOpen(db,{list:()=>[],batch(){},agencyId:1,send:async(url,body,headers)=>{out.push({url,body,headers});if(fail)throw Error('Réponse 500');return 200}}),user={name:'D',login:'d'}
  const {secret}=o.manage({action:'hook',url:'https://erp.exemple.ci/avis',scope:['parcelles']},user)
  assert.equal(o.notify([{op:'add',sheet:'parcelles'},{op:'add',sheet:'dossiers'}],[{id:7,sheet:'parcelles',cells:{designation:'Secret'}},{id:8,sheet:'dossiers'}]),1)
  await o.flush();assert.equal(out.length,1);assert.ok(!out[0].body.includes('Secret'));assert.match(o.overview(true).hooks[0].status,/Échec/)
  assert.equal(out[0].headers['X-Logis-Signature'],'sha256='+createHmac('sha256',secret).update(out[0].headers['X-Logis-Date']+'.'+out[0].body).digest('hex'))
  await o.flush();assert.equal(out.length,1);db.exec('UPDATE open_queue SET next=0');fail=false;await o.flush();assert.equal(out[1].body,out[0].body);assert.equal(o.overview(true).hooks[0].waiting,0)
})
test('appareils · effacement à distance, blocage et liste autorisée',async t=>{
  const {client,lead}=await open(t),admin=client();await admin('auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})
  const {code}=await admin('admin/users',{name:'Brigade',role:'foncier',agencyId:1,login:'brigade.essai',password:'EssaiBrigade!2026'}),login={login:'brigade.essai',code,password:'EssaiBrigade!2026'}
  const tablet=client();await tablet('auth/login',login);assert.equal((await tablet('auth/me')).wipe,undefined);await tablet('open',{action:'device-strict',value:true},403)
  const mine=(await lead('open')).devices.find(d=>d.name==='Brigade'),self=(await lead('open')).devices.find(d=>d.here),root=(await lead('open')).devices.find(d=>d.role==='superadmin')
  await lead('open',{action:'device-wipe',id:self.id},409);await lead('open',{action:'device-wipe',id:root.id},403)
  await lead('open',{action:'device-wipe',id:mine.id});await tablet('state',null,401)
  assert.deepEqual(await tablet('auth/me').then(r=>[r.user,r.wipe]),[null,true]);await tablet('auth/login',login,403);await tablet('auth/device-wiped',{});await tablet('auth/device-wiped',{},404);assert.equal((await tablet('auth/me')).wipe,undefined);await tablet('auth/login',login,403)
  await lead('open',{action:'device-strict',value:true});const fresh=client();await fresh('auth/login',login,403);const wait=(await lead('open')).devices.find(d=>d.state==='wait');await lead('open',{action:'device-allow',id:wait.id});await fresh('auth/login',login);await fresh('state')
  // La direction ne peut pas s’enfermer dehors.
  await client()('auth/login',{space:'land',login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})
})
test('sauvegarde · QR conservés, accès fermés, aucun échange transmis à un autre partenaire',async t=>{
  const a=await open(t),b=await open(t),plot=(await a.rows('parcelles'))[0],scope={parcelles:[plot.id]},make=(x,name)=>x.lead('open',{action:'invite',profile:'Client',name,days:30,scope})
  const one=await make(a,'Premier');await a.client()('portal',{token:one.token,code:one.code,action:'demander',type:'Message',texte:'Message privé',key:'essai-sauvegarde-1'})
  const bill=(await a.rows('factures'))[0],s=await a.lead('open',{action:'seal',sheet:'factures',ref:bill.id}),gone=await a.lead('open',{action:'seal',sheet:'factures',ref:bill.id});await a.lead('open',{action:'unseal',id:gone.id,reason:'Annulée'})
  const snapshot=await a.lead('backup/export');assert.ok(!JSON.stringify(snapshot).includes(one.token))
  await b.lead('backup/restore',{mode:'replace',snapshot})
  const guest=b.client(),v=await guest('verify-document/'+s.token);assert.deepEqual([v.etat,v.evolution],['Émis par le cabinet',false]);assert.equal((await guest('verify-document/'+gone.token)).motif,'Annulée')
  await guest('portal',{token:one.token,code:one.code},404);assert.equal((await b.rows('echanges')).length,1)
  const two=await make(b,'Second');assert.ok(two.id>one.id);assert.deepEqual((await guest('portal',{token:two.token,code:two.code})).echanges,[])
})

const ops=(lead,list,key)=>lead('land-rows',{ops:list},200,{'Idempotency-Key':key})
const soon=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10)
test('portail · devis accepté tel que lu, comptes regroupés et créneaux',async t=>{
  const {client,lead,rows}=await open(t),guest=client(),people=(await lead('contacts')).slice(0,3)
  const bill=(c,more={})=>({reference:'DEV-T'+c.id,type:'Devis',client:c.id,date:soon(0),echeance:soon(10),ht:100000,tva:18,etat:'Envoyé',...more})
  const saved=(await ops(lead,[...people.map(c=>({op:'add',sheet:'factures',cells:bill(c)})),{op:'add',sheet:'factures',cells:bill(people[0],{reference:'DEV-BROUILLON',etat:'Brouillon'})},{op:'add',sheet:'factures',cells:bill(people[0],{reference:'DEV-VIEUX',echeance:soon(-1),date:soon(-9)})}],'devis-0001')).rows
  await lead('open',{action:'invite',profile:'Client',name:'Holding',days:30,scope:{clients:[999999]}},404)
  const a=await lead('open',{action:'invite',profile:'Client',name:'Holding',days:30,scope:{clients:[people[0].id,people[1].id]}}),key={token:a.token,code:a.code},seen=await guest('portal',key)
  assert.deepEqual(seen.comptes.sort(),[people[0].name,people[1].name].sort());assert.ok(!JSON.stringify(seen.factures).includes('DEV-T'+people[2].id)&&!JSON.stringify(seen).includes('DEV-BROUILLON'))
  const d=seen.factures.find(f=>f.reference==='DEV-T'+people[0].id),old=seen.factures.find(f=>f.reference==='DEV-VIEUX');assert.equal(d.total,118000);assert.equal(d.compte,people[0].name);assert.equal(old.ouvert,false)
  const yes={...key,action:'repondre',id:d.id,accord:true,lu:true,nom:'Awa Démo',empreinte:d.empreinte,key:'accord-0001-abcdef'}
  await guest('portal',{...yes,lu:false},422);await guest('portal',{...yes,nom:''},422);await guest('portal',{...yes,id:old.id,empreinte:old.empreinte},409);await guest('portal',{...yes,id:saved[2].id},404)
  await ops(lead,[{op:'set',id:d.id,cells:{ht:200000}}],'devis-0002');await guest('portal',yes,409)
  const again=(await guest('portal',key)).factures.find(f=>f.id===d.id),done=await guest('portal',{...yes,empreinte:again.empreinte});assert.equal(done.factures.find(f=>f.id===d.id).etat,'Accepté')
  await guest('portal',{...yes,empreinte:again.empreinte});const proof=(await rows('echanges')).filter(e=>e.cells.type==='Accord');assert.equal(proof.length,1);assert.match(proof[0].cells.texte,/Awa Démo.*236000 FCFA.*[a-f0-9]{64}/)
  await guest('portal',{...yes,accord:false,motif:'Trop cher',empreinte:again.empreinte,key:'accord-0002-abcdef'},409)
  // Un notaire ne voit aucun devis, même pour un dossier partagé.
  const n=await lead('open',{action:'invite',profile:'Notaire',name:'Étude',days:30,scope:{clients:[people[0].id]}});assert.equal((await guest('portal',{token:n.token,code:n.code})).factures.length,0)
  const slots=(await ops(lead,[[2,'09:00'],[0,'10:00'],[3,'11:00']].map(([d,heure])=>({op:'add',sheet:'creneaux',cells:{libelle:'Rendez-vous',date:soon(d),heure,etat:'Libre'}})),'creneaux-0001')).rows
  assert.equal((await guest('portal',key)).creneaux.length,2)
  const take={...key,action:'reserver',id:slots[0].id,motif:'Signature',key:'rdv-0001-abcdefgh'},r=await guest('portal',take);assert.deepEqual([r.creneaux.length,r.rendezvous.length,r.rendezvous[0].annulable],[1,1,true])
  const other={token:n.token,code:n.code};await guest('portal',{...take,...other,key:'rdv-0002-abcdefgh'},409);await guest('portal',{...take,...other,annuler:true,key:'rdv-0003-abcdefgh'},404);await guest('portal',{...take,id:slots[1].id,key:'rdv-0004-abcdefgh'},409)
  assert.ok(!JSON.stringify(await guest('portal',other)).includes('Holding'))
  const back=await guest('portal',{...take,annuler:true,key:'rdv-0005-abcdefgh'});assert.deepEqual([back.creneaux.length,back.rendezvous.length],[2,0])
})
test('page publique · publiée par choix, tarifs actifs, simulateur et questions',async t=>{
  const {client,lead}=await open(t),guest=client();await guest('public-page',{token:'1.'+'0'.repeat(24)},404)
  await ops(lead,[{op:'add',sheet:'tarifs',cells:{prestation:'Bornage essai',forfait:100000,borne:5000,actif:true}},{op:'add',sheet:'tarifs',cells:{prestation:'Tarif retiré',forfait:1}},{op:'add',sheet:'questions',cells:{question:'Combien de temps ?',reponse:'Selon la commune.',publiee:true}},{op:'add',sheet:'questions',cells:{question:'Brouillon interne',reponse:'Non publié'}}],'public-0001')
  const {token}=await lead('open',{action:'publish'}),p=await guest('public-page',{token});assert.equal((await lead('open',{action:'publish'})).token,token)
  const raw=JSON.stringify(p);assert.ok(raw.includes('Bornage essai')&&raw.includes('Combien de temps')&&!raw.includes('Tarif retiré')&&!raw.includes('Brouillon interne')&&!raw.includes('100000'))
  const id=p.tarifs.find(x=>x.nom==='Bornage essai').id,r=await guest('public-page',{token,tarif:id,bornes:4});assert.deepEqual([r.ht,r.tva,r.total],[120000,21600,141600]);await guest('public-page',{token,tarif:id,bornes:-1},422)
  await lead('open',{action:'unpublish',id:1});await guest('public-page',{token},404)
})
test('adresses IP · équipe limitée, direction jamais enfermée ; sorties de fichiers et alerte',async t=>{
  const {client,lead,rows}=await open(t),admin=client();await admin('auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})
  const hire=async(role,login)=>({login,password:'EssaiEquipe!2026',code:(await admin('admin/users',{name:login,role,agencyId:1,login,password:'EssaiEquipe!2026'})).code})
  await lead('open',{action:'device-network',ranges:['abc'],field:false},422);await lead('open',{action:'device-network',ranges:['10.0.0.0/8'],field:false},422)
  await lead('open',{action:'device-network',ranges:['102.67.10.0/24','2001:db8::/48'],field:true})
  const view=await lead('open');assert.deepEqual(view.network.ranges,['102.67.10.0/24','2001:db8::/48']);assert.equal(view.network.here,'127.0.0.1')
  assert.ok((await rows('parcelles')).length,'la direction garde l’accès')
  const desk=await hire('comptable','bureau.essai'),field=await hire('agent','terrain.essai'),from=ip=>({'x-forwarded-for':ip});process.env.VERCEL='1';t.after(()=>{delete process.env.VERCEL})
  const pc=client();await pc('auth/login',desk,403,from('41.0.0.9'));await pc('auth/login',desk,200,from('102.67.10.7, 10.0.0.1'))
  await pc('land-rows',null,200,from('102.67.10.7'));await pc('land-rows',null,401,from('41.0.0.9'));await client()('auth/login',field,200,from('41.0.0.9'))
  await lead('open',{action:'device-network',ranges:['102.67.10.0/24'],field:false});await client()('auth/login',{...field},403,from('41.0.0.9'))
  await lead('open',{action:'device-network',ranges:[],field:false});await pc('land-rows',null,200,from('41.0.0.9'));delete process.env.VERCEL
  for(let i=0;i<15;i++)await lead('land-exports',{name:'plan-'+i+'.dxf'});await lead('land-exports',{name:'plan-16.dxf'});await client()('land-exports',{name:'x'},401)
  const alert=(await rows('alertes')).filter(a=>/Téléchargement massif/.test(a.cells.objet));assert.equal(alert.length,1)
  assert.ok((await lead('audit')).rows.some(a=>a.action==='export'&&a.id==='plan-3.dxf'))
})
test('portail · accord sur un mandat : lecture préalable, empreinte, réponse unique',async t=>{
  const {client,lead,rows}=await open(t),guest=client(),p=await lead('open',{action:'invite',profile:'Client',name:'Client essai',days:30,scope:{parcelles:[(await rows('parcelles'))[0].id],dossiers:[],ventes:[],developments:[],clients:[]}}),me={token:p.token,code:p.code}
  const id=(await lead('open',{action:'send',id:p.id,accord:true,file:{name:'mandat.pdf',data:pdf}})).id,seen=await guest('portal',me),f=seen.fichiers.find(x=>x.way==='accord'),yes={...me,action:'accorder',id:f.id,sha:f.sha,accord:true,lu:true,nom:'Client Essai'}
  await guest('portal',yes,422);await guest('portal',{...me,action:'fichier',id:f.id});await guest('portal',{...yes,sha:'0'.repeat(64)},409);await guest('portal',{...yes,lu:false},422)
  assert.equal((await guest('portal',yes)).fichiers.find(x=>x.id===f.id).way,'accepté');await guest('portal',yes,409);const e=(await rows('echanges')).find(r=>r.cells.nature==='Document accepté');assert.ok(e.cells.texte.includes(f.sha))
})
