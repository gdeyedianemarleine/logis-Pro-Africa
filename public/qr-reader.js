// Lecteur de QR commun · lecteur du navigateur s’il existe, sinon lecteur local (jsqr.js). Aucune image ne quitte l’appareil.
;(()=>{
  let engine=null
  const local=()=>engine||=new Promise((ok,no)=>{if(globalThis.jsQR)return ok(globalThis.jsQR);const s=document.createElement('script');s.src='/jsqr.js';s.onload=()=>ok(globalThis.jsQR);s.onerror=()=>{engine=null;no(Error('Lecteur de QR non chargé. Vérifiez la connexion.'))};document.head.append(s)})
  let native
  // Un navigateur peut annoncer le lecteur sans savoir lire les QR.
  const built=()=>native??=(async()=>{try{return 'BarcodeDetector' in globalThis&&(await BarcodeDetector.getSupportedFormats()).includes('qr_code')?new BarcodeDetector({formats:['qr_code']}):null}catch{return null}})()
  const canvas=()=>{const c=document.createElement('canvas');return [c,c.getContext('2d',{willReadFrequently:true})]}
  function look(read,c,x,source,sx,sy,sw,sh,side,options){
    const k=Math.min(1.6,side/Math.max(sw,sh));c.width=Math.max(1,Math.round(sw*k));c.height=Math.max(1,Math.round(sh*k));x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(source,sx,sy,sw,sh,0,0,c.width,c.height)
    return read(x.getImageData(0,0,c.width,c.height).data,c.width,c.height,options)?.data||null
  }
  // Plusieurs tailles, puis chaque quart de l’image : un petit QR en bas de page reste lisible.
  async function codes(source,w,h){
    const read=await local(),found=new Set(),[c,x]=canvas(),add=(...a)=>{const t=look(read,c,x,source,...a);if(t)found.add(t)}
    for(const side of [900,1500])if(!found.size)add(0,0,w,h,side)
    for(const fx of [0,.4])for(const fy of [0,.4])add(w*fx,h*fy,w*.6,h*.6,1000)
    return [...found]
  }
  async function file(f){
    if(!f)return null
    if(f.size>25*1024*1024)throw Error('Photo trop lourde : 25 Mo au maximum.')
    let image;try{image=await createImageBitmap(f)}catch{throw Error('Cette image ne peut pas être lue.')}
    try{
      const quick=await built();if(quick)try{const [hit]=await quick.detect(image);if(hit?.rawValue)return hit.rawValue}catch{}
      const [hit]=await codes(image,image.width,image.height);if(!hit)throw Error('Aucun QR lisible sur la photo. Rapprochez-vous et évitez les reflets.');return hit
    }finally{image.close()}
  }
  // Fenêtre de lecture. « take » reçoit chaque texte lu et rend la phrase à afficher ; « once » ferme après une lecture réussie.
  function open({title,intro='',take,once=false}){
    const root=modal(title,`<div class="qrr">${intro}<video muted playsinline hidden aria-label="Image de la caméra"></video><p role="status" data-state>Ouverture de la caméra…</p><div class="ls-exports"><label class="btn lx-file">${icon('camera',16)} Utiliser une photo<input type="file" accept="image/*" capture="environment"></label><button type="button" class="btn" data-quit>Terminer</button></div><p class="ls-note">Le QR est lu sur cet appareil. L’image n’est ni gardée, ni envoyée.</p></div>`,520)
    const box=root.querySelector('.qrr'),video=box.querySelector('video'),state=box.querySelector('[data-state]'),dialog=el('dialog');let stream=null,busy=false,seen='',since=0,over=false
    const say=(text,bad)=>{state.textContent=text;state.classList.toggle('bad',!!bad)},stop=()=>{over=true;for(const t of stream?.getTracks()||[])t.stop();stream=null}
    dialog.addEventListener('close',stop,{once:true});box.querySelector('[data-quit]').onclick=()=>closeModal()
    async function got(text){
      // Le même QR resté devant la caméra n’est pas traité deux fois de suite.
      if(busy||text===seen&&Date.now()-since<5000)return
      busy=true;seen=text;since=Date.now();say('QR lu, contrôle en cours…')
      try{const m=await take(text);if(over||!box.isConnected)return;say(m||'QR lu.');if(once)closeModal()}catch(e){if(box.isConnected)say(e.message,true)}finally{since=Date.now();busy=false}
    }
    box.querySelector('input').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;seen='';say('Lecture de la photo…');try{await got(await file(f))}catch(err){say(err.message,true)}}
    ;(async()=>{
      if(!navigator.mediaDevices?.getUserMedia)return say('Caméra indisponible ici. Utilisez une photo.')
      try{const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment',width:{ideal:1280}},audio:false});if(over||!box.isConnected){for(const t of s.getTracks())t.stop();return}stream=s}catch{if(!over)say('Caméra refusée ou absente. Utilisez une photo.');return}
      video.srcObject=stream;video.hidden=false;try{await video.play()}catch{};if(over)return;say('Placez le QR devant la caméra.')
      const quick=await built();let read=null;try{if(!quick)read=await local()}catch(e){return say(e.message,true)}
      const [c,x]=canvas()
      while(!over&&box.isConnected){
        if(!busy&&video.videoWidth)try{const text=quick?(await quick.detect(video))[0]?.rawValue:look(read,c,x,video,0,0,video.videoWidth,video.videoHeight,800,{inversionAttempts:'dontInvert'});if(text)await got(text)}catch{}
        await new Promise(r=>setTimeout(r,180))
      }
      stop()
    })()
  }
  globalThis.qrReader=Object.freeze({codes,file,open})
})()
