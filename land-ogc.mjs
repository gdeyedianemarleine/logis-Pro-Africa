// Service OGC API Features pour QGIS, GDAL et tout client conforme · parcelles, zones et bornes.
// Lecture : parties 1 (Core, GeoJSON) et 2 (CRS) de la norme. Écriture : POST et PUT, selon le projet de partie 4.
// Mêmes clés, mêmes droits et mêmes contrôles que l’interface /api/v1 et que le tableur.
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-geo.js'
import {createHash,randomBytes} from 'node:crypto'

const {sheets,context,clean,right,plain}=globalThis.landSheets,core=globalThis.landCore,geo=globalThis.landGeo
const CRS84='http://www.opengis.net/def/crs/OGC/1.3/CRS84',UTM30='http://www.opengis.net/def/crs/EPSG/0/32630',CRS=[CRS84,UTM30]
const CONFORMS=['ogcapi-features-1/1.0/conf/core','ogcapi-features-1/1.0/conf/geojson','ogcapi-features-1/1.0/conf/oas30','ogcapi-features-2/1.0/conf/crs'].map(c=>'http://www.opengis.net/spec/'+c)
const COUNTRY=[-8.7,4,-2.4,10.8],MAX=1000,NEAR=.02
const sha=v=>createHash('sha256').update(v).digest('hex')
const has=v=>v!==undefined&&v!==null&&v!==''
function check(ok,message,status=400){if(!ok)throw Object.assign(Error(message),{status})}

const SYSTEMS={'WGS 84 / UTM 30N':[30,'wgs84'],'WGS 84 / UTM 29N':[29,'wgs84'],'Abidjan 1987 / UTM 30N':[30,'abidjan87'],'Abidjan 1987 / UTM 29N':[29,'abidjan87']}
const unproject=([x,y],zone)=>zone===30?geo.lonlat([x,y]):core.fromUtm(x,y,zone)
const ringOf=(row,zone)=>{
  if(!has(row.contour))return []
  try{const pts=core.readPoints(row.contour).map(p=>[p.x,p.y]);if(pts.length>1&&core.distance(pts[0],pts.at(-1))===0)pts.pop();return pts.map(p=>unproject(p,zone))}catch{return []}
}
const plotZone=row=>Number.isFinite(row.lon)?core.zoneOf(row.lon):30
const located=row=>Number.isFinite(row.lat)&&Number.isFinite(row.lon)
const isLine=row=>row.forme==='Ligne'
// Une borne garde les coordonnées du carnet ; elles sont converties selon le système de son levé.
const system=(row,c)=>{const l=row.leve&&c.rows('leves').find(x=>x.id===row.leve);return l?.systeme||'WGS 84 / UTM 30N'}
function pointAt(row,c){
  const known=SYSTEMS[system(row,c)]
  if(!known||!Number.isFinite(row.x)||!Number.isFinite(row.y))return null
  try{
    if(known[1]==='wgs84')return unproject([row.x,row.y],known[0])
    const at=core.fromUtm(row.x,row.y,known[0],'clarke');return core.toWgs84(at[0],at[1],known[1])
  }catch{return null}
}

// Les géométries internes sont en longitude et latitude. « hide » : colonnes portées par la géométrie.
export const COLLECTIONS={
  parcelles:{sheet:'parcelles',title:'Parcelles',type:'Polygon',hide:['contour','lat','lon'],
    text:'Toutes les parcelles du registre. Une parcelle sans contour a une géométrie vide : dessinez-la pour la compléter.',
    keep:()=>true,shape:r=>{const p=ringOf(r,plotZone(r));return p.length>2?p:null},
    write(ring){
      const at=core.centroid(ring.map(p=>core.toUtm(p[0],p[1],30))),[lon,lat]=geo.lonlat(at),zone=core.zoneOf(lon),own=ring.map(p=>core.toUtm(p[0],p[1],zone))
      return {contour:metres(own),lon:+lon.toFixed(7),lat:+lat.toFixed(7),levee:Math.round(core.area(own)*100)/100}
    }},
  'parcelles-points':{sheet:'parcelles',title:'Parcelles sans contour',type:'Point',hide:['contour','lat','lon'],text:'Parcelles localisées par un seul point.',
    keep:r=>located(r)&&ringOf(r,plotZone(r)).length<3,shape:r=>[[r.lon,r.lat]],write:([p])=>({lon:+p[0].toFixed(8),lat:+p[1].toFixed(8)})},
  zones:{sheet:'zones',title:'Zones et servitudes',type:'Polygon',hide:['contour','forme'],text:'Emprises, contraintes et limites de référence, en surface.',
    keep:r=>!isLine(r),shape:r=>{const p=ringOf(r,30);return p.length>2?p:null},base:{forme:'Surface'},write:ring=>({contour:metres(ring.map(p=>core.toUtm(p[0],p[1],30)))})},
  'zones-lignes':{sheet:'zones',title:'Servitudes linéaires',type:'LineString',hide:['contour','forme'],text:'Lignes, canalisations, cours d’eau et pistes.',
    keep:isLine,shape:r=>{const p=ringOf(r,30);return p.length>1?p:null},base:{forme:'Ligne'},write:line=>({contour:metres(line.map(p=>core.toUtm(p[0],p[1],30)))})},
  bornes:{sheet:'points',title:'Bornes',type:'Point',hide:['x','y'],text:'Points du carnet codés BD ou dont l’état de borne est renseigné. Un levé en système Abidjan 1987 est converti avec les paramètres publiés par l’EPSG, à quelques mètres près. Un levé en système local n’a pas de géométrie.',
    keep:r=>has(r.borne)||plain(r.code)==='BD',shape:(r,c)=>{const p=pointAt(r,c);return p&&[p]},base:{code:'BD'},extra:{systeme:system},
    write([p],row,c){
      const name=system(row,c),known=SYSTEMS[name]
      check(known?.[1]==='wgs84','Cette borne vient d’un levé en système « '+name+' ». Déplacez-la dans l’atelier topo.',409)
      const [x,y]=core.toUtm(p[0],p[1],known[0]);return {x:Math.round(x*1000)/1000,y:Math.round(y*1000)/1000}
    }}
}
const metres=pts=>{const s=pts.map(p=>p[0].toFixed(2)+' '+p[1].toFixed(2)).join('\n');check(s.length<=8000,'Tracé trop détaillé : simplifiez-le à 400 sommets au plus.',422);return s}

