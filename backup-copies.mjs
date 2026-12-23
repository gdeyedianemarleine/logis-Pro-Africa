// Second exemplaire des sauvegardes dans un stockage compatible S3, distinct de l’hébergeur de l’application, et essai de restauration.
// Chaque copie est chiffrée ici, relue puis comparée. L’essai recharge la dernière copie dans une base jetable en mémoire.
import {createHash} from 'node:crypto'
import {gunzipSync,gzipSync} from 'node:zlib'
import {objectStore,storageConfig} from './object-store.mjs'

const HOUR=3600000,DAY=24*HOUR,sha=v=>createHash('sha256').update(v).digest('hex')
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
// BACKUP_S3_* désigne un autre hébergeur ou une autre région ; sinon, le stockage des pièces sert aussi aux copies.
export function copyConfig(env=process.env){
  const own=Object.keys(env).some(k=>k.startsWith('BACKUP_S3_')&&env[k])
  const c=own?storageConfig({...Object.fromEntries(['ENDPOINT','BUCKET','REGION','ACCESS_KEY_ID','SECRET_ACCESS_KEY'].map(k=>['S3_'+k,env['BACKUP_S3_'+k]])),VAULT_KEY:env.VAULT_KEY}):storageConfig(env)
  return {...c,separate:own,reason:own&&c.reason?c.reason.replace(/\bS3_(?=[A-Z])/g,'BACKUP_S3_'):c.reason}
}
const nameOf=(agency,at)=>'agence-'+agency+'/sauvegardes/'+at.slice(0,19).replace(/:/g,'-')+'Z.lpb'
const timeOf=key=>{const m=/\/(\d{4}-\d\d-\d\dT)(\d\d)-(\d\d)-(\d\d)Z\.lpb$/.exec(key);return m?Date.parse(m[1]+m[2]+':'+m[3]+':'+m[4]+'Z'):NaN}
// Gardées : toutes celles de 48 heures, une par jour pendant 30 jours, une par mois pendant un an.
export function expired(keys,now=Date.now()){
  const seen=new Set(),out=[]
  for(const [key,t] of keys.map(k=>[k,timeOf(k)]).filter(x=>Number.isFinite(x[1])).sort((a,b)=>b[1]-a[1])){
    const age=now-t,iso=new Date(t).toISOString();if(age<2*DAY){seen.add(iso.slice(0,10));seen.add(iso.slice(0,7));continue}
    const slot=age<30*DAY?iso.slice(0,10):age<365*DAY?iso.slice(0,7):null
    if(slot&&!seen.has(slot)){seen.add(slot);seen.add(iso.slice(0,7))}else out.push(key)
  }
  return out
}

