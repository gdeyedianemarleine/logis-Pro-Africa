import './public/geo-withdraw.js'
import {createHash} from 'node:crypto'
import polygonClipping from './public/polygon-clipping.min.js'
import './public/geo-refs.js'
import './public/geo-checks.js'
import './public/geo-map.js'
import './public/geo-topo.js'
import './public/geo-files.js'
globalThis.polygonClipping=polygonClipping

const kinds=['refs','checks','map','topo','files','decision']
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
function requireValue(ok,message,status=422){
  if(!ok)throw Object.assign(Error(message),{status})
}
const rows=db=>db.prepare('SELECT payload FROM geo_register ORDER BY seq').all().map(r=>JSON.parse(r.payload))
const forLot=(ctx,lot)=>({...ctx,lot,project:ctx.developments.find(p=>p.id===lot.developmentId)})
const keyLot=l=>[l.id,l.number,l.blockCode,l.phaseCode,l.area,l.developmentId,l.cadastralRef,l.idufci,l.usageType,l.freeze,l.price,l.parentLotId]
const own=(ctx)=>ctx.records.filter(r=>r.kind==='files'&&r.data.lotIds?r.data.lotIds.includes(ctx.lot.id):r.lotId===ctx.lot.id)
const active=r=>r.kind!=='decision'||['hold','release','resolve','proposal'].includes(r.data.action)
const title=l=>[l.phaseCode,l.blockCode,l.number].filter(Boolean).join(' / ')
function reason(data){
  requireValue(typeof data.reason==='string'&&data.reason.trim().length>=8&&data.reason.length<=600,'Motif requis, de 8 à 600 caractères.')
  return data.reason.trim()
}
function history(ctx){
  const events=own(ctx)
  const last=action=>events.findLast(r=>r.kind==='decision'&&action.includes(r.data.action))
  const hold=last(['hold','release'])
  const review=last(['approve','suspend'])
  const pending=events.filter(r=>r.kind==='decision'&&r.data.action==='proposal'&&!events.some(x=>x.kind==='decision'&&x.data.action==='resolve'&&x.data.source===r.id))
  return {events,hold:hold?.data.action==='hold'?hold:null,review,pending}
}
function parents(ctx){
  const seen=new Set([ctx.lot.id]),queue=[ctx.lot]
  for(const lot of queue){
    const ids=[lot.parentLotId,...georefs.parents(forLot(ctx,lot))]
    for(const id of ids){
      if(!id||seen.has(id))continue
      seen.add(id)
      const parent=ctx.lots.find(l=>l.id===id)
      if(parent)queue.push(parent)
    }
  }
  return queue.slice(1)
}
function inspect(ctx,mandates){
  const {lot,project}=ctx
  const {events,hold,pending,review}=history(ctx)
  const ancestors=parents(ctx)
  const inherited=ancestors.filter(l=>l.freeze||history(forLot(ctx,l)).hold)
  const issues=geoWithdraw.blockers(ctx)
  const tracked=issues.length>0||events.some(r=>active(r)||['approve','suspend'].includes(r.data.action))||inherited.length>0||georefs.implicated(ctx)
  const contour=geomap.contour(ctx)
  if(hold)issues.push('Opposition ouverte · '+hold.data.reason)
  if(inherited.length)issues.push('Opposition sur une parcelle mère · '+inherited.map(title).join(', '))
  if(pending.length)issues.push('Tracés concurrents à arbitrer')
  if(tracked){
    issues.push(...georefs.blockers(ctx),...geochecks.blockers(ctx),...geotopo.blockers(ctx))
    if(!contour.length)issues.push('Contour à relever')
    else for(const other of ctx.lots){
      if(other.id===lot.id||other.status==='Inactif')continue
      const otherShape=geomap.contour(forLot(ctx,other))
      if(otherShape.length&&geomap.overlap(contour,otherShape))issues.push('Superposition avec la fiche n° '+other.id)
    }
    issues.push(...globalThis.logisLand.reasons(project,lot,mandates,ctx.today))
    if(lot.status==='Inactif')issues.push('Ancienne emprise')
  }
  const signature=hash([keyLot(lot),project,mandates.filter(m=>m.ownerId===project?.ownerId&&!m.propertyId),
    events.filter(active).map(r=>r.id),ancestors.map(l=>[keyLot(l),history(forLot(ctx,l)).events.filter(active).map(r=>r.id)])])
  const valid=tracked&&!issues.length&&review?.data.action==='approve'&&review.data.signature===signature
  const state=!tracked?'Non instruit':valid?'Visé':hold||inherited.length?'Gelé':issues.length||review?.data.action==='suspend'?'Suspendu':'Visa requis'
  return {state,blocked:tracked&&!valid,issues:[...new Set(issues)],signature,hold:!!hold,pending,contour:contour.length>0}
}
function plan(ctx){
  return ctx.lots.filter(l=>l.developmentId===ctx.project.id&&l.status!=='Inactif').map(l=>({
    id:l.id,label:title(l),shape:hash(geomap.contour(forLot(ctx,l))),area:l.area
  }))
}
export function changes(before,after){
  const result=[]
  for(const l of before){
    const n=after.find(x=>x.id===l.id)
    if(!n)result.push([l.id,l.label,'Retiré'])
    else{
      if(n.label!==l.label)result.push([l.id,l.label+' → '+n.label,'Renuméroté'])
      if(n.shape!==l.shape)result.push([l.id,n.label,'Tracé modifié'])
      if(n.area!==l.area)result.push([l.id,n.label,'Surface modifiée'])
    }
  }
  for(const l of after)if(!before.some(x=>x.id===l.id))result.push([l.id,l.label,'Créé'])
  return result
}
function decision(input,ctx,mandates){
  const {action}=input
  const data={action,reason:reason(input)}
  const h=history(ctx)
  if(action==='snapshot')return {...data,projectId:ctx.project.id,version:ctx.project.planVersion||'',plan:plan(ctx)}
  if(action==='hold')requireValue(!h.hold,'Une opposition est déjà ouverte.')
  else if(action==='release'){
    requireValue(h.hold&&h.hold.userId!==ctx.user.id,'Un autre responsable doit instruire la levée.',403)
    requireValue(typeof input.proof==='string'&&input.proof.trim().length>=3&&input.proof.length<=180,'Justificatif de levée requis.')
    data.proof=input.proof.trim()
  }else if(action==='approve'){
    requireValue(h.events.some(active),'Instruisez le lot avant le visa.')
    requireValue(!h.events.some(r=>active(r)&&r.userId===ctx.user.id),'Le visa exige un responsable distinct des préparateurs.',403)
    const status=inspect(ctx,mandates)
    requireValue(!status.issues.length,status.issues.join(' · '),409)
    requireValue(input.documents===true&&input.rights===true&&input.boundaries===true,'Confirmez la revue des originaux, des droits et des limites.')
    requireValue(typeof input.proof==='string'&&input.proof.trim().length>=3&&input.proof.length<=180,'Référence du contrôle requise.')
    Object.assign(data,{proof:input.proof.trim(),signature:status.signature,documents:true,rights:true,boundaries:true})
  }else if(action==='resolve'){
    const proposal=h.pending.find(p=>p.id===input.source)
    requireValue(proposal&&['current','proposed'].includes(input.choice),'Arbitrage invalide.')
    Object.assign(data,{source:proposal.id,choice:input.choice,currentId:h.events.findLast(r=>r.kind==='map')?.id??null})
  }else if(action==='withdraw'){
    return geoWithdraw.validate(input,ctx)
  }else requireValue(action==='suspend','Décision inconnue.')
  if(['hold','suspend'].includes(action))data.withdrawals=geoWithdraw.capture(ctx,action)
  return data
}

