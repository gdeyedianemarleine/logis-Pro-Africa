// Prépare les référentiels géographiques ouverts de Côte d’Ivoire à partir des sources publiques.
//   node scripts/referentiels-ci.mjs                    tout préparer avec la dernière version d’Overture Maps
//   node scripts/referentiels-ci.mjs --release=AAAA-MM-JJ.N   version précise
//   node scripts/referentiels-ci.mjs --only=index       limites | lieux | departements | milieu | index
// Rien n’est complété de mémoire : ce qui manque dans les sources est écrit dans le champ « manques ».
import {writeFile,readFile,mkdir,rm} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {parquetMetadataAsync,parquetReadObjects} from 'hyparquet'
import {compact,compressors,wkb} from '../land-around.mjs'

const pc=createRequire(import.meta.url)('../public/polygon-clipping.min.js')
const {encode,box,inPoly,within,toLine}=globalThis.landRef,{plain}=globalThis.landSheets
const HOST='https://overturemaps-us-west-2.s3.amazonaws.com/'
// Révision figée du dépôt geoBoundaries, pour obtenir toujours les mêmes limites.
const GB='8ce2700661a28ee944350e2b329bbabb58d2ff83'
const GBURL=(l,f)=>`https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/${GB}/releaseData/gbOpen/CIV/${l}/geoBoundaries-CIV-${l}${f}`
const CI=[-8.65,4.2,-2.45,10.8],TOLERANCE=80
const arg=k=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)
const only=arg('only')?.split(','),wants=k=>!only||only.includes(k)
const root=new URL('../',import.meta.url),out=new URL('public/ref-ci/',root)
const log=(...a)=>console.log(...a)
async function get(url,options){
  for(let i=0;;i++)try{const r=await fetch(url,{signal:AbortSignal.timeout(120000),...options});if(!r.ok)throw Error('HTTP '+r.status+' '+url);return r}
  catch(e){if(i>=4)throw e;await new Promise(r=>setTimeout(r,500*2**i))}
}
const save=async(name,data)=>{const text=JSON.stringify(data);await writeFile(new URL(name,out),text);return text.length}
const today=new Date().toISOString().slice(0,10)
const same=(a,b)=>plain(a)===plain(b)
const ko=n=>(n/1024).toFixed(0)+' Ko'

