// Node et Vercel injectent les empreintes du déploiement, sans données d’agence.
const build=/* build */null/* end */
const prefix='logis-pro-shell-'
const cacheName=prefix+(build?.version||'v12')

async function resource(path){
  const res=await fetch(path,{cache:'no-cache',credentials:'omit',redirect:'error'})
  if(!res.ok)throw Error('Ressource indisponible '+path)
  if(build){
    const sum=await crypto.subtle.digest('SHA-256',await res.clone().arrayBuffer())
    const hash=Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('')
    if(hash!==build.hashes[path])throw Error('Version incohérente '+path)
  }
  return res
}
async function installShell(){
  const index=await resource('/index.html')
  const html=await index.clone().text()
  // Tous les scripts, y compris les modules de plans et services ajoutés dans index.html.
  const paths=new Set(['/geo-pdf/pdf.min.mjs','/geo-pdf/pdf.worker.min.mjs','/gnss-worker.js','/rtklib/rtklib.js','/plan-cloud-worker.js','/laz/laz-perf.js','/laz/laz-perf.wasm.js','/jsqr.js','/scanner.html','/scanner-terminal.js','/guide.html','/guide.css','/guide.js','/saas-branding.json','/saas-logo.png','/Regular.woff','/Semibold.woff','/Bold.woff',
    '/logo.png','/icon192.png','/icon512.png','/maskable.svg','/abidjan.webp','/tower.svg',
    '/ocr/tesseract.min.js','/ocr/worker.min.js','/ocr/fra.traineddata','/ocr/tesseract-core-lstm.wasm.js','/ocr/tesseract-core-simd-lstm.wasm.js'])
  for(const [,path] of html.matchAll(/(?:src|href)=["'](\/[\w./-]+)["']/g)){
    if(!path.startsWith('/api/')&&!path.startsWith('//')&&!path.includes('..'))paths.add(path)
  }
  // Un échec de téléchargement ou de vérification laisse la version active intacte.
  const cache=await caches.open(cacheName)
  const queue=[...paths]
  const results=await Promise.allSettled(Array.from({length:6},async()=>{
    while(queue.length){
      const path=queue.pop()
      await cache.put(path,await resource(path))
    }
  }))
  // Attendre les six téléchargements avant de supprimer un cache incomplet.
  // Les opérations hors ligne et le cache actif sont conservés.
  try{
    const failed=results.find(result=>result.status==='rejected')
    if(failed)throw failed.reason
    await cache.put('/index.html',index)
  }catch(error){
    if(build)await caches.delete(cacheName)
    throw error
  }
  await self.skipWaiting()
}
self.addEventListener('install',event=>event.waitUntil(installShell()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await self.clients.claim()
  for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cacheName)await caches.delete(k)
})()))
// Avis reçus même application fermée. Le lien reste dans l’application.
self.addEventListener('push',event=>{
  let m={};try{m=event.data.json()}catch{}
  event.waitUntil(self.registration.showNotification(String(m.title||'Logis Pro'),{body:String(m.body||''),icon:'/icon192.png',badge:'/icon192.png',lang:'fr',tag:String(m.title||'avis'),data:{url:/^\/#[a-z-]+$/.test(m.url)?m.url:'/'}}))
})
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  event.waitUntil((async()=>{
    const url=event.notification.data?.url||'/',open=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).find(c=>['/','/index.html'].includes(new URL(c.url).pathname))
    if(!open)return self.clients.openWindow(url)
    await open.focus();open.postMessage({open:url.slice(2)})
  })())
})
self.addEventListener('fetch',event=>{
  const request=event.request
  if(request.method!=='GET'||request.headers.has('range'))return
  const url=new URL(request.url)
  if(url.origin!==self.location.origin||url.pathname==='/api'||url.pathname.startsWith('/api/'))return
  const path=url.pathname==='/'?'/index.html':url.pathname
  // Seules les ressources publiques du manifeste sont lues. Les navigations vers
  // un lien privé ou une autre page ne sont jamais réécrites en page d’accueil.
  if(build&&!Object.hasOwn(build.hashes,path))return
  event.respondWith((async()=>{
    const cached=await caches.match(path,{cacheName}).catch(()=>null)
    if(cached)return cached
    try{return await fetch(request)}catch{
      return new Response('Connexion indisponible. Revenez à l’accueil ou réessayez une fois en ligne.',
        {status:503,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}})
    }
  })())
})
