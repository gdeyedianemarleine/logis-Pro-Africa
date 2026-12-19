// Coffre privé dans la base déjà liée à une seule agence.
// Le journal des lots est la seule source des rattachements et des visas.
import {createHash} from 'node:crypto'

const maxPiece=2_900_000
const maxBytes=16*1024*1024
const maxFiles=500
const maxLinks=10000
const positive=n=>Number.isSafeInteger(n)&&n>0
const digest=b=>createHash('sha256').update(b).digest('hex')
const metadata='id,agencyId,name,mime,size,sha256,userId,actor,at'

function ensure(condition,message,status=422){
  if(!condition)throw Object.assign(Error(message),{status})
}
function exists(db,table){
  return !!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)
}
export function hasGeoVault(db){
  return exists(db,'geo_vault') && !!db.prepare('SELECT 1 FROM geo_vault LIMIT 1').get()
}
function init(db){
  db.exec('CREATE TABLE IF NOT EXISTS geo_vault ('+
    'id INTEGER PRIMARY KEY,agencyId INTEGER NOT NULL,name TEXT NOT NULL,mime TEXT NOT NULL,'+
    'size INTEGER NOT NULL,sha256 TEXT NOT NULL UNIQUE,userId INTEGER NOT NULL,actor TEXT NOT NULL,'+
    'at TEXT NOT NULL,bytes BLOB NOT NULL CHECK(length(bytes)=size AND size BETWEEN 1 AND 2900000))')
}
function checkAgency(db,agencyId){
  ensure(positive(agencyId) && exists(db,'agency_binding') &&
    db.prepare('SELECT agencyId FROM agency_binding').get()?.agencyId===agencyId,
    'Base non liée à cette agence.',403)
}
function authorize(db,user){
  ensure(positive(user?.id) && user.active!==false && ['manager','superadmin'].includes(user.role) &&
    Array.isArray(user.restrictions) && user.restrictions.length===0 &&
    typeof user.login==='string'&&user.login.length,'Accès au coffre réservé aux responsables habilités.',403)
  checkAgency(db,user.agencyId)
}
function castFile(name,base64) {
  ensure(typeof name==='string' && name.length<=180 && name===name.trim() && !name.startsWith('.') &&
    !/[\\/:*?"<>|\p{Cc}\p{Cf}]/u.test(name) && !/^(?:con|prn|aux|nul|com\d|lpt\d)\./i.test(name),
    'Nom de fichier invalide. Utilisez un nom simple sans chemin.')
  ensure(typeof base64==='string' && base64.length>0 && base64.length<=Math.ceil(maxPiece/3)*4,
    'Original vide ou trop volumineux. Conservez une empreinte pour les pièces dépassant 2,9 Mo.',413)
  const bytes=Buffer.from(base64,'base64')
  ensure(bytes.length<=maxPiece,'Original trop volumineux.',413)
  ensure(bytes.toString('base64')===base64,'Encodage de l’original invalide.')
  const sig=bytes.subarray(0,16).toString('hex')
  const type=[
    [/\.pdf$/i,'255044462d','application/pdf'],
    [/\.jpe?g$/i,'ffd8ff','image/jpeg'],
    [/\.png$/i,'89504e470d0a1a0a','image/png'],
    [/\.tiff?$/i,'49492a00','image/tiff'],
    [/\.tiff?$/i,'4d4d002a','image/tiff'],
    [/\.zip$/i,'504b0304','application/zip'],
    [/\.gpkg$/i,'53514c69746520666f726d6174203300','application/geopackage+sqlite3']
  ].find(([extension,header])=>extension.test(name) && sig.startsWith(header))
  ensure(type,'Format ou signature incompatible. Sélectionnez un PDF, JPEG, PNG, TIFF, ZIP ou GeoPackage.')
  return {name,mime:type[2],size:bytes.length,sha256:digest(bytes),bytes}
}
function insert(db,row){
  db.prepare('INSERT INTO geo_vault('+metadata+',bytes) VALUES(?,?,?,?,?,?,?,?,?,?)')
    .run(row.id,row.agencyId,row.name,row.mime,row.size,row.sha256,row.userId,row.actor,row.at,row.bytes)
}
function linksFrom(events,ids,lots){
  const targets=new Map()
  let count=0
  for(const event of events){
    if(event?.kind!=='files'||event.data?.action!=='vault')continue
    const {source,lotIds}=event.data
    ensure(ids.has(source) && Array.isArray(lotIds) && lotIds.length>0 && lotIds.length<=500 &&
      lotIds[0]===event.lotId,'Rattachement sans original ou sans lot.')
    if(!targets.has(source))targets.set(source,new Set())
    const links=targets.get(source)
    for(const id of lotIds){
      ensure(positive(id)&&lots.has(id)&&!links.has(id),'Lot du coffre inconnu ou déjà rattaché.')
      links.add(id)
      count++
    }
  }
  ensure(count<=maxLinks,'Limite de rattachements du coffre atteinte.',413)
  return {targets,count}
}
function linkedEvents(db){
  return db.prepare("SELECT payload FROM geo_register WHERE json_extract(payload,'$.kind')='files' AND json_extract(payload,'$.data.action')='vault' ORDER BY seq")
    .all().map(r=>JSON.parse(r.payload))
}
function summary(db,agencyId){
  if(!hasGeoVault(db))return []
  const rows=db.prepare('SELECT '+metadata+' FROM geo_vault ORDER BY id').all()
  ensure(rows.every(r=>r.agencyId===agencyId),'Contenu du coffre hors agence.',403)
  return rows
}
function log(db,action,id,user){
  db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(action,'geo_vault',String(id),user.login)
}
function atomic(db,fn){
  db.exec('BEGIN IMMEDIATE')
  try {
    const result=fn()
    db.exec('COMMIT')
    return result
  }catch(error){
    db.exec('ROLLBACK')
    throw error
  }
}

export function createGeoVault(db,list,{cloud=false}={}){
  const capacity=cloud?4*1024*1024:maxBytes
  function inventory(user){
    authorize(db,user)
    const entries=summary(db,user.agencyId)
    const lots=new Set(list('lots').map(l=>l.id))
    const {targets,count}=linksFrom(linkedEvents(db),new Set(entries.map(e=>e.id)),lots)
    const originals=entries.map(row=>({...row,lotIds:[...(targets.get(row.id)||[])]}))
    const used=entries.reduce((n,e)=>n+e.size,0)
    return {originals,used,capacity,maxPiece,maxFiles,count}
  }
  function read(id,user){
    authorize(db,user)
    ensure(positive(id)&&hasGeoVault(db),'Original introuvable.',404)
    const row=db.prepare('SELECT * FROM geo_vault WHERE id=? AND agencyId=?').get(id,user.agencyId)
    ensure(row,'Original introuvable.',404)
    const {bytes,sha256,size,name,mime}=row
    ensure(bytes.length===size&&digest(bytes)===sha256,'Original altéré. Téléchargement bloqué.',409)
    log(db,'read',id,user)
    return {id,name,mime,size,sha256,base64:Buffer.from(bytes).toString('base64')}
  }
  function save(input,user){
    authorize(db,user)
    const action=input?.action
    ensure(action==='deposit'||action==='link','Opération du coffre inconnue.')
    const lotIds=input.lotIds??[]
    ensure(Array.isArray(lotIds) && lotIds.length<=500 && (action==='deposit'||lotIds.length) &&
      lotIds.every(positive) && new Set(lotIds).size===lotIds.length,'Liste de lots invalide.')
    const file=action==='deposit'?castFile(input.name,input.base64):null
    if(file && input.sha256!==undefined)ensure(file.sha256===input.sha256,'La pièce reçue diffère de l’original.',409)
    return atomic(db,()=>{
      const {originals,used,count}=inventory(user)
      const lots=new Set(list('lots').map(l=>l.id))
      ensure(lotIds.every(id=>lots.has(id)),'Lot hors agence ou introuvable.')
      let original=file?originals.find(e=>e.sha256===file.sha256):originals.find(e=>e.id===input.source)
      const actor=user.name||user.login,at=new Date().toISOString()
      if(action==='link'){
        ensure(original,'Original introuvable.',404)
        if(input.sha256!==undefined)ensure(original.sha256===input.sha256,'Original différent. Actualisez le coffre.',409)
      }
      const fresh=!original
      if(fresh){
        ensure(used+file.size<=capacity && originals.length<maxFiles,'Capacité du coffre atteinte. Utilisez un manifeste.',413)
        init(db)
        original={...file,id:(originals.at(-1)?.id||0)+1,lotIds:[],agencyId:user.agencyId,userId:user.id,actor,at}
        insert(db,original)
        log(db,'deposit',original.id,user)
      }else{
        const stored=db.prepare('SELECT bytes FROM geo_vault WHERE id=?').get(original.id)
        ensure(stored && digest(stored.bytes)===original.sha256,'Original altéré. Rattachement bloqué.',409)
      }
      const added=lotIds.filter(id=>!original.lotIds.includes(id))
      if(added.length){
        ensure(count+added.length<=maxLinks,'Limite de rattachements du coffre atteinte.',413)
        // Un événement commun rouvre en une fois les visas de tous les lots concernés.
        const id=db.prepare('SELECT COALESCE(MAX(seq),0)+1 AS id FROM geo_register').get().id
        const data={action:'vault',source:original.id,lotIds:added}
        const event={id,lotId:added[0],kind:'files',data,userId:user.id,actor,at}
        db.prepare('INSERT INTO geo_register(seq,lot,payload) VALUES(?,?,?)').run(id,event.lotId,JSON.stringify(event))
        log(db,'link',original.id,user)
      }
      return {id:original.id,lotIds:added,replay:!fresh&&!added.length}
    })
  }
  return {list:inventory,read,save}
}

// Une restauration ne supprime et ne remplace jamais un original existant.
export function attachGeoVault(db,data,agencyId){
  if(!hasGeoVault(db))return
  checkAgency(db,agencyId)
  data.geoVault=db.prepare('SELECT '+metadata+',bytes FROM geo_vault ORDER BY id').all()
    .map(({bytes,...entry})=>({...entry,base64:Buffer.from(bytes).toString('base64')}))
  verifyGeoVault(data,agencyId)
}

export function verifyGeoVault(data,agencyId){
  const rows=data.geoVault===undefined?[]:data.geoVault
  ensure(Array.isArray(rows)&&rows.length<=maxFiles,'Archives du coffre invalides.')
  const ids=new Set(),digests=new Set()
  let used=0
  for(const [i,row] of rows.entries()){
    ensure(row?.id===i+1 && positive(agencyId) && row.agencyId===agencyId && positive(row.userId) &&
      typeof row.actor==='string' && row.actor.length>0 && row.actor.length<=500 &&
      typeof row.at==='string' && Number.isFinite(Date.parse(row.at)) && new Date(row.at).toISOString()===row.at,
      'Identité ou provenance de l’original invalide.')
    const file=castFile(row.name,row.base64)
    used+=file.size
    ensure(used<=maxBytes && file.mime===row.mime && file.size===row.size &&
      file.sha256===row.sha256 && !digests.has(row.sha256),'Original du coffre altéré, répété ou trop volumineux.')
    ids.add(row.id)
    digests.add(row.sha256)
  }
  const events=data.geo560?.events??[]
  ensure(Array.isArray(events),'Journal du coffre invalide.')
  linksFrom(events,ids,new Set((data.records.lots||[]).map(l=>l.id)))
}

export function planGeoVaultRestore(db,data,agencyId){
  const incoming=data.geoVault||[]
  const current=summary(db,agencyId)
  if(!incoming.length&&!current.length)return ()=>{}
  checkAgency(db,agencyId)
  ensure(current.every((e,i)=>Object.keys(e).every(k=>e[k]===incoming[i]?.[k])),
    'La restauration effacerait ou modifierait des originaux privés.',409)
  for(const row of current){
    const stored=db.prepare('SELECT bytes FROM geo_vault WHERE id=?').get(row.id)
    ensure(stored && digest(stored.bytes)===row.sha256,'Original local altéré. Restaurez dans une base isolée.',409)
  }
  return ()=>{
    init(db)
    const read=db.prepare('SELECT bytes FROM geo_vault WHERE id=?')
    for(const row of incoming.slice(current.length)){
      insert(db,{...row,bytes:Buffer.from(row.base64,'base64')})
      const stored=read.get(row.id)
      ensure(stored&&digest(stored.bytes)===row.sha256,'Échec de relecture des octets restaurés.',409)
    }
    const after=summary(db,agencyId)
    ensure(after.length===incoming.length && after.every((row,i)=>row.sha256===incoming[i].sha256),
      'Restauration des originaux incomplète.',409)
  }
}