// --- Lecture d’Overture ---------------------------------------------------------------------------------
async function listing(prefix){
  const keys=[];let token=''
  do{
    const text=await(await get(HOST+'?list-type=2&prefix='+encodeURIComponent(prefix)+(token&&'&continuation-token='+encodeURIComponent(token)))).text()
    keys.push(...[...text.matchAll(/<Key>([^<]+)<\/Key>.*?<Size>(\d+)/g)].map(m=>[m[1],+m[2]]))
    token=/<NextContinuationToken>([^<]+)/.exec(text)?.[1]||''
  }while(token)
  return keys
}
async function latest(){
  const text=await(await get(HOST+'?list-type=2&delimiter=/&prefix=release/')).text()
  return [...text.matchAll(/<Prefix>release\/(\d{4}-\d\d-\d\d\.\d+)\//g)].map(m=>m[1]).sort()
}
const file=(key,size)=>({byteLength:size,async slice(a,b=size){return(await get(HOST+key,{headers:{Range:`bytes=${a}-${b-1}`}})).arrayBuffer()}})
const at=(g,path)=>g.columns.find(c=>c.meta_data.path_in_schema.join('.')===path)?.meta_data
const extent=g=>[at(g,'bbox.xmin').statistics.min_value,at(g,'bbox.ymin').statistics.min_value,at(g,'bbox.xmax').statistics.max_value,at(g,'bbox.ymax').statistics.max_value]
const touches=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1]
// Blocs dont l’emprise touche le pays. Le reste du fichier mondial n’est jamais téléchargé.
async function groups(release,theme,type,wanted=b=>touches(b,CI)){
  const files=await listing(`release/${release}/theme=${theme}/type=${type}/`),found=[],queue=[...files]
  if(!files.length)throw Error('Thème absent de la version '+release+' : '+type)
  await Promise.all(Array.from({length:12},async()=>{
    for(let f;f=queue.pop();){
      const metadata=await parquetMetadataAsync(file(...f),{geoparquet:false});let start=0
      for(const g of metadata.row_groups){const b=extent(g);if(wanted(b))found.push({f,metadata,g,b,start});start+=Number(g.num_rows)}
    }
  }))
  return found.sort((a,b)=>a.f[0].localeCompare(b.f[0])||a.start-b.start)
}
async function* features(release,theme,type,columns){
  for(const x of await groups(release,theme,type)){
    const n=Number(x.g.num_rows)
    for(const r of await parquetReadObjects({file:file(...x.f),metadata:x.metadata,compressors,utf8:false,columns:[...columns,'geometry','bbox'],rowStart:x.start,rowEnd:x.start+n}))
      if(touches([r.bbox.xmin,r.bbox.ymin,r.bbox.xmax,r.bbox.ymax],CI))yield r
  }
}

// --- Simplification -----------------------------------------------------------------------------------------
function simplify(pts,tolerance){
  if(pts.length<3)return pts
  const keep=new Uint8Array(pts.length),stack=[[0,pts.length-1]];keep[0]=keep[pts.length-1]=1
  while(stack.length){
    const [i,j]=stack.pop();let worst=tolerance,m=-1
    for(let k=i+1;k<j;k++){const d=toLine(pts[k],[pts[i],pts[j]]);if(d>worst){worst=d;m=k}}
    if(m>0){keep[m]=1;stack.push([i,m],[m,j])}
  }
  return pts.filter((_,i)=>keep[i])
}
// Un anneau est coupé en deux à son point le plus éloigné, sinon sa corde serait nulle.
function simpleRing(ring,tolerance){
  if(ring.length<5)return ring
  let far=0,m=1
  for(let i=1;i<ring.length-1;i++){const d=toLine(ring[i],[ring[0]]);if(d>far){far=d;m=i}}
  const r=[...simplify(ring.slice(0,m+1),tolerance),...simplify(ring.slice(m),tolerance).slice(1)]
  return r.length>=4?r:ring
}

// --- 1. Limites administratives · geoBoundaries ------------------------------------------------------------------
// Les noms de la source ADM3 ont été encodés deux fois en UTF-8 : on défait seulement ce second encodage.
const name=s=>/[ÃÂÅ]/.test(s)?Buffer.from(s,'latin1').toString('utf8'):s
async function boundaries(){
  const level=async l=>({meta:await(await get(GBURL(l,'-metaData.json'))).json(),list:(await(await get(GBURL(l,'.geojson'))).json()).features.map(f=>({nom:name(f.properties.shapeName),polys:f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates}))})
  const [a1,a2,a3]=await Promise.all(['ADM1','ADM2','ADM3'].map(level))
  return {a1,a2,a3}
}
// Rattachement par majorité de points intérieurs : les deux jeux n’ont pas exactement le même tracé.
function attach(children,parents){
  const all=parents.map(p=>({...p,box:box(p.polys.flatMap(r=>r[0]))}))
  return children.map(c=>{
    const b=box(c.polys.flatMap(r=>r[0])),votes=new Map();let total=0
    for(let n=14;!total&&n<200;n*=2)for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      const p=[b[0]+(i+.5)/n*(b[2]-b[0]),b[1]+(j+.5)/n*(b[3]-b[1])]
      if(!c.polys.some(r=>inPoly(p,r)))continue
      total++
      const k=all.findIndex(q=>p[0]>=q.box[0]&&p[0]<=q.box[2]&&p[1]>=q.box[1]&&p[1]<=q.box[3]&&q.polys.some(r=>inPoly(p,r)))
      if(k>=0)votes.set(k,(votes.get(k)||0)+1)
    }
    const [k,n]=[...votes].sort((x,y)=>y[1]-x[1])[0]||[-1,0]
    if(k<0||n/total<.8)log('  rattachement à surveiller ·',c.nom,'→',parents[k]?.nom,Math.round(n/total*100)+' %')
    return k
  })
}
async function limits(source){
  const {a1,a2,a3}=source,sp=a3.list,key=p=>p[0]+','+p[1]
  // Arcs partagés : chaque frontière commune est simplifiée une seule fois, sans trou ni recouvrement.
  const next=new Map(),link=(a,b)=>{if(!next.has(a))next.set(a,new Set());next.get(a).add(b)}
  for(const u of sp)for(const rings of u.polys)for(const r of rings)for(let i=1;i<r.length;i++){const a=key(r[i-1]),b=key(r[i]);if(a!==b){link(a,b);link(b,a)}}
  const arcs=[],known=new Map(),node=p=>next.get(key(p)).size!==2
  const arc=pts=>{
    const a=pts.map(key),id=a.join('|'),rev=[...a].reverse().join('|')
    if(known.has(id))return known.get(id)
    if(known.has(rev))return ~known.get(rev)
    arcs.push(pts);known.set(id,arcs.length-1);return arcs.length-1
  }
  const cut=ring=>{
    let r=ring.slice(0,-1),first=r.findIndex(node)
    if(first<0){const low=r.reduce((m,p,i)=>key(p)<key(r[m])?i:m,0);first=low}
    r=[...r.slice(first),...r.slice(0,first+1)]
    const out=[];let from=0
    for(let i=1;i<r.length;i++)if(i===r.length-1||node(r[i])){out.push(arc(r.slice(from,i+1)));from=i}
    return out
  }
  const shapes=sp.map(u=>{if(u.polys.length!==1)throw Error('Sous-préfecture en plusieurs morceaux : '+u.nom);return u.polys[0].map(cut)})
  const light=arcs.map(a=>key(a[0])===key(a.at(-1))?simpleRing(a,TOLERANCE):simplify(a,TOLERANCE))
  const region=attach(sp,a2.list),district=attach(a2.list,a1.list)
  const data={
    source:'geoBoundaries (William & Mary geoLab), gbOpen CIV ADM1, ADM2 et ADM3',revision:GB,prepare:today,tolerance:TOLERANCE,marge:200,
    origine:{sousPrefectures:a3.meta.boundarySource+' · '+a3.meta.boundaryYear,regions:a2.meta.boundarySource+' · '+a2.meta.boundaryYear,districts:a1.meta.boundarySource+' · '+a1.meta.boundaryYear},
    licence:{sousPrefectures:a3.meta.boundaryLicense,regions:a2.meta.boundaryLicense,districts:a1.meta.boundaryLicense},
    attribution:'Limites : CNTIG et OCHA (sous-préfectures, 2021, CC BY 3.0 IGO), Banque mondiale et OCHA (régions et districts, 2016, CC BY 4.0), via geoBoundaries',
    modifications:'Frontières simplifiées à '+TOLERANCE+' m, encodage des accents réparé, sous-préfectures rattachées à la région et au district qui les contiennent en majorité.',
    manques:['Départements : absents. Le niveau ADM3 est intitulé « Departments » dans la source, mais il contient les '+sp.length+' unités du découpage en sous-préfectures.','Communes : absentes de cette source.','« Abidjan » forme une seule unité ; ses communes viennent d’OpenStreetMap.','« Parc National de Bona » est une unité de la source, pas une sous-préfecture.'],
    districts:a1.list.map(x=>x.nom),regions:a2.list.map((x,i)=>[x.nom,district[i]]),sousPrefectures:sp.map((u,i)=>[u.nom,region[i],shapes[i]]),arcs:light.map(a=>encode(a))}
  const size=await save('limites.json',data)
  log('limites.json',ko(size),'·',sp.length,'sous-préfectures,',a2.list.length,'régions,',a1.list.length,'districts,',arcs.length,'arcs,',light.reduce((n,a)=>n+a.length,0),'sommets sur',arcs.reduce((n,a)=>n+a.length,0))
}

