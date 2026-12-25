// Vitrine maîtrisée du cabinet · avancement en photos et vidéos, vues 360°, procurations, fichiers lourds des portails et identité visuelle.
// Rien n’est publié par défaut. Chaque image est nettoyée ici de sa position et de ses métadonnées avant d’être gardée.
import './public/land-schema.js'
import './public/portal-look.js'
import {createHash} from 'node:crypto'
import {objectStore,storageConfig} from './object-store.mjs'
import {TYPES,MAX,CLOUD} from './land-files.mjs'
import {cleanJpeg,cleanPng,cleanVideo} from './media-clean.mjs'

const MB=1048576,PHOTO=600*1024,PANO=1600*1024,LOGO=60*1024,SPACE=20*MB,SPACE_CLOUD=4*MB,FILES=12,EACH=200*MB,TOTAL=2048*MB
const TARGETS={parcelles:'Terrain',dossiers:'Dossier',lots:'Lot',developments:'Lotissement'},KINDS={photo:'Photo',video:'Vidéo',pano:'Vue 360°'}
const COLUMNS=['kind','sheet','ref','source','title','day','note','points','cap','mime','size','sha','bytes','key','author','at']
const sha=v=>createHash('sha256').update(v).digest('hex'),day=/^\d{4}-\d\d-\d\d$/
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const text=(v,max,label,need=true)=>{const s=typeof v==='string'?v.replace(/[\x00-\x09\x0b-\x1f\x7f]+/g,' ').trim():'';check(!need||s,label+' : à renseigner.');check(s.length<=max,label+' : '+max+' caractères au maximum.');return s}
const date=(v,label)=>{check(typeof v==='string'&&day.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v,label+' : date invalide.');return v}
const plain=d=>d.split('-').reverse().join('/')
function pins(list){
  check(Array.isArray(list)&&list.length<=60,'60 points d’intérêt au maximum.')
  return JSON.stringify(list.map(p=>{check(p&&Number.isFinite(p.yaw)&&Math.abs(p.yaw)<=180&&Number.isFinite(p.pitch)&&Math.abs(p.pitch)<=90,'Point d’intérêt invalide.');return {yaw:p.yaw,pitch:p.pitch,label:text(p.label,100,'Nom du point')}}))
}
export const showcaseActions=['media-show','media-remove','power-visa','look-set','name-set','name-drop']
// Retirer reste possible quand la formule ferme les portails.
export const showcaseOpens=data=>data.action==='media-show'?data.portal===true||data.public===true:['power-visa','look-set','name-set'].includes(data.action)

