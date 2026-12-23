// Ouverture maîtrisée du service foncier · portails partenaires, documents vérifiables, clés d’API et notifications sortantes.
// Rien n’est public par défaut : chaque accès est créé par la direction, limité, journalisé et révocable.
import './public/land-core.js'
import './public/land-schema.js'
import {createHash,createHmac,randomBytes,randomInt} from 'node:crypto'
import {request} from 'node:https'
import {lookup} from 'node:dns/promises'
import {isIP} from 'node:net'

const {sheets,context,clean,right,riskLabel,schedule}=globalThis.landSheets
const sha=v=>createHash('sha256').update(v).digest('hex')
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const text=(v,max,label)=>{check(typeof v==='string'&&v.trim()&&v.trim().length<=max,label+' requis, '+max+' caractères au maximum.');return v.trim()}

export const PROFILES={
  Notaire:['Certificat de localisation','Bornage','Dossier technique','État foncier','Mutation'],
  Banque:['Expertise immobilière','Contre-expertise','Garantie hypothécaire','Vérification foncière'],
  Diaspora:['Visite du terrain','Photos ou vidéo du terrain','Procuration à préparer','Point sur le dossier','Rendez-vous à distance'],
  Client:['Point sur le dossier','Rendez-vous','Devis','Copie d’un document'],
  Promoteur:['Point commercial','Plan de lotissement','Récolement','Rendez-vous']
}
const DAYS=[7,30,90,180,365],FILE=700*1024,FILES=12,TOTAL=8*1024*1024
const STEPS=['Constitution','Levé','Dessin','Déposé','En instruction','Signature','Obtenu','Remis']
// Registres jamais ouverts à l’extérieur : paie, évaluations, échanges internes, réglages et données d’autres tiers.
const CLOSED=new Set(['variables','evaluations','personnel','absences','pointages','messages','alertes','annonces','seuils','connecteurs','echanges','ayants'])
export const OPEN=Object.keys(sheets).filter(k=>!CLOSED.has(k)&&!sheets[k].readers)
const SEALABLE={plans:'Plan',expertises:'Rapport d’expertise',factures:'Devis ou facture',leves:'Campagne de levé',dossiers:'Dossier foncier'}

// --- Adresses autorisées pour une notification · jamais le réseau interne ----------------------
export function publicAddress(ip){
  if(isIP(ip)===4){
    const [a,b,c]=ip.split('.').map(Number)
    return !(a===0||a===10||a===127||a>=224||a===100&&b>=64&&b<128||a===169&&b===254||a===172&&b>=16&&b<32||a===192&&(b===168||b===0&&(c===0||c===2)||b===88&&c===99)||a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113)
  }
  // IPv6 · seule la plage mondiale 2000::/3, hors tunnels et documentation.
  if(isIP(ip)!==6)return false
  const head=ip.toLowerCase().split(':'),first=parseInt(head[0]||'0',16),second=parseInt(head[1]||'0',16)
  return first>=0x2000&&first<=0x3fff&&first!==0x2002&&first!==0x3fff&&!(first===0x2001&&(second<0x200||second===0xdb8))
}
export function hookUrl(value){
  let u
  try{u=new URL(value)}catch{}
  check(u&&u.protocol==='https:'&&!u.username&&!u.password&&(!u.port||u.port==='443')&&!u.hash&&value.length<=400,'Adresse HTTPS publique requise, sans identifiant ni port particulier.')
  const host=u.hostname.replace(/^\[|\]$/g,'')
  check(isIP(host)?publicAddress(host):/\.[a-z][a-z0-9-]+$/i.test(host)&&!/(^|\.)(localhost|local|internal|lan|home|arpa)$/i.test(host),'Cette adresse n’est pas publique.')
  return u.href
}
async function deliver(url,body,headers){
  const u=new URL(hookUrl(url)),host=u.hostname.replace(/^\[|\]$/g,'')
  const found=isIP(host)?[{address:host,family:isIP(host)}]:await lookup(host,{all:true})
  // L’adresse contrôlée est celle utilisée : un changement de DNS entre-temps n’a pas d’effet.
  check(found.length&&found.every(a=>publicAddress(a.address)),'Adresse non publique refusée.')
  return new Promise((ok,no)=>{
    const req=request({host:found[0].address,servername:isIP(host)?undefined:host,path:u.pathname+u.search,method:'POST',timeout:3000,headers:{...headers,Host:u.host,'Content-Length':Buffer.byteLength(body)}},res=>{res.resume();res.statusCode>=200&&res.statusCode<300?ok(res.statusCode):no(Error('Réponse '+res.statusCode))})
    const stop=setTimeout(()=>req.destroy(Error('Délai dépassé')),3000)
    req.on('close',()=>clearTimeout(stop));req.on('timeout',()=>req.destroy(Error('Délai dépassé')));req.on('error',no)
    req.end(body)
  })
}

