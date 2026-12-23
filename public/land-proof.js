// Preuves de terrain · photo gravée, vidéo courte, témoignage, visée d’une borne, enquête simplifiée et rapport illustré.
// Les fichiers restent sur l’appareil. Seules la légende, la position et l’empreinte rejoignent le registre.
;(()=>{
  const {mount,none,register,tag,can,person,create}=landPilot.kit,S=landStudio
  const nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d})
  const VIDEO=60,AUDIO=600,TABS=[['photo','Photo'],['video','Vidéo'],['audio','Témoignage'],['viser','Viser une borne'],['enquete','Enquête simplifiée'],['rapport','Rapport illustré']]
  const first=()=>({tab:'photo',form:{},shots:[],target:'',survey:{step:0,answers:{}},report:{type:'delimitation',photos:[]},lang:localStorage.getItem('logis_langue')||''})
  let m=first(),owner=null,live=null
  const options=(list,on)=>list.map(([v,n])=>`<option value="${esc(v)}" ${String(v)===String(on??'')?'selected':''}>${esc(n)}</option>`).join('')
  const position=()=>new Promise(ok=>navigator.geolocation?navigator.geolocation.getCurrentPosition(p=>ok({lat:+p.coords.latitude.toFixed(6),lon:+p.coords.longitude.toFixed(6),precision:Math.round(p.coords.accuracy)}),()=>ok(null),{enableHighAccuracy:true,timeout:9000,maximumAge:15000}):ok(null))
  const clock=()=>new Date().toTimeString().slice(0,5),stampOf=()=>new Date().toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'})
  const digest=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('')
  const save=(name,blob)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),20000)}
  const safeName=t=>String(t||'preuve').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,50).toLowerCase()||'preuve'

  // --- Caméra et micro · toujours coupés quand l’écran change ---------------------------------------
  function stop(){
    if(!live)return
    const l=live;live=null
    clearInterval(l.timer);if(l.watch!==undefined)navigator.geolocation.clearWatch(l.watch)
    for(const [n,f] of l.on||[])removeEventListener(n,f,true)
    if(l.recorder?.state==='recording')try{l.recorder.stop()}catch{}
    l.stream?.getTracks().forEach(t=>t.stop())
  }
  async function media(want){
    if(!navigator.mediaDevices?.getUserMedia)throw Error('Cet appareil ne donne pas accès à la caméra ou au micro. Ouvrez l’application en HTTPS.')
    try{return await navigator.mediaDevices.getUserMedia(want)}catch(e){throw Error(e.name==='NotAllowedError'?'Accès refusé. Autorisez la caméra ou le micro dans le navigateur.':'Caméra ou micro introuvable.')}
  }
  // Ferme tout si la personne quitte l’écran, change d’onglet ou met l’application en arrière-plan.
  const guard=root=>setInterval(()=>{if(!root.isConnected||page!=='foncier-preuves')stop()},500)

  // --- Enregistrement au registre -------------------------------------------------------------------------
  async function keep(blob,name,nature,where,more={}){
    const f=m.form,cells={objet:f.objet,nature,date:today(),heure:clock(),fichier:name,empreinte:await digest(blob),mission:+f.mission||null,parcelle:+f.parcelle||null,borne:f.borne||null,...(where?{lat:where.lat,lon:where.lon,precision:where.precision}:{}),...more}
    save(name,blob)
    if(!can('preuves','write'))return toast('Fichier enregistré sur l’appareil. Votre compte ne peut pas écrire au registre.')
    landGrid.add('preuves',[landSheets.clean('preuves',Object.fromEntries(Object.entries(cells).filter(([,v])=>v!==null&&v!=='')))])
    toast(where?'Preuve enregistrée':'Preuve enregistrée sans position GPS')
  }
  const need=()=>{if(!String(m.form.objet||'').trim())throw Error('Indiquez d’abord la légende.')}
  const fields=(extra='')=>{const ctx=landGrid.ctx(),f=m.form,list=(s,k)=>[['','Aucune'],...ctx.rows(s).slice(-300).reverse().map(r=>[r.id,r[k]])];return `<div class="ls-fields"><label class="wide">Légende<input name="objet" maxlength="200" value="${esc(f.objet||'')}" placeholder="Borne nord-est, clôture existante…"></label><label>Mission<select name="mission">${options(list('missions','objet'),f.mission)}</select></label><label>Parcelle<select name="parcelle">${options(list('parcelles','designation'),f.parcelle)}</select></label><label>Borne<input name="borne" maxlength="40" value="${esc(f.borne||'')}"></label>${extra}</div>`}

  // --- 1 · Photo -------------------------------------------------------------------------------------------
  async function bitmap(file,side){
    if(!/^image\//.test(file.type))throw Error('Choisissez une image.')
    const img=new Image(),url=URL.createObjectURL(file)
    try{img.src=url;try{await img.decode()}catch{throw Error('Image illisible.')}
      const k=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k))
      const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);return c
    }finally{URL.revokeObjectURL(url)}
  }
  function engrave(c,lines){
    const x=c.getContext('2d');let size=Math.max(14,Math.round(c.width/42))
    // La mention entière reste lisible : le texte rétrécit, il n’est jamais coupé.
    for(;size>9;size--){x.font='600 '+size+'px Arial,sans-serif';if(lines.every(l=>x.measureText(l).width<=c.width-size*1.4))break}
    x.font='600 '+size+'px Arial,sans-serif';const h=size*(lines.length*1.35+.7)
    x.fillStyle='rgba(6,40,32,.82)';x.fillRect(0,c.height-h,c.width,h);x.fillStyle='#fff';x.textBaseline='top'
    lines.forEach((l,i)=>x.fillText(l,size*.7,c.height-h+size*(.45+i*1.35),c.width-size*1.4))
  }
  async function shoot(files){
    try{
      need();busy('Position en cours…')
      const where=await position()
      for(const file of files){
        const c=await bitmap(file,2400),lines=S.caption({cabinet:state.agency[0].name,objet:m.form.objet,borne:m.form.borne,at:stampOf(),position:where});engrave(c,lines)
        const blob=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.88)),name=safeName(m.form.objet)+'-'+today()+'-'+Date.now().toString(36)+'.jpg'
        let share={};if(m.form.partage){busy('Partage de la copie réduite…');try{share={photo:await landPv.photo.send(blob)}}catch(e){toast('Copie non partagée : '+e.message,'error')}}
        await keep(blob,name,'Photo',where,share)
        const small=await bitmap(blob,1100);m.shots.unshift({src:small.toDataURL('image/jpeg',.8),legend:lines[0]});m.shots.length=Math.min(m.shots.length,24)
      }
      if(page==='foncier-preuves'&&m.tab==='photo')render()
    }catch(e){busy('');toast(e.message,'error')}
  }
  const busy=t=>{const s=document.querySelector('[data-status]');if(s)s.textContent=t}
  const photo=()=>`<section class="ls-panel">${fields()}<div class="ls-exports"><label class="btn primary lx-file">${icon('camera',18)} Prendre une photo<input type="file" data-shoot accept="image/*" capture="environment"></label><label class="btn lx-file">Choisir des images<input type="file" data-shoot accept="image/*" multiple></label></div><label class="lx-check"><input type="checkbox" name="partage" ${m.form.partage?'checked':''}> Partager une copie réduite avec l’agence, pour les rapports</label><p role="status" data-status></p>
    <p class="ls-note">Le cabinet, la légende, la date et la position sont gravés en bas de l’image. Ils sont relevés au moment de l’ajout, pas à la prise de vue d’une ancienne photo.</p></section>
    ${m.shots.length?`<section class="ls-panel"><header><h2>Photos de cette session</h2><small>${m.shots.length}</small></header><div class="lpr-shots">${m.shots.map(s=>`<img src="${s.src}" alt="${esc(s.legend)}">`).join('')}</div></section>`:''}`

  // --- 2 et 3 · Vidéo et témoignage ----------------------------------------------------------------------
  const format=list=>list.find(t=>globalThis.MediaRecorder?.isTypeSupported?.(t))
  async function record(kind){
    if(live?.recorder){live.recorder.stop();return}
    const user=sessionUser
    try{
      need();if(!globalThis.MediaRecorder)throw Error('Enregistrement impossible avec ce navigateur.')
      if(kind==='audio'){if(!String(m.form.personne||'').trim())throw Error('Indiquez la personne entendue.');if(!m.form.accord)throw Error('Recueillez d’abord l’accord de la personne.')}
      stop()
      const stream=await media(kind==='video'?{audio:true,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}}:{audio:true,video:false})
      if(page!=='foncier-preuves'||user!==sessionUser||m.tab!==kind){stream.getTracks().forEach(t=>t.stop());return}
      const type=format(kind==='video'?['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm']:['audio/mp4','audio/webm;codecs=opus','audio/ogg;codecs=opus']),chunks=[],recorder=new MediaRecorder(stream,{...(type?{mimeType:type}:{}),...(kind==='video'?{videoBitsPerSecond:2500000}:{})}),root=document.querySelector('.lpr'),began=Date.now(),max=kind==='video'?VIDEO:AUDIO
      const where=position(),mine=live={stream,recorder,timer:0}
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
      recorder.onstop=async()=>{
        const left=live!==mine;if(!left)stop()
        const blob=new Blob(chunks,{type:recorder.mimeType||type||''});if(!blob.size||user!==sessionUser)return
        try{const name=safeName(m.form.objet)+'-'+today()+'-'+Date.now().toString(36)+(/mp4/.test(blob.type)?kind==='video'?'.mp4':'.m4a':/ogg/.test(blob.type)?'.ogg':'.webm');await keep(blob,name,kind==='video'?'Vidéo':'Témoignage audio',await where,kind==='audio'?{personne:m.form.personne,accord:true}:{});if(page==='foncier-preuves'&&m.tab===kind)render()}catch(e){toast(e.message,'error')}
      }
      const video=document.querySelector('[data-live]');if(video){video.hidden=false;video.srcObject=stream;video.play().catch(()=>{})}
      recorder.start(1000)
      const button=document.querySelector('[data-record]');if(button){button.textContent='Arrêter et enregistrer';button.classList.add('ld-red')}
      mine.timer=setInterval(()=>{const s=Math.floor((Date.now()-began)/1000);busy('Enregistrement · '+Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+' sur '+max/60+' min');if(!root?.isConnected||page!=='foncier-preuves'||s>=max)recorder.state==='recording'&&recorder.stop()},400)
    }catch(e){toast(e.message,'error')}
  }
  const video=()=>`<section class="ls-panel">${fields()}<video data-live class="lpr-live" muted playsinline hidden></video><div class="ls-exports"><button type="button" class="btn primary" data-record="video">Filmer</button></div><p role="status" data-status></p><p class="ls-note">Une minute au maximum. Faites le tour du terrain et montrez les limites voisines. La position est inscrite au registre, pas sur l’image.</p></section>`
  const audio=()=>`<section class="ls-panel">${fields(`<label>Personne entendue<input name="personne" maxlength="120" value="${esc(m.form.personne||'')}"></label><label class="wide lx-check"><input type="checkbox" name="accord" ${m.form.accord?'checked':''}> La personne accepte d’être enregistrée et sait à quoi servira le témoignage</label>`)}<div class="ls-exports"><button type="button" class="btn primary" data-record="audio">Enregistrer le témoignage</button></div><p role="status" data-status></p><p class="ls-note">Dix minutes au maximum. L’enregistrement reste sur l’appareil : classez-le avec le dossier. La transcription n’est pas automatique.</p></section>`

  // --- 4 · Viser une borne ------------------------------------------------------------------------------------
  function targets(){
    const out=[]
    for(const r of landGrid.ctx().rows('parcelles')){
      const s=landGeo.shape(r);if(!s)continue
      if(s.closed)s.pts.slice(0,60).forEach((p,i)=>{const [lon,lat]=landGeo.lonlat(p);out.push({id:r.id+':'+i,plot:r.id,name:r.designation+' · sommet '+(i+1),lat,lon})})
      else{const [lon,lat]=landGeo.lonlat(s.at);out.push({id:r.id+':0',plot:r.id,name:r.designation,lat,lon})}
    }
    return out
  }
  async function look(){
    if(live){stop();return render()}
    try{
      const list=targets(),goal=list.find(t=>t.id===m.target)||list[0];if(!goal)throw Error('Aucun terrain localisé.')
      if(!navigator.geolocation)throw Error('Géolocalisation indisponible sur cet appareil.')
      // Sur iPhone, l’autorisation des capteurs doit suivre immédiatement le toucher.
      if(typeof DeviceOrientationEvent!=='undefined'&&DeviceOrientationEvent.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted')throw Error('Autorisez l’accès à la boussole.')
      const stream=await media({audio:false,video:{facingMode:{ideal:'environment'}}});if(page!=='foncier-preuves'||m.tab!=='viser'){stream.getTracks().forEach(t=>t.stop());return}
      stop();const box=document.querySelector('.lpr-aim'),v=box.querySelector('video'),mine=live={stream,on:[]}
      box.hidden=false;v.srcObject=stream;v.play().catch(()=>{});document.querySelector('[data-look]').textContent='Arrêter'
      const s={me:null,cap:null},others=list.filter(t=>t.plot===goal.plot),layer=box.querySelector('[data-layer]'),draw=box.querySelector('[data-limits]')
      const shape=landGeo.shape(landGrid.ctx().rows('parcelles').find(r=>r.id===goal.plot)||{}),ring=shape?.closed?shape.pts:[]
      const paint=()=>{
        if(live!==mine)return
        const fix=number(document.querySelector('[data-fix]')?.value)||0
        if(!s.me)return busy('Recherche de la position…')
        const d=S.toward(s.me,goal);if(s.cap===null)return busy('À '+far(d.distance)+'. Bougez le téléphone en forme de huit pour réveiller la boussole.')
        layer.innerHTML=others.map(t=>({t,a:S.aim(s.me,t,s.cap+fix)})).filter(x=>x.a.visible).map(({t,a})=>`<span class="lpr-pin ${t.id===goal.id?'on':''}" style="left:${(50+a.at*50).toFixed(1)}%"><b>${esc(t.name.split(' · ').at(-1))}</b>${far(a.distance)}</span>`).join('')
        // Limites du lot posées sur un sol plat, 1,5 m sous l’appareil, dans la partie visible de l’image.
        const W=box.clientWidth,H=box.clientHeight,vw=v.videoWidth||3,vh=v.videoHeight||4,k=Math.max(W/vw,H/vh),field=Math.min(100,Math.max(30,number(document.querySelector('[data-field]')?.value)||66)),flat=S.heading(0,s.beta,s.gamma)
        let drawn=0
        if(ring.length&&flat!==null){
          const L=landGis.lens({alpha:(flat-s.cap-fix+720)%360,beta:s.beta,gamma:s.gamma,turn:s.turn,view:field,width:vw*k,height:vh*k}),ox=(W-vw*k)/2,oy=(H-vh*k)/2,[x,y]=landCore.toUtm(s.me.lon,s.me.lat,30),at=ring.map(p=>[p[0]-x,p[1]-y,-1.5])
          draw.setAttribute('viewBox',`0 0 ${W} ${H}`)
          draw.innerHTML=at.map((p,i)=>{const g=L.line(p,at[(i+1)%at.length]);if(!g)return '';const [q,r]=g.map(z=>[z[0]+ox,z[1]+oy]);if(Math.max(q[0],r[0])<0||Math.min(q[0],r[0])>W||Math.max(q[1],r[1])<0||Math.min(q[1],r[1])>H)return '';drawn++;return `<line x1="${q[0].toFixed(1)}" y1="${q[1].toFixed(1)}" x2="${r[0].toFixed(1)}" y2="${r[1].toFixed(1)}"/>`}).join('')
        }else draw.innerHTML=''
        document.querySelector('[data-margin]').textContent=!ring.length?'Ce terrain n’a pas de contour : seul son point est affiché.':(drawn?'Limites affichées':'Aucune limite dans l’image, tournez-vous vers le terrain')+' · GPS ± '+nf(s.me.precision)+' m · boussole '+(s.sure===null?'précision non communiquée':'± '+nf(s.sure)+'°')+' · à 20 m, le tracé peut être décalé d’environ '+nf(s.me.precision+20*Math.tan((s.sure??10)*Math.PI/180))+' m'+(s.sure===null?' pour 10° d’erreur':'')
        const a=S.aim(s.me,goal,s.cap+fix);busy(far(a.distance)+' · '+(Math.abs(a.turn)<4?'droit devant':'tournez à '+(a.turn>0?'droite':'gauche')+' de '+Math.round(Math.abs(a.turn))+'°')+' · GPS ±'+Math.round(s.me.precision)+' m')
      }
      const turn=e=>{const angle=(screen.orientation?.angle??0);const cap=Number.isFinite(e.webkitCompassHeading)?(e.webkitCompassHeading+angle)%360:e.absolute&&e.alpha!==null?S.heading(e.alpha,e.beta,e.gamma):null;if(cap!==null){s.cap=cap;s.beta=e.beta;s.gamma=e.gamma;s.turn=angle;s.sure=Number.isFinite(e.webkitCompassAccuracy)&&e.webkitCompassAccuracy>=0?e.webkitCompassAccuracy:null;paint()}}
      for(const n of ['deviceorientationabsolute','deviceorientation']){addEventListener(n,turn,true);mine.on.push([n,turn])}
      mine.watch=navigator.geolocation.watchPosition(p=>{s.me={lat:p.coords.latitude,lon:p.coords.longitude,precision:p.coords.accuracy};paint()},()=>busy('Position introuvable. Allez à ciel ouvert.'),{enableHighAccuracy:true,maximumAge:2000})
      mine.timer=guard(box);paint()
    }catch(e){toast(e.message,'error')}
  }
  const number=v=>Number(String(v??'').replace(',','.')),far=d=>d>=1000?nf(d/1000,2)+' km':nf(d,d<20?1:0)+' m'
  function viser(){
    const list=targets();if(!list.length)return none('Aucun terrain localisé. Ajoutez un contour ou une position à une parcelle.')
    return `<section class="ls-panel"><div class="ls-fields"><label class="wide">Point à retrouver<select data-target>${options(list.slice(0,2000).map(t=>[t.id,t.name]),m.target)}</select></label><label>Correction de la boussole (°)<input data-fix inputmode="decimal" value="0"></label><label>Champ de la caméra (°)<input data-field inputmode="decimal" value="66"></label></div><div class="ls-exports"><button type="button" class="btn primary" data-look>Ouvrir la caméra</button></div><div class="lpr-aim" hidden><video muted playsinline></video><svg data-limits aria-hidden="true"></svg><div data-layer aria-hidden="true"></div></div><p role="status" data-status></p><p class="ls-note" data-margin></p><p class="ls-note">Visez un repère connu, puis corrigez la boussole jusqu’à ce que le tracé tombe dessus. Le sol est supposé plat et l’appareil tenu à 1,50 m.</p><p class="ls-warn">Aide à la recherche seulement : quelques mètres d’erreur au GPS, plusieurs degrés à la boussole. N’implantez jamais une borne avec cet écran.</p></section>`
  }

  // --- 5 · Enquête simplifiée -----------------------------------------------------------------------------------
  const ASK=[
    {k:'village',q:'Quel est le nom du village ?',icon:'home',type:'text'},{k:'nom',q:'Quel est votre nom ?',icon:'users',type:'text'},
    {k:'type',q:'À qui appartient cette terre ?',icon:'users',list:['Une personne','Une famille','Le village']},
    {k:'origine',q:'Comment avez-vous eu cette terre ?',icon:'file',list:['Héritage','Don','Achat','Premier à défricher','Prêt ou location']},
    {k:'usage',q:'À quoi sert cette terre ?',icon:'map',list:['Cacao ou café','Hévéa ou palmier','Cultures à manger','Élevage','Repos de la terre','Habitation']},
    {k:'depuis',q:'Depuis combien de temps l’utilisez-vous ?',icon:'calendar',list:['Moins de 5 ans','5 à 10 ans','Plus de 10 ans','Avant mes parents']},
    {k:'limites',q:'Les voisins reconnaissent-ils les limites ?',icon:'pin',list:['Oui','En partie','Non']},{k:'conflit',q:'Y a-t-il une dispute sur cette terre ?',icon:'alert',list:['Non','Oui']},
    {k:'femme',q:'Une femme a-t-elle des droits sur cette terre ?',icon:'users',list:['Oui','Non']}]
  // Dessins des réponses, pour une personne qui ne lit pas.
  const DRAW={"Une personne": "<circle cx=\"12\" cy=\"6\" r=\"2.4\"/><path d=\"M9 18v-5a3 3 0 0 1 6 0v5\"/>",
    "Une famille": "<circle cx=\"6\" cy=\"6\" r=\"2.4\"/><path d=\"M3 18v-5a3 3 0 0 1 6 0v5\"/><circle cx=\"18\" cy=\"6\" r=\"2.4\"/><path d=\"M15 18v-5a3 3 0 0 1 6 0v5\"/><circle cx=\"12\" cy=\"13\" r=\"1.6\"/><path d=\"M10 21v-3a2 2 0 0 1 4 0v3\"/>",
    "Le village": "<path d=\"M2 12l5-5 5 5v8H2zM12 12l5-5 5 5v8H12zM6 20v-4h2v4M16 20v-4h2v4\"/>",
    "Héritage": "<circle cx=\"6\" cy=\"4\" r=\"2.4\"/><path d=\"M3 16v-5a3 3 0 0 1 6 0v5\"/><circle cx=\"18\" cy=\"7\" r=\"2.4\"/><path d=\"M15 19v-5a3 3 0 0 1 6 0v5\"/><path d=\"M10 11h4m-1.5-1.5L14 11l-1.5 1.5\"/>",
    "Don": "<path d=\"M3 11h18v10H3zM2 7h20v4H2zM12 7v14M12 7c-5 0-5-5-2-5 2 0 2 5 2 5s0-5 2-5c3 0 3 5-2 5\"/>",
    "Achat": "<rect x=\"2\" y=\"6\" width=\"20\" height=\"12\" rx=\"1\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M5 9v0M19 15v0\"/>",
    "Premier à défricher": "<path d=\"M5 21L17 7M14 3c4 0 7 3 7 7l-4-1-3-3z\"/>",
    "Prêt ou location": "<path d=\"M3 8h15l-3-3M21 16H6l3 3\"/>",
    "Cacao ou café": "<path d=\"M12 5c4 2 5 11 0 16-5-5-4-14 0-16zM12 5V2M12 8v10\"/>",
    "Hévéa ou palmier": "<path d=\"M12 9v13M12 9c-1-4-5-5-8-3M12 9c1-4 5-5 8-3M12 9c-4-1-7 2-7 5M12 9c4-1 7 2 7 5\"/>",
    "Cultures à manger": "<path d=\"M12 22V8M12 12c-4 0-6-2-6-6 4 0 6 2 6 6zM12 16c4 0 6-2 6-6-4 0-6 2-6 6z\"/>",
    "Élevage": "<path d=\"M4 10h12l3-4 2 3-2 3v8M5 10v10M9 15v5M15 15v5M4 10l-2 3M9 15h6\"/>",
    "Repos de la terre": "<path d=\"M2 20h20M5 20c0-4 1-6 0-9M9 20c0-3 2-4 2-7M15 20c0-4-2-5-1-9M19 20c0-3 1-4 1-7\"/><circle cx=\"18\" cy=\"5\" r=\"2.5\"/>",
    "Habitation": "<path d=\"M3 11l9-8 9 8v10H3zM10 21v-6h4v6\"/>",
    "Moins de 5 ans": "<path d=\"M12 21v-7M12 14c-3 0-5-1-5-4 3 0 5 1 5 4zM12 14c3 0 5-1 5-4-3 0-5 1-5 4zM5 21h14\"/>",
    "5 à 10 ans": "<path d=\"M12 21v-9M5 21h14\"/><circle cx=\"12\" cy=\"8\" r=\"4.5\"/>",
    "Plus de 10 ans": "<path d=\"M10 21v-8M14 21v-8M4 21h16\"/><circle cx=\"8\" cy=\"9\" r=\"4.5\"/><circle cx=\"16\" cy=\"9\" r=\"4.5\"/><circle cx=\"12\" cy=\"6\" r=\"4\"/>",
    "Avant mes parents": "<circle cx=\"5\" cy=\"8\" r=\"2.4\"/><path d=\"M2 20v-5a3 3 0 0 1 6 0v5\"/><circle cx=\"12\" cy=\"5\" r=\"2.4\"/><path d=\"M9 17v-5a3 3 0 0 1 6 0v5\"/><circle cx=\"19\" cy=\"2\" r=\"2.4\"/><path d=\"M16 14v-5a3 3 0 0 1 6 0v5\"/><path d=\"M2 22h20\"/>",
    "Oui": "<path d=\"M4 13l5 5L20 6\"/>",
    "En partie": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 3v18M12 7h7M12 12h9M12 17h7\"/>",
    "Non": "<path d=\"M5 5l14 14M19 5L5 19\"/>"}
  const draw=a=>`<svg aria-hidden="true" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${DRAW[a]||''}</svg>`
  // Voix locales : le cabinet enregistre lui-même chaque question dans la langue du village. Elles restent sur l’appareil.
  const store=mode=>new Promise((ok,no)=>{const r=indexedDB.open('logis_langues',1);r.onupgradeneeded=()=>r.result.createObjectStore('voix');r.onerror=()=>no(r.error);r.onsuccess=()=>ok({db:r.result,box:r.result.transaction('voix',mode).objectStore('voix')})})
  const voice=async(key,blob)=>{const {db,box}=await store(blob?'readwrite':'readonly');try{return await new Promise((ok,no)=>{const r=blob?box.put(blob,key):box.get(key);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}finally{db.close()}}
  const voiceKey=q=>m.lang.trim().toLowerCase()+'|'+q.k
  let playing=null
  async function listen(){
    const q=ASK[m.survey.step];playing?.pause();globalThis.speechSynthesis?.cancel()
    try{const clip=m.lang.trim()&&await voice(voiceKey(q));if(clip){playing=new Audio(URL.createObjectURL(clip));playing.onended=()=>URL.revokeObjectURL(playing.src);return void await playing.play()}}catch{}
    if(!globalThis.speechSynthesis)return toast('Lecture vocale indisponible sur cet appareil.','error')
    const u=new SpeechSynthesisUtterance(q.q+(q.list?' '+q.list.join('. ')+'.':''));u.lang='fr-FR';u.rate=.9;speechSynthesis.speak(u);if(m.lang.trim())toast('Question lue en français : aucune voix enregistrée en '+m.lang.trim()+'.')
  }
  async function dub(){
    if(live?.recorder){live.recorder.stop();return}
    try{
      if(!m.lang.trim())throw Error('Indiquez d’abord la langue.');if(!globalThis.MediaRecorder)throw Error('Enregistrement impossible avec ce navigateur.')
      const q=ASK[m.survey.step],key=voiceKey(q),stream=await media({audio:true}),chunks=[],recorder=new MediaRecorder(stream);stop();const mine=live={stream,recorder,timer:0}
      recorder.ondataavailable=e=>chunks.push(e.data)
      recorder.onstop=async()=>{if(live===mine)stop();try{await voice(key,new Blob(chunks,{type:recorder.mimeType}));toast('Question enregistrée')}catch{toast('Enregistrement impossible sur cet appareil.','error')}if(page==='foncier-preuves'&&m.tab==='enquete')render()}
      recorder.start();document.querySelector('[data-dub]').textContent='Arrêter';busy('Parlez maintenant, 20 secondes au maximum.')
      const began=Date.now(),root=document.querySelector('.lpr');mine.timer=setInterval(()=>{if(!root.isConnected||Date.now()-began>20000)recorder.state==='recording'&&recorder.stop()},300)
    }catch(e){toast(e.message,'error')}
  }
  function enquete(){
    const s=m.survey,q=ASK[s.step]
    if(!q)return `<section class="ls-panel"><header><h2>Réponses à relire</h2></header><dl class="ls-facts">${ASK.map((a,i)=>`<div><dt>${esc(a.q)}</dt><dd><button type="button" class="ph-link" data-step="${i}">${esc(s.answers[a.k]||'Sans réponse')}</button></dd></div>`).join('')}</dl><div class="ls-exports">${can('ruraux','write')?'<button type="button" class="btn primary" data-survey>Créer le dossier rural</button>':''}<button type="button" class="btn" data-restart>Nouvelle enquête</button></div><p class="ls-note">Relisez les réponses avec la personne avant d’enregistrer. Cette enquête prépare le dossier, elle ne remplace pas l’enquête officielle.</p></section>`
    return `<section class="ls-panel lpr-ask"><p class="ls-note">Question ${s.step+1} sur ${ASK.length}</p><progress max="${ASK.length}" value="${s.step}" aria-label="Avancement"></progress><h2>${icon(q.icon,34)} ${esc(q.q)}</h2><button type="button" class="btn" data-listen>Écouter la question</button>
      ${q.list?`<div class="lpr-answers">${q.list.map(a=>`<button type="button" data-answer="${esc(a)}" aria-pressed="${s.answers[q.k]===a}">${draw(a)}<span>${esc(a)}</span></button>`).join('')}</div>`:`<form data-text><label>Réponse<input name="v" maxlength="120" autocomplete="off" value="${esc(s.answers[q.k]||'')}"></label><button class="btn primary">Continuer</button></form>`}
      <div class="ls-exports">${s.step?'<button type="button" class="btn" data-back>Question précédente</button>':''}<button type="button" class="btn" data-skip>Passer</button></div>
      <details><summary>Voix en langue locale</summary><div class="ls-fields"><label>Langue<input data-lang maxlength="40" placeholder="Baoulé, dioula, bété…" value="${esc(m.lang)}"></label><button type="button" class="btn" data-dub>Enregistrer cette question</button></div><p role="status" data-status></p><p class="ls-note">Une personne qui parle la langue enregistre chaque question une fois, avec les réponses possibles. Les voix restent sur cet appareil. L’application ne traduit pas elle-même.</p></details></section>`
  }
  function toFile(){
    const a=m.survey.answers,type={'Le village':'Collectif','Une famille':'Collectif','Une personne':'Individuel'}[a.type]
    create('ruraux',{reference:'Enquête · '+(a.nom||today()),village:a.village,type,etape:'Enquête',enquete:today(),femme:a.femme==='Oui'||undefined,note:ASK.map(q=>q.q+' '+(a[q.k]||'Sans réponse')).join('\n')})
  }

  // --- 6 · Rapport illustré -------------------------------------------------------------------------------------
  const REPORTS={
    delimitation:{name:'Expertise judiciaire · délimitation',court:true,parts:[['mission','Mission confiée par le tribunal'],['parties','Parties convoquées et présentes'],['pieces','Titres, plans et pièces examinés'],['constat','Constatations sur le terrain'],['mesures','Mesures, écarts et limites proposées'],['dires','Observations des parties et réponses'],['avis','Avis de l’expert']]},
    partage:{name:'Expertise judiciaire · partage successoral',court:true,parts:[['mission','Mission confiée par le tribunal'],['parties','Héritiers et ayants droit cités'],['pieces','Titres, actes et pièces examinés'],['constat','Description des biens'],['mesures','Valeurs retenues et composition des lots'],['dires','Observations des parties et réponses'],['avis','Avis de l’expert']]},
    banque:{name:'Expertise pour une banque',parts:[['mission','Objet et destinataire'],['pieces','Titres et pièces examinés'],['constat','Description et environnement'],['mesures','Méthodes et valeurs retenues'],['avis','Réserves et avis']]},
    photos:{name:'Planche photographique',parts:[['constat','Objet de la visite']]}
  }
  function rapport(){
    const r=m.report,def=REPORTS[r.type],ctx=landGrid.ctx()
    return `<section class="ls-panel"><form data-report class="ls-fields"><label class="wide">Modèle<select name="type">${options(Object.entries(REPORTS).map(([k,x])=>[k,x.name]),r.type)}</select></label><label>Titre du rapport<input name="titre" maxlength="160" value="${esc(r.titre||'')}"></label><label>Terrain<select name="parcelle">${options([['','Aucun'],...ctx.rows('parcelles').map(p=>[p.id,p.designation])],r.parcelle)}</select></label>
      ${def.court?`<label>Tribunal<input name="tribunal" maxlength="160" value="${esc(r.tribunal||'')}"></label><label>Décision et date<input name="decision" maxlength="160" value="${esc(r.decision||'')}"></label>`:''}<label>Expert signataire<input name="expert" maxlength="120" value="${esc(r.expert||'')}"></label>
      ${def.parts.map(([k,n])=>`<label class="wide">${n}<textarea name="${k}" rows="3" maxlength="6000">${esc(r[k]||'')}</textarea></label>`).join('')}</form>
      <header><h2>Photos en annexe</h2><small>${r.photos.length} sur 24</small></header>${r.photos.map((p,i)=>`<div class="lpr-photo"><img src="${p.src}" alt=""><label>Légende ${i+1}<input data-legend="${i}" maxlength="200" value="${esc(p.legend)}"></label><button type="button" class="btn" data-unphoto="${i}">Retirer</button></div>`).join('')}
      <div class="ls-exports"><label class="btn lx-file">Ajouter des photos<input type="file" data-photos accept="image/*" multiple></label>${m.shots.length?'<button type="button" class="btn" data-session>Reprendre les photos de la session</button>':''}${canExport()?`<button type="button" class="btn primary" data-print>${icon('print',16)} Imprimer ou enregistrer en PDF</button>`:''}</div>
      <p class="ls-note">Trame à compléter. Le contenu, le serment et la signature relèvent de l’expert désigné ; suivez la décision du tribunal. Le texte n’est pas conservé après la fermeture de l’application.</p></section>`
  }
  async function annex(files){
    try{for(const f of [...files]){if(m.report.photos.length>=24)throw Error('24 photos au maximum.');const c=await bitmap(f,1100);m.report.photos.push({src:c.toDataURL('image/jpeg',.8),legend:f.name.replace(/\.[^.]+$/,'').slice(0,120)})}}catch(e){toast(e.message,'error')}
    if(page==='foncier-preuves')render()
  }
  function print(){
    const r=m.report,def=REPORTS[r.type],a=state.agency[0],plot=landGrid.ctx().rows('parcelles').find(p=>p.id===+r.parcelle),para=t=>esc(t||'').split('\n').map(l=>`<p>${l||'&nbsp;'}</p>`).join('')
    if(!r.titre?.trim())return toast('Indiquez le titre du rapport.','error')
    const rows=[...(def.court?[['Tribunal',r.tribunal],['Décision',r.decision]]:[]),['Expert',r.expert],...(plot?[['Terrain',plot.designation],['Commune',plot.commune],['Lot et îlot',[plot.lot&&'lot '+plot.lot,plot.ilot&&'îlot '+plot.ilot].filter(Boolean).join(', ')],['Titre',[plot.titre,plot.numero].filter(Boolean).join(' n° ')],['Surface levée',plot.levee?nf(plot.levee,2)+' m²':'']]:[])].filter(x=>x[1])
    printSheet(r.titre,`<header><strong>${esc(a.name)}</strong><br><small>${esc([a.address,a.phone].filter(Boolean).join(' · '))}</small></header><h1>${esc(r.titre)}</h1><p>${esc(def.name)}</p>${rows.length?`<table>${rows.map(([k,v])=>`<tr><th style="text-align:left;width:35%">${k}</th><td>${esc(v)}</td></tr>`).join('')}</table>`:''}
      ${def.parts.map(([k,n],i)=>`<h2>${i+1}. ${n}</h2>${r[k]?.trim()?para(r[k]):'<p style="color:#a00">À compléter</p>'}`).join('')}<p style="margin-top:24px">Fait à ______________________, le ${fmtDate(today())}</p><p style="margin-top:36px">${esc(r.expert||'L’expert')}<br>Signature et cachet</p>
      ${r.photos.length?`<div style="break-before:page"><h2>Annexe photographique</h2>${r.photos.map((p,i)=>`<figure style="margin:0 0 8mm;break-inside:avoid"><img src="${p.src}" style="max-width:100%;max-height:105mm;display:block"><figcaption>Photo ${i+1} · ${esc(p.legend)}</figcaption></figure>`).join('')}</div>`:''}`)
  }

  // --- Page ------------------------------------------------------------------------------------------------------------
  function render(){
    stop()
    if(owner!==sessionUser){owner=sessionUser;m={...first(),tab:m.tab}}
    const s=m.survey,next=()=>{s.step++;render()}
    const root=mount(`<div class="ls-tabs" role="tablist" aria-label="Preuves de terrain">${TABS.map(([k,n])=>`<button type="button" role="tab" data-proof="${k}" aria-selected="${k===m.tab}">${n}</button>`).join('')}</div><div class="lpr">${{photo,video,audio,viser,enquete,rapport}[m.tab]()}</div>${['photo','video','audio'].includes(m.tab)?`<div class="lpi-bar">${register('preuves','Registre des preuves')}</div>`:''}`,{
      proof:k=>{m.tab=k;render()},record,look,listen,dub,print,answer:a=>{s.answers[ASK[s.step].k]=a;next()},skip:next,back:()=>{s.step--;render()},step:i=>{s.step=+i;render()},restart:()=>{m.survey={step:0,answers:{}};render()},survey:toFile,
      unphoto:i=>{m.report.photos.splice(+i,1);render()},session:()=>{m.report.photos.push(...m.shots.map(p=>({...p})).slice(0,24-m.report.photos.length));render()}})
    root.oninput=e=>{
      const t=e.target,n=t.name
      if(t.dataset.legend)m.report.photos[+t.dataset.legend].legend=t.value
      else if(t.dataset.lang!==undefined){m.lang=t.value;localStorage.setItem('logis_langue',t.value)}
      else if(t.closest('[data-report]')){m.report[n]=t.value;if(n==='type')render()}
      else if(n&&['photo','video','audio'].includes(m.tab))m.form[n]=t.type==='checkbox'?t.checked:t.value
    }
    root.onchange=e=>{const t=e.target;if(t.dataset.shoot!==undefined&&t.files.length)shoot([...t.files]);if(t.dataset.photos!==undefined&&t.files.length)annex(t.files);if(t.dataset.target!==undefined){m.target=t.value;if(live)render()}}
    root.onsubmit=e=>{e.preventDefault();const f=e.target;if(f.dataset.text!==undefined){s.answers[ASK[s.step].k]=f.elements.v.value.trim();next()}}
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&live&&!live.recorder)stop()})
  landPilot.add({'foncier-preuves':render})
  globalThis.landProof={busy:()=>!!live,tab(k){m.tab=k;go('foncier-preuves')},reset(){stop();m=first();owner=null}}
})()
