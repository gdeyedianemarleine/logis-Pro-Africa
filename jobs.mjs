// File de travaux persistante · une table SQLite par agence, sans serveur de messages.
// Un travail pris reçoit un bail : si le serveur s’arrête en route, il est repris après l’échéance, jamais perdu.
// Usage réel : suite des preuves d’antériorité et suppressions du stockage objet. Les avis sortants gardent leur file (land-open.mjs).
const LEASE=120000,TRIES=8

export function createJobs(db,{now=Date.now}={}){
  db.exec(`CREATE TABLE IF NOT EXISTS jobs(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT NOT NULL,ref TEXT NOT NULL,tries INTEGER NOT NULL DEFAULT 0,next INTEGER NOT NULL,
    lease INTEGER NOT NULL DEFAULT 0,state TEXT NOT NULL DEFAULT 'attente',note TEXT,created INTEGER NOT NULL,UNIQUE(kind,ref));`)
  // La même tâche demandée deux fois n’est inscrite qu’une fois.
  const add=(kind,ref,delay=0)=>db.prepare('INSERT INTO jobs(kind,ref,next,created) VALUES(?,?,?,?) ON CONFLICT(kind,ref) DO NOTHING').run(kind,String(ref),now()+delay,now()).changes===1
  const drop=(kind,ref)=>db.prepare('DELETE FROM jobs WHERE kind=? AND ref=?').run(kind,String(ref))
  // Prise atomique : deux processus ouverts sur la même base ne reçoivent jamais le même travail.
  const claim=kinds=>db.prepare(`UPDATE jobs SET lease=? WHERE id=(SELECT id FROM jobs WHERE state='attente' AND next<=? AND lease<=? AND kind IN (${kinds.map(()=>'?').join(',')}) ORDER BY next,id LIMIT 1) RETURNING *`).get(now()+LEASE,now(),now(),...kinds)
  let running=false
  // handlers[kind](ref) : renvoie {later:ms,note} pour patienter sans échec, lève une erreur pour un nouvel essai, sinon c’est fini.
  async function run(handlers,max=10){
    const kinds=Object.keys(handlers)
    if(running||!kinds.length)return 0
    running=true
    let done=0
    try{
      for(;done<max;done++){
        const job=claim(kinds);if(!job)break
        // Un bail expiré puis repris ailleurs : l’ancien exécutant ne touche plus au travail.
        const mine=' WHERE id=? AND lease=?',keys=[job.id,job.lease]
        try{
          const out=await handlers[job.kind](job.ref)
          if(out?.later)db.prepare('UPDATE jobs SET lease=0,tries=0,next=?,note=?'+mine).run(now()+out.later,String(out.note||'').slice(0,200),...keys)
          else db.prepare('DELETE FROM jobs'+mine).run(...keys)
        }catch(e){
          const tries=job.tries+1,note=String(e.message||e).slice(0,200)
          // Attente de 1, 4, 16 minutes… plafonnée à six heures, puis abandon visible.
          if(tries>=TRIES)db.prepare("UPDATE jobs SET lease=0,tries=?,state='abandon',note=?"+mine).run(tries,note,...keys)
          else db.prepare('UPDATE jobs SET lease=0,tries=?,next=?,note=?'+mine).run(tries,now()+Math.min(6*3600000,60000*4**(tries-1)),note,...keys)
        }
      }
    }finally{running=false}
    return done
  }
  const retry=id=>db.prepare("UPDATE jobs SET state='attente',tries=0,next=?,lease=0 WHERE id=? AND state='abandon'").run(now(),id).changes===1
  const list=()=>db.prepare('SELECT id,kind,ref,tries,next,state,note FROM jobs ORDER BY id DESC LIMIT 200').all()
  const counts=()=>Object.fromEntries(db.prepare('SELECT state,count(*) AS n FROM jobs GROUP BY state').all().map(r=>[r.state,r.n]))
  return {add,drop,run,retry,list,counts}
}
