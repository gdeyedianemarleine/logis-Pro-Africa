// Photos réduites, partagées dans l’agence · JPEG en base, reliées à une ligne par leur empreinte SHA-256.
// La photo d’origine reste sur l’appareil. Une photo citée par aucune ligne part après un jour.
import './public/land-core.js'
import './public/land-schema.js'
import {createHash} from 'node:crypto'

const {right}=globalThis.landSheets
export const HOLDERS=['messages','preuves','archives','depenses'],ONE=600*1024,LOCAL=20*1024*1024,CLOUD=6*1024*1024
const columns=['sha','bytes','author','at']
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const hash=b=>createHash('sha256').update(b).digest('hex')
// Début JPEG, segment d’image et fin de fichier. Aucun autre format n’est servi.
const jpeg=b=>b.length>200&&b.subarray(0,3).toString('hex')==='ffd8ff'&&b.subarray(-2).toString('hex')==='ffd9'
const present=db=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='land_photos'").get()

export function landPhotos(db,{visible,cloud=false}){
  db.exec('CREATE TABLE IF NOT EXISTS land_photos(sha TEXT PRIMARY KEY,bytes BLOB NOT NULL,author TEXT NOT NULL,at TEXT NOT NULL)')
  const cap=cloud?CLOUD:LOCAL
  const used=()=>db.prepare('SELECT coalesce(sum(length(bytes)),0) AS n FROM land_photos').get().n
  const cited=()=>new Set(db.prepare("SELECT json_extract(data,'$.cells.photo') AS sha FROM records WHERE kind='landRows' AND json_extract(data,'$.cells.photo') IS NOT NULL").all().map(r=>r.sha))
  const audit=(action,sha,user)=>db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(action,'land_photos',sha.slice(0,16),user.login)
  function save({image}={},user,now=new Date().toISOString()){
    check(HOLDERS.some(s=>right(s,user,'write')),'Ajout de photo non autorisé pour ce compte.',403)
    check(typeof image==='string'&&image.length<=Math.ceil(ONE/3)*4&&/^[A-Za-z0-9+/]+={0,2}$/.test(image),'Photo absente ou trop lourde : 600 Ko au maximum.',413)
    const bytes=Buffer.from(image,'base64');check(jpeg(bytes),'Photo JPEG attendue.')
    const old=cited(),limit=new Date(Date.parse(now)-864e5).toISOString()
    for(const r of db.prepare('SELECT sha FROM land_photos WHERE at<?').all(limit))if(!old.has(r.sha)){db.prepare('DELETE FROM land_photos WHERE sha=?').run(r.sha);audit('delete',r.sha,user)}
    const sha=hash(bytes);if(db.prepare('SELECT 1 FROM land_photos WHERE sha=?').get(sha)){db.prepare('UPDATE land_photos SET at=? WHERE sha=?').run(now,sha);return {sha,replay:true}}
    check(used()+bytes.length<=cap,'Espace des photos plein ('+cap/1048576+' Mo). Supprimez des preuves illustrées ou gardez la photo sur l’appareil.',409)
    db.prepare('INSERT INTO land_photos VALUES(?,?,?,?)').run(sha,bytes,user.name,now);audit('create',sha,user);return {sha}
  }
  // Une photo se lit avec les droits de la ligne qui la cite.
  function read(sha,user){
    check(/^[a-f0-9]{64}$/.test(sha),'Photo introuvable.',404)
    const row=db.prepare('SELECT * FROM land_photos WHERE sha=?').get(sha)
    check(row&&visible(user).some(r=>r.cells.photo===sha),'Photo introuvable.',404)
    return Buffer.from(row.bytes)
  }
  const overview=user=>{check(HOLDERS.some(s=>right(s,user)),'Accès aux photos non autorisé.',403);return {count:db.prepare('SELECT count(*) AS n FROM land_photos').get().n,used:used(),max:cap,one:ONE}}
  return {save,read,overview}
}
export function attachPhotos(db,data){
  if(!present(db))return
  const rows=db.prepare('SELECT sha,bytes,author,at FROM land_photos ORDER BY sha').all();if(rows.length)data.landPhotos=rows.map(r=>({...r,bytes:Buffer.from(r.bytes).toString('base64')}))
}
export function restorePhotos(db,rows){
  if(rows===undefined||!present(db))return
  check(Array.isArray(rows)&&rows.length<=2000,'Registre des photos invalide.')
  const insert=db.prepare('INSERT INTO land_photos('+columns.join(',')+') VALUES(?,?,?,?) ON CONFLICT(sha) DO NOTHING');let total=0
  for(const r of rows){
    check(r&&typeof r.bytes==='string'&&r.bytes.length<=ONE*2&&typeof r.author==='string'&&r.author.length<=200&&!Number.isNaN(Date.parse(r.at)),'Photo de la sauvegarde invalide.')
    const bytes=Buffer.from(r.bytes,'base64');total+=bytes.length
    check(jpeg(bytes)&&hash(bytes)===r.sha&&total<=LOCAL,'Photo de la sauvegarde invalide.')
    insert.run(r.sha,bytes,r.author,r.at)
  }
}
