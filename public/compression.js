// Les plafonds concernent les octets binaires avant l'encodage en base64.
// Le serveur limite chaque face et pièce de bien à 500 000 caractères.
;(() => {
  const MAX = 20 * 1024 * 1024
  const ATTACHMENT = 365 * 1024
  function verify(file) {
    if (!(file instanceof Blob) || !file.size || file.size > MAX) throw Error('Choisissez un fichier non vide de 20 Mo maximum.')
  }
  function sizes(originalBytes, compressedBytes) {
    return {
      originalBytes, compressedBytes,
      originalKb: Math.ceil(originalBytes/1024), compressedKb: Math.ceil(compressedBytes/1024),
      savedPercent: Math.max(0, Math.min(99, Math.round(100*(1-compressedBytes/originalBytes))))
    }
  }
  function summary(...items) {
    const input = items.reduce((n,x)=>n+x.originalBytes,0)
    const output = items.reduce((n,x)=>n+x.compressedBytes,0)
    const format = n => n < 1024 ? n+' o' : (n/1024).toLocaleString('fr-FR',{maximumFractionDigits:1})+' Ko'
    const saved = sizes(input,output).savedPercent
    return format(input)+' → '+format(output)+' · '+(saved ? 'Gain de '+saved+' %' :
      output > input ? 'Copie plus volumineuse' : output === input ? 'Taille inchangée' : 'Gain inférieur à 1 %')
  }
  function asDataUrl(blob) {
    return new Promise((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result)
      reader.onerror=()=>reject(Error('Lecture impossible.'))
      reader.readAsDataURL(blob)
    })
  }
  function encode(canvas,type,q) {
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?.size ? resolve(blob) :
      reject(Error('Encodage impossible. Utilisez un cliché plus petit.')),type,q))
  }
  async function compress(file,{category='photo',maxBytes=ATTACHMENT,maxDim,jpegOnly=false}={}) {
    verify(file)
    const paper=category==='document'||category==='id_card'
    if(!/^image\/(png|jpe?g|webp|heic|heif)$/i.test(file.type))throw Error('Choisissez une image JPEG, PNG ou WebP.')
    if(!Number.isFinite(maxBytes)||maxBytes<=0)throw Error('Taille limite invalide.')
    const url=URL.createObjectURL(file)
    const image=new Image()
    const canvas=document.createElement('canvas')
    try {
      image.src=url
      try {await image.decode()} catch {throw Error('Image illisible. Essayez une photo JPEG ou PNG.')}
      const {naturalWidth:w,naturalHeight:h}=image
      if(!w||!h||w*h>64000000)throw Error('Image trop grande ou illisible. Recadrez le sujet.')
      const longest=Math.max(w,h)
      const upper=Math.min(longest,maxDim||(paper?2400:1600))
      const target=Math.min(maxBytes,Math.floor(file.size*.2))
      const limits=paper?[upper,2000,1800,1600]:[upper,1440,1280,1024,850,720,600,480]
      let best
      const ctx=canvas.getContext('2d',{alpha:false})
      if(!ctx)throw Error('Traitement des images indisponible.')
      for(const side of new Set(limits.filter(d=>d<=upper))){
        canvas.width=Math.max(1,Math.round(w*side/longest))
        canvas.height=Math.max(1,Math.round(h*side/longest))
        ctx.fillStyle='#fff'
        ctx.fillRect(0,0,canvas.width,canvas.height)
        ctx.imageSmoothingQuality='high'
        ctx.drawImage(image,0,0,canvas.width,canvas.height)
        // Une nouvelle image sans les métadonnées EXIF évite de publier les coordonnées GPS.
        const candidates=paper ? [['image/png'],['image/webp',.94],['image/jpeg',.91],['image/webp',.84],['image/jpeg',.83]]
          : [['image/jpeg',.86],['image/webp',.81],['image/jpeg',.76],['image/jpeg',.68]]
        for(const [type,quality] of candidates){
          if(jpegOnly && type!=='image/jpeg')continue
          if(type==='image/png' && file.type!=='image/png')continue
          const blob=await encode(canvas,type,quality)
          if(blob.type!==type)continue
          if(!best||blob.size<best.blob.size)best={blob,width:canvas.width,height:canvas.height}
          if(blob.size<=target)break
          // Pour les pièces, privilégier une copie sans perte ou haute qualité
          // à la résolution maximale compatible avec le formulaire.
          if(paper && blob.size<=maxBytes && (type==='image/png'||quality>=.9))break
        }
        if(best?.blob.size<=maxBytes && (paper||best.blob.size<=target||side<=Math.min(upper,1024)))break
      }
      if(!best||best.blob.size>maxBytes)throw Error(paper ?
        'Pièce trop volumineuse pour rester lisible. Recadrez les marges et réessayez.' :
        'Photo trop volumineuse. Recadrez le sujet et réessayez.')
      return {...sizes(file.size,best.blob.size),width:best.width,height:best.height,dataUrl:await asDataUrl(best.blob)}
    } finally {
      URL.revokeObjectURL(url)
      canvas.width=canvas.height=0
    }
  }

  // Les archives n'empruntent jamais le chemin de l'OCR. La pièce originale,
  // y compris ses signatures éventuelles, se retrouve octet pour octet dans le ZIP.
  async function archive(file) {
    verify(file)
    const name=String(file.name||'document').split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f]/g,'_')
    if(!name||/^\.+$/.test(name)||Object.hasOwn(Object.prototype,name))throw Error('Renommez le fichier avant de le compresser.')
    const bytes=new Uint8Array(await file.arrayBuffer())
    const zipped=fflate.zipSync({[name]:bytes},{level:6})
    return {...sizes(file.size,zipped.byteLength),name:name+'.zip',blob:new Blob([zipped],{type:'application/zip'})}
  }
  function mountArchive(root) {
    root.innerHTML=`<details class="lp-card"><summary>Créer un ZIP sans perte · PDF et autres fichiers</summary>
      <div class="stack" style="margin-top:12px;overflow-wrap:anywhere">
        <small>Le fichier reste sur cet appareil. L’original est conservé. Une pièce déjà compressée peut produire un ZIP plus grand.</small>
        <label>Fichier à compresser · 20 Mo maximum<input type="file" data-zip-file style="width:100%"></label>
        <output role="status"></output>
        <button type="button" class="btn" data-zip-save hidden>Télécharger le ZIP</button>
      </div></details>`
    const input=root.querySelector('input'),save=root.querySelector('button'),status=root.querySelector('output')
    let version=0
    input.onchange=async()=>{
      const file=input.files[0],id=++version
      save.hidden=true
      save.onclick=null
      status.textContent=''
      if(!file)return
      status.textContent='Compression locale en cours…'
      try {
        const result=await archive(file)
        if(id!==version||!root.isConnected)return
        status.textContent=summary(result)
        save.hidden=false
        save.onclick=()=>{
          const link=document.createElement('a')
          link.href=URL.createObjectURL(result.blob)
          link.download=result.name
          link.click()
          setTimeout(()=>URL.revokeObjectURL(link.href),30000)
        }
      }catch(e){if(id===version)status.textContent=e.message}
    }
  }
  window.LogisCompression=Object.freeze({compress,summary,archive,mountArchive})
  window.compressPhoto80=(file,maxDim=1280)=>compress(file,{maxDim,jpegOnly:true})
})()