// Le tracé reçu est-il celui déjà enregistré ? Le premier sommet et le sens peuvent changer.
function sameShape(a,b,closed){
  if(!a||!b)return !a&&!b
  if(a.length!==b.length)return false
  const p=a.map(q=>core.toUtm(q[0],q[1],30)),q=b.map(v=>core.toUtm(v[0],v[1],30)),n=p.length
  const fits=(list,k)=>p.every((v,i)=>core.distance(v,list[(i+k)%n])<=NEAR)
  if(!closed)return fits(q,0)
  const back=[...q].reverse()
  for(let k=0;k<n;k++)if(fits(q,k)||fits(back,k))return true
  return false
}
function touches(pts,type,[w,s,e,n]){
  const within=p=>p[0]>=w&&p[0]<=e&&p[1]>=s&&p[1]<=n
  if(pts.some(within))return true
  if(type==='Point')return false
  const corners=[[w,s],[e,s],[e,n],[w,n]]
  if(type==='Polygon'&&corners.some(c=>geo.inside(c,pts)))return true
  const side=(a,b,c)=>Math.sign((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))
  const cross=(a,b,c,d)=>side(a,b,c)*side(a,b,d)<=0&&side(c,d,a)*side(c,d,b)<=0
  const edges=pts.slice(0,type==='Polygon'?undefined:-1).map((p,i)=>[p,pts[(i+1)%pts.length]])
  return edges.some(([a,b])=>geo.near([Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])],[w,s,e,n])&&corners.some((c,i)=>cross(a,b,c,corners[(i+1)%4])))
}
const project=(pts,crs)=>crs===CRS84?pts:pts.map(p=>core.toUtm(p[0],p[1],30))
function geometry(pts,type,crs){
  if(!pts)return null
  const digits=crs===CRS84?9:3,out=project(pts,crs).map(p=>p.map(n=>+n.toFixed(digits)))
  if(type==='Point')return {type,coordinates:out[0]}
  if(type==='LineString')return {type,coordinates:out}
  const turn=out.reduce((n,p,i)=>{const q=out[(i+1)%out.length];return n+(p[0]-out[0][0])*(q[1]-out[0][1])-(q[0]-out[0][0])*(p[1]-out[0][1])},0)
  const ring=turn<0?out.reverse():out
  return {type,coordinates:[[...ring,ring[0]]]}
}
// Lecture stricte d’une géométrie reçue : une seule partie, sans trou, dans le pays, sans croisement.
function readGeometry(g,type,crs){
  if(g===null||g===undefined)return null
  check(typeof g==='object','Géométrie illisible.',422)
  let {type:kind,coordinates:c}=g
  if(kind==='Multi'+type){check(Array.isArray(c)&&c.length===1,'Une seule partie par fiche existante : ajoutez les autres morceaux comme un nouvel objet.',422);kind=type;c=c[0]}
  check(kind===type&&Array.isArray(c),'Géométrie « '+type+' » attendue.',422)
  if(type==='Polygon'){check(c.length===1,'Une fiche existante garde un seul contour sans trou. Ajoutez la parcelle trouée comme un nouvel objet : elle sera coupée en deux parties qui entourent le vide.',422);c=c[0]}
  if(type==='Point')c=[c]
  check(Array.isArray(c)&&c.length<=5001&&c.every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])),'Coordonnées illisibles.',422)
  let pts=c.map(p=>[p[0],p[1]])
  if(type==='Polygon'&&pts.length>1&&core.distance(pts[0],pts.at(-1))===0)pts.pop()
  if(crs===UTM30){try{pts=pts.map(p=>geo.lonlat(p))}catch{check(false,'Coordonnées hors du fuseau 30 Nord.',422)}}
  check(pts.every(p=>geo.country(p[0],p[1])),'Tracé en dehors de la Côte d’Ivoire. Vérifiez le système de coordonnées.',422)
  const flat=pts.map(p=>core.toUtm(p[0],p[1],30))
  if(type==='LineString')check(pts.length>1,'Deux sommets au moins.',422)
  if(type==='Polygon'){const bad=core.defects(flat);check(!bad.length,'Contour refusé · '+bad.slice(0,3).join(' · '),422)}
  return pts
}

