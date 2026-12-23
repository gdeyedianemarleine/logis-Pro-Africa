// Relief et imagerie satellite réels · lecture partielle de fichiers « Cloud Optimized GeoTIFF » publics.
// Hôtes fixes, HTTPS, tailles et durées bornées. Le serveur demande des carreaux entiers de 10 km ou plus :
// ni le nom, ni le contour, ni la position exacte de la parcelle ne sortent de l’application.
import {inflate} from 'node:zlib'
import {promisify} from 'node:util'
import './public/land-core.js'
import './public/land-earth.js'

const unzip=promisify(inflate)
const SKY='https://sentinel-cogs.s3.us-west-2.amazonaws.com',GROUND='https://copernicus-dem-30m.s3.amazonaws.com'
const HOSTS=new Set([SKY,GROUND].map(u=>new URL(u).host))
const FIRST=2017,HEAD=16384,TILE_MAX=8<<20,CALL=12000,TURN=20000
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status})}
const {toUtm,fromUtm,zoneOf}=globalThis.landCore

// --- Mémoire bornée en octets · les entrées les plus anciennes partent d’abord -------------------------
function memory(limit){
  const map=new Map();let size=0
  return {
    get(key){const e=map.get(key);if(!e)return;if(e.until<Date.now()){map.delete(key);size-=e.size;return}map.delete(key);map.set(key,e);return e.value},
    set(key,value,bytes,life=864e5){
      if(bytes>limit/4)return value
      const old=map.get(key);if(old){size-=old.size;map.delete(key)}
      map.set(key,{value,size:bytes,until:Date.now()+life});size+=bytes
      for(const [k,e] of map){if(size<=limit)break;map.delete(k);size-=e.size}
      return value
    },
    get bytes(){return size}
  }
}

