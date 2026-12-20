// Même version de l’interface sur les serveurs Node et les déploiements statiques.
import {createHash} from 'node:crypto'
import {readFile,writeFile,readdir,stat} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
const source=new URL('./public/',import.meta.url)
const worker=new URL('sw.js',source)
let pending,known=new Map()
// Les chemins récursifs de Node sont natifs. Les URL du worker utilisent
// toujours « / », y compris pour le moteur PDF et les modèles OCR sous Windows.
export const assetPath=name=>name.replaceAll('\\','/')
async function compile(){
  const files=(await readdir(source,{recursive:true})).map(assetPath).sort()
  const hashes={},next=new Map()
  for(const name of files){
    if(name==='sw.js'||!/[.](?:m?js|css|html|woff2?|traineddata|webmanifest|png|svg|json|webp)$/.test(name))continue
    // Revalider les fichiers à chaque recherche de mise à jour locale, sans
    // relire les modèles OCR et PDF si seuls les écrans ont changé.
    const url=new URL(name,source)
    const {ino,size,mtimeNs,ctimeNs}=await stat(url,{bigint:true})
    const key=[ino,size,mtimeNs,ctimeNs].join(':')
    const previous=known.get(name)
    const hash=previous?.key===key?previous.hash:createHash('sha256').update(await readFile(url)).digest('hex')
    hashes['/'+name]=hash
    next.set(name,{key,hash})
  }
  known=next
  // Le bloc marqué est remplacé même lors d'une seconde compilation.
  const raw=(await readFile(worker,'utf8')).replace(/\/\* build \*\/.*?\/\* end \*\//,'/* build */null/* end */')
  const version=createHash('sha256').update(raw).update(JSON.stringify(hashes)).digest('hex').slice(0,24)
  return raw.replace('/* build */null','/* build */'+JSON.stringify({version,hashes}))
}
export function versionedWorker(){
  return pending??=compile().finally(()=>{pending=null})
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  await writeFile(worker,await versionedWorker())