export function register(db,list){
  db.exec('CREATE TABLE IF NOT EXISTS geo_register(seq INTEGER PRIMARY KEY,lot INTEGER NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload))); CREATE INDEX IF NOT EXISTS geo_register_lot ON geo_register(lot,seq)')
  const exists=()=>!!db.prepare('SELECT 1 FROM geo_register LIMIT 1').get()
  function context(user){
    const lots=list('lots'),developments=list('developments'),records=rows(db),mandates=list('mandates')
    const listings=list('caseFiles').filter(c=>c.caseType==='salesListing'&&['approved','archived'].includes(c.stage))
      .map(({id,linkedId,stage,details})=>({id,linkedId,stage,channel:details.channel}))
    const revision=hash([lots,developments,records,mandates,listings])
    return {lots,developments,records,mandates,listings,user,today:new Date().toISOString().slice(0,10),revision}
  }
  function read(user){
    const ctx=context(user)
    const {mandates,...result}=ctx
    result.status={}
    result.plans={}
    for(const lot of ctx.lots){
      const scope=forLot(ctx,lot)
      const {signature,...summary}=inspect(scope,mandates)
      result.status[lot.id]=summary
      if(scope.project&&!result.plans[scope.project.id]){
        const snapshot=ctx.records.findLast(r=>r.kind==='decision'&&r.data.action==='snapshot'&&r.data.projectId===scope.project.id)
        if(snapshot)result.plans[scope.project.id]={at:snapshot.at,version:snapshot.data.version,changes:changes(snapshot.data.plan,plan(scope))}
      }
    }
    if(user.role==='foncier'){
      result.records=result.records.filter(r=>['map','topo'].includes(r.kind)||(r.kind==='decision'&&['proposal','resolve'].includes(r.data.action)))
      delete result.listings
      result.status=Object.fromEntries(Object.entries(result.status).map(([id,s])=>[id,{state:s.state,contour:s.contour}]))
      result.plans={}
    }
    return {...result,syncedAt:new Date().toISOString()}
  }
  function blocked(ids){
    if(!exists())return new Set()
    const ctx=context(null)
    return new Set(ctx.lots.filter(l=>(!ids||ids.includes(l.id))&&inspect(forLot(ctx,l),ctx.mandates).blocked).map(l=>l.id))
  }
  function guard(ids){
    requireValue(!blocked(ids).size,'Contrôle cadastral en attente ou gel commercial. Consultez le registre des lots.',409)
  }
  function append(input,user){
    const base=context(user),lot=base.lots.find(l=>l.id===input.lotId)
    requireValue(lot,'Lot introuvable.',404)
    const ctx=forLot(base,lot)
    requireValue(ctx.project,'Lotissement introuvable.',409)
    let {kind,data}=input
    requireValue(kinds.includes(kind)&&data&&typeof data==='object'&&!Array.isArray(data),'Saisie invalide.')
    const operation=input.operation
    if(operation!==undefined){
      requireValue(kind==='map'&&typeof operation==='string'&&/^[a-f0-9-]{36}$/.test(operation),'Clé de relevé invalide.')
      const previous=base.records.find(r=>r.operation===operation)
      if(previous){
        requireValue(previous.userId===user.id&&previous.request===hash(input),'Clé de relevé déjà employée.',409)
        return {id:previous.id,replay:true,conflict:previous.kind==='decision'}
      }
    }
    const stale=input.revision!==base.revision
    requireValue(!stale||(kind==='map'&&input.keepConflict===true&&/^[a-f0-9]{64}$/.test(input.revision)),'Dossier modifié. Rechargez le registre avant de continuer.',409)
    if(kind==='decision')data=decision(data,ctx,base.mandates)
    else {
      try{data=globalThis['geo'+kind].validate(data,ctx)}
      catch(error){throw Object.assign(error,{status:422})}
      requireValue(data&&typeof data==='object','Données non validées.')
      if(stale){kind='decision';data={action:'proposal',proposal:data,base:input.revision}}
    }
    const insert=(kind,data)=>{
      const id=base.records.length+1
      const record={id,lotId:lot.id,kind,data,userId:user.id,actor:user.name,at:new Date().toISOString()}
      if(operation)Object.assign(record,{operation,request:hash(input)})
      db.prepare('INSERT INTO geo_register(seq,lot,payload) VALUES(?,?,?)').run(id,lot.id,JSON.stringify(record))
      db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('create','geo_register',?,?)").run(String(id),user.login)
      base.records.push(record)
      return id
    }
    if(kind==='decision'&&data.action==='resolve'&&data.choice==='proposed'){
      insert('map',history(ctx).pending.find(p=>p.id===data.source).data.proposal)
    }
    return {id:insert(kind,data),conflict:stale}
  }
  return {read,append,blocked,guard,withdrawals:()=>exists()?geoWithdraw.queue(context(null)):[],linked:id=>!!db.prepare('SELECT 1 FROM geo_register WHERE lot=?').get(id)||
    (exists()&&rows(db).some(r=>(r.kind==='files'&&r.data.lotIds?.includes(id))||(r.kind==='refs'&&r.data.type==='lineage'&&r.data.parents.includes(id))))}
}
