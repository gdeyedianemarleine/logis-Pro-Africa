// Écritures du tableur foncier · un lot de cellules = une transaction.
import {noteMove} from './fraud-watch.mjs'
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-geo.js'
import './public/plan-core.js'
import {createHash} from 'node:crypto'
import {planNumbers} from './plan-numbers.mjs'

const {sheets,clean,complete,right,context,valuationSnapshot,snapshotText}=globalThis.landSheets
const native=['contacts','lots','developments']
function check(ok,message,status=422){
  if(!ok)throw Object.assign(Error(message),{status})
}
const same=(a,b)=>(a??null)===(b??null)

export function landSheets(db,list,{branch=null}={}){
  const kind='landRows',numbers=planNumbers(db,{list})
  const read=db.prepare("SELECT data FROM records WHERE kind='landRows' AND id=?")
  const store=db.prepare("INSERT INTO records VALUES('landRows',?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data")
  const row=id=>{
    const r=read.get(String(id))
    check(r,'Cette ligne n’existe plus. Actualisez le registre.',404)
    return JSON.parse(r.data)
  }
  // Une fiche encore citée par un registre foncier ne peut pas disparaître.
  function uses(target,id){
    const fields=new Map()
    for(const [key,def] of Object.entries(sheets)){
      const cols=def.inputs.filter(c=>c.ref===target).map(c=>c.key)
      if(cols.length)fields.set(key,cols)
    }
    return list(kind).filter(r=>fields.get(r.sheet)?.some(k=>r.cells[k]===Number(id)))
  }
  function references(sheet,cells){
    for(const col of sheets[sheet].inputs){
      const id=cells[col.key]
      if(col.type!=='ref'||!id)continue
      if(native.includes(col.ref))check(db.prepare('SELECT 1 FROM records WHERE kind=? AND id=?').get(col.ref,String(id)),col.label+' · fiche introuvable.')
      else check(row(id).sheet===col.ref,col.label+' · fiche d’un autre registre.')
    }
  }
  // Contrôles qui dépendent d’autres lignes : empreintes, signatures, boucles et durées de conservation.
  const sha=text=>createHash('sha256').update(text,'utf8').digest('hex')
  const rows=sheet=>db.prepare("SELECT data FROM records WHERE kind='landRows' AND json_extract(data,'$.sheet')=?").all(sheet).map(r=>JSON.parse(r.data)).map(r=>({...r.cells,id:r.id}))
  const guard=(sheet,cells,id,old)=>sheets[sheet].guard?.({...cells,id},{old,rows,sha})
  // Valider une évaluation enregistre ses valeurs et leurs sources avec une empreinte. Voir land-schema.js.
  function freeze(sheet,cells,id,old,now){
    if(sheet!=='expertises'||cells.etat!=='Validée'||old?.etat==='Validée')return cells
    const snap=valuationSnapshot({...cells,id},context(list(kind).filter(r=>r.id!==id).concat({id,sheet,cells}),now.slice(0,10)),now)
    return {...cells,instantane:{...snap,empreinte:sha(snapshotText(snap))}}
  }
  const step=(def,old,cells)=>Object.keys(cells).length>0&&Object.keys(cells).every(k=>def.free?.includes(k))||def.steps&&cells.etat&&Object.entries(cells).every(([k,v])=>def.steps[k]===true||def.steps[k]?.[old[k]]?.includes(v))
  // Une vente rattachée à une campagne de remise respecte ses conditions, y compris le nombre de lots.
  function promotion(sale,before){
    if(!sale.campagne||before&&['campagne','prix','public','date','mois','lot','etat'].every(k=>same(sale[k],before[k]))||sale.etat==='Désistement')return
    const lot=sale.lot&&db.prepare("SELECT data FROM records WHERE kind='lots' AND id=?").get(String(sale.lot))
    const {errors}=globalThis.planCore.campaign({...row(sale.campagne).cells,id:sale.campagne},sale,lot&&JSON.parse(lot.data),list(kind).filter(r=>r.sheet==='ventes').map(r=>({...r.cells,id:r.id})))
    check(!errors.length,'Campagne de remise · '+errors.join(' '))
  }
  function apply(op,user,now,scope){
    check(op&&typeof op==='object'&&['add','set','del'].includes(op.op),'Opération inconnue.')
    const audit=(action,id)=>db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(action,kind,String(id),user.login)
    if(op.op==='add'){
      check(right(op.sheet,user,'write'),'Écriture non autorisée dans ce registre.',403)
      const cells=clean(op.sheet,op.cells)
      for(const k of Object.keys(cells))if(cells[k]===null)delete cells[k]
      complete(op.sheet,cells)
      references(op.sheet,cells);scope?.before(op.sheet,null,cells)
      if(op.sheet==='ventes')promotion(cells);guard(op.sheet,cells)
      const id=db.prepare('UPDATE counters SET n=n+1 WHERE kind=? RETURNING n').get(kind).n
      let record={id,sheet:op.sheet,cells:op.sheet==='plans'&&cells.etat==='Validé'?numbers.issue(id,cells,user,now):freeze(op.sheet,cells,id,null,now),createdAt:now,author:user.name,updatedAt:now,editor:user.name}
      if(scope){record=scope.stamp(record);scope.after(record)}
      store.run(String(id),JSON.stringify(record))
      audit('create',id)
      return record
    }
    const old=row(op.id),def=sheets[old.sheet];scope?.before(old.sheet,old,op.op==='set'?op.cells:null)
    if(op.op==='del'){
      check(right(old.sheet,user,'del'),'Suppression non autorisée dans ce registre.',403)
      check(!def.locked?.(old.cells),'Ligne validée et verrouillée.',409)
      const kept=def.keep?.(old.cells,now.slice(0,10));check(!kept,kept,409)
      const links=uses(old.sheet,old.id)
      check(!links.length,'Ligne utilisée dans '+[...new Set(links.map(r=>sheets[r.sheet].title))].join(', ')+'. Retirez d’abord ces liens.',409)
      db.prepare("DELETE FROM records WHERE kind='landRows' AND id=?").run(String(old.id))
      audit('delete',old.id)
      return {id:old.id,deleted:true}
    }
    check(right(old.sheet,user,'write'),'Écriture non autorisée dans ce registre.',403)
    check(!def.final,'Écriture définitive. Saisissez une annulation motivée.',409)
    const cells=clean(old.sheet,op.cells)
    if(def.locked?.(old.cells)&&!step(def,old.cells,cells))check(!def.sealed?.(old.cells)&&['manager','superadmin'].includes(user.role)&&Object.entries(cells).every(([k,v])=>def.unlock?.[k]?.includes(v)),
      'Ligne validée et verrouillée. Créez une nouvelle version.',409)
    // Deux personnes peuvent modifier des cellules différentes d’une même ligne.
    if(op.was)for(const key of Object.keys(cells))if(Object.hasOwn(op.was,key)&&!same(op.was[key],old.cells[key])&&!same(cells[key],old.cells[key]))
      check(false,def.columns.find(c=>c.key===key).label+' · modifié entre-temps par '+old.editor+'.',409)
    const next={...old.cells,...cells}
    for(const k of Object.keys(next))if(next[k]===null)delete next[k]
    complete(old.sheet,next)
    references(old.sheet,cells);scope?.before(old.sheet,old,cells)
    if(old.sheet==='ventes')promotion({...next,id:old.id},old.cells)
    guard(old.sheet,next,old.id,old.cells)
    if(old.sheet==='plans'&&next.etat==='Validé'&&old.cells.etat!=='Validé'&&!next.emission)Object.assign(next,numbers.issue(old.id,next,user,now))
    const record={...old,cells:freeze(old.sheet,next,old.id,old.cells,now),updatedAt:now,editor:user.name}
    scope?.after(record)
    store.run(String(old.id),JSON.stringify(record))
    audit('update',old.id)
    noteMove(db,kind,old,record,user.login)
    return record
  }
  function batch(ops,key,user){
    check(Array.isArray(ops)&&ops.length>0&&ops.length<=1000,'De 1 à 1 000 lignes par envoi.')
    check(typeof key==='string'&&/^[a-zA-Z0-9-]{8,80}$/.test(key),'Identifiant de transmission requis.')
    const payload='sha256:'+createHash('sha256').update(JSON.stringify([user.id,ops])).digest('hex')
    const previous=db.prepare('SELECT payload,recordId FROM idempotency_keys WHERE kind=? AND token=?').get(kind,key)
    if(previous){
      check(previous.payload===payload,'Clé déjà utilisée pour une autre saisie.',409)
      const rows=JSON.parse(previous.recordId).map(id=>{const r=read.get(String(id));return r?JSON.parse(r.data):{id,deleted:true}})
      return {rows,replay:true}
    }
    const now=new Date().toISOString(),made=new Map(),scope=branch?.writer(user)
    // Dans un même envoi, une ligne peut citer une ligne ajoutée avant elle : « as » lui donne un numéro provisoire négatif.
    const settle=op=>{
      if(!made.size||!op||typeof op!=='object')return op
      const def=sheets[op.sheet]||op.op==='set'&&sheets[row(op.id).sheet],cells=op.cells&&typeof op.cells==='object'&&def?{...op.cells}:op.cells
      if(def&&cells)for(const c of def.inputs)if(c.type==='ref'&&!native.includes(c.ref)&&cells[c.key]<0){check(made.has(cells[c.key]),c.label+' · fiche introuvable.');cells[c.key]=made.get(cells[c.key])}
      return {...op,cells}
    }
    const rows=ops.map((op,i)=>{
      try{const saved=apply(settle(op),user,now,scope);if(op.op==='add'&&Number.isSafeInteger(op.as)&&op.as<0){check(!made.has(op.as),'Numéro provisoire déjà utilisé.');made.set(op.as,saved.id)}return saved}
      catch(e){
        if(e.status===undefined&&!(e instanceof TypeError))e.status=422
        if(e.status&&ops.length>1)e.message='Ligne '+(i+1)+' · '+e.message
        throw e
      }
    })
    db.prepare('INSERT INTO idempotency_keys(kind,token,payload,recordId) VALUES(?,?,?,?)').run(kind,key,payload,JSON.stringify(rows.map(r=>r.id)))
    return {rows}
  }
  const visible=user=>(branch?branch.filter(list(kind),user):list(kind)).filter(r=>right(r.sheet,user))
  return {batch,visible,uses,numbers}
}
