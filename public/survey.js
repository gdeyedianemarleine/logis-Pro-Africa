// Calculs locaux indicatifs. Aucun appel au serveur ou à une source cartographique distante.
;(() => {
  const clip=globalThis.polygonClipping
  const meters=6371008.8*Math.PI/180
  const format=n=>n.toLocaleString('fr-FR',{maximumFractionDigits:2})
  const area=n=>format(n)+' m²'
  const inZone=([x,y])=>x>=-8.7&&x<=-2.4&&y>=4&&y<=11
  const same=(a,b)=>a[0]===b[0]&&a[1]===b[1]
  const turn=([x,y],[a,b],[c,d])=>(a-x)*(d-y)-(b-y)*(c-x)
  const project=([x,y],[lon,lat])=>[(x-lon)*meters*Math.cos(lat*Math.PI/180),(y-lat)*meters]
  function checkPoint(point) {
    if(!Array.isArray(point)||point.length<2||!point.slice(0,2).every(Number.isFinite)||
      Math.abs(point[0])>180||Math.abs(point[1])>=90)throw Error('Coordonnée WGS84 invalide. Vérifiez les axes longitude, latitude.')
    return point.slice(0,2)
  }
  function ringArea(ring){
    let sum=0
    for(let i=1;i<ring.length-1;i++)sum+=turn(ring[0],ring[i],ring[i+1])
    return Math.abs(sum/2)
  }
  const surface=polygons=>polygons.reduce((total,rings)=>total+ringArea(rings[0])-rings.slice(1).reduce((sum,r)=>sum+ringArea(r),0),0)
  function validateRing(points){
    if(!Array.isArray(points)||points.length<4||points.length>501)throw Error('Contour attendu de 3 à 500 sommets et retour au point de départ.')
    const ring=points.map(checkPoint)
    if(!same(ring[0],ring.at(-1)))throw Error('Anneau non fermé. Répétez la première coordonnée à la fin.')
    const n=ring.length-1
    const overlap=(a,b,c,d)=>Math.max(Math.min(a,b),Math.min(c,d))<=Math.min(Math.max(a,b),Math.max(c,d))
    for(let i=0;i<n;i++){
      const a=ring[i],b=ring[i+1],c=ring[(i+2)%n]
      if(same(a,b)||(!turn(a,b,c)&&(a[0]-b[0])*(c[0]-b[0])+(a[1]-b[1])*(c[1]-b[1])>0))throw Error('Sommet répété ou côté superposé.')
      for(let j=i+2;j<n;j++){
        if(i===0&&j===n-1)continue
        const u=ring[j],v=ring[j+1]
        if(overlap(a[0],b[0],u[0],v[0])&&overlap(a[1],b[1],u[1],v[1])&&
          turn(a,b,u)*turn(a,b,v)<=0&&turn(u,v,a)*turn(u,v,b)<=0)throw Error('Contour croisé ou sommet répété.')
      }
    }
    if(!ringArea(ring))throw Error('Contour sans surface.')
    return ring
  }
  function readFile(source,background=false){
    const shapes=[],errors=[]
    const add=(type,coordinates)=>{
      try{
        if(type==='LineString'&&background){
          if(!Array.isArray(coordinates)||coordinates.length<2||coordinates.length>500)throw Error('Ligne invalide.')
          shapes.push(coordinates.map(checkPoint))
        }else if(type==='Polygon'){
          if(coordinates?.length!==1)throw Error('Seul un contour extérieur simple est accepté par polygone.')
          shapes.push(validateRing(coordinates[0]))
        }else throw Error('Objet incompatible · '+type)
      }catch(e){errors.push(e.message)}
    }
    if(source.trimStart().startsWith('<')){
      if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('Les entités XML sont interdites.')
      const xml=new DOMParser().parseFromString(source,'application/xml')
      if(xml.querySelector('parsererror'))throw Error('Fichier KML invalide.')
      const find=(el,name)=>Array.from(el.getElementsByTagNameNS('*',name))
      for(const el of find(xml,'*')){
        const type=el.localName
        if(['Polygon','LineString'].includes(type)){
          const paths=find(el,'coordinates').map(node=>node.textContent.trim().split(/\s+/).map(p=>
            p.split(',').map(v=>v.trim()?Number(v):NaN)))
          add(type,type==='Polygon'?paths:paths[0])
        }else if(['Point','Model','Track','MultiTrack','GroundOverlay','NetworkLink','ScreenOverlay','PhotoOverlay'].includes(type))
          errors.push('Objet KML incompatible · '+type)
      }
    }else{
      const input=JSON.parse(source)
      if(input?.crs&&!/CRS84|4326/.test(input.crs?.properties?.name||''))throw Error('Convertissez le fichier en WGS84.')
      function walk(g,depth=0){
        if(depth>12)throw Error('Trop de géométries imbriquées.')
        switch(g?.type){
          case 'FeatureCollection':return g.features.forEach(f=>walk(f,depth+1))
          case 'Feature':return walk(g.geometry,depth+1)
          case 'GeometryCollection':return g.geometries.forEach(f=>walk(f,depth+1))
          case 'MultiPolygon':return g.coordinates.forEach(c=>add('Polygon',c))
          case 'MultiLineString':return g.coordinates.forEach(c=>add('LineString',c))
          default:add(g?.type,g?.coordinates)
        }
      }
      walk(input)
    }
    if(!shapes.length&&!errors.length)errors.push('Aucun contour trouvé.')
    return {shapes,errors,outside:shapes.some(r=>r.some(p=>!inZone(p)))}
  }

  function analyse(parent,plots){
    const mother=[parent]
    let covered=[],conflicts=[]
    const outside=[]
    plots.forEach((ring,index)=>{
      const lot=[ring]
      const beyond=clip.difference(lot,mother)
      if(surface(beyond)>1e-6)outside.push({index,shape:beyond,area:surface(beyond)})
      if(covered.length){
        const hit=clip.intersection(covered,lot)
        if(surface(hit)>1e-6)conflicts=clip.union(conflicts,hit)
      }
      covered=clip.union(covered,lot)
    })
    const gaps=clip.difference(mother,covered)
    return {gaps,conflicts,outside,unassigned:surface(gaps),overlap:surface(conflicts),area:ringArea(parent)}
  }
  const blank=()=>({rings:[],base:[],markers:{},gps:null,report:[]})
  const markerKey=(index,vertex)=>index+'-'+vertex
  const tasks=data=>Object.entries(data.markers).filter(([,m])=>m.missing).map(([key])=>key)
  const markerName=key=>{
    const [i,j]=key.split('-').map(Number)
    return (i?'Lot '+i:'Terrain')+' · B'+(j+1)
  }
  function model(data){
    const origin=data.rings[0]?.[0]||data.gps?.point||data.base[0]?.[0]
    if(!origin)return null
    const transform=ring=>ring.map(p=>project(p,origin))
    const rings=data.rings.map(transform),base=data.base.map(transform)
    const analysis=rings.length?analyse(rings[0],rings.slice(1)):null
    return {origin,rings,base,analysis}
  }
  function renderSvg(view,data,{selected='',anonymous=false,date,zoom=1}={}){
    if(!view)return ''
    const {rings,base,analysis,origin}=view
    const gps=!anonymous&&data.gps?project(data.gps.point,origin):null
    // Les couches personnelles et les fonds ne sont jamais inclus dans l’export.
    const bounds=(rings.length?rings:anonymous?[]:base).flat()
    if(gps&&!rings.length)bounds.push(gps)
    if(!bounds.length)return ''
    const x=bounds.map(p=>p[0]),y=bounds.map(p=>p[1])
    const scale=Math.min(680/Math.max(1,Math.max(...x)-Math.min(...x)),380/Math.max(1,Math.max(...y)-Math.min(...y)))*zoom
    const [i,j]=selected.split('-').map(Number)
    const center=zoom>1&&rings[i]?.[j]||[(Math.max(...x)+Math.min(...x))/2,(Math.max(...y)+Math.min(...y))/2]
    const xy=p=>[380+(p[0]-center[0])*scale,226-(p[1]-center[1])*scale]
    const path=(ring,close=true)=>'M'+ring.map(p=>xy(p).map(n=>n.toFixed(3)).join(' ')).join('L')+(close?'Z':'')
    const fill=(multi,color)=>multi.map(poly=>`<path fill-rule="evenodd" fill="${color}" d="${poly.map(r=>path(r)).join('')}"/>`).join('')
    const meter=Math.pow(10,Math.floor(Math.log10(140/scale)))
    const bar=[5,2,1].map(n=>meter*n).find(n=>n*scale<=140)||meter
    let body=''
    if(!anonymous)body+=base.map(r=>`<path fill="none" stroke="#96a6b3" stroke-width="2" d="${path(r,false)}"/>`).join('')
    if(analysis){
      body+='<g opacity=".76">'+fill(analysis.gaps,'#fee9ac')
      body+=rings.slice(1).map(r=>`<path fill="#95daca" opacity=".78" d="${path(r)}"/>`).join('')
      body+=fill(analysis.conflicts,'#ee8267')+analysis.outside.map(o=>fill(o.shape,'#ca8dec')).join('')
      body+='</g>'
      body+=rings.map((r,n)=>`<path fill="none" stroke="${n?'#177363':'#172f49'}" stroke-width="${n?1.6:3}" d="${path(r)}"/>`).join('')
      if(!anonymous)body+=rings.map((r,n)=>r.slice(0,-1).map((p,k)=>{
        const key=markerKey(n,k), [cx,cy]=xy(p)
        return `<circle cx="${cx}" cy="${cy}" r="${key===selected?8:5}" fill="${data.markers[key]?.missing?'#a52431':key===selected?'#0066dd':'#fff'}" stroke="#174757" stroke-width="2" data-marker="${key}"/>`
      }).join('')).join('')
    }
    if(!anonymous&&rings[i]?.[j]){
      const [cx,cy]=xy(rings[i][j])
      const left=Math.max(4,Math.min(cx+10,602)),top=Math.max(4,Math.min(cy-38,399))
      body+=`<g pointer-events="none"><rect x="${left}" y="${top}" width="153" height="30" rx="7" fill="#152e45"/>
        <text x="${left+76}" y="${top+21}" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#fff">${markerName(markerKey(i,j))}</text></g>`
    }
    if(gps){
      const [cx,cy]=xy(gps)
      body+=`<g pointer-events="none"><circle cx="${cx}" cy="${cy}" r="${scale*data.gps.accuracy}" fill="#0270ff22" stroke="#046fe2"/><circle cx="${cx}" cy="${cy}" r="6" fill="#1279e8" stroke="white"/></g>`
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 480" width="760" height="480" role="img" aria-label="Plan indicatif des contours">
     <rect width="760" height="480" fill="#eff5f6"/>${body}
     <g fill="#173348" font-family="sans-serif" font-size="17">
       <path d="M724 28L714 65L724 59L734 65Z"/><text x="718" y="22">N</text>
       <rect y="440" width="760" height="40" fill="#fff"/>
       <path d="M16 451v10h${bar*scale}v-10" stroke="#173348" stroke-width="3" fill="none"/>
       <text x="${24+bar*scale}" y="466">${Number(bar.toPrecision(3))} m</text>
       <text x="742" y="466" text-anchor="end">Plan indicatif · ${date} · projection locale</text>
     </g></svg>`
  }
  globalThis.surveyTools={readFile,validateRing,model,analyse,project,tasks,renderSvg,blank}

  function storage(key,value){
    return new Promise((resolve,reject)=>{
      const db=indexedDB.open('logisLocalSurvey',1)
      db.onupgradeneeded=()=>db.result.createObjectStore('campaigns')
      db.onerror=()=>reject(db.error)
      db.onsuccess=()=>{
        const tx=db.result.transaction('campaigns',value===undefined?'readonly':'readwrite')
        const store=tx.objectStore('campaigns')
        const read=store.get(key)
        let stale=false
        read.onsuccess=()=>{
          if(value===undefined)return
          if((read.result?.revision||0)!==(value.revision||0)){stale=true;tx.abort();return}
          store.put({...value,revision:(value.revision||0)+1},key)
        }
        tx.oncomplete=()=>{db.result.close();resolve(read.result)}
        tx.onabort=()=>{db.result.close();reject(stale?Error('Dossier modifié dans un autre onglet. Rouvrez la carte.'):tx.error)}
      }
    })
  }
  function checkExtent(data){
    const rings=[...data.rings,...data.base]
    if(data.rings.length>101||rings.flat().length>3000)throw Error('Limite locale de 100 lots et 3 000 points, fond compris.')
    if(!rings.length)return
    const origin=rings[0][0]
    if(rings.some(r=>r.some(p=>Math.hypot(...project(p,origin))>50000)))throw Error('Emprise de plus de 50 km. Vérifiez les axes et le système de coordonnées.')
  }
  function assignGeometry(data,target,shapes,selected=0){
    if(!shapes.length)throw Error('Aucune géométrie compatible.')
    if(target==='base')data.base=shapes
    else if(target==='parent'){
      if(data.rings.length)throw Error('Un terrain existe déjà. Choisissez une nouvelle campagne ou réinitialisez.')
      data.rings=shapes
    }else if(!data.rings.length)throw Error('Importez le terrain en premier.')
    else if(target==='plots')data.rings.push(...shapes)
    else{
      const old=data.rings[selected]
      if(shapes.length!==1||!old||old.length!==shapes[0].length)
        throw Error('La comparaison exige un seul contour avec le même nombre de bornes.')
      old.slice(0,-1).forEach((point,j)=>{
        const key=markerKey(selected,j)
        data.markers[key]={...data.markers[key],previous:point}
      })
      data.rings[selected]=shapes[0]
    }
    checkExtent(data)
  }
  function changes(data){
    return Object.entries(data.markers).filter(([,m])=>m.previous)
      .sort(([a],[b])=>a.localeCompare(b,'fr',{numeric:true})).map(([key,m])=>{
      const [index,vertex]=key.split('-').map(Number)
      const current=data.rings[index][vertex]
      return {key,previous:m.previous,current,meters:Math.hypot(...project(current,m.previous))}
    })
  }
  Object.assign(globalThis.surveyTools,{assignGeometry,changes})
  if(typeof window==='undefined')return
  window.openSurvey=async projectRecord=>{
    if(!sessionUser||!canWrite('developments'))return toast('Accès réservé aux gestionnaires du lotissement.','error')
    const user=sessionUser
    const base=window.LOGIS_API_BASE||localStorage.getItem('logis_api_base')||''
    const key=JSON.stringify([base.replace(/\/+$/,''),user.agencyId,user.id,user.login,projectRecord.id])
    const box=modal('Cartographie · '+projectRecord.name,'<div class="survey-panel">Ouverture de la carte locale…</div>',1060)
    const root=box.querySelector('.survey-panel')
    const active=()=>root.isConnected&&sessionUser===user&&el('dialog').open
    let data,view,selected='0-0',zoom=1,busy=false
    try{
      data=await storage(key)||blank()
      view=model(data)
    }catch(err){
      root.textContent='Impossible d’ouvrir le dossier local. '+err.message
      return
    }
    if(!active())return
    const q=selector=>root.querySelector(selector)
    const button=(cmd,label)=>`<button type="button" class="g-btn" data-cmd="${cmd}">${label}</button>`
    const pointText=p=>p.map(x=>Number(x.toFixed(8))).join(', ')
    root.innerHTML=`
      <p class="survey-note">Enregistrement sur cet appareil uniquement, pour votre compte. Les calculs sont indicatifs et ne modifient aucun lot.</p>
      <fieldset>
      <div class="survey-tools">
        <label>Importer en WGS84<select data-target>
          <option value="parent">Terrain et éventuels lots suivants</option>
          <option value="plots">Ajouter des lots</option>
          <option value="base">Fond vectoriel local autorisé</option>
          <option value="compare">Nouvelle campagne du contour sélectionné</option>
        </select></label>
        <label>GeoJSON ou KML<input data-file type="file" accept=".json,.geojson,.kml"></label>
        ${button('gps','Relever ma position GPS')}
      </div>
      <small>Longitude puis latitude. Polygones simples fermés, 1 Mo maximum. Pour le fond, les lignes sont aussi admises. Pour comparer, conservez l’ordre et le premier sommet.</small>
      <p role="alert"></p>
      <div class="survey-work">
        <div>
          <div data-map></div>
          <div class="survey-key"><span>Lots</span><span>Non classé</span><span>Chevauchement</span><span>Débordement</span></div>
          <div class="survey-tools">${button('zoom','Agrandir autour de la borne')}${button('resetZoom','Vue entière')}
          ${canExport()?button('export','Plan anonyme · SVG'):''}</div>
          <div data-results></div>
        </div>
        <div class="survey-side">
          <label>Sommet actif<select data-selected></select></label>
          <div data-position></div>
          <div data-marker-actions>
            ${allows('scanner')?'<label>Photographier la borne<input data-photo type="file" accept="image/*" capture="environment"></label>':''}
            ${button('missing','Déclarer la borne disparue')}
          </div>
          <div data-tasks></div>
          <div data-gps></div>
        </div>
      </div>
      <div data-history></div>
      <details><summary>Sources et rapport d’importation</summary><div data-report></div></details>
      <div class="survey-tools">${button('back','Retour au lotissement')}${button('clear','Effacer cette carte locale')}</div>
      </fieldset>`
    q('[data-target]').value=data.rings.length?'plots':'parent'
    const issue=msg=>{q('[role=alert]').textContent=msg}
    function draw(){
      const map=q('[data-map]'),a=view?.analysis
      map.innerHTML=view?renderSvg(view,data,{selected,zoom,date:today()}):
        '<div class="survey-empty">Importez le contour du terrain pour commencer. Le premier polygone représente la parcelle mère.</div>'
      q('[data-results]').innerHTML=a?`<div class="survey-stats">
        <p>Terrain mesuré<strong>${area(a.area)}</strong></p>
        <p>Non classé<strong>${area(a.unassigned)}</strong></p>
        <p>Chevauchements<strong>${area(a.overlap)}</strong></p>
      </div>
      <small>${data.rings.length-1} lot(s) simulé(s) · Fiche du lotissement ${area(projectRecord.area)}. Le non-classé peut inclure des voiries ou des équipements.</small>
      ${a.outside.map(item=>`<p>Lot ${item.index+1} · ${area(item.area)} hors de la parcelle mère</p>`).join('')}`:''
      const keys=data.rings.flatMap((r,i)=>r.slice(0,-1).map((_,j)=>markerKey(i,j)))
      const picker=q('[data-selected]')
      picker.innerHTML=keys.map(k=>`<option value="${k}">${markerName(k)}</option>`).join('')
      if(!keys.includes(selected))selected=keys[0]||'0-0'
      picker.value=selected
      picker.disabled=!keys.length
      const marker=data.markers[selected]||{}
      const [i,j]=selected.split('-').map(Number)
      const p=data.rings[i]?.[j], pos=q('[data-position]')
      q('[data-marker-actions]').hidden=!p
      q('[data-cmd=missing]').textContent=marker.missing?'Marquer la borne réimplantée':'Déclarer la borne disparue'
      pos.innerHTML=p?`<p>Longitude, latitude<br><strong>${pointText(p)}</strong></p>
        <p>Est, nord depuis B1 du terrain<br>${view.rings[i][j].map(n=>format(n)+' m').join(' · ')}</p>
        ${marker.photo&&allows('scanner')?`<img alt="Cliché de ${markerName(selected)}" src="${esc(marker.photo)}">${button('removePhoto','Retirer le cliché')}`:''}`:''
      q('[data-tasks]').innerHTML=tasks(data).map(k=>`<button type="button" class="g-link" data-marker="${k}">Réimplanter · ${markerName(k)} · ${esc(data.markers[k].taskDate||"")}</button>`).join('')
      q('[data-gps]').innerHTML=data.gps?`<p>Position GPS · ${esc(data.gps.date)}<br>${pointText(data.gps.point)}<br>
        Rayon de précision · ${format(data.gps.accuracy)} m
        ${p?'<br>Distance à la borne · '+format(Math.hypot(...project(data.gps.point,p)))+' m':''}</p>`:''
      const moved=changes(data)
      q('[data-history]').innerHTML=moved.length?`<details open><summary>Comparaison par numéro de sommet</summary>
        ${moved.map(m=>`<p>${markerName(m.key)} · ${pointText(m.previous)} → ${pointText(m.current)} · <strong>${format(m.meters)} m</strong></p>`).join('')}</details>`:''
      const report=q('[data-report]')
      report.textContent=data.report.join(' · ')+(view?' — Projection équirectangulaire locale, origine '+pointText(view.origin):'')
      for(const [idx,ring] of data.rings.entries()){
        const row=document.createElement('p')
        row.textContent=(idx?'Lot '+idx:'Terrain')+' · '+ring.map(p=>p.join(', ')).join(' / ')
        report.append(row)
      }
      for(const cmd of ['zoom','resetZoom','export']){
        const btn=q('[data-cmd='+cmd+']')
        if(btn)btn.disabled=!a
      }
    }
    async function update(change){
      if(busy||!active())return
      const fieldset=q('fieldset')
      busy=fieldset.disabled=true
      issue('')
      try{
        const next=structuredClone(data)
        if(await change(next)===false||!active())return
        const projection=model(next)
        await storage(key,next)
        if(!active())return
        next.revision=(data.revision||0)+1
        data=next
        view=projection
        draw()
      }catch(err){issue(err.message||'Échec de l’enregistrement local.')}
      finally{busy=fieldset.disabled=false}
    }
    function confirmZone(p){
      return inZone(p)||confirm('Point hors de la zone attendue en Côte d’Ivoire. Vérifiez l’ordre longitude, latitude. Continuer avec les axes fournis ?')
    }
    q('[data-file]').onchange=event=>{
      const file=event.target.files[0],target=q('[data-target]').value
      event.target.value=''
      if(!file)return
      update(async next=>{
        if(file.size>1024*1024)throw Error('Fichier supérieur à 1 Mo.')
        const result=readFile(await file.text(),target==='base')
        const warnings=result.errors.slice(0,10).join(' · ')
        if(!result.shapes.length)throw Error(warnings)
        if(!active())return false
        if(result.errors.length&&!confirm(warnings+'\nLe premier polygone compatible sera utilisé. Importer uniquement les objets compatibles ?'))return false
        if(result.outside&&!confirmZone(result.shapes.flat().find(p=>!inZone(p))))return false
        if(target==='base'&&!confirm('Confirmez que vous pouvez utiliser ce fond vectoriel local.'))return false
        if(target==='compare'&&!confirm('Les bornes seront comparées dans l’ordre fourni. Confirmez-vous la correspondance des sommets ?'))return false
        assignGeometry(next,target,result.shapes,Number(selected.split('-')[0]))
        next.report=[today()+' · '+result.shapes.length+' objets importés · '+result.errors.length+' incompatibles. '+warnings,...next.report].slice(0,20)
        if(target==='parent')q('[data-target]').value='plots'
        zoom=1
      })
    }
    const photo=q('[data-photo]')
    if(photo)photo.onchange=event=>{
      const file=event.target.files[0]
      event.target.value=''
      if(!file)return
      update(async next=>{
        if(file.size>20*1024*1024)throw Error('La photographie dépasse 20 Mo.')
        const {dataUrl}=await window.compressPhoto80(file,1280)
        next.markers[selected]={...next.markers[selected],photo:dataUrl}
      })
    }
    q('[data-selected]').onchange=e=>{selected=e.target.value;draw()}
    root.onclick=e=>{
      if(busy)return
      const hit=e.target.closest('[data-marker],[data-cmd]')
      if(!hit)return
      if(hit.dataset.marker){selected=hit.dataset.marker;draw();return}
      switch(hit.dataset.cmd){
        case 'back':return showRecord('developments',projectRecord.id)
        case 'zoom':zoom=Math.min(64,zoom*2);return draw()
        case 'resetZoom':zoom=1;return draw()
        case 'clear':
          if(confirm('Effacer les contours, clichés, tâches et coordonnées de ce lotissement sur cet appareil ?'))
            update(next=>{Object.assign(next,blank());selected='0-0';zoom=1;q('[data-target]').value='parent'})
          return
        case 'missing':return update(next=>{
          const marker=next.markers[selected]??={}
          marker.missing=!marker.missing
          if(marker.missing)marker.taskDate=today()
          else delete marker.taskDate
        })
        case 'removePhoto':return update(next=>{delete next.markers[selected].photo})
        case 'gps':return update(async next=>{
          if(!navigator.geolocation)throw Error('Géolocalisation indisponible sur cet appareil.')
          const pos=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:15000}))
          const point=checkPoint([pos.coords.longitude,pos.coords.latitude])
          if(!active()||!confirmZone(point))return false
          if(!Number.isFinite(pos.coords.accuracy)||pos.coords.accuracy<0)throw Error('Rayon de précision GPS indisponible.')
          next.gps={date:today(),point,accuracy:pos.coords.accuracy}
        })
        case 'export':{
          if(!canExport()||!view?.analysis)return
          const svg=renderSvg(view,data,{anonymous:true,date:today()})
          const link=document.createElement('a')
          link.href=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))
          link.download='plan-indicatif-'+today()+'.svg'
          link.click()
          return setTimeout(()=>URL.revokeObjectURL(link.href),5000)
        }
      }
    }
    draw()
  }
})()
