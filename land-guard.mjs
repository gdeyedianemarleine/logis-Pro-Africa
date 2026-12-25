// Double visa du cabinet foncier : une seconde personne accorde la suppression ou l’émission demandée par la première.
// Le contrôle est placé au passage obligé des écritures. L’écran, l’API et QGIS subissent donc la même règle.
import './public/land-core.js'
import './public/land-schema.js'
import {createHash,randomBytes} from 'node:crypto'

const {sheets,clean}=globalThis.landSheets
const LEADS=['manager','superadmin'],DAY=86400000,LIFE=14*DAY
// États qui valent émission, puis états qui restent dans la vie d’un document déjà émis.
export const ISSUE={plans:['Validé'],expertises:['Validée'],factures:['Envoyé','Accepté','Émise']}
const FREE=['etat','note']
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const sha=v=>createHash('sha256').update(v).digest('hex')
const RULES={delete:'Suppression d’une fiche',issue:'Émission d’un plan, d’une évaluation, d’un devis ou d’une facture',trace:'Ouverture des fiches sensibles',branch:'Cloisonnement par succursale'}

// host fournit les écritures de l’agence : essai à blanc, droits, suppression, lot de cellules et transaction.
// Éléments gardés hors des registres : pièces volumineuses et coffre du cabinet.
const LOOSE=new Set(['landFiles','officeVault'])
export function landGuard(db,{host,leads=()=>[],account=()=>null}){
  db.exec(`CREATE TABLE IF NOT EXISTS guard_rules(rule TEXT PRIMARY KEY,active INTEGER NOT NULL,updated TEXT NOT NULL,actor TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS guard_visas(id INTEGER PRIMARY KEY AUTOINCREMENT,action TEXT NOT NULL,target TEXT NOT NULL,ops TEXT NOT NULL,digest TEXT NOT NULL,label TEXT NOT NULL,reason TEXT NOT NULL,
      state TEXT NOT NULL,by INTEGER NOT NULL,byName TEXT NOT NULL,at TEXT NOT NULL,decided TEXT,decider INTEGER,deciderName TEXT,note TEXT);`)
  const now=()=>new Date().toISOString(),audit=(action,id,user)=>db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(action,'guard',String(id),user.login)
  const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
  const on=rule=>!!db.prepare('SELECT active FROM guard_rules WHERE rule=?').get(rule)?.active
  const stored=db.prepare('SELECT data FROM records WHERE kind=? AND id=?'),find=(kind,id)=>{const r=stored.get(kind,String(id));return r?JSON.parse(r.data):null}
  let granted=false
  const need=(what,label)=>{throw Object.assign(Error('Double visa requis · '+label+'. Demandez l’accord d’un second responsable.'),{status:428,visa:what})}

  // Les opérations sont suivies l’une après l’autre : repasser par « Brouillon » dans le même envoi ne contourne rien.
  function wants(ops){
    if(!Array.isArray(ops))return null
    const seen=new Map()
    for(const op of ops){
      if(!op||typeof op!=='object')continue
      const old=op.op==='add'?null:seen.get(op.id)||find('landRows',op.id),sheet=op.op==='add'?op.sheet:old?.sheet
      if(!Object.hasOwn(sheets,sheet??''))continue
      const name=c=>String(c?.[sheets[sheet].name]??'').slice(0,80)
      if(op.op==='del'){if(on('delete'))return {what:'delete',label:'suppression de « '+name(old.cells)+' »'};continue}
      let cells
      try{cells=clean(sheet,op.cells)}catch{continue}
      const next={...old?.cells,...cells}
      if(op.op==='set')seen.set(op.id,{sheet,cells:next})
      if(!on('issue')||!ISSUE[sheet]?.includes(next.etat))continue
      const before=find('landRows',op.id)?.cells||{},changed=Object.keys({...before,...next}).filter(k=>(before[k]??null)!==(next[k]??null))
      // Déjà émis et inchangé : seuls l’état et la note interne évoluent librement.
      if(ISSUE[sheet].includes(before.etat)&&!changed.some(k=>!FREE.includes(k)))continue
      return {what:'issue',label:'émission de « '+name(next)+' »'}
    }
    return null
  }
  const inspect=ops=>{if(granted)return;const w=wants(ops);if(w)need(w.what,w.label)}
  const guardDelete=(kind,id)=>{if(!granted&&on('delete')){const r=LOOSE.has(kind)?null:find(kind,id);need('delete','suppression de « '+String(r?.name||r?.number||r?.title||'n° '+id).slice(0,80)+' »')}}

  // --- Demandes ---------------------------------------------------------------------------------
  // L’accord porte sur un contenu exact : toute modification entre-temps rend la demande caduque.
  function snapshot(target,ops){
    if(target==='landRows')return sha(JSON.stringify([ops,ops.map(o=>o.op==='add'?null:find('landRows',o.id)?.cells??null)]))
    if(target==='rules')return sha(JSON.stringify([ops,on(ops.rule)]))
    return sha(JSON.stringify([ops,LOOSE.has(target)?ops.id:find(target,ops.id)]))
  }
  function run(target,ops,user,key){
    granted=true
    try{
      if(target==='landRows')return host.apply(ops,key,user)
      if(target==='rules')return setRule(ops.rule,false,user)
      return host.remove(target,ops.id,user)
    }finally{granted=false}
  }
  function ask(data,user){
    check(Number.isSafeInteger(user.id),'Compte requis.',403)
    const reason=typeof data.reason==='string'?data.reason.trim():''
    check(reason.length>=3&&reason.length<=300,'Indiquez le motif, en 300 caractères au plus.')
    let target,ops,label,action
    if(data.ops!==undefined){
      check(Array.isArray(data.ops)&&data.ops.length>0&&data.ops.length<=50,'50 lignes au maximum par demande.')
      const w=wants(data.ops);check(w,'Cette action ne demande pas de double visa.',409)
      target='landRows';ops=data.ops.map(({op,id,sheet,cells})=>op==='add'?{op,sheet,cells}:op==='del'?{op,id}:{op,id,cells});action=w.what;label=w.label+(ops.length>1?' et '+(ops.length-1)+' autre(s) ligne(s)':'')
    }else{
      check(on('delete'),'Cette action ne demande pas de double visa.',409)
      check(typeof data.kind==='string'&&(LOOSE.has(data.kind)&&host.has(data.kind,Number(data.id))||find(data.kind,data.id)),'Fiche introuvable.',404)
      target=data.kind;ops={id:Number(data.id)};action='delete'
      const r=LOOSE.has(target)?null:find(target,ops.id);label='suppression de « '+String(r?.name||r?.number||r?.title||'n° '+ops.id).slice(0,80)+' »'
    }
    // Essai à blanc : une demande impossible ou non autorisée est refusée tout de suite.
    if(target==='landRows'){const stop=Error('essai');try{tx(()=>{host.dry(ops,'essai-'+randomBytes(8).toString('hex'),user);throw stop})}catch(e){if(e!==stop)throw e}}
    else host.may(target,user)
    return keep(action,target,ops,label,reason,user)
  }
  function keep(action,target,ops,label,reason,user){
    const digest=snapshot(target,ops)
    return tx(()=>{
      check(!db.prepare("SELECT 1 FROM guard_visas WHERE digest=? AND state='attente'").get(digest),'Cette demande attend déjà un accord.',409)
      check(db.prepare("SELECT count(*) AS n FROM guard_visas WHERE state='attente'").get().n<200,'Trop de demandes en attente.',409)
      const id=Number(db.prepare("INSERT INTO guard_visas(action,target,ops,digest,label,reason,state,by,byName,at) VALUES(?,?,?,?,?,?,'attente',?,?,?)").run(action,target,JSON.stringify(ops),digest,label,reason,user.id,user.name,now()).lastInsertRowid)
      audit('ask',id,user);return {id}
    })
  }
  // Le détail d’une demande close n’est pas conservé ; sa décision reste.
  const close=(id,state,user,note='')=>{db.prepare("UPDATE guard_visas SET state=?,decided=?,decider=?,deciderName=?,note=?,ops='null' WHERE id=?").run(state,now(),user.id,user.name,note,id);audit(state,id,user)}
  function decide(data,user){
    const v=db.prepare('SELECT * FROM guard_visas WHERE id=?').get(Number(data.id)||0)
    check(v,'Demande introuvable.',404);check(v.state==='attente','Demande déjà traitée.',409)
    if(data.action==='cancel'){check(v.by===user.id,'Seul l’auteur retire sa demande.',403);tx(()=>close(v.id,'retirée',user));return {ok:true}}
    check(LEADS.includes(user.role)&&!(user.restrictions||[]).includes('readOnly'),'Accord réservé à la direction.',403)
    check(v.by!==user.id,'Une autre personne doit accorder votre demande.',403)
    if(data.action==='refuse'){const note=String(data.note||'').trim().slice(0,300);check(note.length>=3,'Indiquez le motif du refus.');tx(()=>close(v.id,'refusée',user,note));return {ok:true}}
    const ops=JSON.parse(v.ops),stale=Date.now()-Date.parse(v.at)>LIFE||snapshot(v.target,ops)!==v.digest
    if(stale){tx(()=>close(v.id,'périmée',user));check(false,'La fiche a changé ou la demande a plus de 14 jours. Refaites la demande.',409)}
    const asker=account(v.by);check(asker,'Le compte du demandeur est fermé. Refusez la demande.',409)
    // L’écriture et la décision sont liées : si l’une échoue, l’autre n’a pas lieu.
    const result=host.atomic(()=>{const r=run(v.target,ops,asker,'visa-'+v.id+'-'+randomBytes(6).toString('hex'));close(v.id,'accordée',user);return r})
    return {ok:true,changed:v.target==='rules'?null:v.target,rows:result?.rows}
  }

  // --- Réglages -----------------------------------------------------------------------------------
  function setRule(rule,active,user){
    db.prepare('INSERT INTO guard_rules VALUES(?,?,?,?) ON CONFLICT(rule) DO UPDATE SET active=excluded.active,updated=excluded.updated,actor=excluded.actor').run(rule,active?1:0,now(),user.name)
    audit(active?'enable':'disable',rule,user);return {ok:true}
  }
  function rule(data,user){
    check(LEADS.includes(user.role)&&!(user.restrictions||[]).includes('readOnly'),'Réglage réservé à la direction.',403)
    check(Object.hasOwn(RULES,data.rule)&&typeof data.active==='boolean','Réglage inconnu.')
    if(on(data.rule)===data.active)return {ok:true}
    if(['trace','branch'].includes(data.rule))return tx(()=>setRule(data.rule,data.active,user))
    const others=leads().filter(l=>l.id!==user.id)
    if(data.active){check(others.length,'Il faut deux comptes de direction actifs pour appliquer le double visa.',409);return tx(()=>setRule(data.rule,true,user))}
    // Retirer la règle est aussi une décision à deux, sauf si l’agence n’a plus de second responsable.
    if(others.length)return {...keep('rule','rules',{rule:data.rule},'retrait de la règle « '+RULES[data.rule]+' »','Changement de réglage',user),asked:true}
    return tx(()=>setRule(data.rule,false,user))
  }
  function overview(user){
    const lead=LEADS.includes(user.role)
    db.prepare("DELETE FROM guard_visas WHERE state<>'attente' AND decided<?").run(new Date(Date.now()-365*DAY).toISOString())
    return {rules:Object.fromEntries(Object.keys(RULES).map(r=>[r,on(r)])),names:RULES,lead,approvers:leads().length,
      visas:db.prepare('SELECT id,action,target,ops,label,reason,state,by,byName,at,decided,deciderName,note FROM guard_visas WHERE ?=1 OR by=? ORDER BY state<>\'attente\',id DESC LIMIT 200').all(lead?1:0,user.id).map(({by,ops,...v})=>({...v,mine:by===user.id,detail:detail(v.target,JSON.parse(ops))}))}
  }
  // Ce que la seconde personne accorde, valeur par valeur.
  function detail(target,ops){
    if(target!=='landRows'||!ops)return []
    return ops.slice(0,50).map(o=>{
      const old=o.op==='add'?null:find('landRows',o.id),sheet=o.sheet||old?.sheet,def=sheets[sheet];if(!def)return null
      const cells=o.op==='del'?old.cells:o.cells
      return {sheet,id:o.id||null,op:o.op,name:String({...old?.cells,...o.cells}[def.name]??''),cells:def.inputs.filter(c=>Object.hasOwn(cells,c.key)).map(c=>({label:c.label,type:c.type,avant:o.op==='add'?null:old.cells[c.key]??null,apres:o.op==='del'?null:cells[c.key]??null}))}
    }).filter(Boolean)
  }
  const waiting=user=>LEADS.includes(user.role)?db.prepare("SELECT count(*) AS n FROM guard_visas WHERE state='attente' AND by<>?").get(user.id).n:0
  return {inspect,guardDelete,ask,decide,rule,overview,on,waiting}
}
const has=(db,t)=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t)
export function attachGuard(db,data){
  if(!has(db,'guard_rules'))return
  const rules=db.prepare('SELECT rule,active,updated,actor FROM guard_rules ORDER BY rule').all();if(rules.length)data.guardRules=rules
}
// Une restauration n’allège jamais un contrôle en place. Les demandes en attente visaient les anciennes fiches.
export function restoreGuard(db,rows){
  if(!has(db,'guard_rules'))return
  db.prepare("UPDATE guard_visas SET state='périmée',ops='null',decided=? WHERE state='attente'").run(new Date().toISOString())
  if(rows===undefined)return
  check(Array.isArray(rows)&&rows.length<=10,'Règles de double visa invalides.')
  for(const r of rows){check(Object.hasOwn(RULES,r?.rule),'Règle de double visa inconnue.');db.prepare('INSERT INTO guard_rules VALUES(?,?,?,?) ON CONFLICT(rule) DO UPDATE SET active=max(active,excluded.active)').run(r.rule,r.active?1:0,String(r.updated||''),String(r.actor||''))}
}