// --- 2. Lieux · Overture, thème divisions --------------------------------------------------------------------------
const ABIDJAN=['Abobo','Adjamé','Anyama','Attécoubé','Bingerville','Cocody','Koumassi','Marcory','Plateau','Port-Bouët','Songon','Treichville','Yopougon']
const bare=s=>s.replace(/^(Commune|Ville|Département) (de |d’|d')/i,'').replace(/^Le /,'')
function distance(a,b){const d=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let p=d[0];d[0]=i;for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,p+(a[i-1]!==b[j-1]));p=t}}return d[b.length]}
async function places(release,source){
  const list=[],areas=[]
  for await(const r of features(release,'divisions','division',['country','subtype','class','names','sources','population']))if(r.country==='CI')list.push(r)
  for await(const r of features(release,'divisions','division_area',['country','subtype','class','names','is_land']))if(r.country==='CI')areas.push(r)
  // Orthographe des régions et districts : la source des limites a perdu une partie des accents.
  const official=['county','region'].flatMap(t=>list.filter(r=>r.subtype===t).map(r=>r.names.primary))
  const spell=n=>{const k=plain(n).replace(/^DISTRICT AUTONOME (DE |D )/,'');const hit=official.map(o=>[distance(plain(o),k),o]).sort((a,b)=>a[0]-b[0])[0];if(hit[0]>2||hit[0]&&k.length<6)log('  nom sans équivalent ·',n);return hit[0]<=2&&(!hit[0]||k.length>=6)?hit[1]:n}
  const sp=source.a3.list.map(u=>({...u,box:box(u.polys[0][0])}))
  const where=p=>sp.findIndex(u=>p[0]>=u.box[0]&&p[0]<=u.box[2]&&p[1]>=u.box[1]&&p[1]<=u.box[3]&&inPoly(p,u.polys[0]))
  const types=['Ville','Petite ville','Village','Hameau','Localité','Quartier'],kind=r=>r.subtype!=='locality'?5:{city:0,town:1,village:2,hamlet:3}[r.class]??4
  let outside=0
  const lieux=list.filter(r=>['locality','macrohood','neighborhood','microhood'].includes(r.subtype)&&r.names?.primary).map(r=>{
    const p=wkb(r.geometry)[0].rings[0][0],s=where(p);if(s<0)outside++
    return [r.names.primary.trim(),kind(r),Math.round(p[0]*1e4),Math.round(p[1]*1e4),s]
  }).sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0],'fr')||a[2]-b[2]||a[3]-b[3])
  const poly=r=>wkb(r.geometry).filter(g=>g.forme===2).map(g=>g.rings.map(x=>encode(simpleRing(x,20))))
  const surface=r=>wkb(r.geometry).reduce((n,g)=>{const q=g.rings[0],k=111.32*110.6*Math.cos(q[0][1]*Math.PI/180);return n+Math.abs(q.reduce((a,p,i)=>{const t=q[(i+1)%q.length];return a+p[0]*t[1]-t[0]*p[1]},0))/2*k},0)
  const pick=n=>areas.filter(r=>r.is_land!==false&&['locality','macrohood','localadmin'].includes(r.subtype)&&same(bare(r.names?.primary||''),bare(n))).sort((a,b)=>surface(b)-surface(a))[0]
  const communes=[],absent=[]
  for(const n of ABIDJAN){const r=pick(n);if(r){communes.push([n,poly(r)]);log('  commune',n,r.subtype,surface(r).toFixed(1)+' km²')}else absent.push(n)}
  const departements=areas.filter(r=>r.subtype==='localadmin').map(r=>[bare(r.names.primary),poly(r)]).sort((a,b)=>a[0].localeCompare(b[0],'fr'))
  const count=k=>lieux.filter(l=>l[1]===k).length
  const data={source:'Overture Maps, thème divisions, version '+release,version:release,prepare:today,licence:'ODbL 1.0',attribution:'© contributeurs OpenStreetMap, Overture Maps Foundation, Esri Community Maps',
    modifications:'Points arrondis à 0,0001°, contours simplifiés à 20 m, rattachement calculé avec les limites de geoBoundaries.',
    manques:['Départements : la source n’en décrit que '+departements.length+' ('+departements.map(d=>d[0]).join(', ')+').',
      'Communes : aucune liste officielle dans la source. Seules les communes du district d’Abidjan sont reconnues, par leur nom, quand leur contour existe'+(absent.length?' ; sans contour : '+absent.join(', '):'')+'.',
      'Villages : relevé communautaire incomplet, sans code officiel. Un village absent peut exister.'],
    noms:{regions:source.a2.list.map(x=>spell(x.nom)),districts:source.a1.list.map(x=>spell(x.nom))},types,comptes:Object.fromEntries(types.map((t,k)=>[t,count(k)])),horsLimites:outside,communes,departements,lieux}
  const size=await save('lieux.json',data)
  log('lieux.json',ko(size),'·',JSON.stringify(data.comptes),'· hors limites',outside,'· communes',communes.length,'· départements',departements.length)
}

