// Cache static shell for offline PWA & Capacitor usage. Never cache /api/* responses.
const CACHE_NAME = 'logis-pro-shell-v6'
async function installShell() {
  const cache = await caches.open(CACHE_NAME)
  const index = await fetch('/index.html', { cache: 'reload' })
  if (!index.ok) throw new Error('Interface indisponible')
  const html = await index.clone().text()
  // La première visite n’est pas encore contrôlée par le service worker.
  const assets = new Set(['/ocr/tesseract.min.js','/ocr/worker.min.js','/ocr/fra.traineddata.gz','/ocr/tesseract-core-lstm.wasm.js','/ocr/tesseract-core-simd-lstm.wasm.js','/scanner.html', '/saas-branding.json', '/Regular.woff', '/Semibold.woff', '/Bold.woff', '/icon512.png', '/logo.png', '/abidjan.webp'])
  for (const [, path] of html.matchAll(/(?:src|href)=["'](\/[\w.-]+)["']/g)) assets.add(path)
  await cache.addAll([...assets].map(path => new Request(path, { cache: 'reload' })))
  await cache.put('/index.html', index)
  await self.skipWaiting()
}

self.addEventListener('install', event => event.waitUntil(installShell()))
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('logis-pro-shell-') && k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.pathname === '/api' || url.pathname.startsWith('/api/')) return
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then(async res => {
          if (res.status >= 500) throw new Error('Serveur indisponible')
          if (res.ok && ['/', '/index.html', '/scanner.html'].includes(url.pathname)) {
            const cache = await caches.open(CACHE_NAME)
            await cache.put(url.pathname === '/' ? '/index.html' : url.pathname, res.clone()).catch(() => {})
          }
          return res
        })
        .catch(async () => (await caches.open(CACHE_NAME)).match(url.pathname === '/scanner.html' ? '/scanner.html' : '/index.html'))
        .then(res => res || new Response(`<!doctype html>
<html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Connexion indisponible · LOGIS PRO AFRICA</title>
<style>
body{min-height:100dvh;display:grid;place-items:center;margin:0;background:#f6f8fa;color:#162438;font:16px/1.6 system-ui}
main{max-width:25rem;background:white;padding:2rem;margin:1rem;border-radius:1rem;box-shadow:0 5px 25px #1026340a}
strong{color:#064e3b;font-size:1.25rem}h1{font-size:1.45rem;line-height:1.25}p{color:#526075}
button{background:#064e3b;color:white;font:inherit;font-weight:600;border:0;border-radius:.6rem;padding:.65rem 1.2rem;cursor:pointer}
</style><main><strong>LOGIS PRO AFRICA</strong><h1>Connexion indisponible</h1>
<p>Vérifiez votre réseau et la disponibilité du serveur pour synchroniser vos données.</p>
<form action="/"><button>Réessayer</button></form></main></html>`, {
          status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
        }))
    )
    return
  }
  event.respondWith(
    fetch(request).then(async res => {
      if (res.status >= 500) throw new Error('Serveur indisponible')
      if (res && res.ok) {
        const clone = res.clone()
        await caches.open(CACHE_NAME).then(c => c.put(request, clone)).catch(() => {})
      }
      return res
    }).catch(async () => (await caches.open(CACHE_NAME)).match(request))
  )
})
