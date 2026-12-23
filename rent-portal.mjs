// Portails du propriétaire et du locataire · accès réels, personnels et révocables, réservés à la gestion locative.
// Jeton de 256 bits gardé sous forme d’empreinte, code remis à part, échéance, journal et blocage après plusieurs codes faux.
import './public/rent-months.js'
import './public/bilan-core.js'
import './public/stays-core.js'
import {createHash,randomBytes,randomInt} from 'node:crypto'
import {rejectedChecks} from './finance.mjs'
import {rentDue} from './rent-due.mjs'
import {rentAt} from './lease-life.mjs'
import {pdf} from './pdf-lite.mjs'

function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const sha=v=>createHash('sha256').update(v).digest('hex'),TOKEN=/^\d{1,15}\.[a-f0-9]{64}$/
export const ACCESS_DAYS=[30,90,180,365],TRIES=5,PAUSE=15*60000,LIMIT=20
const WRONG='Accès indisponible ou code incorrect.'
const show=d=>d?d.split('-').reverse().join('/'):'—',fcfa=n=>Math.round(n).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g,' ')+' FCFA'
const NAMES=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'],monthName=m=>NAMES[+m.slice(5)-1]+' '+m.slice(0,4)
const next=m=>m.endsWith('-12')?(+m.slice(0,4)+1)+'-01':m.slice(0,5)+String(+m.slice(5)+1).padStart(2,'0')

export function dueDate(lease,month){const d=month+'-'+String(lease.dueDay).padStart(2,'0');return d<lease.start?lease.start:d>lease.end?lease.end:d}
// Situation d’un bail mois par mois, chèques rejetés exclus.
export function ledger(state,lease,{today,ahead=0}){
  const bad=rejectedChecks(state.caseFiles),paid=new Map()
  for(const p of state.payments)if(p.leaseId===lease.id&&!bad.has(p.id))paid.set(p.month,(paid.get(p.month)||0)+p.amount)
  const rows=[];let extra=0
  for(let m=lease.start.slice(0,7);m<=lease.end.slice(0,7)&&rows.length<720;m=next(m)){
    const due=dueDate(lease,m),late=due<=today;if(!late&&extra>=ahead)break
    if(!late)extra++
    const amount=rentDue(state,lease,m),got=paid.get(m)||0
    rows.push({month:m,due,amount,paid:got,rest:Math.max(0,amount-got),late})
  }
  return rows
}
export function receiptPdf(payment,{rejected=false,site=''}={}){
  check(!rejected,'Ce chèque a été rejeté. Aucune quittance n’est disponible.',409)
  const s=payment.snapshot||{},full=(s.balance??0)===0,title=full?'Quittance de loyer':'Reçu de paiement partiel'
  return pdf(title+' '+payment.receipt,[
    {h1:title},{p:'N° '+payment.receipt},{gap:6},
    {h2:s.agency?.name||'Agence'},{small:[s.agency?.address,s.agency?.phone,s.agency?.email].filter(Boolean).join(' · ')},
    {h2:'Détail'},{facts:[['Locataire',s.tenant?.name||'—'],['Propriétaire',s.owner?.name||'—'],['Bien',[s.property?.name,s.property?.address].filter(Boolean).join(', ')||'—'],['Mois réglé',monthName(payment.month)],['Loyer du mois',fcfa(s.netRent??s.lease?.rent??payment.amount)],
      ['Montant reçu',fcfa(payment.amount)],['Reste dû pour ce mois',fcfa(s.balance??0)],['Date du paiement',show(payment.date)],['Mode de paiement',payment.method+(payment.reference?' · '+payment.reference:'')]]},
    {gap:10},{p:full?'L’agence reconnaît avoir reçu la somme indiquée au titre du loyer de ce mois, sous réserve de l’encaissement effectif.':'Ce reçu constate un paiement partiel. Il ne vaut pas quittance pour le mois entier.'},
    ...(payment.verificationToken&&site?[{gap:6},{small:'Vérifier ce document : '+site+'/api/verify-receipt/'+payment.verificationToken}]:[])
  ])
}