// --- 3. Milieu · eau, zones sensibles, réseaux et équipements ----------------------------------------------------------
// nature affichée, groupe, nature du registre Zones ou Repères proposée à l’enregistrement
const N=(nature,groupe,plus={})=>({nature,groupe,...plus})
const NATURES=[
  N('Cours d’eau','eau',{zone:'Cours d’eau'}),N('Ruisseau','eau',{zone:'Cours d’eau'}),N('Canal ou fossé','eau',{zone:'Cours d’eau'}),N('Lagune','eau',{zone:'Domaine maritime ou lagunaire'}),N('Mer','eau',{zone:'Domaine maritime ou lagunaire'}),N('Plan d’eau','eau',{zone:'Autre servitude'}),
  N('Zone humide','sensible',{zone:'Bas-fond ou marécage'}),N('Cimetière','sensible',{zone:'Site sacré ou cimetière'}),N('Forêt ou bois','sensible',{zone:'Autre servitude'}),N('Aire protégée','sensible',{zone:'Forêt classée ou parc'}),N('Carrière','sensible',{zone:'Autre servitude'}),N('Décharge','sensible',{zone:'Autre servitude'}),
  N('Ligne électrique haute tension','reseau',{zone:'Ligne haute tension'}),N('Ligne électrique locale','reseau',{zone:'Autre servitude'}),N('Poste électrique','reseau',{repere:'Réseau électrique'}),N('Canalisation','reseau',{zone:'Canalisation'}),N('Château d’eau','reseau',{repere:'Point d’eau'}),N('Point d’eau potable','reseau',{repere:'Point d’eau'}),N('Antenne de télécommunication','reseau',{repere:'Antenne'}),
  N('École ou formation','equipement',{repere:'École'}),N('Santé','equipement',{repere:'Hôpital'}),N('Pharmacie','equipement',{repere:'Pharmacie'}),N('Marché','equipement',{repere:'Marché'}),N('Administration','equipement',{repere:'Mairie'}),N('Lieu de culte','equipement',{repere:'Lieu de culte'}),N('Arrêt ou gare routière','equipement',{repere:'Arrêt de bus'}),N('Station-service','equipement',{repere:'Station-service'}),N('Banque','equipement',{repere:'Banque'})]
