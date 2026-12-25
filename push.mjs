// Notifications Web Push · RFC 8030, 8188 (aes128gcm), 8291 et 8292 (VAPID), sans dépendance ni service tiers ajouté.
import {createCipheriv,createECDH,createHmac,createPrivateKey,randomBytes,sign} from 'node:crypto'
import {check,post,privateAllowed} from './outbound.mjs'
import {HELD,staging} from './stage.mjs'

const b64=b=>Buffer.from(b).toString('base64url'),raw=s=>Buffer.from(String(s),'base64url')
const mac=(key,...parts)=>{const h=createHmac('sha256',key);for(const p of parts)h.update(p);return h.digest()}

// Chiffrement pour un appareil : seul le navigateur abonné peut lire le contenu.
export function encrypt(text,{p256dh,auth},{salt=randomBytes(16),secret}={}){
  const ec=createECDH('prime256v1');secret?ec.setPrivateKey(secret):ec.generateKeys()
  const theirs=raw(p256dh),mine=ec.getPublicKey(),shared=ec.computeSecret(theirs)
  const ikm=mac(mac(raw(auth),shared),'WebPush: info\0',theirs,mine,Buffer.from([1])),prk=mac(salt,ikm)
  const key=mac(prk,'Content-Encoding: aes128gcm\0',Buffer.from([1])).subarray(0,16),nonce=mac(prk,'Content-Encoding: nonce\0',Buffer.from([1])).subarray(0,12)
  const c=createCipheriv('aes-128-gcm',key,nonce),head=Buffer.alloc(5);head.writeUInt32BE(4096);head[4]=mine.length
  return Buffer.concat([salt,head,mine,c.update(Buffer.concat([Buffer.from(text),Buffer.from([2])])),c.final(),c.getAuthTag()])
}
export function vapid(endpoint,{publicKey,secret},sub,now=Date.now()){
  const p=raw(publicKey),key=createPrivateKey({format:'jwk',key:{kty:'EC',crv:'P-256',d:b64(secret),x:b64(p.subarray(1,33)),y:b64(p.subarray(33))}})
  const claim=b64('{"typ":"JWT","alg":"ES256"}')+'.'+b64(JSON.stringify({aud:new URL(endpoint).origin,exp:Math.floor(now/1000)+12*3600,sub}))
  return 'vapid t='+claim+'.'+b64(sign('sha256',Buffer.from(claim),{key,dsaEncoding:'ieee-p1363'}))+', k='+publicKey
}
// Services de notification des navigateurs courants. Aucune autre adresse n’est jointe.
export function endpointUrl(value){
  let u;try{u=new URL(value)}catch{check(false,'Abonnement invalide.')}
  const h=u.hostname,known=['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(h)||/^[a-z0-9-]+(\.[a-z0-9-]+)*\.(notify\.windows\.com|push\.apple\.com|push\.services\.mozilla\.com)$/.test(h)
  check(String(value).length<=1000&&!u.username&&!u.password&&(u.protocol==='https:'&&!u.port&&known||privateAllowed(h,Number(u.port)||(u.protocol==='https:'?443:80))),'Ce navigateur utilise un service de notification non pris en charge.')
  return u
}

const SHEETS={attentes:['Nouvelle demande de terrain','#foncier-demandes'],echanges:['Nouvel échange avec un partenaire','#foncier-acces'],messages:['Nouveau message de dossier','#foncier-terrain'],alertes:['Alerte de sécurité','#foncier-terrain'],missions:['Mission terrain à consulter','#foncier-terrain']}
const CREW=['chef','operateur','portemire','chauffeur','renfort'],PLAN=['debut','fin','parcelle','etat',...CREW]
const KINDS={tickets:['Nouveau signalement','#maintenance'],stays:['Nouvelle réservation meublée','#meubles']}

export function createPush(db,{secrets,sheetVisible,kindVisible,crew=()=>null,account,contact,send=post,clock=Date.now}){
  db.exec(`CREATE TABLE IF NOT EXISTS push_keys(id INTEGER PRIMARY KEY CHECK(id=1),public TEXT NOT NULL,secret TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS push_subs(id INTEGER PRIMARY KEY,user INTEGER NOT NULL,label TEXT NOT NULL,endpoint TEXT UNIQUE NOT NULL,p256dh TEXT NOT NULL,auth TEXT NOT NULL,created TEXT NOT NULL,last TEXT,status TEXT NOT NULL DEFAULT '');`)
  let queue=[]
  function keys(create){
    let row=db.prepare('SELECT * FROM push_keys').get()
    if(!row&&create){
      const ec=createECDH('prime256v1');ec.generateKeys()
      db.prepare('INSERT INTO push_keys VALUES(1,?,?)').run(b64(ec.getPublicKey()),secrets.seal('push',b64(ec.getPrivateKey())));row=db.prepare('SELECT * FROM push_keys').get()
    }
    return row
  }
  const mine=(user,endpoint)=>({key:keys()?.public||null,ready:!!contact(),devices:db.prepare('SELECT id,label,created,last,status,endpoint FROM push_subs WHERE user=? ORDER BY id').all(user.id).map(({endpoint:e,...d})=>({...d,here:e===endpoint}))})
  async function one(s,message){
    if(staging())return {ok:false,status:HELD}
    const k=keys(),secret=raw(secrets.open('push',k.secret)),sub=contact()
    check(sub,'Renseignez le courriel de l’agence dans Paramètres.',409)
    let status
    try{
      const r=await send(endpointUrl(s.endpoint).href,encrypt(JSON.stringify(message),s),{'Content-Type':'application/octet-stream','Content-Encoding':'aes128gcm',TTL:'86400',Urgency:message.urgent?'high':'normal',Authorization:vapid(s.endpoint,{publicKey:k.public,secret},sub,clock())},{timeout:3000,max:20000})
      if(r.status===404||r.status===410){db.prepare('DELETE FROM push_subs WHERE id=?').run(s.id);return {ok:false,gone:true,status:'Abonnement expiré, retiré'}}
      status=r.status>=200&&r.status<300?'':'Refusé par le service · '+r.status
    }catch(e){status='Service non joint · '+String(e.message).slice(0,100)}
    db.prepare('UPDATE push_subs SET last=?,status=? WHERE id=?').run(new Date(clock()).toISOString(),status,s.id)
    return {ok:!status,status:status||'Accepté par le service de notification'}
  }
  async function manage(data,user){
    const endpoint=typeof data.endpoint==='string'?data.endpoint:''
    switch(data.action){
      case 'state':return mine(user,endpoint)
      case 'key':check(contact(),'Renseignez le courriel de l’agence dans Paramètres.',409);keys(true);return mine(user,endpoint)
      case 'subscribe':{
        const url=endpointUrl(endpoint).href,p=raw(data.p256dh),a=raw(data.auth);check(p.length===65&&p[0]===4&&a.length===16&&keys(),'Abonnement invalide.')
        try{const t=createECDH('prime256v1');t.generateKeys();t.computeSecret(p)}catch{check(false,'Abonnement invalide.')}
        check(db.prepare('SELECT count(*) AS n FROM push_subs WHERE user=? AND endpoint<>?').get(user.id,url).n<10,'Dix appareils au plus. Retirez-en un.')
        db.prepare("INSERT INTO push_subs(user,label,endpoint,p256dh,auth,created) VALUES(?,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user=excluded.user,label=excluded.label,p256dh=excluded.p256dh,auth=excluded.auth,status=''")
          .run(user.id,String(data.label||'Appareil').replace(/[\x00-\x1f]/g,' ').slice(0,60),url,b64(p),b64(a),new Date(clock()).toISOString())
        return mine(user,url)
      }
      case 'unsubscribe':db.prepare('DELETE FROM push_subs WHERE user=? AND (endpoint=? OR id=?)').run(user.id,endpoint,Number(data.id)||0);return mine(user,endpoint)
      case 'test':{
        const s=db.prepare('SELECT * FROM push_subs WHERE user=? AND id=?').get(user.id,Number(data.id)||0);check(s,'Appareil introuvable.',404)
        return {essai:await one(s,{title:'Essai de notification',body:'Cet appareil reçoit les avis de votre agence.',url:'/#messagerie'}),...mine(user,endpoint)}
      }
    }
    check(false,'Action inconnue.')
  }
  // Le contenu ne porte ni nom, ni numéro, ni montant : la personne ouvre l’application pour lire la suite.
  const add=(text,see,author)=>{if(text&&db.prepare('SELECT 1 FROM push_subs LIMIT 1').get())queue.push({text,see,author})}
  const rows=(ops,saved,author)=>saved.forEach((r,i)=>{
    // Une mission créée, déplacée ou annulée prévient les seuls comptes des personnes affectées.
    if(r.sheet==='missions'){if(ops[i]?.op==='add'||ops[i]?.op==='set'&&Object.keys(ops[i].cells||{}).some(k=>PLAN.includes(k))){const who=crew(CREW.map(k=>r.cells?.[k]).filter(Boolean));if(who?.length)add(SHEETS.missions,u=>who.includes(String(u.login||'').toLowerCase())&&sheetVisible(r.id,u),author)}return}
    if(ops[i]?.op==='add')add(SHEETS[r.sheet||ops[i].sheet],u=>sheetVisible(r.id,u),author)})
  // Avis d’un automatisme aux comptes qui lisent ce registre.
  const notice=(text,sheet)=>add(text,u=>globalThis.landSheets.right(sheet,u),null)
  const record=(kind,author)=>add(KINDS[kind],u=>kindVisible(kind,u),author)
  async function flush(){
    if(!queue.length)return 0
    const list=queue;queue=[];const jobs=new Map(),subs=db.prepare('SELECT * FROM push_subs').all(),people=new Map()
    for(const {text,see,author} of list)for(const s of subs){
      if(s.user===author)continue
      if(!people.has(s.user))people.set(s.user,account(s.user))
      const u=people.get(s.user);if(!u||!see(u))continue
      jobs.set(s.id+text[0],[s,{title:text[0],body:'Ouvrez l’application pour voir le détail.',url:'/'+text[1],urgent:text[0]==='Alerte de sécurité'}])
    }
    const all=[...jobs.values()].slice(0,200)
    for(let i=0;i<all.length;i+=20)await Promise.all(all.slice(i,i+20).map(([s,m])=>one(s,m)))
    return all.length
  }
  return {manage,rows,record,notice,flush}
}