export function rentPortal(db,{list,agencyId=1,pay,siteUrl=()=>'',service=()=>null,clock=Date.now}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS rental_access(id INTEGER PRIMARY KEY AUTOINCREMENT,profile TEXT NOT NULL,contact INTEGER NOT NULL,token TEXT UNIQUE NOT NULL,code TEXT NOT NULL,expires INTEGER NOT NULL,created TEXT NOT NULL,author TEXT NOT NULL,
      seen TEXT,fails INTEGER NOT NULL DEFAULT 0,misses INTEGER NOT NULL DEFAULT 0,locked INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS rental_access_log(seq INTEGER PRIMARY KEY AUTOINCREMENT,access INTEGER NOT NULL,at TEXT NOT NULL,action TEXT NOT NULL,detail TEXT NOT NULL);`)
  const iso=()=>new Date(clock()).toISOString(),today=()=>iso().slice(0,10)
  const audit=(action,id,actor)=>db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES(?,'portail_locatif',?,?)").run(action,String(id),actor)
  const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
  const snapshot=()=>Object.fromEntries(['contacts','properties','leases','payments','mandates','expenses','payouts','caseFiles','stays','taxRules','tickets','agency','unitPlaces','rentRevisions','reconciliations'].map(k=>[k,list(k)]))
  const note=(a,action,detail='')=>{
    db.prepare('INSERT INTO rental_access_log(access,at,action,detail) VALUES(?,?,?,?)').run(a.id,iso(),action,String(detail).slice(0,200))
    db.prepare('DELETE FROM rental_access_log WHERE access=? AND seq NOT IN (SELECT seq FROM rental_access_log WHERE access=? ORDER BY seq DESC LIMIT 300)').run(a.id,a.id)
  }
  const secretCode=(token,code)=>sha(token+'|'+code)
  function invite(data,user){
    check(ACCESS_DAYS.includes(data.days),'Durée d’accès invalide.')
    const c=list('contacts').find(x=>x.id===data.contact&&!x.anonymizedAt);check(c,'Contact introuvable.',404)
    check(['Propriétaire','Locataire'].includes(c.role),'Choisissez un propriétaire ou un locataire.')
    check(c.role==='Propriétaire'?list('properties').some(p=>p.ownerId===c.id):list('leases').some(l=>l.tenantId===c.id),c.role==='Propriétaire'?'Aucun bien n’est rattaché à ce propriétaire.':'Aucun bail n’est rattaché à ce locataire.')
    check(db.prepare('SELECT count(*) AS n FROM rental_access').get().n<2000,'Limite de 2 000 accès atteinte. Retirez les anciens.',409)
    const token=agencyId+'.'+randomBytes(32).toString('hex'),code=String(randomInt(10000000,100000000)),expires=clock()+data.days*86400000
    return tx(()=>{
      // Un nouvel accès remplace le précédent de la même personne.
      for(const o of db.prepare('SELECT id FROM rental_access WHERE contact=?').all(c.id))drop(o.id)
      const id=Number(db.prepare('INSERT INTO rental_access(profile,contact,token,code,expires,created,author) VALUES(?,?,?,?,?,?,?)').run(c.role,c.id,sha(token),secretCode(token,code),expires,iso(),user.name).lastInsertRowid)
      audit('create',id,user.login);return {id,token,code,expires}
    })
  }
  const drop=id=>{db.prepare('DELETE FROM rental_access_log WHERE access=?').run(id);return db.prepare('DELETE FROM rental_access WHERE id=?').run(id).changes}
  // Un refus est rendu comme une réponse, pour que le décompte des codes faux soit conservé partout.
  function enter({token,code}){
    const a=TOKEN.test(String(token))&&db.prepare('SELECT * FROM rental_access WHERE token=? AND expires>?').get(sha(token),clock())
    if(!a||service()==='land')return {refus:WRONG}
    if(a.misses>=LIMIT)return {refus:'Cet accès est bloqué après trop de codes faux. Demandez un nouvel accès à l’agence.'}
    if(a.locked>clock())return {refus:'Trop de codes faux. Réessayez dans '+Math.max(1,Math.ceil((a.locked-clock())/60000))+' min.'}
    if(!/^\d{8}$/.test(String(code))||secretCode(token,code)!==a.code){
      const fails=a.fails+1,stop=fails>=TRIES
      db.prepare('UPDATE rental_access SET fails=?,misses=misses+1,locked=? WHERE id=?').run(stop?0:fails,stop?clock()+PAUSE:0,a.id);note(a,'Code faux')
      return {refus:stop?'Trop de codes faux. Réessayez dans 15 min.':WRONG}
    }
    const person=list('contacts').find(c=>c.id===a.contact&&!c.anonymizedAt)
    if(!person||person.role!==a.profile)return {refus:WRONG}
    if(a.fails||a.misses||a.locked)db.prepare('UPDATE rental_access SET fails=0,misses=0,locked=0 WHERE id=?').run(a.id)
    return {a,person}
  }
  const head=(a,person,s)=>{const g=s.agency[0]||{};return {profil:a.profile,nom:person.name,expire:a.expires,date:today(),cabinet:{nom:g.name||'',telephone:g.phone||'',courriel:g.email||'',adresse:g.address||''}}}

  // --- Propriétaire · biens, loyers, dépenses, commission, net et reversements. Aucun nom de locataire.
  function owner(a,person,year){
    const s=snapshot(),now=today(),mine=s.properties.filter(p=>p.ownerId===person.id&&!p.mergedInto),first=mine.length?Math.min(...s.leases.filter(l=>mine.some(p=>p.id===l.propertyId)).map(l=>+l.start.slice(0,4)),+now.slice(0,4)):+now.slice(0,4)
    const years=Array.from({length:Math.min(30,+now.slice(0,4)-first+1)},(_,i)=>+now.slice(0,4)-i),y=years.includes(Number(year))?Number(year):years[0]
    const bad=rejectedChecks(s.caseFiles);for(const p of s.payments)if(bad.has(p.id))p.rejectedAt=bad.get(p.id)
    const r=stayCore.ownerYear(s,{ownerId:person.id,year:String(y),today:now}),values=new Map((s.unitPlaces||[]).filter(u=>u.assetValue>0).map(u=>[u.propertyId,u.assetValue]))
    const cash=new Map();for(const q of logisBilan.compute(s,{period:String(y),today:now,ownerId:person.id}).rows){const id=s.leases.find(l=>l.id===q.leaseId)?.propertyId;cash.set(id,(cash.get(id)||0)+q.cash)}
    const known=mine.length>0&&mine.every(p=>values.has(p.id)),worth=known?mine.reduce((n,p)=>n+values.get(p.id),0):0
    const months=Array.from({length:12},(_,i)=>{const m=y+'-'+String(i+1).padStart(2,'0'),b=logisBilan.compute(s,{period:m,today:now,ownerId:person.id}).total;return {mois:m,attendu:b.payable,encaisse:b.cash,net:b.cash-b.commission-b.expenses}})
    return {...head(a,person,s),annee:y,annees:years,
      totaux:{encaisse:r.cash,meuble:r.furnished,depenses:r.expenses,commission:r.commission,net:r.net+r.furnished,sansMandat:r.noMandate},
      rendement:known&&worth?{valeur:worth,taux:Math.round((r.net+r.furnished)/worth*10000)/100}:null,mois:months,
      biens:mine.map(p=>{const live=s.leases.filter(l=>l.propertyId===p.id&&l.start<=now&&l.end>=now),x=live[0];return {id:p.id,nom:p.name,adresse:[p.address,p.city].filter(Boolean).join(', '),loue:live.length>0,fin:x?.end||null,loyer:x?rentAt(s.rentRevisions,x,now.slice(0,7)):p.rent,retard:live.reduce((n,l)=>n+ledger(s,l,{today:now}).filter(m=>m.due<now).reduce((k,m)=>k+m.rest,0),0),
        encaisse:cash.get(p.id)||0}}),
      depenses:r.expenseRows.map(e=>({date:e.date,nature:e.category||'Dépense',montant:e.amount})),
      reversements:s.payouts.filter(p=>p.ownerId===person.id&&p.date.startsWith(y+'-')).sort((x,z)=>z.date.localeCompare(x.date)).map(p=>({date:p.date,montant:p.amount,mode:p.method,reference:p.reference||''}))}
  }
  // --- Locataire · ses seuls baux, ses mois et ses quittances.
  function tenant(a,person){
    const s=snapshot(),now=today(),bad=rejectedChecks(s.caseFiles),leases=s.leases.filter(l=>l.tenantId===person.id).sort((x,y)=>y.end.localeCompare(x.end))
    return {...head(a,person,s),enLigne:!!pay?.payable(),baux:leases.map(l=>{
      const p=s.properties.find(x=>x.id===l.propertyId),rows=ledger(s,l,{today:now,ahead:3})
      return {id:l.id,bien:p?.name||'Bien',adresse:[p?.address,p?.city].filter(Boolean).join(', '),debut:l.start,fin:l.end,loyer:rentAt(s.rentRevisions,l,now.slice(0,7)),depot:l.deposit||0,jour:l.dueDay,actif:l.start<=now&&l.end>=now,
        du:rows.filter(m=>m.late).reduce((n,m)=>n+m.rest,0),mois:rows.slice(-60).reverse(),
        payables:rows.filter(m=>m.rest>0).slice(0,12).map(m=>({mois:m.month,montant:m.rest})),
        recus:s.payments.filter(x=>x.leaseId===l.id).sort((x,y)=>y.date.localeCompare(x.date)||y.id-x.id).map(x=>({id:x.id,numero:x.receipt,mois:x.month,date:x.date,montant:x.amount,mode:x.method,rejete:bad.has(x.id),solde:x.snapshot?.balance??0}))}
    })}
  }
  const view=(a,person,data={})=>a.profile==='Propriétaire'?owner(a,person,data.annee):tenant(a,person)
  function statement(v){
    const t=v.totaux
    return pdf('Relevé '+v.annee,[{h1:'Relevé annuel du propriétaire'},{p:v.nom+' · année '+v.annee},{small:[v.cabinet.nom,v.cabinet.adresse,v.cabinet.telephone].filter(Boolean).join(' · ')},
      {h2:'Résultat'},{facts:[['Loyers encaissés',fcfa(t.encaisse)],...(t.meuble?[['Recettes meublées',fcfa(t.meuble)]]:[]),['Dépenses à votre charge',fcfa(t.depenses)],['Commission de l’agence',fcfa(t.commission)],['Net',fcfa(t.net)]]},
      {h2:'Mois par mois'},{table:{head:['Mois','Loyers dus','Encaissés','Net'],widths:[3,2,2,2],rows:v.mois.map(m=>[monthName(m.mois),fcfa(m.attendu),fcfa(m.encaisse),fcfa(m.net)])}},
      {h2:'Biens'},{table:{head:['Bien','Situation','Encaissé'],widths:[4,3,2],rows:v.biens.map(b=>[b.nom,b.loue?'Loué jusqu’au '+show(b.fin):'Libre',fcfa(b.encaisse)])}},
      ...(v.reversements.length?[{h2:'Reversements'},{table:{head:['Date','Mode et référence','Montant'],widths:[2,4,2],rows:v.reversements.map(r=>[show(r.date),[r.mode,r.reference].filter(Boolean).join(' · '),fcfa(r.montant)])}}]:[]),
      {gap:10},{small:'Établi le '+show(v.date)+' d’après les écritures de l’agence. Ce relevé n’est ni une déclaration fiscale, ni un avis d’imposition.'}])
  }
  function open(data){
    const {a,person,refus}=enter(data)
    if(refus)return {refus}
    const file=(nom,bytes)=>({nom,type:'application/pdf',data:bytes.toString('base64')})
    if(data.action==='quittance'){
      check(a.profile==='Locataire','Action non autorisée.',403)
      const leases=new Set(list('leases').filter(l=>l.tenantId===person.id).map(l=>l.id)),p=list('payments').find(x=>x.id===data.id&&leases.has(x.leaseId));check(p,'Quittance introuvable.',404)
      const out=file('quittance-'+p.receipt+'.pdf',receiptPdf(p,{rejected:rejectedChecks(list('caseFiles')).has(p.id),site:siteUrl()}));note(a,'Quittance',p.receipt);return out
    }
    if(data.action==='releve'){check(a.profile==='Propriétaire','Action non autorisée.',403);const v=owner(a,person,data.annee),out=file('releve-'+v.annee+'.pdf',statement(v));note(a,'Relevé',String(v.annee));return out}
    if(data.action==='payer'){
      check(a.profile==='Locataire','Action non autorisée.',403);check(list('leases').some(l=>l.id===data.bail&&l.tenantId===person.id),'Bail introuvable.',404)
      const out=pay.create({area:'loyer',target:data.bail,choice:{mois:data.mois},days:1},{name:'Portail du locataire',login:'Portail · '+person.name});note(a,'Paiement préparé',out.libelle);return {lien:out.token}
    }
    check(data.action===undefined||data.action==='voir','Action inconnue.')
    if(data.action===undefined){db.prepare('UPDATE rental_access SET seen=? WHERE id=?').run(iso(),a.id);note(a,'Consultation')}
    return view(a,person,data)
  }
  function overview(){
    const names=new Map(list('contacts').map(c=>[c.id,c.name]))
    return {site:siteUrl(),durees:ACCESS_DAYS,acces:db.prepare('SELECT id,profile,contact,expires,created,author,seen,misses,locked FROM rental_access ORDER BY id DESC').all().map(a=>({...a,name:names.get(a.contact)||'Contact supprimé',blocked:a.misses>=LIMIT||a.locked>clock()})),
      journal:db.prepare('SELECT access,at,action,detail FROM rental_access_log ORDER BY seq DESC LIMIT 200').all()}
  }
  function manage(data,user){
    if(data.action==='invite')return {...invite(data,user),site:siteUrl()}
    if(data.action==='revoke'){tx(()=>{check(drop(Number(data.id)||0),'Accès introuvable.',404);audit('delete',data.id,user.login)});return overview()}
    if(data.action==='preview'){
      const c=list('contacts').find(x=>x.id===data.contact);check(c&&['Propriétaire','Locataire'].includes(c.role),'Contact introuvable.',404)
      return view({profile:c.role,expires:clock()},c,data)
    }
    check(false,'Action inconnue.',404)
  }
  return {open,overview,manage,forget:contact=>{for(const o of db.prepare('SELECT id FROM rental_access WHERE contact=?').all(contact))drop(o.id)}}
}
