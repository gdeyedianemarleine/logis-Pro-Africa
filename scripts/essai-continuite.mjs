// Essais de continuité sur CETTE machine, dans un dossier temporaire effacé à la fin. Aucun serveur réel n’est touché.
//   node scripts/essai-continuite.mjs reprise                       copie de démonstration créée pour l’essai
//   node scripts/essai-continuite.mjs reprise sauvegarde.json       copie en clair exportée depuis l’écran « Sauvegardes »
//   node scripts/essai-continuite.mjs reprise stockage 1            dernière copie de l’agence 1 dans le second stockage (lecture seule)
//   node scripts/essai-continuite.mjs interruption [essais=5]       arrêt puis redémarrage, appels en continu
// Variables pour « stockage » : BACKUP_S3_* (ou S3_*) et VAULT_KEY. La même VAULT_KEY permet de contrôler le coffre du cabinet.
// Le serveur d’essai écoute sur 127.0.0.1, en préproduction, et toute sortie réseau lui est coupée : aucun client n’est contacté.
// Les durées valent pour cette machine et ce volume. Elles ne mesurent pas la production.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,rmSync,statSync} from 'node:fs'
import {createServer} from 'node:net'
import {cpus,tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {gunzipSync} from 'node:zlib'

const root=fileURLToPath(new URL('..',import.meta.url)),wait=ms=>new Promise(r=>setTimeout(r,ms))
const CUT=`import net from 'node:net';const go=net.Socket.prototype.connect;net.Socket.prototype.connect=function(...a){const o=Array.isArray(a[0])?a[0][0]:a[0];const h=typeof o==='object'?o.path?'127.0.0.1':o.host||'localhost':typeof a[1]==='string'?a[1]:'localhost';if(/^(127\\.0\\.0\\.1|localhost|::1)$/.test(h))return go.apply(this,a);process.nextTick(()=>this.destroy(Error('Sortie réseau coupée pour cet essai')));return this}`
const freePort=async()=>{const p=createServer().listen(0,'127.0.0.1');await once(p,'listening');const n=p.address().port;p.close();await once(p,'close');return n}
// Seul l’environnement utile passe au serveur d’essai : ni accès au stockage, ni clés de paiement ou de messagerie.
async function launch(dir,port){
  const child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(CUT),'server.mjs'],{cwd:root,env:{PATH:process.env.PATH,NODE_NO_WARNINGS:'1',APP_STAGE:'preproduction',HOST:'127.0.0.1',PORT:String(port),DB_PATH:join(dir,'base.sqlite'),...(process.env.VAULT_KEY?{VAULT_KEY:process.env.VAULT_KEY}:{}),...(process.env.SystemRoot?{SystemRoot:process.env.SystemRoot}:{})},stdio:['ignore','pipe','inherit']})
  // Un démarrage raté ne laisse aucun serveur derrière lui.
  try{await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Le serveur d’essai ne démarre pas.')}),new Promise((_,no)=>setTimeout(()=>no(Error('Démarrage de plus de 60 secondes.')),60000).unref())])}catch(e){child.kill('SIGKILL');throw e}
  child.stdout.resume();return child
}
const halt=async child=>{if(!child||child.exitCode!==null||child.signalCode)return;const gone=once(child,'exit');child.kill();await Promise.race([gone,wait(5000).then(()=>child.kill('SIGKILL'))])}
function client(port){
  let cookie=''
  return async(path,data)=>{const r=await fetch('http://127.0.0.1:'+port+'/api/'+path,{method:data?'POST':'GET',headers:{cookie,...(data?{'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()}:{})},body:data&&JSON.stringify(data)}),c=r.headers.get('set-cookie');if(c)cookie=c.split(';')[0];const out=await r.json().catch(()=>({}));if(!r.ok)throw Error(path+' : '+r.status+' '+(out.error||''));return out}
}
const lead=async port=>{const call=client(port);await call('auth/login',{login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026',space:'land'});return call}
const steady=v=>v&&typeof v==='object'?Array.isArray(v)?v.map(steady):Object.fromEntries(Object.keys(v).sort().map(k=>[k,steady(v[k])])):v,same=(a,b)=>JSON.stringify(steady(a))===JSON.stringify(steady(b)),size=v=>Array.isArray(v)?v.length:v&&typeof v==='object'?Object.keys(v).length:1

// Comparaison fiche par fiche, puis partie par partie, entre la copie et la base restaurée puis redémarrée.
export function compare(source,after){
  const gaps=[],kinds=new Set([...Object.keys(source.data.records),...Object.keys(after.data.records)]);let rows=0
  for(const kind of kinds){
    const a=new Map((source.data.records[kind]||[]).map(r=>[r.id,r])),b=new Map((after.data.records[kind]||[]).map(r=>[r.id,r]));rows+=a.size
    const lost=[...a.keys()].filter(id=>!b.has(id)).length,extra=[...b.keys()].filter(id=>!a.has(id)).length,changed=[...a].filter(([id,r])=>b.has(id)&&!same(r,b.get(id))).length
    if(lost||extra||changed)gaps.push({partie:kind,absentes:lost,enTrop:extra,differentes:changed})
  }
  const apart=new Set(['records','audit','auditSeal','auditPast']);let parts=0
  for(const k of new Set([...Object.keys(source.data),...Object.keys(after.data)]))if(!apart.has(k)){parts++;if(!same(source.data[k]??null,after.data[k]??null))gaps.push({partie:k,attendu:size(source.data[k]??[]),trouve:size(after.data[k]??[])})}
  // La base restaurée a son propre journal : chaque ligne d’origine doit s’y trouver, ou dans les lots repris.
  const line=r=>JSON.stringify([r.seq,r.at,r.action,r.kind,r.id===null?null:String(r.id),r.actor]),trail=d=>[...d.audit||[],...d.auditPast||[]].map(line),found=new Set(trail(after.data)),missing=trail(source.data).filter(l=>!found.has(l)).length
  if(missing)gaps.push({partie:'journal',absentes:missing})
  return {fiches:rows,parties:parts,ecarts:gaps,journal:source.data.audit?.length||0}
}
async function sample(dir){
  const port=await freePort(),child=await launch(dir,port)
  try{
    const call=await lead(port);for(let i=0;i<500;i+=100)await call('land-rows',{ops:Array.from({length:100},(_,k)=>({op:'add',sheet:'parcelles',cells:{designation:'Continuité '+(i+k),commune:'Cocody'}}))})
    return await call('backup/export')
  }finally{await halt(child)}
}
async function fetchLast(agency){
  if(!/^\d{1,9}$/.test(agency||''))throw Error('Indiquez le numéro de l’agence.')
  const {copyConfig}=await import('../backup-copies.mjs'),{objectStore}=await import('../object-store.mjs'),config=copyConfig();if(!config.ready)throw Error(config.reason)
  const store=objectStore(config),key=(await store.list('agence-'+agency+'/sauvegardes/')).filter(k=>k.endsWith('.lpb')).sort().at(-1);if(!key)throw Error('Aucune copie trouvée.')
  return {envelope:JSON.parse(gunzipSync(await store.get(key),{maxOutputLength:512*1024*1024}).toString()),key}
}
export async function recover(from,agency){
  const dir=mkdtempSync(join(tmpdir(),'reprise-')),times={},mark=async(k,fn)=>{const s=performance.now();try{return await fn()}finally{times[k]=Math.round(performance.now()-s)}};let child
  try{
    // La copie de démonstration est préparée hors chronomètre, dans une autre base.
    let key=from||'démonstration',made;if(!from){const other=mkdtempSync(join(tmpdir(),'reprise-source-'));try{made=JSON.stringify(await sample(other))}finally{rmSync(other,{recursive:true,force:true})}}
    const source=await mark('lecture',async()=>{if(from==='stockage'){const r=await fetchLast(agency);key=r.key;return r.envelope}return JSON.parse(made??readFileSync(from,'utf8'))})
    if(!source?.data?.records)throw Error('Copie chiffrée par une phrase, ou fichier d’un autre type. Exportez-la en clair pour cet essai.')
    // La base neuve est celle de l’agence 1 : une copie d’une autre agence est refusée par l’application elle-même.
    if(String(source.agencyId)!=='1')throw Error('Cet essai restaure l’agence n° 1. Pour l’agence n° '+source.agencyId+', utilisez « Essayer la restauration » dans l’écran Sauvegardes.')
    const port=await freePort();child=await mark('demarrage',()=>launch(dir,port))
    const call=await lead(port),done=await mark('restauration',()=>call('backup/restore',{snapshot:source,mode:'replace'}));if(!done.ok)throw Error('Restauration refusée.')
    // Un redémarrage prouve que les données sont sur le disque, pas seulement en mémoire.
    const again=await mark('redemarrage',async()=>{await halt(child);child=await launch(dir,port);const c=await lead(port);await c('state?photos=0');return c})
    const report=await mark('comparaison',async()=>compare(source,await again('backup/export'))),watch=await again('land-vault',{action:'watch'}).catch(e=>({faults:[{text:e.message}]}))
    const age=Number.isFinite(Date.parse(source.exportedAt))?Math.max(0,Math.round((Date.now()-Date.parse(source.exportedAt))/60000)):null
    return {ok:!report.ecarts.length&&!(watch.faults||[]).length,copie:key,ageMinutes:age,...report,alterations:(watch.faults||[]).map(f=>f.text),durees:times,total:times.lecture+times.demarrage+times.restauration+times.redemarrage,octets:['','-wal'].reduce((n,x)=>n+(statSync(join(dir,'base.sqlite'+x),{throwIfNoEntry:false})?.size||0),0)}
  }finally{await halt(child);rmSync(dir,{recursive:true,force:true})}
}
export async function interruption(tries=5){
  const dir=mkdtempSync(join(tmpdir(),'interruption-')),port=await freePort(),gaps=[];let child,stop=false,last=0,errors=0,calls=0,open=null
  try{
    child=await launch(dir,port);const call=await lead(port),saved=[]
    // Un lecteur toutes les 5 ms environ, et une écriture à la fois. Seule une écriture confirmée est comptée.
    const reader=(async()=>{while(!stop){calls++;try{const r=await fetch('http://127.0.0.1:'+port+'/api/health',{signal:AbortSignal.timeout(2000)});await r.text();if(!r.ok)throw Error();const t=performance.now();if(open!==null){gaps.push(Math.round(t-open));open=null}last=t}catch{errors++;open??=last}await wait(5)}})()
    const writer=(async()=>{for(let i=0;!stop;i++){try{const r=await call('land-rows',{ops:[{op:'add',sheet:'parcelles',cells:{designation:'Écriture '+i}}]});saved.push(r.rows[0].id)}catch{}await wait(20)}})()
    await wait(300);for(let i=0;i<tries;i++){await halt(child);child=await launch(dir,port);const seen=gaps.length+(open!==null?1:0);const until=performance.now()+3000;while((gaps.length<seen||open!==null)&&performance.now()<until)await wait(10);await wait(400)}
    stop=true;await Promise.all([reader,writer])
    const kept=new Set((await (await lead(port))('land-rows')).map(r=>r.id)),sorted=[...gaps].sort((a,b)=>a-b)
    return {ok:gaps.length>=tries&&saved.every(id=>kept.has(id)),essais:tries,coupures:gaps,mediane:sorted[Math.floor(sorted.length/2)]??null,maximum:sorted.at(-1)??null,appels:calls,refus:errors,ecritures:saved.length,perdues:saved.filter(id=>!kept.has(id)).length}
  }finally{stop=true;await halt(child);rmSync(dir,{recursive:true,force:true})}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [what,a,b]=process.argv.slice(2),place=`Node ${process.version} · ${cpus().length} cœurs · mesure sur cette machine, pas en production`
  try{
    if(what==='reprise'){
      const r=await recover(a,b),s=n=>(n/1000).toFixed(2)+' s';console.log(place)
      console.log(`Copie : ${r.copie}${r.ageMinutes===null?'':' · âge '+r.ageMinutes+' min'} · ${r.fiches} fiches · base ${(r.octets/1048576).toFixed(1)} Mo`)
      console.log(`Lecture ${s(r.durees.lecture)} · démarrage ${s(r.durees.demarrage)} · restauration ${s(r.durees.restauration)} · redémarrage et premier écran ${s(r.durees.redemarrage)} · total ${s(r.total)}`)
      console.log(r.ecarts.length?'Écarts :\n'+r.ecarts.map(e=>'  '+JSON.stringify(e)).join('\n'):`Aucun écart sur ${r.fiches} fiches et ${r.parties} autres parties.`)
      if(r.alterations.length)console.log('Documents à contrôler :\n'+r.alterations.map(t=>'  '+t).join('\n'))
      console.log(`Non remis en base : ${r.journal} lignes de journal, gardées dans la copie. Les comptes ont leur propre copie (scripts/restaurer-copie.mjs comptes).`);if(!r.ok)process.exitCode=1
    }else if(what==='interruption'){
      const n=Math.min(50,Math.max(1,Number(a)||5)),r=await interruption(n);console.log(place)
      console.log(`${r.essais} redémarrages · sans réponse : médiane ${r.mediane} ms, maximum ${r.maximum} ms (${r.coupures.join(', ')})`);console.log(`${r.ecritures} écritures confirmées, ${r.perdues} perdue(s) · ${r.refus} appels sans réponse sur ${r.appels}`);if(!r.ok)process.exitCode=1
    }else{console.error('Usage : reprise [sauvegarde.json | stockage <agence>] | interruption [essais]');process.exitCode=2}
  }catch(e){console.error(e.message);process.exitCode=1}
}
