// Mesures au format texte Prometheus 0.0.4 · nombres seulement : ni nom, ni identifiant, ni adresse, ni numéro d’agence.
// Le registre vit dans le processus. Sur un hébergement sans serveur, chaque instance a ses propres compteurs, remis à zéro à son arrêt.
import {monitorEventLoopDelay} from 'node:perf_hooks'

const BUCKETS=[.005,.01,.025,.05,.1,.25,.5,1,2.5,5,10]
const ROUTES=new Set('fichiers state events auth admin open portal v1 ogc land-rows land-files land-exports geo-vault geo560 backup cron scanner health metrics webhook payments contacts lots public-page verify-document verify-receipt'.split(' '))
const VERBS=new Set(['GET','POST','PUT','PATCH','DELETE','OPTIONS','HEAD'])
const counts=new Map(),times=new Map(),began=Date.now()
let delay=null

export function route(pathname,status){
  if(!pathname.startsWith('/api/'))return 'fichiers'
  if(/^\/api\/v1\/ogc(\/|$)/.test(pathname))return 'ogc'
  const name=pathname.split('/')[2]
  // Une adresse inventée ne crée pas de série : seule une route qui a répondu correctement est retenue.
  if(ROUTES.has(name))return name
  if(status<400&&ROUTES.size<120&&/^[A-Za-z][A-Za-z0-9-]{1,30}$/.test(name)){ROUTES.add(name);return name}
  return 'autre'
}
export function record({method,pathname,status,seconds}){
  const r=route(pathname,status),key=[VERBS.has(method)?method:'AUTRE',r,Math.floor(status/100)+'xx'].join('|')
  counts.set(key,(counts.get(key)||0)+1)
  if(r==='events')return
  let t=times.get(r);if(!t)times.set(r,t={sum:0,n:0,cells:BUCKETS.map(()=>0)})
  t.sum+=seconds;t.n++;const i=BUCKETS.findIndex(b=>seconds<=b);if(i>=0)t.cells[i]++
}
export function watchLoop(){if(!delay){delay=monitorEventLoopDelay({resolution:20});delay.enable()}}

// gauges : [nom, aide, [[étiquettes, valeur], …]]
export function render(gauges=[]){
  const out=[],num=v=>Number.isFinite(v)?String(v):'NaN',label=o=>{const e=Object.entries(o||{});return e.length?'{'+e.map(([k,v])=>k+'="'+String(v).replace(/[\\"\n]/g,'_')+'"').join(',')+'}':''}
  const head=(name,type,help)=>out.push('# HELP '+name+' '+help,'# TYPE '+name+' '+type)
  head('logis_http_requetes_total','counter','Demandes traitées par cette instance.')
  for(const [k,n] of [...counts].sort()){const [methode,route,statut]=k.split('|');out.push('logis_http_requetes_total'+label({methode,route,statut})+' '+n)}
  head('logis_http_duree_secondes','histogram','Temps de réponse mesuré dans le serveur.')
  for(const [route,t] of [...times].sort((a,b)=>a[0]<b[0]?-1:1)){
    let n=0;BUCKETS.forEach((b,i)=>{n+=t.cells[i];out.push('logis_http_duree_secondes_bucket'+label({route,le:b})+' '+n)})
    out.push('logis_http_duree_secondes_bucket'+label({route,le:'+Inf'})+' '+t.n,'logis_http_duree_secondes_sum'+label({route})+' '+num(t.sum),'logis_http_duree_secondes_count'+label({route})+' '+t.n)
  }
  const m=process.memoryUsage(),all=[...gauges,
    ['logis_memoire_octets','Mémoire du processus.',[[{type:'residente'},m.rss],[{type:'tas_utilise'},m.heapUsed],[{type:'externe'},m.external]]],
    ['logis_demarrage_secondes','Heure de démarrage de cette instance, en temps Unix.',[[{},Math.round(began/1000)]]],
    ...(delay?[['logis_boucle_retard_secondes','Retard de la boucle Node.js depuis la dernière lecture.',[[{rang:'0.5'},delay.percentile(50)/1e9],[{rang:'0.99'},delay.percentile(99)/1e9]]]]:[])]
  for(const [name,help,rows] of all){head(name,'gauge',help);for(const [l,v] of rows)out.push(name+label(l)+' '+num(v))}
  delay?.reset()
  return out.join('\n')+'\n'
}
