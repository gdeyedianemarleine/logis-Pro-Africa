// Géométrie locale WGS84. Un anneau simple ouvert, sans trou, par lot.
;(()=>{
  const meters=Math.PI*6371008.8/180
  const cos=lat=>Math.cos(lat*Math.PI/180)
  const eps=1e-11
  const fail=m=>{throw Error(m)}
  const vec=([x,y],[u,v])=>[u-x,v-y]
  const dot=([x,y],[u,v])=>x*u+y*v
  const cross=([x,y],[u,v])=>x*v-y*u
  const norm=v=>Math.hypot(...v)
  const sign=(a,b,p)=>{
    const ab=vec(a,b),d=cross(ab,vec(a,p))
    return Math.abs(d)<=norm(ab)*eps?0:Math.sign(d)
  }
  const on=(a,b,p)=>sign(a,b,p)===0&&p.every((v,i)=>v>=Math.min(a[i],b[i])-eps&&v<=Math.max(a[i],b[i])+eps)
  const next=(ring,i)=>ring[(i+1)%ring.length]
  const edges=ring=>ring.map((a,i)=>[a,next(ring,i)])
  const area2=ring=>ring.reduce((n,a,i)=>n+cross(vec(ring[0],a),vec(ring[0],next(ring,i))),0)
  function bbox(points){
    const b=[Infinity,Infinity,-Infinity,-Infinity]
    for(const [x,y] of points){
      b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y)
      b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y)
    }
    return b
  }
  function locate(point,ring){
    let inside=false
    const [x,y]=point
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=next(ring,i)
      if(on(a,b,point))return 0
      if((a[1]>y)!==(b[1]>y)&&x<a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]))inside=!inside
    }
    return inside?1:-1
  }
  function crosses(a,b,c,d){
    return sign(a,b,c)*sign(a,b,d)<0&&sign(c,d,a)*sign(c,d,b)<0
  }
  function point(p){
    if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||Math.abs(p[0])>180||Math.abs(p[1])>=90)
      fail('Indiquez une longitude et une latitude WGS84 valides en degrés.')
    return p.slice()
  }
  function polygon(points){
    if(!Array.isArray(points)||points.length<3||points.length>200)fail('Contour de 3 à 200 sommets requis.')
    const ring=Array.from(points,point),segments=edges(ring),box=bbox(ring)
    if(box[2]-box[0]>180)fail('Le franchissement du méridien 180° n’est pas géré.')
    for(let i=0;i<ring.length;i++){
      const [a,b]=segments[i],z=next(ring,i+1)
      if(norm(vec(a,b))<=eps||on(a,b,z)||on(b,z,a))fail('Sommet répété ou retour sur un segment. Ne répétez pas le premier point.')
      for(let j=i+2;j<ring.length;j++){
        if(i===0&&j===ring.length-1)continue
        const [c,d]=segments[j]
        if(crosses(a,b,c,d)||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b))fail('Le contour se coupe ou se touche lui-même.')
      }
    }
    if(Math.abs(area2(ring))<=1e-16)fail('Surface nulle ou trop faible.')
    return ring
  }
  // Après découpe aux sommets de contact, chaque intervalle ouvert reste d’un seul côté.
  function relation(a,b){
    if(a.length<3||b.length<3)return 'none'
    const u=bbox(a),v=bbox(b)
    if(u[2]+eps<v[0]||v[2]+eps<u[0]||u[3]+eps<v[1]||v[3]+eps<u[1])return 'none'
    const orientation=Math.sign(area2(a)*area2(b))
    let contact='none'
    for(const [r,s] of [[a,b],[b,a]]){
      const other=edges(s)
      for(const [p,q] of edges(r)){
        const where=locate(p,s)
        if(where===1)return 'area'
        if(!where&&contact==='none')contact='vertex'
        const delta=vec(p,q),axis=Math.abs(delta[0])>Math.abs(delta[1])?0:1
        const pos=t=>(t[axis]-p[axis])/delta[axis]
        const cuts=[0,1]
        for(const [c,d] of other){
          if(crosses(p,q,c,d))return 'area'
          if(on(p,q,c))cuts.push(pos(c))
          if(!sign(p,q,c)&&!sign(p,q,d)){
            const l=pos(c),h=pos(d)
            if((Math.min(1,Math.max(l,h))-Math.max(0,Math.min(l,h)))*norm(delta)>eps){
              if(orientation*dot(delta,vec(c,d))>0)return 'area'
              contact='edge'
            }
          }
        }
        cuts.sort((x,y)=>x-y)
        for(let i=1;i<cuts.length;i++){
          if((cuts[i]-cuts[i-1])*norm(delta)<=eps)continue
          const t=(cuts[i]+cuts[i-1])/2
          if(locate(p.map((n,j)=>n+t*delta[j]),s)===1)return 'area'
        }
      }
    }
    return contact
  }
  const overlap=(a,b)=>relation(a,b)==='area'
  function included(ring,zone){
    // Tester uniquement les sommets échoue sur une zone concave.
    return edges(ring).every(([a,b])=>{
      if(locate(a,zone)<0)return false
      const points=[a,b]
      for(const [c,d] of edges(zone)){
        if(crosses(a,b,c,d))return false
        if(on(a,b,c))points.push(c)
      }
      points.sort((c,d)=>norm(vec(a,c))-norm(vec(a,d)))
      return points.slice(1).every((p,i)=>locate(p.map((x,j)=>(x+points[i][j])/2),zone)>=0)
    })
  }
  const metric=(origin,p)=>[(p[0]-origin[0])*meters*cos(origin[1]),(p[1]-origin[1])*meters]
  function distance(origin,ring){
    if(locate(origin,ring)>=0)return 0
    let best=Infinity
    for(const [a,b] of edges(ring)){
      const p=metric(origin,a),d=vec(p,metric(origin,b))
      const t=Math.max(0,Math.min(1,-dot(p,d)/dot(d,d)))
      best=Math.min(best,Math.hypot(p[0]+t*d[0],p[1]+t*d[1]))
    }
    return best
  }
  function centroid(ring){
    const origin=ring[0],sum=[0,0]
    for(const [a,b] of edges(ring)){
      const x=vec(origin,a),y=vec(origin,b),w=cross(x,y)
      for(let i=0;i<2;i++)sum[i]+=w*(x[i]+y[i])
    }
    return sum.map((v,i)=>origin[i]+v/(3*area2(ring)))
  }
  function accessRoute(origin,data){
    if(!data.access)return null
    const d=metric(origin,data.access)
    return {target:data.access,meters:norm(d),bearing:(Math.atan2(...d)*180/Math.PI+360)%360}
  }
  function latest(records){
    const map=new Map()
    for(const r of records)if(r.kind==='map')map.set(r.lotId,r)
    return map
  }
  const cache=new WeakMap()
  function contour(ctx){
    const {records,lot}=ctx
    let index=cache.get(records)
    if(index?.size!==records.length){
      index={size:records.length,plans:latest(records)}
      cache.set(records,index)
    }
    return index.plans.get(lot.id)?.data.contour||[]
  }
  function validate(input){
    if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['contour','access','provider','rights'].includes(k)))fail('Champs du plan invalides.')
    const data={contour:polygon(input.contour)}
    if(input.access!==undefined){
      data.access=point(input.access)
      if(distance(data.access,data.contour)>200)fail('Le portail déclaré est à plus de 200 m du terrain. Vérifiez sa position.')
    }
    for(const [k,label] of [['provider','Agence · saisie interne'],['rights','Usage interne à l’agence']]){
      const text=input[k]===undefined?label:input[k]
      if(typeof text!=='string'||!text.trim()||text.length>120||/[\u0000-\u001f]/.test(text))fail('Précisez le fournisseur et les droits, 120 caractères maximum par champ.')
      data[k]=text.trim()
    }
    return data
  }
  const fixed=p=>p.map(x=>Number(x.toFixed(9))).join(' ')
  const asText=ring=>ring.map(fixed).join('\n')
  function coords(text){
    const values=text.trim().split(/\s+/)
    if(values.length!==2||values.some(s=>!/^[-+]?\d+(?:[.,]\d+)?$/.test(s)))fail('Chaque point doit contenir deux nombres séparés par un espace, longitude puis latitude.')
    return point(values.map(s=>Number(s.replace(',','.'))))
  }
  const parseRing=text=>text.trim()?text.trim().split(/[;\n]+/).map(coords):[]
  const formatDistance=d=>d<1000?Math.round(d)+' m':(d/1000).toLocaleString('fr-FR',{maximumFractionDigits:2})+' km'
  const title=lot=>[lot.phaseCode&&'Tranche '+lot.phaseCode,lot.blockCode&&'Îlot '+lot.blockCode,'Lot '+lot.number].filter(Boolean).join(' · ')
  const types={edge:'Frontière commune',vertex:'Sommet commun',area:'Superposition',none:'Séparé'}
  function findLots(entries,params){
    const {origin,mode,zone,active,pick,radius,tolerance=0}=params
    if(mode==='zone'||mode==='inside')polygon(zone)
    if(mode==='neighbors'&&!active?.length)fail('Enregistrez le contour du lot avant de chercher ses voisins.')
    if(mode==='radius'&&(!Number.isFinite(radius)||radius<=0||radius>100000))fail('Le rayon doit être positif et limité à 100 km.')
    const result=[]
    for(const entry of entries){
      const ring=entry.record.data.contour
      const dist=distance(origin,ring)
      if(mode==='radius'&&dist>radius)continue
      if(mode==='pick'&&(!pick||distance(pick,ring)>tolerance))continue
      if(mode==='inside'&&!included(ring,zone))continue
      if(mode==='zone'&&relation(zone,ring)==='none')continue
      let contact=''
      if(mode==='neighbors'){
        if(ring===active)continue
        contact=relation(active,ring)
        if(contact==='none')continue
      }
      result.push({...entry,dist,contact})
    }
    return result.sort((a,b)=>a.dist-b.dist||a.lot.id-b.lot.id)
  }
  // Fond vectoriel local. Aucune ressource externe ni propriété de l'objet source n'est exécutée.
  function readLayer(json){
    const lines=[]
    let count=0
    const line=points=>{
      if(!Array.isArray(points)||points.length<2||(count+=points.length)>12000)fail('Fond limité à 12 000 points, deux points minimum par ligne.')
      lines.push(points.map(point))
    }
    function add(g){
      if(g?.type==='LineString')line(g.coordinates)
      else if(['Polygon','MultiLineString'].includes(g?.type)&&Array.isArray(g.coordinates))g.coordinates.forEach(line)
      else fail('Le fond doit contenir des lignes ou des polygones GeoJSON WGS84.')
    }
    if(json?.type==='FeatureCollection'&&Array.isArray(json.features))json.features.forEach(f=>add(f.geometry))
    else add(json?.type==='Feature'?json.geometry:json)
    if(!lines.length)fail('Le fond est vide.')
    return lines
  }
  function viewport(points){
    const [a,b,c,d]=bbox(points)
    const center=[(a+c)/2,(b+d)/2]
    return {center,scale:Math.max(.08,(c-a)*meters*cos(center[1])/620,(d-b)*meters/350)}
  }
  function project(view,p){
    const [x,y]=metric(view.center,p)
    return [360+x/view.scale,225-y/view.scale]
  }
  function unproject(view,[x,y]){
    const [lon,lat]=view.center
    return point([lon+(x-360)*view.scale/meters/cos(lat),lat-(y-225)*view.scale/meters])
  }
  function drawing(view,items,opts={}){
    const xy=p=>project(view,p).map(n=>n.toFixed(2))
    const points=ring=>ring.map(p=>xy(p).join(',')).join(' ')
    const pin=(p,c,r=6)=>`<circle cx="${xy(p)[0]}" cy="${xy(p)[1]}" r="${r}" fill="${c}" stroke="white" stroke-width="2"/>`
    const shape=(ring,c,w=2,fill='.17',dash='')=>`<polygon points="${points(ring)}" stroke="${c}" fill="${c}" fill-opacity="${fill}" stroke-width="${w}" stroke-dasharray="${dash||'none'}"/>`
    const grid=Array.from({length:17},(_,i)=>`M${i*45},0v450M0,${i*45}h720`).join(' ')
    return `<path d="${grid}" fill="none" stroke="#d4e5eb"/>
      ${opts.layers?.map(layer=>layer.lines.map(line=>`<polyline points="${points(line)}" fill="none" stroke="${layer.color}" stroke-width="2"/>`).join('')).join('')||''}
      ${opts.previous?.length?shape(opts.previous,'#7950bd',2,'.05','5 4'):''}
      ${opts.radius?`<circle cx="${xy(opts.origin)[0]}" cy="${xy(opts.origin)[1]}" r="${opts.radius/view.scale}" stroke="#2268b5" fill="#2268b5" fill-opacity=".06"/>`:''}
      ${items.map(({record,lot})=>shape(record.data.contour,lot.id===opts.id?'#005c56':'#4184a6',lot.id===opts.id?4:2,opts.ids&&!opts.ids.has(lot.id)?'.02':'.25')).join('')}
      ${items.map(({record})=>record.data.access?pin(record.data.access,'#093d39'):'' ).join('')}
      ${['zone','draft'].map((key,i)=>{
        const ring=opts[key]||[],color=i?'#ab4100':'#6a31af'
        return (ring.length>1?shape(ring,color,3,'.11','8 4'):'')+ring.map(p=>pin(p,color,5)).join('')
      }).join('')}
      ${opts.access?pin(opts.access,'#093d39',8):''}${opts.origin?pin(opts.origin,'#1159d5',8):''}${opts.pick?pin(opts.pick,'#dd315b'):''}
      <path d="M20,420v6h100v-6" fill="none" stroke="#122f41" stroke-width="3"/>
      <g font-size="18" font-weight="700" fill="#122f41" stroke="#f8fcff" stroke-width="4" paint-order="stroke">
        <text x="20" y="410">${formatDistance(view.scale*100)}</text><text x="667" y="35">N ↑</text>
      </g>`
  }
  const allowedExport=ctx=>!ctx.user?.restrictions?.includes('exports')&&(typeof canExport!=='function'||canExport())
  function tour(ctx,rows){
    if(!allowedExport(ctx))fail('Export non autorisé pour ce compte.')
    if(!rows.length||rows.length>100)fail('Sélectionnez entre 1 et 100 fiches autorisées.')
    if(!ctx.syncedAt||!Number.isFinite(Date.parse(ctx.syncedAt)))fail('Actualisez les données en ligne avant la préparation de la tournée.')
    const esc=ctx.esc
    const vertices=rows.flatMap(r=>r.record.data.contour)
    const bounds=bbox(vertices)
    const plan=viewport(vertices)
    return `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
      <title>Tournée foncière · LOGIS PRO AFRICA</title><style>body{max-width:900px;padding:16px;margin:auto;font:16px/1.45 system-ui;color:#173849;overflow-wrap:anywhere}article{break-inside:avoid;border-top:1px solid #abc;padding:8px}svg{background:#f1f7fb;width:100%}</style>
      <h1>Tournée hors ligne</h1>Dernière synchronisation · ${esc(ctx.syncedAt)}<p>Fiches autorisées retenues · ${rows.length}. Usage interne uniquement. Vérifiez la situation avant toute transaction.</p>
      Zone WGS84 · du sud-ouest ${fixed(bounds.slice(0,2))} au nord-est ${fixed(bounds.slice(2))} (longitude puis latitude).
      <svg viewBox="0 0 720 450">${drawing(plan,rows)}</svg>
      ${rows.map(({lot,record},i)=>`<article><h2>${i+1}. ${esc(title(lot))} · ${esc(ctx.developments.find(d=>d.id===lot.developmentId)?.name||'')}</h2>
        <p>Fiche n° ${lot.id} · ${esc(lot.status)} · ${lot.area} m² déclarés</p>
        <p>Portail · ${record.data.access?fixed(record.data.access):'Non renseigné'}<br>Centroïde · ${fixed(centroid(record.data.contour))}</p>
        <p>Contour · ${asText(record.data.contour).replaceAll('\n',' / ')}</p>
        <small>${esc(record.data.provider)} · ${esc(record.at)} · ${esc(record.data.rights)}</small></article>`).join('')}</html>`
  }
  function render(ctx){
    const {root,lot,records,esc,writable}=ctx
    const plans=latest(records),saved=plans.get(lot.id)?.data
    const entries=ctx.lots.filter(l=>plans.has(l.id)&&l.status!=='Inactif').map(l=>({lot:l,record:plans.get(l.id)}))
    const history=records.filter(r=>r.kind==='map'&&r.lotId===lot.id).reverse()
    const originDefault=saved?centroid(saved.contour):entries.length?centroid(entries[0].record.data.contour):[-5.02,5.14]
    const all=entries.flatMap(e=>e.record.data.contour)
    let origin=originDefault,view=viewport(all.length?all:[origin]),pick=null,rows=[],source='Centre initial de la carte',gpsRequest=0
    if(!all.length)view.scale=2
    const layers={},chosen=new Set()
    const find=k=>root.querySelector('[data-map="'+k+'"]')
    const btn=(k,t,cls='')=>`<button type="button" class="${cls}" data-map="${k}">${t}</button>`
    const label=(k,name,value='',extra='')=>`<label>${name}<input data-map="${k}" value="${esc(value)}" ${extra}></label>`
    const option=(key,text)=>`<option value="${key}">${text}</option>`
    const exportable=allowedExport(ctx)
    root.innerHTML=`<section class="gm-plan">
      <div class="geo-card">
        <h3>Carte de prospection · ${esc(title(lot))}</h3>
        <p>Plan local indicatif en degrés WGS84. Un point GPS, une limite dessinée et un droit foncier sont distincts.</p>
        <div class="geo-row">${label('point','Longitude puis latitude',fixed(origin))}
          ${btn('manual','Déclarer la position')}${btn('gps','Me localiser')}${btn('recenter','Centrer sur ma position')}</div>
        <p data-map="source" class="geo-note" role="status"></p>
        <div class="geo-row">
          <label>Action sur la carte<select data-map="action">
            ${option('identify','Identifier les lots')}${option('zone','Dessiner la zone')}${option('origin','Déclarer ma position')}
            ${writable?option('draft','Tracer le lot')+option('access','Placer le portail'):''}
          </select></label>
          ${btn('undo','Annuler le dernier point')}${btn('plus','Zoom +')}${btn('minus','Zoom −')}${btn('fit','Tout cadrer')}${btn('lot','Cadrer le lot')}
        </div>
        <svg class="gm-canvas" data-map="canvas" role="img" aria-label="Plan interactif des lots, nord en haut" viewBox="0 0 720 450"></svg>
        <div class="geo-row">${btn('west','← Ouest')}${btn('north','↑ Nord')}${btn('south','↓ Sud')}${btn('east','→ Est')}</div>
        <small>Bleu · lots connus et position de recherche. Vert · lot sélectionné et accès. Orange · tracé en cours. Violet · zone. Rose · clic de recherche.</small>
        <p data-map="info"></p>
        <details><summary>Fonds, calques et provenance</summary>
          <p>Chargez vos deux fonds GeoJSON WGS84 (lignes ou polygones, 1 Mo maximum). Comparez-les au même cadrage. Ils restent dans cet onglet.</p>
          <div class="geo-grid">${['A','B'].map(k=>`<div class="geo-card">
            ${label('provider'+k,'Fournisseur du fond '+k,'','maxlength="120"')}${label('rights'+k,'Droits d’usage','','maxlength="120"')}
            <label>Fond ${k}<input type="file" accept=".json,.geojson" data-map="file${k}"></label>
            <label><input type="checkbox" data-map="show${k}" disabled> Afficher ${k}</label>
            <p data-map="meta${k}"></p></div>`).join('')}</div>
          ${btn('onlyA','Fond A seul')}${btn('onlyB','Fond B seul')}${btn('fitLayers','Cadrer les fonds')}
          <label>Version historique en pointillé<select data-map="history">${option('','Aucune')}${history.slice(1).map(r=>option(r.id,esc(r.at)+' · '+esc(r.data.provider)+' · '+esc(r.data.rights))).join('')}</select></label>
          <h4>Contours actifs · fournisseur, session et droits</h4>
          ${entries.map(e=>`<p>${esc(title(e.lot))} · ${esc(e.record.data.provider)} · ${esc(e.record.at)} · ${esc(e.record.data.rights)}</p>`).join('')||'Aucun contour enregistré.'}
        </details>
      </div>
      <div class="geo-card">
        <h3>Rechercher des terrains</h3>
        <div class="geo-row">
          <label>Filtre<select data-map="mode">${option('all','Tous les contours')}${option('radius','Dans le rayon')}${option('zone','Zone · intersection ou contact')}${option('inside','Zone · inclusion complète')}${option('neighbors','Voisins du lot sélectionné')}${option('pick','Au point cliqué')}</select></label>
          ${label('radius','Rayon en km','2','type="number" min="0.001" max="100" step="any"')}
          ${btn('apply','Rechercher','primary')}
        </div>
        <label>Zone de prospection · un sommet par ligne<textarea data-map="zone" rows="3" maxlength="10000" placeholder="-5.02 5.14"></textarea></label>
        <div class="geo-row">${btn('drawZone','Dessiner la zone')}${btn('clearZone','Effacer la zone')}</div>
        <p data-map="count" role="status"></p>
        <div class="gm-results" data-map="rows"></div>
        ${exportable?`<p>Pour la tournée, cochez uniquement les fiches autorisées à sortir. Le fichier HTML local contient les limites et les accès. Conservez-le sur un appareil protégé.</p>${btn('tour','Télécharger la tournée hors ligne')}`:''}
      </div>
      ${writable?`<div class="geo-card">
        <h3>Contour du lot sélectionné</h3>
        <p>Commencez par cadrer le secteur. Tracez les sommets dans l’ordre ou saisissez leurs coordonnées. Ajoutez le portail séparément. Le premier sommet sera relié au dernier.</p>
        <div class="geo-row">${btn('draw','Tracer le lot')}${btn('add','Ajouter ma position au contour')}${btn('gate','Placer le portail')}${btn('reset','Reprendre la dernière version')}</div>
        <label>Contour · 3 à 200 paires longitude latitude, une par ligne<textarea data-map="draft" rows="5" maxlength="10000">${esc(asText(saved?.contour||[]))}</textarea></label>
        <div class="geo-grid">
          ${label('access','Portail accessible · longitude latitude',saved?.access?fixed(saved.access):'')}
          ${label('provider','Fournisseur',saved?.provider||'Agence · saisie interne','maxlength="120"')}
          ${label('rights','Droits d’usage',saved?.rights||'Usage interne à l’agence','maxlength="120"')}
        </div>
        ${btn('preview','Vérifier le tracé')}${btn('save','Enregistrer une version','primary')}
      </div>`:''}
      <p class="geo-error" role="alert" data-map="error"></p>
    </section>`
    let local
    const canvas=find('canvas')
    const handle=fn=>async e=>{
      try{find('error').textContent='';await fn(e)}
      catch(err){const msg=err.message||'La carte n’a pas pu être actualisée.';if(find('error'))find('error').textContent=msg;ctx.notify(msg)}
    }
    const click=(key,fn)=>{if(find(key))find(key).onclick=handle(fn)}
    const points=k=>parseRing(find(k)?.value||'')
    const gate=()=>find('access')?.value.trim()?coords(find('access').value):writable?null:saved?.access
    const layersShown=()=>Object.values(layers).filter(l=>find('show'+l.key).checked)
    const radius=()=>Number(find('radius').value)*1000
    function paint(){
      const zone=points('zone'),draft=points('draft')
      const data={access:gate()},guidance=accessRoute(origin,data)
      find('info').textContent=(saved?'Centroïde enregistré · '+fixed(centroid(saved.contour))+' · ':'Aucun contour enregistré pour ce lot. ')+
        (guidance?'Portail · '+fixed(data.access)+' · direction directe '+Math.round(guidance.bearing)%360+'° depuis le nord · '+formatDistance(guidance.meters)+' à vol d’oiseau. Aucun trajet routier calculé.':'Portail inconnu. Aucun guidage vers le centre du lot.')
      find('source').textContent=source+' · '+fixed(origin)+(source==='Centre initial de la carte'?' · Choisissez une position de recherche.':'')
      canvas.innerHTML=drawing(view,entries,{origin,id:lot.id,pick,zone,draft:asText(draft)===asText(saved?.contour||[])?[]:draft,
        access:data.access,layers:layersShown(),ids:new Set(rows.map(r=>r.lot.id)),
        previous:history.find(r=>String(r.id)===find('history').value)?.data.contour,
        radius:find('mode').value==='radius'?radius():0})
    }
    function search(){
      const mode=find('mode').value
      rows=[]
      find('rows').replaceChildren()
      find('count').textContent=''
      const tolerance=4*view.scale*720/Math.max(1,canvas.getBoundingClientRect().width)
      rows=findLots(entries,{origin,mode,active:saved?.contour,pick,zone:points('zone'),radius:radius(),tolerance})
      find('count').textContent=rows.length+' résultat(s) sur '+entries.length+' lots actifs cartographiés · distance directe indicative jusqu’au terrain, ordre croissant.'+
        (mode==='pick'?(pick?' Tolérance du clic ± '+formatDistance(tolerance)+'. Vérifiez tous les candidats.':' Cliquez sur la carte.'):'')
      find('rows').innerHTML=rows.map(({lot:l,contact,dist})=>{
        const name=esc(title(l))+' · '+esc(ctx.developments.find(d=>d.id===l.developmentId)?.name||'')
        return `<div class="geo-row">
          ${exportable?`<input type="checkbox" aria-label="Retenir ${name} pour la tournée" data-include="${l.id}" ${chosen.has(l.id)?'checked':''}>`:''}
          <button type="button" data-choose="${l.id}">${name} · n° ${l.id}</button>
          <span>${formatDistance(dist)} ${contact?' · '+types[contact]:''}</span></div>`
      }).join('')
      paint()
    }
    find('rows').onchange=e=>{
      const id=Number(e.target.dataset.include)
      if(e.target.checked)chosen.add(id);else chosen.delete(id)
    }
    find('rows').onclick=handle(e=>{
      const selected=e.target.closest('[data-choose]')
      if(selected)ctx.select(+selected.dataset.choose)
    })
    click('tour',()=>{
      const html=tour(ctx,rows.filter(row=>chosen.has(row.lot.id)))
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}))
      a.download='tournee-'+ctx.today+'.html'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    })
    const center=()=>{view.center=origin.slice();paint()}
    function setOrigin(p,description){
      origin=p;source=description;find('point').value=fixed(p);view.center=p.slice()
      if(!all.length)view.scale=1
      search()
    }
    click('manual',()=>{gpsRequest++;setOrigin(coords(find('point').value),'Position déclarée')})
    click('gps',()=>{
      if(!navigator.geolocation){
        find('source').textContent='Localisation indisponible. Déclarez votre position manuellement.'
        find('point').focus()
        return
      }
      const request=++gpsRequest
      navigator.geolocation.getCurrentPosition(handle(pos=>{
        if(request!==gpsRequest||!canvas.isConnected)return
        setOrigin(point([pos.coords.longitude,pos.coords.latitude]),'GPS du téléphone · précision ± '+formatDistance(pos.coords.accuracy))
      }),()=>{
        if(request!==gpsRequest||!canvas.isConnected)return
        find('source').textContent='Localisation refusée ou indisponible. Saisissez les coordonnées puis choisissez « Déclarer la position ».'
        find('point').focus()
      },{enableHighAccuracy:true,timeout:12000,maximumAge:0})
    })
    click('recenter',center)
    for(const [key,factor] of [['plus',.5],['minus',2]])click(key,()=>{view.scale=Math.max(.004,Math.min(100000,view.scale*factor));paint()})
    for(const [key,x,y] of [['west',180,225],['east',540,225],['north',360,100],['south',360,350]])click(key,()=>{
      view.center=unproject(view,[x,y]);paint()
    })
    const fit=pts=>{if(!pts.length)fail('Aucun point à cadrer.');view=viewport(pts);paint()}
    click('fit',()=>fit([...all,...points('draft'),...points('zone')]))
    click('lot',()=>fit(points('draft').length?points('draft'):saved?.contour||[]))
    for(const k of ['A','B']){
      find('file'+k).onchange=handle(async e=>{
        const file=e.target.files[0]
        if(!file)return
        e.target.value=''
        const provider=find('provider'+k).value.trim(),rights=find('rights'+k).value.trim()
        if(!provider||!rights)fail('Renseignez fournisseur et droits avant le chargement du fond.')
        if(file.size>1000000)fail('Fond supérieur à 1 Mo.')
        let json
        try{json=JSON.parse(await file.text())}catch{fail('Fichier GeoJSON illisible.')}
        if(!canvas.isConnected)return
        layers[k]={key:k,color:k==='A'?'#b85d34':'#7251b7',lines:readLayer(json)}
        find('meta'+k).textContent=(k==='A'?'Ocre':'Violet')+' · '+provider+' · session locale '+new Date().toISOString()+' · '+rights
        find('show'+k).disabled=false
        find('show'+k).checked=true
        paint()
      })
      find('show'+k).onchange=handle(paint)
      click('only'+k,()=>{
        if(!layers[k])fail('Chargez d’abord le fond '+k+'.')
        for(const key of ['A','B'])find('show'+key).checked=key===k
        paint()
      })
    }
    click('fitLayers',()=>fit(layersShown().flatMap(l=>l.lines.flat())))
    find('history').onchange=handle(paint)
    const tool=mode=>{find('action').value=mode;canvas.scrollIntoView({block:'center'})}
    click('draw',()=>tool('draft'));click('gate',()=>tool('access'));click('drawZone',()=>tool('zone'))
    click('clearZone',()=>{find('zone').value='';find('mode').value='all';search()})
    const append=(key,p)=>{
      const ring=points(key)
      if(ring.length>=200)fail('Maximum de 200 points.')
      find(key).value=asText([...ring,p])
      if(key==='draft')local?.change()
      paint()
    }
    click('add',()=>{
      if(source==='Centre initial de la carte')fail('Localisez-vous ou déclarez votre position avant cet ajout.')
      append('draft',origin)
    })
    click('undo',()=>{
      const key=find('action').value
      if(!['draft','zone'].includes(key))fail('Sélectionnez un outil de dessin.')
      find(key).value=asText(points(key).slice(0,-1));if(key==='draft')local?.change();paint()
    })
    canvas.onclick=handle(e=>{
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(canvas.getScreenCTM().inverse())
      const location=unproject(view,[p.x,p.y])
      const action=find('action').value
      if(action==='origin'){gpsRequest++;setOrigin(location,'Position déclarée')}
      else if(action==='identify'){pick=location;find('mode').value='pick';search()}
      else if(action==='access'){find('access').value=fixed(location);local?.change();paint()}
      else append(action,location)
    })
    click('apply',search)
    find('mode').onchange=handle(search)
    click('reset',()=>{
      if(local&&!confirm('Reprendre la dernière version connue et abandonner la saisie en cours ?'))return
      find('draft').value=asText(saved?.contour||[])
      find('access').value=saved?.access?fixed(saved.access):''
      find('provider').value=saved?.provider||'Agence · saisie interne'
      find('rights').value=saved?.rights||'Usage interne à l’agence'
      local?.reset()
      paint()
    })
    const read=()=>validate({contour:points('draft'),...(gate()?{access:gate()}:{}),provider:find('provider').value,rights:find('rights').value})
    click('preview',()=>fit(read().contour))
    click('save',async e=>{
      const data=read(),button=e.currentTarget
      button.disabled=true
      try{if(local)await local.save(data);else await ctx.save(data)}finally{button.disabled=false}
    })
    search()
    local=globalThis.geoconflict?.mount(ctx,{find,paint})
  }
  globalThis.geomap={render,validate,latest,contour,overlap,relation,distance,findLots,centroid,accessRoute,project,unproject,viewport,readLayer,tour}
})()
