// Trace des consultations et des fichiers sortis · en ligne tout de suite, sinon gardée sur l’appareil puis transmise au retour.
// La file est propre à chaque compte et chiffrée avec la clé de l’appareil (logis-offline.js). Chaque ligne porte un numéro
// unique : le serveur l’inscrit une seule fois. L’heure est celle de l’appareil, et le journal le dit.
;(()=>{
  const SHELF='logis.traces.v1.',MAX=3000,LOT=100
  let busy=false,paused=null,chain=Promise.resolve()
  const shelf=()=>sessionUser&&window.logisNavigation?.scope?SHELF+logisNavigation.scope(sessionUser,false):null
  const hex=b=>Array.from(b,n=>n.toString(16).padStart(2,'0')).join(''),send=body=>api('land-exports',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  // Un seul onglet à la fois touche à la file.
  const alone=fn=>navigator.locks?navigator.locks.request(SHELF+'verrou',fn):chain=chain.then(fn,fn)
  const read=async name=>{const text=localStorage.getItem(name);if(!text)return [];try{const v=await logisOffline.openText(name,text);return Array.isArray(v)?v:[]}catch{localStorage.setItem(name+'.illisible',text);localStorage.removeItem(name);return []}}
  // Une file illisible (clé de l’appareil perdue) est mise de côté : la nouvelle trace continue.
  const write=async(name,list)=>list.length?localStorage.setItem(name,await logisOffline.sealText(name,list)):localStorage.removeItem(name)
  function hold(event){
    const name=shelf();if(!name||!window.logisOffline?.sealText)return Promise.resolve()
    const line={...event,at:new Date().toISOString(),key:hex(crypto.getRandomValues(new Uint8Array(12)))}
    return alone(async()=>{
      const list=await read(name)
      // File pleine : les lignes en trop sont comptées, et ce nombre est transmis.
      if(list.length<MAX)list.push(line)
      else if(list.at(-1).more)list.at(-1).more++
      else list.push({more:1,at:line.at,key:line.key})
      await write(name,list)
    }).catch(()=>{})
  }
  async function log(event){
    if(!navigator.onLine)return hold(event)
    const user=sessionUser
    try{await send(event)}catch(e){if(user===sessionUser&&(e instanceof TypeError||transientFailure(e)))return hold(event)}
  }
  async function flush(){
    const name=shelf();if(!name||busy||paused===sessionUser||!navigator.onLine||!localStorage.getItem(name))return
    busy=true;const user=sessionUser
    try{
      for(;;){
        const lot=await alone(async()=>(await read(name)).slice(0,LOT));if(user!==sessionUser)return
        if(!lot.length){await alone(async()=>{if(!(await read(name)).length)localStorage.removeItem(name)});return}
        await send({offline:lot});const gone=new Set(lot.map(l=>l.key))
        await alone(async()=>write(name,(await read(name)).filter(l=>!gone.has(l.key))))
      }
    }catch(e){if(!(e instanceof TypeError||transientFailure(e)))paused=user}finally{busy=false}
  }
  async function digest(content){
    if(content===undefined||!globalThis.crypto?.subtle)return undefined
    return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',await new Blob([content]).arrayBuffer())))
  }
  // L’empreinte retrouve plus tard qui a sorti ce fichier exact, sans rien écrire dedans.
  const file=async(name,content)=>{const print=await digest(content).catch(()=>undefined);return log({name:String(name).slice(0,160),...(print?{digest:print}:{})})}
  addEventListener('online',()=>setTimeout(flush,500));setInterval(()=>{if(!document.hidden)flush()},20000)
  globalThis.landTrace={view:id=>log({view:id}),list:key=>log({list:key}),file,flush,waiting:async()=>{const n=shelf();return n?(await read(n)).length:0}}
})()
