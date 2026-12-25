// Lecture d’un nuage de points hors de l’écran · tout reste sur l’appareil.
importScripts('/plan-cloud.js','/plan-model.js')
const engine=()=>{
  importScripts('/laz/laz-perf.js','/laz/laz-perf.wasm.js')
  return createLazPerf({wasmBinary:Uint8Array.from(atob(self.LAZ_WASM),c=>c.charCodeAt(0))})
}
// Les faces ne sont lues que pour l’écran qui les affiche.
const model=async(text,options)=>({...await planCloud.obj(text,options),...(options?.model?{model:planModel.parse(text,{up:options.up})}:{})})
self.onmessage=async({data:{file,ext,options}})=>{
  let last=-1;const tell=n=>{if(n!==last){last=n;postMessage({progress:n})}}
  try{
    // Un fichier LAS peut contenir des points compressés : l’en-tête décide.
    const packed=ext!=='obj'&&planCloud.header(new DataView(await file.slice(0,375).arrayBuffer())).packed
    if(packed&&file.size>200*1024*1024)throw Error('Fichier LAZ de 200 Mo au maximum.')
    postMessage({result:ext==='obj'?await model(await file.text(),options):packed?await planCloud.laz(await file.arrayBuffer(),options,tell,engine):await planCloud.las((a,b)=>file.slice(a,b).arrayBuffer(),file.size,options,tell)})
  }catch(e){postMessage({error:typeof e==='number'||!e?.message?'Fichier LAZ illisible.':/memory|allocat/i.test(e.message)?'Mémoire insuffisante pour ce fichier.':e.message})}
}