export function landShowcase(db,{list,batch,jobs,agencyId,cloud=false,open,names=()=>null,config=storageConfig()}){
  db.exec(`CREATE TABLE IF NOT EXISTS portal_media(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT NOT NULL,sheet TEXT NOT NULL,ref INTEGER NOT NULL,source INTEGER,title TEXT NOT NULL,day TEXT NOT NULL,note TEXT NOT NULL,points TEXT,cap REAL,
      mime TEXT NOT NULL,size INTEGER NOT NULL,sha TEXT NOT NULL,bytes BLOB,key TEXT UNIQUE,author TEXT NOT NULL,at TEXT NOT NULL,portal INTEGER NOT NULL DEFAULT 0,public INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS portal_look(id INTEGER PRIMARY KEY CHECK(id=1),color TEXT,logo TEXT,at TEXT NOT NULL,author TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS portal_powers(id INTEGER PRIMARY KEY AUTOINCREMENT,partner INTEGER NOT NULL,piece INTEGER NOT NULL,file INTEGER NOT NULL,sha TEXT NOT NULL,grantor TEXT NOT NULL,agent TEXT NOT NULL,purpose TEXT NOT NULL,sent TEXT NOT NULL,
      verdict TEXT,original INTEGER NOT NULL DEFAULT 0,reason TEXT,decider TEXT,decided TEXT,withdrawn TEXT);`)
  if(!db.prepare("SELECT 1 FROM pragma_table_info('open_files') WHERE name='key'").get())db.exec('ALTER TABLE open_files ADD COLUMN key TEXT')
  // Fin d’un accès, quel qu’en soit le chemin : ses procurations partent, et les contenus déposés chez l’hébergeur sont effacés par la file.
  const queue="INSERT OR IGNORE INTO jobs(kind,ref,next,created) VALUES('portail',old.key,CAST(strftime('%s','now') AS INTEGER)*1000,CAST(strftime('%s','now') AS INTEGER)*1000)"
  db.exec(`CREATE TRIGGER IF NOT EXISTS open_files_object AFTER DELETE ON open_files WHEN old.key IS NOT NULL BEGIN ${queue}; END;
    CREATE TRIGGER IF NOT EXISTS portal_media_object AFTER DELETE ON portal_media WHEN old.key IS NOT NULL BEGIN ${queue}; END;
    CREATE TRIGGER IF NOT EXISTS open_partners_powers AFTER DELETE ON open_partners BEGIN DELETE FROM portal_powers WHERE partner=old.id; END;`)
  const store=config.ready?objectStore(config,{timeout:cloud?15000:60000}):null,max=cloud?CLOUD:MAX,space=cloud?SPACE_CLOUD:SPACE
  const now=()=>new Date().toISOString(),today=()=>now().slice(0,10),audit=(action,kind,id,user)=>db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(action,kind,String(id),user.login)
  const need=()=>check(store,'Fichiers lourds et vidéos indisponibles : aucun stockage externe n’est réglé sur ce serveur.',503)
  const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
  async function fetchObject(key,size,digest){need();const bytes=await store.get(key);check(bytes.length===size&&sha(bytes)===digest,'Fichier altéré. Téléchargement bloqué.',409);return bytes}
  const referenced=key=>!!db.prepare('SELECT 1 FROM open_files WHERE key=? UNION SELECT 1 FROM portal_media WHERE key=?').get(key,key)
  async function erase(key){need();if(!referenced(key))await store.remove(key)}
  // Un objet déjà envoyé dont la fiche n’a pas pu être écrite est effacé par la file.
  async function stored(bytes,write){const {key}=await store.put(agencyId,bytes);try{return write(key)}catch(e){jobs.add('portail',key);throw e}}

  // --- Images et vidéos ------------------------------------------------------------------------------
  const records=sheet=>['lots','developments'].includes(sheet)?list(sheet):list('landRows').filter(r=>r.sheet===sheet)
  const labelOf=(sheet,r)=>!r?'Fiche supprimée':sheet==='lots'?['Lot '+r.number,r.blockCode&&'îlot '+r.blockCode,list('developments').find(d=>d.id===r.developmentId)?.name].filter(Boolean).join(' · '):sheet==='developments'?r.name:sheet==='dossiers'?r.cells.objet:r.cells.designation
  async function add(meta,bytes,user){
    check(Object.hasOwn(KINDS,meta.kind),'Type de média inconnu.');check(Object.hasOwn(TARGETS,meta.sheet),'Choisissez un terrain, un dossier, un lot ou un lotissement.')
    const ref=Number(meta.ref);check(records(meta.sheet).some(r=>r.id===ref),'Fiche introuvable.',404)
    const when=date(meta.day,'Date de prise de vue');check(when<=today(),'La date de prise de vue est dans le futur.')
    const row={kind:meta.kind,sheet:meta.sheet,ref,source:null,title:text(meta.title,120,'Titre'),day:when,note:text(meta.note,500,'Commentaire',false),points:null,cap:null,author:user.name,at:now()}
    if(meta.kind==='pano'){
      const source=Number(meta.source),pano=list('landRows').find(r=>r.id===source&&r.sheet==='panoramas');check(pano&&(meta.sheet==='parcelles'?pano.cells.parcelle:pano.cells.lot)===ref,'Vue 360° introuvable.',404)
      let points;try{points=JSON.parse(meta.points||'[]')}catch{};Object.assign(row,{source,points:pins(points),cap:Number.isFinite(pano.cells.cap)?pano.cells.cap:null})
    }
    if(meta.kind==='video'){
      need();check(bytes.length&&bytes.length<=max,'Vidéo de '+max/MB+' Mo au maximum.',413)
      const clean=cleanVideo(bytes).bytes;check(db.prepare('SELECT coalesce(sum(size),0) AS n FROM portal_media WHERE key IS NOT NULL').get().n+clean.length<=TOTAL,'Espace des vidéos plein. Supprimez les anciennes.',409)
      return stored(clean,key=>insert({...row,mime:'video/mp4',size:clean.length,sha:sha(clean),bytes:null,key},user))
    }
    const limit=meta.kind==='pano'?PANO:PHOTO;check(bytes.length&&bytes.length<=limit,'Image trop lourde : '+Math.round(limit/1024)+' Ko au maximum après réduction.',413)
    const clean=cleanJpeg(bytes);check(clean.width<=8192&&clean.height<=8192&&(meta.kind!=='pano'||Math.abs(clean.width/clean.height-2)<=.02),meta.kind==='pano'?'Image équirectangulaire attendue : deux fois plus large que haute.':'Image trop grande.')
    check(db.prepare('SELECT coalesce(sum(length(bytes)),0) AS n FROM portal_media').get().n+clean.bytes.length<=space,'Espace des photos publiées plein ('+space/MB+' Mo). Supprimez les anciennes.',409)
    return insert({...row,mime:'image/jpeg',size:clean.bytes.length,sha:sha(clean.bytes),bytes:clean.bytes,key:null},user)
  }
  function insert(row,user){
    return tx(()=>{
      check(db.prepare('SELECT count(*) AS n FROM portal_media').get().n<1000,'Limite de 1 000 médias atteinte.',409)
      // Une vue 360° republiée remplace la précédente et garde les mêmes destinataires.
      const old=row.source?db.prepare('SELECT id,portal,public FROM portal_media WHERE source=?').get(row.source):null
      if(old)db.prepare('DELETE FROM portal_media WHERE id=?').run(old.id)
      const id=Number(db.prepare('INSERT INTO portal_media('+COLUMNS.join(',')+',portal,public) VALUES('+COLUMNS.map(()=>'?').join(',')+',?,?)').run(...COLUMNS.map(k=>row[k]),old?.portal||0,old?.public||0).lastInsertRowid)
      audit('create','portal_media',id,user);return {id}
    })
  }
  const media=id=>{const m=Number.isSafeInteger(id)&&db.prepare('SELECT * FROM portal_media WHERE id=?').get(id);check(m,'Média introuvable.',404);return m}
  const contentOf=async m=>({name:m.title.replace(/[\\/:*?"<>|]/g,'_')+(m.mime==='video/mp4'?'.mp4':'.jpg'),type:m.mime,bytes:m.key?await fetchObject(m.key,m.size,m.sha):Buffer.from(m.bytes)})
  // Fiches ouvertes à un accès · même règle que les listes du portail, plus les lots achetés et leur lotissement.
  function reach(scope){
    const rows=list('landRows'),people=new Set(list('contacts').filter(c=>(scope.clients||[]).includes(c.id)&&!c.anonymizedAt).map(c=>c.id))
    const pick=(sheet,owner)=>rows.filter(r=>r.sheet===sheet&&((scope[sheet]||[]).includes(r.id)||people.has(r.cells[owner]))),lots=list('lots')
    const bought=new Set(pick('ventes','client').filter(r=>r.cells.etat!=='Désistement').map(r=>r.cells.lot).filter(Boolean)),shared=new Set(scope.developments||[])
    return {parcelles:new Set(pick('parcelles','proprietaire').map(r=>r.id)),dossiers:new Set(pick('dossiers','client').map(r=>r.id)),
      lots:new Set(lots.filter(l=>bought.has(l.id)||shared.has(l.developmentId)).map(l=>l.id)),developments:new Set([...shared,...lots.filter(l=>bought.has(l.id)).map(l=>l.developmentId)])}
  }
  const LIGHT='id,kind,sheet,ref,source,title,day,note,points,cap,size,author,at,portal,public'
  const shownTo=p=>{const all=db.prepare('SELECT '+LIGHT+' FROM portal_media WHERE portal=1 ORDER BY day DESC,id DESC').all();if(!all.length)return [];const open_=reach(p.scope);return all.filter(m=>open_[m.sheet].has(m.ref))}
  const face=m=>({id:m.id,type:m.kind,titre:m.title,date:m.day,note:m.note,poids:m.size,...(m.kind==='pano'?{points:JSON.parse(m.points||'[]'),cap:m.cap}:{})})

  // --- Fichiers lourds des portails --------------------------------------------------------------------
  // Aucune archive : son contenu ne pourrait pas être contrôlé ici.
  const kindOf=(name,bytes)=>TYPES.find(([ext,test,mime])=>mime!=='application/zip'&&ext.test(name)&&test(bytes))
  async function keepBig(partner,way,name,bytes){
    need();const label=text(name,120,'Nom du fichier').replace(/[\\/:*?"<>|\p{Cc}\p{Cf}]/gu,'_')
    check(bytes.length>=12&&bytes.length<=max,'Fichier de '+max/MB+' Mo au maximum.',413)
    const type=kindOf(label,bytes);check(type&&(way!=='accord'||type[2]==='application/pdf'),way==='accord'?'Un document à accepter est un PDF.':'Le contenu ne correspond pas au type du fichier. Formats : PDF, JPEG, PNG, WebP, TIFF, DWG, DXF, LAS, LAZ, GeoPackage, MP4.')
    const room=()=>{
      check(db.prepare('SELECT 1 FROM open_partners WHERE id=? AND expires>?').get(partner,Date.now()),'Accès introuvable.',404)
      const group=way==='reçu'?"way='reçu'":"way<>'reçu'";check(db.prepare('SELECT count(*) AS n FROM open_files WHERE partner=? AND '+group).get(partner).n<FILES,'Limite de '+FILES+' fichiers atteinte.',409)
      const sum=(where,...v)=>db.prepare('SELECT coalesce(sum(size),0) AS n FROM open_files WHERE key IS NOT NULL'+where).get(...v).n
      check(sum(' AND partner=?',partner)+bytes.length<=EACH,'Cet accès a atteint '+EACH/MB+' Mo de fichiers.',409);check(sum('')+bytes.length<=TOTAL,'Espace des fichiers partagés plein.',409)
    }
    room()
    // L’accès a pu être révoqué pendant l’envoi : tout est revérifié avant l’écriture.
    return stored(bytes,key=>tx(()=>{room();return Number(db.prepare("INSERT INTO open_files(partner,way,name,type,size,sha,data,at,key) VALUES(?,?,?,?,?,?,'',?,?)").run(partner,way,label,type[2],bytes.length,sha(bytes),now(),key).lastInsertRowid)}))
  }
  async function readFile(id,partner){
    const f=Number.isSafeInteger(id)&&db.prepare('SELECT * FROM open_files WHERE id=?').get(id);check(f&&(partner===undefined||f.partner===partner),'Fichier introuvable.',404)
    return {name:f.name,type:f.type,bytes:f.key?await fetchObject(f.key,f.size,f.sha):Buffer.from(f.data,'base64')}
  }
  // Appels binaires du portail. Le lien et le code sont vérifiés avant de lire le contenu envoyé.
  async function deposit(p,name,bytes){const id=await keepBig(p.id,'reçu',name,bytes);open().note(p,'Dépôt',name);return {id,...open().view(p)}}
  async function download(p,data){
    if(data.media!==undefined){const m=shownTo(p).find(x=>x.id===data.media);check(m,'Média introuvable.',404);const out=await contentOf(media(m.id));open().note(p,'Consultation d’un média',m.title);return out}
    const f=await readFile(data.fichier,p.id);open().note(p,'Téléchargement','n° '+data.fichier+' · '+f.name);return f
  }

  // --- Procurations ------------------------------------------------------------------------------------
  // La pièce du registre porte la validité et le contrôle ; cette table garde le lien avec l’accès et la décision.
  const pieces=()=>new Map(list('landRows').filter(r=>r.sheet==='pieces').map(r=>[r.id,r.cells]))
  function stateOf(w,c){
    if(w.withdrawn)return 'Révoquée';if(!c)return 'Retirée par le cabinet'
    if(c.controle==='Rejetée')return 'Refusée';if(c.expiration&&c.expiration<today())return 'Expirée';if(c.controle!=='Confirmée')return 'À examiner'
    return c.emission&&c.emission>today()?'Pas encore valable':'Visée'
  }
  function powerFace(w,c){
    const seen=!!w.decided&&(w.verdict==='accord'?c?.controle==='Confirmée':c?.controle==='Rejetée')
    return {id:w.id,mandant:w.grantor,mandataire:w.agent,objet:w.purpose,debut:c?.emission||null,fin:c?.expiration||null,etat:stateOf(w,c),fichier:w.file,envoi:w.sent,original:!!c?.original,motif:seen?w.reason||'':'',visa:seen?w.decided:null,revocable:!w.withdrawn&&!!c}
  }
  const once=token=>!!db.prepare("SELECT 1 FROM idempotency_keys WHERE kind='landRows' AND token=?").get(token)
  const keyOf=(p,data)=>{const k=String(data.key||'').replace(/[^a-zA-Z0-9-]/g,'').slice(0,40);check(k.length>=12,'Identifiant d’envoi requis.');return 'portail-'+p.id+'-'+k}
  function propose(p,data){
    check(['Diaspora','Client'].includes(p.profile),'Dépôt de procuration réservé aux clients.',403);const token=keyOf(p,data);if(once(token))return
    const grantor=text(data.mandant,120,'Votre nom complet'),agent=text(data.mandataire,120,'Nom de la personne désignée'),purpose=text(data.objet,500,'Ce que la personne pourra faire'),from=date(data.debut,'Valable à partir du'),to=date(data.fin,'Valable jusqu’au')
    check(to>=from&&to>=today(),'La fin de validité est déjà passée ou précède le début.');check(Date.parse(to)-Date.parse(from)<=1827*86400000,'Cinq ans au maximum par procuration.');check(data.compris===true,'Confirmez avoir compris que l’acte légalisé reste nécessaire.')
    check(db.prepare('SELECT count(*) AS n FROM portal_powers WHERE partner=?').get(p.id).n<20,'Limite de 20 procurations atteinte. Écrivez au cabinet.',409)
    const cells={}
    for(const [key,field] of [['parcelles','parcelle'],['dossiers','dossier']])if(data[field]){check(reach(p.scope)[key].has(data[field]),'Fiche non partagée.',403);cells[field]=data[field]}
    tx(()=>{
      const file=data.fichier?db.prepare("SELECT id,sha FROM open_files WHERE id=? AND partner=? AND way='reçu'").get(data.fichier,p.id):db.prepare('SELECT id,sha FROM open_files WHERE id=?').get(open().keepFile(p.id,'reçu',data.file))
      check(file,'Fichier introuvable.',404)
      const done=batch([{op:'add',sheet:'pieces',cells:{nom:('Procuration · '+grantor+' à '+agent).slice(0,200),nature:'Procuration',titulaire:grantor,emission:from,expiration:to,original:false,controle:'À contrôler',note:'Reçue par le portail, accès n° '+p.id+'. Pouvoirs : '+purpose,...(p.contact?{client:p.contact}:{}),...cells}},
        open().line(p,'Demande',{objet:'Procuration à viser · '+p.name,nature:'Procuration',texte:grantor+' désigne '+agent+' du '+plain(from)+' au '+plain(to)+'. '+purpose,...cells})],token,open().writer(p))
      db.prepare('INSERT INTO portal_powers(partner,piece,file,sha,grantor,agent,purpose,sent) VALUES(?,?,?,?,?,?,?,?)').run(p.id,done.rows[0].id,file.id,file.sha,grantor,agent,purpose,now())
    })
    open().note(p,'Procuration déposée',agent)
  }
  function withdraw(p,data){
    const token=keyOf(p,data);if(once(token))return
    const w=Number.isSafeInteger(data.id)&&db.prepare('SELECT * FROM portal_powers WHERE id=? AND partner=?').get(data.id,p.id);check(w,'Procuration introuvable.',404);check(!w.withdrawn,'Cette procuration est déjà révoquée.',409)
    const c=pieces().get(w.piece)
    tx(()=>{
      db.prepare('UPDATE portal_powers SET withdrawn=? WHERE id=?').run(now(),w.id)
      batch([...(c?[{op:'set',id:w.piece,cells:{controle:'Rejetée',note:((c.note||'')+'\nRévoquée par le client sur le portail le '+today()+'.').slice(-1900)}}]:[]),open().line(p,'Demande',{objet:'Procuration révoquée · '+p.name,nature:'Procuration révoquée',texte:'La procuration donnée à '+w.agent+' est révoquée le '+plain(today())+' à '+now().slice(11,16)+' (UTC). N’acceptez plus aucune démarche de cette personne pour ce client.'})],token,open().writer(p))
    })
    open().note(p,'Procuration révoquée',w.agent)
  }
  function visa(data,user){
    const w=Number.isSafeInteger(data.id)&&db.prepare('SELECT * FROM portal_powers WHERE id=?').get(data.id);check(w,'Procuration introuvable.',404);check(!w.withdrawn,'Le client a révoqué cette procuration.',409)
    const c=pieces().get(w.piece);check(c,'La pièce a été supprimée du registre.',404);check(typeof data.accord==='boolean','Décision requise.')
    const reason=text(data.motif,300,'Motif affiché au client',!data.accord)
    if(data.accord){check(data.lu===true,'Confirmez avoir ouvert et lu le document.');check(!c.expiration||c.expiration>=today(),'Cette procuration est expirée.',409);check(db.prepare('SELECT sha FROM open_files WHERE id=?').get(w.file)?.sha===w.sha,'Le document a été supprimé. Demandez un nouvel envoi.',409)}
    tx(()=>{
      batch([{op:'set',id:w.piece,cells:{controle:data.accord?'Confirmée':'Rejetée',original:data.accord&&data.original===true,note:((c.note||'')+'\n'+(data.accord?'Visée':'Refusée')+' par '+user.name+' le '+today()+(reason?' : '+reason:'')+'.').slice(-1900)}}],'visa-'+w.id+'-'+sha(now()+w.sha).slice(0,16),user)
      db.prepare('UPDATE portal_powers SET verdict=?,original=?,reason=?,decider=?,decided=? WHERE id=?').run(data.accord?'accord':'refus',data.original===true?1:0,reason,user.name,now(),w.id);audit('update','portal_powers',w.id,user)
    })
    return {ok:true}
  }

  // --- Identité visuelle -----------------------------------------------------------------------------------
  const look=()=>{const r=db.prepare('SELECT color,logo FROM portal_look').get();return r?{couleur:r.color,logo:r.logo}:null}
  function setLook(data,user){
    const color=data.couleur||null;check(color===null||globalThis.portalLook.HEX.test(color),'Couleur invalide.');check(color===null||globalThis.portalLook.readable(color),'Couleur trop claire : le texte blanc serait difficile à lire (contraste de 4,5 au minimum).')
    let logo=null
    if(data.logo){
      const m=typeof data.logo==='string'&&data.logo.length<=LOGO*1.4+40&&/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(data.logo);check(m,'Logo PNG ou JPEG de 60 Ko au maximum.')
      const raw=Buffer.from(m[2],'base64'),out=m[1]==='png'?cleanPng(raw):cleanJpeg(raw);check(raw.length<=LOGO&&out.width<=1000&&out.height<=1000,'Logo de 60 Ko et 1 000 pixels au maximum.');logo='data:image/'+m[1]+';base64,'+out.bytes.toString('base64')
    }
    tx(()=>{if(color||logo)db.prepare('INSERT INTO portal_look VALUES(1,?,?,?,?) ON CONFLICT(id) DO UPDATE SET color=excluded.color,logo=excluded.logo,at=excluded.at,author=excluded.author').run(color,logo,now(),user.name);else db.exec('DELETE FROM portal_look');audit('update','portal_look',1,user)})
    return {ok:true}
  }

  // --- Direction ---------------------------------------------------------------------------------------------
  // Le service foncier prépare des médias ; les accès, les noms et l’identité restent à la direction.
  function overview(full=true){
    const partners=db.prepare('SELECT id,name,scope FROM open_partners WHERE expires>?').all(Date.now()),all=db.prepare('SELECT '+LIGHT+' FROM portal_media ORDER BY day DESC,id DESC').all(),reached=full&&all.length?partners.map(p=>[p.name,reach(JSON.parse(p.scope))]):[],maps=Object.fromEntries(Object.keys(TARGETS).map(k=>[k,new Map(all.length?records(k).map(r=>[r.id,r]):[])]))
    const rows=pieces(),owners=new Map(db.prepare('SELECT id,name FROM open_partners').all().map(p=>[p.id,p.name]))
    return {medias:all.map(m=>({...m,points:JSON.parse(m.points||'[]').length,label:labelOf(m.sheet,maps[m.sheet].get(m.ref)),who:reached.filter(([,r])=>r[m.sheet].has(m.ref)).map(x=>x[0])})),powers:!full?[]:db.prepare('SELECT * FROM portal_powers ORDER BY id DESC').all().map(w=>({...powerFace(w,rows.get(w.piece)),acces:owners.get(w.partner)||'',piece:w.piece,decideur:w.decider})),
      look:full?look():null,name:full?names()?.of()||null:null,storage:{ready:!!store,max},space}
  }
  function manage(data,user){
    switch(data.action){
      case 'media-show':{
        const m=media(data.id);check(typeof data.portal==='boolean'&&typeof data.public==='boolean','Choix de publication requis.');check(!data.public||m.kind==='pano','Seules les vues 360° peuvent aller sur la page publique.')
        db.prepare('UPDATE portal_media SET portal=?,public=? WHERE id=?').run(data.portal?1:0,data.public?1:0,m.id);audit(data.portal||data.public?'publish':'unpublish','portal_media',m.id,user);return {ok:true}
      }
      case 'media-remove':media(data.id);tx(()=>{db.prepare('DELETE FROM portal_media WHERE id=?').run(data.id);audit('delete','portal_media',data.id,user)});return {ok:true}
      case 'power-visa':return visa(data,user)
      case 'look-set':return setLook(data,user)
      case 'name-set':{check(db.prepare('SELECT 1 FROM open_page').get(),'Publiez d’abord la page du cabinet.',409);const name=names().take(data.nom);audit('publish','public_names',name,user);return {name}}
      case 'name-drop':check(names().release(),'Aucun nom à retirer.',404);audit('unpublish','public_names','1',user);return {ok:true}
    }
    check(false,'Action inconnue.',404)
  }
  // Ajouts à la vue du portail et actions propres. Appelés par land-open.mjs, après contrôle du lien et du code.
  const view=p=>{const rows=pieces();return {medias:shownTo(p).map(face),identite:look(),depot:{lourd:!!store,max},procurations:db.prepare('SELECT * FROM portal_powers WHERE partner=? ORDER BY id DESC').all(p.id).map(w=>powerFace(w,rows.get(w.piece)))}}
  const act=(p,data)=>{if(data.action==='procuration')propose(p,data);else if(data.action==='revoquer')withdraw(p,data);else return false;return true}
  const page=()=>({identite:look(),vues:db.prepare("SELECT "+LIGHT+" FROM portal_media WHERE public=1 AND kind='pano' ORDER BY day DESC,id DESC LIMIT 40").all().map(({note,...m})=>face({...m,note:''}))})
  const publicView=async id=>{const m=media(id);check(m.public&&m.kind==='pano','Média introuvable.',404);return contentOf(m)}
  return {add,keepBig,readFile,deposit,download,view,act,page,publicView,overview,manage,erase,content:async id=>contentOf(media(id)),ready:!!store,max,limits:{PHOTO,PANO}}
}

// Effacement d’un client · les noms des procurations reçues par le portail quittent aussi le registre et les échanges.
export function forgetPowers(db,contact){
  const put=db.prepare("UPDATE records SET data=? WHERE kind='landRows' AND id=?"),rows=db.prepare("SELECT id,data FROM records WHERE kind='landRows'").all().map(r=>({id:r.id,row:JSON.parse(r.data)})),open=new Set(db.prepare('SELECT id FROM open_partners WHERE contact=?').all(contact).map(p=>p.id))
  // Un accès déjà révoqué se retrouve par la note de sa pièce.
  for(const {id,row} of rows){
    const c=row.cells||{},from=row.sheet==='pieces'&&c.client===contact&&c.nature==='Procuration'&&/^Reçue par le portail, accès n° (\d+)/.exec(c.note||'');if(!from)continue
    open.add(+from[1]);put.run(JSON.stringify({...row,cells:{...c,nom:'Procuration anonymisée',titulaire:'',note:''}}),id)
  }
  for(const {id,row} of rows){const c=row.cells||{};if(row.sheet==='echanges'&&open.has(c.acces)&&/^Procuration( révoquée)?$/.test(c.nature||''))put.run(JSON.stringify({...row,cells:{...c,objet:'Procuration anonymisée',texte:'',partenaire:''}}),id)}
}

// Sauvegarde · les images suivent, une vidéo garde seulement son adresse chez l’hébergeur. Rien n’est republié après une restauration.
const present=db=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='portal_media'").get()
export function attachShowcase(db,data){
  if(!present(db))return
  const medias=db.prepare('SELECT '+COLUMNS.join(',')+' FROM portal_media ORDER BY id').all().map(m=>({...m,bytes:m.bytes?Buffer.from(m.bytes).toString('base64'):null})),look=db.prepare('SELECT color,logo,at,author FROM portal_look').get()
  if(medias.length||look)data.showcase={medias,look:look||null}
}
export function restoreShowcase(db,saved,agencyId){
  if(!present(db))return
  db.exec('UPDATE portal_media SET portal=0,public=0');if(saved===undefined)return
  const bad='Médias publiés invalides dans la sauvegarde.';check(saved&&Array.isArray(saved.medias)&&saved.medias.length<=1000,bad)
  const own=new RegExp('^agence-'+Number(agencyId)+'/[a-f0-9]{40}$'),insert=db.prepare('INSERT INTO portal_media('+COLUMNS.join(',')+') VALUES('+COLUMNS.map(()=>'?').join(',')+')');let total=0
  db.exec('DELETE FROM portal_media')
  for(const m of saved.medias){
    check(m&&Object.hasOwn(KINDS,m.kind)&&Object.hasOwn(TARGETS,m.sheet)&&Number.isSafeInteger(m.ref)&&(m.source===null||Number.isSafeInteger(m.source))&&typeof m.title==='string'&&m.title.length<=120&&day.test(m.day)&&typeof m.note==='string'&&m.note.length<=500&&/^[a-f0-9]{64}$/.test(m.sha)&&Number.isSafeInteger(m.size)&&typeof m.author==='string'&&!Number.isNaN(Date.parse(m.at))&&(m.cap===null||Number.isFinite(m.cap)),bad)
    if(m.points!==null)pins(JSON.parse(m.points))
    let bytes=null
    if(m.kind==='video')check(own.test(m.key)&&m.mime==='video/mp4',bad)
    else{check(typeof m.bytes==='string'&&m.bytes.length<=PANO*1.4&&m.mime==='image/jpeg'&&!m.key,bad);bytes=Buffer.from(m.bytes,'base64');total+=bytes.length;check(sha(bytes)===m.sha&&cleanJpeg(bytes).bytes.equals(bytes)&&total<=SPACE,bad)}
    insert.run(...COLUMNS.map(k=>k==='bytes'?bytes:m[k]??null))
  }
  db.exec('DELETE FROM portal_look')
  if(saved.look){const {color,logo,at,author}=saved.look;check((color===null||globalThis.portalLook.readable(color))&&(logo===null||typeof logo==='string'&&logo.length<=LOGO*1.4+40&&/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(logo))&&typeof author==='string'&&!Number.isNaN(Date.parse(at)),bad);db.prepare('INSERT INTO portal_look VALUES(1,?,?,?,?)').run(color,logo,at,author)}
}