// Parcelle avec un vide : elle est coupée en deux par deux traits qui vont du bord au vide, entre sommets existants.
// Aucun sommet n’est ajouté ni déplacé, donc la surface est exactement celle du contour moins le vide.
const side=(a,b,c)=>Math.sign((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))
const signed=r=>r.reduce((n,p,i)=>{const q=r[(i+1)%r.length];return n+(p[0]-r[0][0])*(q[1]-r[0][1])-(q[0]-r[0][0])*(p[1]-r[0][1])},0)/2
export function pierce(outer,holes){
  if(!holes.length)return [outer]
  const turn=(r,way)=>Math.sign(signed(r))===way?r:[...r].reverse(),o=turn(outer,1),all=holes.map(h=>turn(h,-1)),edges=[o,...all].flatMap(r=>r.map((p,i)=>[p,r[(i+1)%r.length]]))
  const eq=(p,q)=>p[0]===q[0]&&p[1]===q[1],on=(a,b,p)=>side(a,b,p)===0&&p[0]>=Math.min(a[0],b[0])&&p[0]<=Math.max(a[0],b[0])&&p[1]>=Math.min(a[1],b[1])&&p[1]<=Math.max(a[1],b[1])
  let tries=0
  // Le trait ne doit ni croiser ni toucher un autre côté, et rester entre le bord et les vides.
  const clear=(a,b,extra=[])=>{
    if(++tries>20000)check(false,'Contour avec trou trop détaillé : simplifiez-le ou coupez-le en deux parties.',422)
    for(const [c,d] of [...edges,...extra]){
      const ends=[c,d].map(p=>eq(p,a)||eq(p,b))
      if(ends[0]&&ends[1])return false
      if(ends[0]||ends[1]){const far=ends[0]?d:c;if(on(a,b,far)||on(c,d,eq(a,c)||eq(a,d)?b:a))return false;continue}
      if(side(a,b,c)*side(a,b,d)<=0&&side(c,d,a)*side(c,d,b)<=0&&!(side(a,b,c)===0&&side(a,b,d)===0&&!on(a,b,c)&&!on(a,b,d)&&!on(c,d,a)))return false
    }
    const m=[(a[0]+b[0])/2,(a[1]+b[1])/2];return geo.inside(m,o)&&!all.some(h=>geo.inside(m,h))
  }
  const dist=(p,q)=>core.distance(p,q)
  for(const h of all){
    const near=h.flatMap((q,j)=>o.map((p,i)=>[i,j,dist(p,q)]));check(near.length<=250000,'Contour avec trou trop détaillé : simplifiez-le ou coupez-le en deux parties.',422)
    near.sort((a,b)=>a[2]-b[2])
    for(const [i1,j1] of near.slice(0,40)){
      if(!clear(o[i1],h[j1]))continue
      const half=h.length/2,back=j=>Math.abs((j-j1+h.length)%h.length-half),rest=near.filter(([i,j])=>i!==i1&&j!==j1).sort((a,b)=>back(a[1])-back(b[1])||a[2]-b[2])
      const second=rest.slice(0,600).find(([i,j])=>clear(o[i],h[j],[[o[i1],h[j1]]]));if(!second)continue
      const [i2,j2]=second,walk=(r,a,b)=>{const out=[];for(let k=a;;k=(k+1)%r.length){out.push(r[k]);if(k===b)return out}}
      const parts=[[...walk(o,i1,i2),...walk(h,j2,j1)],[...walk(o,i2,i1),...walk(h,j1,j2)]],others=all.filter(x=>x!==h)
      return parts.flatMap(p=>pierce(p,others.filter(x=>geo.inside(x[0],p))))
    }
  }
  check(false,'Ce contour avec trou ne peut pas être coupé automatiquement. Coupez-le en deux parties qui entourent le vide.',422)
}
function readHoles(rings,crs){
  check(Array.isArray(rings)&&rings.length<=PARTS,PARTS-1+' trous au maximum par contour.',422)
  const [outer,...holes]=rings.map(r=>readGeometry({type:'Polygon',coordinates:[r]},'Polygon',crs)),flat=r=>r.map(p=>core.toUtm(p[0],p[1],30)),o=flat(outer),h=holes.map(flat)
  h.forEach((a,i)=>{
    check(Math.abs(geo.overlap(a,o)-core.area(a))<=Math.max(.05,core.area(a)*.001),'Le trou '+(i+1)+' sort du contour.',422)
    for(let j=i+1;j<h.length;j++)check(geo.overlap(a,h[j])<=.05,'Les trous '+(i+1)+' et '+(j+1)+' se recouvrent.',422)
  })
  const parts=pierce(outer,holes),left=core.area(o)-h.reduce((n,a)=>n+core.area(a),0),got=parts.reduce((n,p)=>n+core.area(flat(p)),0)
  check(Math.abs(left-got)<=Math.max(.05,left*1e-6)&&parts.every(p=>!core.defects(flat(p)).length),'Ce contour avec trou ne peut pas être coupé automatiquement. Coupez-le en deux parties qui entourent le vide.',422)
  return parts
}

