// Messagerie de l’agence : modèles, accords, envois, campagnes et synthèse programmée.
// Aucun envoi par défaut. Un message n’est « envoyé » qu’après l’acceptation du serveur SMTP.
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-office.js'
import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {rejectedChecks} from './finance.mjs'
import {ledger,receiptPdf} from './rent-portal.mjs'
import {check,loopback,privateAllowed} from './outbound.mjs'
import {PORTS,address,smtp} from './smtp.mjs'
import {HELD,staging} from './stage.mjs'

const text=(v,max,label,empty=false)=>{const s=String(v??'').trim();check((empty||s)&&s.length<=max,label+(empty?' : ':' requis, ')+max+' caractères au maximum.');return s}
const nf=n=>Math.round(n).toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g,' ')
const date=s=>s.split('-').reverse().join('/')
export const TEMPLATES={
  etape:{title:'Étape d’un dossier',vars:['nom','dossier','etape','cabinet','telephone'],subject:'Votre dossier avance · {etape}',body:'Bonjour {nom},\n\nVotre dossier « {dossier} » est maintenant à l’étape : {etape}.\n\nPour toute question, appelez-nous au {telephone}.\n\n{cabinet}'},
  vente:{title:'Étape d’une vente',vars:['nom','dossier','etape','cabinet','telephone'],subject:'Votre achat · {etape}',body:'Bonjour {nom},\n\nVotre achat « {dossier} » est maintenant à l’étape : {etape}.\n\nPour toute question, appelez-nous au {telephone}.\n\n{cabinet}'},
  anniversaire:{title:'Anniversaire d’un client',vars:['nom','cabinet','telephone'],subject:'Joyeux anniversaire',body:'Bonjour {nom},\n\nToute l’équipe vous souhaite un joyeux anniversaire.\n\n{cabinet}'},
  appel:{title:'Appel de loyer',vars:['nom','bien','mois','montant','echeance','cabinet','telephone'],subject:'Loyer de {mois} · {bien}',body:'Bonjour {nom},\n\nLe loyer de {mois} pour « {bien} » est à régler avant le {echeance}.\nMontant : {montant}.\n\nSi vous avez déjà payé, ne tenez pas compte de ce message.\nPour toute question, appelez-nous au {telephone}.\n\n{cabinet}'},
  quittance:{title:'Quittance de loyer',vars:['nom','bien','mois','montant','numero','cabinet','telephone'],subject:'Votre reçu {numero} · {mois}',body:'Bonjour {nom},\n\nNous avons reçu {montant} pour le loyer de {mois}, « {bien} ».\nVotre reçu {numero} est joint à ce message.\n\n{cabinet}\n{telephone}'},
  devis:{title:'Relance d’un devis',vars:['nom','devis','montant','date','cabinet','telephone'],subject:'Votre devis {devis}',body:'Bonjour {nom},\n\nNous vous avons envoyé le devis {devis} le {date}, pour un montant de {montant}.\nAvez-vous des questions ? Nous pouvons l’adapter à votre projet.\n\nAppelez-nous au {telephone}.\n\n{cabinet}'},
  enquete:{title:'Avis après livraison',vars:['nom','dossier','lien','cabinet','telephone'],subject:'Votre avis sur notre travail',body:'Bonjour {nom},\n\nVotre dossier « {dossier} » est terminé. Deux questions suffisent pour nous aider à progresser :\n{lien}\n\nMerci,\n{cabinet}'},
  campagne:{title:'Campagne',vars:['nom','cabinet','telephone'],subject:'Des nouvelles de {cabinet}',body:'Bonjour {nom},\n\n\n\n{cabinet}\n{telephone}'}
}
export const AUDIENCES={tous:'Tous les contacts d’accord',locataires:'Locataires',proprietaires:'Propriétaires',prospects:'Prospects',retard:'Acquéreurs avec une échéance en retard'}
const ROLES={locataires:'Locataire',proprietaires:'Propriétaire',prospects:'Prospect'}
const PURPOSES=['dossier','annonces','loyer'],KINDS={etape:'dossier',vente:'dossier',appel:'loyer',quittance:'loyer',devis:'dossier',enquete:'dossier',campagne:'annonces',anniversaire:'annonces'},RULES=['etape','vente','anniversaire','appel','quittance','devis'],STAGES={dossiers:'etape',ventes:'etat'},CLOSED=['Obtenu','Remis','Abandonné']
export const variables=body=>[...String(body).matchAll(/\{([^{}\n]{1,30})\}/g)].map(m=>m[1])
const fill=(body,values)=>String(body).replace(/\{([^{}\n]{1,30})\}/g,(all,k)=>values[k]??all)
const DAY=86400000

