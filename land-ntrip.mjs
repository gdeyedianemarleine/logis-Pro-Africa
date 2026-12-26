// Corrections RTK par Internet · relais entre une station (« caster » NTRIP) et le navigateur, qui les écrit dans le récepteur.
// Un navigateur ne peut pas ouvrir lui-même cette liaison. Protocole NTRIP 1.0, lu aussi par les stations 2.0.
// Rien n’est enregistré : ni l’adresse, ni l’identifiant, ni les corrections. Une adresse privée est refusée.
import {connect as plain,isIP} from 'node:net'
import {connect as secure} from 'node:tls'
import {resolveHost} from './outbound.mjs'

function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const word=(v,max)=>typeof v==='string'&&v.length<=max&&!/[\p{Cc}]/u.test(v)
const GGA=/^\$G[A-Z]GGA,[0-9A-Z.,-]{20,90}\*[0-9A-F]{2}$/
export function readTarget(d){
  const host=String(d?.host||'').trim().toLowerCase(),port=Number(d?.port),mount=String(d?.mount||'').trim().replace(/^\//,'')
  check(/^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?$/.test(host),'Adresse de la station invalide. Exemple : rtk.exemple.org.')
  check(Number.isInteger(port)&&(port===80||port===443||port>=1024&&port<=65535),'Port invalide. Le port habituel est 2101.')
  check(/^[A-Za-z0-9._~+-]{0,100}$/.test(mount),'Point de montage invalide.')
  check(word(d.user??'',200)&&!String(d.user??'').includes(':')&&word(d.password??'',200),'Identifiant ou mot de passe invalide.')
  check(d.gga===undefined||typeof d.gga==='string'&&GGA.test(d.gga),'Position envoyée à la station invalide.')
  return {host,port,tls:!!d.tls,mount,user:d.user||'',password:d.password||'',gga:d.gga||''}
}
// Liste publiée par la station : seules les lignes STR décrivent un point de montage.
export function sourceTable(text){
  return text.split(/\r?\n/).filter(l=>l.startsWith('STR;')).slice(0,5000).map(l=>{
    const f=l.split(';'),n=v=>v===undefined||v.trim()===''||!Number.isFinite(Number(v))?null:Number(v),lon=n(f[10])
    return {mount:String(f[1]).slice(0,100),city:String(f[2]||'').slice(0,80),format:String(f[3]||'').slice(0,40),details:String(f[4]||'').slice(0,200),nav:String(f[6]||'').slice(0,60),country:String(f[8]||'').slice(0,3),lat:n(f[9]),lon:lon!==null&&lon>180?lon-360:lon,nmea:f[11]==='1',auth:!['','N'].includes(f[15]||''),fee:f[16]==='Y'}
  })
}
const REFUSED={401:'La station refuse l’identifiant ou le mot de passe.',403:'La station refuse l’accès à ce compte.',404:'Ce point de montage n’existe pas sur la station.'}
export async function openNtrip(target,{timeout=12000,silence=30000}={}){
  const {host,port,tls,mount,user,password,gga}=target,at=await resolveHost(host,port)
  const socket=(tls?secure:plain)({host:at.address,port,...(tls?{servername:isIP(host)?undefined:host}:{})})
  const lines=['GET /'+mount+' HTTP/1.0','Host: '+host+':'+port,'User-Agent: NTRIP Client/1.0','Accept: */*',...(user?['Authorization: Basic '+Buffer.from(user+':'+password).toString('base64')]:[]),'Connection: close']
  return new Promise((ok,no)=>{
    let head=Buffer.alloc(0),open=false
    const fail=(message,status=502)=>{clearTimeout(timer);socket.destroy();no(Object.assign(Error(message),{status}))}
    const timer=setTimeout(()=>fail('La station ne répond pas. Vérifiez l’adresse et le port.',504),timeout)
    socket.once(tls?'secureConnect':'connect',()=>socket.write(lines.join('\r\n')+'\r\n\r\n'))
    socket.on('error',()=>{if(!open)fail(tls?'Connexion sécurisée impossible avec cette station.':'Connexion impossible avec cette station.')})
    socket.on('close',()=>{if(!open)fail('La station a fermé la connexion sans répondre.')})
    const read=chunk=>{
      head=Buffer.concat([head,chunk])
      if(head.length>4*1024*1024)return fail('Réponse de la station trop longue.')
      const text=head.toString('latin1'),first=text.slice(0,text.indexOf('\r\n')<0?text.length:text.indexOf('\r\n')),line=/^(ICY|SOURCETABLE|HTTP\/1\.[01]) (\d{3})/.exec(first)
      if(text.indexOf('\r\n')<0){if(head.length>400)fail('Cette adresse ne répond pas comme une station NTRIP.');return}
      if(!line){fail(/^ERROR/i.test(first)?/password|auth/i.test(first)?REFUSED[401]:'La station refuse la demande.':'Cette adresse ne répond pas comme une station NTRIP.',422);return}
      const code=Number(line[2]);if(code!==200)return fail(REFUSED[code]||'La station répond par une erreur ('+code+').',REFUSED[code]?422:502)
      const end=text.indexOf('\r\n\r\n'),body=end<0?null:text.slice(0,end).toLowerCase()
      if(line[1]!=='ICY'&&end<0)return
      const table=line[1]==='SOURCETABLE'||line[1]!=='ICY'&&body.includes('gnss/sourcetable')
      if(table){
        if(!/\r?\nENDSOURCETABLE/.test(text)&&!socket.readableEnded)return
        clearTimeout(timer);open=true;socket.destroy()
        // Un point de montage inconnu renvoie la liste au lieu des corrections.
        return ok({table:sourceTable(text),missing:!!mount})
      }
      if(line[1]!=='ICY')if(!body.includes('gnss/data')&&!body.includes('octet-stream'))return fail('Cette adresse ne répond pas comme une station NTRIP.')
      clearTimeout(timer);open=true;socket.off('data',read);socket.pause()
      // « ICY 200 OK » est suivi d’une ligne vide chez certaines stations, directement des données chez d’autres.
      const start=line[1]==='ICY'&&(end<0||end>first.length)?first.length+2:end+4,rest=head.subarray(start)
      let beat
      if(gga){const say=()=>{if(socket.writable)socket.write(gga+'\r\n')};say();beat=setInterval(say,10000);beat.unref?.()}
      socket.setTimeout(silence,()=>socket.destroy());socket.once('close',()=>clearInterval(beat))
      ok({socket,first:rest})
    }
    socket.on('data',read)
    socket.on('end',()=>{if(!open&&/^(SOURCETABLE|HTTP)/.test(head.toString('latin1',0,20)))setImmediate(()=>{if(!open)read(Buffer.alloc(0))})})
  })
}
// Une liaison par compte ; la nouvelle remplace l’ancienne. Coupée dès que la session n’est plus valable.
const LIMIT=200
export function ntripRelay(){
  const live=new Map()
  return {
    get count(){return live.size},
    async handle(res,user,data,alive){
      const target=readTarget(data),key=user.agencyId+':'+user.id
      check(live.has(key)||live.size<LIMIT,'Trop de liaisons ouvertes. Réessayez plus tard.',503)
      let gone=false;res.once('close',()=>{gone=true})
      const link=await openNtrip(target)
      if(link.table)return {json:{stations:link.table,missing:link.missing}}
      if(gone){link.socket.destroy();return null}
      live.get(key)?.();const {socket,first}=link
      const stop=()=>{clearInterval(guard);socket.destroy();if(!res.writableEnded)res.end();if(live.get(key)===stop)live.delete(key)}
      const guard=setInterval(()=>{let ok=false;try{ok=alive()}catch{}if(!ok)stop()},20000);guard.unref?.()
      live.set(key,stop)
      res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'});res.flushHeaders?.()
      if(first.length)res.write(first)
      socket.on('data',c=>{if(!res.write(c)){socket.pause();res.once('drain',()=>socket.resume())}})
      socket.once('close',stop);socket.on('error',()=>{});res.once('close',stop);socket.resume()
      return null
    },
    close(){for(const stop of [...live.values()])stop()}
  }
}