// Contour multiple à la création : une fiche par partie, reliées par « ensemble ». Le registre garde un seul contour par fiche.
const PARTS=50
function readParts(g,type,crs){
  // Un trou, seul ou dans une des parties, coupe son contour en deux avant l’enregistrement.
  if(type==='Polygon'&&g?.type==='Polygon'&&g.coordinates?.length>1)return readHoles(g.coordinates,crs)
  if(type==='Polygon'&&g?.type==='MultiPolygon'&&Array.isArray(g.coordinates)&&g.coordinates.length===1&&g.coordinates[0]?.length>1)return readHoles(g.coordinates[0],crs)
  if(!['Polygon','LineString'].includes(type)||g?.type!=='Multi'+type||!Array.isArray(g.coordinates)||g.coordinates.length<2)return [readGeometry(g,type,crs)]
  check(g.coordinates.length<=PARTS,PARTS+' parties au maximum par objet.',422)
  const parts=g.coordinates.flatMap(coordinates=>type==='Polygon'&&coordinates?.length>1?readHoles(coordinates,crs):[readGeometry({type,coordinates},type,crs)])
  check(parts.length<=PARTS,PARTS+' parties au maximum par objet.',422)
  if(type==='Polygon'){
    const flat=parts.map(p=>p.map(q=>core.toUtm(q[0],q[1],30)))
    flat.forEach((a,i)=>{for(let j=i+1;j<flat.length;j++)check(geo.overlap(a,flat[j])<=Math.max(1,Math.min(core.area(a),core.area(flat[j]))*.005),'Les parties '+(i+1)+' et '+(j+1)+' se recouvrent.',422)})
  }
  return parts
}

