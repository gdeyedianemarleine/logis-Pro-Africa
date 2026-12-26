// Journal en chaîne d’empreintes. Chaque ligne scelle la précédente : modifier, retirer ou insérer une ligne se voit.
// Limite dite à l’écran : qui possède la base entière peut recalculer toute la chaîne. Seul un repère gardé ailleurs
// (export du journal, horodatage de la dernière empreinte) prouve qu’elle n’a pas été refaite.
import {createHash} from 'node:crypto'
import {AsyncLocalStorage} from 'node:async_hooks'

export const place=new AsyncLocalStorage()
const START='0'.repeat(64)
const link=(prev,...v)=>createHash('sha256').update(prev+'\n'+JSON.stringify(v.map(x=>x===null||x===undefined?null:String(x)))).digest('hex')
const LINE='seq,at,action,kind,id,actor'

export function auditChain(db){
  db.exec(`CREATE TABLE IF NOT EXISTS audit_chain(n INTEGER PRIMARY KEY AUTOINCREMENT,seq INTEGER NOT NULL,device TEXT NOT NULL,hash TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS audit_chain_seq ON audit_chain(seq);
    CREATE TABLE IF NOT EXISTS audit_past(lot TEXT NOT NULL,n INTEGER NOT NULL,seq INTEGER NOT NULL,at TEXT,action TEXT,kind TEXT,id TEXT,actor TEXT,device TEXT NOT NULL,PRIMARY KEY(lot,n));
    CREATE TABLE IF NOT EXISTS audit_start(id INTEGER PRIMARY KEY CHECK(id=1),since TEXT NOT NULL,older INTEGER NOT NULL);`)
  const last=db.prepare('SELECT hash FROM audit_chain ORDER BY n DESC LIMIT 1'),add=db.prepare('INSERT INTO audit_chain(seq,device,hash) VALUES(?,?,?)')
  const bind=(r,device)=>add.run(r.seq,device,link(last.get()?.hash||START,r.seq,r.at,r.action,r.kind,r.id,r.actor,device))
  // Première ouverture : les lignes anciennes sont scellées en l’état, et leur nombre est gardé.
  if(!db.prepare('SELECT 1 FROM audit_start').get()){
    db.exec('BEGIN IMMEDIATE')
    try{
      if(!db.prepare('SELECT 1 FROM audit_start').get()){
        const old=db.prepare('SELECT '+LINE+' FROM audit ORDER BY seq').all()
        for(const r of old)bind(r,'')
        db.prepare('INSERT INTO audit_start VALUES(1,?,?)').run(new Date().toISOString(),old.length)
      }
      db.exec('COMMIT')
    }catch(e){db.exec('ROLLBACK');throw e}
  }
  // Un seul point d’entrée : toute écriture du journal, d’où qu’elle vienne, est scellée dans la même transaction.
  db.function('logis_lien',{varargs:true},(prev,...v)=>link(prev,...v))
  db.function('logis_appareil',()=>String(place.getStore()?.device||'').slice(0,120))
  db.exec(`CREATE TEMP TRIGGER audit_seal AFTER INSERT ON main.audit BEGIN
    INSERT INTO audit_chain(seq,device,hash) SELECT new.seq,d.v,logis_lien(coalesce((SELECT hash FROM audit_chain ORDER BY n DESC LIMIT 1),'${START}'),new.seq,new.at,new.action,new.kind,new.id,new.actor,d.v) FROM (SELECT logis_appareil() AS v) AS d; END`)

  const PROBLEMS={modifiee:'Ligne modifiée',retiree:'Ligne retirée',rompue:'Chaîne rompue',ajoutee:'Ligne ajoutée hors de l’application',tronquee:'Dernières lignes retirées'}
  function verify(){
    const rows=new Map(db.prepare('SELECT '+LINE+' FROM audit').all().map(r=>[r.seq,r])),seen=new Set(),faults=[],start=db.prepare('SELECT since,older FROM audit_start').get()
    let prev=START,n=0,count=0,at=null
    const fault=(kind,seq)=>faults.push({kind,text:PROBLEMS[kind],seq})
    for(const c of db.prepare('SELECT n,seq,device,hash FROM audit_chain ORDER BY n').iterate()){
      if(c.n!==n+1)fault('rompue',c.seq)
      n=c.n;count++
      const r=rows.get(c.seq)
      if(!r)fault('retiree',c.seq)
      else if(seen.has(c.seq)||link(prev,r.seq,r.at,r.action,r.kind,r.id,r.actor,c.device)!==c.hash)fault('modifiee',c.seq)
      seen.add(c.seq);prev=c.hash;at=r?.at||at
    }
    const top=db.prepare("SELECT seq FROM sqlite_sequence WHERE name='audit_chain'").get()?.seq||0
    if(top>n)fault('tronquee',null)
    for(const seq of rows.keys())if(!seen.has(seq))fault('ajoutee',seq)
    return {ok:!faults.length,count,head:prev,last:at,since:start.since,older:start.older,faults:faults.slice(0,50),problems:faults.length}
  }
  const head=()=>db.prepare('SELECT seq,hash AS digest FROM audit_chain ORDER BY n DESC LIMIT 1').get()
  // Une empreinte gardée ailleurs doit se retrouver dans la chaîne actuelle.
  const holds=hash=>!!db.prepare('SELECT 1 FROM audit_chain WHERE hash=?').get(String(hash))
  const list=(limit=1000)=>db.prepare('SELECT a.'+LINE.replaceAll(',',',a.')+",coalesce(c.device,'') AS device,coalesce(c.hash,'') AS hash FROM audit a LEFT JOIN audit_chain c ON c.seq=a.seq GROUP BY a.seq ORDER BY a.seq DESC LIMIT ?").all(limit)
  return {verify,holds,list,head,past:()=>pastLots(db),pastLines:()=>db.prepare('SELECT lot,'+LINE+',device FROM audit_past ORDER BY lot,n').all()}
}