export function landOpen(db,{list,batch,agencyId,send=deliver}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS open_partners(id INTEGER PRIMARY KEY AUTOINCREMENT,profile TEXT NOT NULL,name TEXT NOT NULL,contact INTEGER,digest TEXT UNIQUE NOT NULL,
      scope TEXT NOT NULL,expires INTEGER NOT NULL,created TEXT NOT NULL,author TEXT NOT NULL,seen TEXT);
    CREATE TABLE IF NOT EXISTS open_log(seq INTEGER PRIMARY KEY AUTOINCREMENT,partner INTEGER NOT NULL,at TEXT NOT NULL,action TEXT NOT NULL,detail TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS open_files(id INTEGER PRIMARY KEY AUTOINCREMENT,partner INTEGER NOT NULL,way TEXT NOT NULL,name TEXT NOT NULL,type TEXT NOT NULL,size INTEGER NOT NULL,sha TEXT NOT NULL,data TEXT NOT NULL,at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS open_seals(id INTEGER PRIMARY KEY AUTOINCREMENT,token TEXT UNIQUE NOT NULL,sheet TEXT NOT NULL,ref INTEGER NOT NULL,face TEXT NOT NULL,state TEXT NOT NULL,file TEXT,created TEXT NOT NULL,author TEXT NOT NULL,revoked TEXT,reason TEXT);
    CREATE TABLE IF NOT EXISTS open_keys(id INTEGER PRIMARY KEY AUTOINCREMENT,label TEXT NOT NULL,digest TEXT UNIQUE NOT NULL,tail TEXT NOT NULL,scope TEXT NOT NULL,writable INTEGER NOT NULL,expires INTEGER NOT NULL,created TEXT NOT NULL,author TEXT NOT NULL,used TEXT);
    CREATE TABLE IF NOT EXISTS open_hooks(id INTEGER PRIMARY KEY AUTOINCREMENT,url TEXT NOT NULL,secret TEXT NOT NULL,scope TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,created TEXT NOT NULL,last TEXT,status TEXT);
    CREATE TABLE IF NOT EXISTS open_queue(id INTEGER PRIMARY KEY AUTOINCREMENT,hook INTEGER NOT NULL,event TEXT NOT NULL,tries INTEGER NOT NULL DEFAULT 0,next INTEGER NOT NULL);`)
  const now=()=>new Date().toISOString(),audit=(action,kind,id,actor)=>db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(action,kind,String(id),actor)
  const rows=sheet=>list('landRows').filter(r=>r.sheet===sheet).map(r=>({id:r.id,...r.cells}))
  const ctx=()=>context(list('landRows'),now().slice(0,10))
  const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
  const known=(sheet,id)=>{const r=list('landRows').find(x=>x.id===id&&x.sheet===sheet);check(r,'Fiche introuvable.',404);return r}

  // --- Portails partenaires --------------------------------------------------------------------
  function scopeOf(input){
    const out={parcelles:[],dossiers:[],ventes:[],developments:[]}
    for(const key of Object.keys(out)){
      const ids=input?.[key]??[]
      check(Array.isArray(ids)&&ids.length<=200&&ids.every(n=>Number.isSafeInteger(n)&&n>0),'Sélection invalide.')
      for(const id of new Set(ids)){
        if(key==='developments')check(list('developments').some(d=>d.id===id),'Lotissement introuvable.',404)
        else known(key,id)
        out[key].push(id)
      }
    }
    check(Object.values(out).some(a=>a.length),'Choisissez au moins un terrain, un dossier, une vente ou un lotissement.')
    return out
  }
  function invite(data,user){
    check(Object.hasOwn(PROFILES,data.profile),'Type de portail inconnu.')
    check(DAYS.includes(data.days),'Durée d’accès invalide.')
    const name=text(data.name,150,'Nom du partenaire'),scope=scopeOf(data.scope)
    if(data.contact)check(list('contacts').some(c=>c.id===data.contact&&!c.anonymizedAt),'Contact introuvable.',404)
    check(db.prepare('SELECT count(*) AS n FROM open_partners').get().n<500,'Limite de 500 accès atteinte. Révoquez les anciens.',409)
    const token=agencyId+'.'+randomBytes(32).toString('hex'),code=String(randomInt(10000000,100000000)),expires=Date.now()+data.days*86400000
    return tx(()=>{
      // Un numéro déjà cité dans les échanges n’est jamais redonné, même après une restauration sur une base vide.
      const cited=rows('echanges').reduce((n,e)=>Number.isSafeInteger(e.acces)&&e.acces<1e12?Math.max(n,e.acces):n,db.prepare("SELECT seq FROM sqlite_sequence WHERE name='open_partners'").get()?.seq||0)
      const id=Number(db.prepare('INSERT INTO open_partners(id,profile,name,contact,digest,scope,expires,created,author) VALUES(?,?,?,?,?,?,?,?,?)').run(cited+1,data.profile,name,data.contact||null,sha(token+'|'+code),JSON.stringify(scope),expires,now(),user.name).lastInsertRowid)
      audit('create','open_partners',id,user.login)
      return {id,token,code,expires}
    })
  }
  const drop=ids=>{for(const id of ids)for(const t of ['open_files','open_log'])db.prepare('DELETE FROM '+t+' WHERE partner=?').run(id)}
  function enter({token,code}){
    check(typeof token==='string'&&/^\d{1,15}\.[a-f0-9]{64}$/.test(token)&&/^\d{8}$/.test(String(code)),'Accès indisponible ou code incorrect.',404)
    const p=db.prepare('SELECT * FROM open_partners WHERE digest=? AND expires>?').get(sha(token+'|'+code),Date.now())
    check(p,'Accès indisponible ou code incorrect.',404)
    return {...p,scope:JSON.parse(p.scope)}
  }
  const note=(p,action,detail='')=>{
    db.prepare('INSERT INTO open_log(partner,at,action,detail) VALUES(?,?,?,?)').run(p.id,now(),action,String(detail).slice(0,200))
    db.prepare('DELETE FROM open_log WHERE partner=? AND seq NOT IN (SELECT seq FROM open_log WHERE partner=? ORDER BY seq DESC LIMIT 500)').run(p.id,p.id)
  }
  function view(p){
    const c=ctx(),bank=['Notaire','Banque'].includes(p.profile),get=(s,k,r)=>c.get(s,k,r)??null
    const pick=(sheet,key=sheet)=>c.rows(sheet).filter(r=>p.scope[key].includes(r.id))
    const parcelles=pick('parcelles').map(r=>{
      const risk=c.risk(r),out={id:r.id,nom:r.designation,commune:r.commune||'',lotissement:r.lotissement||'',ilot:r.ilot||'',lot:r.lot||'',titre:r.titre||'',surface:r.surface??null,levee:r.levee??null,controle:r.controle||'À faire'}
      // Les alertes détaillées sont réservées aux professionnels désignés par la direction.
      if(bank)Object.assign(out,{numero:r.numero||'',niveau:riskLabel(risk),alertes:risk.flags})
      if(p.profile==='Banque')out.evaluations=(c.index('expertises','parcelle').get(r.id)||[]).filter(e=>e.etat==='Validée').map(e=>({objet:e.objet,comparaison:get('expertises','comparaison',e),liquidation:get('expertises','liquidation',e)}))
      return out
    })
    const dossiers=pick('dossiers').map(d=>({id:d.id,objet:d.objet,procedure:d.procedure||'',commune:d.commune||'',etape:d.etape||'Constitution',rang:STEPS.indexOf(d.etape==='Complément demandé'?'En instruction':d.etape||'Constitution'),complement:d.etape==='Complément demandé',depot:d.depot||null,echeance:get('dossiers','echeance',d)||null,obtenu:d.obtenu||null,manquantes:get('dossiers','manquantes',d)||''}))
    const ventes=pick('ventes').map(v=>({id:v.id,reference:v.reference,etat:v.etat||'',prix:v.prix||0,encaisse:get('ventes','encaisse',v)||0,solde:get('ventes','solde',v)||0,exigible:get('ventes','exigible',v)||0,echeances:schedule(v).slice(0,240)}))
    const lots=list('lots')
    const lotissements=list('developments').filter(d=>p.scope.developments.includes(d.id)).map(d=>{
      const own=lots.filter(l=>l.developmentId===d.id),count={}
      for(const l of own)count[l.status]=(count[l.status]||0)+1
      const ids=new Set(own.map(l=>l.id)),sales=c.rows('ventes').filter(v=>ids.has(v.lot)&&v.etat!=='Désistement')
      return {id:d.id,nom:d.name,ville:d.city,lots:own.length,etats:count,vendu:sales.reduce((n,v)=>n+(v.prix||0),0),encaisse:sales.reduce((n,v)=>n+(get('ventes','encaisse',v)||0),0)}
    })
    const agency=list('agency')[0]||{}
    return {profil:p.profile,nom:p.name,expire:p.expires,cabinet:{nom:agency.name||'',telephone:agency.phone||'',courriel:agency.email||''},etapes:STEPS,natures:PROFILES[p.profile],
      parcelles,dossiers,ventes,lotissements,
      echanges:rows('echanges').filter(e=>e.acces===p.id).slice(-100).map(e=>({id:e.id,type:e.type,nature:e.nature||'',texte:e.texte||'',date:e.date,etat:e.etat||'Nouveau',reponse:e.reponse||'',repondu:!!e.reponse,cabinet:e.type==='Message du cabinet'})),
      fichiers:db.prepare('SELECT id,way,name,type,size,sha,at FROM open_files WHERE partner=? ORDER BY id').all(p.id)}
  }
  // Une demande reçue devient une ligne du registre « Échanges partenaires », relue et traitée par le cabinet.
  function ask(p,data){
    const own=rows('echanges').filter(e=>e.acces===p.id)
    check(own.filter(e=>e.date===now().slice(0,10)).length<30,'Limite de 30 envois par jour atteinte.',429)
    const type=data.type==='Message'?'Message':'Demande',cells={objet:'',partenaire:p.name,profil:p.profile,acces:p.id,type,texte:text(data.texte,3000,'Message'),date:now().slice(0,10),etat:'Nouveau'}
    if(type==='Demande'){check(PROFILES[p.profile].includes(data.nature),'Nature de demande inconnue.');cells.nature=data.nature}
    for(const [key,field] of [['parcelles','parcelle'],['dossiers','dossier']])if(data[field]){check(p.scope[key].includes(data[field]),'Fiche non partagée.',403);cells[field]=data[field]}
    cells.objet=(cells.nature||'Message')+' · '+p.name
    return cells
  }
  const writer=p=>({id:'portail:'+p.id,login:'Portail · '+p.name,name:'Portail · '+p.name,role:'manager'})
  function readFile(data){
    const name=text(data.name,120,'Nom du fichier').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_'),m=/^data:(image\/jpeg|image\/png|image\/webp|application\/pdf);base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(data.data||''))
    check(m,'Image JPEG, PNG, WebP ou fichier PDF requis.')
    const bytes=Buffer.from(m[2],'base64'),head=bytes.subarray(0,12)
    const real=m[1]==='application/pdf'?head.subarray(0,5).toString()==='%PDF-':m[1]==='image/png'?head.readUInt32BE(0)===0x89504e47:m[1]==='image/jpeg'?head[0]===0xff&&head[1]===0xd8:head.subarray(8,12).toString()==='WEBP'
    check(bytes.length>=12&&real,'Le contenu ne correspond pas au type du fichier.')
    check(bytes.length<=FILE,'Fichier trop lourd : 700 Ko au maximum.',413)
    return {name,type:m[1],size:bytes.length,sha:sha(bytes),data:m[2]}
  }
  function keepFile(partner,way,data){
    const f=readFile(data)
    check(db.prepare('SELECT count(*) AS n FROM open_files WHERE partner=? AND way=?').get(partner,way).n<FILES,'Limite de '+FILES+' fichiers atteinte.',409)
    check(db.prepare('SELECT coalesce(sum(size),0) AS n FROM open_files').get().n+f.size<=TOTAL,'Espace des fichiers partagés plein. Supprimez les anciens fichiers.',409)
    return Number(db.prepare('INSERT INTO open_files(partner,way,name,type,size,sha,data,at) VALUES(?,?,?,?,?,?,?,?)').run(partner,way,f.name,f.type,f.size,f.sha,f.data,now()).lastInsertRowid)
  }
  const fileOf=(id,partner)=>{const f=db.prepare('SELECT * FROM open_files WHERE id=?').get(id);check(f&&(partner===undefined||f.partner===partner),'Fichier introuvable.',404);return {name:f.name,type:f.type,sha:f.sha,data:f.data}}
  // Point d’entrée unique du portail. Chaque appel revérifie le lien, le code et l’échéance.
  function portal(data){
    const p=enter(data)
    if(data.action==='fichier'){const f=fileOf(data.id,p.id);note(p,'Téléchargement',f.name);return f}
    if(data.action==='deposer')return tx(()=>{const id=keepFile(p.id,'reçu',data.file);note(p,'Dépôt',data.file.name);return {id,...view(p)}})
    if(data.action==='demander'){
      const key='portail-'+p.id+'-'+String(data.key||'').replace(/[^a-zA-Z0-9-]/g,'').slice(0,40)
      check(key.length>=20,'Identifiant d’envoi requis.')
      // Un renvoi après coupure du réseau reproduit la même ligne, sans doublon.
      if(!db.prepare("SELECT 1 FROM idempotency_keys WHERE kind='landRows' AND token=?").get(key)){
        const cells=ask(p,data)
        batch([{op:'add',sheet:'echanges',cells}],key,writer(p));note(p,cells.type,cells.objet)
      }
      return {...view(p),changed:true}
    }
    check(data.action===undefined||data.action==='voir','Action inconnue.')
    db.prepare('UPDATE open_partners SET seen=? WHERE id=?').run(now(),p.id)
    note(p,'Consultation')
    return view(p)
  }

  // --- Documents vérifiables ---------------------------------------------------------------------
  const face=(sheet,row)=>{
    const c=ctx(),r=c.rows(sheet).find(x=>x.id===row.id),plot=c.rows('parcelles').find(p=>p.id===r.parcelle),who=c.rows('personnel').find(p=>p.id===(r.auteur||r.chef))
    // Aucun nom de client, aucun montant, aucune coordonnée.
    return {document:SEALABLE[sheet],reference:sheet==='plans'?c.get('plans','numero',r)||r.titre:sheet==='dossiers'||sheet==='expertises'?'N° '+r.id:r.reference||r.chantier||'N° '+r.id,nature:r.nature||r.procedure||r.type||r.methode||'',commune:r.commune||plot?.commune||'',
      superficie:sheet==='expertises'?r.surface??null:plot?plot.levee??plot.surface??null:null,date:r.date||r.ouverture||null,auteur:who?.nom||''}
  }
  function seal(data,user){
    check(Object.hasOwn(SEALABLE,data.sheet),'Type de document non vérifiable.')
    const row=known(data.sheet,data.ref)
    check(!data.file||/^[a-f0-9]{64}$/.test(data.file),'Empreinte de fichier invalide.')
    if(data.sheet==='plans')check(row.cells.etat==='Validé','Validez d’abord ce plan.',409)
    if(data.sheet==='expertises')check(row.cells.etat==='Validée','Validez d’abord cette évaluation.',409)
    const token=agencyId+'.'+randomBytes(16).toString('hex'),shown=face(data.sheet,row)
    return tx(()=>{
      const id=Number(db.prepare('INSERT INTO open_seals(token,sheet,ref,face,state,file,created,author) VALUES(?,?,?,?,?,?,?,?)').run(token,data.sheet,row.id,JSON.stringify(shown),sha(JSON.stringify(row.cells)),data.file||null,now(),user.name).lastInsertRowid)
      audit('create','open_seals',id,user.login)
      return {id,token,...shown}
    })
  }
  function verify(token){
    const s=/^\d{1,15}\.[a-f0-9]{32}$/.test(String(token))&&db.prepare('SELECT * FROM open_seals WHERE token=?').get(token)
    check(s,'Aucun document ne correspond à ce code.',404)
    const row=list('landRows').find(r=>r.id===s.ref&&r.sheet===s.sheet)
    return {etat:s.revoked?'Révoqué':'Émis par le cabinet',motif:s.revoked?s.reason:'',cabinet:list('agency')[0]?.name||'',emis:s.created,empreinte:s.file,
      evolution:!s.revoked&&(!row||sha(JSON.stringify(row.cells))!==s.state),...JSON.parse(s.face)}
  }

  // --- Interface pour logiciels tiers ------------------------------------------------------------
  const scopeKeys=(input,all=OPEN)=>{check(Array.isArray(input)&&input.length&&input.every(k=>all.includes(k)),'Choisissez au moins un registre autorisé.');return [...new Set(input)]}
  function key(data,user){
    const label=text(data.label,80,'Nom du logiciel'),scope=scopeKeys(data.scope)
    check(DAYS.includes(data.days),'Durée invalide.')
    check(db.prepare('SELECT count(*) AS n FROM open_keys').get().n<30,'Limite de 30 clés atteinte.',409)
    const secret='lpa_'+agencyId+'_'+randomBytes(24).toString('hex')
    return tx(()=>{
      const id=Number(db.prepare('INSERT INTO open_keys(label,digest,tail,scope,writable,expires,created,author) VALUES(?,?,?,?,?,?,?,?)').run(label,sha(secret),secret.slice(-4),JSON.stringify(scope),data.writable===true?1:0,Date.now()+data.days*86400000,now(),user.name).lastInsertRowid)
      audit('create','open_keys',id,user.login)
      return {id,secret}
    })
  }
  function access(secret){
    const k=db.prepare('SELECT * FROM open_keys WHERE digest=? AND expires>?').get(sha(String(secret)),Date.now())
    check(k,'Clé inconnue, expirée ou révoquée.',401)
    if(!k.used||Date.now()-Date.parse(k.used)>60000)db.prepare('UPDATE open_keys SET used=? WHERE id=?').run(now(),k.id)
    return {...k,scope:JSON.parse(k.scope)}
  }
  const robot=k=>({id:'api:'+k.id,login:'API · '+k.label,name:'API · '+k.label,role:'foncier'})
  function read(k,sheet,query){
    check(k.scope.includes(sheet)&&OPEN.includes(sheet),'Registre non autorisé pour cette clé.',403)
    const limit=query.limit===null?100:Number(query.limit),after=query.after===null?0:Number(query.after)
    check(Number.isInteger(limit)&&limit>=1&&limit<=1000&&Number.isSafeInteger(after)&&after>=0,'Pagination invalide : limit de 1 à 1000, after = dernier identifiant reçu.',400)
    check(query.since===null||Number.isFinite(Date.parse(query.since)),'Date « since » invalide.',400)
    const c=ctx(),meta=new Map(list('landRows').map(r=>[r.id,r])),cols=sheets[sheet].columns
    const found=c.rows(sheet).filter(r=>r.id>after&&(query.since===null||Date.parse(meta.get(r.id).updatedAt)>=Date.parse(query.since))).sort((a,b)=>a.id-b.id),page=found.slice(0,limit)
    return {registre:sheet,donnees:page.map(r=>({id:r.id,modifie:meta.get(r.id).updatedAt,...Object.fromEntries(cols.map(x=>[x.key,c.get(sheet,x.key,r)??null]))})),suivant:found.length>limit?page.at(-1).id:null}
  }
  function push(k,sheet,data,token){
    check(k.writable,'Clé en lecture seule.',403)
    check(k.scope.includes(sheet)&&OPEN.includes(sheet),'Registre non autorisé pour cette clé.',403)
    // Une clé écrit au plus comme un agent foncier : ni finances, ni registres à écriture réservée.
    check(right(sheet,{role:'foncier'},'write'),'Écriture non ouverte aux logiciels tiers pour ce registre.',403)
    check(Array.isArray(data.lignes)&&data.lignes.length>=1&&data.lignes.length<=200,'De 1 à 200 lignes dans « lignes ».',400)
    check(typeof token==='string'&&/^[a-zA-Z0-9-]{8,60}$/.test(token),'En-tête Idempotency-Key requis (8 à 60 caractères).',400)
    const ops=data.lignes.map(l=>{
      check(l&&typeof l==='object'&&!Array.isArray(l),'Ligne invalide.',400)
      const {id,...cells}=l
      if(id!==undefined)known(sheet,id)
      clean(sheet,cells)
      return id===undefined?{op:'add',sheet,cells}:{op:'set',id,cells}
    })
    const done=batch(ops,'api-'+k.id+'-'+token,robot(k))
    return {lignes:done.rows.map(r=>({id:r.id})),rejoue:!!done.replay}
  }
  function openapi(base){
    const type=c=>c.type==='bool'?{type:'boolean'}:['num','money','coord','ref'].includes(c.type)&&!c.calc?{type:'number'}:c.type==='date'?{type:'string',format:'date'}:c.type==='pick'&&c.options&&!c.open?{type:'string',enum:c.options}:{type:'string'}
    const schemas={},paths={}
    for(const k of OPEN){
      const inputs=new Set(sheets[k].inputs.map(c=>c.key)),writable=right(k,{role:'foncier'},'write')
      schemas[k]={type:'object',description:sheets[k].title,properties:{id:{type:'integer'},...Object.fromEntries(sheets[k].columns.map(c=>[c.key,inputs.has(c.key)?{...type(c),description:c.label}:{description:c.label+' (calculé)',readOnly:true}]))}}
      const list={summary:sheets[k].title+' · lire',parameters:[{name:'limit',in:'query',schema:{type:'integer',default:100,maximum:1000}},{name:'after',in:'query',schema:{type:'integer'}},{name:'since',in:'query',schema:{type:'string',format:'date-time'}},{name:'format',in:'query',schema:{type:'string',enum:['json','csv']}}],responses:{200:{description:'Lignes du registre',content:{'application/json':{schema:{type:'object',properties:{registre:{type:'string'},donnees:{type:'array',items:{$ref:'#/components/schemas/'+k}},suivant:{type:['integer','null']}}}}}}}}
      paths['/'+k]={get:list,...(writable?{post:{summary:sheets[k].title+' · ajouter ou modifier',parameters:[{name:'Idempotency-Key',in:'header',required:true,schema:{type:'string'}}],requestBody:{required:true,content:{'application/json':{schema:{type:'object',required:['lignes'],properties:{lignes:{type:'array',maxItems:200,items:{$ref:'#/components/schemas/'+k}}}}}}},responses:{200:{description:'Identifiants enregistrés'}}}}:{})}
    }
    return {openapi:'3.1.0',info:{title:'LOGIS PRO AFRICA · service foncier',version:'1',description:'Clé remise par la direction du cabinet. 120 appels par minute.'},servers:[{url:base+'/api/v1'}],security:[{cle:[]}],paths,components:{securitySchemes:{cle:{type:'http',scheme:'bearer'}},schemas}}
  }

  // --- Notifications sortantes ---------------------------------------------------------------------
  function hook(data,user){
    const url=hookUrl(String(data.url||'')),scope=scopeKeys(data.scope,[...OPEN,'echanges'])
    check(db.prepare('SELECT count(*) AS n FROM open_hooks').get().n<10,'Limite de 10 adresses atteinte.',409)
    const secret=randomBytes(24).toString('hex')
    return tx(()=>{
      const id=Number(db.prepare('INSERT INTO open_hooks(url,secret,scope,created) VALUES(?,?,?,?)').run(url,secret,JSON.stringify(scope),now()).lastInsertRowid)
      audit('create','open_hooks',id,user.login)
      return {id,secret}
    })
  }
  // Un avis dit quelle ligne a changé, jamais son contenu.
  function notify(ops,saved){
    const hooks=db.prepare('SELECT id,scope FROM open_hooks WHERE active=1').all()
    if(!hooks.length)return 0
    let n=0
    saved.forEach((r,i)=>{
      const sheet=r.sheet||ops[i]?.sheet
      if(!sheet)return
      for(const h of hooks)if(JSON.parse(h.scope).includes(sheet)){
        db.prepare('INSERT INTO open_queue(hook,event,next) VALUES(?,?,?)').run(h.id,JSON.stringify({id:randomBytes(12).toString('hex'),evenement:ops[i]?.op==='add'?'ajout':ops[i]?.op==='del'?'suppression':'modification',registre:sheet,ligne:r.id,date:now()}),Date.now());n++
      }
    })
    db.exec('DELETE FROM open_queue WHERE id NOT IN (SELECT id FROM open_queue ORDER BY id DESC LIMIT 2000)')
    return n
  }
  let flushing=false
  async function flush(max=20){
    if(flushing)return 0
    flushing=true
    try{
      const due=db.prepare('SELECT q.*,h.url,h.secret FROM open_queue q JOIN open_hooks h ON h.id=q.hook AND h.active=1 WHERE q.next<=? ORDER BY q.id LIMIT ?').all(Date.now(),max)
      await Promise.all(due.map(async q=>{
        const stamp=String(Math.floor(Date.now()/1000))
        let status
        try{status='Livré · '+await send(q.url,q.event,{'Content-Type':'application/json','User-Agent':'LogisPro-Webhook/1','X-Logis-Date':stamp,'X-Logis-Signature':'sha256='+createHmac('sha256',q.secret).update(stamp+'.'+q.event).digest('hex')});db.prepare('DELETE FROM open_queue WHERE id=?').run(q.id)}
        catch(e){
          status='Échec · '+String(e.message).slice(0,80)
          // Nouvel essai après 1, 5, 25, 125 puis 625 minutes, puis abandon.
          if(q.tries>=5)db.prepare('DELETE FROM open_queue WHERE id=?').run(q.id)
          else db.prepare('UPDATE open_queue SET tries=tries+1,next=? WHERE id=?').run(Date.now()+60000*5**q.tries,q.id)
        }
        db.prepare('UPDATE open_hooks SET last=?,status=? WHERE id=?').run(now(),status,q.hook)
      }))
      return due.length
    }finally{flushing=false}
  }

  // --- Vue et actions de la direction --------------------------------------------------------------
  function overview(full){
    const seals=db.prepare('SELECT id,token,sheet,ref,face,file,created,author,revoked,reason FROM open_seals ORDER BY id DESC LIMIT 300').all().map(s=>({...s,face:JSON.parse(s.face)}))
    if(!full)return {full,seals,sealable:SEALABLE}
    return {full,seals,sealable:SEALABLE,profiles:PROFILES,open:OPEN,
      partners:db.prepare('SELECT id,profile,name,scope,expires,created,author,seen FROM open_partners ORDER BY id DESC').all().map(p=>({...p,scope:JSON.parse(p.scope)})),
      log:db.prepare('SELECT partner,at,action,detail FROM open_log ORDER BY seq DESC LIMIT 200').all(),
      files:db.prepare('SELECT id,partner,way,name,type,size,at FROM open_files ORDER BY id DESC').all(),
      keys:db.prepare('SELECT id,label,tail,scope,writable,expires,created,used FROM open_keys ORDER BY id DESC').all().map(k=>({...k,scope:JSON.parse(k.scope)})),
      hooks:db.prepare('SELECT h.id,h.url,h.scope,h.active,h.last,h.status,(SELECT count(*) FROM open_queue q WHERE q.hook=h.id) AS waiting FROM open_hooks h ORDER BY h.id DESC').all().map(h=>({...h,scope:JSON.parse(h.scope)}))}
  }
  function manage(data,user){
    const remove=(table,after)=>tx(()=>{check(Number.isSafeInteger(data.id)&&db.prepare('DELETE FROM '+table+' WHERE id=?').run(data.id).changes===1,'Élément introuvable.',404);after?.();audit('delete',table,data.id,user.login);return {ok:true}})
    switch(data.action){
      case 'seal':return seal(data,user)
      case 'unseal':return tx(()=>{const reason=text(data.reason,200,'Motif');check(db.prepare('UPDATE open_seals SET revoked=?,reason=? WHERE id=? AND revoked IS NULL').run(now(),reason,data.id).changes===1,'Document introuvable ou déjà révoqué.',404);audit('update','open_seals',data.id,user.login);return {ok:true}})
      case 'invite':return invite(data,user)
      case 'uninvite':return remove('open_partners',()=>drop([data.id]))
      case 'send':return tx(()=>{check(db.prepare('SELECT 1 FROM open_partners WHERE id=?').get(data.id),'Accès introuvable.',404);const id=keepFile(data.id,'envoyé',data.file);audit('create','open_files',id,user.login);return {id}})
      case 'file':{const f=fileOf(data.id);audit('read','open_files',data.id,user.login);return f}
      case 'unfile':return remove('open_files')
      case 'key':return key(data,user)
      case 'unkey':return remove('open_keys')
      case 'hook':return hook(data,user)
      case 'unhook':return remove('open_hooks',()=>db.prepare('DELETE FROM open_queue WHERE hook=?').run(data.id))
      default:check(false,'Action inconnue.',404)
    }
  }
  function forget(contact){const ids=db.prepare('SELECT id FROM open_partners WHERE contact=?').all(contact).map(r=>r.id);drop(ids);db.prepare('DELETE FROM open_partners WHERE contact=?').run(contact)}
  return {portal,verify,overview,manage,access,read,push,openapi,notify,flush,forget}
}