// --- Lecteur TIFF · en-tête, puis carreaux utiles seulement ----------------------------------------------
const WIDTH={1:1,2:1,3:2,4:4,5:8,6:1,7:1,8:2,9:4,10:8,11:4,12:8}
export function header(buf){
  const le=buf.toString('latin1',0,2)==='II'
  if(!le&&buf.toString('latin1',0,2)!=='MM')fail('Fichier image inattendu.',502)
  const u16=o=>le?buf.readUInt16LE(o):buf.readUInt16BE(o),u32=o=>le?buf.readUInt32LE(o):buf.readUInt32BE(o),f64=o=>le?buf.readDoubleLE(o):buf.readDoubleBE(o)
  if(u16(2)!==42)fail('Format TIFF non pris en charge.',502)
  const levels=[]
  try{
    for(let at=u32(4);at&&levels.length<12;){
      const n=u16(at),tags={}
      for(let i=0,p=at+2;i<n;i++,p+=12){
        const type=u16(p+2),count=u32(p+4),size=(WIDTH[type]||1)*count,o=size<=4?p+8:u32(p+8)
        if(![256,257,258,259,277,284,317,322,323,324,325,339,33550,33922,34735].includes(u16(p)))continue
        tags[u16(p)]=Array.from({length:count},(_,k)=>type===3?u16(o+k*2):type===4?u32(o+k*4):type===12?f64(o+k*8):buf[o+k])
      }
      const one=(k,d)=>tags[k]?.[0]??d
      levels.push({width:one(256),height:one(257),bits:one(258,1),compression:one(259,1),bands:one(277,1),planar:one(284,1),predictor:one(317,1),tw:one(322),th:one(323),at:tags[324],len:tags[325],format:one(339,1),scale:tags[33550],tie:tags[33922],keys:tags[34735]})
      at=u32(at+2+n*12)
    }
  }catch(e){if(e.status)throw e;if(!levels.length||!(e instanceof RangeError))fail('En-tête d’image incomplet.',502)}
  const g=levels[0]
  if(!g?.tw||!g.at||!g.scale||!g.tie)fail('Image non découpée en carreaux.',502)
  // Clé 1025 = 2 : le point d’appui désigne le centre du premier pixel, sinon son coin nord-ouest.
  const key=k=>{for(let i=4;i<(g.keys?.length||0);i+=4)if(g.keys[i]===k)return g.keys[i+3]}
  const centre=key(1025)===2,x0=g.tie[3]-g.tie[0]*g.scale[0]-(centre?g.scale[0]/2:0),y0=g.tie[4]+g.tie[1]*g.scale[1]+(centre?g.scale[1]/2:0)
  return {le,epsg:key(3072)||key(2048),x0,y0,levels:levels.map(l=>({...l,dx:g.scale[0]*g.width/l.width,dy:g.scale[1]*g.height/l.height}))}
}
// Décompression et prédicteurs 2 (différence entre pixels) et 3 (octets de nombres réels séparés).
export async function decode(raw,l,le=true){
  const step=l.bits/8*l.bands,size=l.tw*l.th*step
  if(l.compression!==8&&l.compression!==32946||l.planar!==1||![8,16,32].includes(l.bits))fail('Compression d’image non prise en charge.',502)
  let b;try{b=await unzip(raw,{maxOutputLength:size})}catch{fail('Carreau d’image illisible.',502)}
  if(b.length!==size)fail('Carreau d’image incomplet.',502)
  const row=l.tw*step
  if(l.predictor===3){
    const out=Buffer.allocUnsafe(size),n=l.tw*l.bands,w=l.bits/8
    for(let y=0;y<l.th;y++){
      const o=y*row
      for(let i=l.bands;i<row;i++)b[o+i]=b[o+i]+b[o+i-l.bands]&255
      for(let i=0;i<n;i++)for(let k=0;k<w;k++)out[o+i*w+k]=b[o+(w-1-k)*n+i]
    }
    b=out;le=true
  }else if(l.predictor===2){
    if(l.bits===8)for(let y=0;y<l.th;y++)for(let i=y*row+l.bands;i<(y+1)*row;i++)b[i]=b[i]+b[i-l.bands]&255
    else if(l.bits===16)for(let y=0;y<l.th;y++)for(let i=y*row+l.bands*2;i<(y+1)*row;i+=2){const p=i-l.bands*2;if(le)b.writeUInt16LE(b.readUInt16LE(i)+b.readUInt16LE(p)&65535,i);else b.writeUInt16BE(b.readUInt16BE(i)+b.readUInt16BE(p)&65535,i)}
    else fail('Prédicteur non pris en charge.',502)
  }else if(l.predictor!==1)fail('Prédicteur non pris en charge.',502)
  if(!le&&l.bits===16)b.swap16();if(!le&&l.bits===32)b.swap32()
  const Kind=l.format===3?Float32Array:l.bits===8?Uint8Array:l.bits===16?Uint16Array:Uint32Array
  return new Kind(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))
}

// --- Grille Sentinel-2 · carrés de 100 km du système MGRS ---------------------------------------------------
const ROWS='ABCDEFGHJKLMNPQRSTUV',COLS=['STUVWXYZ','ABCDEFGH','JKLMNPQR']
export function squares(x,y,half,zone){
  const out=[]
  // Chaque image déborde de 9,8 km à l’est et au sud de son carré : la voisine de l’ouest ou du nord convient parfois mieux.
  for(const [i,j] of [[0,0],[-1,0],[0,1],[-1,1]]){
    const e=Math.floor(x/1e5)+i,n=Math.floor(y/1e5)+j,left=e*1e5-40,top=(n+1)*1e5
    if(e<1||e>8||n<0)continue
    if(x-half>=left&&x+half<=left+109800&&y+half<=top&&y-half>=top-109800)out.push({zone,square:COLS[zone%3][e-1]+ROWS[(n+(zone%2?0:5))%20],lat:y/110600})
  }
  return out
}
const SCENE=/^(S2[A-D])_(29|30)([NP])([A-Z]{2})_(\d{4})(\d{2})(\d{2})_(\d{1,2})_L2A$/
export function scenePath(id){
  const m=SCENE.exec(String(id||''));if(!m)fail('Image inconnue.')
  return `sentinel-s2-l2a-cogs/${m[2]}/${m[3]}/${m[4]}/${m[5]}/${+m[6]}/${id}/`
}
const dayOf=id=>{const m=SCENE.exec(id);return m[5]+'-'+m[6]+'-'+m[7]}

