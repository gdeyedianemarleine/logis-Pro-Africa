// Surveillance des documents · chaque jour, et à la demande : fichiers partagés, documents signés, horodatages, coffre et pièces distantes.
// Une altération est écrite une seule fois dans le registre des alertes, avec l’élément concerné.
import {createHash} from 'node:crypto'
export function docWatch(db,{open,stamps,vault,files,warn}){
  db.exec('CREATE TABLE IF NOT EXISTS doc_faults(key TEXT PRIMARY KEY,text TEXT NOT NULL,at TEXT NOT NULL);CREATE TABLE IF NOT EXISTS doc_watch(id INTEGER PRIMARY KEY CHECK(id=1),day TEXT NOT NULL,at TEXT NOT NULL,count INTEGER NOT NULL,last INTEGER NOT NULL,skipped INTEGER NOT NULL)')
  const now=()=>new Date().toISOString(),state=()=>db.prepare('SELECT * FROM doc_watch').get()
  let running=false
  async function run(batch=5){
    if(running)return view();running=true
    try{
      const faults=[];let count=0,skipped=0,last=state()?.last||0
      for(const part of [open.integrity(),stamps.integrity(),vault.integrity()]){count+=part.count;faults.push(...part.faults)}
      // Les pièces distantes sont relues par petits lots, à tour de rôle, pour limiter le trafic.
      if(files.ready){
        let rows=files.next(last,batch);if(!rows.length&&last)rows=files.next(last=0,batch)
        for(const f of rows){last=f.id;try{const b=await files.raw(f);count++;if(b.length!==f.size||createHash('sha256').update(b).digest('hex')!==f.sha)throw Object.assign(Error('altérée'),{fault:true})}
          catch(e){if(e.fault||[404,409,422].includes(e.status))faults.push({key:'land_files:'+f.id,text:'Pièce volumineuse altérée ou absente : '+f.name});else skipped++}}
      }
      const seen=new Set(faults.map(f=>f.key))
      for(const r of db.prepare('SELECT key FROM doc_faults').all())if(!seen.has(r.key)&&!r.key.startsWith('land_files:'))db.prepare('DELETE FROM doc_faults WHERE key=?').run(r.key)
      for(const f of faults)if(db.prepare('INSERT INTO doc_faults VALUES(?,?,?) ON CONFLICT(key) DO NOTHING').run(f.key,f.text,now()).changes)warn('Document altéré · '+f.text,'Contrôle automatique des empreintes. Comparez avec une sauvegarde avant toute remise.')
      db.prepare('INSERT INTO doc_watch VALUES(1,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET day=excluded.day,at=excluded.at,count=excluded.count,last=excluded.last,skipped=excluded.skipped').run(now().slice(0,10),now(),count,last,skipped)
      return view()
    }finally{running=false}
  }
  const view=()=>{const s=state();return s?{at:s.at,count:s.count,skipped:s.skipped,faults:db.prepare('SELECT text,at FROM doc_faults ORDER BY at DESC LIMIT 50').all()}:null}
  const daily=()=>state()?.day===now().slice(0,10)?Promise.resolve():run()
  return {run,view,daily}
}
