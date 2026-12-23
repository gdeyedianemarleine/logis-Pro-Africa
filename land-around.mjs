// Bâtiments et voies autour d’un terrain · lecture partielle (requêtes Range) des fichiers GeoParquet publics d’Overture Maps.
// Seuls des blocs couvrant plusieurs kilomètres sont demandés : la position du terrain ne quitte pas ce serveur.
import {zstdDecompressSync} from 'node:zlib'
import {parquetReadObjects} from 'hyparquet'
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-ref.js'

const HOST='https://overturemaps-us-west-2.s3.amazonaws.com/'
const {box:bounds,inPoly,toLine}=globalThis.landRef
export const LIMITS={radius:2000,buildings:500,bytes:60*1024*1024,time:22000,outlines:400,roads:300}
const fail=(message,status=502)=>{throw Object.assign(Error(message),{status})}
export const compressors={ZSTD:input=>new Uint8Array(zstdDecompressSync(input))}

// Géométrie WKB petit-boutiste, telle que publiée par Overture : point, ligne, surface et leurs multiples.
export function wkb(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let at=0
  const u32=()=>{const n=v.getUint32(at,true);at+=4;return n}
  const pts=n=>Array.from({length:n},()=>{const p=[v.getFloat64(at,true),v.getFloat64(at+8,true)];at+=16;return p})
  function one(){
    if(v.getUint8(at++)!==1)throw Error('WKB gros-boutiste non pris en charge.')
    const type=u32()
    if(type===1)return [{forme:0,rings:[pts(1)]}]
    if(type===2)return [{forme:1,rings:[pts(u32())]}]
    if(type===3)return [{forme:2,rings:Array.from({length:u32()},()=>pts(u32()))}]
    if(type>=4&&type<=7)return Array.from({length:u32()},one).flat()
    throw Error('Géométrie WKB inconnue '+type)
  }
  return one()
}

// Lit une plage d’octets sur le seul hôte prévu. Le chemin vient de l’index préparé, jamais de la requête.
function remote(key,size,budget){
  return {byteLength:size,async slice(start,end=size){
    budget.bytes+=end-start;budget.requests++
    if(budget.bytes>LIMITS.bytes)fail('Zone trop dense pour une lecture en direct. Réduisez le rayon.',413)
    let res
    try{res=await budget.fetch(HOST+key,{headers:{Range:`bytes=${start}-${end-1}`},signal:budget.signal,redirect:'error'})}
    catch(e){fail(e.name==='TimeoutError'||e.name==='AbortError'?'Overture Maps ne répond pas assez vite. Réessayez.':'Overture Maps est injoignable depuis ce serveur.',504)}
    if([403,404].includes(res.status))fail('La version '+budget.release+' n’est plus publiée par Overture Maps. L’index doit être régénéré avec scripts/referentiels-ci.mjs.',410)
    if(res.status!==206)fail('Réponse inattendue d’Overture Maps ('+res.status+').')
    const data=await res.arrayBuffer()
    if(data.byteLength!==end-start)fail('Lecture incomplète des données Overture Maps.')
    return data
  }}
}
// Reconstruit les seules métadonnées utiles à partir de l’index compact.
async function readGroup(theme,[file,,rows,chunks],budget){
  const [key,size]=theme.files[file],num=BigInt
  const metadata={version:2,metadata_length:0,num_rows:num(rows),schema:theme.schema,row_groups:[{num_rows:num(rows),total_byte_size:num(0),
    columns:theme.columns.map(([path,type,encodings],i)=>{const [offset,dict,bytes,values]=chunks[i];return {file_offset:num(0),meta_data:{type,encodings,path_in_schema:path.split('.'),codec:'ZSTD',num_values:num(values),total_uncompressed_size:num(0),total_compressed_size:num(bytes),data_page_offset:num(offset),...(dict?{dictionary_page_offset:num(dict)}:{})}}})}]}
  return parquetReadObjects({file:remote(key,size,budget),metadata,compressors,utf8:false})
}
// Index compact d’un thème, établi à la préparation : schéma réduit aux colonnes lues et position des blocs utiles.
const PATHS={building:['id','geometry','class','names.primary','bbox.xmin','bbox.xmax','bbox.ymin','bbox.ymax'],
  segment:['id','geometry','subtype','class','names.primary','road_surface.list.element.value','bbox.xmin','bbox.xmax','bbox.ymin','bbox.ymax']}
