// Référentiels géographiques ouverts de Côte d’Ivoire · limites, lieux et milieu naturel préparés par scripts/referentiels-ci.mjs.
// Données communautaires ou publiées par des tiers : elles aident à vérifier, elles n’ont aucune valeur officielle.
;(()=>{
  const plain=v=>landSheets.plain(v)
  // --- Codage compact · un cent-millième de degré vaut environ un mètre ; le milieu utilise un pas de cinq mètres ---
  function encode(pts,scale=1e5){
    let out='',px=0,py=0
    const put=n=>{let v=n<0?~(n<<1):n<<1;while(v>=32){out+=String.fromCharCode((32|v&31)+63);v>>>=5}out+=String.fromCharCode(v+63)}
    for(const [lon,lat] of pts){const x=Math.round(lon*scale),y=Math.round(lat*scale);put(x-px);put(y-py);px=x;py=y}
    return out
  }
  function decode(text,scale=1e5){
    const out=[];let i=0,x=0,y=0
    const get=()=>{let r=0,s=0,b;do{b=text.charCodeAt(i++)-63;r|=(b&31)<<s;s+=5}while(b>=32);return r&1?~(r>>1):r>>1}
    while(i<text.length){x+=get();y+=get();out.push([x/scale,y/scale])}
    return out
  }

  // --- Géométrie en degrés, distances en mètres autour de la position ------------------------------------
  const box=pts=>pts.reduce((b,[x,y])=>[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x),Math.max(b[3],y)],[Infinity,Infinity,-Infinity,-Infinity])
  function within([x,y],ring){
    let hit=false
    for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit}
    return hit
  }
  const inPoly=(p,rings)=>within(p,rings[0])&&!rings.slice(1).some(r=>within(p,r))
  function toLine([x,y],pts){
    const kx=111320*Math.cos(y*Math.PI/180),ky=110600
    let best=Infinity,ax=(pts[0][0]-x)*kx,ay=(pts[0][1]-y)*ky
    if(pts.length===1)return Math.hypot(ax,ay)
    for(let i=1;i<pts.length;i++){
      const bx=(pts[i][0]-x)*kx,by=(pts[i][1]-y)*ky,dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/l)):0
      best=Math.min(best,Math.hypot(ax+t*dx,ay+t*dy));ax=bx;ay=by
    }
    return best
  }

  // --- Chargement · une seule fois, à la demande ----------------------------------------------------------
  let data=null,pending=null,search=null
  function adopt(limites,lieux){
    const arcs=limites.arcs.map(a=>decode(a))
    const join=list=>list.flatMap((n,i)=>{const a=n<0?[...arcs[~n]].reverse():arcs[n];return i?a.slice(1):a})
    const sp=limites.sousPrefectures.map(([nom,region,rings],i)=>{const r=rings.map(join),d=limites.departements;return {i,nom,region,departement:d?.noms[d.sousPrefectures[i]]||'',rings:r,box:box(r[0])}})
    const area=([nom,rings])=>{const r=rings.map(p=>p.map(x=>decode(x)));return {nom,polys:r,box:box(r.flatMap(p=>p[0]))}}
    data={limites,source:lieux,arcs,sp,regions:limites.regions.map(([nom,district],i)=>({nom:lieux.noms.regions[i]||nom,district})),
      districts:limites.districts.map((nom,i)=>lieux.noms.districts[i]||nom),
      communes:lieux.communes.map(area),departements:lieux.departements.map(area),
      lieux:lieux.lieux.map(([nom,type,x,y,s])=>({nom,type:lieux.types[type],lon:x/1e4,lat:y/1e4,sp:s}))}
    search=null
    return data
  }
  // Sans réseau, une zone préparée par l’utilisateur fournit le même fichier.
  const json=async path=>{
    let r=null;try{r=await fetch(path)}catch{}
    if(!r?.ok)r=await globalThis.caches?.match(path,{cacheName:'logis-foncier-zones-v1'}).catch(()=>null)||r
    if(!r?.ok)throw Error(r&&r.status!==503?'Référentiel géographique indisponible ('+r.status+').':'Référentiel géographique absent de cet appareil. Préparez la zone en ligne.')
    return r.json()
  }
  function load(){
    if(data)return Promise.resolve(data)
    return pending??=Promise.all([json('/ref-ci/limites.json'),json('/ref-ci/lieux.json')]).then(x=>adopt(...x)).catch(e=>{pending=null;throw e})
  }

  // --- Situation d’une position ------------------------------------------------------------------------------
  const hits=(list,p)=>list.find(z=>p[0]>=z.box[0]&&p[0]<=z.box[2]&&p[1]>=z.box[1]&&p[1]<=z.box[3]&&(z.polys?z.polys.some(r=>inPoly(p,r)):inPoly(p,z.rings)))
  function locate(lon,lat){
    if(!data)return null
    const p=[lon,lat],s=hits(data.sp,p)
    if(!s)return null
    const region=data.regions[s.region],c=hits(data.communes,p),d=hits(data.departements,p)
    return {sousPrefecture:s.nom,sp:s.i,region:region.nom,district:data.districts[region.district],commune:c?.nom||'',departement:s.departement||d?.nom||'',
      limite:Math.min(...s.rings.map(r=>toLine(p,r))),limiteCommune:c?Math.min(...c.polys.flat().map(r=>toLine(p,r))):null}
  }
  // Un nom composé reste reconnu : « Assinie » et « Assinie-Mafia », « Commune de Man » et « Man ».
  const bare=v=>plain(v).replace(/^(COMMUNE|SOUS PREFECTURE|VILLE|DEPARTEMENT|VILLAGE) (DE |D )?/,'').replace(/^LE /,'')
  const alike=(a,b)=>{const x=bare(a),y=bare(b);return !!x&&!!y&&(x===y||(x+' ').startsWith(y+' ')||(y+' ').startsWith(x+' '))}
  const margin=()=>data.limites.tolerance+data.limites.marge
  // Compare la commune ou la sous-préfecture écrite sur la fiche avec la position. Rend null si rien n’est comparable.
  function check(value,lon,lat){
    const at=locate(lon,lat)
    if(!data||!value)return null
    if(!at)return {tone:'warn',title:'Commune et position',detail:'Position hors des limites administratives chargées. Vérifiez les coordonnées.'}
    const here=[at.commune,at.sousPrefecture].filter(Boolean),where=(at.commune&&!alike(at.commune,at.sousPrefecture)?at.commune+', ':'')+'sous-préfecture '+at.sousPrefecture+(at.region===at.sousPrefecture?'':' (région '+at.region+')')
    // Dans le district d’Abidjan, la source sépare les communes : « Abidjan » seul reste juste mais imprécis.
    if(at.commune?alike(at.commune,value)||bare(value)==='ABIDJAN'&&bare(at.sousPrefecture)==='ABIDJAN':here.some(n=>alike(n,value)))
      return {tone:'ok',title:'Commune et position',detail:'La position est dans : '+where+'.'}
    const known=[...data.communes,...data.sp].some(z=>alike(z.nom,value)),edge=Math.min(at.limite,at.limiteCommune??Infinity)
    if(!known)return {tone:'off',title:'Commune et position',detail:'Position dans : '+where+'. « '+value+' » n’est pas dans le référentiel, comparaison impossible.'}
    if(edge<margin())return {tone:'off',title:'Commune et position',detail:'La fiche indique '+value+'. La position est à '+Math.round(edge)+' m d’une limite simplifiée : à vérifier sur un plan officiel.'}
    return {tone:'warn',title:'Commune et position',detail:'La position est dans : '+where+', mais la fiche indique '+value+'.'}
  }
  // Un village est cherché par son nom ; plusieurs villages peuvent porter le même.
  function village(name,sousPrefecture){
    if(!data||!name)return null
    const list=data.lieux.filter(l=>bare(l.nom)===bare(name))
    if(!list.length)return {tone:'off',detail:'« '+name+' » n’est pas dans la source, ce qui ne prouve pas son inexistence.'}
    const spots=[...new Set(list.map(l=>data.sp[l.sp]?.nom).filter(Boolean))]
    if(!sousPrefecture)return {tone:'off',detail:'Connu dans : '+spots.slice(0,6).join(', ')+'.'}
    return spots.some(n=>alike(n,sousPrefecture))?{tone:'ok',detail:'Village connu dans cette sous-préfecture.'}:{tone:'warn',detail:'La source place « '+name+' » dans '+spots.slice(0,6).join(', ')+', la fiche indique '+sousPrefecture+'.'}
  }
  function around(lon,lat,count=5){
    if(!data)return []
    const kx=111320*Math.cos(lat*Math.PI/180)
    return data.lieux.map(l=>({...l,d:Math.hypot((l.lon-lon)*kx,(l.lat-lat)*110600)})).sort((a,b)=>a.d-b.d).slice(0,count)
  }

  // --- Suggestions des registres --------------------------------------------------------------------------------
  const FIELDS={commune:'commune',sousprefecture:'sp',village:'village'}
  const field=col=>col?.open&&Object.hasOwn(FIELDS,col.key)?FIELDS[col.key]:null
  function suggest(col){
    const kind=field(col)
    if(!kind||!data)return []
    search??={}
    if(!search[kind]){
      const seen=new Set(),out=[],put=(nom,hint,key=nom)=>{if(!seen.has(key)){seen.add(key);out.push({v:nom,label:nom,hint,ref:true})}}
      const up=s=>(s.departement?'dépt '+s.departement+' · ':'')+data.regions[s.region].nom,of=l=>data.sp[l.sp]?'S/P '+data.sp[l.sp].nom+' · '+up(data.sp[l.sp]):''
      if(kind!=='village')for(const s of [...data.sp].sort((a,b)=>a.nom.localeCompare(b.nom,'fr')))put(s.nom,'Sous-préfecture · '+up(s),kind==='sp'?s.nom+s.region:plain(s.nom))
      if(kind==='commune')for(const l of data.lieux)if(['Ville','Petite ville'].includes(l.type))put(l.nom,l.type+' · '+of(l),plain(l.nom))
      if(kind==='village')for(const l of [...data.lieux].filter(l=>l.type!=='Quartier').sort((a,b)=>a.nom.localeCompare(b.nom,'fr')))put(l.nom,l.type+' · '+of(l),l.nom+l.sp)
      search[kind]=out
    }
    return search[kind]
  }

  // --- Milieu · eau, zones, réseaux et équipements préparés par case d’un degré ------------------------------------
  const cells=new Map()
  let index=null
  async function milieu(lon,lat,radius){
    await about()
    const dx=radius/(111320*Math.cos(lat*Math.PI/180)),dy=radius/110600,names=[]
    for(let x=Math.floor(lon-dx);x<=Math.floor(lon+dx);x++)for(let y=Math.floor(lat-dy);y<=Math.floor(lat+dy);y++)if(index.cases.includes(x+'_'+y))names.push(x+'_'+y)
    const lists=await Promise.all(names.map(async n=>{if(!cells.has(n))cells.set(n,await json('/ref-ci/milieu/'+n+'.json'));return cells.get(n)}))
    return near(index,lists.flat(),lon,lat,radius)
  }
  // Lecture immédiate, une fois les cases voisines chargées par prepare(). Sans elles : null, jamais « rien trouvé ».
  const ready=new Map()
  function names(lon,lat,radius){const dx=radius/(111320*Math.cos(lat*Math.PI/180)),dy=radius/110600,out=[];for(let x=Math.floor(lon-dx);x<=Math.floor(lon+dx);x++)for(let y=Math.floor(lat-dy);y<=Math.floor(lat+dy);y++)if(index.cases.includes(x+'_'+y))out.push(x+'_'+y);return out}
  async function prepare(spots,radius=4000){
    await about();const need=new Set(spots.flatMap(([lon,lat])=>names(lon,lat,radius)))
    // Une case absente de l’appareil n’empêche pas de lire les autres.
    await Promise.allSettled([...need].map(async n=>{if(!cells.has(n))cells.set(n,await json('/ref-ci/milieu/'+n+'.json'));if(!ready.has(n))ready.set(n,cells.get(n).filter(x=>['eau','sensible'].includes(index.natures[x[0]].groupe)).map(([k,nom,form,text,source])=>{const parts=text.split(' ').map(x=>decode(x,index.echelle));return {...index.natures[k],nom,forme:['Point','Ligne','Surface'][form],pts:parts[0],trous:parts.slice(1),source,box:box(parts[0])}}))}))
    return need.size
  }
  const files=async(lon,lat,radius)=>{await about();return names(lon,lat,radius).map(n=>'/ref-ci/milieu/'+n+'.json')}
  function sense(lon,lat,radius){
    if(!index)return null
    const need=names(lon,lat,radius);if(need.some(n=>!ready.has(n)))return null
    const dx=radius/(111320*Math.cos(lat*Math.PI/180)),dy=radius/110600
    return need.flatMap(n=>ready.get(n).filter(x=>x.box[0]<=lon+dx&&x.box[2]>=lon-dx&&x.box[1]<=lat+dy&&x.box[3]>=lat-dy))
  }
  const about=async()=>index??=await json('/ref-ci/milieu.json')
  function near(meta,list,lon,lat,radius){
    const p=[lon,lat],dx=radius/(111320*Math.cos(lat*Math.PI/180)),dy=radius/110600,out=[]
    for(const [k,nom,form,text,source] of list){
      const parts=text.split(' ').map(x=>decode(x,meta.echelle))
      if(!parts.some(r=>{const b=box(r);return b[0]<=lon+dx&&b[2]>=lon-dx&&b[1]<=lat+dy&&b[3]>=lat-dy}))continue
      const inside=form===2&&inPoly(p,parts),d=inside?0:Math.min(...parts.map(r=>toLine(p,r)))
      if(d<=radius)out.push({...meta.natures[k],nom,forme:['Point','Ligne','Surface'][form],pts:parts[0],trous:parts.slice(1),d,source})
    }
    return out.sort((a,b)=>a.d-b.d)
  }

  globalThis.landRef=Object.freeze({encode,decode,box,within,inPoly,toLine,adopt,load,locate,check,village,around,suggest,field,milieu,prepare,files,sense,get release(){return index?.version||''},about,near,alike,get data(){return data}})
})()
