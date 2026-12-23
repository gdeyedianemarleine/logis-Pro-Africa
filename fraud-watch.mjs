// Signaux internes appris · changements de prix et suppressions inhabituels, comparés aux habitudes de l’agence.
// Un signal n’est pas une preuve : la direction l’examine, puis son avis mesure la fiabilité du calcul.
const FIELDS={factures:['ht','remise','debours'],ventes:['prix','apport'],parcelles:['prix'],tarifs:['forfait','m2','hectare','lot','borne','minimum'],lots:['price']}
const NEED=20,LIMIT=3.5
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const median=l=>{const v=[...l].sort((a,b)=>a-b),n=v.length;return n%2?v[(n-1)/2]:(v[n/2-1]+v[n/2])/2}
// Écart robuste : la médiane et l’écart absolu médian ne sont pas tirés par quelques valeurs extrêmes.
const spread=(l,floor)=>{const m=median(l);return {m,s:Math.max(floor,1.4826*median(l.map(v=>Math.abs(v-m))))}}
export function openMoves(db){
  db.exec(`CREATE TABLE IF NOT EXISTS value_moves(seq INTEGER PRIMARY KEY AUTOINCREMENT,at TEXT NOT NULL,actor TEXT NOT NULL,sheet TEXT NOT NULL,ref INTEGER NOT NULL,field TEXT NOT NULL,before REAL NOT NULL,after REAL NOT NULL);
    CREATE TABLE IF NOT EXISTS value_reviews(key TEXT PRIMARY KEY,verdict TEXT NOT NULL,actor TEXT NOT NULL,at TEXT NOT NULL)`)
}
// Appelé dans la même transaction que l’écriture de la fiche.
export function noteMove(db,kind,old,row,actor){
  if(!old||!row||!['landRows','lots'].includes(kind))return
  const sheet=kind==='lots'?'lots':row.sheet,a=kind==='lots'?old:old.cells,b=kind==='lots'?row:row.cells
  for(const f of FIELDS[sheet]||[]){const x=a?.[f],y=b?.[f]??0;if(typeof x!=='number'||!x||typeof y!=='number'||x===y)continue
    db.prepare('INSERT INTO value_moves(at,actor,sheet,ref,field,before,after) VALUES(?,?,?,?,?,?,?)').run(new Date().toISOString(),String(actor),sheet,row.id,f,x,y)}
}
export function fraudWatch(db){
  const kinds="('landRows','lots','developments','contacts','landFiles')"
  function review(now=Date.now()){
    const since=new Date(now-365*86400000).toISOString(),seen=new Map(db.prepare('SELECT key,verdict,actor,at FROM value_reviews').all().map(r=>[r.key,r]))
    const moves=db.prepare('SELECT * FROM value_moves WHERE at>=? ORDER BY seq').all(since),out=[],groups=new Map()
    // Les remises sont des pourcentages : on compare des points. Les montants se comparent en rapport.
    const size=m=>m.field==='remise'?m.after-m.before:Math.log(Math.max(1,m.after)/m.before)
    for(const m of moves){const k=m.field==='remise'?'remise':'montant';if(!groups.has(k))groups.set(k,[]);groups.get(k).push(m)}
    const prices=[...groups].map(([name,list])=>{
      if(list.length<NEED)return {name,count:list.length,need:NEED,ready:false}
      const {m,s}=spread(list.map(size),name==='remise'?1:.02);let flagged=0
      for(const x of list){const z=(size(x)-m)/s;if(Math.abs(z)<=LIMIT)continue;flagged++;out.push({key:'prix:'+x.seq,type:'Prix modifié',at:x.at,actor:x.actor,sheet:x.sheet,ref:x.ref,field:x.field,before:x.before,after:x.after,score:Math.round(Math.abs(z)*10)/10,usual:name==='remise'?m:(Math.exp(m)-1)*100})}
      return {name,count:list.length,need:NEED,ready:true,flagged}
    })
    // Suppressions par personne et par jour travaillé.
    const days=db.prepare(`SELECT substr(at,1,10) AS day,actor,sum(action='delete') AS gone FROM audit WHERE kind IN ${kinds} AND action IN('create','update','delete') AND at>=? GROUP BY day,actor`).all(since)
    let deletions={count:days.length,need:NEED,ready:false}
    if(days.length>=NEED){
      const {m,s}=spread(days.map(d=>d.gone),1);let flagged=0
      for(const d of days){const z=(d.gone-m)/s;if(z<=LIMIT||d.gone<5)continue;flagged++;out.push({key:'suppr:'+d.day+':'+d.actor,type:'Suppressions en nombre',at:d.day,actor:d.actor,gone:d.gone,usual:m,score:Math.round(z*10)/10})}
      deletions={count:days.length,need:NEED,ready:true,flagged}
    }
    for(const s of out)Object.assign(s,{review:seen.get(s.key)||null})
    const judged=[...seen.values()],right=judged.filter(r=>r.verdict==='fonde').length
    return {signals:out.sort((a,b)=>b.at.localeCompare(a.at)||b.score-a.score).slice(0,200),prices,deletions,judged:judged.length,right}
  }
  function judge({key,verdict},user){
    check(['fonde','normal'].includes(verdict),'Avis attendu : fondé ou normal.');check(review().signals.some(s=>s.key===key),'Signal introuvable.',404)
    db.prepare('INSERT INTO value_reviews VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET verdict=excluded.verdict,actor=excluded.actor,at=excluded.at').run(key,verdict,user.login,new Date().toISOString());return review()
  }
  return {review,judge}
}
const has=db=>db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='value_moves'").get()
export function attachMoves(db,data){if(!has(db))return;const moves=db.prepare('SELECT seq,at,actor,sheet,ref,field,before,after FROM value_moves ORDER BY seq').all(),reviews=db.prepare('SELECT * FROM value_reviews').all();if(moves.length)data.valueMoves={moves,reviews}}
export function restoreMoves(db,saved){
  if(!has(db)||!saved)return
  check(Array.isArray(saved.moves)&&Array.isArray(saved.reviews)&&saved.moves.length<=500000,'Historique des prix invalide.');db.exec('DELETE FROM value_moves;DELETE FROM value_reviews')
  const a=db.prepare('INSERT INTO value_moves VALUES(?,?,?,?,?,?,?,?)'),b=db.prepare('INSERT INTO value_reviews VALUES(?,?,?,?)')
  for(const m of saved.moves){check(Number.isSafeInteger(m.seq)&&FIELDS[m.sheet]?.includes(m.field)&&[m.before,m.after].every(Number.isFinite)&&Number.isSafeInteger(m.ref)&&[m.at,m.actor].every(v=>typeof v==='string'),'Historique des prix invalide.');a.run(m.seq,m.at,m.actor,m.sheet,m.ref,m.field,m.before,m.after)}
  for(const r of saved.reviews){check(['fonde','normal'].includes(r.verdict)&&[r.key,r.actor,r.at].every(v=>typeof v==='string'),'Avis sur un signal invalide.');b.run(r.key,r.verdict,r.actor,r.at)}
}