export function landEarth({fetch:get=(...a)=>globalThis.fetch(...a),now=()=>new Date(),limit=48<<20}={}){
  const cache=memory(limit),running=new Map(),usage=new Map()
  let free=12;const line=[]
  const slot=async work=>{if(free>0)free--;else await new Promise(ok=>line.push(ok));try{return await work()}finally{const next=line.shift();if(next)next();else free++}}
  // Une même lecture demandée deux fois en même temps ne part qu’une fois.
  const once=(key,work)=>{const seen=cache.get(key);if(seen!==undefined)return Promise.resolve(seen);if(!running.has(key))running.set(key,work().finally(()=>running.delete(key)));return running.get(key)}
  async function call(url,max,range,until){
    const u=new URL(url);if(u.protocol!=='https:'||!HOSTS.has(u.host))fail('Source non autorisée.',500)
    return slot(async()=>{
      const left=Math.min(CALL,until-Date.now());if(left<=0)fail('La source met trop de temps à répondre. Réessayez.',504)
      let res
      try{
        res=await get(url,{redirect:'error',signal:AbortSignal.timeout(left),headers:{...(range?{Range:`bytes=${range[0]}-${range[1]}`}:{}),'User-Agent':'land-earth/1'}})
        if(res.status===404||res.status===403){await res.body?.cancel?.();return null}
        if(res.status!==(range?206:200)){await res.body?.cancel?.();throw Error('HTTP '+res.status)}
        const parts=[];let size=0
        for await(const part of res.body){size+=part.length;if(size>max)throw Error('taille');parts.push(part)}
        return Buffer.concat(parts)
      }catch(e){if(e.status)throw e;fail('La source d’images '+u.host+' ne répond pas. Réessayez plus tard.',502)}
    })
  }
  const open=(url,until)=>once('h '+url,async()=>{const raw=await call(url,HEAD,[0,HEAD-1],until);return cache.set('h '+url,raw?header(raw):null,raw?6000:200,raw?864e5:36e5)})
  const block=(url,l,i,until)=>once('b '+url+' '+l.width+' '+i,async()=>{
    const size=l.len[i];if(!size)return null
    if(size>TILE_MAX)fail('Carreau d’image trop volumineux.',502)
    const raw=await call(url,size,[l.at[i],l.at[i]+size-1],until)
    if(raw?.length!==size)fail('Carreau d’image incomplet.',502)
    return cache.set('b '+url+' '+l.width+' '+i,raw,size)
  })
  // Fenêtre de pixels [c0, c0+w) × [r0, r0+h) du niveau demandé. Hors image ou carreau absent : fill.
  async function cut(url,at,until,fill=0){
    const g=await open(url,until);if(!g)return null
    const {level=0,c0,r0,w,h}=at(g),l=g.levels[level]
    if(!l?.at)fail('Aperçu d’image absent.',502)
    const key=['w',url,level,c0,r0,w,h].join(' ')
    return once(key,async()=>{
      const across=Math.ceil(l.width/l.tw),Kind=l.format===3?Float32Array:l.bits===8?Uint8Array:Uint16Array,data=new Kind(w*h*l.bands).fill(fill),jobs=[]
      for(let ty=Math.max(0,Math.floor(r0/l.th));ty*l.th<Math.min(l.height,r0+h);ty++)for(let tx=Math.max(0,Math.floor(c0/l.tw));tx*l.tw<Math.min(l.width,c0+w);tx++)jobs.push((async()=>{
        const raw=await block(url,l,ty*across+tx,until);if(!raw)return
        const t=await decode(raw,l,g.le),a=Math.max(c0,tx*l.tw),b=Math.min(c0+w,(tx+1)*l.tw,l.width)
        for(let y=Math.max(r0,ty*l.th);y<Math.min(r0+h,(ty+1)*l.th,l.height);y++){const s=((y-ty*l.th)*l.tw+a-tx*l.tw)*l.bands;data.set(t.subarray(s,s+(b-a)*l.bands),((y-r0)*w+a-c0)*l.bands)}
      })())
      if(jobs.length>4)fail('Zone trop étendue.')
      await Promise.all(jobs)
      return cache.set(key,{w,h,bands:l.bands,x0:g.x0+c0*l.dx,y0:g.y0-r0*l.dy,dx:l.dx,dy:l.dy,epsg:g.epsg,data},data.byteLength+300)
    })
  }

  // --- Quota · par agence, en plus de la limite par adresse posée par le serveur ---------------------------------
  function spend(who,cost){
    const t=Date.now(),list=(usage.get(who)||[]).filter(x=>x[0]>t-36e5)
    if(list.reduce((n,x)=>n+x[1],0)+cost>600)fail('Limite horaire de lecture d’images atteinte pour votre agence. Réessayez dans une heure.',429)
    list.push([t,cost]);usage.set(who,list);if(usage.size>2000)usage.delete(usage.keys().next().value)
  }
  function place(q,sizes){
    const lat=Number(q.get('lat')),lon=Number(q.get('lon')),size=Number(q.get('size'))
    if(!q.get('lat')||!q.get('lon')||!(lat>=4&&lat<=11&&lon>=-9&&lon<=-2))fail('Position hors de Côte d’Ivoire.')
    if(!sizes.includes(size))fail('Étendue non prévue.')
    const zone=Math.min(30,zoneOf(lon)),[x,y]=toUtm(lon,lat,zone)
    // Grille de 20 m, commune à toutes les bandes : les images de deux dates se superposent au pixel près.
    return {lat,lon,zone,size,x:Math.round(x/20)*20,y:Math.round(y/20)*20}
  }
  const window=(p,id)=>g=>{
    if(g.epsg!==32600+p.zone)fail('Projection d’image inattendue.',502)
    const level=p.size>2560&&g.levels[0].dx===10?1:0,l=g.levels[level],half=p.size/2,w=Math.round(p.size/l.dx)
    return {level,c0:Math.round((p.x-half-g.x0)/l.dx),r0:Math.round((g.y0-p.y-half)/l.dy),w,h:w}
  }
  const pack=c=>({w:c.w,h:c.h,bands:c.bands,x0:c.x0,y0:c.y0,dx:c.dx,dy:c.dy,type:c.data instanceof Uint8Array?'u8':c.data instanceof Uint16Array?'u16':'f32',data:Buffer.from(c.data.buffer,c.data.byteOffset,c.data.byteLength).toString('base64')})

  // --- Catalogue · liste réelle des prises de vue d’une année ---------------------------------------------------------
  async function month(sq,band,year,m,until){
    const today=now(),old=year*12+m<today.getUTCFullYear()*12+today.getUTCMonth(),prefix=`sentinel-s2-l2a-cogs/${sq.zone}/${band}/${sq.square}/${year}/${m}/`
    return once('l '+prefix,async()=>{
      const raw=await call(`${SKY}/?list-type=2&delimiter=/&max-keys=400&prefix=${encodeURIComponent(prefix)}`,1<<20,null,until)
      if(!raw)fail('Le catalogue d’images ne répond pas. Réessayez plus tard.',502)
      const ids=[...raw.toString().matchAll(/<Prefix>[^<]*\/([^/<]+)\/<\/Prefix>/g)].map(x=>x[1]).filter(id=>SCENE.test(id))
      return cache.set('l '+prefix,ids,ids.length*30+100,old?864e5:18e5)
    })
  }
  async function year(p,y,until){
    const today=now(),last=y===today.getUTCFullYear()?today.getUTCMonth()+1:12,months=Array.from({length:last},(_,i)=>i+1)
    // Le carré retenu contient la plus grande étendue : toutes les vues d’une parcelle viennent des mêmes fichiers.
    for(const sq of squares(p.x,p.y,2560,p.zone))for(const band of sq.lat>7.2?['P','N']:['N']){
      const ids=(await Promise.all(months.map(m=>month(sq,band,y,m,until)))).flat()
      if(ids.length)return ids.sort((a,b)=>dayOf(b).localeCompare(dayOf(a))||a.localeCompare(b))
    }
    return []
  }
  const classes=async(p,id,until)=>{const c=await cut(SKY+'/'+scenePath(id)+'SCL.tif',window(p),until);return c?{id,date:dayOf(id),scl:pack(c)}:{id,date:dayOf(id),scl:null}}
  const yearOf=q=>{const y=Number(q.get('year'));if(!Number.isInteger(y)||y<FIRST||y>now().getUTCFullYear())fail('Année attendue entre '+FIRST+' et '+now().getUTCFullYear()+'.');return y}
  const SMALL=[320,640,1280]

  // Dates de l’année et classes de nuages autour de la parcelle. Reprise possible si le temps manque.
  async function dates(q,who){
    const p=place(q,SMALL),y=yearOf(q),until=Date.now()+TURN;spend(who,8)
    const ids=await year(p,y,until),from=q.get('after')?ids.indexOf(q.get('after'))+1:0,scenes=[]
    let next=null
    for(let i=from;i<ids.length;i+=12){
      if(i>from&&until-Date.now()<7000){next=ids[i-1];break}
      scenes.push(...await Promise.all(ids.slice(i,i+12).map(id=>classes(p,id,until))))
    }
    return {year:y,total:ids.length,scenes,next,zone:p.zone}
  }
  // Une image dégagée dans l’année, au plus près d’un jour donné pour comparer des saisons semblables.
  async function clear(q,who){
    const p=place(q,SMALL),y=yearOf(q),until=Date.now()+TURN;spend(who,10)
    const near=/^(\d{2})-(\d{2})$/.exec(q.get('near')||'01-15');if(!near)fail('Jour attendu au format MM-JJ.')
    const day=(m,d)=>(m-1)*30.4+ +d,goal=day(near[1],near[2]),gap=id=>{const s=dayOf(id),d=Math.abs(day(s.slice(5,7),s.slice(8))-goal);return Math.min(d,365-d)}
    const ids=(await year(p,y,until)).sort((a,b)=>gap(a)-gap(b));let best=null,read=0,seen=0
    const wide={...p,size:640}
    for(let i=0;i<ids.length&&until-Date.now()>5000;i+=8){
      for(const s of await Promise.all(ids.slice(i,i+8).map(id=>classes(p,id,until)))){
        read++;if(!s.scl)continue
        const b=Buffer.from(s.scl.data,'base64');let bad=0
        for(const v of b)if(v<2||v===3||v>7&&v<11)bad++
        s.bad=bad/b.length;s.score=9+s.bad
        // La source déclare la zone dégagée : le contrôler sur l’image avant de la proposer, douze essais au plus.
        if(s.bad<=.02&&seen<12&&until-Date.now()>3000){seen++;const c=await cut(SKY+'/'+scenePath(s.id)+'TCI.tif',window(wide),until);if(c){s.sharp=globalThis.landEarth.sharp(c);s.score=s.sharp.score}}
        if(!best||s.score<best.score)best=s
        if(best.score<=1)break
      }
      if(best?.score<=1||seen>=12)break
    }
    return {year:y,total:ids.length,read,scene:best,zone:p.zone}
  }
  // Une prise de vue · couleurs, et bandes de mesure si demandées.
  async function scene(q,who){
    const p=place(q,[640,1280,2560,5120]),id=q.get('id'),path=SKY+'/'+scenePath(id),full=q.get('bands')==='1',until=Date.now()+TURN;spend(who,full?6:2)
    if(!squares(p.x,p.y,p.size/2,p.zone).some(s=>id.includes('_'+s.zone)&&id.includes(s.square+'_')))fail('Cette image ne couvre pas la zone demandée.')
    const names=full?['TCI','SCL','B04','B08','B11']:['TCI','SCL']
    const [meta,...cuts]=await Promise.all([once('m '+id,async()=>{
      const raw=await call(path+id+'.json',1<<18,null,until);if(!raw)fail('Fiche de l’image introuvable.',502)
      let v;try{v=JSON.parse(raw).properties}catch{fail('Fiche de l’image illisible.',502)}
      return cache.set('m '+id,{at:String(v.datetime||''),satellite:String(v.platform||''),baseline:String(v['s2:processing_baseline']||''),applied:v['earthsearch:boa_offset_applied']===true,product:String(v['s2:product_uri']||''),cloud:Number(v['eo:cloud_cover'])},500)
    }),...names.map(n=>cut(path+n+'.tif',window(p),until))])
    if(cuts.some(c=>!c))fail('Une bande de cette image est absente de la source.',502)
    // Depuis la version 04.00, les valeurs brutes portent un décalage de 1 000, déjà retiré par la source si elle le déclare.
    return {id,date:dayOf(id),...meta,offset:Number(meta.baseline)>=4&&!meta.applied?-1000:0,zone:p.zone,layers:Object.fromEntries(names.map((n,i)=>[n,pack(cuts[i])]))}
  }
  // Relief · grille mondiale au 1/3600 de degré, centres de pixels sur les secondes entières.
  async function relief(q,who){
    const p=place(q,[2000,4000,5800]),until=Date.now()+TURN;spend(who,4)
    const [lon,lat]=fromUtm(p.x,p.y,p.zone),ky=p.size/2/110574*3600,kx=p.size/2/(111320*Math.cos(lat*Math.PI/180))*3600
    const i0=Math.ceil(lon*3600-kx),i1=Math.floor(lon*3600+kx),j0=Math.ceil(lat*3600-ky),j1=Math.floor(lat*3600+ky),w=i1-i0+1,h=j1-j0+1
    const z=new Float32Array(w*h).fill(NaN),water=new Uint8Array(w*h),tiles=[],missing=[];let mask=true
    for(let a=Math.floor(i0/3600);a<=Math.floor(i1/3600);a++)for(let b=Math.ceil(j0/3600)-1;b<=Math.ceil(j1/3600)-1;b++)tiles.push([a,b])
    const two=(n,k)=>String(Math.abs(n)).padStart(k,'0')
    await Promise.all(tiles.map(async([a,b])=>{
      const name=`Copernicus_DSM_COG_10_N${two(b,2)}_00_${a<0?'W':'E'}${two(a,3)}_00_`,dir=`${GROUND}/${name}DEM/`
      const c0=Math.max(i0,a*3600),c1=Math.min(i1,a*3600+3599),t=Math.min(j1,(b+1)*3600),u=Math.max(j0,b*3600+1)
      const at=g=>{
        const l=g.levels[0];if(g.epsg!==4326||l.width!==3600||l.height!==3600||Math.abs(g.x0+l.dx/2-a)>1e-7||Math.abs(g.y0-l.dy/2-b-1)>1e-7)fail('Grille de relief inattendue.',502)
        return {c0:c0-a*3600,r0:(b+1)*3600-t,w:c1-c0+1,h:t-u+1}
      }
      const [ground,sea]=await Promise.all([cut(dir+name+'DEM.tif',at,until,NaN),cut(dir+'AUXFILES/'+name+'WBM.tif',at,until).catch(()=>null)])
      if(!ground){missing.push(name+'DEM');return}
      if(!sea)mask=false
      for(let r=0;r<ground.h;r++){const o=(j1-t+r)*w+c0-i0;z.set(ground.data.subarray(r*ground.w,(r+1)*ground.w),o);if(sea)water.set(sea.data.subarray(r*sea.w,(r+1)*sea.w),o)}
    }))
    if(missing.length===tiles.length)fail('Aucun relief publié ici : la zone est en mer ou absente de la source.',404)
    return {w,h,lon0:i0/3600,lat0:j1/3600,step:1/3600,zone:p.zone,size:p.size,missing,mask,z:Buffer.from(z.buffer).toString('base64'),water:Buffer.from(water).toString('base64')}
  }
  const acts={dates,clear,scene,relief}
  return {read:async(q,who)=>Object.hasOwn(acts,q.get('what'))?acts[q.get('what')](q,String(who)):fail('Demande inconnue.'),cut,get bytes(){return cache.bytes}}
}
