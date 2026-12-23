// Registre des preuves d’antériorité · conserve les fichiers .ots et leur état réellement vérifié.
import {stamp,upgrade,verify,parse} from './land-ots.mjs'

function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const columns=['label','digest','ots','state','height','time','block','sources','detail','created','author','checked']
const HOUR=3600000

export function landAnchors(db,{jobs,net={}}){
  db.exec(`CREATE TABLE IF NOT EXISTS open_anchors(id INTEGER PRIMARY KEY AUTOINCREMENT,label TEXT NOT NULL,digest TEXT UNIQUE NOT NULL,ots TEXT NOT NULL,state TEXT NOT NULL,height INTEGER,time TEXT,block TEXT,sources TEXT,detail TEXT,
    created TEXT NOT NULL,author TEXT NOT NULL,checked TEXT)`)
  const now=()=>new Date().toISOString(),audit=(action,id,user)=>db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(action,'open_anchors',String(id),user.login)
  const find=id=>{const a=Number.isSafeInteger(id)&&db.prepare('SELECT * FROM open_anchors WHERE id=?').get(id);check(a,'Preuve introuvable.',404);return a}
  const view=a=>({id:a.id,label:a.label,digest:a.digest,state:a.state,height:a.height,time:a.time,block:a.block,sources:a.sources?JSON.parse(a.sources):[],detail:a.detail||'',created:a.created,author:a.author,checked:a.checked})
  const list=()=>db.prepare('SELECT * FROM open_anchors ORDER BY id DESC LIMIT 300').all().map(view)
  function keep(id,v,ots){
    db.prepare('UPDATE open_anchors SET ots=?,state=?,height=?,time=?,block=?,sources=?,detail=?,checked=? WHERE id=?').run(ots,v.state,v.height??null,v.time??null,v.hash??null,v.sources?JSON.stringify(v.sources):null,v.detail??null,now(),id)
  }
  let busy=0
  async function add(data,user){
    check(data.accord===true,'Confirmez l’envoi aux calendriers publics.')
    check(typeof data.digest==='string'&&/^[a-f0-9]{64}$/.test(data.digest),'Empreinte SHA-256 attendue.')
    const label=typeof data.label==='string'?data.label.trim():'';check(label&&label.length<=150,'Nom du document requis, 150 caractères au maximum.')
    const known=()=>check(!db.prepare('SELECT 1 FROM open_anchors WHERE digest=?').get(data.digest),'Ce document a déjà une preuve.',409);known()
    check(db.prepare('SELECT count(*) AS n FROM open_anchors WHERE created>=?').get(new Date(Date.now()-24*HOUR).toISOString()).n+busy<50,'Limite de 50 preuves par jour atteinte.',429)
    busy++
    try{
      const s=await stamp(data.digest,net);known()
      const id=Number(db.prepare('INSERT INTO open_anchors(label,digest,ots,state,detail,created,author) VALUES(?,?,?,?,?,?,?)').run(label,data.digest,s.ots.toString('base64'),'attente','Reçu par '+s.accepted.join(', ')+'.',now(),user.name).lastInsertRowid)
      jobs.add('preuve',id,2*HOUR);audit('create',id,user)
      return {...view(find(id)),accepted:s.accepted,refused:s.refused}
    }finally{busy--}
  }
  async function refresh(id){
    const a=find(id),{ots,notes}=await upgrade(Buffer.from(a.ots,'base64'),net),v=await verify(ots,a.digest,net)
    // Un bloc déjà vérifié le reste : une panne des sources ne retire pas l’heure constatée, elle est signalée.
    const kept=a.state==='ancre'&&v.state==='averifier'
    if(kept)db.prepare('UPDATE open_anchors SET detail=? WHERE id=?').run('Dernier contrôle impossible, résultat du '+a.checked+' conservé. '+v.detail,id)
    else keep(id,{...v,detail:v.detail||''},ots.toString('base64'))
    return {...view(find(id)),notes}
  }
  // Travail de fond du serveur permanent : une demande toutes les six heures, soixante jours au plus.
  async function follow(ref){
    const id=Number(ref),a=db.prepare('SELECT * FROM open_anchors WHERE id=?').get(id);if(!a||a.state==='ancre'||a.state==='invalide')return
    const r=await refresh(id);if(r.state==='ancre'||r.state==='invalide')return
    check(Date.now()-Date.parse(a.created)<60*24*HOUR,'Aucune attestation après soixante jours. Relancez la vérification à la main.')
    return {later:6*HOUR,note:r.detail||'En attente'}
  }
  // Une preuve restaurée ou créée ailleurs rejoint la file ; une preuve déjà inscrite ou abandonnée n’y est pas ajoutée deux fois.
  const sync=()=>{for(const a of db.prepare("SELECT id FROM open_anchors WHERE state IN ('attente','averifier')").all())jobs.add('preuve',a.id,60000)}
  const file=id=>{const a=find(id);return {name:a.label.replace(/[\\/:*?"<>|\p{Cc}]/gu,'_')+'.ots',data:a.ots}}
  // Contrôle d’une preuve apportée par un tiers : rien n’est conservé.
  async function inspect(data){
    check(typeof data.ots==='string'&&data.ots.length<=140000&&/^[A-Za-z0-9+/]+={0,2}$/.test(data.ots),'Fichier .ots requis.');check(!data.digest||/^[a-f0-9]{64}$/.test(data.digest),'Empreinte SHA-256 attendue.')
    const {ots,notes}=await upgrade(Buffer.from(data.ots,'base64'),net);return {...await verify(ots,data.digest,net),notes,ots:ots.toString('base64')}
  }
  function remove(id,user){find(id);db.prepare('DELETE FROM open_anchors WHERE id=?').run(id);jobs.drop('preuve',id);audit('delete',id,user);return {ok:true}}
  return {list,add,refresh,follow,sync,file,inspect,remove}
}

const present=db=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='open_anchors'").get()
export function attachAnchors(db,data){if(!present(db))return;const rows=db.prepare('SELECT '+columns.join(',')+' FROM open_anchors ORDER BY id').all();if(rows.length)data.openAnchors=rows}
export function restoreAnchors(db,rows){
  if(rows===undefined||!present(db))return
  check(Array.isArray(rows)&&rows.length<=100000,'Registre des preuves d’antériorité invalide.')
  const insert=db.prepare('INSERT INTO open_anchors('+columns.join(',')+') VALUES('+columns.map(()=>'?').join(',')+') ON CONFLICT(digest) DO NOTHING')
  for(const r of rows){
    check(r&&typeof r.label==='string'&&typeof r.ots==='string'&&typeof r.author==='string'&&Number.isFinite(Date.parse(r.created))&&parse(Buffer.from(r.ots,'base64')).digest===r.digest,'Preuve d’antériorité invalide.')
    // Une copie n’est pas une vérification : un état « ancré » doit être contrôlé de nouveau.
    const state=r.state==='attente'?'attente':'averifier'
    insert.run(r.label,r.digest,r.ots,state,null,null,null,null,state==='attente'?null:'Restaurée depuis une sauvegarde. Lancez la vérification.',r.created,r.author,null)
  }
}
