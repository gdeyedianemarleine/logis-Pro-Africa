// Surveillance d’une parcelle · deux images Sentinel-2 dégagées de la même saison, comparées par indices.
// Même calcul sur le serveur (passage programmé) et dans le navigateur (vérification demandée). Aucun modèle d’IA.
;(()=>{
  const DAYS={'Chaque semaine':7,'Chaque mois':30},SIZES=[640,1280,2560,5120],FIRST=2017
  const nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d})
  const fail=m=>{throw Error(m)}
  const day=d=>d.split('-').reverse().join('/')

  // Emprise dans le fuseau de l’image ; sans contour, un rayon de 50 m autour du point.
  function target(row){
    const s=landGeo.shape(row);if(!s)return null
    const E=landEarth,[lon,lat]=landGeo.lonlat(s.closed?landCore.centroid(s.pts):s.at),zone=Math.min(30,landCore.zoneOf(lon))
    const ring=s.closed?s.pts.map(q=>zone===30?q:landCore.toUtm(...landGeo.lonlat(q),zone)):E.disc(landCore.toUtm(lon,lat,zone)),xs=ring.map(q=>q[0]),ys=ring.map(q=>q[1]),span=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))
    return {lat,lon,ring,real:s.closed,span,size:SIZES.find(v=>v>=span*1.5)||5120,near:[320,640,1280].find(v=>v>=span+80)}
  }
  // ask({what,…}) lit la source : route du serveur dans le navigateur, module direct sur le serveur.
  async function check(ask,row,{today,since,last,limit=.2}={}){
    const E=landEarth,t=target(row);if(!t)fail('Parcelle sans contour ni position.')
    if(!t.near)fail('Parcelle trop étendue : 1 200 m de côté au maximum.')
    const where={lat:t.lat.toFixed(6),lon:t.lon.toFixed(6)},find=async(year,near)=>{const s=(await ask({what:'clear',...where,size:t.near,year,near})).scene;return s&&(s.score===undefined||s.score<=1.5)&&s.date<=today?s:null}
    const year=+today.slice(0,4),near=today.slice(5),now=[await find(year,near)]
    // En début d’année, la dernière image dégagée peut dater de l’année précédente.
    if(+today.slice(5,7)<4||!now[0])now.push(await find(year-1,near))
    const after=now.filter(Boolean).sort((a,b)=>b.date.localeCompare(a.date))[0]
    if(!after)return {wait:'Aucune image dégagée récente'}
    if(after.id===last)return {same:true,after:after.date,wait:'Pas de nouvelle image dégagée depuis le '+day(after.date)}
    const y=+after.date.slice(0,4),fixed=since>=FIRST&&since<y,load=async id=>{const s=await ask({what:'scene',...where,size:t.size,id,bands:1});return {...s,layers:Object.fromEntries(Object.entries(s.layers).map(([k,l])=>[k,E.layer(l)]))}}
    const b=await load(after.id),z=E.indices(b),hazy=s=>E.sharp(s.layers.TCI).state==='veil';if(hazy(b))return {wait:'Voile probable sur l’image du '+day(after.date)}
    // Sans année imposée, jusqu’à trois années en arrière : une image nette ailleurs peut être voilée sur la parcelle.
    let a=null,r=null,why=''
    for(const base of fixed?[since]:[y-1,y-2,y-3].filter(v=>v>=FIRST)){
      const before=await find(base,after.date.slice(5));if(!before){why='Aucune image dégagée en '+base+' à la même saison';continue}
      if(before.id===a?.id)continue
      a=await load(before.id);if(hazy(a)){why='Voile probable sur l’image du '+day(before.date);continue}
      const x=E.indices(a),got=E.change(x,z,E.cover(t.ring,x),limit)
      if(got.inner.area&&got.inner.seen/got.inner.area>=.6){r=got;break}
      why='Moins de 60 % de la parcelle lisible sur les images du '+day(before.date)+' et du '+day(after.date)
    }
    if(!r)return {wait:why}
    const i=r.inner,seen=i.seen/i.area
    const gap=Math.abs(+a.date.slice(5,7)-+b.date.slice(5,7)),season=Math.min(gap,12-gap)
    return {before:a.date,after:b.date,ids:[a.id,b.id],changed:i.changed,parts:i.parts,area:i.area,seen,real:t.real,drift:r.drift,season,limit,
      text:E.KINDS.map((k,n)=>k&&i.parts[n]>=1?k[1]+' : '+nf(i.parts[n])+' m²':'').filter(Boolean).join(' · ')||'Aucun changement au-dessus du seuil',
      // Causes connues de fausse alerte, dites avec le résultat.
      doubt:[[a,b].some(s=>E.sharp(s.layers.TCI).state==='doubt')?'voile possible':'',Math.abs(r.drift??0)>.1?'toute l’image a varié dans le même sens':'',season>2?'saisons différentes':'',i.area<900?'parcelle de moins de 9 pixels':'',seen<.9?nf(seen*100)+' % de la parcelle lisible':''].filter(Boolean)}
  }
  // Écritures au registre · la surveillance garde son dernier passage, un constat n’est créé qu’au-dessus du seuil.
  function ops(watch,r,today){
    const set={passage:today,bilan:r.wait||r.text+(r.doubt.length?' · fragile : '+r.doubt.join(', '):'')}
    if(r.wait)return [{op:'set',id:watch.id,cells:set}]
    const out=[{op:'set',id:watch.id,cells:{...set,image:r.ids[1]}}]
    if(r.changed>=watch.seuil)out.push({op:'add',sheet:'constats',cells:{parcelle:watch.parcelle,date:today,avant:r.before,apres:r.after,surface:Math.round(r.changed),nature:r.text.slice(0,240),images:r.ids.join(' / '),etat:'À vérifier',
      note:'Écart d’indices entre deux images Sentinel-2 de 10 m par pixel, '+(r.real?'sur la parcelle':'dans un rayon de 50 m')+'. Seuil '+nf(r.limit,2)+'.'+(r.doubt.length?' Résultat fragile : '+r.doubt.join(', ')+'.':'')+' Un chantier, un brûlis, un labour ou un toit donnent le même signal : à vérifier sur place. Contient des données Copernicus Sentinel modifiées ['+[...new Set([r.before.slice(0,4),r.after.slice(0,4)])].join(', ')+'].'}})
    return out
  }
  globalThis.landWatch=Object.freeze({DAYS,FIRST,target,check,ops})
})()
