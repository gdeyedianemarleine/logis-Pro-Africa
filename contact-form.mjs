// Formulaire public du cabinet · fermé par défaut, consentement, ticket à usage unique, plafond quotidien et doublons.
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto'
import {check} from './outbound.mjs'
import {address} from './smtp.mjs'

const ORIGINS={site:'Site internet',facebook:'Facebook',instagram:'Instagram',whatsapp:'WhatsApp'}
const HOUR=3600000,FORM={id:'formulaire',login:'Formulaire public',name:'Formulaire public',role:'manager'}
const text=(v,max,name,need)=>{const s=typeof v==='string'?v.replace(/[\x00-\x09\x0b-\x1f\x7f]+/g,' ').trim():'';check(!need||s,name+' : à renseigner.');check(s.length<=max,name+' : trop long.');return s}
const number=(v,max,name)=>{if(v===undefined||v===null||v==='')return undefined;check(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max,name+' : nombre invalide.');return v}

export function createContactForm(db,{list,batch,clock=Date.now}){
  db.exec(`CREATE TABLE IF NOT EXISTS open_form(id INTEGER PRIMARY KEY CHECK(id=1),active INTEGER NOT NULL,cap INTEGER NOT NULL,secret TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS open_form_tickets(nonce TEXT PRIMARY KEY,at INTEGER NOT NULL);`)
  const row=()=>db.prepare('SELECT * FROM open_form').get()
  const today=()=>new Date(clock()).toISOString().slice(0,10)
  const received=()=>db.prepare('SELECT count(*) AS n FROM open_form_tickets WHERE at>?').get(clock()-24*HOUR).n
  const state=()=>{const r=row();return {active:!!r?.active,cap:r?.cap||30,received:received()}}
  const published=token=>/^\d{1,15}\.[a-f0-9]{24}$/.test(String(token))&&!!db.prepare('SELECT 1 FROM open_page WHERE token=?').get(token)
  const active=()=>!!row()?.active
  const sign=(r,stamp,nonce)=>createHmac('sha256',r.secret).update(stamp+'.'+nonce).digest('hex')
  function manage(data,user){
    check(data.action==='form-set'&&typeof data.active==='boolean'&&Number.isSafeInteger(data.cap)&&data.cap>=1&&data.cap<=500,'Plafond attendu entre 1 et 500 demandes par jour.')
    db.prepare('INSERT INTO open_form VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET active=excluded.active,cap=excluded.cap').run(data.active?1:0,data.cap,randomBytes(32).toString('hex'))
    db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(data.active?'publish':'unpublish','open_form','1',user.login)
    return state()
  }
  function receive(data){
    const r=row();check(r?.active&&published(data.token),'Ce formulaire est fermé. Appelez le cabinet.',404)
    const now=clock()
    if(data.action==='ticket'){const stamp=now.toString(36),nonce=randomBytes(12).toString('hex');return {ticket:[stamp,nonce,sign(r,stamp,nonce)].join('.')}}
    // Champ invisible : seul un robot le remplit.
    check(!data.site,'Envoi refusé. Appelez le cabinet.',422)
    const m=/^([a-z0-9]{6,12})\.([a-f0-9]{24})\.([a-f0-9]{64})$/.exec(String(data.ticket)),age=m?now-parseInt(m[1],36):NaN
    check(m&&timingSafeEqual(Buffer.from(m[3],'hex'),Buffer.from(sign(r,m[1],m[2]),'hex'))&&age<=2*HOUR,'La page est ouverte depuis trop longtemps. Rechargez-la.',409)
    check(age>=3000,'Envoi trop rapide. Relisez votre demande, puis réessayez.',429)
    check(data.accord===true,'Votre accord est nécessaire pour enregistrer la demande.')
    const cells={demandeur:text(data.nom,120,'Nom',true),telephone:text(data.telephone,30,'Téléphone'),courriel:text(data.courriel,254,'Courriel'),commune:text(data.commune,80,'Commune'),surface:number(data.surface,1e7,'Surface'),budget:number(data.budget,1e12,'Budget'),
      date:today(),etat:'En attente',origine:ORIGINS[data.origine]||ORIGINS.site,accord:today(),note:text(data.message,1500,'Message')}
    check(cells.telephone||cells.courriel,'Indiquez un téléphone ou un courriel.')
    const digits=cells.telephone.replace(/\D/g,'');check(!cells.telephone||/^\+?[\d\s().-]+$/.test(cells.telephone)&&digits.length>=8&&digits.length<=15,'Téléphone : numéro invalide.')
    check(!cells.courriel||address(cells.courriel),'Courriel : adresse invalide.')
    check(!db.prepare('SELECT 1 FROM open_form_tickets WHERE nonce=?').get(m[2]),'Cette demande est déjà envoyée.',409)
    const same=list('landRows').some(x=>x.sheet==='attentes'&&x.cells.date===cells.date&&(x.cells.commune||'')===cells.commune&&(digits&&String(x.cells.telephone||'').replace(/\D/g,'')===digits||cells.courriel&&x.cells.courriel===cells.courriel))
    check(!same,'Une demande avec ces coordonnées est déjà reçue aujourd’hui.',409)
    check(received()<r.cap,'Le cabinet a reçu le maximum de demandes pour aujourd’hui. Appelez-le directement.',429)
    for(const k of Object.keys(cells))if(cells[k]===''||cells[k]===undefined)delete cells[k]
    batch([{op:'add',sheet:'attentes',cells}],'formulaire-'+m[2],FORM)
    db.prepare('DELETE FROM open_form_tickets WHERE at<?').run(now-48*HOUR);db.prepare('INSERT INTO open_form_tickets VALUES(?,?)').run(m[2],now)
    return {ok:true}
  }
  return {state,active,manage,receive}
}