export function backupCopies(db,{agencyId,snapshot,rehearse,config=copyConfig(),store=config.ready?objectStore(config):null}){
  db.exec(`CREATE TABLE IF NOT EXISTS backup_copies(id INTEGER PRIMARY KEY AUTOINCREMENT,key TEXT NOT NULL,at TEXT NOT NULL,checked TEXT NOT NULL,size INTEGER NOT NULL,sha TEXT NOT NULL,mark TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS backup_drills(id INTEGER PRIMARY KEY AUTOINCREMENT,at TEXT NOT NULL,key TEXT NOT NULL,ok INTEGER NOT NULL,ms INTEGER NOT NULL,age INTEGER NOT NULL,report TEXT NOT NULL,actor TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS backup_trouble(id INTEGER PRIMARY KEY CHECK(id=1),at TEXT NOT NULL,text TEXT NOT NULL)`)
  const now=()=>new Date().toISOString(),need=()=>check(store,config.reason+' Demandez à l’administrateur du serveur.',503)
  const last=()=>db.prepare('SELECT * FROM backup_copies ORDER BY id DESC LIMIT 1').get(),lastDrill=()=>db.prepare('SELECT * FROM backup_drills ORDER BY id DESC LIMIT 1').get()
  const trouble=t=>t?db.prepare('INSERT INTO backup_trouble VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET at=excluded.at,text=excluded.text').run(now(),t.slice(0,300)):db.prepare('DELETE FROM backup_trouble').run()
  let running=false
  async function copy(){
    need();check(!running,'Une copie est déjà en cours.',409);running=true
    try{
      // checksum : empreinte des seules données. Sans changement, la copie précédente reste valable.
      const envelope=snapshot(),old=last()
      if(old?.mark===envelope.checksum){db.prepare('UPDATE backup_copies SET checked=? WHERE id=?').run(now(),old.id);trouble();return {...view(),same:true}}
      const bytes=gzipSync(Buffer.from(JSON.stringify(envelope))),at=now(),key=nameOf(agencyId,at)
      await store.putAt(key,bytes);check(sha(await store.get(key))===sha(bytes),'La copie relue est différente.',502)
      db.prepare('INSERT INTO backup_copies(key,at,checked,size,sha,mark) VALUES(?,?,?,?,?,?)').run(key,at,at,bytes.length,sha(bytes),envelope.checksum)
      db.prepare('DELETE FROM backup_copies WHERE id<=(SELECT max(id) FROM backup_copies)-500').run()
      trouble()
      // Le tri des anciennes copies ne fait jamais échouer la nouvelle.
      try{const all=await store.list('agence-'+agencyId+'/sauvegardes/');for(const k of expired(all).slice(0,50))await store.remove(k)}catch{}
      return view()
    }catch(e){trouble(e.message);throw e}finally{running=false}
  }
  // Essai réel : lecture distante, déchiffrement, contrôle, restauration dans une base neuve, comparaison des comptes.
  async function drill(actor){
    need();check(!running,'Une copie est en cours. Réessayez.',409);running=true
    const start=Date.now();let key='',report={},ok=false,age=0
    try{
      key=(await store.list('agence-'+agencyId+'/sauvegardes/')).filter(k=>Number.isFinite(timeOf(k))).sort().at(-1)||'';check(key,'Aucune copie dans le second stockage.',404)
      age=Math.round((start-timeOf(key))/60000)
      const envelope=JSON.parse(gunzipSync(await store.get(key),{maxOutputLength:512*1024*1024}).toString());report=await rehearse(envelope);ok=report.ok
    }catch(e){report={ok:false,error:e.message}}finally{running=false}
    db.prepare('INSERT INTO backup_drills(at,key,ok,ms,age,report,actor) VALUES(?,?,?,?,?,?,?)').run(now(),key,ok?1:0,Date.now()-start,age,JSON.stringify(report),actor)
    db.prepare('DELETE FROM backup_drills WHERE id<=(SELECT max(id) FROM backup_drills)-100').run()
    return view()
  }
  const view=()=>({ready:!!store,reason:config.reason||'',host:store?config.host:'',separate:config.separate,trouble:db.prepare('SELECT at,text FROM backup_trouble').get()||null,
    last:(({key,at,checked,size}={})=>key?{key,at,checked,size}:null)(last()),drills:db.prepare('SELECT at,ok,ms,age,report,actor FROM backup_drills ORDER BY id DESC LIMIT 12').all().map(d=>({...d,report:JSON.parse(d.report)}))})
  // Serveur permanent : une copie par heure si les données ont changé, un essai par semaine.
  async function tick(){
    if(!store||running)return
    const l=last(),t=db.prepare('SELECT at FROM backup_trouble').get()
    if((!l||Date.now()-Date.parse(l.checked)>=55*60000)&&(!t||Date.now()-Date.parse(t.at)>=10*60000))await copy()
    const d=lastDrill();if(last()&&(!d||Date.now()-Date.parse(d.at)>=(d.ok?7*DAY:DAY)))await drill('Essai automatique')
  }
  return {copy,drill,view,tick,ready:!!store}
}
