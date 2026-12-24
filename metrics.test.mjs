import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {application} from './server.mjs'
import {route} from './metrics.mjs'

const token='mesures-'+'x'.repeat(32)
test('mesures · jeton exigé, format, routes connues seulement, aucune donnée d’agence',async t=>{
  const app=await application(':memory:'),http=createServer((q,r)=>app.respond(q,r).catch(e=>r.writeHead(e.status||500).end(e.message)));http.listen(0,'127.0.0.1');await once(http,'listening')
  const base='http://127.0.0.1:'+http.address().port,before=process.env.METRICS_TOKEN;t.after(()=>{http.closeAllConnections();http.close();app.close();if(before===undefined)delete process.env.METRICS_TOKEN;else process.env.METRICS_TOKEN=before})
  const get=(path,headers)=>fetch(base+path,{headers});delete process.env.METRICS_TOKEN;assert.equal((await get('/api/metrics')).status,503);process.env.METRICS_TOKEN='court';assert.equal((await get('/api/metrics')).status,503)
  process.env.METRICS_TOKEN=token;assert.equal((await get('/api/metrics')).status,401);assert.equal((await get('/api/metrics',{Authorization:'Bearer faux'})).status,401)
  await get('/api/health');await get('/api/state');await get('/api/invente-aminata-0707070707');await get('/')
  const r=await get('/api/metrics',{Authorization:'Bearer '+token}),text=await r.text();assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/^text\/plain; version=0\.0\.4/)
  assert.match(text,/logis_http_requetes_total\{methode="GET",route="health",statut="2xx"\} 1/);assert.match(text,/route="state",statut="4xx"/);assert.match(text,/route="autre",statut="4xx"/);assert.ok(!/aminata|0707070707|127\.0\.0\.1/i.test(text))
  // Les valeurs sont écartées : une durée comme 0.0070748 contient « 0707 » par hasard.
  assert.ok(!text.split('\n').some(l=>/0707/.test(l.replace(/ -?[\d.e+-]+$/,''))))
  for(const line of text.trim().split('\n'))assert.match(line,/^(# (HELP|TYPE) [a-z_]+ .+|[a-z_]+(\{([a-z]+="[^"\n]*",?)+\})? -?[\d.e+-]+)$/,line)
  assert.match(text,/logis_boucle_retard_secondes\{rang="0.99"\}/)
  assert.ok(Number(/^logis_base_octets (\d+)/m.exec(text)[1])>4096);const cells=[...text.matchAll(/duree_secondes_bucket\{route="health",le="[^"]+"\} (\d+)/g)].map(m=>+m[1]);assert.deepEqual(cells,[...cells].sort((a,b)=>a-b));assert.equal(cells.at(-1),1)
  assert.equal(route('/api/v1/ogc/collections/parcelles/items/12',200),'ogc');assert.equal(route('/index.html',200),'fichiers')
})
test('tableau et alertes · chaque mesure citée existe',()=>{
  const read=f=>readFileSync(new URL('./supervision/'+f,import.meta.url),'utf8'),known=new Set([...readFileSync(new URL('./metrics.mjs',import.meta.url),'utf8').matchAll(/logis_[a-z_]+/g),...readFileSync(new URL('./server.mjs',import.meta.url),'utf8').matchAll(/logis_[a-z_]+/g)].map(m=>m[0]))
  for(const text of [read('alertes.yml'),JSON.stringify(JSON.parse(read('grafana-tableau.json')).panels)]){const used=[...text.matchAll(/logis_[a-z_]+/g)].map(m=>m[0]);assert.ok(used.length>4);for(const u of used)assert.ok(known.has(u.replace(/_(bucket|sum|count)$/,'')),u)}
})
