// Envoi de courriel par SMTP (RFC 5321, 3207, 4954). TLS vérifié et obligatoire, sauf serveur sur ce poste.
import {connect as plain,isIP} from 'node:net'
import {connect as secure} from 'node:tls'
import {hostname} from 'node:os'
import {randomBytes} from 'node:crypto'
import {check,loopback,privateAllowed,resolveHost} from './outbound.mjs'

export const PORTS=[25,465,587,2525]
export const address=v=>typeof v==='string'&&v.length<=254&&/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/.test(v)
const oneLine=v=>String(v??'').replace(/[\r\n\0]+/g,' ').trim()
function word(v){
  const text=oneLine(v)
  if(/^[\x20-\x7e]*$/.test(text)&&text.length<=70&&!text.includes('=?'))return text
  const parts=[];let part=''
  for(const c of text){if(Buffer.byteLength(part+c)>42){parts.push(part);part=''}part+=c}
  return [...parts,part].map(p=>'=?UTF-8?B?'+Buffer.from(p).toString('base64')+'?=').join('\r\n ')
}
const quoted=name=>/^[A-Za-z0-9 ]+$/.test(name)&&name.length<=60?'"'+name+'"':word(name)
export function mime({from,fromName,to,replyTo,subject,text,unsubscribe,automatic,file,date=new Date()}){
  check(address(from)&&address(to)&&(!replyTo||address(replyTo)),'Adresse de courriel invalide.')
  const PLAIN=['Content-Type: text/plain; charset=utf-8','Content-Transfer-Encoding: base64'],cut='lpa-'+randomBytes(18).toString('hex'),lines=b=>b.toString('base64').replace(/.{76}/g,'$&\r\n')
  const id='<'+randomBytes(16).toString('hex')+'@'+from.split('@')[1]+'>'
  const head=['From: '+(fromName?quoted(oneLine(fromName))+' ':'')+'<'+from+'>','To: <'+to+'>',...(replyTo?['Reply-To: <'+replyTo+'>']:[]),'Subject: '+word(subject),
    'Date: '+date.toUTCString().replace('GMT','+0000'),'Message-ID: '+id,'MIME-Version: 1.0',...(file?['Content-Type: multipart/mixed; boundary="'+cut+'"']:PLAIN),
    ...(automatic?['Auto-Submitted: auto-generated']:[]),
    ...(unsubscribe?['List-Unsubscribe: <'+oneLine(unsubscribe)+'>','List-Unsubscribe-Post: List-Unsubscribe=One-Click']:[])]
  const body=lines(Buffer.from(String(text).replace(/\r?\n/g,'\r\n')))
  // Une pièce jointe au plus, au nom réduit aux caractères sûrs.
  if(file){
    const name=String(file.name).replace(/[^A-Za-z0-9._-]/g,'-').slice(0,100)
    return {id,data:head.join('\r\n')+'\r\n\r\n--'+cut+'\r\n'+PLAIN.join('\r\n')+'\r\n\r\n'+body+'\r\n--'+cut+'\r\nContent-Type: application/pdf; name="'+name+'"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename="'+name+'"\r\n\r\n'+lines(file.data)+'\r\n--'+cut+'--\r\n'}
  }
  return {id,data:head.join('\r\n')+'\r\n\r\n'+body+'\r\n'}
}