// --- Sauvegarde et reprise ----------------------------------------------------------------------------------
// Une base restaurée garde son propre journal. Les lignes de l’ancienne base sont rangées à part, en lots scellés par une
// ligne du journal actuel : elles restent consultables, sans se mêler à ce qui s’est passé ici.
const has=(db,t)=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t)
const digest=rows=>rows.reduce((prev,r)=>link(prev,r.seq,r.at,r.action,r.kind,r.id,r.actor,r.device),START)
const sameLine=(a,b)=>`${a}.seq=${b}.seq AND ${a}.at IS ${b}.at AND ${a}.action IS ${b}.action AND ${a}.kind IS ${b}.kind AND CAST(${a}.id AS TEXT) IS CAST(${b}.id AS TEXT) AND ${a}.actor IS ${b}.actor`
export function attachJournal(db,data){
  if(!has(db,'audit_chain'))return
  const devices=[],index=new Map(),at=d=>{if(!index.has(d))index.set(d,devices.push(d)-1);return index.get(d)}
  const chain=db.prepare('SELECT c.n,c.seq,c.device,c.hash FROM audit_chain c ORDER BY c.n').all()
  if(chain.length)data.auditSeal={head:chain.at(-1).hash,devices,lines:chain.map(c=>[c.seq,at(c.device)])}
  const past=db.prepare('SELECT lot,'+LINE+',device FROM audit_past ORDER BY lot,n').all();if(past.length)data.auditPast=past
}
const text=(v,max)=>v===null||v===undefined||['string','number'].includes(typeof v)&&String(v).length<=max
export function restoreJournal(db,data,actor){
  if(!has(db,'audit_past'))return 0
  const fail=m=>{throw Object.assign(Error(m),{status:422})}
  const clean=list=>{if(!Array.isArray(list)||list.length>2e6)fail('Journal invalide dans la sauvegarde.');for(const r of list)if(!Number.isSafeInteger(r?.seq)||r.seq<1||!text(r.at,40)||!text(r.action,60)||!text(r.kind,120)||!text(r.id,4000)||!text(r.actor,300)||!text(r.device,120))fail('Ligne de journal invalide dans la sauvegarde.');return list}
  const own=clean(data.audit||[]),seal=data.auditSeal,groups=new Map()
  let state='sans sceau'
  if(seal!==undefined){
    if(!Array.isArray(seal?.devices)||!Array.isArray(seal.lines)||!seal.devices.every(d=>typeof d==='string'&&d.length<=120))fail('Sceau du journal invalide dans la sauvegarde.')
    const rows=new Map(own.map(r=>[r.seq,r])),line=seal.lines.map(([seq,d])=>rows.has(seq)&&{...rows.get(seq),device:seal.devices[d]})
    for(const l of line)if(l)rows.get(l.seq).device=l.device??''
    state=line.length===own.length&&line.every(l=>l&&l.device!==undefined)&&digest(line)===seal.head?'chaîne d’origine intacte':'chaîne d’origine altérée'
  }
  if(own.length)groups.set('',{rows:own,state})
  for(const r of clean(data.auditPast||[])){if(typeof r.lot!=='string'||!/^[a-f0-9]{64}$/.test(r.lot))fail('Lot de journal invalide dans la sauvegarde.');if(!groups.has(r.lot))groups.set(r.lot,{rows:[],state:'lot déjà repris'});groups.get(r.lot).rows.push(r)}
  // Une ligne déjà présente ici, dans le journal ou dans un lot, n’est pas reprise deux fois.
  db.exec('CREATE TEMP TABLE IF NOT EXISTS audit_in(k INTEGER PRIMARY KEY,seq,at,action,kind,id,actor,device)')
  const put=db.prepare('INSERT INTO temp.audit_in(seq,at,action,kind,id,actor,device) VALUES(?,?,?,?,?,?,?)'),v=x=>x===undefined||x===null?null:String(x)
  let kept=0
  for(const {rows,state} of groups.values()){
    db.exec('DELETE FROM temp.audit_in');for(const r of rows)put.run(r.seq,v(r.at),v(r.action),v(r.kind),v(r.id),v(r.actor),String(r.device||''))
    const fresh=db.prepare(`SELECT ${LINE},device FROM temp.audit_in i WHERE NOT EXISTS(SELECT 1 FROM audit a WHERE ${sameLine('a','i')}) AND NOT EXISTS(SELECT 1 FROM audit_past p WHERE ${sameLine('p','i')}) ORDER BY k`).all()
    if(!fresh.length)continue
    const lot=digest(fresh),add=db.prepare('INSERT INTO audit_past VALUES(?,?,?,?,?,?,?,?,?)');fresh.forEach((r,n)=>add.run(lot,n,r.seq,r.at,r.action,r.kind,r.id,r.actor,r.device))
    db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('restore','audit',?,?)").run(fresh.length+' ligne(s) reprises · '+state+' · sha256:'+lot,actor||'Système');kept+=fresh.length
  }
  db.exec('DELETE FROM temp.audit_in')
  return kept
}
function pastLots(db){
  const lots=new Map();for(const r of db.prepare('SELECT lot,'+LINE+',device FROM audit_past ORDER BY lot,n').iterate()){if(!lots.has(r.lot))lots.set(r.lot,[]);lots.get(r.lot).push(r)}
  const marks=db.prepare("SELECT at,id FROM audit WHERE action='restore' AND kind='audit' ORDER BY seq").all(),out=[...lots].map(([lot,rows])=>{
    const mark=marks.find(m=>String(m.id).endsWith('sha256:'+lot)),times=rows.map(r=>r.at).filter(Boolean).sort()
    return {lot,count:rows.length,from:times[0]||null,to:times.at(-1)||null,restored:mark?.at||null,state:mark?String(mark.id).split(' · ')[1]:'sans ligne de reprise',ok:!!mark&&digest(rows)===lot}
  })
  // Un lot annoncé par le journal mais disparu de la base se voit aussi.
  for(const m of marks){const lot=/sha256:([a-f0-9]{64})$/.exec(m.id)?.[1];if(lot&&!lots.has(lot))out.push({lot,count:0,from:null,to:null,restored:m.at,state:'lot effacé',ok:false})}
  return out.sort((a,b)=>String(a.from).localeCompare(String(b.from)))
}
// Nouveau contrôle par un tiers, à partir du seul fichier exporté.
export function verifyExport(rows,start=START){
  let prev=start
  for(const r of rows){if(link(prev,r.seq,r.at,r.action,r.kind,r.id,r.actor,r.device)!==r.hash)return false;prev=r.hash}
  return true
}