export function landOgc(db,{list,batch,robot}){
  // Une modification faite par une clé ne doit pas bloquer la suivante du même logiciel, qui garde son ancienne copie.
  db.exec('CREATE TABLE IF NOT EXISTS ogc_writes(key INTEGER NOT NULL,row INTEGER NOT NULL,base TEXT NOT NULL,next TEXT NOT NULL,PRIMARY KEY(key,row,base))')
  const version=r=>sha(JSON.stringify([r.id,r.updatedAt,r.cells])).slice(0,16)
  const allowed=k=>Object.keys(COLLECTIONS).filter(id=>k.scope.includes(COLLECTIONS[id].sheet))
  const writable=(k,def)=>!!k.writable&&right(def.sheet,{role:'foncier'},'write')
  // Droit distinct, jamais accordé par défaut : la suppression est définitive.
  const removable=(k,def)=>!!k.removable&&writable(k,def)&&right(def.sheet,{role:'foncier'},'del')
  const fields=def=>sheets[def.sheet].columns.filter(c=>!def.hide.includes(c.key))
  const type=c=>['num','money','coord'].includes(c.type)?'number':c.type==='ref'?'integer':c.type==='bool'?'boolean':'string'
  function schema(def,id,base){
    const properties={geometry:{'x-ogc-role':'primary-geometry',format:'geometry-'+def.type.toLowerCase()}}
    for(const c of fields(def))properties[c.key]={title:c.label+(c.calc?' (calculé)':''),type:type(c),...(c.type==='date'?{format:'date'}:{}),...(c.type==='pick'&&c.options&&!c.open&&!c.calc?{enum:c.options}:{}),...(c.calc?{readOnly:true}:{})}
    for(const k of Object.keys(def.extra||{}))properties[k]={title:'Système du levé (calculé)',type:'string',readOnly:true}
    properties.modifie={title:'Modifié le',type:'string',format:'date-time',readOnly:true}
    properties.version={title:'Version lue (ne pas modifier)',type:'string'}
    return {$schema:'https://json-schema.org/draft/2020-12/schema',$id:base+'/collections/'+id+'/schema',type:'object',title:def.title,required:fields(def).filter(c=>c.required).map(c=>c.key),properties,additionalProperties:false}
  }
  function rows(def){
    const all=list('landRows'),c=context(all,new Date().toISOString().slice(0,10)),out=[]
    for(const r of all)if(r.sheet===def.sheet){const flat={...r.cells,id:r.id};if(def.keep(flat))out.push({record:r,flat,pts:def.shape(flat,c)})}
    return {c,items:out.sort((a,b)=>a.record.id-b.record.id)}
  }
  function feature(def,c,{record,flat,pts},crs){
    const properties={}
    // « 15.0 » et non « 15 » : QGIS déduit le type du champ des valeurs lues et refuserait ensuite les décimales.
    for(const f of fields(def)){const v=c.get(def.sheet,f.key,flat)??null;properties[f.key]=['num','coord'].includes(f.type)&&Number.isInteger(v)?JSON.rawJSON(v+'.0'):v}
    for(const [k,fn] of Object.entries(def.extra||{}))properties[k]=fn(flat,c)
    Object.assign(properties,{modifie:record.updatedAt,version:version(record)})
    return {type:'Feature',id:record.id,geometry:geometry(pts,def.type,crs),properties}
  }
  function describe(id,base){
    const def=COLLECTIONS[id],pts=rows(def).items.flatMap(i=>i.pts||[]),url=base+'/collections/'+id
    return {id,title:def.title,description:def.text,itemType:'feature',crs:CRS,extent:{spatial:{bbox:[pts.length?geo.bbox(pts):COUNTRY],crs:CRS84}},
      links:[{href:url,rel:'self',type:'application/json',title:def.title},{href:url+'/items',rel:'items',type:'application/geo+json',title:'Objets'},
        {href:url+'/schema',rel:'http://www.opengis.net/def/rel/ogc/1.0/schema',type:'application/schema+json',title:'Champs'}]}
  }
  function openapi(k,base){
    const query=(name,schema,description,more={})=>({name,in:'query',required:false,description,schema,style:'form',explode:false,...more})
    const parameters={limit:query('limit',{type:'integer',minimum:1,maximum:MAX,default:100},'Nombre d’objets par page.'),bbox:query('bbox',{type:'array',oneOf:[{minItems:4,maxItems:4},{minItems:6,maxItems:6}],items:{type:'number'}},'Emprise : ouest, sud, est, nord.'),
      datetime:query('datetime',{type:'string'},'Date de modification, ou intervalle.'),crs:query('crs',{type:'string',format:'uri',enum:CRS},'Système des coordonnées renvoyées.'),'bbox-crs':query('bbox-crs',{type:'string',format:'uri',enum:CRS},'Système de l’emprise.'),
      after:query('after',{type:'integer'},'Dernier identifiant reçu. Utilisez le lien « next ».'),featureId:{name:'featureId',in:'path',required:true,schema:{type:'integer'}}}
    const ref=n=>({$ref:'#/components/parameters/'+n}),ok=(description,t='application/json')=>({200:{description,content:{[t]:{schema:{type:'object'}}}},default:{description:'Erreur',content:{'application/json':{schema:{type:'object',required:['code'],properties:{code:{type:'string'},description:{type:'string'}}}}}}})
    const paths={'/':{get:{operationId:'landing',responses:ok('Accueil')}},'/conformance':{get:{operationId:'conformance',responses:ok('Conformité')}},'/collections':{get:{operationId:'collections',responses:ok('Couches')}}}
    for(const id of allowed(k)){
      const def=COLLECTIONS[id],body={required:true,content:{'application/geo+json':{schema:{type:'object'}}}},p='/collections/'+id
      paths[p]={get:{operationId:id+'.describe',responses:ok(def.title)}}
      paths[p+'/items']={get:{operationId:id+'.items',description:def.text,parameters:['limit','bbox','datetime','crs','bbox-crs','after'].map(ref),responses:ok(def.title,'application/geo+json')},...(writable(k,def)?{post:{operationId:id+'.create',requestBody:body,responses:{201:{description:'Créé'}}}}:{})}
      paths[p+'/items/{featureId}']={parameters:[ref('featureId')],get:{operationId:id+'.item',parameters:[ref('crs')],responses:ok(def.title,'application/geo+json')},...(writable(k,def)?{put:{operationId:id+'.replace',description:'Exige If-Match ou la propriété « version » lue. Une propriété absente est conservée.',requestBody:body,responses:{200:{description:'Modifié'},409:{description:'Modifié entre-temps'},412:{description:'Version dépassée'}}}}:{}),...(removable(k,def)?{delete:{operationId:id+'.delete',description:'Suppression définitive. If-Match est contrôlé s’il est envoyé.',responses:{204:{description:'Supprimé'},409:{description:'Objet lié ou verrouillé'},412:{description:'Version dépassée'}}}}:{})}
    }
    return {openapi:'3.0.3',info:{title:'LOGIS PRO AFRICA · couches foncières',version:'1.0.0'},servers:[{url:base}],security:[{cle:[]},{identifiant:[]}],paths,components:{parameters,securitySchemes:{cle:{type:'http',scheme:'bearer'},identifiant:{type:'http',scheme:'basic',description:'Nom libre, clé en mot de passe.'}}}}
  }
  const crsOf=(value,name)=>{check(value===null||CRS.includes(value),'Paramètre « '+name+' » : système non pris en charge.');return value||CRS84}
  function params(query,names){
    for(const k of query.keys())check(names.includes(k)||k==='f','Paramètre inconnu : '+k.slice(0,40)+'.')
    check([null,'json'].includes(query.get('f')),'Seul le format JSON est proposé.')
  }
  function interval(value){
    if(value===null)return null
    const parts=value.split('/'),time=v=>{if(v===''||v==='..')return null;check(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/i.test(v)&&Number.isFinite(Date.parse(v)),'Paramètre « datetime » invalide.');return Date.parse(v)}
    check(parts.length<=2&&value,'Paramètre « datetime » invalide.')
    if(parts.length===1){const t=time(value);check(t!==null,'Paramètre « datetime » invalide.');return [t,t]}
    const [a,b]=parts.map(time);check(a!==null||b!==null,'Paramètre « datetime » invalide.');check(a===null||b===null||a<=b,'Paramètre « datetime » invalide.');return [a??-Infinity,b??Infinity]
  }
  function items(id,def,query,base){
    params(query,['limit','bbox','datetime','crs','bbox-crs','after'])
    const whole=(name,fallback,min)=>{const v=query.get(name);if(v===null)return fallback;check(/^\d{1,15}$/.test(v)&&+v>=min,'Paramètre « '+name+' » invalide.');return +v}
    const limit=Math.min(MAX,whole('limit',100,1)),after=Number(/^-?\d{1,15}$/.test(query.get('after')??'0')?query.get('after')??0:check(false,'Paramètre « after » invalide.')),crs=crsOf(query.get('crs'),'crs'),boxCrs=crsOf(query.get('bbox-crs'),'bbox-crs'),when=interval(query.get('datetime'))
    let box=null
    if(query.get('bbox')!==null){
      const n=query.get('bbox').split(',').map(v=>v.trim()===''?NaN:Number(v));check([4,6].includes(n.length)&&n.every(Number.isFinite),'Paramètre « bbox » invalide : quatre ou six nombres.')
      box=n.length===6?[n[0],n[1],n[3],n[4]]:n;check(box[1]<=box[3]&&(boxCrs===CRS84||box[0]<=box[2]),'Paramètre « bbox » invalide : ordre des coins.')
    }
    // Une emprise qui passe l’antiméridien est lue en deux morceaux.
    const boxes=!box?null:box[0]<=box[2]?[box]:[[box[0],box[1],180,box[3]],[-180,box[1],box[2],box[3]]]
    const {c,items:all}=rows(def)
    const found=all.filter(i=>(!boxes||i.pts&&boxes.some(b=>touches(project(i.pts,boxCrs),def.type,b)))&&(!when||Date.parse(i.record.updatedAt)>=when[0]&&Date.parse(i.record.updatedAt)<=when[1]))
    // Les objets sans tracé viennent en dernier (curseur négatif) : QGIS reconnaît la couche à ses premiers objets.
    const drawn=found.filter(i=>i.pts),bare=found.filter(i=>!i.pts),rest=after<0?bare.filter(i=>i.record.id>-after):[...drawn.filter(i=>i.record.id>after),...bare],page=rest.slice(0,limit),last=page.at(-1),url=base+'/collections/'+id+'/items',link=more=>{const q=new URLSearchParams(query);for(const [k,v] of Object.entries(more))q.set(k,v);const s=q.toString();return url+(s?'?'+s:'')}
    return {type:'FeatureCollection',timeStamp:new Date().toISOString(),numberMatched:found.length,numberReturned:page.length,features:page.map(i=>feature(def,c,i,crs)),
      links:[{href:link({}),rel:'self',type:'application/geo+json'},{href:base+'/collections/'+id,rel:'collection',type:'application/json'},...(rest.length>limit?[{href:link({after:last.pts?last.record.id:-last.record.id}),rel:'next',type:'application/geo+json'}]:[])]}
  }
  const find=(def,fid)=>{const {c,items}=rows(def),hit=/^\d{1,15}$/.test(fid)&&items.find(i=>i.record.id===+fid);check(hit,'Objet introuvable.',404);return {c,hit}}
  const same=(a,b)=>(a??null)===(b??null)
  function input(def,data,headers,read=readGeometry){
    check(data?.type==='Feature'&&data.properties!==undefined&&(data.properties===null||typeof data.properties==='object'&&!Array.isArray(data.properties)),'Un objet GeoJSON « Feature » est attendu.')
    const sent=headers['content-crs'],crs=crsOf(sent?String(sent).trim().replace(/^<(.*)>$/,'$1'):null,'Content-Crs')
    const cols=new Map(fields(def).map(f=>[f.key,f])),raw={},p=data.properties||{}
    for(const [k,v] of Object.entries(p)){
      if(['version','modifie','id'].includes(k)||def.extra?.[k]||cols.get(k)?.calc)continue
      check(cols.has(k),'Champ inconnu : '+k.slice(0,40)+'.',422);raw[k]=v
    }
    let cells;try{cells=clean(def.sheet,raw)}catch(e){check(false,e.message,422)}
    return {cells,crs,version:has(p.version)?String(p.version):null,drawn:Object.hasOwn(data,'geometry'),pts:read(data.geometry,def.type,crs)}
  }
  function push(k,ops,token){
    const key=token===undefined?randomBytes(16).toString('hex'):token
    check(typeof key==='string'&&/^[a-zA-Z0-9-]{8,60}$/.test(key),'En-tête Idempotency-Key invalide (8 à 60 caractères).')
    return batch([ops].flat(),'ogc-'+k.id+'-'+key,robot(k))
  }
  function create(k,def,data,headers){
    const {cells,pts:parts,drawn}=input(def,data,headers,readParts),pts=parts[0],multi=parts.length>1,c=context(list('landRows'),new Date().toISOString().slice(0,10))
    check(pts||def.type==='Polygon'&&def.sheet==='parcelles'&&drawn,'Géométrie requise.',422)
    const token=headers['idempotency-key'],given=Object.fromEntries(Object.entries(cells).filter(([,v])=>v!==null)),label=def.sheet==='zones'?'nom':'designation'
    if(multi){
      const whole=['surface','levee','prix'].filter(f=>has(given[f]));check(!whole.length,'Contour en '+parts.length+' parties : retirez « '+whole.map(f=>sheets[def.sheet].columns.find(x=>x.key===f).label).join(' », « ')+' », valable pour l’ensemble et non pour chaque partie.',422)
      check(!has(given.ensemble),'« Contour en plusieurs parties » est rempli par le logiciel.',422)
      given.ensemble=String(given[label]||'Sans nom').slice(0,200)+' · '+(token?sha(k.id+'/'+token):randomBytes(4).toString('hex')).slice(0,8)
    }
    const ops=parts.map((p,i)=>{
      const shape=p?def.write(p,cells,c):{};if(has(cells.levee))delete shape.levee
      return {op:'add',sheet:def.sheet,cells:{...def.base,...given,...(multi&&given[label]?{[label]:String(given[label]).slice(0,230)+' ('+(i+1)+')'}:{}),...shape}}
    })
    const done=push(k,ops,token)
    if(!done.replay)for(const r of done.rows)db.prepare('INSERT OR REPLACE INTO ogc_writes VALUES(?,?,?,?)').run(k.id,r.id,'',version(r))
    return {row:done.rows[0],parts:done.rows.map(r=>r.id),changed:!done.replay}
  }
  function replace(k,def,fid,data,headers){
    const {c,hit:{record,flat,pts:old}}=find(def,fid),now=version(record),next=input(def,data,headers),tag=headers['if-match']
    if(tag!==undefined)check(String(tag).split(',').some(t=>t.trim()==='"'+now+'"'),'Cet objet a été modifié par '+record.editor+'. Rechargez la couche avant de recommencer.',412)
    else{
      const mine=db.prepare('SELECT next FROM ogc_writes WHERE key=? AND row=? AND base=?').get(k.id,record.id,next.version||'')?.next===now
      check(next.version||mine,'Version requise : gardez le champ « version » reçu ou envoyez l’en-tête If-Match.',428)
      check(next.version===now||mine,'Cet objet a été modifié par '+record.editor+'. Rechargez la couche avant de recommencer.',409)
    }
    // Un tracé inchangé garde ses décimales d’origine ; une géométrie absente n’efface jamais un contour.
    const moved=next.pts&&!sameShape(old,next.pts,def.type==='Polygon')
    check(next.pts||!old||!next.drawn,'Le tracé ne peut pas être effacé depuis ce logiciel.',422)
    const cells={...next.cells},shape=moved?def.write(next.pts,{...flat,...next.cells},c):{}
    if(Object.hasOwn(cells,'levee')&&!same(cells.levee,flat.levee))delete shape.levee
    const changed=Object.fromEntries(Object.entries({...cells,...shape}).filter(([key,v])=>!same(v,record.cells[key])))
    if(!Object.keys(changed).length)return {row:record,changed:false}
    const was=Object.fromEntries(Object.keys(changed).map(key=>[key,record.cells[key]??null]))
    const row=push(k,{op:'set',id:record.id,cells:changed,was},headers['idempotency-key']).rows[0],after=version(row)
    db.prepare('UPDATE ogc_writes SET next=? WHERE key=? AND row=? AND next=?').run(after,k.id,record.id,now)
    db.prepare('INSERT OR REPLACE INTO ogc_writes VALUES(?,?,?,?)').run(k.id,record.id,now,after)
    db.exec('DELETE FROM ogc_writes WHERE rowid NOT IN (SELECT rowid FROM ogc_writes ORDER BY rowid DESC LIMIT 20000)')
    return {row,changed:true}
  }
  // QGIS n’envoie pas de version avec une suppression. Un logiciel qui en connaît une est contrôlé.
  function remove(k,def,fid,headers){
    const {hit:{record}}=find(def,fid),tag=headers['if-match']
    if(tag!==undefined)check(String(tag).split(',').some(t=>t.trim()==='"'+version(record)+'"'),'Cet objet a été modifié par '+record.editor+'. Rechargez la couche avant de recommencer.',412)
    push(k,{op:'del',id:record.id},headers['idempotency-key'])
    db.prepare('DELETE FROM ogc_writes WHERE row=?').run(record.id)
  }
  // Réponse prête à écrire : {status,headers,data,changed}. Les erreurs portent un statut HTTP.
  function handle({key:k,method,path,query,headers={},data,base}){
    const [root,id,leaf,fid,...more]=path,json=(data,extra={})=>({status:200,headers:{'Content-Type':'application/json; charset=utf-8',...extra},data})
    const geojson=(data,crs,extra={})=>({status:200,headers:{'Content-Type':'application/geo+json; charset=utf-8','Content-Crs':'<'+crs+'>',...extra},data})
    check(!more.length,'Ressource introuvable.',404)
    const def=root==='collections'&&id&&Object.hasOwn(COLLECTIONS,id)?COLLECTIONS[id]:null
    if(root==='collections'&&id)check(def&&k.scope.includes(def.sheet),'Couche introuvable ou non autorisée pour cette clé.',404)
    const verbs=leaf==='items'&&writable(k,def||{})?fid?['GET','PUT',...(removable(k,def)?['DELETE']:[])]:['GET','POST']:['GET']
    const allow={Allow:[...verbs,'OPTIONS'].join(', ')}
    if(method==='OPTIONS')return {status:204,headers:allow}
    if(!verbs.includes(method))throw Object.assign(Error(leaf==='items'&&fid&&method==='DELETE'&&!k.removable?'Suppression non autorisée pour cette clé.':leaf==='items'&&['POST','PUT','PATCH'].includes(method)&&!k.writable?'Clé en lecture seule.':'Méthode non autorisée.'),{status:leaf==='items'&&!k.writable&&['POST','PUT','PATCH'].includes(method)?403:405,headers:allow})
    if(!root){
      params(query,[])
      return json({title:'LOGIS PRO AFRICA · couches foncières',description:'Parcelles, zones et bornes du cabinet. Registre interne : aucun tracé ne vaut bornage officiel.',links:[['','self','application/json','Accueil'],['/api','service-desc','application/vnd.oai.openapi+json;version=3.0','Description'],['/conformance','conformance','application/json','Conformité'],['/collections','data','application/json','Couches']].map(([p,rel,type,title])=>({href:base+p,rel,type,title}))})
    }
    if(!id&&root==='api'){params(query,[]);return json(openapi(k,base),{'Content-Type':'application/vnd.oai.openapi+json;version=3.0'})}
    if(!id&&root==='conformance'){params(query,[]);return json({conformsTo:CONFORMS})}
    if(!id&&root==='collections'){params(query,[]);return json({links:[{href:base+'/collections',rel:'self',type:'application/json'}],crs:CRS,collections:allowed(k).map(n=>describe(n,base))})}
    check(def,'Ressource introuvable.',404)
    if(!leaf){params(query,[]);return json(describe(id,base))}
    if(leaf==='schema'&&!fid){params(query,[]);return json(schema(def,id,base),{'Content-Type':'application/schema+json'})}
    check(leaf==='items','Ressource introuvable.',404)
    const url=base+'/collections/'+id+'/items'
    if(method==='GET'&&!fid)return geojson(items(id,def,query,base),crsOf(query.get('crs'),'crs'))
    if(method==='GET'){
      params(query,['crs']);const crs=crsOf(query.get('crs'),'crs'),{c,hit}=find(def,fid)
      return geojson({...feature(def,c,hit,crs),links:[{href:url+'/'+fid,rel:'self',type:'application/geo+json'},{href:base+'/collections/'+id,rel:'collection',type:'application/json'}]},crs,{ETag:'"'+version(hit.record)+'"'})
    }
    if(method==='DELETE'){params(query,[]);remove(k,def,fid,headers);return {status:204,headers:{},changed:true}}
    const {row,parts,changed}=method==='POST'?create(k,def,data,headers):replace(k,def,fid,data,headers),tag={ETag:'"'+version(row)+'"'}
    const {c,items:all}=rows(def),hit=all.find(i=>i.record.id===row.id)
    // La réponse décrit la première partie et cite les autres fiches créées avec elle.
    return {...geojson(hit?{...feature(def,c,hit,CRS84),...(parts?.length>1?{parties:parts}:{})}:null,CRS84,{...tag,...(method==='POST'?{Location:url+'/'+row.id}:{})}),status:method==='POST'?201:200,changed}
  }
  return {handle,version}
}