const problem=(message,kind='temporaire')=>Object.assign(Error(message),{kind,status:502})
export async function smtp(cfg,{timeout=15000}={}){
  const {host,port}=cfg,own=privateAllowed(host,port),local=loopback(host)&&own
  check(PORTS.includes(port)||own,'Port SMTP attendu : 465, 587, 2525 ou 25.')
  const at=await resolveHost(host,port),servername=isIP(host)?undefined:host
  let socket,buffer='',wait=null,broken=null
  const stop=e=>{broken||=e;socket?.destroy();wait?.no(broken);wait=null}
  function pump(){
    const m=/^(?:\d{3}-[^\n]*\n)*(\d{3})(?: [^\n]*)?\r?\n/.exec(buffer)
    if(buffer.length>65536)return stop(problem('Réponse du serveur trop longue.'))
    if(!m||!wait)return
    const text=m[0].trim();buffer=buffer.slice(m[0].length)
    const w=wait;wait=null;w.ok({code:Number(m[1]),text})
  }
  function listen(s){
    socket=s
    s.on('data',c=>{buffer+=c.toString('latin1');pump()})
    s.on('error',e=>stop(problem('Connexion au serveur de courriel impossible · '+(e.code||e.message))))
    s.on('close',()=>stop(problem('Connexion fermée par le serveur de courriel.')))
  }
  const reply=()=>new Promise((ok,no)=>{
    if(broken)return no(broken)
    const t=setTimeout(()=>stop(problem('Le serveur de courriel ne répond pas.')),timeout)
    wait={ok:v=>{clearTimeout(t);ok(v)},no:e=>{clearTimeout(t);no(e)}};pump()
  })
  const say=line=>{if(broken)throw broken;const r=reply();socket.write(line+'\r\n');return r}
  const short=r=>Buffer.from(r.text,'latin1').toString('utf8').replace(/\s+/g,' ').slice(0,200)
  const need=(r,codes,what)=>{if(!codes.includes(r.code))throw problem(what+' · '+short(r),r.code>=500?'refus':'temporaire');return r}
  const open=(fn,event)=>new Promise((ok,no)=>{
    const s=fn(),t=setTimeout(()=>s.destroy(Error('délai dépassé')),timeout),bad=e=>{clearTimeout(t);no(problem('Connexion au serveur de courriel impossible · '+(e.code||e.message)))}
    s.once('error',bad);s.once(event,()=>{clearTimeout(t);s.off('error',bad);ok(s)})
  })
  // Le certificat est toujours vérifié. Une autorité interne s’ajoute par NODE_EXTRA_CA_CERTS.
  const tls=more=>({host:at.address,minVersion:'TLSv1.2',...(servername?{servername}:{}),...(cfg.ca?{ca:cfg.ca}:{}),...more})
  try{
    let safe=port===465
    listen(await open(()=>safe?secure(tls({port})):plain({host:at.address,port}),safe?'secureConnect':'connect'))
    need(await reply(),[220],'Accueil refusé')
    const me=/^[a-zA-Z0-9.-]+$/.test(hostname())?hostname():'localhost'
    let caps=need(await say('EHLO '+me),[250],'Présentation refusée').text
    if(!safe&&/^250[ -]STARTTLS\s*$/im.test(caps)){
      need(await say('STARTTLS'),[220],'Chiffrement refusé')
      // Rien ne doit avoir été glissé avant le chiffrement.
      if(buffer)throw problem('Réponse inattendue avant le chiffrement. Envoi interrompu.','refus')
      const raw=socket;raw.removeAllListeners();raw.on('error',()=>{})
      listen(await open(()=>secure(tls({socket:raw})),'secureConnect'))
      safe=true;caps=need(await say('EHLO '+me),[250],'Présentation refusée').text
    }
    if(!safe&&!local)throw problem('Ce serveur ne propose pas de connexion chiffrée. Aucun message n’a été transmis.','refus')
    if(cfg.user){
      const auth=(/^250[ -]AUTH[ =](.*)$/im.exec(caps)?.[1]||'').toUpperCase(),b=v=>Buffer.from(v,'utf8').toString('base64')
      if(/\bPLAIN\b/.test(auth))need(await say('AUTH PLAIN '+b('\0'+cfg.user+'\0'+cfg.password)),[235],'Identifiants refusés')
      else if(/\bLOGIN\b/.test(auth)){need(await say('AUTH LOGIN'),[334],'Identifiants refusés');need(await say(b(cfg.user)),[334],'Identifiants refusés');need(await say(b(cfg.password)),[235],'Identifiants refusés')}
      else throw problem('Ce serveur ne propose ni AUTH PLAIN ni AUTH LOGIN.','refus')
    }
  }catch(e){stop(e.kind?e:problem(e.message));throw broken}
  return {
    get alive(){return !broken},
    // Résout uniquement si le serveur a accepté le message (code 250 après DATA).
    async send(message){
      const m=mime({from:cfg.from,fromName:cfg.fromName,replyTo:cfg.replyTo,...message})
      try{
        need(await say('MAIL FROM:<'+cfg.from+'>'),[250],'Expéditeur refusé')
        need(await say('RCPT TO:<'+message.to+'>'),[250,251],'Destinataire refusé')
        need(await say('DATA'),[354],'Message refusé')
      }catch(e){if(!broken)await say('RSET').catch(()=>{});throw e}
      let r
      try{r=await say(m.data.replace(/^\./gm,'..')+'.')}
      catch(e){throw problem('Connexion perdue pendant la confirmation. Le serveur a peut-être reçu le message.','incertain')}
      return {id:m.id,reply:short(need(r,[250],'Message refusé'))}
    },
    async close(){if(!broken)await say('QUIT').catch(()=>{});broken||=problem('Connexion fermée.');socket?.destroy()}
  }
}
