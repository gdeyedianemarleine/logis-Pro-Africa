// Fonds de l’agence sur la carte · plan scanné calé, orthophoto, image Sentinel-2, export GeoTIFF et fiche GPS.
// Les images restent dans ce navigateur : elles ne sont ni envoyées au serveur, ni partagées entre appareils.
;(()=>{
  const G=landGis,geo=landGeo
  const nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d}),number=v=>Number(String(v??'').replace(/[\s\u00a0\u202f]/g,'').replace(',','.'))
  const KINDS={plan:'Plan scanné',ortho:'Orthophoto de l’agence',fond:'Plan de fond',sat:'Image Sentinel-2'}
  const SIDE=4096,PLACE=600e6
  let items=[],owner=null,ready=null
  const scope=()=>[sessionUser?.agencyId??'',sessionUser?.id??''].join('|')

  // --- Rangement local ----------------------------------------------------------------------------------------
  const store=(mode,work)=>new Promise((ok,no)=>{
    let r;try{r=indexedDB.open('logis_fonds',1)}catch(e){return no(e)}
    r.onupgradeneeded=()=>r.result.createObjectStore('images',{keyPath:'id'})
    r.onerror=()=>no(r.error)
    r.onsuccess=()=>{const db=r.result,t=db.transaction('images',mode),q=work(t.objectStore('images'));t.oncomplete=()=>{db.close();ok(q?.result)};t.onerror=t.onabort=()=>{db.close();no(t.error||Error('Enregistrement refusé par le navigateur.'))}}
  })
  const wrap=x=>{const at=([a,b])=>landCore.fromUtm(...G.at(x.matrix,[a,b]),x.zone);return Object.assign(x,{url:URL.createObjectURL(x.blob),corners:[[0,0],[x.w,0],[0,x.h],[x.w,x.h]].map(at),key:'image:'+x.id})}
  function clean(){for(const x of items)URL.revokeObjectURL(x.url);items=[]}
  // Un autre compte sur le même appareil ne voit pas les fonds du précédent.
  function load(){
    if(owner===scope()&&ready)return ready
    owner=scope();clean();const mine=owner
    return ready=store('readonly',s=>s.getAll()).then(all=>{if(owner===mine){clean();items=all.filter(x=>x.owner===mine).map(wrap)}return items},()=>items)
  }
  async function keep(x){
    x={...x,id:crypto.randomUUID(),owner:scope(),saved:new Date().toISOString()}
    const used=items.reduce((n,i)=>n+i.blob.size,0);if(used+x.blob.size>PLACE)throw Error('600 Mo de fonds sont déjà gardés sur cet appareil. Supprimez-en avant d’en ajouter.')
    let kept=true;try{await store('readwrite',s=>s.put(x))}catch{kept=false}
    const y=wrap(x);items.push(y);if(!kept)toast('Fond affiché pour cette session seulement : le navigateur refuse de le garder.','error')
    return y
  }
  async function remove(id){const x=items.find(i=>i.id===id);if(!x)return;await store('readwrite',s=>s.delete(id)).catch(()=>{});URL.revokeObjectURL(x.url);items=items.filter(i=>i!==x)}
  const blobOf=(canvas,type='image/jpeg')=>new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error('Image impossible à préparer.')),type,.9))
  const credit=x=>x.kind==='sat'?landEarth.SOURCES.sky.credit(x.date.slice(0,4)):[KINDS[x.kind],x.source,x.date?'du '+fmtDate(x.date):''].filter(Boolean).join(' · ')
  const facts=x=>[x.date?fmtDate(x.date):'date inconnue',x.cell<1?nf(x.cell*100,1)+' cm par point':nf(x.cell,1)+' m par point',x.fit?.points?'écart maximal '+nf(x.fit.max,2)+' m sur '+x.fit.points+' points':x.fit?.file?'calage du fichier, non contrôlé':'',x.kind==='sat'?({ok:'peu ou pas de voile',doubt:'voile possible',veil:'voile ou nuages probables'})[x.sky]:x.source].filter(Boolean).join(' · ')

  // --- Image Sentinel-2 dégagée la plus proche d’aujourd’hui ----------------------------------------------------------
  const EXTENTS=[640,1280,2560,5120]
  async function satellite([lon,lat],span,{store:save=true}={}){
    const E=landEarth,where={lat:lat.toFixed(6),lon:lon.toFixed(6)},ask=q=>api('land-earth?'+new URLSearchParams({...q,...where})),size=EXTENTS.find(s=>s>=span)||5120,now=new Date()
    const near=String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');let found=null
    try{
      // En début d’année, peu d’images existent encore : l’année précédente prend le relais.
      for(const year of [now.getFullYear(),now.getFullYear()-1]){const r=await ask({what:'clear',size:640,year,near});if(r.scene&&(!found||(r.scene.score??9)<(found.score??9)))found=r.scene;if(found&&(found.score??9)<=1)break}
      if(!found)throw Error('Aucune image publiée pour cette zone sur deux ans.')
      const s=await ask({what:'scene',id:found.id,size}),l=E.layer(s.layers.TCI),c=document.createElement('canvas');c.width=l.w;c.height=l.h
      const x=c.getContext('2d'),d=x.createImageData(l.w,l.h);for(let i=0;i<l.w*l.h;i++){d.data.set(l.data.subarray(i*3,i*3+3),i*4);d.data[i*4+3]=l.data[i*3]||l.data[i*3+1]||l.data[i*3+2]?255:0}
      x.putImageData(d,0,0)
      const out={kind:'sat',name:'Sentinel-2 du '+fmtDate(s.date),date:s.date,source:'Sentinel-2 niveau 2A',w:l.w,h:l.h,matrix:[l.dx,0,l.x0,0,-l.dy,l.y0],zone:s.zone,cell:l.dx,sky:E.sharp(l).state,scene:s.id,blob:await blobOf(c,'image/png')}
      return save?await keep(out):wrap({...out,id:'vue'})
    }catch(e){throw e.network?Error('Connexion interrompue. Les images Sentinel-2 viennent d’Internet.'):e}
  }

  // --- Calage d’un plan ou d’une orthophoto ------------------------------------------------------------------------------
  // Repères connus : bornes du carnet et sommets des parcelles, avec leurs coordonnées UTM 30 Nord.
  function known(ctx){
    const out=[]
    for(const p of ctx.rows('points'))if(Number.isFinite(p.x)&&Number.isFinite(p.y))out.push([p.nom+' · carnet n° '+p.id,p.x,p.y,30])
    for(const r of ctx.rows('parcelles')){const s=geo.shape(r);if(s?.closed)s.pts.forEach((p,i)=>out.push([r.designation+' · sommet '+(i+1),p[0],p[1],30]))}
    return out.slice(0,3000)
  }
  function calibrate(center,done){
    const ctx=landGrid.ctx(),marks=known(ctx),m={canvas:null,scale:null,file:null,world:null,sheet:1,sheets:1,pts:[],on:0,zoom:1,kind:'plan',model:'similitude',name:'',date:'',source:'',zone:Math.min(30,landCore.zoneOf(center[0])),white:true,busy:false}
    const box=modal('Ajouter un plan ou une orthophoto','<div class="lov" data-lov></div>',980).querySelector('[data-lov]')
    const result=()=>{
      if(m.world)return {file:true,matrix:m.world}
      const list=m.pts.map((p,i)=>({...p,i,E:number(p.x),N:number(p.y)})).filter(p=>p.x.trim()&&p.y.trim()&&Number.isFinite(p.E)&&Number.isFinite(p.N))
      const wrong=list.find(p=>!(p.E>1e5&&p.E<9e5&&p.N>4e5&&p.N<1.3e6));if(wrong)return {error:'Point '+(wrong.i+1)+' · X ou Y hors du pays. Saisissez des mètres UTM.'}
      if(list.length<3)return {error:'Placez au moins trois points et saisissez leurs coordonnées.'}
      try{const r=G.calibrate(list.map(p=>({px:p.px,py:p.py,x:p.E,y:p.N})),m.model);return {...r,gaps:new Map(list.map((p,i)=>[p.i,r.residuals[i]]))}}catch(e){return {error:e.message}}
    }
    const rows=()=>{const r=result();return m.pts.map((p,i)=>`<tr class="${i===m.on?'on':''}"><th scope="row"><button type="button" class="btn" data-on="${i}" aria-pressed="${i===m.on}" aria-label="Choisir le point ${i+1}">${i+1}</button></th><td><input list="lovKnown" data-known="${i}" aria-label="Point connu ${i+1}" placeholder="Facultatif" value="${esc(p.known)}"></td><td><input inputmode="decimal" data-x="${i}" aria-label="X du point ${i+1}" value="${esc(p.x)}"></td><td><input inputmode="decimal" data-y="${i}" aria-label="Y du point ${i+1}" value="${esc(p.y)}"></td><td data-gap="${i}">${gap(r,i)}</td><td><button type="button" class="btn" data-drop="${i}" aria-label="Retirer le point ${i+1}">${icon('close',16)}</button></td></tr>`).join('')}
    const gap=(r,i)=>r.gaps?.has(i)?nf(r.gaps.get(i).gap,2)+' m':'—'
    const verdict=r=>r.file?'<p class="ls-note">Calage lu dans le fichier joint. Aucun point ne permet de le contrôler : comparez avec un terrain connu.</p>':r.error?`<p class="ls-note">${esc(r.error)}</p>`:`<dl class="ls-facts"><div><dt>Écart maximal</dt><dd>${nf(r.max,2)} m</dd></div><div><dt>Écart moyen quadratique</dt><dd>${nf(r.rms,2)} m</dd></div><div><dt>Taille d’un point</dt><dd>${nf(r.scale,3)} m</dd></div><div><dt>Rotation</dt><dd>${nf(r.rotation,2)}°</dd></div></dl>${r.free<4?'<p class="ls-note">Avec peu de points, une coordonnée fausse reste difficile à repérer. Ajoutez-en un ou deux.</p>':''}`
    const live=()=>{const r=result();m.pts.forEach((p,i)=>{const c=box.querySelector('[data-gap="'+i+'"]');if(c)c.textContent=gap(r,i)});const v=box.querySelector('[data-verdict]');if(v)v.innerHTML=verdict(r);const s=box.querySelector('[data-add]');if(s)s.disabled=!r.matrix||m.busy}
    const field=(k,label,type='text',more='')=>`<label>${label}<input data-k="${k}" type="${type}" value="${esc(m[k])}" ${more}></label>`
    function render(){
      const keep=box.querySelector('.lov-view'),at=keep&&[keep.scrollLeft,keep.scrollTop]
      box.innerHTML=`<div class="lov-top"><label class="btn lca-file">${icon('up',16)} Choisir le fichier<input type="file" data-file accept="image/jpeg,image/png,image/webp,application/pdf"></label><label class="btn lca-file">Joindre un fichier de calage<input type="file" data-world accept=".jgw,.pgw,.wld,.tfw,.txt"></label>${m.sheets>1?`<label>Page<select data-sheet>${Array.from({length:m.sheets},(_,i)=>`<option ${i+1===m.sheet?'selected':''}>${i+1}</option>`).join('')}</select></label>`:''}</div>
        <p class="ls-note">Image JPEG, PNG ou PDF. Le fichier reste sur cet appareil, sans chiffrement. Un GeoTIFF se convertit d’abord en JPEG avec fichier .jgw depuis QGIS.</p>
        ${m.canvas?`<div class="lov-main"><div><div class="lov-tools"><button type="button" class="btn" data-zoomer="-1" aria-label="Réduire le plan">−</button><button type="button" class="btn" data-zoomer="1" aria-label="Agrandir le plan">+</button><button type="button" class="btn" data-new ${m.pts.length>=20||m.world?'disabled':''}>Ajouter un point</button></div>
          <div class="lov-view" tabindex="0" aria-label="Plan à caler. Touchez le plan pour placer le point choisi, puis ajustez avec les flèches."><div class="lov-sheet" style="width:${m.zoom*100}%"></div></div></div>
          <div>${m.world?'<p>Calage fourni par le fichier. <button type="button" class="ls-link" data-noworld>Saisir des points</button></p>':`<table class="lov-points"><thead><tr><th>N°</th><th>Point connu</th><th>X (m)</th><th>Y (m)</th><th>Écart</th><th aria-label="Retirer"></th></tr></thead><tbody>${rows()}</tbody></table><datalist id="lovKnown">${marks.map(x=>`<option value="${esc(x[0])}"></option>`).join('')}</datalist>`}
          <div data-verdict aria-live="polite">${verdict(result())}</div></div></div>
          <div class="ls-fields"><label>Nature<select data-k="kind">${['plan','ortho','fond'].map(k=>`<option value="${k}" ${k===m.kind?'selected':''}>${KINDS[k]}</option>`).join('')}</select></label>${field('name','Nom','text','maxlength="120"')}${field('source','Source ou auteur','text','maxlength="160"')}${field('date','Date du document ou de la prise de vue','date')}
          <label>Fuseau des coordonnées<select data-k="zone"><option value="30" ${m.zone===30?'selected':''}>UTM 30 Nord · WGS 84</option><option value="29" ${m.zone===29?'selected':''}>UTM 29 Nord · WGS 84</option></select></label>${m.world?'':`<label>Méthode de calage<select data-k="model"><option value="similitude">Échelle et rotation (3 points)</option><option value="affine" ${m.model==='affine'?'selected':''}>Avec déformation du papier (4 points)</option></select></label>`}</div>
          <label class="lov-check"><input type="checkbox" data-white ${m.white?'checked':''}> Rendre le papier blanc transparent</label>
          <div class="ls-actions"><button type="button" class="btn primary" data-add>Afficher sur la carte</button></div>`:'<p class="ls-none">Choisissez un plan, un extrait ou une orthophoto. Vous placerez ensuite au moins trois points connus.</p>'}`
      const sheet=box.querySelector('.lov-sheet');if(sheet){sheet.append(m.canvas);pins()}
      const now=box.querySelector('.lov-view');if(now&&at){now.scrollLeft=at[0];now.scrollTop=at[1]}
      live()
    }
    function pins(){const sheet=box.querySelector('.lov-sheet');sheet.querySelectorAll('i').forEach(i=>i.remove());m.pts.forEach((p,i)=>{if(p.px===null)return;const e=document.createElement('i');e.textContent=i+1;e.className=i===m.on?'on':'';e.style.left=p.px/m.canvas.width*100+'%';e.style.top=p.py/m.canvas.height*100+'%';sheet.append(e)})}
    const blank=()=>({px:null,py:null,x:'',y:'',known:''})
    async function open(file,sheet=1){
      try{const r=await landLens.raster(file,sheet,SIDE);if(m.kind!=='ortho'&&!m.name)m.name=file.name.replace(/\.[^.]+$/,'').slice(0,120);Object.assign(m,{file,sheet,sheets:r.sheets,canvas:r.canvas,scale:r.scale,pts:[blank(),blank(),blank()],on:0,zoom:1,world:null});if(box.isConnected)render()}catch(e){toast(e.message,'error')}
    }
    box.onclick=e=>{
      const view=e.target.closest('.lov-sheet')
      if(view&&m.canvas&&!m.world){const r=m.canvas.getBoundingClientRect(),p=m.pts[m.on];if(!p)return;p.px=(e.clientX-r.left)/r.width*m.canvas.width;p.py=(e.clientY-r.top)/r.height*m.canvas.height;pins();live();return}
      const b=e.target.closest('button');if(!b)return;const d=b.dataset
      if(d.on!==undefined){m.on=+d.on;pins();box.querySelectorAll('[data-on]').forEach((x,i)=>{x.setAttribute('aria-pressed',i===m.on);x.closest('tr').classList.toggle('on',i===m.on)})}
      if(d.drop!==undefined){m.pts.splice(+d.drop,1);m.on=Math.max(0,Math.min(m.on,m.pts.length-1));render()}
      if(d.new!==undefined){m.pts.push(blank());m.on=m.pts.length-1;render()}
      if(d.zoomer){m.zoom=Math.max(1,Math.min(8,m.zoom*(d.zoomer==='1'?1.5:1/1.5)));box.querySelector('.lov-sheet').style.width=m.zoom*100+'%'}
      if(d.noworld!==undefined){m.world=null;render()}
      if(d.add!==undefined)add()
    }
    box.onkeydown=e=>{
      const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key],p=m.pts[m.on]
      if(!step||!e.target.classList.contains('lov-view')||!p||m.world)return
      e.preventDefault();if(p.px===null){p.px=m.canvas.width/2;p.py=m.canvas.height/2}else{const k=e.shiftKey?20:1;p.px=Math.max(0,Math.min(m.canvas.width,p.px+step[0]*k));p.py=Math.max(0,Math.min(m.canvas.height,p.py+step[1]*k))}
      pins();live()
    }
    box.oninput=e=>{
      const d=e.target.dataset
      if(d.x!==undefined){m.pts[d.x].x=e.target.value;live()}
      if(d.y!==undefined){m.pts[d.y].y=e.target.value;live()}
      if(d.known!==undefined){
        const p=m.pts[d.known];p.known=e.target.value;const k=marks.find(x=>x[0]===p.known)
        if(k){const q=k[3]===m.zone?[k[1],k[2]]:landCore.toUtm(...landCore.fromUtm(k[1],k[2],k[3]),m.zone);p.x=q[0].toFixed(3).replace('.',',');p.y=q[1].toFixed(3).replace('.',',');box.querySelector('[data-x="'+d.known+'"]').value=p.x;box.querySelector('[data-y="'+d.known+'"]').value=p.y;live()}
      }
      if(d.k)m[d.k]=d.k==='zone'?+e.target.value:e.target.value
      if(d.k==='model')live()
      if(d.white!==undefined)m.white=e.target.checked
    }
    box.onchange=async e=>{
      const d=e.target.dataset
      if(d.file!==undefined&&e.target.files[0])return open(e.target.files[0])
      if(d.sheet!==undefined)return open(m.file,+e.target.value)
      if(d.world!==undefined&&e.target.files[0]){
        try{
          if(!m.canvas||!m.scale)throw Error('Choisissez d’abord l’image que ce fichier accompagne.')
          const k=G.world((await e.target.files[0].text()).slice(0,2000)),[lon,lat]=landCore.fromUtm(...G.at(k,[0,0]),m.zone);if(!geo.country(lon,lat))throw Error('Ce calage place l’image hors de Côte d’Ivoire. Vérifiez le fuseau : des mètres UTM sont attendus.')
          m.world=[k[0]/m.scale[0],k[1]/m.scale[1],k[2],k[3]/m.scale[0],k[4]/m.scale[1],k[5]];render()
        }catch(err){toast(err.message,'error')}
      }
      if(d.k==='zone')live()
    }
    async function add(){
      const r=result();if(!r.matrix||m.busy)return live()
      if(!m.name.trim()||!m.source.trim())return toast('Indiquez le nom et la source du document.','error')
      m.busy=true;live()
      try{
        const x=await keep({kind:m.kind,name:m.name.trim(),date:m.date,source:m.source.trim(),w:m.canvas.width,h:m.canvas.height,matrix:r.matrix,zone:m.zone,cell:Math.sqrt(Math.abs(r.matrix[0]*r.matrix[4]-r.matrix[1]*r.matrix[3])),white:m.white,fit:r.file?{file:true}:{points:r.residuals.length,max:r.max,rms:r.rms,model:r.kind},blob:await blobOf(m.canvas)})
        closeModal();toast('Fond ajouté à la carte');done(x)
      }catch(e){m.busy=false;live();toast(e.message,'error')}
    }
    render()
  }

  // --- Vue de la carte en GeoTIFF ------------------------------------------------------------------------------------------
  // Affine qui place l’image dans une grille UTM. Un fuseau différent passe par trois coins.
  function placed(x,zone){
    if(x.zone===zone)return x.matrix
    const [a,b,c]=x.corners.map(p=>landCore.toUtm(...p,zone));return [(b[0]-a[0])/x.w,(c[0]-a[0])/x.h,a[0],(b[1]-a[1])/x.w,(c[1]-a[1])/x.h,a[1]]
  }
  async function geotiff(view,layers,shapes,meters){
    const zone=Math.min(30,landCore.zoneOf((view[0]+view[2])/2)),cs=[[view[0],view[1]],[view[2],view[1]],[view[0],view[3]],[view[2],view[3]]].map(p=>landCore.toUtm(...p,zone)),xs=cs.map(p=>p[0]),ys=cs.map(p=>p[1]),x0=Math.min(...xs),y1=Math.max(...ys),W=Math.max(...xs)-x0,H=y1-Math.min(...ys)
    const seen=layers.filter(l=>geo.near(geo.bbox(l.image.corners),view));let cell=Math.min(meters,...seen.map(l=>l.image.cell));cell=Math.max(cell,Math.max(W,H)/SIDE)
    const w=Math.max(1,Math.round(W/cell)),h=Math.max(1,Math.round(H/cell)),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true}),at=([lon,lat])=>{const [E,N]=landCore.toUtm(lon,lat,zone);return [(E-x0)/cell,(y1-N)/cell]}
    for(const l of seen){const img=await createImageBitmap(l.image.blob),k=placed(l.image,zone);x.setTransform(k[0]/cell,-k[3]/cell,k[1]/cell,-k[4]/cell,(k[2]-x0)/cell,(y1-k[5])/cell);x.globalAlpha=l.opacity;x.globalCompositeOperation=l.image.white&&l.under?'multiply':'source-over';x.imageSmoothingEnabled=cell<l.image.cell?false:true;x.drawImage(img,0,0);img.close();x.setTransform(1,0,0,1,0,0);x.globalAlpha=1;x.globalCompositeOperation='source-over'}
    const thick=Math.max(1.5,Math.max(w,h)/900)
    for(const s of shapes){x.beginPath();s.ring.forEach((p,i)=>x[i?'lineTo':'moveTo'](...at(p)));if(s.closed)x.closePath();x.lineJoin='round';x.strokeStyle='#fff';x.lineWidth=thick*2.2;x.stroke();x.strokeStyle=s.color;x.lineWidth=thick;x.stroke()}
    const text='LOGIS PRO AFRICA. '+(seen.map(l=>l.image.name+' : '+credit(l.image)).join(' ; ')||'Sans fond image')+'. Export indicatif, sans valeur officielle.'
    return G.geotiff({width:w,height:h,data:x.getImageData(0,0,w,h).data,matrix:[cell,0,x0,0,-cell,y1],epsg:32600+zone,text:[text,landGrid.who()].filter(Boolean).join(' · '),date:today()},b=>fflate.zlibSync(b,{level:6}))
  }

  // --- Fiche GPS · coordonnées, image cadrée et code à scanner -----------------------------------------------------------------
  const google=([lon,lat])=>`https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lon.toFixed(6)}`
  function code(text){const q=qrcode(0,'M');q.addData(text,'Byte');q.make();return q.createSvgTag({scalable:true,margin:2})}
  const angle=(v,p,n)=>{const a=Math.abs(v),d=Math.floor(a),t=(a-d)*60,k=Math.floor(t);let s=((t-k)*60).toFixed(2).replace('.',',');return d+'° '+k+'′ '+s+'″ '+(v<0?n:p)}
  // Image recadrée autour du terrain, contour tracé.
  async function framed(x,ring,closed,center){
    const zone=x.zone,pts=ring.map(p=>landCore.toUtm(...p,zone)),c=landCore.toUtm(...center,zone),span=Math.max(400,...pts.map(p=>Math.max(Math.abs(p[0]-c[0]),Math.abs(p[1]-c[1]))*2.6)),side=720,k=side/span,canvas=document.createElement('canvas');canvas.width=canvas.height=side
    const g=canvas.getContext('2d'),m=x.matrix,img=await createImageBitmap(x.blob),left=c[0]-span/2,top=c[1]+span/2;g.fillStyle='#dfe5e3';g.fillRect(0,0,side,side)
    g.imageSmoothingEnabled=false;g.setTransform(m[0]*k,-m[3]*k,m[1]*k,-m[4]*k,(m[2]-left)*k,(top-m[5])*k);g.drawImage(img,0,0);img.close();g.setTransform(1,0,0,1,0,0)
    const at=p=>[(p[0]-left)*k,(top-p[1])*k];g.beginPath();if(closed){pts.forEach((p,i)=>g[i?'lineTo':'moveTo'](...at(p)));g.closePath()}else g.arc(side/2,side/2,16,0,7);g.lineWidth=7;g.strokeStyle='#000b';g.stroke();g.lineWidth=3.5;g.strokeStyle='#ffe14a';g.stroke()
    const bar=[1000,500,250,100,50].find(n=>n<=span*.35)||50;g.fillStyle='#000b';g.fillRect(12,side-46,bar*k+24,34);g.fillStyle='#fff';g.fillRect(24,side-22,bar*k,4);g.font='600 16px Arial';g.fillText(bar+' m',24,side-28)
    return canvas.toDataURL('image/jpeg',.88)
  }
  async function sheet(row){
    const s=geo.shape(row);if(!s)return toast('Renseignez d’abord la position de ce terrain.','error')
    const ring=s.pts.map(geo.lonlat),at=s.closed?geo.lonlat(landCore.centroid(s.pts)):geo.lonlat(s.at),zone=Math.min(30,landCore.zoneOf(at[0])),u=landCore.toUtm(...at,zone),span=s.closed?Math.max(...s.pts.map(p=>landCore.distance(p,landCore.toUtm(...at,30))))*2.6:0
    let photo='',image=null,busy=false,error=''
    // Une image déjà gardée sur l’appareil évite une nouvelle demande et sert hors connexion.
    await load();image=items.filter(x=>x.kind==='sat').filter(x=>{const b=geo.bbox(x.corners),m=200/111000;return at[0]-m>b[0]&&at[0]+m<b[2]&&at[1]-m>b[1]&&at[1]+m<b[3]}).sort((a,b)=>b.date.localeCompare(a.date))[0]||null
    const page=()=>`<h1>Fiche GPS</h1><h2>${esc(row.designation)}</h2><div class="lov-sheet2"><div>${photo?`<img src="${photo}" alt="Image Sentinel-2 autour du terrain" style="width:100%;max-width:380px;border-radius:8px"><p><small>${esc(image.name)} · ${esc(credit(image))} · ${nf(image.cell)} m par point, les bâtiments isolés ne se distinguent pas.</small></p>`:''}</div>
      <div><table><tbody>${[['Latitude',at[1].toFixed(6)+' · '+angle(at[1],'N','S')],['Longitude',at[0].toFixed(6)+' · '+angle(at[0],'E','O')],['UTM '+zone+' Nord, WGS 84','X '+u[0].toFixed(2)+' m · Y '+u[1].toFixed(2)+' m'],['Point donné',s.closed?'Centre du contour':'Point GPS saisi'],['Surface',row.levee||row.surface?nf(row.levee||row.surface,1)+' m²':'Non renseignée'],['Lieu',[row.quartier,row.commune].filter(Boolean).join(', ')||'Non renseigné'],['Lot',[row.lotissement,row.ilot&&'îlot '+row.ilot,row.lot&&'lot '+row.lot].filter(Boolean).join(', ')||'Non renseigné']].map(([a,b])=>`<tr><th>${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</tbody></table>
      <div style="display:flex;gap:12px;align-items:center"><div style="width:120px;height:120px;flex:none;background:#fff" class="lov-code">${code(google(at))}</div><p>Scannez ce code pour ouvrir le point dans Google Maps. Il contient seulement la latitude et la longitude.</p></div></div></div><p><small>Position indicative au ${fmtDate(today())}. Elle ne remplace pas un bornage.</small></p>`
    const box=modal('Fiche GPS','<div data-fiche></div>',820).querySelector('[data-fiche]')
    const render=()=>{box.innerHTML=page().replace(/<h1>.*?<\/h1>/,'')+`<p role="status" class="ls-note">${busy?'Recherche d’une image Sentinel-2 dégagée…':esc(error)}</p><div class="ls-actions">${image?'':`<button type="button" class="btn" data-sky ${busy?'disabled':''}>Ajouter la vue Sentinel-2</button>`}<button type="button" class="btn primary" data-print>Imprimer la fiche</button></div>`}
    const show=async()=>{photo=await framed(image,ring,s.closed,at)}
    if(image)await show().catch(()=>{image=null})
    render()
    box.onclick=async e=>{
      const b=e.target.closest('button');if(!b)return
      if(b.dataset.print!==undefined)return printSheet('Fiche GPS · '+row.designation,'<style>.lov-sheet2{display:grid;grid-template-columns:1fr 1.2fr;gap:6mm}</style>'+page())
      if(b.dataset.sky!==undefined&&!busy){busy=true;error='';render();try{image=await satellite(at,Math.max(640,span));await show()}catch(err){image=null;error=err.message}busy=false;if(box.isConnected)render()}
    }
  }

  globalThis.landOverlay={KINDS,load,remove,satellite,calibrate,geotiff,sheet,credit,facts,get list(){return owner===scope()?items:[]}}
})()