const K=Object.fromEntries(NATURES.map((n,i)=>[n.nature,i]))
const PICK={
  water:r=>({river:'Cours d’eau',stream:'Ruisseau',canal:'Canal ou fossé',drain:'Canal ou fossé',ditch:'Canal ou fossé',lagoon:'Lagune',ocean:'Mer',lake:'Plan d’eau',oxbow:'Plan d’eau',pond:'Plan d’eau',reservoir:'Plan d’eau',basin:'Plan d’eau',water:'Plan d’eau'})[r.class],
  land:r=>r.class==='wetland'?'Zone humide':['wood','forest'].includes(r.class)&&'Forêt ou bois',
  land_use:r=>({cemetery:'Cimetière',grave_yard:'Cimetière',quarry:'Carrière',landfill:'Décharge',national_park:'Aire protégée',nature_reserve:'Aire protégée',protected:'Aire protégée',species_management_area:'Aire protégée',school:'École ou formation',education:'École ou formation',college:'École ou formation',university:'École ou formation',kindergarten:'École ou formation',hospital:'Santé',clinic:'Santé',doctors:'Santé'})[r.class],
  infrastructure:r=>({power_line:'Ligne électrique haute tension',minor_line:'Ligne électrique locale',substation:'Poste électrique',pipeline:'Canalisation',water_tower:'Château d’eau',drinking_water:'Point d’eau potable',communication_tower:'Antenne de télécommunication',mobile_phone_tower:'Antenne de télécommunication',bus_stop:'Arrêt ou gare routière',bus_station:'Arrêt ou gare routière'})[r.class],
  place:r=>{
    if(!(r.confidence>=.5)||r.operating_status==='permanently_closed')return
    const c=r.basic_category||'',top=r.taxonomy?.hierarchy?.[0]||'',n=r.names?.primary||''
    if(c==='pharmacy_and_drug_store'||/^pharmacie\b/i.test(n))return 'Pharmacie'
    if(/^((grand|petit|nouveau) )?march[ée]( |$)/i.test(n))return 'Marché'
    if(top==='health_care')return 'Santé'
    if(top==='education')return 'École ou formation'
    if(['government_office','public_safety_service'].includes(c))return 'Administration'
    if(/place_of_worship$/.test(c))return 'Lieu de culte'
    if(c==='gas_station')return 'Station-service'
    if(c==='bank_or_credit_union')return 'Banque'
  }
}
async function milieu(release,source){
  const sp=source.a3.list.map(u=>({ring:u.polys[0][0],box:box(u.polys[0][0])})),pad=.02
  // Le pays et une bande d’environ deux kilomètres, pour les terrains proches d’une frontière.
  const kept=pts=>{const step=Math.max(1,Math.floor(pts.length/12));for(let i=0;i<pts.length;i+=step){const p=pts[i];for(const u of sp)if(p[0]>=u.box[0]-pad&&p[0]<=u.box[2]+pad&&p[1]>=u.box[1]-pad&&p[1]<=u.box[3]+pad&&(within(p,u.ring)||toLine(p,u.ring)<2000))return true}return false}
  const cells=new Map(),counts={},put=(c,x)=>{if(!cells.has(c))cells.set(c,[]);cells.get(c).push(x)}
  const osm=r=>{const s=(r.sources||[]).find(s=>s.dataset==='OpenStreetMap');return s?String(s.record_id).split('@')[0]:''}
  for(const [theme,type,extra] of [['base','water',['subtype']],['base','land',['subtype']],['base','land_use',['subtype']],['base','infrastructure',['subtype']],['places','place',['basic_category','taxonomy','confidence','operating_status']]]){
    const columns=['names','sources',...(type==='place'?extra:['class',...extra])]
    for await(const r of features(release,theme,type,columns)){
      const nature=PICK[type](r);if(!nature)continue
      const k=K[nature],nom=(r.names?.primary||'').trim(),line=NATURES[k].groupe==='equipement'||NATURES[k].repere
      const tolerance={Mer:25,Ruisseau:20,'Aire protégée':40,'Forêt ou bois':40}[nature]||10
      for(let {forme,rings} of wkb(r.geometry)){
        if(!kept(rings[0])&&!(rings[0].length>40&&nature==='Mer'))continue
        // Un équipement dessiné en surface devient son point central : la distance reste à quelques mètres près.
        if(line&&forme===2){const b=box(rings[0]);rings=[[[(b[0]+b[2])/2,(b[1]+b[3])/2]]];forme=0}
        counts[nature]=(counts[nature]||0)+1
        const b=box(rings[0]),x0=Math.floor(b[0]),x1=Math.floor(b[2]),y0=Math.floor(b[1]),y1=Math.floor(b[3])
        for(let x=Math.max(x0,-9);x<=Math.min(x1,-3);x++)for(let y=Math.max(y0,4);y<=Math.min(y1,10);y++){
          const parts=x0===x1&&y0===y1?[rings]:forme===1?clip(rings[0],x,y).map(l=>[l]):forme===2?pc.intersection([rings],[[[x,y],[x+1,y],[x+1,y+1],[x,y+1],[x,y]]]):[rings]
          for(const p of parts){
            const text=p.map(q=>encode(forme===2?simpleRing(q,tolerance):simplify(q,tolerance),2e4)).join(' ')
            put(x+'_'+y,[k,nom,forme,text,type==='place'?'':osm(r)])
          }
        }
      }
    }
    log('  ',type,'lu')
  }
  await rm(new URL('milieu/',out),{recursive:true,force:true});await mkdir(new URL('milieu/',out),{recursive:true})
  let total=0
  for(const [c,list] of [...cells].sort())total+=await save('milieu/'+c+'.json',list.sort((a,b)=>a[0]-b[0]||(a[3]<b[3]?-1:1)))
  await save('milieu.json',{source:'Overture Maps, thèmes base et places, version '+release,version:release,prepare:today,echelle:2e4,
    licence:'ODbL 1.0 (OpenStreetMap) et CDLA Permissive 2.0 (lieux d’activité)',attribution:'© contributeurs OpenStreetMap, Overture Maps Foundation, Meta, Microsoft, Foursquare',
    modifications:'Tracés arrondis à 5 m, simplifiés à 10 m (20 m pour les ruisseaux, 25 m pour le rivage, 40 m pour les forêts et aires protégées), découpés par degré. Lieux d’activité de confiance 0,5 et plus.',
    manques:['Forêts sacrées, zones de pâturage, périmètres de servitude et réseaux d’eau enterrés : absents ou presque des sources.','Un objet absent ici peut exister sur le terrain.'],natures:NATURES,comptes:counts,cases:[...cells.keys()].sort()})
  log('milieu/',cells.size,'cases,',ko(total),JSON.stringify(counts))
}
function clip(pts,x,y){
  const out=[];let now=[]
  const inside=([a,b])=>a>=x&&a<=x+1&&b>=y&&b<=y+1
  for(let i=1;i<pts.length;i++){
    const [ax,ay]=pts[i-1],dx=pts[i][0]-ax,dy=pts[i][1]-ay;let t0=0,t1=1
    for(const [p,q] of [[-dx,ax-x],[dx,x+1-ax],[-dy,ay-y],[dy,y+1-ay]]){if(!p){if(q<0)t1=-1}else{const t=q/p;if(p<0)t0=Math.max(t0,t);else t1=Math.min(t1,t)}}
    if(t0>=t1){if(now.length>1)out.push(now);now=[];continue}
    if(!now.length)now=[[ax+t0*dx,ay+t0*dy]]
    now.push([ax+t1*dx,ay+t1*dy])
    if(!inside(pts[i])){out.push(now);now=[]}
  }
  if(now.length>1)out.push(now)
  return out
}

