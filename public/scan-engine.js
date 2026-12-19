// A single worker per document. Pixels and OCR stay on this device.
;(() => {
  const base = '/ocr/'
  const labels = {idNumber:'N° de pièce',lastName:'Nom',firstName:'Prénoms',birthDate:'Date de naissance',birthPlace:'Lieu de naissance',nationality:'Nationalité'}
  async function recognize(images, progress = () => {}, signal) {
    const cancelled=()=>new DOMException('Lecture annulée.', 'AbortError')
    if(signal?.aborted)throw cancelled()
    if (!images.length) return []
    const simd = WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]))
    let worker, timer, abort
    let expired = false
    const timeout = new Promise((_,reject) => {
      abort=()=>{ expired=true;reject(cancelled()) }
      signal?.addEventListener('abort',abort,{once:true})
      timer = setTimeout(() => {
        expired = true
        reject(Error('Lecture trop longue. Recadrez la pièce ou utilisez la saisie manuelle.'))
      }, 60000)
    })
    const read = async () => {
      progress('Préparation du lecteur local…')
      worker = await Tesseract.createWorker('fra', 1, {
        gzip:false, workerBlobURL:false, workerPath:base+'worker.min.js',
        corePath:base+'tesseract-core-'+(simd?'simd-':'')+'lstm.wasm.js',
        langPath:base.slice(0,-1), cacheMethod:'none'
      })
      if (expired) return worker.terminate()
      const results = []
      for (const image of images) {
        progress('Lecture de la face '+(results.length+1)+' sur '+images.length+'…')
        let source = image
        if (image instanceof Blob) {
          const photo = new Image()
          const url = URL.createObjectURL(image)
          try {
            photo.src = url
            try { await photo.decode() }
            catch { throw Error('Face '+(results.length+1)+' illisible. Essayez une image JPEG ou PNG.') }
            if (expired) return
            if (!photo.naturalWidth || !photo.naturalHeight || photo.naturalWidth * photo.naturalHeight > 64000000)
              throw Error('Image trop grande ou illisible. Recadrez la pièce.')
            const ratio = Math.min(1, 2000/Math.max(photo.naturalWidth,photo.naturalHeight))
            source = document.createElement('canvas')
            source.width = Math.max(1,Math.round(photo.naturalWidth*ratio))
            source.height = Math.max(1,Math.round(photo.naturalHeight*ratio))
            const ctx = source.getContext('2d')
            ctx.fillStyle = 'white'
            ctx.fillRect(0,0,source.width,source.height)
            ctx.drawImage(photo,0,0,source.width,source.height)
          } finally { URL.revokeObjectURL(url) }
        }
        const {data} = await worker.recognize(source)
        if (expired) return
        results.push({text:data.text.slice(0,4000),confidence:data.confidence/100})
      }
      return results
    }
    try { return await Promise.race([read(),timeout]) }
    finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort',abort)
      await worker?.terminate()
    }
  }

  function extract(pages) {
    const {parseMrz,parseIdText} = globalThis.LogisIdentity
    const fields = {}, warnings = new Set()
    let mrz = false, invalid = false
    for (const {text} of pages) {
      const zone = parseMrz(text)
      const visual = parseIdText(text)
      const trusted = zone?.mrzChecksValid === true
      if (zone) mrz = true
      if (zone?.mrzChecksValid === false) invalid = true
      if (invalid) warnings.add('Contrôle de la zone MRZ non valide. Vérifiez les valeurs sur la pièce.')
      const read = trusted ? {...visual,...zone} : {...zone,...visual}
      for (const [key,value] of Object.entries(read)) {
        if (!value || ['format','mrzChecksValid','mrz'].includes(key)) continue
        if (fields[key] && fields[key] !== value && labels[key]) warnings.add(labels[key]+' à vérifier sur les deux faces.')
        if (!fields[key] || (trusted && zone[key])) fields[key] = value
      }
    }
    if (!Object.keys(fields).length) warnings.add('Aucun champ reconnu. Reprenez la photo de face, sans reflet, ou saisissez les champs.')
    return {fields,warnings:[...warnings],source:mrz?'OCR + MRZ':'Lecture locale',confidence:Math.min(invalid?0.45:1,...pages.map(p=>p.confidence||0))}
  }
  globalThis.LogisScan = { recognize, extract, labels }
})()
