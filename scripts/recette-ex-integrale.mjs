// Lancer depuis la racine. Aucun accès réseau externe ni base existante nécessaires.
import {spawnSync} from 'node:child_process'
import {copyFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'

const [, ,input,target]=process.argv
assert.ok(input&&target,'Usage : node scripts/recette-ex-integrale.mjs catalogue nouveau-dossier')
const sources=['LOGIS_PRO_AFRICA_Suivi_560.csv','LOGIS_PRO_AFRICA_Foncier_560.md']
for(const f of sources)assert.ok(existsSync(join(input,f)),f)
const root=resolve(target),effects=join(root,'effects'),unit=join(root,'preuves-ex')
mkdirSync(root)
mkdirSync(effects)
for(const f of sources)copyFileSync(join(input,f),join(root,f))
const env={...process.env,NODE_ENV:'test',HOST:'127.0.0.1',DB_PATH:':memory:',CHROMIUM_PATH:process.env.CHROMIUM_PATH||'/usr/bin/chromium',GEO_BROWSER:'1',EX_EVIDENCE:join(root,'access.json')}
delete env.EX_BROWSER
delete env.EX_EFFECTS
delete env.EX_RESULTS
function run(label,args,extra={},cmd=process.execPath){
  console.log('Exécution',label)
  const r=spawnSync(cmd,args,{env:{...env,...extra},encoding:'utf8',maxBuffer:8*1024*1024})
  const log=join(root,label+'.log')
  writeFileSync(log,[r.stdout,r.stderr].filter(Boolean).join('\n'))
  if(r.error)throw r.error
  assert.equal(r.status,0,'Échec, consulter '+log)
}
run('run',['scripts/recette-500.mjs',unit,'--historical'])
run('api2',['--test','--test-reporter=spec','scripts/activities-api.test.mjs','scripts/geo560-api.test.mjs'])
for(const group of ['agency','people','land','sales','finance','offline']){
  const test=['scripts/verify-ex.mjs',group]
  run(group,test,{EX_BROWSER:'1',EX_RESULTS:root})
  if(['agency','people','land','finance'].includes(group))
    run('effects/'+group,test,{EX_BROWSER:'1',EX_RESULTS:effects,EX_EFFECTS:'1'})
}
for(const group of ['agency','people','survey','sales','finance','offline','pilot']){
  run('direct-'+group,['scripts/direct-'+group+'.cjs'])
}
run('matrice',['scripts/matrice-560.py',unit,root],{},'python3')
run('bilan',['scripts/bilan-ex.py',unit,root],{},'python3')
if(process.argv.includes('--xlsx'))run('classeur',['scripts/classeur-ex.py',root],{},'python3')
console.log('Matrice disponible',join(root,'Recette-500.csv'))
