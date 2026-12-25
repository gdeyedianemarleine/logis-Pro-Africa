// Pièces volumineuses · fiche en base, contenu chiffré dans un stockage compatible S3 (voir object-store.mjs).
// Sans stockage configuré, rien ne change : le coffre et le portail gardent leurs limites et l’écran le dit.
import './public/land-core.js'
import './public/land-schema.js'
import {createHash} from 'node:crypto'
import {objectStore,storageConfig} from './object-store.mjs'

const {right,sheets}=globalThis.landSheets
export const LINKS=['parcelles','dossiers','leves','plans','pieces','materiel'],MAX=40*1024*1024,CLOUD=4*1024*1024
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const starts=hex=>b=>b.subarray(0,hex.length/2).toString('hex')===hex
export const TYPES=[
  [/\.pdf$/i,starts('255044462d'),'application/pdf'],[/\.jpe?g$/i,starts('ffd8ff'),'image/jpeg'],[/\.png$/i,starts('89504e470d0a1a0a'),'image/png'],
  [/\.webp$/i,b=>b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP','image/webp'],
  [/\.tiff?$/i,b=>['49492a00','4d4d002a','49492b00','4d4d002b'].includes(b.subarray(0,4).toString('hex')),'image/tiff'],
  [/\.(zip|kmz)$/i,starts('504b0304'),'application/zip'],[/\.gpkg$/i,starts('53514c69746520666f726d6174203300'),'application/geopackage+sqlite3'],
  [/\.la[sz]$/i,starts('4c415346'),'application/vnd.las'],[/\.(mp4|mov)$/i,b=>b.subarray(4,8).toString()==='ftyp','video/mp4'],
  [/\.dwg$/i,b=>/^AC10\d\d/.test(b.subarray(0,6).toString('latin1')),'image/vnd.dwg'],
  [/\.dxf$/i,b=>/^\s*(999\s*\r?\n[\s\S]*?)?0\s*\r?\n\s*SECTION\s*\r?\n/.test(b.subarray(0,4000).toString('latin1'))||b.subarray(0,18).toString('latin1')==='AutoCAD Binary DXF','image/vnd.dxf']
]
const columns=['name','mime','size','sha','key','sheet','ref','author','at']

export function landFiles(db,{list,visible=()=>true,strict=()=>false,jobs,agencyId,cloud=false,config=storageConfig()}){
  db.exec(`CREATE TABLE IF NOT EXISTS land_files(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL,mime TEXT NOT NULL,size INTEGER NOT NULL,sha TEXT NOT NULL,key TEXT UNIQUE NOT NULL,
    sheet TEXT,ref INTEGER,author TEXT NOT NULL,at TEXT NOT NULL)`)
  const max=cloud?CLOUD:MAX,store=config.ready?objectStore(config,{timeout:cloud?15000:60000}):null
  const audit=(action,id,user)=>db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(action,'land_files',String(id),user.login)
  const ready=()=>check(store,config.reason+' Demandez à l’administrateur du serveur.',503)
  const allow=(user,perm)=>check(right('pieces',user,perm),perm==='read'?'Lecture des pièces non autorisée.':'Dépôt et retrait non autorisés pour ce compte.',403)
  // Une pièce suit la fiche à laquelle elle est liée ; sans lien, elle reste commune.
  const mine=(user,f)=>!f.ref||visible(user,f.ref)
  function overview(user){
    allow(user,'read')
    return {ready:!!store,reason:config.reason||'',host:store?config.host:'',max,writable:right('pieces',user,'write'),files:db.prepare('SELECT id,name,mime,size,sha,sheet,ref,author,at FROM land_files ORDER BY id DESC LIMIT '+(strict(user)?5000:1000)).all().filter(f=>mine(user,f)).slice(0,1000)}
  }
  async function save({name,sheet,ref},bytes,user){
    allow(user,'write');ready()
    const label=String(name||'').trim()
    check(label&&label.length<=160&&!/[\\/:*?"<>|\p{Cc}\p{Cf}]/u.test(label)&&!label.startsWith('.'),'Nom de fichier invalide.')
    check(bytes.length&&bytes.length<=max,'Fichier vide ou trop lourd : '+max/1048576+' Mo au maximum.',413)
    const type=TYPES.find(([ext,test])=>ext.test(label)&&test(bytes));check(type,'Le contenu ne correspond pas au type du fichier. Formats : PDF, JPEG, PNG, WebP, TIFF, ZIP, KMZ, GeoPackage, LAS, LAZ, DXF, DWG, MP4.')
    const link=sheet||ref?{sheet,ref:Number(ref)}:null
    if(link)check(LINKS.includes(link.sheet)&&right(link.sheet,user)&&list('landRows').some(r=>r.id===link.ref&&r.sheet===link.sheet)&&visible(user,link.ref),'Fiche introuvable.',404)
    const sha=createHash('sha256').update(bytes).digest('hex'),known=db.prepare('SELECT id FROM land_files WHERE sha=? AND sheet IS ? AND ref IS ?').get(sha,link?.sheet??null,link?.ref??null)
    if(known)return {id:known.id,replay:true}
    check(db.prepare('SELECT count(*) AS n FROM land_files').get().n<5000,'Limite de 5 000 pièces atteinte.',409)
    const {key}=await store.put(agencyId,bytes)
    try{
      const id=Number(db.prepare('INSERT INTO land_files('+columns.join(',')+') VALUES(?,?,?,?,?,?,?,?,?)').run(label,type[2],bytes.length,sha,key,link?.sheet??null,link?.ref??null,user.name,new Date().toISOString()).lastInsertRowid)
      audit('create',id,user);return {id}
    }catch(e){jobs.add('objet',key);throw e}
  }
  const find=id=>{const f=Number.isSafeInteger(id)&&db.prepare('SELECT * FROM land_files WHERE id=?').get(id);check(f,'Pièce introuvable.',404);return f}
  async function read(id,user){
    allow(user,'read');ready();const f=find(id);check(mine(user,f),'Pièce introuvable.',404);const bytes=await store.get(f.key)
    check(bytes.length===f.size&&createHash('sha256').update(bytes).digest('hex')===f.sha,'Pièce altérée. Téléchargement bloqué.',409)
    audit('read',id,user);return {...f,bytes}
  }
  // La fiche disparaît tout de suite ; l’objet est effacé par la file, avec reprises si l’hébergeur ne répond pas.
  function remove(id,user){check(right('pieces',user,'del'),'Suppression non autorisée pour ce compte.',403);ready();const f=find(id);check(mine(user,f),'Pièce introuvable.',404);db.prepare('DELETE FROM land_files WHERE id=?').run(id);jobs.add('objet',f.key);audit('delete',id,user);return {ok:true}}
  async function erase(key){check(store,'Stockage objet non configuré.',503);if(!db.prepare('SELECT 1 FROM land_files WHERE key=?').get(key))await store.remove(key)}
  async function probe(user){check(['manager','superadmin'].includes(user.role),'Réservé à la direction.',403);ready();await store.probe(agencyId);return {ok:true}}
  const next=(after,n)=>db.prepare('SELECT id,name,size,sha,key FROM land_files WHERE id>? ORDER BY id LIMIT ?').all(after,n),raw=f=>store.get(f.key),has=id=>!!db.prepare('SELECT 1 FROM land_files WHERE id=?').get(id)
  return {next,raw,has,overview,save,read,remove,erase,probe,ready:!!store}
}

// Sauvegarde : la fiche et l’adresse de l’objet, jamais son contenu, qui reste chez l’hébergeur.
const present=db=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='land_files'").get()
export function attachFiles(db,data){
  if(!present(db))return
  const rows=db.prepare('SELECT '+columns.join(',')+' FROM land_files ORDER BY id').all();if(rows.length)data.landFiles=rows
}
export function restoreFiles(db,rows,agencyId){
  if(rows===undefined||!present(db))return
  check(Array.isArray(rows)&&rows.length<=5000,'Registre des pièces volumineuses invalide.')
  const own=new RegExp('^agence-'+Number(agencyId)+'/[a-f0-9]{40}$'),insert=db.prepare('INSERT INTO land_files('+columns.join(',')+') VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(key) DO NOTHING')
  for(const r of rows){
    check(r&&own.test(r.key)&&/^[a-f0-9]{64}$/.test(r.sha)&&typeof r.name==='string'&&typeof r.mime==='string'&&Number.isSafeInteger(r.size)&&r.size>0&&(r.sheet===null||Object.hasOwn(sheets,r.sheet)&&Number.isSafeInteger(r.ref))&&typeof r.author==='string'&&Number.isFinite(Date.parse(r.at)),'Pièce volumineuse invalide.')
    insert.run(...columns.map(k=>r[k]??null))
  }
}
