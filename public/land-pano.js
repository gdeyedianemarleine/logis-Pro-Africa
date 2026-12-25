// Visite 360° · visionneuse équirectangulaire WebGL et points d’intérêt rattachés à une parcelle ou à un lot.
// L’image reste sur l’appareil ; le registre garde son nom, son empreinte et les points d’intérêt.
;(()=>{
  const rad=Math.PI/180,clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),turn=v=>((v+180)%360+360)%360-180
  const MAX=40*1048576,PIXELS=100e6
  // --- Géométrie · cap et site en degrés, zéro au centre de l’image ------------------------------
  function project(view,p,aspect){
    const y=(p.yaw-view.yaw)*rad,t=p.pitch*rad,v=view.pitch*rad,k=Math.tan(view.fov*rad/2),x=Math.sin(y)*Math.cos(t),z=Math.cos(y)*Math.cos(t),u=Math.sin(t),up=u*Math.cos(v)-z*Math.sin(v),depth=u*Math.sin(v)+z*Math.cos(v)
    return {x:x/depth/k/aspect,y:up/depth/k,visible:depth>.05&&Math.abs(x/depth/k/aspect)<1&&Math.abs(up/depth/k)<1}
  }
  // Direction visée par le dos du téléphone, d’après les angles de DeviceOrientation (Z-X’-Y’’).
  function aim(alpha,beta,gamma){
    const [a,b,g]=[alpha*rad,beta*rad,gamma*rad],e=-(Math.cos(a)*Math.sin(g)+Math.sin(a)*Math.sin(b)*Math.cos(g)),n=-(Math.sin(a)*Math.sin(g)-Math.cos(a)*Math.sin(b)*Math.cos(g)),u=-Math.cos(b)*Math.cos(g)
    return {yaw:Math.atan2(e,n)/rad,pitch:Math.asin(clamp(u,-1,1))/rad}
  }
  const parse=text=>String(text||'').split('\n').map(l=>{const c=l.split(' ; ');return {yaw:Number(c[0]),pitch:Number(c[1]),label:c.slice(2).join(' ; ').trim()}}).filter(p=>Number.isFinite(p.yaw)&&Number.isFinite(p.pitch)&&p.label)
  const format=list=>list.map(p=>[turn(p.yaw).toFixed(1),clamp(p.pitch,-90,90).toFixed(1),p.label.replace(/\s+/g,' ')].join(' ; ')).join('\n')
  function accept({size,type,width,height}){
    if(type!==undefined&&!/^image\/(jpeg|png|webp)$/.test(type))throw Error('Choisissez une image JPEG, PNG ou WebP.')
    if(size>MAX)throw Error('Image de 40 Mo au maximum.')
    if(width===undefined)return
    if(width*height>PIXELS)throw Error('Image de 100 millions de pixels au maximum.')
    if(Math.abs(width/height-2)>.02)throw Error('Image équirectangulaire attendue : deux fois plus large que haute. Exportez la photo 360° complète depuis l’appareil.')
    if(width<1000)throw Error('Image trop petite : 1 000 pixels de large au minimum.')
  }
  globalThis.panoCore=Object.freeze({project,aim,parse,format,accept,turn})
  if(typeof document==='undefined')return

  // Les pages externes chargent la visionneuse seule : aucun écran, aucun registre.
  const say=text=>{if(typeof toast==='function')toast(text,'error')}
  const VERTEX='attribute vec2 a;varying vec2 p;void main(){p=a;gl_Position=vec4(a,0.,1.);}'
  const FRAGMENT=`precision highp float;varying vec2 p;uniform sampler2D s;uniform vec4 v;
void main(){vec3 d=normalize(vec3(p.x*v.z*v.w,p.y*v.z,1.));float c=cos(v.y),n=sin(v.y);d=vec3(d.x,d.y*c+d.z*n,d.z*c-d.y*n);c=cos(v.x);n=sin(v.x);
d=vec3(d.x*c+d.z*n,d.y,d.z*c-d.x*n);gl_FragColor=texture2D(s,vec2(atan(d.x,d.z)/6.283185307+.5,.5-asin(clamp(d.y,-1.,1.))/3.141592654));}`

  async function bitmap(blob,limit){
    const url=URL.createObjectURL(blob),img=new Image()
    try{img.src=url;try{await img.decode()}catch{throw Error('Image illisible.')}
      accept({size:blob.size,width:img.naturalWidth,height:img.naturalHeight})
      if(!limit)return {width:img.naturalWidth,height:img.naturalHeight}
      const w=Math.min(limit,img.naturalWidth),c=document.createElement('canvas');c.width=w;c.height=Math.round(w/2);c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c
    }finally{URL.revokeObjectURL(url)}
  }
  function viewer(box,canvas,image,{view,onMove}){
    const gl=canvas.getContext('webgl',{antialias:false,alpha:false});if(!gl)throw Error('Affichage 3D indisponible sur cet appareil (WebGL désactivé).')
    const shader=(type,src)=>{const x=gl.createShader(type);gl.shaderSource(x,src);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error('Affichage 3D impossible sur cet appareil.');return x}
    const prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,VERTEX));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,FRAGMENT));gl.linkProgram(prog);gl.useProgram(prog)
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const a=gl.getAttribLocation(prog,'a');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0)
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());for(const [k,v] of [[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR]])gl.texParameteri(gl.TEXTURE_2D,k,v)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);const slot=gl.getUniformLocation(prog,'v')
    let frame=0,dead=false,pinch=0,gyro=null
    const pointers=new Map()
    const draw=()=>{
      frame=0;if(dead||!canvas.isConnected)return
      const r=Math.min(devicePixelRatio||1,2),w=Math.round(box.clientWidth*r),h=Math.round(box.clientHeight*r);if(!w||!h)return
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      gl.viewport(0,0,w,h);gl.uniform4f(slot,view.yaw*rad,view.pitch*rad,Math.tan(view.fov*rad/2),w/h);gl.drawArrays(gl.TRIANGLES,0,3);onMove(w/h)
    }
    const move=(yaw,pitch,fov=view.fov)=>{view.yaw=turn(yaw);view.pitch=clamp(pitch,-85,85);view.fov=clamp(fov,25,100);if(!frame)frame=requestAnimationFrame(draw)}
    const spread=()=>{const [p,q]=[...pointers.values()];return Math.hypot(p.x-q.x,p.y-q.y)}
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2)pinch=spread()}
    canvas.onpointermove=e=>{
      const p=pointers.get(e.pointerId);if(!p)return
      const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY
      if(pointers.size===2){const d=spread();if(pinch>0&&d>0)move(view.yaw,view.pitch,view.fov*pinch/d);pinch=d}
      else if(pointers.size===1){const k=view.fov/box.clientHeight;stopGyro();move(view.yaw-dx*k,view.pitch+dy*k)}
    }
    canvas.onpointerup=canvas.onpointercancel=e=>pointers.delete(e.pointerId)
    // La molette ne capture la page qu’une fois la vue choisie au clic ou au clavier.
    canvas.addEventListener('wheel',e=>{if(document.activeElement!==canvas)return;e.preventDefault();move(view.yaw,view.pitch,view.fov*(e.deltaY>0?1.08:.93))},{passive:false})
    canvas.onkeydown=e=>{const s=view.fov/12,k={ArrowLeft:[-s,0,1],ArrowRight:[s,0,1],ArrowUp:[0,s,1],ArrowDown:[0,-s,1],'+':[0,0,.88],'=':[0,0,.88],'-':[0,0,1.14]}[e.key];if(!k)return;e.preventDefault();move(view.yaw+k[0],view.pitch+k[1],view.fov*k[2])}
    canvas.addEventListener('webglcontextlost',e=>{if(dead)return;e.preventDefault();dead=true;say('L’affichage 3D a été interrompu par l’appareil. Rouvrez la vue.')})
    const size=new ResizeObserver(()=>{if(!frame)frame=requestAnimationFrame(draw)});size.observe(box)
    function stopGyro(){if(!gyro)return;removeEventListener('deviceorientation',gyro.on,true);clearTimeout(gyro.wait);gyro=null;onMove(null)}
    async function startGyro(){
      if(gyro)return stopGyro()
      if(typeof DeviceOrientationEvent==='undefined')throw Error('Cet appareil n’a pas de capteur de mouvement.')
      if(DeviceOrientationEvent.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted')throw Error('Autorisez l’accès aux capteurs de mouvement.')
      let from=null
      gyro={on:e=>{if(e.alpha===null||e.beta===null)return;const d=aim(e.alpha,e.beta,e.gamma);if(!from){from=view.yaw-d.yaw;clearTimeout(gyro.wait)}move(from+d.yaw,d.pitch)},wait:setTimeout(()=>{stopGyro();say('Aucun mouvement reçu : cet appareil n’a pas de gyroscope utilisable.')},2500)}
      addEventListener('deviceorientation',gyro.on,true);onMove(null)
    }
    draw()
    return {move,startGyro,moving:()=>!!gyro,close(){dead=true;stopGyro();size.disconnect();cancelAnimationFrame(frame);gl.getExtension('WEBGL_lose_context')?.loseContext()}}
  }

  globalThis.panoView=viewer
  if(typeof landPilot==='undefined')return
  const {mount,none,register,can}=landPilot.kit

  // --- Images gardées sur l’appareil --------------------------------------------------------------
  const base=mode=>new Promise((ok,no)=>{const r=indexedDB.open('logis_visites',1);r.onupgradeneeded=()=>r.result.createObjectStore('images');r.onerror=()=>no(r.error);r.onsuccess=()=>{const t=r.result.transaction('images',mode);ok({db:r.result,t,box:t.objectStore('images')})}})
  async function images(mode,fn){
    const {db,t,box}=await base(mode)
    try{return await new Promise((ok,no)=>{const r=fn(box);t.oncomplete=()=>ok(r.result);t.onabort=t.onerror=()=>no(t.error?.name==='QuotaExceededError'?Error('Espace insuffisant sur cet appareil.'):Error('Enregistrement impossible sur cet appareil.'))})}finally{db.close()}
  }
  const digest=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('')

  // --- Écran ------------------------------------------------------------------------------------------
  const fresh=()=>({bien:'',sel:null,view:{yaw:0,pitch:0,fov:75},label:'',titre:'',cap:'',missing:false})
  let m=fresh(),owner=null,live=null,serial=0,opening=false
  const close=()=>{serial++;opening=false;live?.close();live=null}
  const lotName=l=>'Lot '+l.number+(l.blockCode?' · îlot '+l.blockCode:'')+' · '+(state.developments.find(d=>d.id===l.developmentId)?.name||'')
  const views=()=>{const [k,id]=m.bien.split(':');return m.bien?landGrid.ctx().rows('panoramas').filter(r=>r[k]===+id):[]}
  // Une fiche créée hors ligne change de numéro à l’envoi : l’empreinte la retrouve.
  const chosen=()=>{const list=views();return list.find(r=>r.id===m.sel?.id)||list.find(r=>m.sel&&r.empreinte===m.sel.empreinte&&r.titre===m.sel.titre)||null}
  const shown=()=>page==='foncier-visites'
  function select(r){m.sel=r&&{id:r.id,empreinte:r.empreinte,titre:r.titre};m.view={yaw:0,pitch:0,fov:75};m.label=''}
  async function add(file){
    try{
      if(!m.bien)throw Error('Choisissez d’abord la parcelle ou le lot.')
      if(!m.titre.trim())throw Error('Donnez un titre à la vue.')
      accept(file);const cap=m.cap.trim()?Number(m.cap.replace(',','.')):null;if(cap!==null&&!(cap>=0&&cap<=360))throw Error('Cap du centre de l’image de 0 à 360°.')
      await bitmap(file);const hash=await digest(file);await images('readwrite',b=>b.put(new Blob([file],{type:file.type}),hash))
      const [k,id]=m.bien.split(':'),row=landSheets.clean('panoramas',{titre:m.titre,[k]:+id,date:today(),fichier:file.name.slice(0,240),empreinte:hash,...(cap===null?{}:{cap})})
      landGrid.add('panoramas',[row]);select({...row,id:0});m.titre=m.cap='';toast('Vue 360° ajoutée')
    }catch(e){toast(e.message,'error')}
    if(shown())render()
  }
  async function restore(file){
    const r=chosen()
    try{accept(file);if(await digest(file)!==r.empreinte)throw Error('Ce n’est pas le fichier d’origine : son empreinte est différente.');await bitmap(file);await images('readwrite',b=>b.put(new Blob([file],{type:file.type}),r.empreinte))}catch(e){toast(e.message,'error')}
    if(shown())render()
  }
  async function show(r){
    const box=document.querySelector('.pv-stage'),mine=++serial;if(!box)return
    const say=t=>{const s=box.querySelector('[data-say]');s.textContent=t;s.hidden=!t}
    opening=true
    try{
      say('Ouverture de l’image…')
      const blob=await images('readonly',b=>b.get(r.empreinte));if(mine!==serial||!box.isConnected)return
      if(!blob){box.hidden=true;document.querySelector('[data-absent]').hidden=false;document.querySelectorAll('.pv [data-view-only]').forEach(x=>{x.hidden=true});opening=false;return}
      const probe=document.createElement('canvas').getContext('webgl'),top=probe?.getParameter(probe.MAX_TEXTURE_SIZE)||0;probe?.getExtension('WEBGL_lose_context')?.loseContext()
      const image=await bitmap(blob,Math.min(top||4096,innerWidth<900?4096:8192));if(mine!==serial||!box.isConnected)return
      const canvas=box.querySelector('canvas'),pins=box.querySelector('[data-pins]'),info=box.querySelector('[data-info]'),list=parse(r.points)
      pins.innerHTML=list.map((p,i)=>`<button type="button" class="pv-pin" data-look="${i}"><span>${esc(p.label)}</span></button>`).join('')
      live=viewer(box,canvas,image,{view:m.view,onMove(aspect){
        const g=document.querySelector('.pv [data-gyro]');if(g)g.setAttribute('aria-pressed',String(!!live?.moving()))
        if(!aspect)return
        ;[...pins.children].forEach((el,i)=>{const q=project(m.view,list[i],aspect);el.style.visibility=q.visible?'visible':'hidden';el.style.left=(50+q.x*50).toFixed(2)+'%';el.style.top=(50-q.y*50).toFixed(2)+'%'})
        info.textContent=r.cap==null?'':'Cap '+Math.round(((r.cap+m.view.yaw)%360+360)%360)+'°'
      }})
      say('');document.querySelectorAll('.pv [data-ready]').forEach(b=>{b.disabled=false})
    }catch(e){say(e.message)}
    if(mine===serial)opening=false
  }
  function point(){
    const r=chosen(),label=m.label.trim();if(!label)return toast('Écrivez le nom du point visé.','error')
    const list=parse(r.points);if(list.length>=60)return toast('60 points au maximum par vue.','error')
    m.label='';save(r,[...list,{...m.view,label:label.slice(0,100)}])
  }
  function save(r,list){landGrid.set('panoramas',r.id,{points:format(list)||null});render()}
  function look(i){const p=parse(chosen().points)[i];if(p)live?.move(p.yaw,p.pitch)}
  function render(){
    close()
    if(owner!==sessionUser){if(owner)m=fresh();owner=sessionUser}
    const ctx=landGrid.ctx(),count=new Map();for(const r of ctx.rows('panoramas'))for(const k of ['parcelle','lot'])if(r[k])count.set(k+':'+r[k],(count.get(k+':'+r[k])||0)+1)
    const goods=[...ctx.rows('parcelles').filter(p=>p.id>0).map(p=>['parcelle:'+p.id,p.designation]),...state.lots.filter(l=>l.status!=='Inactif').map(l=>['lot:'+l.id,lotName(l)])].map(([k,n])=>[k,n+(count.get(k)?' · '+accord(count.get(k),'vue(s)'):'')]).sort((a,b)=>(count.get(b[0])||0)-(count.get(a[0])||0))
    if(!m.bien||!goods.some(g=>g[0]===m.bien))m.bien=goods.find(g=>count.get(g[0]))?.[0]||''
    const list=views();if(!chosen())select(list[0]||null)
    const r=chosen(),write=can('panoramas','write'),pts=r?parse(r.points):[]
    const root=mount(`<div class="pv"><div class="lpi-bar"><label class="pv-pick">Parcelle ou lot<select data-bien><option value="">Choisir…</option>${goods.map(([k,n])=>`<option value="${k}" ${k===m.bien?'selected':''}>${esc(n)}</option>`).join('')}</select></label></div>
      ${list.length>1?`<div class="lpi-filters" role="group" aria-label="Vues disponibles">${list.map(x=>`<button type="button" class="btn" data-open="${x.id}" aria-pressed="${x.id===r?.id}">${esc(x.titre)}</button>`).join('')}</div>`:''}
      ${r?`<section class="ls-panel"><header><h2>${esc(r.titre)}</h2><small>${fmtDate(r.date)}</small></header><div class="pv-stage"><canvas tabindex="0" role="application" aria-label="Vue 360° ${esc(r.titre)}. Flèches pour tourner, plus et moins pour zoomer."></canvas><div data-pins></div><i class="pv-cross" aria-hidden="true"></i><b class="pv-info" data-info></b><p data-say role="status"></p></div>
        <div data-absent hidden><p class="ls-warn">${icon('alert',16)} Cette image n’est pas sur cet appareil.</p><p class="ls-note">Fichier d’origine : ${esc(r.fichier||'sans nom')}. Son empreinte sera vérifiée.</p><div class="ls-exports"><label class="btn primary lx-file">Choisir le fichier d’origine<input type="file" data-restore accept="image/jpeg,image/png,image/webp"></label></div></div>
        <div class="ls-exports" data-view-only><button type="button" class="btn" data-ready disabled data-zoom=".85" aria-label="Zoomer">+</button><button type="button" class="btn" data-ready disabled data-zoom="1.18" aria-label="Dézoomer">−</button><button type="button" class="btn" data-ready disabled data-gyro aria-pressed="false">Suivre le téléphone</button><button type="button" class="btn" data-ready disabled data-full>Afficher en plein écran</button>${landShowcase.lead()&&r.id>0?'<button type="button" class="btn" data-ready disabled data-publish>Publier cette vue</button>':''}</div>
        <div data-view-only><h3>Points d’intérêt</h3>${pts.length?`<ul class="lpi-lots">${pts.map((p,i)=>`<li><button type="button" class="ph-link" data-look="${i}">${esc(p.label)}</button>${write?`<button type="button" class="btn" data-drop="${i}" aria-label="Retirer ${esc(p.label)}">Retirer</button>`:''}</li>`).join('')}</ul>`:'<p class="ls-none">Aucun point pour cette vue.</p>'}
        ${write?`<form class="pv-add" data-point><label>Nom du point placé au centre de la vue<input name="label" maxlength="100" value="${esc(m.label)}" placeholder="Borne B12, accès, poteau…"></label><button class="btn primary" data-ready disabled>Ajouter le point</button></form>`:''}</div></section>`:none(m.bien?'Aucune vue 360° pour ce terrain.':'Choisissez un terrain pour voir ou ajouter une vue 360°.')}
      ${write&&m.bien?`<section class="ls-panel"><header><h2>Ajouter une vue</h2></header><div class="ls-fields"><label>Titre<input name="titre" maxlength="120" value="${esc(m.titre)}" placeholder="Depuis l’entrée du lot"></label><label>Cap du centre de l’image (°), facultatif<input name="cap" inputmode="decimal" value="${esc(m.cap)}"></label></div><div class="ls-exports"><label class="btn primary lx-file">Choisir une photo 360°<input type="file" data-add accept="image/jpeg,image/png,image/webp"></label></div><p class="ls-note">Photo équirectangulaire complète d’un appareil 360° ou d’un drone, 40 Mo et 100 millions de pixels au maximum. Elle reste sur cet appareil tant que la direction ne la publie pas : gardez l’original et remettez-le à vos collègues, qui l’ouvriront ici.</p></section>`:''}</div><div class="lpi-bar">${register('panoramas','Registre des vues 360°')}</div>`,{
      open:id=>{select(list.find(x=>x.id===+id));render()},look:i=>look(+i),zoom:k=>live?.move(m.view.yaw,m.view.pitch,m.view.fov*k),publish:()=>landShowcase.publish(chosen(),async()=>{const blob=await images('readonly',b=>b.get(chosen().empreinte));if(!blob)throw Error('Cette image n’est pas sur cet appareil.');return bitmap(blob,4096)},parse(chosen().points)),gyro:()=>live?.startGyro().catch(e=>toast(e.message,'error')),
      full:()=>{const s=document.querySelector('.pv-stage');if(document.fullscreenElement)document.exitFullscreen();else if(s.requestFullscreen)s.requestFullscreen().catch(()=>toast('Plein écran refusé par le navigateur.','error'));else toast('Plein écran indisponible sur cet appareil.','error')},
      drop:i=>{const now=chosen();save(now,parse(now.points).filter((_,k)=>k!==+i))}})
    root.oninput=e=>{const n=e.target.name;if(['titre','cap','label'].includes(n))m[n]=e.target.value}
    root.onchange=e=>{const t=e.target;if(t.dataset.bien!==undefined){m.bien=t.value;select(null);render()}else if(t.dataset.add!==undefined&&t.files.length)add(t.files[0]);else if(t.dataset.restore!==undefined&&t.files.length)restore(t.files[0])}
    root.onsubmit=e=>{e.preventDefault();if(e.target.dataset.point!==undefined)point()}
    if(r)show(r)
  }
  // La vue et ses capteurs s’arrêtent dès que l’écran change.
  setInterval(()=>{if(live&&!shown())close()},1000)
  landPilot.add({'foncier-visites':render})
  // Une vue ouverte n’est pas rechargée par la modification d’un collègue.
  globalThis.landPano={busy:()=>shown()&&(!!live||opening),show(bien){m.bien=bien;select(null);go('foncier-visites')},
    has:(ctx,plot,lot)=>ctx.rows('panoramas').find(r=>r.parcelle===plot||lot&&r.lot===lot),view:()=>({...m.view})}
})()
