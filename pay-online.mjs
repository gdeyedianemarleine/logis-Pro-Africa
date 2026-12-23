// Paiement en ligne : liens de paiement, essais et encaissement. Le montant est calculé par le serveur et revérifié avant l’ouverture.
// Une écriture n’est faite qu’après la réponse du prestataire à notre propre question, jamais sur la foi d’un retour de navigateur.
import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {paystackKey,paystackMode,startPaystack,verifyPaystack} from './paystack.mjs'

function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const sha=v=>createHash('sha256').update(v).digest('hex'),TOKEN=/^\d{1,15}\.[a-f0-9]{64}$/,REFERENCE=/^LPA-(\d{1,15})-[a-f0-9]{32}$/
export const DURATIONS=[1,3,7,30],AREAS=['loyer','vente','facture']
export const MODE_ONLINE='Paiement en ligne (Paystack)'
export const agencyOf=reference=>{const m=REFERENCE.exec(String(reference));return m?Number(m[1]):null}

// quote(area,target,choice) → {amount,plan,label,contact} ; record(link,plan,facts) écrit le règlement dans la transaction en cours.
export function payOnline(db,{agencyId=1,secrets,transaction,quote,record,siteUrl=()=>'',agency=()=>({}),service=()=>null,cloud=false,fetchImpl=(...a)=>globalThis.fetch(...a),clock=Date.now}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS pay_settings(id INTEGER PRIMARY KEY CHECK(id=1),secret TEXT NOT NULL,tail TEXT NOT NULL,updated TEXT NOT NULL,author TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS pay_links(id INTEGER PRIMARY KEY AUTOINCREMENT,digest TEXT UNIQUE NOT NULL,area TEXT NOT NULL,target INTEGER NOT NULL,contact INTEGER,label TEXT NOT NULL,amount INTEGER NOT NULL,plan TEXT NOT NULL,
      state TEXT NOT NULL,expires INTEGER NOT NULL,created TEXT NOT NULL,author TEXT NOT NULL,paid TEXT);
    CREATE TABLE IF NOT EXISTS pay_tries(reference TEXT PRIMARY KEY,link INTEGER NOT NULL,amount INTEGER NOT NULL,state TEXT NOT NULL,created TEXT NOT NULL,checked TEXT,tx TEXT UNIQUE,paidAt TEXT,rows TEXT,note TEXT);`)
  const iso=()=>new Date(clock()).toISOString(),audit=(action,id,actor)=>db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES(?,'paiement_en_ligne',?,?)").run(action,String(id),actor)
  function secret(){
    if(agencyId===1&&process.env.PAYSTACK_SECRET_KEY)return process.env.PAYSTACK_SECRET_KEY
    const s=db.prepare('SELECT secret FROM pay_settings WHERE id=1').get()
    return s?secrets.open('paystack',s.secret):null
  }
  const source=()=>agencyId===1&&process.env.PAYSTACK_SECRET_KEY?'environnement':db.prepare('SELECT 1 FROM pay_settings WHERE id=1').get()?'réglage':null
  function ready(){try{return paystackKey(secret())}catch{return false}}
  const linkOf=token=>{const l=TOKEN.test(String(token))&&db.prepare('SELECT * FROM pay_links WHERE digest=?').get(sha(token));check(l,'Ce lien de paiement n’existe pas ou a été retiré.',404);return l}
  const stateOf=l=>l.state==='ouvert'&&l.expires<=clock()?'expiré':l.state
  const face=l=>({cabinet:{nom:agency().name||'',telephone:agency().phone||''},libelle:l.label,montant:l.amount,etat:stateOf(l),expire:l.expires,pret:ready(),essai:paystackMode()==='test'})

  const inside=(area,domain=service())=>check(area==='loyer'?domain!=='land':domain!=='rental','Ce paiement ne fait pas partie du domaine de votre agence.',403)
  function create({area,target,choice,days=7},user){
    check(AREAS.includes(area),'Objet du paiement inconnu.');check(DURATIONS.includes(days),'Durée du lien invalide.')
    inside(area)
    check(ready(),'Aucune clé de paiement n’est configurée. Demandez à la direction de la saisir dans Liens de paiement.',409)
    const q=quote(area,Number(target),choice)
    check(Number.isSafeInteger(q.amount)&&q.amount>0,'Rien à régler pour ce dossier.',409)
    check(db.prepare("SELECT count(*) AS n FROM pay_links WHERE state='ouvert' AND expires>?").get(clock()).n<2000,'Limite de 2 000 liens ouverts atteinte.',409)
    const token=agencyId+'.'+randomBytes(32).toString('hex')
    return transaction(()=>{
      const id=Number(db.prepare("INSERT INTO pay_links(digest,area,target,contact,label,amount,plan,state,expires,created,author) VALUES(?,?,?,?,?,?,?,'ouvert',?,?,?)")
        .run(sha(token),area,Number(target),q.contact??null,q.label,q.amount,JSON.stringify(q.plan),clock()+days*86400000,iso(),user.name).lastInsertRowid)
      audit('create',id,user.login)
      return {id,token,montant:q.amount,libelle:q.label,expire:clock()+days*86400000}
    })
  }
  // Question posée au prestataire, puis écriture unique : le verrou, l’état et le numéro de transaction empêchent un double encaissement.
  async function confirm(reference){
    const t=REFERENCE.test(String(reference))&&db.prepare('SELECT * FROM pay_tries WHERE reference=?').get(reference)
    check(t,'Paiement inconnu.',404)
    if(t.state!=='ouvert')return t
    let facts
    try{facts=await verifyPaystack({amount:t.amount,reference},{secret:secret()??'',fetchImpl})}
    catch(e){db.prepare("UPDATE pay_tries SET checked=?,note=? WHERE reference=? AND state='ouvert'").run(iso(),String(e.message).slice(0,240),reference);throw e}
    const read=()=>db.prepare('SELECT * FROM pay_tries WHERE reference=?').get(reference)
    const done=(state,rows,note)=>db.prepare('UPDATE pay_tries SET state=?,checked=?,tx=?,paidAt=?,rows=?,note=? WHERE reference=?').run(state,iso(),facts.transactionId,facts.paidAt,JSON.stringify(rows),note,reference)
    try{
      return transaction(()=>{
        const now=read();if(now.state!=='ouvert')return now
        const link=db.prepare('SELECT * FROM pay_links WHERE id=?').get(now.link)
        check(link.state==='ouvert','Ce lien était déjà réglé ou annulé. Remboursez ou imputez cette somme.',409)
        const rows=record(link,JSON.parse(link.plan),{date:facts.paidAt.slice(0,10),reference,amount:t.amount})
        done('payé',rows,'')
        db.prepare("UPDATE pay_links SET state='payé',paid=? WHERE id=?").run(facts.paidAt,link.id)
        audit('update',reference,'Paiement en ligne')
        return {...read(),recorded:true}
      })
    }catch(e){
      if(!e.status)throw e
      // Argent reçu, écriture impossible : rien n’est perdu, la direction tranche.
      return transaction(()=>{const now=read();if(now.state!=='ouvert')return now;done('à traiter',[],String(e.message).slice(0,240));db.prepare("UPDATE pay_links SET state='à traiter' WHERE id=? AND state='ouvert'").run(t.link);audit('update',reference,'Paiement en ligne');return {...read(),recorded:true}})
    }
  }
  async function pay(l,email){
    check(stateOf(l)==='ouvert',['payé','à traiter'].includes(l.state)?'Ce paiement est déjà reçu.':'Ce lien n’est plus valable. Demandez-en un nouveau à l’agence.',409)
    check(ready(),'Le paiement en ligne n’est pas disponible. Contactez l’agence.',409)
    check(siteUrl(),'L’adresse publique de l’application n’est pas réglée. Contactez l’agence.',409)
    // Un essai déjà ouvert est d’abord contrôlé : un client qui recharge la page ne paie pas deux fois.
    for(const t of db.prepare("SELECT reference FROM pay_tries WHERE link=? AND state='ouvert'").all(l.id)){
      try{await confirm(t.reference)}catch(e){if(e.status!==409)throw e}
      const now=db.prepare('SELECT * FROM pay_links WHERE id=?').get(l.id)
      if(now.state!=='ouvert')return {...face(now),recorded:true}
    }
    check(db.prepare('SELECT count(*) AS n FROM pay_tries WHERE link=?').get(l.id).n<20,'Trop d’essais sur ce lien. Contactez l’agence.',429)
    const q=quote(l.area,l.target,{montant:l.amount})
    check(q.amount===l.amount&&JSON.stringify(q.plan)===l.plan,'Le montant dû a changé depuis la création du lien. Demandez un nouveau lien.',409)
    const reference='LPA-'+agencyId+'-'+randomBytes(16).toString('hex')
    db.prepare("INSERT INTO pay_tries(reference,link,amount,state,created) VALUES(?,?,?,'ouvert',?)").run(reference,l.id,l.amount,iso())
    try{return await startPaystack({amount:l.amount,email:String(email||'').trim(),reference,callback:siteUrl()+'/paiement.html'},{secret:secret(),fetchImpl})}
    catch(e){db.prepare("UPDATE pay_tries SET state='refusé',note=? WHERE reference=?").run(String(e.message).slice(0,240),reference);throw e}
  }
  // Page publique du payeur.
  async function page(data){
    if(data.action==='retour'){
      let t
      try{t=await confirm(data.reference)}catch(e){if(e.status!==409)throw e;t=db.prepare('SELECT * FROM pay_tries WHERE reference=?').get(data.reference)}
      const l=db.prepare('SELECT * FROM pay_links WHERE id=?').get(t.link)
      return {...face(l),retour:t.state==='payé'?'reçu':t.state==='à traiter'?'à traiter':'non confirmé',recorded:t.recorded?l.area:undefined}
    }
    const l=linkOf(data.token)
    if(data.action==='payer'){const out=await pay(l,data.email);return out.recorded?{...out,recorded:l.area}:out}
    check(data.action===undefined,'Action inconnue.');return face(l)
  }
  function signed(raw,signature){
    const key=secret();check(key,'Serveur non configuré pour les webhooks.',503)
    const a=Buffer.from(createHmac('sha512',key).update(raw).digest('hex')),b=Buffer.from(String(signature))
    check(a.length===b.length&&timingSafeEqual(a,b),'Signature invalide.',401)
  }
  function overview(lead){
    const site=siteUrl(),links=db.prepare('SELECT * FROM pay_links ORDER BY id DESC LIMIT 200').all(),tries=db.prepare('SELECT * FROM pay_tries ORDER BY created DESC LIMIT 400').all()
    return {pret:ready(),essai:paystackMode()==='test',source:source(),fin:lead?db.prepare('SELECT tail FROM pay_settings WHERE id=1').get()?.tail||'':'',site,webhook:site?site+'/api/webhook/paystack':'',cloud,
      liens:links.map(l=>({id:l.id,area:l.area,target:l.target,contact:l.contact,label:l.label,amount:l.amount,state:stateOf(l),expires:l.expires,created:l.created,author:l.author,paid:l.paid,
        essais:tries.filter(t=>t.link===l.id).map(({reference,state,created,checked,paidAt,note})=>({reference,state,created,checked,paidAt,note}))}))}
  }
  async function manage(data,user,lead,domain){
    if(['quote','create'].includes(data.action))inside(data.area,domain)
    switch(data.action){
      case 'key':{
        check(lead,'Clé réservée à la direction.',403);check(!(agencyId===1&&process.env.PAYSTACK_SECRET_KEY),'La clé est fixée par l’exploitant dans l’environnement.',409)
        const value=String(data.secret||'').trim()
        check(paystackKey(value),'Clé secrète Paystack attendue, commençant par sk_'+paystackMode()+'_.')
        transaction(()=>{db.prepare('INSERT OR REPLACE INTO pay_settings(id,secret,tail,updated,author) VALUES(1,?,?,?,?)').run(secrets.seal('paystack',value),value.slice(-4),iso(),user.name);audit('update','cle',user.login)})
        return overview(lead)
      }
      case 'unkey':check(lead,'Clé réservée à la direction.',403);transaction(()=>{db.prepare('DELETE FROM pay_settings').run();audit('delete','cle',user.login)});return overview(lead)
      case 'quote':{const q=quote(data.area,Number(data.target),data.choice);return {montant:q.amount,libelle:q.label,choix:q.choices||[]}}
      case 'create':return {...create(data,user),site:siteUrl()}
      case 'cancel':check(transaction(()=>{const n=db.prepare("UPDATE pay_links SET state='annulé' WHERE id=? AND state='ouvert'").run(Number(data.id)||0).changes;if(n)audit('update',data.id,user.login);return n}),'Ce lien n’est plus ouvert.',409);return overview(lead)
      case 'verify':{let error='';try{var t=await confirm(data.reference)}catch(e){if(e.status!==409)throw e;error=e.message}return {...overview(lead),error,changed:!!t?.recorded}}
      // Somme reçue mais non imputée : nouvelle ventilation sur le solde actuel, ou clôture motivée.
      case 'assign':{
        check(lead,'Décision réservée à la direction.',403)
        return transaction(()=>{
          const t=db.prepare("SELECT * FROM pay_tries WHERE reference=? AND state='à traiter'").get(String(data.reference));check(t,'Paiement introuvable ou déjà traité.',404)
          const l=db.prepare('SELECT * FROM pay_links WHERE id=?').get(t.link),q=quote(l.area,l.target,{montant:t.amount})
          check(q.amount===t.amount,'Le solde actuel est inférieur à cette somme. Remboursez le client puis classez le paiement.',409)
          const rows=record(l,q.plan,{date:t.paidAt.slice(0,10),reference:t.reference,amount:t.amount})
          db.prepare("UPDATE pay_tries SET state='payé',rows=?,note='Imputé par la direction' WHERE reference=?").run(JSON.stringify(rows),t.reference);db.prepare("UPDATE pay_links SET state='payé',paid=? WHERE id=? AND state='à traiter'").run(t.paidAt,l.id);audit('update',t.reference,user.login)
          return {...overview(lead),changed:true}
        })
      }
      case 'close':{
        check(lead,'Décision réservée à la direction.',403);const note=String(data.note||'').trim();check(note.length>=5&&note.length<=200,'Indiquez la suite donnée, de 5 à 200 caractères.')
        check(transaction(()=>{const n=db.prepare("UPDATE pay_tries SET state='classé',note=? WHERE reference=? AND state='à traiter'").run(note,String(data.reference)).changes;if(n)audit('update',data.reference,user.login);return n}),'Paiement introuvable ou déjà traité.',404);return overview(lead)
      }
      default:check(false,'Action inconnue.',404)
    }
  }
  return {create,confirm,page,signed,overview,manage,ready,payable:()=>ready()&&!!siteUrl(),forget:id=>db.prepare('UPDATE pay_links SET contact=NULL WHERE contact=?').run(id)}
}

// Sauvegarde : liens et paiements, jamais la clé. Un paiement reçu après la sauvegarde reste visible, à traiter.
const has=(db,name)=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name)
const LINKS=['id','digest','area','target','contact','label','amount','plan','state','expires','created','author','paid'],TRIES=['reference','link','amount','state','created','checked','tx','paidAt','rows','note']
export function attachPay(db,data){
  if(!has(db,'pay_links'))return
  const links=db.prepare('SELECT '+LINKS.join(',')+' FROM pay_links ORDER BY id').all(),tries=db.prepare('SELECT '+TRIES.join(',')+' FROM pay_tries ORDER BY created,reference').all()
  if(links.length)data.pay={links,tries}
}
export function restorePay(db,saved){
  if(!has(db,'pay_links'))return
  const later=db.prepare('SELECT t.*,l.digest FROM pay_tries t JOIN pay_links l ON l.id=t.link').all(),known=db.prepare('SELECT * FROM pay_links').all()
  db.exec('DELETE FROM pay_tries;DELETE FROM pay_links')
  const put=(table,cols,row)=>db.prepare(`INSERT INTO ${table}(${cols.join(',')}) VALUES(${cols.map(()=>'?').join(',')})`).run(...cols.map(c=>row[c]??null))
  check(saved===undefined||Array.isArray(saved?.links)&&Array.isArray(saved?.tries),'Paiements en ligne invalides dans la sauvegarde.')
  for(const l of saved?.links||[]){check(AREAS.includes(l.area)&&/^[a-f0-9]{64}$/.test(l.digest)&&Number.isSafeInteger(l.amount),'Lien de paiement invalide dans la sauvegarde.');put('pay_links',LINKS,l)}
  for(const t of saved?.tries||[]){check(REFERENCE.test(t.reference),'Paiement en ligne invalide dans la sauvegarde.');put('pay_tries',TRIES,t)}
  for(const t of later){
    const now=db.prepare('SELECT * FROM pay_tries WHERE reference=?').get(t.reference)
    if(now?.state===t.state)continue
    let link=db.prepare('SELECT id FROM pay_links WHERE digest=?').get(t.digest)
    if(!link){const old=known.find(l=>l.digest===t.digest),id=Math.max(old.id,(db.prepare('SELECT max(id) AS n FROM pay_links').get().n||0)+1);put('pay_links',LINKS,{...old,id});link={id}}
    const back=t.state==='payé'?{state:'à traiter',rows:'[]',note:'Reçu après la sauvegarde restaurée. À imputer de nouveau.'}:{}
    db.prepare('DELETE FROM pay_tries WHERE reference=?').run(t.reference);put('pay_tries',TRIES,{...t,...back,link:link.id})
  }
}