export function compact(type,list){
  const paths=PATHS[type],schema=[],files=[...new Map(list.map(x=>[x.f[0],x.f])).values()],full=list[0].metadata.schema
  const at=(g,path)=>g.columns.find(c=>c.meta_data.path_in_schema.join('.')===path)?.meta_data
  let i=0
  // La géométrie reste en octets bruts, décodés seulement pour les objets proches.
  const walk=prefix=>{
    const e=full[i++],path=prefix===null?[]:[...prefix,e.name],id=path.join('.'),slot=schema.length,n=e.num_children||0
    if(!n){
      if(!paths.includes(id))return false
      const {logical_type,converted_type,...rest}=e
      schema.push(id==='geometry'?rest:{...rest,...(logical_type?{logical_type}:{}),...(converted_type?{converted_type}:{})});return true
    }
    schema.push({...e,num_children:0});let kept=0
    for(let c=0;c<n;c++)if(walk(path))kept++
    if(!kept&&prefix!==null){schema.length=slot;return false}
    schema[slot].num_children=kept;return true
  }
  walk(null)
  const order=list[0].g.columns.map(c=>c.meta_data.path_in_schema.join('.')).filter(p=>paths.includes(p))
  if(order.length!==paths.length)throw Error('Colonnes modifiées dans la source '+type+' : '+order)
  if(list.some(x=>order.some(p=>at(x.g,p).codec!=='ZSTD')))throw Error('Compression inattendue')
  return {files,schema,columns:order.map(p=>{const c=at(list[0].g,p);return [p,c.type,c.encodings]}),
    groups:list.map(x=>[files.findIndex(f=>f[0]===x.f[0]),x.b.map((n,i)=>(i<2?Math.floor:Math.ceil)(n*1e4)/1e4),Number(x.g.num_rows),order.map(p=>{const c=at(x.g,p);return [c.data_page_offset,c.dictionary_page_offset||0,c.total_compressed_size,c.num_values].map(Number)})])}
}
const touches=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1]
async function find(theme,lon,lat,radius,budget){
  const dx=radius/(111320*Math.cos(lat*Math.PI/180)),dy=radius/110600,zone=[lon-dx,lat-dy,lon+dx,lat+dy]
  const lists=await Promise.all(theme.groups.filter(g=>touches(g[1],zone)).map(async g=>{
    const out=[]
    for(const r of await readGroup(theme,g,budget)){
      const b=r.bbox
      if(!touches([b.xmin,b.ymin,b.xmax,b.ymax],zone))continue
      for(const {forme,rings} of wkb(r.geometry)){
        const d=forme===2&&inPoly([lon,lat],rings)?0:Math.min(...rings.map(p=>toLine([lon,lat],p)))
        if(d<=radius)out.push({r,d,pts:rings[0]})
      }
    }
    return out
  }))
  return lists.flat().sort((a,b)=>a.d-b.d)
}
const near=n=>Math.round(n*1e6)/1e6
const line=pts=>pts.map(p=>[near(p[0]),near(p[1])])
export const PAVED=['paved','paving_stones','asphalt','concrete']
const NATURAL=['unpaved','dirt','gravel']

export function landAround(index,{fetch:get=(...a)=>globalThis.fetch(...a)}={}){
  const cache=new Map()
  return async function around({lon,lat,radius=1000}){
    if(![lon,lat].every(Number.isFinite)||lon<-8.7||lon>-2.4||lat<4.1||lat>10.8)fail('Position en dehors de la Côte d’Ivoire.',422)
    if(!Number.isFinite(radius)||radius<100||radius>LIMITS.radius)fail('Rayon entre 100 et '+LIMITS.radius+' mètres.',422)
    const key=[lon.toFixed(5),lat.toFixed(5),radius].join()
    if(cache.has(key))return {...cache.get(key),memoire:true}
    const start=Date.now(),budget={bytes:0,requests:0,fetch:get,release:index.release,signal:AbortSignal.timeout(LIMITS.time)},reach=Math.min(radius,LIMITS.buildings)
    let buildings,roads
    try{[buildings,roads]=await Promise.all([find(index.themes.building,lon,lat,reach,budget),find(index.themes.segment,lon,lat,radius,budget)])}
    catch(e){if(e.status)throw e;console.error('Overture',e.message);fail('Données Overture Maps illisibles.')}
    const surface=r=>{const s=(r.road_surface||[]).map(x=>x.value).filter(Boolean);return s.length?s.every(x=>PAVED.includes(x))?'Revêtue':s.every(x=>NATURAL.includes(x))?'Non revêtue':s.some(x=>PAVED.includes(x))?'Revêtue en partie':'':''}
    const way=x=>({id:x.r.id,nom:x.r.names?.primary||'',sorte:x.r.subtype,classe:x.r.class||'',surface:surface(x.r),d:Math.round(x.d*10)/10,pts:line(x.pts)})
    // La plus proche voie de chaque classe est toujours transmise, même au-delà des plus proches.
    const kept=new Set(roads.slice(0,LIMITS.roads)),seen=new Set()
    for(const x of roads)for(const k of ['c:'+x.r.class,'s:'+surface(x.r)])if(!seen.has(k)){seen.add(k);kept.add(x)}
    const out={version:index.release,date:index.date,rayon:radius,rayonBatiments:reach,
      batiments:{total:buildings.length,paliers:[50,100,250,500].filter(n=>n<=reach).map(n=>[n,buildings.filter(x=>x.d<=n).length]),proches:buildings.slice(0,LIMITS.outlines).map(x=>({nom:x.r.names?.primary||'',classe:x.r.class||'',d:Math.round(x.d*10)/10,pts:line(x.pts)}))},
      voies:{total:roads.length,proches:[...kept].map(way)},
      mesure:{ms:Date.now()-start,octets:budget.bytes,requetes:budget.requests}}
    if(cache.size>=40)cache.delete(cache.keys().next().value)
    cache.set(key,out)
    return out
  }
}
