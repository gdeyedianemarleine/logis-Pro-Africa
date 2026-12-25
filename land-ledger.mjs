// Clôture mensuelle du journal comptable foncier. Un mois clos ne change plus : une pièce modifiée après coup
// donne une écriture de régularisation dans le mois suivant. Les mois sont chaînés par empreinte.
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-figures.js'
import {createHash} from 'node:crypto'

const {context,right}=globalThis.landSheets,{journal}=globalThis.landFigures
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const sha=v=>createHash('sha256').update(v).digest('hex'),MONTH=/^20\d{2}-(0[1-9]|1[0-2])$/
const columns=['id','month','entries','count','debit','credit','prev','hash','closed','author']
const link=r=>sha(JSON.stringify([r.prev,r.month,r.entries,r.count,r.debit,r.credit,r.closed,r.author]))
const step=(m,n=1)=>{const d=new Date(m+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,7)}
const last=m=>new Date(Date.parse(step(m)+'-01T00:00:00Z')-86400000).toISOString().slice(0,10)
const present=db=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='ledger_months'").get()
const key=e=>e.cle||e.code+'|'+(e.piece||'sans pièce'),fr=m=>m.split('-').reverse().join('/')
const total=(list,k)=>list.reduce((n,e)=>n+e.lines.reduce((a,l)=>a+l[k],0),0)
const faults=rows=>{let prev='';const out=[];rows.forEach((r,i)=>{if(r.prev!==prev||r.hash!==link(r)||i&&r.month!==step(rows[i-1].month))out.push(r.month);prev=r.hash});return out}

