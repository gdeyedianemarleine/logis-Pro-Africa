import test from 'node:test'
import assert from 'node:assert/strict'
import {copyFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {join, sep} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {runInNewContext} from 'node:vm'
import {assetPath,versionedWorker} from './shell-version.mjs'
import {verifyAssets} from './scripts/build_verify_assets.mjs'
import {configureMobile} from './scripts/mobile-config.mjs'

const source=new URL('./public/',import.meta.url)
const modules=['land-dashboard.js','activities.js','activities.css','land-deliverable.js','cases-land.js','land-rules.js',
  'land-simulation.js','lot-import.js','lot-qr.js','survey.js','survey.css','polygon-clipping.min.js',
  'geo560.js','geo560.css','geo-map.js','geo-map.css','geo-files.js','geo-files.css','geo-refs.js',
  'geo-checks.js','geo-topo.js','geo-withdraw.js','geo-vault.js','geo-conflict.js']
const pdf=['geo-pdf/pdf.min.mjs','geo-pdf/pdf.worker.min.mjs']
function workspace(t){
  const dir=mkdtempSync(join(tmpdir(),'logis-foncier-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  return dir
}
const manifest=script=>JSON.parse(script.match(/const build=\/\* build \*\/(.*)\/\* end/)[1])

test('Windows et PWA – vérification des empreintes et installation hors ligne du foncier, du PDF et de l’OCR',async()=>{
  for(const file of [...pdf,'ocr/fra.traineddata'])assert.equal(assetPath(file.replaceAll('/','\\')),file)
  const script=await versionedWorker()
  const installed=new Set(),listeners={}
  const worker={addEventListener:(name,cb)=>listeners[name]=cb,skipWaiting:()=>{}}
  const caches={open:async()=>({put:path=>installed.add(path)}),delete:()=>installed.clear()}
  runInNewContext(script,{self:worker,caches,crypto,fetch:async path=>{
    assert.ok(!path.startsWith('/api/'))
    return new Response(readFileSync(new URL(path.slice(1),source)))
  }})
  await listeners.install({waitUntil:promise=>promise})
  for(const name of [...modules,...pdf,'ocr/fra.traineddata'])assert.ok(installed.has('/'+name),name)
  assert.ok(!Object.keys(manifest(script).hashes).some(path=>path.includes('\\')))
})

test('Serveur local – une modification du tableau remplace la version sans redémarrer Node',async t=>{
  const dir=workspace(t),dest=join(dir,'public')
  cpSync(source,dest,{recursive:true})
  const entry=join(dir,'shell-version.mjs')
  copyFileSync(new URL('./shell-version.mjs',import.meta.url),entry)
  const local=await import(pathToFileURL(entry))
  const index=join(dest,'index.html'),html=readFileSync(index,'utf8')
  rmSync(join(dest,'land-dashboard.js'))
  writeFileSync(index,html.replace('<script src="/land-dashboard.js"></script>',''))
  const previous=manifest(await local.versionedWorker())
  assert.equal(previous.hashes['/land-dashboard.js'],undefined)
  copyFileSync(new URL('land-dashboard.js',source),join(dest,'land-dashboard.js'))
  writeFileSync(index,html)
  const initial=manifest(await local.versionedWorker())
  assert.notEqual(previous.version,initial.version)
  assert.ok(initial.hashes['/land-dashboard.js'])
  writeFileSync(join(dest,'activities.js'),'/* nouvelle version locale */')
  const updated=manifest(await local.versionedWorker())
  assert.notEqual(initial.version,updated.version)
  assert.notEqual(initial.hashes['/activities.js'],updated.hashes['/activities.js'])
  assert.equal(initial.hashes['/geo-pdf/pdf.worker.min.mjs'],updated.hashes['/geo-pdf/pdf.worker.min.mjs'])
  assert.deepEqual(manifest(await local.versionedWorker()),updated)
})

test('Distribution Windows et Capacitor – rejet d’un livrable foncier périmé ou PDF manquant',t=>{
  const dir=workspace(t)
  cpSync(source,dir,{recursive:true})
  const count=verifyAssets(dir)
  const html=readFileSync(join(dir,'index.html'),'utf8')
  for(const file of modules)assert.ok(html.includes('="/'+file+'"'),file)
  assert.ok(html.indexOf('/land-deliverable.js')<html.indexOf('/activities.js'))
  assert.ok(html.indexOf('/activities.js')<html.indexOf('/land-dashboard.js'))
  assert.ok(html.indexOf('/land-dashboard.js')<html.indexOf('/app.js'))
  const old={VERSION:process.env.VERSION,LOGIS_API_BASE:process.env.LOGIS_API_BASE}
  t.after(()=>{for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v}})
  process.env.VERSION='3.0.20'
  process.env.LOGIS_API_BASE='https://example.org'
  configureMobile(pathToFileURL(dir+sep),process.env.LOGIS_API_BASE,process.env.VERSION)
  const mobile=()=>verifyAssets(dir,{mobile:true})
  assert.equal(mobile(),count)
  writeFileSync(join(dir,'land-deliverable.js'),'/* ancienne version */')
  assert.throws(mobile,/land-deliverable/)
  copyFileSync(new URL('land-deliverable.js',source),join(dir,'land-deliverable.js'))
  rmSync(join(dir,pdf[1]))
  assert.throws(mobile,/pdf.worker.min.mjs/)
})