export function createCourier(db,{list,agencyId=1,cloud=false,secrets,service=()=>null,transport=smtp,clock=Date.now,before:prior=()=>{}}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS courier_settings(id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS courier_templates(key TEXT PRIMARY KEY,subject TEXT NOT NULL,body TEXT NOT NULL,updated TEXT NOT NULL,author TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS courier_accords(contact INTEGER NOT NULL,purpose TEXT NOT NULL,email TEXT NOT NULL,token TEXT UNIQUE NOT NULL,given TEXT NOT NULL,source TEXT NOT NULL,actor TEXT NOT NULL,revoked TEXT,via TEXT,PRIMARY KEY(contact,purpose));
    CREATE TABLE IF NOT EXISTS courier_campaigns(id INTEGER PRIMARY KEY AUTOINCREMENT,title TEXT NOT NULL,subject TEXT NOT NULL,body TEXT NOT NULL,audience TEXT NOT NULL,planned TEXT NOT NULL,created TEXT NOT NULL,author TEXT NOT NULL,state TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS courier_outbox(id INTEGER PRIMARY KEY AUTOINCREMENT,campaign INTEGER,kind TEXT NOT NULL,ref TEXT,contact INTEGER,email TEXT NOT NULL,subject TEXT NOT NULL,body TEXT NOT NULL,state TEXT NOT NULL,created INTEGER NOT NULL,due INTEGER NOT NULL,claimed INTEGER,batch TEXT,sent TEXT,reply TEXT,tries INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS courier_waiting ON courier_outbox(state,due);`)
  const iso=()=>new Date(clock()).toISOString(),today=()=>iso().slice(0,10)
  const audit=(action,id,actor)=>db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES(?,'messagerie',?,?)").run(action,String(id),actor)
  const tx=fn=>{if(db.isTransaction)return fn();db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
  const settings=()=>({cap:100,rules:{},digest:{active:false,day:1,hour:8,to:[]},last:{},...JSON.parse(db.prepare('SELECT data FROM courier_settings WHERE id=1').get()?.data||'{}')})
  const store=s=>db.prepare('INSERT OR REPLACE INTO courier_settings(id,data) VALUES(1,?)').run(JSON.stringify(s))
  const agency=()=>list('agency')[0]||{}
  const contacts=()=>new Map(list('contacts').filter(c=>!c.anonymizedAt).map(c=>[c.id,c]))

  // Les variables d’environnement ne servent qu’à l’agence principale de l’installation.
  function server(){
    const e=process.env
    if(agencyId===1&&e.SMTP_HOST)return {source:'environnement',host:e.SMTP_HOST.trim(),port:Number(e.SMTP_PORT||587),user:e.SMTP_USER||'',password:e.SMTP_PASSWORD||'',from:e.SMTP_FROM||'',fromName:e.SMTP_FROM_NAME||agency().name||'',replyTo:e.SMTP_REPLY_TO||''}
    const s=settings().server
    return s?{source:'réglage',...s}:null
  }
  function connection(){
    const s=server();check(s,'Aucun serveur de courriel n’est réglé.',409)
    check(address(s.from),'L’adresse d’expédition est invalide.',409)
    return {...s,password:s.source==='réglage'&&s.user?secrets.open('smtp',s.secret):s.password,...(process.env.SMTP_CA_FILE?{ca:readFileSync(process.env.SMTP_CA_FILE)}:{})}
  }
  function setServer(data,user){
    check(!(agencyId===1&&process.env.SMTP_HOST),'Le serveur est fixé par l’exploitant dans l’environnement.',409)
    const old=settings().server,host=text(data.host,253,'Serveur').toLowerCase(),port=Number(data.port),login=text(data.user,254,'Identifiant',true)
    check(/^[a-z0-9.:-]+$/.test(host),'Nom du serveur invalide.')
    check(PORTS.includes(port)||privateAllowed(host,port),'Port attendu : 465, 587, 2525 ou 25.')
    check(!loopback(host)||privateAllowed(host,port),'Un serveur sur ce poste doit être inscrit dans LOGIS_PRIVATE_HOSTS par l’exploitant.')
    check(address(data.from),'Adresse d’expédition invalide.');check(!data.replyTo||address(data.replyTo),'Adresse de réponse invalide.')
    const same=old&&old.host===host&&old.port===port&&old.user===login
    check(!login||data.password||same&&old.secret,'Saisissez le mot de passe de ce serveur.')
    const secret=login?(data.password?secrets.seal('smtp',text(data.password,500,'Mot de passe')):old.secret):null
    return tx(()=>{store({...settings(),server:{host,port,user:login,secret,from:data.from,fromName:text(data.fromName,100,'Nom affiché',true),replyTo:data.replyTo||''},tested:null});audit('update','serveur',user.login);return overview()})
  }
  const siteUrl=()=>process.env.PUBLIC_URL&&agencyId===1?process.env.PUBLIC_URL.replace(/\/+$/,''):settings().site||''
  function options(data,user){
    const s=settings()
    if(data.cap!==undefined){check(Number.isInteger(data.cap)&&data.cap>=1&&data.cap<=2000,'Plafond de 1 à 2 000 messages par 24 heures.');s.cap=data.cap}
    if(data.site!==undefined){
      let u;try{u=new URL(data.site)}catch{}
      check(u&&(u.protocol==='https:'||loopback(u.hostname))&&!u.username&&!u.hash&&!u.search,'Adresse publique en https requise, par exemple https://gestion.votre-cabinet.ci');s.site=u.origin
    }
    if(data.rules!==undefined){
      check(data.rules&&typeof data.rules==='object'&&Object.entries(data.rules).every(([k,v])=>RULES.includes(k)&&typeof v==='boolean'),'Réglage inconnu.')
      if(data.rules.appel||data.rules.quittance)check(service()!=='land','Ces messages appartiennent à la gestion locative.',403)
      if(Object.values(data.rules).some(Boolean))check(server(),'Réglez d’abord le serveur de courriel.',409)
      // Seuls les reçus créés après l’activation partent : jamais un ancien paiement.
      if(data.rules.quittance&&!s.rules.quittance)s.last={...s.last,receipt:Math.max(0,...list('payments').map(p=>p.id))}
      s.rules={...s.rules,...data.rules}
    }
    if(data.chase!==undefined){check(Array.isArray(data.chase)&&data.chase.length>=1&&data.chase.length<=4&&data.chase.every((d,i,a)=>Number.isInteger(d)&&d>=1&&d<=90&&(!i||d>a[i-1])),'De 1 à 4 délais croissants, entre 1 et 90 jours.');s.chase=data.chase}
    if(data.ahead!==undefined){check(Number.isInteger(data.ahead)&&data.ahead>=0&&data.ahead<=20,'Délai de 0 à 20 jours.');s.ahead=data.ahead}
    if(data.digest!==undefined){
      const d=data.digest,to=[...new Set((Array.isArray(d?.to)?d.to:[]).map(x=>String(x).trim()).filter(Boolean))]
      check(typeof d.active==='boolean'&&Number.isInteger(d.day)&&d.day>=0&&d.day<=7&&Number.isInteger(d.hour)&&d.hour>=0&&d.hour<=23,'Jour ou heure invalide.')
      check(to.length<=10&&to.every(address),'Dix adresses valides au maximum.')
      if(d.active){check(to.length,'Indiquez au moins un destinataire.');check(server(),'Réglez d’abord le serveur de courriel.',409)}
      s.digest={active:d.active,day:d.day,hour:d.hour,to}
    }
    return tx(()=>{store(s);audit('update','reglages',user.login);return overview()})
  }

  // --- Modèles ---------------------------------------------------------------------------------
  const template=key=>{const saved=db.prepare('SELECT subject,body FROM courier_templates WHERE key=?').get(key);return {...TEMPLATES[key],...saved,changed:!!saved}}
  function wording(key,subject,body){
    const s=text(subject,150,'Objet'),b=text(body,8000,'Texte'),allowed=TEMPLATES[key].vars,bad=[...variables(s),...variables(b)].find(v=>!allowed.includes(v))
    check(!bad,'Champ inconnu : {'+bad+'}. Champs possibles : '+allowed.map(v=>'{'+v+'}').join(', ')+'.')
    return [s,b]
  }
  function setTemplate(data,user){
    check(Object.hasOwn(TEMPLATES,data.key),'Modèle inconnu.',404)
    return tx(()=>{
      if(data.reset)db.prepare('DELETE FROM courier_templates WHERE key=?').run(data.key)
      else{const [s,b]=wording(data.key,data.subject,data.body);db.prepare('INSERT OR REPLACE INTO courier_templates VALUES(?,?,?,?,?)').run(data.key,s,b,iso(),user.name)}
      audit('update','modele-'+data.key,user.login);return overview()
    })
  }

  // --- Accords ---------------------------------------------------------------------------------
  const accord=(contact,purpose)=>db.prepare('SELECT * FROM courier_accords WHERE contact=? AND purpose=? AND revoked IS NULL').get(contact,purpose)
  // Un accord vaut pour l’adresse donnée ce jour-là, pas pour une adresse changée ensuite.
  const granted=(contact,purpose)=>{const a=contact&&accord(contact.id,purpose);return a&&a.email===contact.email?a:null}
  function allow(data,user){
    check(Array.isArray(data.purposes)&&data.purposes.length&&data.purposes.every(p=>PURPOSES.includes(p)),'Choisissez l’objet de l’accord.')
    const source=text(data.source,200,'Origine de l’accord'),known=contacts(),ids=Array.isArray(data.contacts)?[...new Set(data.contacts)]:[]
    check(ids.length>=1&&ids.length<=500,'Choisissez de 1 à 500 contacts.')
    return tx(()=>{
      for(const id of ids){
        const c=known.get(id);check(c,'Contact introuvable.',404);check(address(c.email),'Adresse de courriel absente ou invalide : '+c.name+'.')
        for(const p of data.purposes)if(!granted(c,p))db.prepare('INSERT OR REPLACE INTO courier_accords(contact,purpose,email,token,given,source,actor) VALUES(?,?,?,?,?,?,?)').run(id,p,c.email,db.prepare('SELECT token FROM courier_accords WHERE contact=? AND purpose=?').get(id,p)?.token||agencyId+'.'+randomBytes(24).toString('hex'),iso(),source,user.login)
        audit('create','accord-'+id,user.login)
      }
      return overview()
    })
  }
  function withdraw(contact,purpose,via,actor){
    const n=db.prepare('UPDATE courier_accords SET revoked=?,via=? WHERE contact=? AND purpose=? AND revoked IS NULL').run(iso(),via,contact,purpose).changes
    if(n){
      db.prepare("UPDATE courier_outbox SET state='annulé',reply='Accord retiré',body='' WHERE contact=? AND state='attente' AND kind IN ("+Object.keys(KINDS).filter(k=>KINDS[k]===purpose).map(k=>"'"+k+"'").join(',')+')').run(contact)
      audit('update','retrait-'+contact,actor)
    }
    return n
  }
  // Lien public de désinscription · la réponse ne révèle ni nom ni adresse.
  function unsubscribe(token,confirm){
    const a=/^\d{1,15}\.[a-f0-9]{48}$/.test(String(token))&&db.prepare('SELECT * FROM courier_accords WHERE token=?').get(token)
    check(a,'Ce lien n’est plus valable. Contactez le cabinet.',404)
    if(confirm)tx(()=>withdraw(a.contact,a.purpose,'Lien de désinscription','Destinataire du lien'))
    return {cabinet:agency().name||'',objet:a.purpose==='annonces'?'les annonces et messages du cabinet':a.purpose==='loyer'?'les appels de loyer et reçus par courriel':'le suivi de vos dossiers par courriel',fait:!!confirm||!!a.revoked}
  }

  // --- File d’envoi ------------------------------------------------------------------------------
  const footer=a=>siteUrl()?'\n\n--\nVous recevez ce message car vous avez donné votre accord.\nNe plus recevoir ces messages : '+siteUrl()+'/desinscription.html#'+a.token:'\n\n--\nVous recevez ce message car vous avez donné votre accord. Pour l’arrêter, répondez à ce message.'
  const people=c=>({nom:c.name,cabinet:agency().name||'',telephone:agency().phone||''})
  function enqueue({kind,contact,campaign=null,ref=null,subject,body,email,due=clock()}){
    return Number(db.prepare("INSERT INTO courier_outbox(campaign,kind,ref,contact,email,subject,body,state,created,due) VALUES(?,?,?,?,?,?,?,'attente',?,?)").run(campaign,kind,ref,contact?.id??null,email||contact.email,subject,body,clock(),due).lastInsertRowid)
  }
  // Étape d’un dossier foncier ou d’une vente : relevée avant l’écriture, comparée après.
  function before(ops){
    const r=settings().rules
    if(!r.etape&&!r.vente||!Array.isArray(ops))return null
    const ids=new Set(ops.filter(o=>o?.op==='set').map(o=>o.id))
    return new Map(ids.size?list('landRows').filter(x=>ids.has(x.id)&&STAGES[x.sheet]).map(x=>[x.id,x.cells[STAGES[x.sheet]]]):[])
  }
  function after(old,saved){
    if(!old)return 0
    const r=settings().rules,known=contacts();let n=0
    for(const row of saved){
      if(!row?.cells||!old.has(row.id))continue
      const kind={dossiers:'etape',ventes:'vente'}[row.sheet],step=row.cells[STAGES[row.sheet]],c=known.get(row.cells.client)
      if(!r[kind]||!step||step===old.get(row.id)||!granted(c,'dossier'))continue
      const t=template(kind),values={...people(c),dossier:row.cells.objet||row.cells.reference||'N° '+row.id,etape:step}
      // Cinq minutes pour corriger : seule la dernière étape saisie part.
      db.prepare("DELETE FROM courier_outbox WHERE ref=? AND state='attente'").run('ligne-'+row.id)
      enqueue({kind,contact:c,ref:'ligne-'+row.id,subject:fill(t.subject,values),body:fill(t.body,values),due:clock()+5*60000});n++
    }
    return n
  }
  function audienceOf(key){
    check(Object.hasOwn(AUDIENCES,key),'Destinataires inconnus.')
    check(key!=='retard'||service()!=='rental','Cette sélection ne fait pas partie du domaine de votre agence.',403)
    check(key!=='locataires'||service()!=='land','Cette sélection ne fait pas partie du domaine de votre agence.',403)
    let ids
    if(key==='retard'){const c=globalThis.landSheets.context(list('landRows'),today());ids=new Set(c.rows('ventes').filter(v=>c.get('ventes','exigible',v)>0).map(v=>v.client))}
    return [...contacts().values()].filter(c=>(!ROLES[key]||c.role===ROLES[key])&&(!ids||ids.has(c.id))&&granted(c,'annonces'))
  }
  function campaign(data,user){
    check(server(),'Réglez d’abord le serveur de courriel.',409);check(siteUrl(),'Indiquez l’adresse publique de l’application : elle sert au lien de désinscription.',409)
    const title=text(data.title,120,'Nom de la campagne'),[subject,body]=wording('campagne',data.subject,data.body),planned=data.planned||today()
    check(/^\d{4}-\d\d-\d\d$/.test(planned)&&Number.isFinite(Date.parse(planned))&&planned>=today(),'Date d’envoi passée ou invalide.')
    const to=audienceOf(data.audience);check(to.length,'Aucun contact de cette sélection n’a donné son accord.',409);check(to.length<=1000,'Mille destinataires au maximum par campagne.')
    check(data.confirmed===to.length,'Le nombre de destinataires a changé : '+to.length+'. Vérifiez puis confirmez.',409)
    return tx(()=>{
      const id=Number(db.prepare("INSERT INTO courier_campaigns(title,subject,body,audience,planned,created,author,state) VALUES(?,?,?,?,?,?,?,'Lancée')").run(title,subject,body,data.audience,planned,iso(),user.name).lastInsertRowid)
      const due=planned===today()?clock():Date.parse(planned+'T08:00:00Z')
      for(const c of to)enqueue({kind:'campagne',contact:c,campaign:id,subject:fill(subject,people(c)),body:fill(body,people(c)),due})
      audit('create','campagne-'+id,user.login)
      return {...overview(),created:id}
    })
  }
  const used=()=>db.prepare("SELECT count(*) AS n FROM courier_outbox WHERE claimed>? AND state IN ('prise','envoyé','incertain')").get(clock()-DAY).n
  // Réservation puis envoi en deux temps : après une coupure, rien ne repart sans décision humaine.
  function claim(limit=20){
    if(!server())return {batch:null,count:0}
    return tx(()=>{
      const room=Math.max(0,settings().cap-used()),rows=db.prepare("SELECT * FROM courier_outbox WHERE state='attente' AND due<=? ORDER BY due,id LIMIT ?").all(clock(),Math.min(limit,room)),known=contacts(),batch=randomBytes(12).toString('hex')
      let count=0
      for(const r of rows){
        const c=r.contact?known.get(r.contact):null,purpose=KINDS[r.kind]||null
        if(purpose&&(!granted(c,purpose)||c.email!==r.email)){db.prepare("UPDATE courier_outbox SET state='annulé',reply='Accord retiré ou adresse modifiée',body='' WHERE id=?").run(r.id);continue}
        db.prepare("UPDATE courier_outbox SET state='prise',batch=?,claimed=?,tries=tries+1 WHERE id=?").run(batch,clock(),r.id);count++
      }
      return {batch:count?batch:null,count,room}
    })
  }
  const busy=new Set()
  async function deliver(batch,budget=20000){
    check(typeof batch==='string'&&/^[a-f0-9]{24}$/.test(batch),'Lot inconnu.',404)
    const rows=db.prepare("SELECT * FROM courier_outbox WHERE batch=? AND state='prise' ORDER BY id").all(batch),end=Date.now()+budget,result={sent:0,failed:0,back:0}
    if(!rows.length||busy.has(batch))return result
    busy.add(batch)
    let line
    const mark=(r,state,reply,more='')=>{db.prepare('UPDATE courier_outbox SET state=?,reply=?'+more+' WHERE id=?').run(state,String(reply).slice(0,240),r.id)}
    const again=(r,why)=>{result.back++;db.prepare("UPDATE courier_outbox SET state='attente',claimed=NULL,batch=NULL,due=?,reply=? WHERE id=?").run(clock()+Math.min(60,5*r.tries)*60000,String(why).slice(0,240),r.id)}
    try{
      let cfg,down
      for(const r of rows){
        if(Date.now()>end){again(r,'Durée de l’envoi atteinte');continue}
        if(down){r.tries>=5?(mark(r,'échec',down),result.failed++):again(r,down);continue}
        if(staging()&&r.kind!=='essai'){mark(r,'annulé',HELD);continue}
        try{
          cfg||=connection();if(!line?.alive)line=await transport(cfg)
          const a=r.contact?accord(r.contact,KINDS[r.kind]||'annonces'):null
          if(r.contact&&!a){mark(r,'annulé','Accord retiré');continue}
          // La quittance est produite au départ : un chèque rejeté entre-temps ne part pas.
          let file
          if(r.kind==='quittance'){
            const p=list('payments').find(x=>'quittance-'+x.id===r.ref)
            if(!p||rejectedChecks(list('caseFiles')).has(p.id)){mark(r,'annulé','Reçu indisponible ou chèque rejeté');continue}
            file={name:'recu-'+p.receipt+'.pdf',data:receiptPdf(p,{site:siteUrl()})}
          }
          if(r.kind==='appel'&&!rentOpen(r.ref)){mark(r,'annulé','Loyer déjà réglé');continue}
          if(r.kind==='devis'&&!quoteOpen(r.ref)){mark(r,'annulé','Devis accepté, refusé ou modifié');continue}
          const ok=await line.send({...(file?{file}:{}),to:r.email,subject:r.subject,text:r.body+(a?footer(a):''),automatic:r.kind!=='essai',unsubscribe:a&&siteUrl()?siteUrl()+'/api/unsubscribe/'+a.token:null})
          db.prepare("UPDATE courier_outbox SET state='envoyé',sent=?,reply=?,body='' WHERE id=?").run(iso(),ok.reply,r.id);result.sent++
        }catch(e){
          const why=e.message||'Erreur'
          if(e.kind==='incertain'){mark(r,'incertain',why);result.failed++}
          else if(e.kind==='refus'&&line?.alive){mark(r,'échec',why);result.failed++}
          else if(r.tries>=5||e.kind==='refus'){mark(r,'échec',why);result.failed++;if(!line?.alive)down=why}
          else{again(r,why);if(!line?.alive)down=why}
          result.error=why
        }
      }
    }finally{busy.delete(batch);await line?.close().catch(()=>{})}
    db.exec("DELETE FROM courier_outbox WHERE state IN ('envoyé','annulé') AND id NOT IN (SELECT id FROM courier_outbox ORDER BY id DESC LIMIT 5000)")
    return result
  }
  async function test(data,user){
    check(address(data.to),'Adresse de l’essai invalide.')
    check(used()<settings().cap,'Plafond de 24 heures atteint.',429)
    const id=tx(()=>{const id=enqueue({kind:'essai',subject:'Essai d’envoi · '+(agency().name||'LOGIS PRO AFRICA'),body:'Ce message confirme que votre serveur de courriel accepte les envois de LOGIS PRO AFRICA.\n\nEssai demandé par '+user.name+'.',email:data.to});db.prepare("UPDATE courier_outbox SET state='prise',batch=?,claimed=?,tries=5 WHERE id=?").run(randomBytes(12).toString('hex'),clock(),id);audit('create','essai-'+id,user.login);return id})
    await deliver(db.prepare('SELECT batch FROM courier_outbox WHERE id=?').get(id).batch)
    const r=db.prepare('SELECT state,reply,sent FROM courier_outbox WHERE id=?').get(id)
    store({...settings(),tested:{at:iso(),ok:r.state==='envoyé',reply:r.reply}})
    return {...overview(),essai:{ok:r.state==='envoyé',reply:r.reply}}
  }

  // --- Synthèse et envois programmés ---------------------------------------------------------------
  // Des totaux seulement : aucun nom de client ne figure dans ce courriel.
  function digest(){
    const now=today(),from=new Date(clock()-7*DAY).toISOString().slice(0,10),soon=new Date(clock()+7*DAY).toISOString().slice(0,10),kind=service(),lines=[]
    if(kind!=='rental'){
      const c=globalThis.landSheets.context(list('landRows'),now),d=c.rows('dossiers'),open=d.filter(r=>!CLOSED.includes(r.etape)),late=c.rows('ventes').filter(v=>c.get('ventes','exigible',v)>0),paid=c.rows('reglements').filter(r=>r.date>from&&r.date<=now)
      lines.push('SERVICE FONCIER','Dossiers en cours : '+open.length,'Dossiers en retard : '+open.filter(r=>c.get('dossiers','alerte',r)==='En retard').length,'Dossiers obtenus cette semaine : '+d.filter(r=>r.obtenu>from&&r.obtenu<=now).length,
        'Règlements reçus cette semaine : '+nf(paid.reduce((n,r)=>n+(r.montant||0),0))+' FCFA','Ventes en retard : '+late.length+', pour '+nf(late.reduce((n,v)=>n+c.get('ventes','exigible',v),0))+' FCFA',
        'Demandes de terrain reçues cette semaine : '+c.rows('attentes').filter(r=>r.date>from&&r.date<=now).length,'Missions prévues dans les 7 jours : '+c.rows('missions').filter(m=>m.debut>=now&&m.debut<=soon&&m.etat!=='Annulée').length,'')
      const office=globalThis.landOffice.weekly(c,new Date(clock()-6*DAY).toISOString().slice(0,10),now,false),old=globalThis.landOffice.weekly(c,new Date(clock()-13*DAY).toISOString().slice(0,10),from,false)
      lines.push('RAPPORT DE L’ÉQUIPE',...office.map(([name,n],i)=>name+' : '+nf(n)+', contre '+nf(old[i][1])+' la semaine d’avant'),'')
    }
    if(kind!=='land'){
      const bad=rejectedChecks(list('caseFiles')),pay=list('payments').filter(p=>p.date>from&&p.date<=now&&!bad.has(p.id)),leases=list('leases').filter(l=>l.start<=now&&l.end>=now),limit=new Date(clock()+60*DAY).toISOString().slice(0,10)
      lines.push('GESTION LOCATIVE','Loyers encaissés cette semaine : '+nf(pay.reduce((n,p)=>n+p.amount,0))+' FCFA, '+pay.length+' reçu'+(pay.length>1?'s':''),'Baux en cours : '+leases.length,'Baux finissant dans les 60 jours : '+leases.filter(l=>l.end<=limit).length,'Tickets de maintenance ouverts : '+list('tickets').filter(t=>!['Terminé','Annulé'].includes(t.status)).length,'')
    }
    return {subject:'Synthèse de la semaine · '+(agency().name||'Agence')+' · '+date(now),body:'Situation au '+date(now)+', sur les sept derniers jours.\n\n'+lines.join('\n')+'\nDétail dans l’application. Ce message ne contient aucun nom de client.'}
  }
  const books=()=>Object.fromEntries(['payments','caseFiles','rentRevisions'].map(k=>[k,list(k)]))
  const rentOpen=ref=>{const [,id,month]=/^appel-(\d+)-(\d{4}-\d\d)$/.exec(ref||'')||[],l=list('leases').find(x=>x.id===+id);return !!l&&ledger(books(),l,{today:today(),ahead:2}).some(r=>r.month===month&&r.rest>0)}
  // Appels avant l’échéance et reçus des nouveaux paiements · un seul message par mois ou par reçu.
  function rents(s){
    if(service()==='land'||!s.rules.appel&&!s.rules.quittance)return 0
    const known=contacts(),homes=new Map(list('properties').map(p=>[p.id,p.name])),leases=list('leases'),seen=db.prepare('SELECT 1 FROM courier_outbox WHERE ref=?'),day=today(),limit=new Date(clock()+(s.ahead??5)*DAY).toISOString().slice(0,10)
    const month=m=>new Date(m+'-15T12:00:00Z').toLocaleDateString('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'});let n=0
    const put=(kind,c,ref,values,due)=>{if(seen.get(ref))return;const t=template(kind),v={...people(c),...values};enqueue({kind,contact:c,ref,subject:fill(t.subject,v),body:fill(t.body,v),due});n++}
    if(s.rules.appel){
      const b=books()
      for(const l of leases){
        const c=known.get(l.tenantId);if(l.end<day||l.start>limit||!granted(c,'loyer'))continue
        for(const r of ledger(b,l,{today:day,ahead:2}))if(r.rest>0&&r.due>=day&&r.due<=limit)put('appel',c,'appel-'+l.id+'-'+r.month,{bien:homes.get(l.propertyId)||'',mois:month(r.month),montant:nf(r.rest)+' FCFA',echeance:date(r.due)})
      }
    }
    if(s.rules.quittance){
      const from=s.last.receipt||0,fresh=list('payments').filter(p=>p.id>from).slice(0,200)
      for(const p of fresh){const l=leases.find(x=>x.id===p.leaseId),c=known.get(l?.tenantId);if(granted(c,'loyer'))put('quittance',c,'quittance-'+p.id,{bien:homes.get(l.propertyId)||'',mois:month(p.month),montant:nf(p.amount)+' FCFA',numero:p.receipt},clock()+5*60000)}
      if(fresh.length){s.last={...s.last,receipt:Math.max(from,...fresh.map(p=>p.id))};store(s)}
    }
    return n
  }
  // Devis envoyés sans réponse · un message par délai, jamais pour un délai dépassé depuis plus d’une semaine.
  const quoteOpen=ref=>list('landRows').some(r=>r.sheet==='factures'&&r.id===+String(ref).split('-')[1]&&r.cells.type==='Devis'&&r.cells.etat==='Envoyé')
  function chase(s){
    if(service()==='rental'||!s.rules.devis)return 0
    const known=contacts(),seen=db.prepare('SELECT 1 FROM courier_outbox WHERE ref=?'),day=Date.parse(today()),t=template('devis');let n=0
    for(const {id,sheet,cells:f} of list('landRows')){
      if(sheet!=='factures'||f.type!=='Devis'||f.etat!=='Envoyé'||!f.date||!granted(known.get(f.client),'dossier'))continue
      const age=(day-Date.parse(f.date))/DAY,step=(s.chase||[7,15]).filter(d=>age>=d&&age<=d+7).at(-1),ref='devis-'+id+'-'+f.date+'-'+step;if(!step||seen.get(ref))continue
      const c=known.get(f.client),v={...people(c),devis:f.reference,date:date(f.date),montant:nf(globalThis.landSheets.amounts(f).total)+' FCFA'};enqueue({kind:'devis',contact:c,ref,subject:fill(t.subject,v),body:fill(t.body,v)});n++
    }
    return n
  }
  // Messages demandés par un autre module, avec le même accord et le même journal.
  const allowed=(id,purpose)=>!!granted(contacts().get(id),purpose)&&!!server()
  function send(kind,id,values,ref){const c=contacts().get(id);check(server(),'Réglez d’abord le serveur de courriel.',409);check(granted(c,KINDS[kind]),'Ce client n’a pas donné son accord.',409);const t=template(kind),v={...people(c),...values};return enqueue({kind,contact:c,ref,subject:fill(t.subject,v),body:fill(t.body,v)})}
  // Alerte à l’équipe : un nom de mesure et un chiffre, aucun nom de client.
  function alert(to,a,ref){if(!server()||!address(to))return null;const v=n=>nf(n)+(a.unite?' '+a.unite:'');return enqueue({kind:'alerte',email:to,ref,subject:'Alerte · '+a.nom,body:a.mesure+' : '+v(a.valeur)+'.\nLimite réglée : '+a.sens.toLowerCase()+' '+v(a.limite)+'.\n\nOuvrez Rapports et résultats pour voir le détail.\n\n'+(agency().name||'')})}
  // Heure d’Abidjan, identique au temps universel. Un passage manqué est rattrapé le jour même.
  function schedule(){
    prior()
    const s=settings(),now=new Date(clock()),day=today()
    if(!server())return 0
    let n=0
    tx(()=>{
      const d=s.digest
      n+=rents(s)+chase(s)
      if(d.active&&d.to.length&&(d.day===7||now.getUTCDay()===d.day)&&now.getUTCHours()>=d.hour&&s.last.digest!==day){
        const m=digest();for(const to of d.to){enqueue({kind:'synthese',email:to,...m});n++}
        s.last={...s.last,digest:day};store(s)
      }
      if(s.rules.anniversaire&&now.getUTCHours()>=8&&s.last.birthday!==day){
        const t=template('anniversaire')
        for(const c of contacts().values())if(c.birthDate?.slice(5)===day.slice(5)&&granted(c,'annonces')){enqueue({kind:'anniversaire',contact:c,subject:fill(t.subject,people(c)),body:fill(t.body,people(c))});n++}
        s.last={...s.last,birthday:day};store(s)
      }
    })
    return n
  }
  let running=false
  // Serveur permanent : un passage par minute. En ligne, la réservation et l’envoi sont deux requêtes.
  async function tick(){
    if(running)return null
    running=true
    try{schedule();const c=claim(20);return c.batch?await deliver(c.batch):null}finally{running=false}
  }
  function prepare(){
    schedule();const c=claim(15),s=settings()
    s.last={...s.last,cron:c.batch};store(s);return {count:c.count}
  }
  // Seul le lot réservé le matin même part : un lot plus ancien a pu être remis sans que la base le sache.
  async function dispatch(){
    const batch=settings().last.cron
    return {sent:batch&&db.prepare("SELECT 1 FROM courier_outbox WHERE batch=? AND state='prise' AND claimed>?").get(batch,clock()-DAY/4)?(await deliver(batch)).sent:0}
  }

  // --- Vue et actions de la direction -----------------------------------------------------------------
  function overview(){
    const s=settings(),srv=server(),known=contacts(),count=Object.fromEntries(db.prepare('SELECT state,count(*) AS n FROM courier_outbox GROUP BY state').all().map(r=>[r.state,r.n]))
    return {server:srv&&{source:srv.source,host:srv.host,port:srv.port,user:srv.user,from:srv.from,fromName:srv.fromName,replyTo:srv.replyTo},tested:s.tested||null,cloud,cap:s.cap,used:used(),site:siteUrl(),siteFixed:!!process.env.PUBLIC_URL&&agencyId===1,rules:s.rules,ahead:s.ahead??5,chase:s.chase||[7,15],digest:s.digest,
      templates:Object.keys(TEMPLATES).map(key=>({key,...template(key)})),audiences:Object.entries(AUDIENCES).filter(([k])=>!(k==='retard'&&service()==='rental'||k==='locataires'&&service()==='land')).map(([key,title])=>({key,title,count:audienceOf(key).length})),
      accords:db.prepare('SELECT contact,purpose,email,given,source,actor,revoked,via FROM courier_accords ORDER BY given DESC LIMIT 1000').all().map(a=>({...a,name:known.get(a.contact)?.name||'Contact supprimé',stale:!a.revoked&&known.get(a.contact)?.email!==a.email})),
      campaigns:db.prepare('SELECT * FROM courier_campaigns ORDER BY id DESC LIMIT 100').all().map(c=>({...c,counts:Object.fromEntries(db.prepare('SELECT state,count(*) AS n FROM courier_outbox WHERE campaign=? GROUP BY state').all(c.id).map(r=>[r.state,r.n]))})),
      counts:count,log:db.prepare('SELECT id,campaign,kind,contact,email,subject,state,created,due,claimed,sent,reply,tries FROM courier_outbox ORDER BY id DESC LIMIT 200').all().map(r=>({...r,name:known.get(r.contact)?.name||'',stuck:r.state==='prise'&&clock()-r.claimed>10*60000}))}
  }
  async function manage(data,user){
    switch(data.action){
      case 'server':return setServer(data,user)
      case 'unserver':return tx(()=>{const s=settings();delete s.server;s.rules={};s.digest={...s.digest,active:false};store(s);audit('delete','serveur',user.login);return overview()})
      case 'options':return options(data,user)
      case 'template':return setTemplate(data,user)
      case 'allow':return allow(data,user)
      case 'disallow':return tx(()=>{check(PURPOSES.includes(data.purpose)&&withdraw(data.contact,data.purpose,'Demande reçue par l’agence',user.login),'Accord introuvable.',404);return overview()})
      case 'campaign':return campaign(data,user)
      case 'stop':return tx(()=>{check(db.prepare("UPDATE courier_campaigns SET state='Arrêtée' WHERE id=? AND state='Lancée'").run(data.id??0).changes,'Campagne introuvable ou déjà arrêtée.',404);db.prepare("UPDATE courier_outbox SET state='annulé',reply='Campagne arrêtée',body='' WHERE campaign=? AND state='attente'").run(data.id);audit('update','campagne-'+data.id,user.login);return overview()})
      case 'cancel':return tx(()=>{check(db.prepare("UPDATE courier_outbox SET state='annulé',reply='Annulé par l’agence',body='' WHERE id=? AND state='attente'").run(data.id??0).changes,'Ce message n’est plus en attente.',409);audit('update','message-'+data.id,user.login);return overview()})
      // Une réponse incertaine ou un envoi interrompu ne repart que sur décision d’une personne.
      case 'again':return tx(()=>{check(db.prepare("UPDATE courier_outbox SET state='attente',due=?,tries=0,claimed=NULL,batch=NULL WHERE id=? AND body<>'' AND kind<>'essai' AND (state IN ('échec','incertain') OR state='prise' AND claimed<?)").run(clock(),data.id??0,clock()-10*60000).changes,'Ce message ne peut pas être renvoyé.',409);audit('update','message-'+data.id,user.login);return overview()})
      case 'digest':return digest()
      case 'test':return test(data,user)
      case 'claim':schedule();return claim(10)
      case 'deliver':return {...await deliver(data.batch),view:overview()}
      default:check(false,'Action inconnue.',404)
    }
  }
  function forget(contact){
    db.prepare('DELETE FROM courier_accords WHERE contact=?').run(contact)
    db.prepare("DELETE FROM courier_outbox WHERE contact=? AND state IN ('attente','échec','incertain')").run(contact)
    db.prepare("UPDATE courier_outbox SET email='',subject='',body='' WHERE contact=?").run(contact)
  }
  return {overview,manage,before,after,claim,deliver,schedule,digest,tick,prepare,dispatch,unsubscribe,forget,siteUrl,server,allowed,send,alert}
}

// Accords et modèles suivent les sauvegardes. Un retrait déjà enregistré n’est jamais annulé par une restauration.
const has=(db,name)=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name)
const fields=['contact','purpose','email','token','given','source','actor','revoked','via']
export function attachCourier(db,data){
  if(!has(db,'courier_accords'))return
  const accords=db.prepare('SELECT '+fields.join(',')+' FROM courier_accords ORDER BY contact,purpose').all(),templates=db.prepare('SELECT * FROM courier_templates ORDER BY key').all()
  if(accords.length||templates.length)data.courier={accords,templates}
}
export function restoreCourier(db,saved){
  if(!has(db,'courier_accords'))return
  // Les messages préparés visaient l’ancien jeu de fiches.
  db.exec("UPDATE courier_outbox SET state='annulé',reply='Base restaurée',body='' WHERE state='attente'")
  const gone=db.prepare('SELECT token,email,purpose,revoked,via FROM courier_accords WHERE revoked IS NOT NULL').all()
  db.exec('DELETE FROM courier_accords')
  if(saved===undefined)return
  check(Array.isArray(saved.accords)&&Array.isArray(saved.templates)&&saved.accords.length<=100000,'Accords de messagerie invalides dans la sauvegarde.')
  const insert=db.prepare('INSERT INTO courier_accords('+fields.join(',')+') VALUES('+fields.map(()=>'?').join(',')+')')
  for(const a of saved.accords){
    check(Number.isSafeInteger(a.contact)&&PURPOSES.includes(a.purpose)&&address(a.email)&&/^\d{1,15}\.[a-f0-9]{48}$/.test(a.token),'Accord de messagerie invalide.')
    const out=gone.find(g=>g.revoked>=a.given&&(g.token===a.token||g.email===a.email&&g.purpose===a.purpose))
    insert.run(...fields.map(k=>k==='revoked'?a.revoked||out?.revoked||null:k==='via'?a.via||out?.via||null:a[k]))
  }
  for(const t of saved.templates)if(Object.hasOwn(TEMPLATES,t.key))db.prepare('INSERT OR REPLACE INTO courier_templates VALUES(?,?,?,?,?)').run(t.key,String(t.subject),String(t.body),String(t.updated),String(t.author))
}