export function landLedger(db,{list,transaction,clock=Date.now}){
  db.exec('CREATE TABLE IF NOT EXISTS ledger_months(id INTEGER PRIMARY KEY,month TEXT UNIQUE NOT NULL,entries TEXT NOT NULL,count INTEGER NOT NULL,debit INTEGER NOT NULL,credit INTEGER NOT NULL,prev TEXT NOT NULL,hash TEXT NOT NULL,closed TEXT NOT NULL,author TEXT NOT NULL)')
  const rows=()=>db.prepare('SELECT * FROM ledger_months ORDER BY id').all(),today=()=>new Date(clock()).toISOString().slice(0,10)
  const compute=(from,to)=>journal({ctx:context(list('landRows'),today())},from,to)
  // Écart, pièce par pièce, entre les écritures figées et les pièces d’aujourd’hui sur les mois déjà clos.
  function drift(done){
    if(!done.length)return []
    const from=done[0].month+'-01',now=compute(from,last(done.at(-1).month)),sums=new Map()
    const add=(e,way)=>{const k=key(e);if(!sums.has(k))sums.set(k,{e,by:new Map()});const s=sums.get(k);if(way>0)s.e=e;for(const l of e.lines){const x=s.by.get(l.poste)||{v:0,l};x.v+=way*(l.debit-l.credit);if(way>0)x.l=l;s.by.set(l.poste,x)}}
    for(const r of done)for(const e of JSON.parse(r.entries))add(e,-1)
    for(const e of now.entries)add(e,1)
    return [...sums].map(([cle,{e,by}])=>({cle,e,lines:[...by].filter(([,x])=>x.v).map(([poste,{v,l}])=>({poste,compte:l.compte,intitule:l.intitule,debit:v>0?v:0,credit:v<0?-v:0}))})).filter(x=>x.lines.length)
  }
  function prepare(month,done){
    const j=compute(month+'-01',last(month)),gaps=drift(done)
    // L’écriture de régularisation garde la clé de la pièce : elle entre dans la comparaison suivante.
    const fixes=gaps.map(({cle,e,lines})=>({code:'OD',date:month+'-01',piece:e.piece,libelle:('Régularisation · '+String(e.libelle||'').replace(/^(Régularisation · )+/,'')).slice(0,200),tiers:e.tiers??null,cle,lines}))
    const entries=[...fixes,...j.entries.map(({no,...e})=>e)]
    return {j,fixes,entries}
  }
  const access=(user,perm='read')=>check(['manager','superadmin','comptable'].includes(user.role)&&right('reglements',user,perm)&&right('factures',user),'Clôture réservée à la direction et à la comptabilité.',403)
  const view=r=>({month:r.month,count:r.count,debit:r.debit,credit:r.credit,hash:r.hash,closed:r.closed,author:r.author})
  function overview(user){
    access(user);const done=rows(),next=done.length?step(done.at(-1).month):null
    return {months:done.map(view).reverse(),next,ready:!next||last(next)<today(),faults:faults(done),drift:drift(done).length,writable:right('reglements',user,'write')}
  }
  function read(month,user){access(user);const r=rows().find(x=>x.month===month);check(r,'Ce mois n’est pas clos.',404);return {...view(r),entries:JSON.parse(r.entries)}}
  function close(month,user){
    access(user,'write');check(typeof month==='string'&&MONTH.test(month),'Mois invalide.')
    return transaction(()=>{
      const done=rows();check(!done.some(r=>r.month===month),'Ce mois est déjà clos.',409)
      check(!done.length||step(done.at(-1).month)===month,'Clôturez les mois dans l’ordre. Prochain mois : '+(done.length?fr(step(done.at(-1).month)):'')+'.',409)
      check(last(month)<today(),'Ce mois n’est pas terminé.',409);check(!faults(done).length,'Le registre des clôtures est altéré. Restaurez une sauvegarde avant de continuer.',409)
      const {j,entries,fixes}=prepare(month,done)
      const missing=[...new Set(entries.flatMap(e=>e.lines).filter(l=>!l.compte).map(l=>l.poste))]
      check(!missing.length,'Saisissez d’abord le numéro de compte de : '+missing.join(', ')+'.',409);check(!j.wrong.length&&Math.round(total(entries,'debit'))===Math.round(total(entries,'credit')),'Une écriture est en déséquilibre.',409)
      check(!j.undated,j.undated+' pièce(s) sans date. Datez-les avant de clôturer.',409);check(!j.unpaid,j.unpaid+' paiement(s) sans compte de trésorerie. Complétez-les avant de clôturer.',409)
      const start=done.reduce((n,r)=>n+r.count,0);entries.forEach((e,i)=>{e.no=start+i+1})
      const r={id:(done.at(-1)?.id||0)+1,month,entries:JSON.stringify(entries),count:entries.length,debit:Math.round(total(entries,'debit')),credit:Math.round(total(entries,'credit')),prev:done.at(-1)?.hash||'',closed:new Date(clock()).toISOString(),author:user.name}
      r.hash=link(r);db.prepare('INSERT INTO ledger_months('+columns.join(',')+') VALUES('+columns.map(()=>'?').join(',')+')').run(...columns.map(k=>r[k]))
      db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('close','ledger_months',?,?)").run(month,user.login)
      return {...view(r),fixes:fixes.length}
    })
  }
  return {overview,read,close}
}
export function attachLedger(db,data){
  if(!present(db))return
  const rows=db.prepare('SELECT '+columns.join(',')+' FROM ledger_months ORDER BY id').all();if(rows.length)data.ledgerMonths=rows
}
export function restoreLedger(db,rows){
  if(!present(db)||rows===undefined)return
  check(Array.isArray(rows)&&rows.length<=1200&&rows.every((r,i)=>r?.id===i+1&&MONTH.test(r.month)&&typeof r.entries==='string'&&Array.isArray(JSON.parse(r.entries)))&&!faults(rows).length,'Clôtures comptables incohérentes dans la sauvegarde.')
  // Un mois clos après la sauvegarde n’est pas perdu si la suite est la même.
  const local=db.prepare('SELECT id,hash FROM ledger_months ORDER BY id').all(),same=local.every((r,i)=>i>=rows.length||r.hash===rows[i].hash)
  if(!same)db.exec('DELETE FROM ledger_months')
  const add=db.prepare('INSERT INTO ledger_months('+columns.join(',')+') VALUES('+columns.map(()=>'?').join(',')+')')
  for(const r of rows.slice(same?local.length:0))add.run(...columns.map(k=>r[k]))
}
