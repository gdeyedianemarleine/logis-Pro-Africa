// Terminal sans compte. Les images, le texte reconnu et la cible restent en mémoire.
;(()=>{
  const $=id=>document.getElementById(id)
  const bridge=window.Capacitor?.Plugins?.LogisScanner
  const native=typeof bridge?.scan==='function'&&typeof bridge.request==='function'
  const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/i.test(s)
  const published='https://gestlocatif.vercel.app'
  const kinds={
    cni:['Carte nationale d’identité',true,'Cadrez les quatre coins. Ajoutez le verso avec sa zone de lecture.'],
    permis:['Permis de conduire',true,'Photographiez les deux faces, sans reflet sur le numéro et les dates.'],
    passeport:['Passeport',true,'Ouvrez la page avec photo. Gardez les deux lignes de caractères du bas visibles.'],
    acte:['Acte d’état civil',true,'Cadrez toute la page, y compris l’en-tête, les mentions et les signatures.'],
    document:['Document',true,'Alignez les bords de la feuille. Ajoutez le verso si nécessaire.'],
    photo:['Photo du bien',false,'Évitez les visages, les plaques et les documents personnels.']
  }
  const categories={id_card:['cni','permis','passeport','acte'],document:['document','acte'],photo:['photo']}
  const kind=()=>kinds[$('docKind').value]
  let session=null,images=['',''],side=0,stream=null,cameraRequest=0,version=0,expiry,reading=null
  function report(text,error=false){
    $('sendMsg').textContent=text
    $('sendMsg').classList.toggle('error',error)
  }
  function stop(){
    cameraRequest++
    stream?.getTracks().forEach(t=>t.stop())
    stream=null
    $('video').srcObject=null
    $('video').hidden=$('snapLiveBtn').hidden=true
    $('liveCamBtn').textContent='Caméra directe'
  }
  function wipe(){
    version++
    stop()
    clearTimeout(expiry)
    session?.ocr?.abort()
    reading=null
    session=null
    side=0
    images=['','']
    $('previewImg').removeAttribute('src')
    $('previewImg').hidden=true
    $('docLabel').value=$('mrzInput').value=$('fileInput').value=$('galleryInput').value=''
    $('ocrDetails').open=false
    $('readText').textContent=''
    $('sendBtn').disabled=true
    report('')
  }
  function reset(message=''){
    wipe()
    $('agencyTitle').textContent=$('sessionInfo').textContent=''
    $('pairErr').textContent=message
    $('extractResult').replaceChildren()
    $('extractResult').hidden=$('scanCard').hidden=true
    $('pairCard').hidden=false
    $('pairBtn').hidden=!native
    $('pairBtn').disabled=false
    $('statusPill').textContent='En attente'
  }
  function webTarget(url){
    const u=new URL(url)
    const local=['127.0.0.1','localhost','[::1]'].includes(u.hostname)&&u.protocol==='http:'
    const token=/^#token=([a-f0-9]{64})$/i.exec(u.hash)?.[1]
    if(u.origin!==(native?published:location.origin)||(!local&&u.protocol!=='https:')||
       u.username||u.password||u.pathname!=='/scanner.html'||u.search||!token)throw Error()
    return {origin:u.origin,token}
  }
  function parseQR(raw){
    if(typeof raw!=='string'||raw.length>1024)throw Error()
    if(raw.startsWith('https://'))return webTarget(raw)
    const {v,host,port,fingerprint,token}=JSON.parse(raw)
    if(!native||v!==1||!hex(token)||!hex(fingerprint)||!Number.isInteger(port)||port<1||port>65535||
       typeof host!=='string'||!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host))throw Error()
    const octets=host.split('.').map(Number)
    const [a,b]=octets
    if(octets.join('.')!==host||octets.some(n=>n>255)||!(a===10||a===172&&b>=16&&b<=31||a===192&&b===168))throw Error()
    return {host,port,fingerprint,token}
  }
  async function request(target,body){
    let result
    if(target.host){
      result=await bridge.request(body?{...target,body}:target)
    }else{
      const path='/api/scanner/pair/'+target.token+(body?'/upload':'')
      const response=await fetch(target.origin+path,{method:body?'POST':'GET',redirect:'error',credentials:'omit',
        cache:'no-store',referrerPolicy:'no-referrer',signal:window.AbortSignal?.timeout?.(45000),
        ...(body?{body:JSON.stringify(body),headers:{'Content-Type':'application/json'}}:{})})
      result={status:response.status,data:await response.json()}
    }
    if(!Number.isInteger(result?.status)||result.status<200||result.status>=300||result.data?.ok===false||!result.data){
      throw Object.assign(Error(),{status:result?.status})
    }
    return result.data
  }
  const swap=document.createElement('button')
  swap.type='button'
  swap.id='swapFaces'
  swap.hidden=true
  swap.textContent='Inverser le recto et le verso'
  $('faces').after(swap)
  swap.onclick=()=>{
    if(!session||!images.every(Boolean)||$('capture').disabled)return
    images.reverse()
    reading=null
    $('readText').textContent=''
    select(0)
    report('Faces inversées. Vérifiez les images avant de transmettre.')
  }
  function select(index){
    stop()
    side=index
    version++
    const both=kind()[1]
    $('faces').hidden=!both
    swap.hidden=!both||!images.every(Boolean)
    $('galleryInput').multiple=both
    $('galleryBtn').textContent=both?'Importer 1 ou 2 images':'Importer une image'
    $('tips').textContent=kind()[2]
    for(const [i,id] of ['frontSide','backSide'].entries()){
      $(id).textContent=(i?'Verso':'Recto')+(images[i]?' ✓':'')
      $(id).setAttribute('aria-pressed',String(i===side))
    }
    $('camPlaceholder').hidden=!!images[side]
    $('sideHint').textContent=both?(side?'Photographiez le verso.':'Commencez par le recto.'):'Cadrez la photo.'
    $('previewImg').hidden=!images[side]
    if(images[side])$('previewImg').src=images[side]
    else $('previewImg').removeAttribute('src')
    $('removeBtn').hidden=!images[side]
    const card=['cni','permis'].includes($('docKind').value)
    const action=session.category==='id_card'?'Lire et transmettre':'Transmettre'
    $('sendBtn').textContent=both
      ?action+(images[1]?' le recto et le verso':card?' le recto seul, sans verso':' le recto seul')
      :action+' au poste'
    $('sendBtn').disabled=!images[0]
    $('readBtn').disabled=!images[0]
    report('')
  }
  // Ne jamais afficher les messages bruts du transport (URL privée et jeton possibles).
  function connectionHelp(error,target){
    if([403,404,409,410].includes(error.status))return 'Accès refusé ou QR expiré. Demandez un nouveau QR au poste.'
    if(error.status===429)return 'Trop de tentatives. Attendez une minute avant de reprendre.'
    if(!target.host)return 'Espace partagé inaccessible. Vérifiez Internet et scannez à nouveau le QR du site.'
    if(error.message==='Certificat du poste non reconnu. Relisez le QR.')
      return 'Certificat non reconnu. Vérifiez la date et l’heure des appareils, puis demandez un nouveau QR. Ne transmettez rien en cas de doute.'
    if(error.message==='Connectez le téléphone au même réseau Wi-Fi que le poste.')
      return 'Wi-Fi incompatible. Connectez le téléphone au réseau privé du PC et vérifiez le réseau sélectionné sur le poste.'
    return 'Poste inaccessible. Gardez le scanner Windows ouvert. Vérifiez le réseau privé du PC, le Wi-Fi du téléphone et le pare-feu.'
  }
  async function pair(url){
    reset()
    const ticket=version
    $('pairBtn').disabled=true
    $('statusPill').textContent='Lecture du QR…'
    let target
    try{
      if(url)target=webTarget(url)
      else{
        const result=await bridge.scan()
        if(ticket!==version)return
        target=parseQR(result.text)
      }
    }catch{
      if(ticket===version)reset(url?'Lien du scanner invalide. Utilisez le QR affiché par votre agence.':
        'Lecture annulée ou QR incompatible. Autorisez la caméra et visez le QR du scanner de votre poste.')
      return
    }
    try{
      $('statusPill').textContent='Connexion…'
      const data=await request(target)
      if(ticket!==version)return
      const end=Number(data.expiresAt)||Date.parse(data.expiresAt)
      if(data.status!=='waiting'||!Number.isFinite(end)||end<=Date.now())return reset('Session expirée ou utilisée. Générez un nouveau QR sur le poste.')
      if(!Object.prototype.hasOwnProperty.call(categories,data.category))return reset('Type de pièce inconnu. Relancez le scanner du poste.')
      session={target,end,category:data.category,config:data.config||{}}
      const identity=session.category==='id_card'
      $('docKind').replaceChildren(...categories[data.category].map(k=>new Option(kinds[k][0],k)))
      $('docKind').disabled=categories[data.category].length===1
      $('agencyTitle').textContent=data.agencyName||'Poste LOGIS PRO AFRICA'
      const destination=target.host?'Ce poste · Réseau local · '+target.host:'Espace partagé · '+new URL(target.origin).hostname
      $('sessionInfo').textContent=destination+' · Session unique jusqu’à '+new Date(end).toLocaleTimeString('fr-FR')
      $('pairCard').hidden=true
      $('statusPill').textContent='Connecté'
      $('changePairBtn').textContent='Changer'
      $('scanCard').hidden=$('capture').hidden=$('capture').disabled=$('changePairBtn').disabled=false
      $('ocrDetails').hidden=data.category==='photo'
      $('mrzLabel').hidden=!identity
      $('privacy').textContent=identity?'Lecture sur le téléphone. Seule la transmission envoie les images et le texte au poste indiqué.':'Le poste reçoit les images et leur libellé. Le texte que vous consultez ici reste sur le téléphone.'
      select(0)
      expiry=setTimeout(()=>reset('Session expirée. Demandez un nouveau QR au poste.'),end-Date.now())
    }catch(e){
      if(ticket===version)reset(connectionHelp(e||{},target))
    }
  }
  function encodePhoto(source){
    const w=source.videoWidth||source.naturalWidth,h=source.videoHeight||source.naturalHeight
    if(!w||!h||w*h>64000000)throw Error()
    const canvas=document.createElement('canvas')
    const ctx=canvas.getContext('2d',{alpha:false})
    // Les fiches client et bien autorisent 500 000 caractères par face, base64 compris.
    const cap=Math.min(Number(session.config.maxPhotoKb)||1500,365)*1024
    const paper=session.category!=='photo'
    const longest=Math.max(w,h)
    const sizes=paper?[1800,1600,1440,1280]:[1800,1440,1152,960,720,540]
    for(const dim of new Set(sizes.map(n=>Math.min(longest,n)))){
      const scale=dim/longest
      canvas.width=Math.round(w*scale)
      canvas.height=Math.round(h*scale)
      ctx.fillStyle='#fff'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(source,0,0,canvas.width,canvas.height)
      const floor=paper ? .78 : .6
      const quality=Math.min(.95,Math.max(floor,Number(session.config.defaultDocumentQuality)||.85))
      for(const q of new Set([quality,Math.max(floor,quality-.1),floor])){
        const jpeg=canvas.toDataURL('image/jpeg',q)
        if(jpeg.startsWith('data:image/jpeg;base64,')&&jpeg.length*.75<cap)return jpeg
      }
    }
    throw Error()
  }
  function acceptPhotos(photos,originalBytes=0){
    if(photos.length===2){
      images=photos
      side=0
    }else images[side]=photos[0]
    reading=null
    $('readText').textContent=$('mrzInput').value=''
    select(side)
    if(photos.length===2)report('Recto et verso importés. Vérifiez leur ordre avant de transmettre.')
    else if(kind()[1]&&!images[1])report('Recto prêt. Choisissez Verso pour ajouter l’autre face.')
    if(!images[0])report('Ajoutez le recto pour transmettre cette pièce.')
    if(originalBytes){
      const bytes=photos.reduce((sum,jpeg)=>{
        const data=jpeg.split(',')[1]
        return sum+data.length*.75-(data.endsWith('==')?2:data.endsWith('=')?1:0)
      },0)
      const gain=Math.round(100*(1-bytes/originalBytes))
      const note=gain>0?'Gain de '+Math.min(gain,99)+' %':gain<0?'Copie plus volumineuse':'Taille comparable'
      report([$('sendMsg').textContent,Math.ceil(originalBytes/1024)+' Ko → '+Math.ceil(bytes/1024)+' Ko · '+note].filter(Boolean).join(' '))
    }
  }
  function busy(value){
    $('capture').disabled=value
    $('changePairBtn').disabled=value
  }
  async function process(send){
    if(!session||!images[0]||$('capture').disabled)return
    const current=session
    const identity=current.category==='id_card'
    stop()
    busy(true)
    let uploading=false
    try{
      if((identity||!send)&&!reading){
        current.ocr=new AbortController()
        const pages=await LogisScan.recognize(images.filter(Boolean),s=>{if(session===current)report(s)},current.ocr.signal)
        if(session!==current)return
        reading=pages
      }
      if(!send){
        $('readText').textContent=reading.map(p=>p.text).join('\n').trim()||'Aucun texte reconnu. Reprenez la photo.'
        report('Lecture locale terminée. Vérifiez la pièce avant l’envoi.')
        return
      }
      if(Date.now()>=current.end)return reset('Session expirée. Demandez un nouveau QR.')
      const mrzText=identity?$('mrzInput').value.trim():''
      const pages=identity?reading.slice():[]
      if(mrzText)pages.push({text:mrzText})
      report('Transmission en cours…')
      uploading=true
      const data=await request(current.target,{category:current.category,label:$('docLabel').value.trim()||kind()[0],
        imageDataUrl:images[0],backImageDataUrl:images[1],pages,mrzText,rawText:mrzText})
      if(session!==current)return
      if(!data.ok)throw Error()
      wipe()
      $('capture').hidden=true
      $('statusPill').textContent='Transmis'
      $('sessionInfo').textContent='Session terminée'
      $('changePairBtn').disabled=false
      $('changePairBtn').textContent='Nouveau scan'
      $('extractResult').textContent=identity?'Pièce reçue. Vérifiez les informations reconnues sur le poste avant de les enregistrer.':'Image reçue sur le poste.'
      $('extractResult').hidden=false
    }catch(e){
      if(session!==current)return
      if([403,404,409,410].includes(e.status))return reset('Session close. Vérifiez la réception sur le poste avant tout nouvel essai.')
      if(uploading&&e.status===413)return report('Photo trop volumineuse. Recadrez la pièce puis recommencez.',true)
      if(uploading&&e.status===429)return report(connectionHelp(e,current.target),true)
      report(uploading?'Transmission non confirmée. Vérifiez la réception sur le poste avant de réessayer.':'Lecture impossible. Vérifiez l’éclairage et reprenez la photo.',true)
    }finally{
      if(session===current)busy(false)
    }
  }
  for(const id of ['fileInput','galleryInput'])$(id).onchange=async event=>{
    const files=Array.from(event.target.files)
    event.target.value=''
    if(!session||!files.length||$('capture').disabled)return
    if(files.length>(kind()[1]&&id==='galleryInput'?2:1))return report('Trop d’images. Vérifiez votre sélection.',true)
    if(files.some(file=>!file.size||file.size>20*1024*1024||!/^image\/(jpe?g|png|webp|heic|heif)$/i.test(file.type)))return report('Choisissez des images de 20 Mo maximum au format JPEG, PNG ou WebP.',true)
    const ticket=++version
    const current=session
    busy(true)
    try{
      // Ne remplacer aucune des deux faces si la seconde ne peut pas être lue.
      const photos=[]
      for(const file of files){
        const image=new Image()
        const url=URL.createObjectURL(file)
        try{
          image.src=url
          await image.decode()
          if(ticket!==version||session!==current)return
          photos.push(encodePhoto(image))
        }finally{URL.revokeObjectURL(url)}
      }
      acceptPhotos(photos,files.reduce((sum,file)=>sum+file.size,0))
    }catch{if(ticket===version)report('Image illisible ou trop lourde. Aucune face remplacée. Recadrez la pièce ou essayez un fichier JPEG ou PNG.',true)}
    finally{if(session===current)busy(false)}
  }
  $('frontSide').onclick=()=>select(0)
  $('backSide').onclick=()=>select(1)
  $('removeBtn').onclick=()=>{images[side]='';reading=null;$('readText').textContent=$('mrzInput').value='';select(side)}
  $('docKind').onchange=()=>{
    images=['',''];reading=null
    $('readText').textContent=$('docLabel').value=$('mrzInput').value=''
    select(0)
  }
  // Un appareil photo externe peut refuser l'ouverture si le WebView garde le capteur.
  function choosePhoto(id){
    if(!session||$('capture').disabled)return
    select(side)
    $(id).click()
  }
  $('nativeCamBtn').onclick=()=>choosePhoto('fileInput')
  $('galleryBtn').onclick=()=>choosePhoto('galleryInput')
  $('liveCamBtn').onclick=async()=>{
    if(stream)return select(side)
    const ticket=++cameraRequest
    try{
      const live=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920}}})
      if(ticket!==cameraRequest||!session||$('capture').disabled||document.hidden)return live.getTracks().forEach(t=>t.stop())
      const track=live.getVideoTracks()[0]
      if(!track||track.readyState==='ended'){
        live.getTracks().forEach(t=>t.stop())
        throw Error()
      }
      stream=live
      swap.hidden=true
      track.addEventListener('ended',()=>{
        if(stream!==live||!session)return
        select(side)
        report('Caméra interrompue. Relancez-la ou importez une photo.',true)
      },{once:true})
      $('video').srcObject=live
      $('video').hidden=$('snapLiveBtn').hidden=false
      $('liveCamBtn').textContent='Fermer la caméra'
      $('camPlaceholder').hidden=$('previewImg').hidden=$('removeBtn').hidden=true
      $('sendBtn').disabled=$('readBtn').disabled=true
    }catch{if(ticket===cameraRequest)report('Caméra inaccessible. Autorisez la caméra ou importez une photo.',true)}
  }
  $('snapLiveBtn').onclick=()=>{try{acceptPhotos([encodePhoto($('video'))])}catch{report('Capture impossible. Attendez la mise au point ou recadrez la pièce pour réduire sa taille.',true)}}
  $('readBtn').onclick=()=>process(false)
  $('sendBtn').onclick=()=>process(true)
  $('pairBtn').onclick=()=>pair()
  $('changePairBtn').onclick=()=>native?pair():reset()
  addEventListener('pagehide',()=>reset())
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
      if(stream)select(side)
      else cameraRequest++
    }
    if(session&&Date.now()>=session.end)reset('Session expirée. Demandez un nouveau QR.')
  })
  function launch(){
    const url=location.href
    const fragment=location.hash
    if(fragment||location.search)history.replaceState(null,'',location.pathname)
    if(fragment)return pair(url)
    if(native){
      $('pairHelp').textContent='Ce poste exige le Wi-Fi privé de l’agence. L’espace partagé nécessite Internet. Visez le QR affiché par le scanner.'
      pair()
    }else if(window.Capacitor?.getPlatform?.()==='android'){
      $('pairHelp').textContent='Installez une version de l’APK intégrant le lecteur QR.'
      reset('Lecteur Android indisponible. Mettez à jour l’application ou utilisez le QR de l’espace partagé dans le navigateur.')
    }else reset()
  }
  addEventListener('hashchange',launch)
  launch()
})()
