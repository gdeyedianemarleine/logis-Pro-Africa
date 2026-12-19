// À la racine sous Node 24, avec Playwright et CHROMIUM_PATH.
// node scripts/recette-500.mjs dossier-vide
import {criteria} from './check-criteria.mjs'
import {run} from 'node:test'
import {spawnSync} from 'node:child_process'
import {relative,join} from 'node:path'
import {mkdirSync,readdirSync,writeFileSync,appendFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const out=process.argv[2]
assert.ok(out,'Indiquer un nouveau dossier pour la recette')
mkdirSync(out)
const log=(file,line)=>appendFileSync(join(out,file),line+'\n')
const passed=new Map()
const files=readdirSync('.').filter(f=>f.endsWith('.test.mjs')).sort()
const failed=[]
let total=0,suites=0
for await(const event of run({files,concurrency:4})){
  const {type,data}=event
  if(!['test:pass','test:fail'].includes(type))continue
  const key=relative(process.cwd(),data.file)+':'+data.line
  if(type==='test:fail'||data.skip||data.todo){
    failed.push(key)
    const detail=data.details.error
    log('tests.log','✘ '+data.name+' '+key+' '+(detail?.cause?.stack||detail||'ignoré'))
    continue
  }
  total++
  if(data.details.type==='suite')suites++
  passed.set(key,data.name)
  log('tests.log','✔ '+data.name+' ('+data.details.duration_ms+'ms)')
}
console.log(total-suites,'tests Node réussis et',suites,'suites')
assert.deepEqual(failed,[])
const targeted=new Set(criteria.flatMap(c=>c.refs.filter(r=>r.browser).map(r=>r.file)))
for(const part of ['activities','geo560','client-history','lease-project','sharing','offline-conflict','offline-field','offline-devices']){
  targeted.add('scripts/test-'+part+'-browser.cjs')
}
const browsers=readdirSync('scripts').filter(f=>/^test-.*\.cjs$/.test(f))
  .filter(f=>!process.argv.includes('--historical')||targeted.has('scripts/'+f)).sort()
for(const name of browsers){
  const file='scripts/'+name
  console.log(file)
  const result=spawnSync(process.execPath,[file],{encoding:'utf8',timeout:600000})
  log('browser.log',file+'\n'+result.stdout+result.stderr)
  if(result.error)throw result.error
  assert.equal(result.status,0,result.stdout+result.stderr)
  log('browser.log','OK '+file)
  passed.set(file,'Parcours Chromium complet')
}
const rows=[['Code','Priorité','Exigence','Critère métier','Références exécutées','Essais réussis','Avis en agence']]
for(const {id,priority,title,acceptance,refs} of criteria){
  const names=refs.map(({file,line,browser})=>{
    const key=browser?file:file+':'+line
    assert.ok(passed.has(key),id+' manquant ou ignoré '+key)
    return passed.get(key)
  })
  rows.push([id,priority,title,acceptance,refs.map(r=>r.file+':'+r.line).join(' | '),names.join(' | '),'À recueillir'])
}
const quote=s=>'"'+s.replaceAll('"','""')+'"'
writeFileSync(join(out,'recette.csv'),'\uFEFF'+rows.map(r=>r.map(quote).join(';')).join('\r\n')+'\r\n')
console.log(criteria.length,'exigences reliées aux essais exécutés, dont',browsers.length,'parcours Chromium dans la suite.')