// --- 4. Index des blocs lus en direct · bâtiments et voies ---------------------------------------------------------------
async function index(release,source){
  const units=source.a3.list.map(u=>box(u.polys[0][0])),themes={}
  for(const [type,theme] of [['building','buildings'],['segment','transportation']]){
    const list=await groups(release,theme,type,b=>units.some(u=>touches(b,u)))
    themes[type]=compact(type,list)
    log('  ',type,list.length,'blocs dans',themes[type].files.length,'fichiers')
  }
  const data={release,date:today,licence:'ODbL 1.0',themes}
  const text='// Index des blocs GeoParquet d’Overture Maps couvrant la Côte d’Ivoire. Généré par scripts/referentiels-ci.mjs, ne pas modifier à la main.\n// Données lues : © contributeurs OpenStreetMap, Google Open Buildings, Microsoft, TomTom, Overture Maps Foundation · ODbL 1.0.\nexport default '+JSON.stringify(data,(k,v)=>typeof v==='bigint'?Number(v):v)+'\n'
  await writeFile(new URL('land-around-index.mjs',root),text)
  log('land-around-index.mjs',ko(text.length))
}

// --- 5. Départements · rattachement de chaque sous-préfecture, sans contour propre ------------------------------------------
const OAD='c735b9f2965c8ca6476ffa6c84856165b80231b0'
async function departments(){
  const limites=JSON.parse(await readFile(new URL('limites.json',out),'utf8')),lieux=JSON.parse(await readFile(new URL('lieux.json',out),'utf8'))
  const rows=await(await get(`https://raw.githubusercontent.com/open-admin-data/ivory-coast-administrative-divisions/${OAD}/data/all-sub_prefecture.json`)).json()
  const ref=globalThis.landRef.adopt(limites,lieux),bare=v=>plain(v).replace(/[^A-Z0-9]+/g,' ').trim(),index=new Map()
  for(const r of rows){const k=bare(r.ancestors[0].name.local)+'|'+bare(r.name.local);index.set(k,[...index.get(k)||[],r])}
  // Nom et région identiques, puis position du point de la source dans le contour. Un doute arrête la préparation.
  const spell=n=>lieux.departements.find(d=>bare(d[0])===bare(n))?.[0]||n
  const of=ref.sp.map((s,i)=>{
    const [nom,region]=limites.sousPrefectures[i],hits=(index.get(bare(limites.regions[region][0])+'|'+bare(nom))||[]).filter(r=>s.rings.length&&inPoly([+r.geo.lon,+r.geo.lat],s.rings))
    if(hits.length!==1)throw Error('Sous-préfecture sans rattachement sûr : '+nom)
    return spell(hits[0].parent.name.local)
  })
  const names=[...new Set(of)].sort((a,b)=>a.localeCompare(b,'fr'))
  limites.departements={noms:names,sousPrefectures:of.map(n=>names.indexOf(n)),source:'Open Admin Data, Ivory Coast Administrative Divisions',revision:OAD,licence:'CC BY 4.0',attribution:'Départements : Open Admin Data (jakkrapongt), CC BY 4.0'}
  limites.manques=['Départements : rattachement de chaque sous-préfecture d’après une source ouverte, sans contour propre ni valeur officielle.',...limites.manques.filter(m=>!m.startsWith('Départements'))]
  log('limites.json',ko(await save('limites.json',limites)),'·',names.length,'départements')
}

const releases=await latest(),release=arg('release')||releases.at(-1)
log('Versions publiées par Overture :',releases.join(', '),'· utilisée :',release)
if(!releases.includes(release))throw Error('Version non publiée : '+release)
await mkdir(out,{recursive:true})
const source=await boundaries()
if(wants('limites'))await limits(source)
if(wants('lieux'))await places(release,source)
if(wants('departements')||wants('limites'))await departments()
if(wants('milieu'))await milieu(release,source)
if(wants('index'))await index(release,source)
