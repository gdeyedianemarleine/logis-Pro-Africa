// Projet QGIS prêt à ouvrir · couches OGC API Features du cabinet. Aucune clé n’est écrite dans le fichier.
;(()=>{
  const LAYERS=[['bornes','Bornes','Point','points'],['parcelles-points','Parcelles sans contour','Point','parcelles'],['zones-lignes','Servitudes linéaires','Line','zones'],['parcelles','Parcelles','Polygon','parcelles'],['zones','Zones et servitudes','Polygon','zones']]
  const xml=s=>String(s).replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';')
  const crs='<spatialrefsys><proj4>+proj=utm +zone=30 +datum=WGS84 +units=m +no_defs</proj4><srid>32630</srid><authid>EPSG:32630</authid><description>WGS 84 / UTM zone 30N</description></spatialrefsys>'
  function project(address,title,scope=['parcelles','zones','points']){
    const layers=LAYERS.filter(l=>scope.includes(l[3])).map(([type,name,geometry])=>({id:'logis_'+type.replaceAll('-','_'),type,name,geometry,
      source:`pagingEnabled='true' preferCoordinatesForWfsT11='false' restrictToRequestBBOX='1' srsname='EPSG:32630' typename='${type}' url='${address.replace(/['\\]/g,'')}' version='OGC_API_FEATURES'`}))
    return `<!DOCTYPE qgis PUBLIC 'http://mrcc.com/qgis.dtd' 'SYSTEM'>
<qgis projectname="${xml(title)}" version="3.34.0">
  <title>${xml(title)}</title>
  <projectCrs>${crs}</projectCrs>
  <layer-tree-group>${layers.map(l=>`<layer-tree-layer id="${l.id}" name="${xml(l.name)}" source="${xml(l.source)}" providerKey="OAPIF" checked="Qt::Checked" expanded="0"/>`).join('')}</layer-tree-group>
  <projectlayers>${layers.map(l=>`<maplayer type="vector" geometry="${l.geometry}" autoRefreshEnabled="0"><id>${l.id}</id><datasource>${xml(l.source)}</datasource><layername>${xml(l.name)}</layername><srs>${crs}</srs><provider encoding="UTF-8">OAPIF</provider></maplayer>`).join('')}</projectlayers>
  <properties><SpatialRefSys><ProjectionsEnabled type="int">1</ProjectionsEnabled></SpatialRefSys></properties>
  <layerorder>${layers.map(l=>`<layer id="${l.id}"/>`).join('')}</layerorder>
</qgis>
`
  }
  globalThis.landQgis=Object.freeze({project,path:'/api/v1/ogc'})
})()
