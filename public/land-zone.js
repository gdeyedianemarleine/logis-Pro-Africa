// Zone de carte préparée pour le terrain · données ouvertes et image Sentinel-2 gardées sur l’appareil.
// Uniquement des données publiques. Les tuiles OpenStreetMap ne sont pas copiées : leur règlement l’interdit.
;(()=>{
  const BOX='logis-foncier-zones-v1',INDEX='/zone/index',SPANS=[[1280,'1,3 km'],[2560,'2,5 km'],[5120,'5 km']],MAX=20
  const scope=()=>[sessionUser?.agencyId??'',sessionUser?.id??''].join('|'),mo=n=>(n/1e6).toLocaleString('fr-FR',{maximumFractionDigits:1,minimumFractionDigits:1})+' Mo'
  const box=()=>{if(!globalThis.caches)throw Error('Ce navigateur ne peut pas garder de zone hors ligne.');return caches.open(BOX)}
  const read=async key=>{try{const r=await globalThis.caches?.match(key,{cacheName:BOX});return r?await r.json():null}catch{return null}}
  const put=async(key,data)=>{const text=JSON.stringify(data);await (await box()).put(key,new Response(text,{headers:{'Content-Type':'application/json'}}));return new Blob([text]).size}
  let items=[],owner=null,ready=null,working=''
  const all=async()=>await read(INDEX)||[]
  function load(){if(ready&&owner===scope())return ready;const mine=owner=scope();items=[];return ready=all().then(l=>{if(owner===mine)items=l.filter(x=>x.owner===mine);return items})}
  const far=(a,b)=>landStudio.toward({lon:a[0],lat:a[1]},{lon:b[0],lat:b[1]}).distance

  // Réponse Overture gardée la plus proche, si le point demandé reste dans son rayon.
  async function around([lon,lat]){
    await load();const z=items.filter(x=>x.around).map(x=>({x,d:far(x.at,[lon,lat])})).filter(q=>q.d<1000).sort((a,b)=>a.d-b.d)[0]
    const data=z&&await read('/zone/'+z.x.id+'/around');return data?{data,saved:z.x.saved,at:z.x.at}:null
  }
  async function prepare(at,span,tell=()=>{}){
    if(working)throw Error('Une zone est déjà en préparation.')
    working='Préparation…';const id=crypto.randomUUID(),mine=scope(),bad=[],store=await box().catch(e=>{working='';throw e});let bytes=0,around=false,image=null
    const say=t=>{working=t;tell(t)}
    // Un référentiel commun à plusieurs zones n’est gardé qu’une fois.
    const file=async path=>{const r=await fetch(path,{cache:'no-cache'});if(!r.ok)throw Error('téléchargement refusé ('+r.status+')');const b=await r.blob();await store.put(path,new Response(b,{headers:{'Content-Type':'application/json'}}));bytes+=b.size}
    try{
      if((await all()).filter(x=>x.owner===mine).length>=MAX)throw Error(MAX+' zones sont déjà gardées. Supprimez-en une.')
      say('Limites administratives, eau et réseaux…')
      try{for(const p of ['/ref-ci/limites.json','/ref-ci/lieux.json','/ref-ci/milieu.json',...await landRef.files(...at,span/2+5000)])await file(p)}catch(e){bad.push('limites, eau et réseaux : '+e.message)}
      const base=!bad.length
      say('Voies et bâtiments…')
      try{const data=await api('land-around?'+new URLSearchParams({lon:at[0].toFixed(6),lat:at[1].toFixed(6),radius:1000}));bytes+=await put('/zone/'+id+'/around',data);around=true}catch(e){bad.push('voies et bâtiments : '+e.message)}
      say('Image satellite…')
      try{const x=await landOverlay.satellite(at,span);image=x.id;bytes+=x.blob.size}catch(e){bad.push('image satellite : '+e.message)}
      if(!base&&!around&&!image)throw Error('Rien n’a pu être téléchargé. Vérifiez la connexion.')
      if(scope()!==mine)return null
      const row={id,owner:mine,at,span,saved:new Date().toISOString(),bytes,base,around,image,bad,name:await landRef.load().then(()=>{const p=landRef.locate(...at);return p?p.commune||p.sousPrefecture:''},()=>'')}
      await put(INDEX,[...await all(),row]);owner=null;ready=null;await load()
      // Le navigateur peut effacer un stockage non persistant quand l’appareil manque de place.
      row.firm=await navigator.storage?.persist?.().catch(()=>false)||false
      return row
    }finally{working=''}
  }
  async function remove(id){
    const x=items.find(i=>i.id===id);if(!x)return
    const store=await box();await store.delete('/zone/'+id+'/around');const rest=(await all()).filter(i=>i.id!==id);await put(INDEX,rest)
    if(x.image)await landOverlay.remove(x.image)
    // Les référentiels communs partent avec la dernière zone.
    if(!rest.length)await caches.delete(BOX)
    owner=null;ready=null;await load()
  }
  const line=x=>[x.base?'limites, eau et réseaux':'',x.around?'voies et bâtiments à 1 km':'',x.image?'image satellite':''].filter(Boolean).join(', ')
  function html(){
    return `<section class="lma-zones"><header><h3>Travailler sans réseau</h3></header><p class="ls-note">Garde sur cet appareil les données ouvertes et l’image satellite autour du centre de la carte. Vos terrains y sont déjà après une ouverture en ligne. Le fond de rue OpenStreetMap reste indisponible sans réseau.</p>
      <div class="lma-acts"><label>Étendue<select data-zone-span>${SPANS.map(([v,l])=>`<option value="${v}" ${v===2560?'selected':''}>${l}</option>`).join('')}</select></label><button type="button" class="btn" data-zone-keep ${working?'disabled':''}>${working?esc(working):'Préparer cette zone'}</button></div>
      ${items.length?`<ul>${items.map(x=>`<li><div><b>${esc(x.name||x.at[1].toFixed(4)+', '+x.at[0].toFixed(4))}</b><small>${esc(line(x))} · ${mo(x.bytes)} · ${esc(fmtDate(x.saved.slice(0,10)))}</small>${x.bad.length?`<small class="lma-lack">Manque · ${esc(x.bad.join(' ; '))}</small>`:''}</div><button type="button" class="btn" data-zone-see="${x.id}">Cadrer</button><button type="button" class="btn" data-zone-drop="${x.id}" aria-label="Supprimer la zone ${esc(x.name)}">Supprimer</button></li>`).join('')}</ul>`:''}</section>`
  }
  globalThis.landZone={load,prepare,remove,around,html,BOX,get list(){return owner===scope()?items:[]}}
})()
