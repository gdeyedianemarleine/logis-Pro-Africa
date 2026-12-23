// Imagerie et relief · images Sentinel-2 datées, comparaison de deux dates, relief et eaux autour d’une parcelle.
// L’écran envoie au serveur de l’application le centre et l’étendue. Le serveur lit ensuite des carreaux publics entiers.
;(()=>{
  const E=landEarth,KEY='foncier-imagerie',{mount,none,register,can,create}=landPilot.kit
  const nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d,minimumFractionDigits:d&&Math.abs(v)<10?d:0})
  const pct=v=>v===null||v===undefined?'inconnue':nf(v*100)+'\u00a0%'
  const TABS=[['images','Images datées'],['compare','Avant et après'],['relief','Relief et eaux'],['veille','Surveillance']],MONTHS=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre']
  const EXTENTS=[640,1280,2560,5120],SIDE=960,FIRST=2017
  const first=()=>({tab:'images',plot:'',size:0,year:new Date().getFullYear(),month:0,clearOnly:true,limit:'0.2',view:'map',split:50,relief:{size:2000,rain:'',runoff:'',step:'',layer:'altitude'},scenes:new Map(),years:new Map(),annual:[],one:null,before:'',after:'',ground:null,task:'',note:'',error:''})
  let m=first(),owner=null,ticket=0
  const images=new Map(),number=v=>Number(String(v??'').trim().replace(',','.'))
  const options=(list,on)=>list.map(([v,n])=>`<option value="${esc(v)}" ${String(v)===String(on??'')?'selected':''}>${esc(n)}</option>`).join('')
  const longDate=d=>fmtDate(d)

  // --- Parcelle · contour dans le fuseau de l’image -----------------------------------------------------------
  const plots=()=>landGrid.ctx().rows('parcelles').map(row=>({row,shape:landGeo.shape(row)})).filter(x=>x.shape)
  function target(){
    const list=plots(),p=list.find(x=>x.row.id===+m.plot)||list[0];if(!p)return null
    m.plot=p.row.id
    const [lon,lat]=landGeo.lonlat(p.shape.closed?landCore.centroid(p.shape.pts):p.shape.at),zone=Math.min(30,landCore.zoneOf(lon)),real=p.shape.closed
    const ring=real?p.shape.pts.map(q=>zone===30?q:landCore.toUtm(...landGeo.lonlat(q),zone)):E.disc(landCore.toUtm(lon,lat,zone)),xs=ring.map(q=>q[0]),ys=ring.map(q=>q[1]),span=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))
    const fit=EXTENTS.find(s=>s>=span*1.5)||5120
    return {row:p.row,lat,lon,zone,ring,real,span,fit,size:m.size>=fit?m.size:fit,near:[320,640,1280].find(s=>s>=span+80),key:p.row.id+'|'+ring.map(q=>q.map(Math.round)).join(' ')}
  }
  const ask=q=>api('land-earth?'+new URLSearchParams(q))
  const where=t=>({lat:t.lat.toFixed(6),lon:t.lon.toFixed(6)})
  const here=()=>page===KEY
  // Une seule recherche à la fois. Changer de parcelle abandonne la précédente.
  async function task(label,work){
    const mine=++ticket,user=sessionUser,live=()=>mine===ticket&&user===sessionUser
    m.task=label;m.error='';m.note='';if(here())render()
    try{await work(live,text=>{if(!live())return;m.task=text;const s=document.querySelector('.le [data-status]');if(s)s.textContent=text})}
    catch(e){if(live())m.error=e.network?'Connexion interrompue. Ces images viennent d’Internet.':e.message}
    if(live()){m.task='';if(here())render()}
  }
  function take(t,s){
    if(!s.scl)return
    const scl=E.layer(s.scl);m.scenes.set(s.id,{id:s.id,date:s.date,share:E.cloud(scl,E.cover(t.ring,scl)),around:E.cloud(scl)})
  }
  const known=()=>E.best([...m.scenes.values()])
  const clear=s=>s.share&&s.share.unusable<=.1

  // --- Recherches ------------------------------------------------------------------------------------------------------
  const list=()=>task('Lecture des dates de '+m.year+'…',async(live,say)=>{
    const t=target(),year=+m.year;if(!t.near)throw Error('Parcelle trop étendue pour cette lecture : 1 200 m de côté au maximum.')
    let after='',n=0
    do{
      const r=await ask({what:'dates',...where(t),size:t.near,year,...(after?{after}:{})});if(!live())return
      for(const s of r.scenes)take(t,s)
      n+=r.scenes.length;after=r.next;m.years.set(year,{total:r.total,done:!r.next});say('Nuages mesurés sur '+n+' images sur '+r.total+'…')
    }while(after)
  })
  const annual=()=>task('Recherche d’une image dégagée par année…',async(live,say)=>{
    const t=target(),now=new Date().getFullYear();if(!t.near)throw Error('Parcelle trop étendue pour cette lecture : 1 200 m de côté au maximum.')
    m.annual=[]
    for(let year=now;year>=FIRST;year--){
      if(!live())return
      say('Année '+year+' · '+m.annual.length+' image(s) trouvée(s)…')
      const r=await ask({what:'clear',...where(t),size:t.near,year,near:String(+m.month+1).padStart(2,'0')+'-15'});if(!live())return
      if(!r.scene){m.annual.push({year,none:r.total?'Aucune image lisible':'Aucune image publiée'});continue}
      take(t,r.scene);const s=m.scenes.get(r.scene.id)
      if(!s?.share||s.share.unusable>.5){m.annual.push({year,none:'Parcelle sous les nuages sur les images lues'});continue}
      await image(t,s.id);if(!live())return
      m.annual.push({year,id:s.id});if(here()&&m.tab==='images')render()
    }
  })
  // Images gardées en mémoire le temps de la session, vingt au plus.
  async function image(t,id,bands=false){
    const key=[id,t.key,t.size].join('|'),old=images.get(key)
    if(old&&(!bands||old.layers.B04)){images.delete(key);images.set(key,old);return old}
    const r=await ask({what:'scene',...where(t),size:t.size,id,...(bands?{bands:1}:{})})
    for(const k of Object.keys(r.layers))r.layers[k]=E.layer(r.layers[k])
    images.set(key,r);while(images.size>20)images.delete(images.keys().next().value)
    return r
  }
  const STATE={ok:['ok','Peu ou pas de voile'],doubt:['warn','Voile ou nuages possibles'],veil:['danger','Voile ou nuages probables']}
  const quality=s=>s.sharp||=E.sharp(s.layers.TCI)
  const cached=(t,id)=>images.get([id,t.key,t.size].join('|'))
  const show=id=>{m.one=id;task('Lecture de l’image du '+longDate(m.scenes.get(id).date)+'…',async()=>{await image(target(),id)}).then(()=>here()&&document.querySelector('.le-one')?.scrollIntoView({block:'nearest'}))}
  const compare=()=>task('Lecture des deux images et de leurs bandes de mesure…',async()=>{
    const t=target();if(!m.before||!m.after||m.before===m.after)throw Error('Choisissez deux images différentes.')
    await Promise.all([image(t,m.before,true),image(t,m.after,true)])
  })
  function pair(t){
    const a=cached(t,m.before),b=cached(t,m.after);if(!a?.layers.B04||!b?.layers.B04)return null
    if([a,b].some(s=>quality(s).state==='veil'))return {a,b,veil:[a,b].filter(s=>quality(s).state==='veil')}
    const x=E.indices(a),y=E.indices(b),limit=number(m.limit);return {a,b,result:E.change(x,y,E.cover(t.ring,x),limit),limit}
  }
  const relief=()=>task('Lecture du relief…',async live=>{
    const t=target(),f=m.relief,dry=!String(f.rain).trim(),rain=number(f.rain),runoff=number(f.runoff)
    if(!dry&&!(rain>0&&rain<=1000))throw Error('Pluie attendue entre 1 et 1 000 mm, ou laissez vide.')
    if(!dry&&!(runoff>0&&runoff<=1))throw Error('Indiquez la part qui ruisselle, entre 0 et 1.')
    if(t.span>+f.size*.8)throw Error('Élargissez la zone de relief : elle est trop petite pour cette parcelle.')
    const key=t.key+'|'+f.size;let raw=m.ground?.key===key?m.ground.raw:null
    raw||=await ask({what:'relief',...where(t),size:f.size});if(!live())return
    const a=E.analyse(raw,t.ring,dry?{}:{rain,runoff}),step=number(f.step)||E.step(a.low,a.high)
    m.ground={key,raw,a,step,lines:surveyCore.contours(a.model,step)}
  })

  // --- Dessin · une toile par vue, la même à l’écran et dans l’export -------------------------------------------------
  const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c}
  const raster=(w,h,color,side)=>{
    const small=canvas(w,h),x=small.getContext('2d'),d=x.createImageData(w,h);for(let i=0;i<w*h;i++){const c=color(i);if(!c)continue;d.data[i*4]=c[0];d.data[i*4+1]=c[1];d.data[i*4+2]=c[2];d.data[i*4+3]=c[3]??255}
    x.putImageData(d,0,0);const c=canvas(side,Math.round(side*h/w)),y=c.getContext('2d');y.imageSmoothingEnabled=false;y.drawImage(small,0,0,c.width,c.height);return c
  }
  const place=(c,g)=>([x,y])=>[(x-g.x0)/(g.w*g.dx)*c.width,(g.y0-y)/(g.h*g.dy)*c.height]
  function trace(c,g,line,{color,width=2,close=false,dash=[]}){
    const x=c.getContext('2d'),at=place(c,g);x.beginPath();line.forEach((p,i)=>x[i?'lineTo':'moveTo'](...at(p)));if(close)x.closePath();x.strokeStyle=color;x.lineWidth=width;x.setLineDash(dash);x.lineJoin='round';x.stroke();x.setLineDash([])
  }
  function outline(c,g,t){const k=c.width/480;trace(c,g,t.ring,{color:'#000c',width:3.4*k,close:true});trace(c,g,t.ring,{color:'#ffe14a',width:1.7*k,close:true,dash:t.real?[]:[5*k,4*k]})}
  function furniture(c,g){
    const x=c.getContext('2d'),k=c.width/480,metres=[2000,1000,500,250,100,50].find(n=>n<=g.w*g.dx*.3)||20,w=metres/(g.w*g.dx)*c.width
    x.fillStyle='#000b';x.fillRect(6*k,c.height-26*k,w+12*k,20*k);x.fillStyle='#fff';x.fillRect(12*k,c.height-11*k,w,2*k);x.font='600 '+10*k+'px Arial,sans-serif';x.textBaseline='bottom';x.textAlign='left';x.fillText(metres>=1000?metres/1000+' km':metres+' m',12*k,c.height-12*k)
    x.fillStyle='#000b';x.fillRect(c.width-26*k,6*k,20*k,28*k);x.fillStyle='#fff';x.beginPath();x.moveTo(c.width-16*k,9*k);x.lineTo(c.width-11*k,20*k);x.lineTo(c.width-21*k,20*k);x.fill();x.textAlign='center';x.fillText('N',c.width-16*k,32*k)
  }
  function photo(t,s,side=SIDE,bare=false){
    const l=s.layers.TCI,c=raster(l.w,l.h,i=>[l.data[i*3],l.data[i*3+1],l.data[i*3+2]],side);outline(c,l,t);if(!bare)furniture(c,l);return c
  }
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16))
  function changes(t,p,side=SIDE){
    const l=p.b.layers.TCI,r=p.result,colors=E.KINDS.map(k=>k&&rgb(k[2])),c=raster(l.w,l.h,i=>{
      const k=r.kind[i],v=Math.round((l.data[i*3]+l.data[i*3+1]+l.data[i*3+2])/3*.55+90)
      return k===255?((i%l.w+Math.floor(i/l.w))%2?[120,120,120]:[200,200,200]):colors[k]||[v,v,v]
    },side);outline(c,l,t);furniture(c,l);return c
  }
  const ramp=[[46,110,80],[122,160,94],[206,196,128],[196,146,86],[150,96,62],[240,236,230]],mix=(k,list)=>{const n=Math.max(0,Math.min(.9999,k))*(list.length-1),i=Math.floor(n),f=n-i;return list[i].map((v,j)=>v+(list[i+1][j]-v)*f)}
  const STEEP=[['Moins de 2 %',[214,232,205]],['2 à 5 %',[245,214,120]],['5 à 15 %',[232,140,62]],['Plus de 15 %',[178,42,40]]]
  function terrain(t,side=SIDE){
    const {a,lines}=m.ground,g=a.grid,layer=m.relief.layer,z=a.z
    const c=raster(g.w,g.h,i=>{
      if(Number.isNaN(z[i]))return [225,225,225];if(a.sea[i])return [120,170,214]
      const x=i%g.w,e=z[x<g.w-1?i+1:i]-z[x?i-1:i],s=z[i+g.w]-z[i-g.w],shade=Number.isFinite(e)&&Number.isFinite(s)?Math.max(.62,Math.min(1.18,1+(s-e)/g.dx*1.1)):1
      let q=layer==='pentes'?STEEP[a.slope[i]<2?0:a.slope[i]<5?1:a.slope[i]<15?2:3][1]:mix((z[i]-a.low)/Math.max(1,a.high-a.low),ramp)
      if(layer!=='pentes')q=q.map(v=>Math.min(255,v*shade))
      if(layer==='eaux'){q=q.map(v=>v*.45+140);if(a.basin[i]===1)q=[92,150,222];if(a.depth[i]>.1&&a.rain)q=[24,60,150]}
      return q
    },side),k=side/480
    if(layer!=='pentes')for(const l of lines)trace(c,g,l.line,{color:l.major?'#4a2f14cc':'#4a2f1466',width:(l.major?1.3:.6)*k})
    if(layer==='eaux')for(const f of a.flows)trace(c,g,f.line,{color:'#0b3fa8',width:Math.min(3.2,.8+f.share*9)*k})
    if(layer!=='pentes'){const x=c.getContext('2d'),at=place(c,g);x.font='700 '+9*k+'px Arial,sans-serif';x.textAlign='center';x.textBaseline='middle';for(const l of lines)if(l.major&&l.line.length>14){const [u,v]=at(l.line[l.line.length>>1]);x.lineWidth=2.6*k;x.strokeStyle='#fffd';x.strokeText(l.z,u,v);x.fillStyle='#3a2410';x.fillText(l.z,u,v)}}
    outline(c,g,t);furniture(c,g);return c
  }

  // --- Exports · la source et la date sont écrites dans l’image -------------------------------------------------------
  function board(title,views,notes){
    const w=views.length>1?1400:1100,gap=24,cell=(w-gap*(views.length+1))/views.length,probe=canvas(8,8).getContext('2d'),wrap=(text,size,bold)=>{probe.font=(bold?'700 ':'')+size+'px Arial,sans-serif';const out=[];let l='';for(const word of text.split(' ')){const n=l?l+' '+word:word;if(probe.measureText(n).width>w-gap*2&&l){out.push(l);l=word}else l=n}return [...out,l]}
    const head=wrap(title,28,true),foot=notes.flatMap(n=>wrap(n,16)),tall=Math.max(...views.map(v=>v.image.height/v.image.width*cell)),h=gap*2+head.length*36+30+tall+gap+foot.length*22
    const c=canvas(w,Math.ceil(h)),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.fillStyle='#10231d';x.textBaseline='top';x.font='700 28px Arial,sans-serif';head.forEach((l,i)=>x.fillText(l,gap,gap+i*36))
    let y=gap+head.length*36+6;x.font='600 18px Arial,sans-serif';views.forEach((v,i)=>x.fillText(v.name,gap+i*(cell+gap),y,cell));y+=26;views.forEach((v,i)=>x.drawImage(v.image,gap+i*(cell+gap),y,cell,v.image.height/v.image.width*cell));y+=tall+14
    x.font='16px Arial,sans-serif';foot.forEach((l,i)=>x.fillText(l,gap,y+i*22));return c
  }
  const slug=t=>String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,50).toLowerCase()||'parcelle'
  const save=(name,c)=>{if(!canExport())return toast('Export non autorisé pour ce compte.','error');c.toBlob(b=>landGrid.download(name,b,'image/png'),'image/png')}
  const years=(...s)=>[...new Set(s.map(x=>x.date.slice(0,4)))].join(', ')
  const satellite=s=>s.satellite.replace('sentinel-','Sentinel-').toUpperCase().replace('SENTINEL','Sentinel')
  const LIMIT='Un pixel couvre 10 m sur 10 m. Une clôture, une borne ou une petite maison ne se voit pas. La position des images peut varier d’environ un pixel.'
  function facts(t,p){
    const r=p.result,part=s=>E.KINDS.map((k,i)=>k&&s.parts[i]>=1?k[1].toLowerCase()+' '+nf(s.parts[i])+' m²':'').filter(Boolean).join(', ')||'aucun changement au-dessus du seuil'
    return {inner:part(r.inner),all:part(r.all)}
  }
  function report(t,p){
    const f=facts(t,p),s=x=>longDate(x.date)+' ('+satellite(x)+', '+x.id+')'
    return ['Comparaison d’images satellite du '+s(p.a)+' et du '+s(p.b)+'.',(t.real?'Sur la parcelle : ':'Dans un rayon de 50 m autour du point : ')+f.inner+'. Surface comparable : '+pct(p.result.inner.seen/p.result.inner.area)+'.','NDVI moyen : '+(p.result.inner.before===null?'non mesurable':nf(p.result.inner.before,2)+' puis '+nf(p.result.inner.after,2))+'. Seuil retenu : '+nf(p.limit,2)+'.',...([p.a,p.b].some(z=>quality(z).state==='doubt')||Math.abs(p.result.drift)>.1?['Résultat fragile : voile possible, ou végétation différente sur la plus grande partie de l’image.']:[]),'Indice à vérifier sur le terrain. '+LIMIT,E.SOURCES.sky.credit(years(p.a,p.b))+'.'].join('\n')
  }
  const record=()=>{const t=target(),p=pair(t);if(p?.result)create('verifications',{objet:'Imagerie satellite · '+t.row.designation,plateforme:'Imagerie Sentinel-2 (Copernicus)',parcelle:t.row.id,recherche:p.a.id+' / '+p.b.id,date:today(),resultat:'En attente',note:report(t,p)})}
  const recordOne=()=>{const t=target(),s=cached(t,m.one);if(s)create('verifications',{objet:'Imagerie satellite · '+t.row.designation,plateforme:'Imagerie Sentinel-2 (Copernicus)',parcelle:t.row.id,recherche:s.id,date:today(),resultat:'En attente',note:'Image '+satellite(s)+' du '+longDate(s.date)+'. Nuages sur la parcelle : '+pct(m.scenes.get(s.id)?.share?.cloud)+'.\nÉtat visible (terrain nu, planté ou occupé) : à compléter.\n'+LIMIT+'\n'+E.SOURCES.sky.credit(years(s))+'.'})}
  const exportOne=()=>{const t=target(),s=cached(t,m.one);if(s)save('image-'+slug(t.row.designation)+'-'+s.date+'.png',board(t.row.designation+' · image du '+longDate(s.date),[{name:satellite(s)+' · nuages sur la parcelle '+pct(m.scenes.get(s.id)?.share?.cloud),image:photo(t,s)}],[LIMIT,'Fichier source : '+s.id+' · '+E.SOURCES.sky.host+'.',E.SOURCES.sky.credit(years(s))+'.']))}
  const exportPair=()=>{const t=target(),p=pair(t);if(p?.result)save('comparaison-'+slug(t.row.designation)+'-'+p.a.date+'-'+p.b.date+'.png',board(t.row.designation+' · '+longDate(p.a.date)+' et '+longDate(p.b.date),[{name:'Avant · '+longDate(p.a.date),image:photo(t,p.a)},{name:'Après · '+longDate(p.b.date),image:photo(t,p.b)},{name:'Changements détectés',image:changes(t,p)}],[...E.KINDS.filter((k,i)=>k&&p.result.all.parts[i]).map(k=>({'#e5383b':'Rouge','#f7a325':'Orange','#2fa84f':'Vert','#2b6fe0':'Bleu','#a24bd6':'Violet'})[k[2]]+' : '+k[1].toLowerCase()+'.'),...report(t,p).split('\n')]))}
  const groundFile=ext=>'relief-'+slug(target().row.designation)+'-'+m.relief.size+'m'+ext
  const guard=fn=>()=>{if(!canExport())return toast('Export non autorisé pour ce compte.','error');fn()}
  const exportRelief=()=>{const t=target(),a=m.ground.a;save(groundFile('.png'),board(t.row.designation+' · '+{altitude:'altitudes',pentes:'pentes',eaux:'écoulement et bassin versant'}[m.relief.layer],[{name:'Altitude moyenne de la parcelle : '+nf(a.plot.mean,1)+' m · pente moyenne '+nf(a.plot.slope,1)+' %',image:terrain(t)}],[{altitude:'Du vert, bas, au brun puis au blanc, haut. Courbes tous les '+m.ground.step+' m.',pentes:'Vert pâle : moins de 2 %. Jaune : 2 à 5 %. Orange : 5 à 15 %. Rouge : plus de 15 %.',eaux:'Traits bleus : chemins de l’eau. Bleu clair : terrains dont l’eau rejoint la parcelle. Courbes tous les '+m.ground.step+' m.'+(a.rain?' Bleu foncé : creux remplis pour '+nf(a.rain)+' mm de pluie et une part ruisselée de '+nf(a.runoff,2)+', souvent faux en ville.':'')}[m.relief.layer],'Modèle de surface à 30 m : les bâtiments et les arbres sont compris dans l’altitude. Ne remplace pas un levé.',E.SOURCES.ground.credit+'.',E.SOURCES.ground.waiver]))}

  // --- Vues ----------------------------------------------------------------------------------------------------------------
  const figure=(slot,label,caption)=>`<figure class="le-map"><div data-slot="${slot}" data-label="${esc(label)}"></div><figcaption>${caption}</figcaption></figure>`
  const source=k=>`<p class="ls-note le-source"><b>Source</b> · ${esc(E.SOURCES[k].name)}, ${esc(E.SOURCES[k].detail)}. ${esc(E.SOURCES[k].licence)}. Lu sur ${esc(E.SOURCES[k].host)}.</p>`
  const wait=()=>m.task?'disabled':''
  const share=s=>s.share.cloud===null?'<span class="lp-tone">Hors image</span>':`<span class="lp-tone ${clear(s)?'ok':s.share.unusable<.5?'warn':'danger'}">${pct(s.share.cloud)} selon la source</span>`
  function imagesTab(t){
    const all=known(),year=all.filter(s=>s.date.startsWith(m.year+'-')),shown=year.filter(s=>!m.clearOnly||clear(s)),done=m.years.get(+m.year),one=m.one&&cached(t,m.one)
    const now=new Date().getFullYear(),cards=m.annual.filter(x=>x.none||cached(t,x.id))
    return `<section class="ls-panel"><header><h2>Une image par année</h2><small>Depuis ${FIRST}</small></header><div class="ls-fields"><label>Mois recherché<select name="month">${options(MONTHS.map((n,i)=>[i,n]),m.month)}</select></label></div><div class="ls-exports"><button type="button" class="btn primary" data-annual ${wait()}>Chercher une image claire par année</button></div>
      <p class="ls-note">Le même mois chaque année évite de confondre une saison avec un changement. Janvier est souvent le mois le plus dégagé.</p>
      ${cards.length?`<ul class="le-years">${cards.map(x=>x.none?`<li><b>${x.year}</b><small>${x.none}</small></li>`:`<li>${`<button type="button" data-see="${x.id}" aria-label="Voir l’image du ${longDate(m.scenes.get(x.id).date)}"><span data-slot="year:${x.id}"></span></button>`}<b>${longDate(m.scenes.get(x.id).date)}</b><small>${STATE[quality(cached(t,x.id)).state][1]}</small></li>`).join('')}</ul>${cards.filter(x=>x.id).length>1?`<div class="ls-exports"><button type="button" class="btn" data-extremes ${wait()}>Comparer la plus ancienne et la plus récente</button></div>`:''}`:''}</section>
      ${one?`<section class="ls-panel le-one"><header><h2>Image du ${longDate(one.date)}</h2><small>${satellite(one)}</small></header><p><span class="lp-tone ${STATE[quality(one).state][0]}">${STATE[quality(one).state][1]}</span></p>${figure('one','Image satellite du '+longDate(one.date)+', parcelle entourée en jaune',`Prise à ${esc(new Date(one.at).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit',timeZone:'Africa/Abidjan'}))}. Côté ${nf(t.size)} m. ${E.SOURCES.sky.credit(years(one))}.`)}
        <div class="ls-exports"><button type="button" class="btn" data-before="${one.id}">Garder comme image avant</button><button type="button" class="btn" data-after="${one.id}">Garder comme image après</button>${canExport()?'<button type="button" class="btn" data-export-one>Télécharger l’image</button>':''}${can('verifications','write')?'<button type="button" class="btn" data-record-one>Consigner un constat</button>':''}</div><p class="ls-note">${LIMIT}</p></section>`:''}
      <section class="ls-panel"><header><h2>Toutes les dates d’une année</h2>${done?`<small>${accord(year.filter(clear).length,'image(s) claire(s)')} sur ${year.length}</small>`:''}</header><div class="ls-fields"><label>Année<select name="year">${options(Array.from({length:now-FIRST+1},(_,i)=>[now-i,now-i]),m.year)}</select></label><label class="lx-check"><input type="checkbox" name="clearOnly" ${m.clearOnly?'checked':''}> Seulement les images claires sur la parcelle</label></div><div class="ls-exports"><button type="button" class="btn primary" data-list ${wait()}>Chercher les images de ${m.year}</button></div>
      ${done?shown.length?`<ul class="le-dates">${shown.map(s=>`<li><span><b>${longDate(s.date)}</b><small>${s.id.slice(0,3).replace('S2','Sentinel-2')} · alentours ${pct(s.around.cloud)}</small></span>${share(s)}<button type="button" class="btn" data-see="${s.id}" ${wait()} aria-label="Voir l’image du ${longDate(s.date)}">Voir</button></li>`).join('')}</ul>`:none(year.length?'Aucune image claire cette année sur cette parcelle. Décochez le filtre pour voir les autres.':'Aucune image publiée pour cette année et cette zone.'):''}
      <p class="ls-note">Le pourcentage est la part de nuages, d’ombre et de voile. Il est calculée sur la parcelle, à 20 m près, avec les classes fournies par le programme Copernicus. Elles laissent passer des voiles : la netteté est mesurée une seconde fois à l’ouverture de l’image. Regardez-la avant de conclure.</p>${source('sky')}</section>`
  }
  function compareTab(t){
    const all=known().filter(s=>s.share.unusable<=.5),list=[['','Choisir'],...all.map(s=>[s.id,longDate(s.date)+' · '+s.id.slice(0,3)+' · '+pct(s.share.cloud)+' de nuages'])],p=pair(t),r=p?.result,hazy=p&&[p.a,p.b].some(s=>quality(s).state==='doubt'),late=p&&p.a.date>p.b.date
    const gap=p&&Math.abs(new Date(p.a.date).getMonth()-new Date(p.b.date).getMonth()),season=gap>6?12-gap:gap
    return `<section class="ls-panel">${all.length<2?none('Cherchez d’abord des images dans l’onglet Images datées. Deux dates au moins sont nécessaires.'):''}<div class="ls-fields"><label>Image avant<select name="before">${options(list,m.before)}</select></label><label>Image après<select name="after">${options(list,m.after)}</select></label><label>Seuil de changement<select name="limit">${options([['0.12','Sensible · 0,12'],['0.2','Normal · 0,20'],['0.3','Prudent · 0,30']],m.limit)}</select></label></div><div class="ls-exports"><button type="button" class="btn primary" data-compare ${wait()||(m.before&&m.after?'':'disabled')}>Comparer les deux dates</button></div></section>
    ${p?`<section class="ls-panel"><header><h2>${longDate(p.a.date)} et ${longDate(p.b.date)}</h2></header>${late?'<p class="ls-warn">L’image avant est plus récente que l’image après. Inversez les deux dates.</p>':''}${season>2?'<p class="ls-warn">Les deux images ne sont pas de la même saison. Une baisse de végétation peut être naturelle.</p>':''}${p.veil?`<p class="ls-warn">Changements non calculés : voile ou nuages probables sur l’image du ${p.veil.map(s=>longDate(s.date)).join(' et du ')}. Choisissez une autre date.</p>`:hazy?'<p class="ls-warn">Une des deux images paraît voilée. Le résultat peut être faux : essayez une autre date.</p>':''}${r&&Math.abs(r.drift)>.1?`<p class="ls-warn">La végétation mesurée ${r.drift<0?'baisse':'monte'} sur la plus grande partie de l’image. Un grand chantier, la saison, un voile ou le traitement de l’image peuvent l’expliquer.</p>`:''}
      <figure class="le-map"><div class="le-split" style="--at:${m.split}%"><div data-slot="after" data-label="Image après, du ${longDate(p.b.date)}"></div><div data-slot="before" class="le-top" data-label="Image avant, du ${longDate(p.a.date)}"></div><i aria-hidden="true"></i><b class="le-left">Avant</b><b class="le-right">Après</b></div><label class="le-range">Glisser entre avant et après<input type="range" name="split" min="0" max="100" value="${m.split}"></label><figcaption>Côté ${nf(t.size)} m. ${E.SOURCES.sky.credit(years(p.a,p.b))}.</figcaption></figure></section>
      ${!r?'':`<section class="ls-panel"><header><h2>Changements détectés</h2><small>Indice à vérifier sur le terrain</small></header><div class="le-two">${figure('change','Carte des changements, parcelle entourée en jaune','Gris : pas de changement au-dessus du seuil. Damier : nuage, grande tache claire ou absence de mesure.')}<div><div class="le-scroll"><table class="le-table"><thead><tr><th scope="col">Nature</th><th scope="col">${t.real?'Parcelle':'Rayon de 50 m'}</th><th scope="col">Toute l’image</th></tr></thead><tbody>${E.KINDS.map((k,i)=>k?`<tr><th scope="row"><i style="background:${k[2]}"></i>${k[1]}</th><td>${nf(r.inner.parts[i])} m²</td><td>${nf(r.all.parts[i]/1e4,2)} ha</td></tr>`:'').join('')}<tr><th scope="row">Surface comparable</th><td>${pct(r.inner.seen/r.inner.area)}</td><td>${pct(r.all.seen/r.all.area)}</td></tr><tr><th scope="row">Végétation moyenne (NDVI)</th><td>${r.inner.before===null?'Non mesurable':nf(r.inner.before,2)+' puis '+nf(r.inner.after,2)}</td><td>${r.all.before===null?'Non mesurable':nf(r.all.before,2)+' puis '+nf(r.all.after,2)}</td></tr></tbody></table></div>
      <p class="ls-note">${LIMIT} Le calcul compare la végétation (NDVI) et les surfaces minérales (NDBI). Il ne distingue pas un chantier, un brûlis, un labour ou un toit.${r.inner.area<900?' Cette parcelle couvre moins de 9 pixels : la surface estimée est très incertaine.':''}</p></div></div>
      <div class="ls-exports">${can('verifications','write')?'<button type="button" class="btn primary" data-record>Consigner et demander un contrôle terrain</button>':''}${canExport()?'<button type="button" class="btn" data-export-pair>Télécharger la comparaison</button>':''}${register('verifications','Ouvrir les vérifications')}</div>${source('sky')}</section>`}`:''}`
  }
  // --- Surveillance · réglage, dernier passage et constats de la parcelle ---
  const watchOf=t=>landGrid.ctx().rows('surveillances').find(w=>w.parcelle===t.row.id)
  function veilleTab(t){
    const w=watchOf(t),write=can('surveillances','write'),found=landGrid.ctx().rows('constats').filter(c=>c.parcelle===t.row.id).sort((a,b)=>String(b.date).localeCompare(String(a.date))),now=new Date().getFullYear()
    return `<section class="ls-panel"><header><h2>Surveiller cette parcelle</h2><small>${w?w.active?'Active':'Arrêtée':'Non surveillée'}</small></header>
      <p>La dernière image dégagée est comparée à celle de la même saison d’une année passée. Un constat est créé si la surface changée atteint votre seuil.</p>
      ${write?`<form data-watch class="ls-fields"><label>Fréquence<select name="frequence">${options(Object.keys(landWatch.DAYS).map(k=>[k,k]),w?.frequence||'Chaque mois')}</select></label><label>Alerter à partir de (m²)<input name="seuil" inputmode="numeric" required value="${esc(w?.seuil??'')}"></label><label>Comparer à l’année<select name="depuis">${options([['','Année précédente'],...Array.from({length:now-FIRST},(_,i)=>[now-1-i,now-1-i])],w?.depuis??'')}</select></label><div class="ls-exports wide"><button type="button" class="btn primary" data-watch-save>${w?.active?'Enregistrer le réglage':'Surveiller cette parcelle'}</button>${w?.active?'<button type="button" class="btn" data-watch-stop>Arrêter la surveillance</button>':''}</div></form>`:''}
      ${w?`<dl class="ls-facts"><div><dt>Dernier passage</dt><dd>${w.passage?longDate(w.passage):'Aucun'}</dd></div></dl>${w.bilan?`<p><b>Résultat</b> · ${esc(w.bilan)}</p>`:''}${w.active&&write?`<div class="ls-exports"><button type="button" class="btn" data-watch-now ${wait()}>Vérifier maintenant</button></div>`:''}`:''}
      <p class="ls-note">En activant la surveillance, vous autorisez le serveur à lire ces images sans autre clic. Le passage automatique demande un serveur allumé en permanence, relié à Internet. Avec un hébergement à la demande, comme Vercel, utilisez « Vérifier maintenant ».</p>
      <p class="ls-note">${LIMIT} Le signal vient de deux indices, végétation et surfaces minérales, sans intelligence artificielle. Il ne reconnaît ni une construction, ni une clôture, ni un défrichement : il indique où regarder.</p></section>
      <section class="ls-panel"><header><h2>Changements repérés</h2><small>${found.length}</small></header>${found.length?`<ul class="lpi-mini">${found.slice(0,50).map(c=>`<li><span><b>${c.avant?longDate(c.avant):'—'} et ${c.apres?longDate(c.apres):'—'}</b><small>${nf(c.surface||0)} m² · ${esc(c.nature||'')}</small></span><span class="lp-tone ${c.etat==='Confirmé sur place'?'danger':c.etat==='Sans suite'?'ok':'warn'}">${esc(c.etat||'À vérifier')}</span></li>`).join('')}</ul><div class="lpi-bar">${register('constats','Ouvrir les constats')}</div>`:none('Aucun changement au-dessus du seuil.')}${source('sky')}</section>`
  }
  function watchSave(){
    const t=target(),f=document.querySelector('[data-watch]').elements,seuil=number(f.seuil.value),depuis=f.depuis.value?+f.depuis.value:null,w=watchOf(t)
    if(!(seuil>=100))return toast('Seuil de 100 m² au moins : un pixel couvre 100 m².','error')
    if(!t.near)return toast('Parcelle trop étendue : 1 200 m de côté au maximum.','error')
    const cells={frequence:f.frequence.value,seuil,depuis,active:true}
    if(w)landGrid.set('surveillances',w.id,cells);else landGrid.add('surveillances',[{parcelle:t.row.id,...Object.fromEntries(Object.entries(cells).filter(([,v])=>v!==null))}])
    toast('Surveillance enregistrée');render()
  }
  const watchNow=()=>task('Recherche de deux images dégagées de la même saison…',async live=>{
    const t=target(),w=watchOf(t);if(!w||w.id<0)throw Error('Attendez l’enregistrement de la surveillance.')
    const r=await landWatch.check(ask,t.row,{today:today(),since:w.depuis,last:w.image});if(!live())return
    for(const o of landWatch.ops(w,r,today()))if(o.op==='set')landGrid.set('surveillances',w.id,o.cells);else landGrid.add('constats',[o.cells])
    toast(r.wait||(r.changed>=w.seuil?'Changement repéré, à vérifier sur place.':'Pas de changement au-dessus de votre seuil.'))
  })
  function reliefTab(t){
    const f=m.relief,g=m.ground?.key===t.key+'|'+f.size?m.ground:null,a=g?.a,area=v=>v>=1e4?nf(v/1e4,1)+' ha':nf(v)+' m²',land=a?.parts.reduce((n,v)=>n+v,0)
    return `<section class="ls-panel"><form data-relief><div class="ls-fields"><label>Zone étudiée<select name="size">${options([[2000,'2 km de côté'],[4000,'4 km de côté'],[5800,'5,8 km de côté']],f.size)}</select></label><label>Courbes de niveau<select name="step">${options([['','Automatique'],[2,'Tous les 2 m'],[5,'Tous les 5 m'],[10,'Tous les 10 m'],[20,'Tous les 20 m']],f.step)}</select></label><label>Pluie de l’épisode (mm), facultatif<input name="rain" inputmode="decimal" autocomplete="off" value="${esc(f.rain)}"></label><label>Part qui ruisselle (0 à 1)<input name="runoff" inputmode="decimal" autocomplete="off" value="${esc(f.runoff)}"></label></div><div class="ls-exports"><button class="btn primary" ${wait()}>Étudier le relief</button></div></form><p class="ls-note">La pluie et le ruissellement sont vos hypothèses. Sans eux, l’écran trace seulement le chemin de l’eau et le bassin versant.</p></section>
    ${a?`<section class="ls-panel"><header><h2>Relief autour de la parcelle</h2><small>Altitudes de ${nf(a.low)} à ${nf(a.high)} m</small></header><div class="lpi-filters" role="group" aria-label="Couche affichée">${[['altitude','Altitudes'],['pentes','Pentes'],['eaux','Eaux et bassin versant']].map(([k,n])=>`<button type="button" class="btn" data-layer="${k}" aria-pressed="${f.layer===k}">${n}</button>`).join('')}</div>
      <div class="le-two">${figure('terrain','Carte du relief, parcelle entourée en jaune',f.layer==='pentes'?`<span class="le-key">${STEEP.map(([n,c],i)=>`<span><i style="background:rgb(${c})"></i>${n} · ${pct(land?a.parts[i]/land:0)}</span>`).join('')}</span>`:f.layer==='eaux'?`<span class="le-key"><span><i style="background:rgb(92,150,222)"></i>Terrains dont l’eau rejoint la parcelle</span><span><i style="background:#0b3fa8"></i>Chemins de l’eau</span>${a.rain?'<span><i style="background:rgb(24,60,150)"></i>Creux rempli par la pluie, souvent faux en ville</span>':''}</span>`:'Du vert, bas, au brun puis au blanc, haut. Courbes tous les '+g.step+' m.')}
      <div><dl class="ls-facts"><div><dt>Altitude moyenne</dt><dd>${nf(a.plot.mean,1)} m</dd></div>${a.plot.high-a.plot.low>=.1?`<div><dt>Du plus bas au plus haut</dt><dd>${nf(a.plot.low,1)} à ${nf(a.plot.high,1)} m</dd></div>`:''}<div><dt>Pente moyenne</dt><dd>${nf(a.plot.slope,1)} %</dd></div><div><dt>Bassin versant en amont</dt><dd>${a.upstream.open?'Au moins ':''}${area(a.upstream.area)}</dd></div>${a.rain?`<div><dt>Eau reçue de l’amont</dt><dd>${a.upstream.open?'Au moins ':''}${nf(a.upstream.volume)} m³</dd></div><div><dt>Creux sur la parcelle</dt><dd>${a.plot.pool>.1?'Jusqu’à '+nf(a.plot.pool,1)+' m d’eau':'Aucun repéré'}</dd></div>`:''}${a.plot.water?`<div><dt>Eau permanente</dt><dd>${pct(a.plot.water)} de la parcelle</dd></div>`:''}</dl>
      ${a.upstream.open?'<p class="ls-note"><b>Le bassin versant sort de la zone étudiée.</b> Élargissez la zone pour le compléter.</p>':''}${g.raw.missing.length?'<p class="ls-note">Une partie de la zone n’a pas de relief publié, en général la mer.</p>':''}${g.raw.mask?'':'<p class="ls-note">Le masque des eaux n’a pas répondu : lagunes et rivières ne sont pas colorées.</p>'}
      <p class="ls-note">Modèle de surface : toits et arbres sont compris, ce qui crée de faux creux et de fausses pentes en ville et sous couvert. Une valeur tous les 30 m, altitudes EGM2008 à quelques mètres près. Caniveaux, buses et nappe sont inconnus. Pour un avis d’inondabilité, faites lever le terrain.</p></div></div>
      ${canExport()?'<div class="ls-exports"><button type="button" class="btn" data-export-relief>Télécharger la carte</button><button type="button" class="btn" data-points>Points en CSV</button><button type="button" class="btn" data-curves>Courbes en CSV</button><button type="button" class="btn" data-dxf>Points et courbes en DXF</button></div>':''}<p class="ls-note">Coordonnées exportées en WGS 84 / UTM ${t.zone} Nord.</p>${source('ground')}<p class="ls-note">${E.SOURCES.ground.credit}. ${E.SOURCES.ground.waiver}</p></section>`:''}`
  }

  function render(){
    if(owner!==sessionUser){ticket++;owner=sessionUser;images.clear();m={...first(),tab:m.tab,plot:m.plot}}
    const t=target(),keep=document.activeElement?.closest?.('.le')&&[document.activeElement.name,Object.entries(document.activeElement.dataset)[0]]
    if(t&&m.key!==t.key){if(m.key){ticket++;m.task=''};Object.assign(m,{key:t.key,scenes:new Map(),years:new Map(),annual:[],one:null,before:'',after:'',ground:null,error:''})}
    const tabs=`<div class="ls-tabs" role="tablist" aria-label="Imagerie et relief">${TABS.map(([k,n])=>`<button type="button" role="tab" data-sky="${k}" aria-selected="${k===m.tab}">${n}</button>`).join('')}</div>`
    const root=mount(!t?`<div class="le">${none('Aucun terrain localisé. Ajoutez un contour ou une position à une parcelle.')}<div class="lpi-bar">${register('parcelles','Ouvrir les parcelles')}</div></div>`:`${tabs}<div class="le"><section class="ls-panel"><div class="ls-fields"><label class="wide">Parcelle<select name="plot">${options(plots().slice(0,2000).map(p=>[p.row.id,[p.row.designation,p.row.commune].filter(Boolean).join(' · ')]),t.row.id)}</select></label>${m.tab==='relief'?'':`<label>Étendue de l’image<select name="extent">${options(EXTENTS.filter(s=>s>=t.fit).map(s=>[s,s<1000?s+' m de côté':nf(s/1000,2)+' km de côté']),t.size)}</select></label>`}</div>
      ${t.real?'':'<p class="ls-note">Cette parcelle n’a pas de contour : le calcul porte sur un rayon de 50 m autour de son point, tracé en pointillé.</p>'}<p class="ls-note">Rien n’est demandé à l’extérieur avant votre clic. Le serveur lit alors des carreaux publics de 10 km ou plus. Ni le nom, ni le contour de la parcelle ne sont transmis à la source.</p>
      <p role="status" data-status class="le-status">${esc(m.task)}</p>${m.error?`<p class="ls-warn" role="alert">${esc(m.error)}</p>`:''}</section>${{images:imagesTab,compare:compareTab,relief:reliefTab,veille:veilleTab}[m.tab](t)}</div>`,{
      sky:k=>{m.tab=k;m.error='';render()},list,annual,watchSave,watchStop:()=>{landGrid.set('surveillances',watchOf(target()).id,{active:false});render()},watchNow,see:show,compare,record,exportOne,exportPair,recordOne,exportRelief,layer:k=>{m.relief.layer=k;render()},
      before:id=>{m.before=id;toast('Image avant : '+longDate(m.scenes.get(id).date));if(m.after){m.tab='compare';render()}},after:id=>{m.after=id;toast('Image après : '+longDate(m.scenes.get(id).date));if(m.before){m.tab='compare';render()}},
      extremes:()=>{const l=m.annual.filter(x=>x.id&&quality(cached(target(),x.id)).state!=='veil');if(l.length<2)return toast('Moins de deux images nettes. Essayez un autre mois.','error');m.after=l[0].id;m.before=l.at(-1).id;m.tab='compare';compare()},
      points:guard(()=>landGrid.download(groundFile('-points.csv'),E.csv(m.ground.a))),curves:guard(()=>landGrid.download(groundFile('-courbes.csv'),E.linesCsv(m.ground.lines))),dxf:guard(()=>landGrid.download(groundFile('.dxf'),E.dxf(m.ground.a,m.ground.lines,target().ring),'application/dxf'))})
    if(!t)return
    const p=m.tab==='compare'&&pair(t)
    for(const s of root.querySelectorAll('[data-slot]')){
      const [k,id]=s.dataset.slot.split(':'),c=k==='one'?photo(t,cached(t,m.one)):k==='year'?photo(t,cached(t,id),300,true):k==='before'?photo(t,p.a):k==='after'?photo(t,p.b):k==='change'?changes(t,p):terrain(t)
      if(s.dataset.label){c.setAttribute('role','img');c.setAttribute('aria-label',s.dataset.label)}else c.setAttribute('aria-hidden','true')
      s.append(c)
    }
    root.oninput=e=>{
      const {name:n,value:v,type}=e.target
      if(n==='split'){m.split=+v;root.querySelector('.le-split').style.setProperty('--at',v+'%')}
      else if(e.target.closest('[data-watch]'))return
      else if(e.target.closest('[data-relief]')){m.relief[n]=v;if(n==='size')render()}
      else if(n==='plot'){m.plot=+v;m.size=0;render()}
      else if(n==='extent'){m.size=+v;m.annual=[];render();const id=m.tab==='images'&&m.one;if(id)show(id);else if(m.tab==='compare'&&m.before&&m.after)compare()}
      else if(n){m[n]=type==='checkbox'?e.target.checked:v;if(n!=='month')render()}
    }
    root.onsubmit=e=>{e.preventDefault();e.target.closest('[data-watch]')?watchSave():relief()}
    if(keep){const [n,d]=keep,again=n?root.querySelector(`[name="${n}"]`):d&&[...root.querySelectorAll('button')].find(b=>b.dataset[d[0]]===d[1]);again?.focus({preventScroll:true})}
  }
  landPilot.add({[KEY]:render})
  globalThis.landSky={open(id,tab='images'){m.plot=+id||m.plot;m.tab=tab;go(KEY)},reset(){ticket++;images.clear();m=first();owner=null}}
})()
