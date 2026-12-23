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
  return {verify,holds,list,head}
}
// Nouveau contrôle par un tiers, à partir du seul fichier exporté.
export function verifyExport(rows,start=START){
  let prev=start
  for(const r of rows){if(link(prev,r.seq,r.at,r.action,r.kind,r.id,r.actor,r.device)!==r.hash)return false;prev=r.hash}
  return true
}
