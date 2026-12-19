// Export local de travail, jamais un titre. Aucune lecture implicite du registre,
// aucun repli sur le centroïde d’une ville ou le contour de la parcelle mère.
;(()=>{
  function projection(crs,source){
    const utm=/^(?:EPSG\s*:\s*326(29|30|31)|(?:WGS\s*84\s*\/\s*)?UTM\s+(29|30|31)N)$/i.exec(crs)
    if(utm){
      const zone=Number(utm[1]||utm[2])
      // À paramètres UTM nord identiques, seul le méridien central change
      // entre 30N et 31N. Réutiliser les contrôles de domaine du convertisseur DXF.
      return {grid:'EPSG:326'+zone,convert:xy=>{
        const [lon,lat]=globalThis.geofiles.wgs84(xy,'EPSG:326'+Math.min(zone,30))
        return [zone===31?lon+6:lon,lat]
      }}
    }
    // Inverse exacte de project() dans survey.js pour une origine explicite.
    // Une grille LOCAL M sans cette origine ne permet aucune conversion.
    const match=/^Projection locale indicative \(m\), origine WGS84 (-?\d+(?:\.\d+)?), (-?\d+(?:\.\d+)?)$/.exec(crs)
    if(!match||source!=='Capture mobile')return
    const lon=Number(match[1]),lat=Number(match[2])
    if(Math.abs(lon)>180||Math.abs(lat)>=90)return
    const metres=6371008.8*Math.PI/180
    return {grid:'Projection locale indicative WGS84',convert:([x,y])=>{
      if(Math.hypot(x,y)>50000)throw Error('Hors emprise de la capture.')
      return [lon+x/(metres*Math.cos(lat*Math.PI/180)),lat+y/metres]
    }}
  }

  function surveyShape(file,state){
    const project=state.developments?.find(p=>p.id===file.linkedId)
    if(!project)return
    const candidates=file.caseType==='landSurvey'?[file]:state.caseFiles.filter(c=>
      c.caseType==='landSurvey'&&c.linkedId===project.id&&c.stage==='approved')
    // Ne pas choisir arbitrairement entre plusieurs campagnes ou versions.
    if(candidates.length!==1)return
    const survey=candidates[0],d=survey.details
    const def=globalThis.caseTools.find('landSurvey')
    if(globalThis.caseTools.review(def,d,{record:project,stage:'approved',state,id:survey.id}).errors.length)return
    const projectionInfo=projection(d.crs.trim(),d.source)
    if(!projectionInfo)return
    const contour=d.points.split(';').map(item=>projectionInfo.convert(item.trim().split(/\s+/).slice(1).map(Number)))
    return {contour,meta:{objet:'Relevé associé au lotissement',lotissement_id:project.id,releve_id:survey.id,origine:d.source,
      systeme_source:projectionInfo.grid,precision_m:Number(d.accuracy)}}
  }

  function lotShape(file,state){
    const lot=state.lots?.find(l=>l.id===file.linkedId)
    const registry=state.geo560
    if(!lot||lot.status==='Inactif'||!registry||registry.offline||registry.user?.restrictions?.includes('exports'))return
    const current=registry.lots.find(l=>l.id===lot.id)
    if(!current||current.status==='Inactif'||['developmentId','number','blockCode','phaseCode'].some(k=>current[k]!==lot[k]))return
    const status=registry.status[lot.id]
    if(!status?.contour||status.pending?.length)return
    const records=registry.records.filter(r=>r.lotId===lot.id)
    // La vue technique n’inclut pas nécessairement status.pending.
    const resolved=new Set(records.filter(r=>r.kind==='decision'&&r.data.action==='resolve').map(r=>r.data.source))
    if(records.some(r=>r.kind==='decision'&&r.data.action==='proposal'&&!resolved.has(r.id)))return
    const map=globalThis.geomap.latest(records).get(lot.id)
    if(!map)return
    return {contour:map.data.contour,meta:{objet:'Tracé actuel du lot',lotissement_id:lot.developmentId,lot_id:lot.id,
      trace_id:map.id,origine:'Registre interne',systeme_source:'EPSG:4326'}}
  }

  function make(file,state){
    try{
      // Relire uniquement les données de l’état courant, jamais celles d’une ancienne modale.
      const row=state?.caseFiles?.find(c=>c.id===file?.id)
      if(!row||row.stage!=='approved'||['caseType','linkedId','revision','originEx'].some(k=>row[k]!==file[k]))return null
      const entry=globalThis.logisExCatalog.find(e=>e.id===row.originEx)
      if(!entry||entry.module<9||entry.module>14||!entry.caseType||entry.caseType!==row.caseType)return null
      const link=globalThis.caseTools.find(row.caseType).link
      const shape=link==='lots'?lotShape(row,state):link==='developments'?surveyShape(row,state):null
      if(!shape)return null
      const ring=globalThis.geomap.validate({contour:shape.contour}).contour
      // RFC 7946 : anneau extérieur antihoraire et fermé, longitude avant latitude.
      const [x0,y0]=ring[0]
      const twiceArea=ring.reduce((s,[x,y],i)=>{
        const [u,v]=ring[(i+1)%ring.length]
        return s+(x-x0)*(v-y0)-(y-y0)*(u-x0)
      },0)
      if(twiceArea<0)ring.splice(1,ring.length-1,...ring.slice(1).reverse())
      const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1])
      const properties={usage:'Interne · tracé indicatif sans valeur cadastrale officielle',activite:entry.id,
        dossier_id:row.id,sommets:ring.length,...shape.meta}
      ring.push(ring[0].slice())
      return {type:'FeatureCollection',bbox:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],
        features:[{type:'Feature',properties,geometry:{type:'Polygon',coordinates:[ring]}}]}
    }catch{
      // État partiel, contrôle métier non satisfait ou géométrie invalide.
      return null
    }
  }
  globalThis.logisLandDeliverable={make}
})()
