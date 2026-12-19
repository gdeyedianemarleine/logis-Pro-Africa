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
  function projectedPoint(p){
    if(!Array.isArray(p)||p.length!==2||!p.every(n=>Number.isFinite(n)&&Math.abs(n)<1e9))
      throw Error('Coordonnée projetée invalide.')
    return p.slice()
  }
  function parseMetric(crs,text){
    const reference=String(crs||'').normalize('NFKC').trim().toUpperCase().replace(/\s+/g,' ')
    if(!/^(?:UTM (?:29|30|31)N|EPSG:326(?:29|30|31)|LOCAL M)$/.test(reference))
      throw Error('Système projeté en mètres obligatoire. Sélectionnez une référence adaptée au relevé.')
    const rows=String(text||'').trim().split(/[;\n]+/).map(r=>r.trim()).filter(Boolean)
    const codes=[],points=[]
    for(const row of rows){
      const [code,...coords]=row.split(/\s+/)
      if(!/^[a-z0-9_-]{1,24}$/i.test(code)||coords.length!==2||!coords.every(v=>/^-?\d+(?:[.,]\d+)?$/.test(v)))
        throw Error('Format attendu par ligne : code Est Nord, par exemple B01 20 25.')
      codes.push(code.toUpperCase())
      points.push(coords.map(n=>Number(n.replace(',','.'))))
    }
    if(new Set(codes).size!==codes.length)throw Error('Deux bornes portent le même code.')
    if(points.length)points.push(points[0])
    return {crs:reference,codes,ring:validateRing(points,true)}
  }
  const distance=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1])
  const sides=ring=>ring.slice(1).map((p,i)=>distance(p,ring[i]))
  function validateRing(points,metric=false){
    if(!Array.isArray(points)||points.length<4||points.length>501)throw Error('Contour attendu de 3 à 500 sommets et retour au point de départ.')
    const ring=points.map(metric?projectedPoint:checkPoint)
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
    let points=0
    source=source.replace(/^\uFEFF/,'')
    if(source.length>1048576)throw Error('Fichier supérieur à 1 Mo.')
    const add=(type,coordinates)=>{
      points+=type==='LineString'?coordinates?.length||0:type==='Polygon'?coordinates?.[0]?.length||0:0
      if(points>3000)throw Error('Limite locale de 3 000 points.')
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

      function walk(g,depth=0){
        if(g?.crs&&!/^(?:EPSG:4326|OGC:CRS84|CRS84|urn:ogc:def:crs:(?:OGC:1\.3:CRS84|EPSG::4326))$/i.test(g.crs?.properties?.name||''))
          throw Error('Convertissez le fichier en WGS84.')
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
  // Mesures indicatives sur des anneaux fermés dans le même repère métrique.
  const epsilon=1e-6
  function edgeDistance(p,a,b){
    const dx=b[0]-a[0],dy=b[1]-a[1]
    const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)))
    return distance(p,[a[0]+t*dx,a[1]+t*dy])
  }
  function proximity(p,ring){
    let inside=false,d=Infinity
    for(let i=1;i<ring.length;i++){
      const a=ring[i-1],b=ring[i]
      d=Math.min(d,edgeDistance(p,a,b))
      if((a[1]>p[1])!==(b[1]>p[1]) && p[0]<a[0]+(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1]))inside=!inside
    }
    return inside||d<epsilon?0:d
  }
  function relation(r,s){
    if(surface(clip.intersection([r],[s]))>epsilon)return 'recouvrement'
    let point=false
    for(let i=1;i<r.length;i++)for(let j=1;j<s.length;j++){
      const a=r[i-1],b=r[i],c=s[j-1],d=s[j]
      if(Math.min(edgeDistance(a,c,d),edgeDistance(b,c,d),edgeDistance(c,a,b),edgeDistance(d,a,b))>epsilon)continue
      point=true
      const k=Math.abs(a[0]-b[0])>Math.abs(a[1]-b[1])?0:1
      if(Math.max(Math.abs(turn(a,b,c)),Math.abs(turn(a,b,d)))<=epsilon*distance(a,b)&&
        Math.min(Math.max(a[k],b[k]),Math.max(c[k],d[k]))-Math.max(Math.min(a[k],b[k]),Math.min(c[k],d[k]))>epsilon)return 'frontière'
    }
    return point?'contact ponctuel':'disjoint'
  }
  function matchesZone(ring,zone,include){
    return include?surface(clip.difference([ring],[zone]))<epsilon:relation(ring,zone)!=='disjoint'
  }
  function landBalance(ring,holes=[],reserved=[],roads=[]){
    const net=holes.length?clip.difference([ring],...holes.map(h=>[h])):[[ring]]
    const unavailable=reserved.length?surface(clip.intersection(net,clip.union(...reserved.map(r=>[r])))):0
    return {net:surface(net),reserved:unavailable,usable:surface(net)-unavailable,
      access:roads.length?roads.some(r=>['frontière','recouvrement'].includes(relation(ring,r))):null}
  }
  function rowsOfNumbers(text,count){
    const rows=text.trim().split(/[;\n]+/).filter(x=>x.trim()).map(line=>line.trim().split(/\s+/).map(x=>Number(x.replace(',','.'))))
    if(!rows.length||rows.length>500||rows.some(r=>r.length!==count||!r.every(Number.isFinite)))throw Error('Saisissez '+count+' nombres par ligne (maximum 500 lignes).')
    return rows
  }
  function closure(text){
    const sum=rowsOfNumbers(text,2).reduce(([x,y],[dx,dy])=>[x+dx,y+dy],[0,0])
    return Math.hypot(...sum)
  }
  function residuals(text){
    return rowsOfNumbers(text,4).map(([x,y,X,Y])=>distance([x,y],[X,Y]))
  }
  function metricInput(text,unit,confirmed){
    if(unit==='m')return text
    if(unit!=='ft'||!confirmed)throw Error('Confirmez la conversion du pied international en mètres.')
    return text.trim().split(/[;\n]+/).map(line=>{
      const [code,...v]=line.trim().split(/\s+/)
      if(v.length!==2)throw Error('Indiquez code, Est et Nord.')
      return [code,...v.map(x=>Number(x.replace(',','.'))*.3048)].join(' ')
    }).join('\n')
  }
  function nearby(ring,tolerance){
    if(!(tolerance>0&&Number.isFinite(tolerance)))throw Error('Seuil strictement positif requis.')
    const pairs=[]
    for(let i=0;i<ring.length-1;i++)for(let j=i+1;j<ring.length-1;j++)
      if(distance(ring[i],ring[j])<tolerance)pairs.push([i+1,j+1])
    return pairs
  }
  function segments(old,current){
    if(old.length!==current.length)throw Error('Nombre de bornes différent.')
    return current.slice(1).map((b,i)=>Math.max(distance(b,old[i+1]),distance(current[i],old[i])))
  }
  const blank=()=>({rings:[],base:[],previousBase:null,baseInfo:null,gates:{},methods:{},raw:[],markers:{},gps:null,report:[],crs:'',codes:[]})
  const markerKey=(index,vertex)=>index+'-'+vertex
  const tasks=data=>Object.entries(data.markers).filter(([,m])=>m.missing).map(([key])=>key)
  const markerName=key=>{
    const [i,j]=key.split('-').map(Number)
    return (i?'Lot '+i:'Terrain')+' · B'+(j+1)
  }
  function model(data){
    const origin=data.rings[0]?.[0]||data.gps?.point||data.base[0]?.[0]
    if(!origin)return null
    const transform=ring=>ring.map(p=>data.crs?[p[0]-origin[0],p[1]-origin[1]]:project(p,origin))
    const rings=data.rings.map(transform),base=data.base.map(transform)
    const analysis=rings.length?analyse(rings[0],rings.slice(1)):null
    return {origin,rings,base,analysis}
  }
  function renderSvg(view,data,{selected='',anonymous=false,date,zoom=1,transform}={}){
    if(!view)return ''
    const {rings,base,analysis,origin}=view
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date))date=new Date().toISOString().slice(0,10)
    const gps=!anonymous&&!data.crs&&data.gps?project(data.gps.point,origin):null
    // Les couches personnelles et les fonds ne sont jamais inclus dans l’export.
    const bounds=(rings.length?rings:anonymous?[]:base).flat()
    if(gps&&!rings.length){
      const r=data.gps.accuracy
      bounds.push([gps[0]-r,gps[1]-r],[gps[0]+r,gps[1]+r])
    }
    if(!bounds.length)return ''
    const x=bounds.map(p=>p[0]),y=bounds.map(p=>p[1])
    const scale=Math.min(680/Math.max(1,Math.max(...x)-Math.min(...x)),380/Math.max(1,Math.max(...y)-Math.min(...y)))*zoom
    const [i,j]=selected.split('-').map(Number)
    const center=zoom>1&&rings[i]?.[j]||[(Math.max(...x)+Math.min(...x))/2,(Math.max(...y)+Math.min(...y))/2]
    const xy=p=>[380+(p[0]-center[0])*scale,226-(p[1]-center[1])*scale]
    if(transform)transform({scale,xy,inverse:p=>[center[0]+(p.x-380)/scale,center[1]+(226-p.y)/scale]})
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
  globalThis.surveyTools={landBalance,nearby,closure,residuals,metricInput,segments,relation,proximity,matchesZone,readFile,validateRing,model,analyse,project,tasks,renderSvg,blank}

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
    if(rings.some(r=>r.some(p=>(data.crs?distance(p,origin):Math.hypot(...project(p,origin)))>50000)))throw Error('Emprise de plus de 50 km. Vérifiez les axes et le système de coordonnées.')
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
      if(data.methods)delete data.methods[selected]
      if(selected===0)data.gates={}
      else if(data.gates)delete data.gates[selected]
    }
    checkExtent(data)
  }
  function addMetric(data,target,crs,text,selected=0){
    const parsed=parseMetric(crs,text)
    if(data.rings.length||data.base.length||data.gps){
      if(data.crs!==parsed.crs)throw Error('Ne mélangez pas deux systèmes de référence sur une même carte.')
    }
    if(target==='base')throw Error('Le fond local exige une carte WGS84.')
    const index=target==='compare'?selected:data.rings.length
    if(target==='compare' && parsed.codes.join('|')!==data.codes?.[index]?.join('|'))throw Error('Reprenez les codes des bornes dans le même ordre.')
    const taken=new Set((data.codes||[]).flatMap((codes,i)=>i===index?[]:codes))
    if(parsed.codes.some(c=>taken.has(c)))throw Error('Un code de borne existe déjà dans ce relevé.')
    const next={...data,crs:parsed.crs,markers:{...data.markers},rings:data.rings.slice(),codes:(data.codes||[]).slice()}
    assignGeometry(next,target,[parsed.ring],selected)
    next.codes[index]=parsed.codes
    Object.assign(data,next)
  }
  function changes(data){
    return Object.entries(data.markers).filter(([,m])=>m.previous)
      .sort(([a],[b])=>a.localeCompare(b,'fr',{numeric:true})).map(([key,m])=>{
      const [index,vertex]=key.split('-').map(Number)
      const current=data.rings[index][vertex]
      return {key,previous:m.previous,current,meters:data.crs?distance(m.previous,current):Math.hypot(...project(current,m.previous))}
    })
  }
  function confirmZone(point,ask=globalThis.confirm){
    return inZone(point)||Boolean(ask?.('Point hors de la zone attendue en Côte d’Ivoire. Vérifiez l’ordre longitude, latitude. Continuer avec les axes fournis ?'))
  }
  function gpsFix(coords,date,ask){
    const point=checkPoint([coords.longitude,coords.latitude])
    if(!Number.isFinite(coords.accuracy)||coords.accuracy<0)throw Error('Rayon de précision GPS indisponible.')
    return confirmZone(point,ask)?{date,point,accuracy:coords.accuracy}:null
  }
  function markerAt(data,key){
    const [i,j]=key.split('-').map(Number)
    if(!data.rings[i]?.[j+1]||markerKey(i,j)!==key)throw Error('Sélectionnez une borne existante.')
    return data.markers[key]??={}
  }
  function attachPhoto(data,key,url){
    if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(url))throw Error('La compression du cliché a échoué.')
    markerAt(data,key).photo=url
  }
  function toggleMissing(data,key,date){
    const marker=markerAt(data,key)
    marker.missing=!marker.missing
    if(marker.missing)marker.taskDate=date
    else delete marker.taskDate
  }
  Object.assign(globalThis.surveyTools,{assignGeometry,changes,parseMetric,addMetric,sides,confirmZone,gpsFix,attachPhoto,toggleMissing})
  // GEO060 • un point de reprise par compte et programme, dans la même transaction IndexedDB.
  function witness(plan){
    if(!plan.rings?.length)throw Error('Importez un contour avant la sauvegarde.')
    checkExtent(plan)
    for(const ring of plan.rings)validateRing(ring,Boolean(plan.crs))
    const photos=[]
    for(const [k,v] of Object.entries(plan.markers)){
      markerAt(plan,k)
      if(v.photo)photos.push(k)
    }
    const areas=model(plan).rings.map(r=>Math.round(ringArea(r)*1000)/1000)
    return {areas,photos:photos.sort()}
  }
  async function checkpoint(next){
    if(!globalThis.crypto?.subtle)throw Error('Sauvegarde vérifiée disponible sur HTTPS ou localhost.')
    const {recovery,revision,...plan}=next
    const summary=witness(plan)
    const payload=JSON.stringify(plan)
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(payload))))
    return {at:new Date().toISOString(),payload,digest,summary}
  }
  async function recover(next){
    const saved=next.recovery
    if(!saved)throw Error('Aucune copie disponible pour cette carte.')
    const restored=JSON.parse(saved.payload)
    const checked=await checkpoint(restored)
    if(JSON.stringify(checked.digest)!==JSON.stringify(saved.digest)||
      JSON.stringify(checked.summary)!==JSON.stringify(saved.summary))throw Error('Contrôle de restauration en échec. Carte actuelle conservée.')
    const undo=next.rings.length?await checkpoint(next):saved
    for(const k of Object.keys(next))if(k!=='revision')delete next[k]
    Object.assign(next,restored,{recovery:undo})
    return checked.summary
  }
  Object.assign(globalThis.surveyTools,{checkpoint,recover})
  if(typeof window==='undefined')return
  window.openSurvey=async projectRecord=>{
    if(!sessionUser||!canWrite('developments'))return toast('Accès réservé aux gestionnaires du lotissement.','error')
    const user=sessionUser
    const base=window.LOGIS_API_BASE||localStorage.getItem('logis_api_base')||''
    const account=JSON.stringify([base.replace(/\/+$/,''),user.agencyId,user.id,user.login])
    const key=JSON.stringify([...JSON.parse(account),projectRecord.id])
    const box=modal('Cartographie · '+projectRecord.name,'<div class="survey-panel">Ouverture de la carte locale…</div>',1060)
    const root=box.querySelector('.survey-panel')
    const active=()=>root.isConnected&&sessionUser===user&&canWrite('developments')&&el('dialog').open&&
      (localStorage.getItem('logis_active_account_v1')||account)===account&&
      base===(window.LOGIS_API_BASE||localStorage.getItem('logis_api_base')||'')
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
        <label>Destination du relevé<select data-target>
          <option value="parent">Terrain et éventuels lots suivants</option>
          <option value="plots">Ajouter des lots</option>
          <option value="base">Fond vectoriel local autorisé</option>
          <option value="compare">Nouvelle campagne du contour sélectionné</option>
        </select></label>
        <label>GeoJSON ou KML · WGS84<input data-file type="file" accept=".json,.geojson,.kml"></label>
        ${button('gps','Relever ma position GPS')}
      </div>
      <small>Longitude puis latitude. Polygones simples fermés, 1 Mo maximum. Pour le fond, les lignes sont aussi admises. Pour comparer, conservez l’ordre et le premier sommet.</small>
      <details data-metric>
        <summary>Saisir des bornes en mètres</summary>
        <label>Système projeté obligatoire<select data-crs>
          <option value="">Choisir le système du relevé</option><option value="EPSG:32629">WGS 84 / UTM 29N</option>
          <option value="EPSG:32630">WGS 84 / UTM 30N</option><option value="EPSG:32631">WGS 84 / UTM 31N</option>
          <option value="LOCAL M">Repère local en mètres</option>
        </select></label>
        <label>Unité source<select data-unit><option value="m">Mètre</option><option value="ft">Pied international</option></select></label>
        <label><input type="checkbox" data-convert> Convertir explicitement les pieds en mètres × 0,3048</label>
        <label>Une ligne par borne · code Est Nord<textarea data-coordinates rows="5" maxlength="24000" placeholder="A 0 0&#10;B 20 0&#10;C 20 25&#10;D 0 25"></textarea></label>
        <small>Le contour se ferme automatiquement. Conservez le même repère pour tous les lots. Le GPS et les fonds WGS84 nécessitent une carte séparée.</small>
        ${button('metric','Ajouter le contour à la destination choisie')}
      </details>
      <label>Fournisseur du fond<input data-provider maxlength="160" placeholder="Source du fond local"></label>
      <label>Droits d’usage<input data-licence maxlength="160" placeholder="Usage local confirmé à l’import"></label>
      <div data-layer></div>
      ${button('swap','Comparer au fond précédent')}
      <p role="alert"></p>
      <details data-prospect>
        <summary>Prospection et desserte · limites indicatives</summary>
        <p>Chargez le terrain et ses lots. Choisissez un mode, puis cliquez sur le plan ou saisissez un point en mètres depuis B1 du terrain. Le repère déclaré reste distinct du GPS.</p>
        <div class="survey-tools">
          <label>Mode<select data-mode><option value="find">Rayon · distance directe au contour</option><option value="gate">Portail du contour actif</option><option value="touch">Zone · intersection</option><option value="inside">Zone · inclusion totale</option></select></label>
          <label>Rayon (m)<input type="number" min="0" value="0" data-radius></label>
          <label>Est Nord · position déclarée<input data-manual placeholder="20 15"></label>
          ${button('point','Utiliser ce point')}${button('fix','Utiliser le GPS relevé')}${button('undo','Reprendre le dessin')}
        </div>
        <div data-found role="status"></div>
        <div data-gate></div>
        <div class="survey-tools">${button('neighbours','Voisins du contour actif')}${button('projects','Comparer les plans locaux de mes programmes')}
        ${canExport()?button('tour','Tournée locale · JSON'):''}</div>
        <div data-nearby role="status"></div>
        <small>Seuls les contours de simulation autorisés sur cet appareil sont consultés. Aucune synchronisation serveur, aucun calcul routier.</small>
      </details>
      <details>
        <summary>Contrôle topographique · contour actif</summary>
        <div class="survey-tools">
          <label>Méthode déclarée<select data-method><option>Non renseignée</option><option>Téléphone</option><option>GNSS professionnel</option></select></label>
          <label>Référence du justificatif<input data-evidence maxlength="100"></label>
          ${button('method','Consigner la méthode')}
          <label>Proximité des sommets (m)<input data-tol type="number" value="0.05" step="0.01"></label>
        </div>
        <p>Polygones auxiliaires en mètres depuis B1 du terrain. Un sommet Est Nord par ligne, une ligne vide entre polygones. Les voies sont représentées par leur emprise.</p>
        <div class="survey-tools">
          <label>Trous<textarea data-holes rows="3"></textarea></label>
          <label>Réserves<textarea data-reserved rows="3"></textarea></label>
          <label>Voies<textarea data-roads rows="3"></textarea></label>
        </div>
        <div class="survey-tools">
          <label>Cheminement brut · ΔEst ΔNord (m)<textarea data-traverse rows="3"></textarea></label>
          <label>Appuis · E N cibleE cibleN (m)<textarea data-tie rows="3"></textarea></label>
          <label>Contrôles indépendants · E N cibleE cibleN (m)<textarea data-check rows="3"></textarea></label>
        </div>
        ${button('inspect','Calculer le rapport indicatif')}
        <div data-inspection role="status"></div>
      </details>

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
      <details><summary>Côtés et surfaces par contour</summary><div data-lengths></div></details>
      <p>Ce plan reste indicatif. Seul un dossier de bornage accompagné du visa professionnel peut être soumis à la direction.</p>
      ${state.caseFiles && canWrite('caseFiles')?button('visa','Préparer le contrôle de bornage'):''}
      <div data-arbitration></div>
      <div data-history></div>
      <details data-recovery><summary>Copie de sécurité locale</summary>
        <p>Une copie par carte sur cet appareil, photos comprises. La restauration échange la carte et sa copie. Effacer la carte efface aussi sa copie.</p>
        <div class="survey-tools">${button('checkpoint','Créer une copie')}${button('recover','Restaurer la copie')}</div>
        <p data-recovery-info></p><p role="status" data-recovery-status></p>
      </details>
      <details><summary>Sources et rapport d’importation</summary><div data-report></div></details>
      <div class="survey-tools">${button('back','Retour au lotissement')}${button('clear','Effacer cette carte locale')}</div>
      </fieldset>`
    q('[data-target]').value=data.rings.length?'plots':'parent'
    const issue=msg=>{q('[role=alert]').textContent=msg}
    let zone=[],surveyHits=[],anchor=null
    const indexOfRing=()=>Number(selected.split('-')[0])
    const nameOf=n=>n?'Lot '+n:'Terrain'
    const needRing=()=>{if(!view?.rings?.length)throw Error('Importez un terrain avant ce contrôle.')}
    function redrawZone(){
      const layer=q('[data-map] svg')
      if(!layer||!anchor)return
      layer.querySelector('[data-ink]')?.remove()
      const dots=(zone.length?zone:[anchor]).map(anchor.xy)
      layer.insertAdjacentHTML('beforeend','<g data-ink pointer-events="none" stroke="#195eb4" stroke-width="2"><polygon fill="#2e5dff20" points="'+dots.map(p=>p.join(',')).join(' ')+'"/>'+dots.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="4" fill="#fff"/>').join('')+'</g>')
    }
    function locate(p,tolerance=0,source='Position déclarée'){
      projectedPoint(p)
      needRing()
      const mode=q('[data-mode]').value
      if(mode==='gate'){
        const n=indexOfRing()
        return update(next=>{(next.gates??={})[n]=p})
      }
      const radius=Number(q('[data-radius]').value)
      if(!Number.isFinite(radius)||radius<0)throw Error('Rayon positif ou nul requis.')
      if(zone.length>=500&&mode!=='find')throw Error('Maximum 500 sommets par zone.')
      zone=mode==='find'?[]:[...zone,p]
      surveyHits=[]
      anchor.point=p;anchor.radius=Math.max(radius,tolerance);anchor.source=source
      redrawZone()
      const out=q('[data-found]')
      out.textContent=source+' · '+pointText(p)+' m. '
      if(zone.length&&zone.length<3){out.textContent+='Sommets saisis · '+zone.length+' sur 3 minimum.';return}
      const shape=zone.length?validateRing([...zone,zone[0]],true):null
      surveyHits=view.rings.map((ring,n)=>({n,d:proximity(p,ring),ring})).filter(({n,d,ring})=>
        (n||view.rings.length===1)&&(shape?matchesZone(ring,shape,mode==='inside'):d<=Math.max(tolerance,radius))).sort((a,b)=>a.d-b.d)
      out.textContent+=surveyHits.length+' candidat(s)'+(tolerance?' · précision de clic ± '+format(tolerance)+' m':'')
      for(const {n,d} of surveyHits)out.insertAdjacentHTML('beforeend','<button class="g-link" type="button" data-marker="'+n+'-0">'+nameOf(n)+' · distance directe '+format(d)+' m</button>')
    }
    function diagnostics(){
      needRing()
      const n=indexOfRing(),ring=view.rings[n]
      const get=k=>q('[data-'+k+']').value.trim()
      const polys=k=>get(k)?get(k).split(/\n\s*\n/).map(s=>{
        const r=rowsOfNumbers(s,2)
        return validateRing(same(r[0],r.at(-1))?r:[...r,r[0]],true)
      }):[]
      const b=landBalance(ring,polys('holes'),polys('reserved'),polys('roads'))
      const pairs=nearby(ring,+get('tol'))
      const lines=[nameOf(n)+' · net '+area(b.net)+' · réserves cumulées sans doublons '+area(b.reserved)+' · utile '+area(b.usable),
        b.access===null?'Voies non renseignées':b.access?'Contact avec une voie à confirmer':'Desserte à vérifier',
        'Sommets proches à revoir · '+(pairs.map(p=>p.join('–')).join(', ')||'aucun')]
      if(get('traverse'))lines.push('Écart brut de fermeture · '+format(closure(get('traverse')))+' m')
      for(const [k,title] of [['tie','Appui'],['check','Contrôle indépendant']])if(get(k))
        residuals(get(k)).forEach((v,i)=>lines.push(title+' '+(i+1)+' · '+get(k).split(/[;\n]+/)[i]+' · résidu '+format(v)+' m'))
      const old=data.rings[n].slice(0,-1).map((_,j)=>data.markers[markerKey(n,j)]?.previous)
      if(old.every(Boolean)){
        const from=[...old,old[0]].map(p=>data.crs?p:project(p,view.origin))
        segments(from,data.crs?data.rings[n]:ring).forEach((m,i)=>lines.push('Segment '+(i+1)+' · déplacement maximal '+format(m)+' m'))
      }
      q('[data-inspection]').textContent=lines.join('\n')
    }
    async function compareProjects(){
      needRing()
      if(data.crs==='LOCAL M')throw Error('Les repères locaux ne sont pas comparables entre programmes.')
      const result=[]
      for(const other of state.developments||[]){
        if(!active())return
        if(other.id===projectRecord.id)continue
        const saved=await storage(JSON.stringify([...JSON.parse(account),other.id]))
        if(!saved?.rings?.length)continue
        if((saved.crs||'')!==(data.crs||'')){result.push(other.name+' · projection différente');continue}
        const projectRing=r=>data.crs?r:r.map(p=>project(p,view.origin))
        const overlap=surface(clip.intersection([projectRing(data.rings[0])],[projectRing(saved.rings[0])]))
        if(overlap>epsilon)result.push(other.name+' · '+area(overlap)+' en commun')
      }
      if(active())q('[data-nearby]').textContent=result.join(' · ')||'Aucun chevauchement détecté parmi les plans locaux comparables.'
    }
    function prospect(e){
      const cmd=e.target.closest('[data-cmd]')?.dataset.cmd
      if(cmd==='undo'){zone=[];surveyHits=[];if(anchor)anchor.point=null;q('[data-found]').textContent='';q('[data-map] [data-ink]')?.remove();return true}
      if(cmd==='inspect'){q('[data-inspection]').textContent='';diagnostics();return true}
      if(cmd==='projects'){compareProjects().catch(err=>issue(err.message));return true}
      if(cmd==='method'){
        needRing()
        const method=q('[data-method]').value,proof=q('[data-evidence]').value.trim()
        if(method.startsWith('GNSS')&&!proof)throw Error('Référence du justificatif GNSS requise.')
        const n=indexOfRing()
        update(next=>{(next.methods??={})[n]={method,proof,date:today()}})
        return true
      }
      if(cmd==='neighbours'){
        needRing()
        const i=indexOfRing()
        q('[data-nearby]').textContent=view.rings.map((r,n)=>n&&i!==n?nameOf(n)+' · '+relation(view.rings[i],r):'').filter(Boolean).join(' / ')||'Aucun autre lot.'
        return true
      }
      if(cmd==='tour'){
        if(!canExport()||!surveyHits.length)throw Error('Recherchez les lots autorisés à emporter.')
        const tour={extraction:new Date().toISOString(),synchronisation:'Locale uniquement',programme:projectRecord.id,
          repere:data.crs||'WGS84',origine:view.origin,zoneMetres:zone,positionMetres:anchor.point,source:anchor.source,rayonMetres:zone.length?null:anchor.radius,
          lots:surveyHits.map(({n})=>({simulation:n,contour:data.rings[n],accesMetres:data.gates?.[n]}))}
        const link=document.createElement('a')
        link.href=URL.createObjectURL(new Blob([JSON.stringify(tour)],{type:'application/json'}))
        link.download='tournee-locale-'+today()+'.json';link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),5000)
        return true
      }
      if(cmd==='point'){locate(rowsOfNumbers(q('[data-manual]').value,2)[0]);return true}
      if(cmd==='fix'){
        if(!data.gps)throw Error('Relevez d’abord votre position ou saisissez un point manuel.')
        locate(project(data.gps.point,view.origin),0,'GPS · '+data.gps.date+' ± '+format(data.gps.accuracy)+' m');return true
      }
      const svg=e.target.closest('[data-map] svg')
      if(svg&&q('[data-prospect]').open&&anchor){
        const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse())
        locate(anchor.inverse(p),.8/anchor.scale)
        return true
      }
    }
    q('[data-mode]').onchange=()=>q('[data-cmd=undo]').click()
    function draw(){
      q('[data-cmd=recover]').disabled=!data.recovery
      q('[data-cmd=checkpoint]').disabled=!data.rings.length
      q('[data-recovery-info]').textContent=data.recovery?'Copie du '+new Date(data.recovery.at).toLocaleString('fr-FR'):'Aucune copie locale.'
      const map=q('[data-map]'),a=view?.analysis
      map.innerHTML=view?renderSvg(view,data,{selected,zoom,date:today(),transform:t=>{anchor={...anchor,...t}}}):
        '<div class="survey-empty">Importez le contour du terrain pour commencer. Le premier polygone représente la parcelle mère.</div>'
      q('[data-layer]').textContent=data.baseInfo?'Fournisseur · '+data.baseInfo.provider+' · Usage · '+(data.baseInfo.licence||'local confirmé')+' · Import · '+data.baseInfo.date:''
      q('[data-cmd=swap]').hidden=!data.previousBase
      q('[data-inspection]').textContent=''
      q('[data-nearby]').textContent=''
      if(anchor?.point&&view)redrawZone()
      const idx=indexOfRing(),gate=data.gates?.[idx],method=data.methods?.[idx]
      q('[data-gate]').textContent=(gate?'Portail déclaré · '+pointText(gate)+' m · '+(data.crs?data.crs+' '+pointText(gate.map((x,i)=>x+view.origin[i])):'longitude, latitude '+pointText([view.origin[0]+gate[0]/(meters*Math.cos(view.origin[1]*Math.PI/180)),view.origin[1]+gate[1]/meters])):'')+(method?' · '+method.method+' · '+method.proof+' · '+method.date:'')
      if(gate&&data.gps&&!data.crs){
        const [east,north]=project(data.gps.point,view.origin)
        const angle=(Math.atan2(gate[0]-east,gate[1]-north)*180/Math.PI+360)%360
        q('[data-gate]').textContent+=' · depuis le GPS vers le portail, distance directe '+format(distance([east,north],gate))+' m · azimut '+format(angle)+'°'
      }
      q('[data-method]').value=method?.method||'Non renseignée'
      q('[data-evidence]').value=method?.proof||''
      q('[data-results]').innerHTML=a?`<div class="survey-stats">
        <p>Terrain mesuré<strong>${area(a.area)}</strong></p>
        <p>Non classé<strong>${area(a.unassigned)}</strong></p>
        <p>Chevauchements<strong>${area(a.overlap)}</strong></p>
      </div>
      <small>${data.rings.length-1} lot(s) simulé(s) · Fiche du lotissement ${area(projectRecord.area)}. Le non-classé peut inclure des voiries ou des équipements.</small>
      ${a.outside.map(item=>`<p>Lot ${item.index+1} · ${area(item.area)} hors de la parcelle mère</p>`).join('')}`:''
      const keys=data.rings.flatMap((r,i)=>r.slice(0,-1).map((_,j)=>markerKey(i,j)))
      q('[data-lengths]').innerHTML=(view?.rings||[]).map((ring,n)=>{
        const codes=data.codes?.[n]||ring.slice(1).map((_,i)=>'B'+(i+1))
        const legend=sides(ring).map((m,i)=>esc(codes[i])+'–'+esc(codes[(i+1)%codes.length])+' · '+format(m)+' m')
        return '<p><strong>'+(n?'Lot '+n:'Terrain')+' · '+area(ringArea(ring))+'</strong><br>'+legend.join(' / ')+'</p>'
      }).join('')
      q('[data-cmd=gps]').disabled=q('[data-file]').disabled=!!data.crs
      q('[data-crs]').value=data.crs||''
      q('[data-crs]').disabled=!!data.crs
      q('[data-metric]').hidden=!data.crs&&!!view
      const picker=q('[data-selected]')
      picker.innerHTML=keys.map(k=>{
        const [i,j]=k.split('-')
        return `<option value="${k}">${markerName(k)}${data.crs?' · '+esc(data.codes[i][j]):''}</option>`
      }).join('')
      if(!keys.includes(selected))selected=keys[0]||'0-0'
      const arbitration=q('[data-arbitration]')
      arbitration.replaceChildren()
      if(data.crs&&state.caseFiles&&canWrite('caseFiles')&&globalThis.logisDecisions){
        const index=Number(selected.split('-')[0])
        const points=data.rings[index]?.slice(0,-1).map((p,i)=>
          (data.codes?.[index]?.[i]||'B'+(i+1))+' '+p.join(' ')).join('; ')
        if(points&&points.length<=500){
          const candidates=logisDecisions.conflicts(state,projectRecord,data.crs,points)
          if(candidates.length){
            const choices=document.createElement('select')
            choices.setAttribute('aria-label','Lot de référence à comparer')
            choices.add(new Option('Sélectionner le lot correspondant…',''))
            for(const {lot,file} of candidates)choices.add(new Option('Lot '+lot.number+' · îlot '+(lot.blockCode||'—')+' · dossier '+file.id,String(file.id)))
            const start=document.createElement('button')
            start.type='button';start.className='g-btn';start.disabled=true
            start.textContent='Comparer les deux tracés'
            choices.onchange=()=>{start.disabled=!choices.value}
            start.onclick=()=>{
              const match=candidates.find(c=>c.file.id===Number(choices.value))
              if(!match||!active()||busy)return
              window.newCaseFile('geoSurveyChoice',match.initial)
            }
            arbitration.append('Contours différents du relevé actif. Vérifiez le numéro et l’îlot avant arbitrage. ',choices,start)
          }
        }
      }
      picker.value=selected
      picker.disabled=!keys.length
      const marker=data.markers[selected]||{}
      const [i,j]=selected.split('-').map(Number)
      const p=data.rings[i]?.[j], pos=q('[data-position]')
      q('[data-marker-actions]').hidden=!p
      q('[data-cmd=missing]').textContent=marker.missing?'Marquer la borne réimplantée':'Déclarer la borne disparue'
      pos.innerHTML=p?`<p>${data.crs?'Est, nord (m) · '+esc(data.crs):'Longitude, latitude'}<br><strong>${pointText(p)}</strong></p>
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
      report.textContent=data.report.join(' · ')+(data.crs?' — Coordonnées sources en mètres · '+data.crs:view?' — Projection équirectangulaire locale, origine '+pointText(view.origin):'')
      for(const source of data.raw||[]){
        const raw=document.createElement('p')
        raw.textContent=source.date+' · '+source.crs+' · '+source.unit+' · '+source.text
        report.append(raw)
      }
      for(const [idx,ring] of data.rings.entries()){
        const row=document.createElement('p')
        row.textContent=(idx?'Lot '+idx:'Terrain')+' · '+ring.map(p=>p.join(', ')).join(' / ')
        report.append(row)
      }
      for(const cmd of ['zoom','resetZoom','export','visa']){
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
        const done=await change(next)
        if(done===false||!active())return
        const projection=model(next)
        await storage(key,next)
        if(!active())return
        next.revision=(data.revision||0)+1
        if(JSON.stringify(data.rings)!==JSON.stringify(next.rings)){
          zone=[];surveyHits=[];anchor=null;q('[data-found]').textContent=''
          for(const k of ['holes','reserved','roads','traverse','tie','check','manual'])q('[data-'+k+']').value=''
        }
        data=next
        view=projection
        if(typeof done==='function')done()
        draw()
      }catch(err){issue(err.message||'Échec de l’enregistrement local.')}
      finally{busy=fieldset.disabled=false}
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
        if(target==='base'){
          const provider=q('[data-provider]').value.trim()||'Fournisseur non renseigné · usage local confirmé'
          next.previousBase=next.base.length?{base:next.base,info:next.baseInfo}:null
          next.baseInfo={provider,licence:q('[data-licence]').value.trim()||'local confirmé',date:new Date().toISOString()}
        }
        assignGeometry(next,target,result.shapes,Number(selected.split('-')[0]))
        next.report=[today()+' · '+result.shapes.length+' objets importés · '+result.errors.length+' incompatibles. '+warnings,...next.report].slice(0,20)
        return ()=>{if(target==='parent')q('[data-target]').value='plots';if(target!=='base')zoom=1}
      })
    }
    const photo=q('[data-photo]')
    if(photo)photo.onchange=event=>{
      const file=event.target.files[0]
      event.target.value=''
      if(!file)return
      update(async next=>{
        if(!allows('scanner')||!/^image\/(png|jpeg|webp)$/i.test(file.type))throw Error('Choisissez un cliché JPEG, PNG ou WebP.')
        if(file.size>20*1024*1024)throw Error('La photographie dépasse 20 Mo.')
        const vertex=selected
        const compressed=await window.compressPhoto80(file,1280)
        if(!allows('scanner'))throw Error('Accès aux clichés indisponible.')
        attachPhoto(next,vertex,compressed.dataUrl)
        return ()=>toast(LogisCompression.summary(compressed))
      })
    }
    q('[data-selected]').onchange=e=>{selected=e.target.value;draw()}
    root.onclick=e=>{
      if(busy||!active())return
      try{issue('');if(prospect(e))return}catch(err){issue(err.message);return}
      const hit=e.target.closest('[data-marker],[data-cmd]')
      if(!hit)return
      if(hit.dataset.marker){selected=hit.dataset.marker;draw();return}
      switch(hit.dataset.cmd){
        case 'swap':return update(next=>{
          if(!next.previousBase)return false
          const old=next.previousBase
          next.previousBase={base:next.base,info:next.baseInfo}
          next.base=old.base;next.baseInfo=old.info
        })
        case 'metric':return update(next=>{
          const target=q('[data-target]').value
          if(target==='compare'&&!confirm('Remplacer ce contour pour comparer les bornes par code ?'))return false
          const text=q('[data-coordinates]').value,unit=q('[data-unit]').value
          ;(next.raw??=[]).push({text,unit,target,crs:q('[data-crs]').value,date:today()})
          addMetric(next,target,q('[data-crs]').value,metricInput(text,unit,q('[data-convert]').checked),Number(selected.split('-')[0]))
          next.report=[today()+' · Saisie en mètres · '+next.crs,...next.report].slice(0,20)
          return ()=>{q('[data-coordinates]').value='';q('[data-target]').value='plots';zoom=1}
        })
        case 'visa':{
          if(!state.caseFiles||!canWrite('caseFiles'))return
          const index=Number(selected.split('-')[0])
          const ring=data.crs?data.rings[index]:view?.rings[index]
          if(!ring)return issue('Ajoutez un contour avant de préparer le contrôle.')
          const points=ring.slice(0,-1).map((p,i)=>{
            const code=data.codes?.[index]?.[i]||'B'+(i+1)
            const xy=data.crs?p:p.map(n=>n.toFixed(3))
            return code+' '+xy.join(' ')
          }).join('; ')
          if(points.length>500)return issue('Ce contour dépasse les 500 caractères de la fiche de contrôle. Faites contrôler le plan complet séparément.')
          window.newCaseFile('landSurvey')
          const f=document.querySelector('.case-form')?.elements
          if(f){
            f.linkedId.value=projectRecord.id
            f.crs.value=data.crs||'Projection locale indicative (m), origine WGS84 '+pointText(view.origin)
            f.points.value=points
            f.source.value=data.methods?.[index]?.method==='GNSS professionnel'?'Relevé professionnel':'Capture mobile'
            f.linkedId.dispatchEvent(new Event('input',{bubbles:true}))
          }
          return
        }
        case 'checkpoint':
          if(data.recovery&&!confirm('Remplacer la copie précédente de cette carte ?'))return
          return update(async next=>{
            next.recovery=await checkpoint(next)
            return ()=>{q('[data-recovery-status]').textContent='Copie enregistrée et contrôlée.'}
          })
        case 'recover':
          if(!confirm('Restaurer les contours et clichés sauvegardés et conserver la version actuelle en retour arrière ?'))return
          return update(async next=>{
            const summary=await recover(next)
            return ()=>{
              selected='0-0';zoom=1
              q('[data-target]').value='plots'
              q('[data-recovery-status]').textContent=summary.areas.length+' contours et surfaces vérifiés · '+summary.photos.length+' clichés liés.'
            }
          })
        case 'back':return showRecord('developments',projectRecord.id)
        case 'zoom':zoom=Math.min(64,zoom*2);return draw()
        case 'resetZoom':zoom=1;return draw()
        case 'clear':
          if(confirm('Effacer la copie locale, les contours, clichés, tâches et coordonnées de ce lotissement sur cet appareil ?'))
            update(next=>{delete next.recovery;Object.assign(next,blank());return ()=>{selected='0-0';zoom=1;q('[data-target]').value='parent';q('[data-coordinates]').value=''}})
          return
        case 'missing':return update(next=>toggleMissing(next,selected,today()))
        case 'removePhoto':return update(next=>{delete next.markers[selected].photo})
        case 'gps':return update(async next=>{
          if(!navigator.geolocation){
            q('[data-prospect]').open=true
            throw Error('Géolocalisation indisponible. Utilisez la position déclarée dans Prospection.')
          }
          const pos=await new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,
            e=>{
              if(active())q('[data-prospect]').open=true
              reject(Error((e.code===1?'Localisation refusée.':'Position indisponible.')+' Utilisez la position déclarée dans Prospection.'))
            },
            {enableHighAccuracy:true,maximumAge:0,timeout:15000}))
          if(!active())return false
          const fix=gpsFix(pos.coords,today())
          if(!fix)return false
          next.gps=fix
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
