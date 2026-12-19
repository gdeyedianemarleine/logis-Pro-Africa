// Compiler une référence indépendante des fichiers copiés par Capacitor.
// Le vérificateur Java compare ensuite tous les octets du paquet à cette référence.
import {transform} from 'esbuild'
import {cp,readFile,writeFile,readdir,rm} from 'node:fs/promises'
const original=new URL('../public/',import.meta.url)
const reference=new URL('node_modules/.logis-web/',import.meta.url)
const assets=new URL('android/app/src/main/assets/public/',import.meta.url)
await rm(reference,{recursive:true,force:true})
await cp(original,reference,{recursive:true})
const polyfills=await readFile(new URL('node_modules/core-js-bundle/minified.js',import.meta.url),'utf8')
const pako=await readFile(new URL('node_modules/pako/dist/pako_inflate.min.js',import.meta.url),'utf8')
const dom=await readFile(new URL('webview-compat.js',import.meta.url),'utf8')
await cp(new URL('node_modules/pako/LICENSE',import.meta.url),new URL('pako.LICENSE.txt',reference))
await writeFile(new URL('webview-compat.js',reference),[polyfills,pako,dom].join('\n;\n')+ `
;if (self.crypto && !crypto.randomUUID) crypto.randomUUID=function(){
  const bytes=crypto.getRandomValues(new Uint8Array(16))
  bytes[6]=(bytes[6]&15)|64
  bytes[8]=(bytes[8]&63)|128
  return Array.from(bytes,(n,i)=>([4,6,8,10].includes(i)?'-':'')+n.toString(16).padStart(2,'0')).join('')
}
`)
await cp(new URL('node_modules/core-js-bundle/LICENSE',import.meta.url),new URL('webview-compat.LICENSE.txt',reference))
for(const name of await readdir(original)){
  const file=new URL(name,reference)
  if(name.endsWith('.js')){
    const result=await transform(await readFile(file,'utf8'),{target:'chrome74',sourcefile:name,charset:'utf8'})
    await writeFile(file,result.code)
  }else if(['index.html','scanner.html','releve.html'].includes(name)){
    const html=await readFile(file,'utf8')
    if(!/<head>/i.test(html))throw Error(name)
    await writeFile(file,html.replace(/<head>/i,'<head><script src="/webview-compat.js"></script>'))
  }
}
await cp(reference,assets,{recursive:true})
