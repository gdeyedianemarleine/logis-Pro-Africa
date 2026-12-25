// Sorties réseau choisies par la direction : serveur de courriel, notifications, modèle de rédaction.
// Une adresse privée n’est jointe que si l’exploitant l’a inscrite dans LOGIS_PRIVATE_HOSTS.
import {createCipheriv,createDecipheriv,hkdfSync,randomBytes} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {lookup} from 'node:dns/promises'
import {isIP} from 'node:net'
import {request as http} from 'node:http'
import {request as https} from 'node:https'
import {publicAddress} from './land-open.mjs'

export function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const bare=host=>String(host).toLowerCase().replace(/^\[|\]$/g,'')
export const loopback=host=>['localhost','127.0.0.1','::1'].includes(bare(host))
export function privateAllowed(host,port){
  const list=(process.env.LOGIS_PRIVATE_HOSTS||'').toLowerCase().split(',').map(s=>s.trim()).filter(Boolean)
  return list.includes(bare(host))||list.includes(bare(host)+':'+port)
}
export async function resolveHost(host,port){
  const name=bare(host)
  let found
  try{found=isIP(name)?[{address:name,family:isIP(name)}]:await lookup(name,{all:true})}catch{check(false,'Adresse introuvable : '+name+'.',502)}
  // L’adresse contrôlée est celle utilisée ensuite, même si le DNS change entre-temps.
  check(found.length&&(privateAllowed(name,port)||found.every(a=>publicAddress(a.address))),
    'Adresse privée refusée : '+name+'. L’exploitant doit l’inscrire dans LOGIS_PRIVATE_HOSTS.')
  return found.find(a=>a.family===4)||found[0]
}

// Secrets chiffrés au repos. La clé vient de VAULT_KEY ou, sur un poste, d’un fichier séparé de la base.
export function secretBox({path=':memory:',cloud=false,agencyId=1}={}){
  let master
  function key(){
    if(master)return master
    if(/^[a-f0-9]{64}$/i.test(process.env.VAULT_KEY||''))return master=Buffer.from(process.env.VAULT_KEY,'hex')
    check(!cloud,'L’exploitant doit configurer VAULT_KEY avant d’enregistrer un secret.',503)
    if(path===':memory:')return master=randomBytes(32)
    const file=path+'.cle'
    if(!existsSync(file))writeFileSync(file,randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'})
    return master=Buffer.from(readFileSync(file,'utf8').trim(),'hex')
  }
  const derive=use=>Buffer.from(hkdfSync('sha256',key(),'logis-pro','secret|'+agencyId+'|'+use,32))
  return {
    seal(use,value){
      const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',derive(use),iv)
      return Buffer.concat([iv,c.update(String(value),'utf8'),c.final(),c.getAuthTag()]).toString('base64')
    },
    open(use,sealed){
      const b=Buffer.from(sealed,'base64')
      try{
        const d=createDecipheriv('aes-256-gcm',derive(use),b.subarray(0,12));d.setAuthTag(b.subarray(-16))
        return Buffer.concat([d.update(b.subarray(12,-16)),d.final()]).toString('utf8')
      }catch(e){if(e.status)throw e;check(false,'Secret illisible : la clé de chiffrement a changé. Saisissez-le de nouveau.',503)}
    }
  }
}

// Une requête, une adresse vérifiée, aucune redirection suivie, durée et taille limitées.
export const post=(url,body,headers={},{timeout=3000,max=1024*1024,binary=false}={})=>exchange(url,{method:'POST',body,headers,timeout,max,binary})
// Réponse signée par une autorité (OCSP, liste CRL) : HTTP simple admis, la signature étant contrôlée après lecture.
export const fetchOnce=(url,{method='GET',body,headers={},timeout=3000,max=1024*1024}={})=>exchange(url,{method,body,headers,timeout,max,binary:true,plain:true})
async function exchange(url,{method,body,headers,timeout,max,binary,plain=false}){
  const u=new URL(url),secure=u.protocol==='https:',port=Number(u.port)||(secure?443:80),host=bare(u.hostname)
  check(secure||u.protocol==='http:'&&(plain||privateAllowed(host,port)),'HTTPS requis pour une adresse publique.')
  const at=await resolveHost(host,port)
  return new Promise((ok,no)=>{
    const req=(secure?https:http)({host:at.address,port,servername:secure&&!isIP(host)?host:undefined,path:u.pathname+u.search,method,
      headers:{...headers,Host:u.host,...(body===undefined?{}:{'Content-Length':Buffer.byteLength(body)})}},res=>{
      const parts=[];let size=0
      res.on('data',c=>{size+=c.length;if(size>max)req.destroy(Error('Réponse trop volumineuse'));else parts.push(c)})
      res.on('end',()=>{const all=Buffer.concat(parts);ok({status:res.statusCode,...(binary?{bytes:all}:{text:all.toString('utf8')})})})
      res.on('error',no)
    })
    const stop=setTimeout(()=>req.destroy(Error('Délai dépassé')),timeout)
    req.on('close',()=>clearTimeout(stop));req.on('error',no);req.end(body)
  })
}
