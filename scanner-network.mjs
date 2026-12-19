// Le serveur principal reste sur la boucle locale. Chaque poste émet un QR
// pour un seul dossier et un seul transfert, sans partager sa session utilisateur.
import { networkInterfaces } from 'node:os'
import { isIPv4 } from 'node:net'
import { createServer } from 'node:https'
import { X509Certificate } from 'node:crypto'
import { once } from 'node:events'

function privateAddress(ip) {
  if (!isIPv4(ip)) return false
  const [a,b]=ip.split('.').map(Number)
  return a===10 || (a===172 && b>=16 && b<=31) || (a===192 && b===168)
}
export function sameNetwork(local,peer,mask) {
  if (!privateAddress(local)||!privateAddress(peer)||!isIPv4(mask)) return false
  const bits=mask.split('.').map(x=>Number(x).toString(2).padStart(8,'0')).join('')
  if (!/^1{8,30}0+$/.test(bits)) return false
  const minimum=local.startsWith('10.')?8:local.startsWith('172.')?12:16
  if(bits.indexOf('0')<minimum)return false
  const integer=ip=>ip.split('.').reduce((sum,n)=>(sum<<8)|Number(n),0)
  const m=integer(mask),ip=integer(local),remote=integer(peer)
  const subnet=ip&m, broadcast=subnet|~m
  return (remote&m)===subnet&&![subnet,broadcast].some(n=>n===ip||n===remote)
}
export function networks(interfaces) {
  if(interfaces===undefined){
    try { interfaces=networkInterfaces() }
    catch(error){
      // En environnement cloisonné, aucun réseau ne peut être présumé sûr.
      if(error.syscall==='uv_interface_addresses'||['EPERM','EACCES'].includes(error.code)) return []
      throw error
    }
  }
  const found=new Map()
  for(const [label,list] of Object.entries(interfaces)){
    for(const {address,netmask,internal} of list||[]){
      if(!internal&&sameNetwork(address,address,netmask))found.set(address,{label,address,netmask})
    }
  }
  // Windows nomme parfois une interface Hyper-V « vEthernet (Wi-Fi) ».
  // Présenter d’abord le réseau physique, y compris avec le tiret insécable français.
  const rank=n=>/virtual|docker|vmware|vpn|vethernet|wsl|hyper-v|vbox|tailscale|wireguard/i.test(n.label)?2:
    /wi[- ‐‑]?fi|wlan|sans fil/i.test(n.label)?0:1
  return [...found.values()].sort((a,b)=>rank(a)-rank(b))
}
export function webQr(req,token) {
  const host=req.headers.host||'localhost'
  const protocol=/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)?'http':'https'
  let origin
  try{origin=new URL(protocol+'://'+host)}catch{}
  // URL normalise les ports standards, même quand le navigateur a précisé :443.
  const expected=host.toLowerCase().replace(protocol==='https'?/:443$/:/:80$/,'')
  if(!origin||origin.host!==expected||origin.port==='0')
    throw Object.assign(Error('Adresse du serveur incorrecte.'),{status:400})
  return {localNetwork:false,qrText:origin.origin+'/scanner.html#token='+token}
}

export function createScannerNetwork(respond) {
  const active=new Map()
  let stopped=false
  function release(token){
    const item=active.get(token)
    if(!item)return
    active.delete(token)
    clearTimeout(item.timer)
    for(const server of item.servers){
      server.close()
      server.closeAllConnections()
    }
  }
  async function open({token,expiresAt},authorized) {
    const interfaces=networks()
    if(!interfaces.length)throw Object.assign(Error('Connectez le PC et le téléphone au même réseau Wi-Fi privé, puis réessayez.'),{status:409})
    if(stopped||active.size>=12)throw Object.assign(Error('Fermez les sessions de scan inutilisées.'),{status:429})
    const item={servers:[],peer:null,connecting:false,authorized,timer:setTimeout(()=>release(token),Math.max(0,expiresAt-Date.now())).unref()}
    active.set(token,item)
    try{
      const {generate}=await import('selfsigned')
      const {private:key,cert}=await generate([{name:'commonName',value:'Logis Scanner'}],{
        keySize:2048,algorithm:'sha256',notBeforeDate:new Date(Date.now()-60000),notAfterDate:new Date(expiresAt+60000),
        extensions:[{name:'basicConstraints',cA:false},{name:'keyUsage',digitalSignature:true,keyEncipherment:true},
          {name:'extKeyUsage',serverAuth:true},{name:'subjectAltName',altNames:interfaces.map(n=>({type:7,ip:n.address}))}]
      })
      if(!active.has(token)||!authorized())throw Error('Session fermée')
      const fingerprint=new X509Certificate(cert).fingerprint256.replaceAll(':','').toLowerCase()
      const path='/api/scanner/pair/'+token
      const localNetworks=[]
      for(const {address:host,label,netmask} of interfaces){
        if(!active.has(token))break
        const server=createServer({key,cert,minVersion:'TLSv1.2',handshakeTimeout:8000,requestTimeout:45000,headersTimeout:10000},async(req,res)=>{
          res.setHeader('Connection','close')
          res.setHeader('Cache-Control','no-store')
          res.setHeader('Content-Type','application/json')
          const upload=req.method==='POST'&&req.url===path+'/upload'
          if(!sameNetwork(host,req.socket.remoteAddress,netmask)||!active.has(token)||Date.now()>=expiresAt||
             item.connecting||(item.peer&&item.peer!==req.socket.remoteAddress)||(upload&&!item.peer)||
             (!upload&&!(req.method==='GET'&&req.url===path))||req.headers.origin||req.headers.cookie){
            res.writeHead(404).end('{"error":"Session indisponible."}')
            return
          }
          if(upload)res.once('finish',()=>{
            if(res.statusCode===200)release(token)
          })
          try{
            if(!authorized())throw Object.assign(Error('Session du PC fermée.'),{status:403})
            if(!upload&&!item.peer){
              // Une lecture refusée ou interrompue ne doit pas masquer le QR du poste.
              const remote=req.socket.remoteAddress
              item.connecting=true
              res.once('finish',()=>{
                if(res.statusCode===200)item.peer=remote
                item.connecting=false
              })
              res.once('close',()=>{if(!res.writableFinished)item.connecting=false})
            }
            await respond(req,res)
          }catch(error){
            if(res.headersSent)return res.end()
            res.writeHead(error.status||500).end(JSON.stringify({error:error.status?error.message:'Transfert interrompu.'}))
          }
        })
        server.maxConnections=8
        server.setTimeout(45000)
        item.servers.push(server)
        try{
          server.listen(0,host)
          await once(server,'listening')
        }catch{server.close();continue}
        server.unref()
        const port=server.address()?.port
        if(port)localNetworks.push({label:label+' · '+host,qrText:JSON.stringify({v:1,host,port,fingerprint,token})})
      }
      if(!active.has(token)||!localNetworks.length)throw Error('Aucune interface')
      return {localNetwork:true,qrText:localNetworks[0].qrText,localNetworks}
    }catch(error){
      release(token)
      throw Object.assign(Error('Impossible de démarrer le scanner. Vérifiez le réseau privé et le pare-feu Windows.',{cause:error}),{status:503})
    }
  }
  return {open,release,
    paired(token){return Boolean(active.get(token)?.peer)},
    authorized(token){return Boolean(active.get(token)?.authorized())},
    close(){stopped=true;for(const token of active.keys())release(token)}}
}
