// Même version de l’interface sur les serveurs Node et les déploiements statiques.
import {createHash} from 'node:crypto'
import {readFile,writeFile,readdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
const source=new URL('./public/',import.meta.url)
const worker=new URL('sw.js',source)
let pending
async function compile(){
  const files=(await readdir(source,{recursive:true})).sort()
  const hashes={}
  for(const name of files){
    if(name==='sw.js'||!/[.](?:m?js|css|html|woff2?|traineddata|webmanifest|png|svg|json|webp)$/.test(name))continue
    const bytes=await readFile(new URL(name,source))
    hashes['/'+name]=createHash('sha256').update(bytes).digest('hex')
  }
  // Le bloc marqué est remplacé même lors d'une seconde compilation.
  const raw=(await readFile(worker,'utf8')).replace(/\/\* build \*\/.*?\/\* end \*\//,'/* build */null/* end */')
  const version=createHash('sha256').update(raw).update(JSON.stringify(hashes)).digest('hex').slice(0,24)
  return raw.replace('/* build */null','/* build */'+JSON.stringify({version,hashes}))
}
export function versionedWorker(){
  return pending??=compile().catch(e=>{pending=null;throw e})
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  await writeFile(worker,await versionedWorker())
