import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'node:http'
import {createHmac} from 'node:crypto'
import {once} from 'node:events'
import {application} from './server.mjs'
import {pdf} from './pdf-lite.mjs'
import {landPayable} from './land-pay.mjs'

const SECRET='sk_test_essaiessai'
export async function lab(run){
  const real=globalThis.fetch,calls=[],bank=new Map()
  // Prestataire imité dans le test seulement : réponses au format documenté, aucun appel réseau.
  globalThis.fetch=async(url,o={})=>{
    const u=String(url);if(!u.startsWith('https://api.paystack.co/'))return real(url,o)
    calls.push({url:u,...o})
    if(u.endsWith('/initialize')){const b=JSON.parse(o.body);bank.set(b.reference,{...b,status:'abandoned'});return new Response(JSON.stringify({status:true,data:{authorization_url:'https://checkout.paystack.com/abc',access_code:'abc',reference:b.reference}}))}
    const t=bank.get(decodeURIComponent(u.split('/').at(-1)));if(!t)return new Response('{}',{status:404})
    return new Response('{"status":true,"data":{"id":'+(9007199254740993n+BigInt([...bank.keys()].indexOf(t.reference)))+',"domain":"test","status":"'+t.status+'","reference":"'+t.reference+'","amount":'+(t.paid??t.amount)+',"currency":"XOF","paid_at":"'+new Date().toISOString()+'"}}')
  }
  const app=await application(':memory:'),http=createServer((q,r)=>app.respond(q,r).catch(e=>r.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))));http.listen(0,'127.0.0.1');await once(http,'listening')
  const origin='http://127.0.0.1:'+http.address().port
  const login=async space=>{const r=await real(origin+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({space,login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})}),cookie=r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')
    return async(method,path,data,want=200,re)=>{const x=await real(origin+'/api/'+path,{method,headers:{cookie,...(data?{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()}:{})},body:data&&JSON.stringify(data)}),b=await x.json().catch(()=>null);assert.equal(x.status,want,method+' '+path+' '+JSON.stringify(b));if(re)assert.match(b.error,re);return b}}
  const open=async(path,data,want=200,re)=>{const x=await real(origin+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),b=await x.json();assert.equal(x.status,want,path+' '+JSON.stringify(b));if(re)assert.match(b.error||b.refus,re);return b}
  const hook=async(reference,key=SECRET)=>{const raw=JSON.stringify({event:'charge.success',data:{reference}});return (await real(origin+'/api/webhook/paystack',{method:'POST',headers:{'Content-Type':'application/json','x-paystack-signature':createHmac('sha512',key).update(raw).digest('hex')},body:raw})).status}
  try{await run({login,open,hook,bank,calls,origin})}finally{globalThis.fetch=real;http.closeAllConnections();http.close();app.close()}
}
const read=f=>Buffer.from(f.data,'base64').toString('latin1')

