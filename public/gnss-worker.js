// Calcul RTKLIB hors du fil de l’écran. Les fichiers restent dans la mémoire de l’appareil.
importScripts('/rtklib/rtklib.js')
onmessage=async({data:{files,runs}})=>{
  try{
    const out=[]
    for(const conf of runs){
      // Une instance neuve par passage : RTKLIB garde des variables globales.
      const lib=await createRtklib({print(){},printErr(){}})
      lib.FS.writeFile('/options.conf',conf)
      const names=files.map((bytes,i)=>{const n='/entree'+i+'.rnx';lib.FS.writeFile(n,bytes);return n})
      const code=lib.callMain(['-k','/options.conf','-o','/sortie.pos',...names])
      if(code||!lib.FS.analyzePath('/sortie.pos').exists)throw Error('RTKLIB n’a produit aucun résultat (code '+code+').')
      out.push(lib.FS.readFile('/sortie.pos',{encoding:'utf8'}))
      postMessage({done:out.length,total:runs.length})
    }
    postMessage({result:out})
  }catch(e){postMessage({error:/memory|OOM/i.test(e?.message||'')?'Mémoire insuffisante sur cet appareil. Découpez la session.':String(e?.message||e)})}
}