test('PDF : table des objets exacte, accents et texte échappé',()=>{
  const b=pdf('Essai (é)',[{h1:'Été œuvre'},{p:'mot '.repeat(900)},{table:{head:['A','B'],widths:[1,1],rows:Array.from({length:80},(_,i)=>['Ligne '+i,'1 000 FCFA'])}}]),s=b.toString('latin1')
  assert.match(s,/^%PDF-1\.4/);assert.ok(s.includes('Essai \\(\xe9\\)'));const x=+s.match(/startxref\n(\d+)/)[1];assert.equal(s.slice(x,x+4),'xref')
  const at=[...s.slice(x).matchAll(/^(\d{10}) 00000 n/gm)].map(m=>+m[1]);at.forEach((n,i)=>assert.ok(s.slice(n).startsWith((i+1)+' 0 obj')));assert.ok(+s.match(/\/Count (\d+)/)[1]>=3)
})
test('Sommes foncières payables : exigible, prochaine échéance, solde et facture',()=>{
  const rows=[{id:1,sheet:'ventes',cells:{reference:'V1',date:'2026-01-10',prix:1000,apport:100,mois:3,etat:'Réservation',client:7}},{id:2,sheet:'reglements',cells:{vente:1,montant:150,date:'2026-01-10'}},{id:3,sheet:'factures',cells:{reference:'F1',type:'Facture',etat:'Émise',ht:500}}]
  const q=(c,a='vente',t=1)=>landPayable(rows,a,t,c,'2026-02-15');assert.deepEqual(q().choices.map(c=>[c.type,c.montant]),[['exigible',250],['prochaine',550],['solde',850]]);assert.equal(q().amount,250);assert.equal(q({montant:9999}).amount,850);assert.equal(q(undefined,'facture',3).amount,500)
  assert.throws(()=>q({type:'autre'}),/plus disponible/)
})
test('Portails locatifs : accès, isolement, blocage, quittance et relevé',()=>lab(async({login,open})=>{
  const call=await login('rental'),land=await login('land'),st=await call('GET','state?photos=0'),pay=st.payments.find(p=>!p.rejectedAt),lease=st.leases.find(l=>l.id===pay.leaseId),tenant=st.contacts.find(c=>c.id===lease.tenantId),home=st.properties.find(p=>p.id===lease.propertyId),owner=st.contacts.find(c=>c.id===home.ownerId)
  await land('GET','rental-access',null,403);await land('POST','rental-access',{action:'invite',contact:tenant.id,days:30},403)
  const prospect=st.contacts.find(c=>c.role==='Prospect');if(prospect)await call('POST','rental-access',{action:'invite',contact:prospect.id,days:30},422)
  const a=await call('POST','rental-access',{action:'invite',contact:tenant.id,days:30}),at={token:a.token,code:a.code},v=await open('rent-portal',at)
  assert.equal(v.profil,'Locataire');assert.equal(v.nom,tenant.name);assert.ok(v.baux.every(b=>st.leases.find(l=>l.id===b.id).tenantId===tenant.id));assert.equal(v.enLigne,false)
  const others=st.contacts.filter(c=>c.id!==tenant.id&&c.name.length>5),flat=JSON.stringify({...v,cabinet:0});for(const c of others)assert.ok(!flat.includes(c.name),c.name)
  const receipt=await open('rent-portal',{...at,action:'quittance',id:pay.id});assert.equal(receipt.type,'application/pdf');assert.match(read(receipt),/%PDF/);assert.ok(read(receipt).includes(pay.receipt))
  const alien=st.payments.find(p=>st.leases.find(l=>l.id===p.leaseId)?.tenantId!==tenant.id);await open('rent-portal',{...at,action:'quittance',id:alien.id},404);await open('rent-portal',{...at,action:'releve'},403);await open('rent-portal',{...at,action:'payer',bail:alien.leaseId,mois:1},404)
  // Propriétaire : aucun nom de locataire, relevé en PDF.
  const o=await call('POST','rental-access',{action:'invite',contact:owner.id,days:90}),ot={token:o.token,code:o.code},w=await open('rent-portal',ot);assert.ok(w.biens.every(b=>st.properties.find(p=>p.id===b.id).ownerId===owner.id))
  for(const c of st.contacts.filter(c=>c.role==='Locataire'))assert.ok(!JSON.stringify(w).includes(c.name));assert.equal(w.totaux.net,w.totaux.encaisse+w.totaux.meuble-w.totaux.depenses-w.totaux.commission);assert.equal(w.biens.reduce((n,b)=>n+b.encaisse,0),w.totaux.encaisse)
  assert.match(read(await open('rent-portal',{...ot,action:'releve',annee:w.annee})),/%PDF/);await open('rent-portal',{...ot,action:'quittance',id:pay.id},403)
  // Codes faux : cinq essais, puis pause même avec le bon code ; un nouvel accès remplace l’ancien.
  const bad=String(+a.code===12345678?12345679:12345678);for(let i=0;i<4;i++)await open('rent-portal',{...at,code:bad},200,/incorrect/);await open('rent-portal',{...at,code:bad},200,/Trop de codes/);await open('rent-portal',at,200,/Trop de codes/)
  await open('rent-portal',{token:'1.'+'a'.repeat(64),code:'12345678'},200,/incorrect/);await open('rent-portal',{token:'9.'+'a'.repeat(64),code:'12345678'},200,/incorrect/)
  const b=await call('POST','rental-access',{action:'invite',contact:tenant.id,days:30});await open('rent-portal',at,200,/incorrect/);await open('rent-portal',{token:b.token,code:b.code})
  const list=await call('GET','rental-access');assert.ok(!JSON.stringify(list).includes(b.token)&&!JSON.stringify(list).includes(b.code));assert.ok(list.journal.some(j=>j.action==='Quittance')===false)
  await call('POST','rental-access',{action:'revoke',id:b.id});await open('rent-portal',{token:b.token,code:b.code},200,/incorrect/)
}))
test('Paiement en ligne : clé, montant du serveur, signature, écriture unique et somme à traiter',()=>lab(async({login,open,hook,bank,calls})=>{
  const call=await login('rental'),st=await call('GET','state?photos=0'),now=new Date().toISOString().slice(0,10)
  const home=await call('POST','properties',{name:'Studio paiement',type:'Studio',address:'Rue 1',city:'Abidjan',rooms:1,rent:50000,ownerId:st.contacts.find(c=>c.role==='Propriétaire').id},201),tenantId=(await call('POST','contacts',{name:'Locataire essai',role:'Locataire',phone:'0700000000'},201)).id
  const lease=await call('POST','leases',{propertyId:home.id,tenantId,start:now.slice(0,8)+'01',end:(+now.slice(0,4)+1)+'-12-28',rent:50000,deposit:0,advance:0,dueDay:1},201)
  await call('POST','pay-links',{action:'create',area:'loyer',target:lease.id},409,/Aucune clé/);await call('POST','pay-links',{action:'key',secret:'sk_live_essaiessai'},422,/sk_test_/)
  const set=await call('POST','pay-links',{action:'key',secret:SECRET});assert.equal(set.pret,true);assert.ok(!JSON.stringify(set).includes(SECRET))
  // La saisie manuelle de ce mode reste refusée.
  await call('POST','payments',{leaseId:lease.id,month:now.slice(0,7),amount:50000,date:now,method:'Paystack',reference:'X'},422)
  const link=await call('POST','pay-links',{action:'create',area:'loyer',target:lease.id,choice:{mois:2}}),seen=await open('pay-page',{token:link.token});assert.equal(seen.montant,100000);assert.equal(seen.etat,'ouvert')
  await open('pay-page',{token:link.token,action:'payer',email:'client@example.com'},409,/adresse publique/);await call('POST','courier',{action:'options',site:'https://gestion.example.com'})
  await open('pay-page',{token:link.token,action:'payer',email:'client@example.com',amount:1});const first=[...bank.keys()][0];assert.equal(bank.get(first).amount,10000000);assert.equal(bank.get(first).currency,'XOF');assert.equal(calls[0].headers.Authorization,'Bearer '+SECRET)
  assert.equal((await open('pay-page',{action:'retour',reference:first})).retour,'non confirmé');assert.equal(await hook(first,'mauvaise-cle'),401);assert.equal(await hook(first),200)
  // Montant différent chez le prestataire : aucune écriture.
  Object.assign(bank.get(first),{status:'success',paid:100});assert.equal((await open('pay-page',{action:'retour',reference:first})).retour,'non confirmé');delete bank.get(first).paid
  const [x,y,z]=await Promise.all([hook(first),hook(first),open('pay-page',{action:'retour',reference:first})]);assert.deepEqual([x,y,z.retour],[200,200,'reçu'])
  const after=await call('GET','state?photos=0'),mine=after.payments.filter(p=>p.leaseId===lease.id);assert.equal(mine.length,2);assert.ok(mine.every(p=>p.method==='Paystack'&&p.reference===first&&p.amount===50000&&/^RL-/.test(p.receipt)));assert.equal((await open('pay-page',{token:link.token})).etat,'payé')
  await open('pay-page',{token:link.token,action:'payer',email:'client@example.com'},409,/déjà reçu/)
  // Loyer réglé autrement entre-temps : la somme reçue en ligne attend une décision, aucun trop-perçu n’est écrit.
  const second=await call('POST','pay-links',{action:'create',area:'loyer',target:lease.id,choice:{mois:1}});await open('pay-page',{token:second.token,action:'payer',email:'client@example.com'});const ref=[...bank.keys()].at(-1),month=mine.map(p=>p.month).sort().at(-1),nextMonth=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),1)).toISOString().slice(0,7)
  await call('POST','payments',{leaseId:lease.id,month:nextMonth,amount:50000,date:now,method:'Virement',reference:'VIR-9'},201);bank.get(ref).status='success';assert.equal(await hook(ref),200)
  let view=await call('GET','pay-links'),t=view.liens.flatMap(l=>l.essais).find(e=>e.reference===ref);assert.equal(t.state,'à traiter');await open('pay-page',{token:second.token,action:'payer',email:'client@example.com'},409,/déjà reçu/)
  await call('POST','pay-links',{action:'assign',reference:ref});view=await call('GET','pay-links');t=view.liens.flatMap(l=>l.essais).find(e=>e.reference===ref);assert.equal(t.state,'payé');assert.equal((await call('GET','state?photos=0')).payments.filter(p=>p.reference===ref).length,1);await call('POST','pay-links',{action:'assign',reference:ref},404)
  await open('pay-page',{action:'retour',reference:'LPA-1-'+'0'.repeat(32)},404)
  // Portail du locataire : le lien créé vaut un jour et reprend le montant du serveur.
  const a=await call('POST','rental-access',{action:'invite',contact:tenantId,days:30}),p=await open('rent-portal',{token:a.token,code:a.code,action:'payer',bail:lease.id,mois:1,montant:1});assert.equal((await open('pay-page',{token:p.lien})).montant,50000)
}))
test('Paiement foncier : règlement unique au registre, mode réservé',()=>lab(async({login,open,hook,bank})=>{
  const call=await login('land'),st=await call('GET','state?photos=0'),now=new Date().toISOString().slice(0,10),add=ops=>call('POST','land-rows',{ops,key:crypto.randomUUID()})
  const client=st.contacts[0].id,sale=(await add([{op:'add',sheet:'ventes',cells:{reference:'V-ESSAI',client,date:now,prix:900000,apport:300000,mois:3,etat:'Réservation'}}])).rows[0]
  await call('POST','land-rows',{key:crypto.randomUUID(),ops:[{op:'add',sheet:'reglements',cells:{reference:'R',date:now,vente:sale.id,montant:5,mode:'Paiement en ligne (Paystack)'}}]},422,/réservé/)
  await call('POST','pay-links',{action:'key',secret:SECRET});await call('POST','courier',{action:'options',site:'https://gestion.example.com'});await call('POST','pay-links',{action:'create',area:'loyer',target:1},403)
  const q=await call('POST','pay-links',{action:'quote',area:'vente',target:sale.id});assert.deepEqual(q.choix.map(c=>c.montant),[300000,200000+300000,900000].map((n,i)=>i===1?500000:n))
  const l=await call('POST','pay-links',{action:'create',area:'vente',target:sale.id,choice:{type:'exigible'}});await open('pay-page',{token:l.token,action:'payer',email:'client@example.com'});const ref=[...bank.keys()][0];bank.get(ref).status='success';assert.equal(await hook(ref),200);assert.equal(await hook(ref),200)
  const rows=(await call('GET','state?photos=0')).landRows.filter(r=>r.sheet==='reglements'&&r.cells.vente===sale.id);assert.equal(rows.length,1);assert.equal(rows[0].cells.montant,300000);assert.equal(rows[0].cells.reference,ref)
}))
