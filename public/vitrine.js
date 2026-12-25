// Médias publiés par le cabinet · photos et vidéos d’avancement, vues 360° avec leurs points d’intérêt.
// Rien n’est chargé avant un geste : le poids est annoncé, utile sur une connexion mobile. Le contenu reste une image ou une vidéo, jamais un document exécuté.
;(()=>{
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),SAFE={photo:'image/jpeg',pano:'image/jpeg',video:'video/mp4'}
  const day=d=>new Date(d+'T12:00:00').toLocaleDateString(langue.english?'en-GB':'fr-FR'),weight=n=>n>=1048576?(n/1048576).toLocaleString(langue.english?'en-GB':'fr-FR',{maximumFractionDigits:1})+(langue.english?' MB':' Mo'):Math.ceil(n/1024)+(langue.english?' KB':' Ko')
  const WORD={photo:'Afficher la photo',video:'Lire la vidéo',pano:'Ouvrir la vue 360°'},t=s=>langue.t(s)
  let live=null
  const card=m=>`<article class="item media" data-media="${m.id}"><h3 data-propre>${esc(m.titre)}</h3><p class="soft">${day(m.date)}</p>${m.note?`<p data-propre>${esc(m.note)}</p>`:''}<div class="view" hidden></div><div class="row"><button type="button" class="plain" data-voir="${m.id}">${esc(t(WORD[m.type]))}</button><small>${weight(m.poids)}</small></div><p class="error" role="alert"></p></article>`
  const block=(title,list)=>list.length?`<section class="medias"><h2>${esc(t(title))}</h2><div class="grid">${list.map(card).join('')}</div><small>${esc(t('Date indiquée par le cabinet.'))}</small></section>`:''
  function close(){live?.stop();live=null}
  const script=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(Error(t('Connexion interrompue. Réessayez.')));document.head.append(s)})
  async function turn(box,m,blob){
    if(!globalThis.panoView)await script('/land-pano.js')
    const image=await createImageBitmap(blob).catch(()=>{throw Error(t('Image illisible.'))}),view={yaw:0,pitch:0,fov:75},pins=m.points||[]
    box.innerHTML=`<div class="pv-stage"><canvas tabindex="0" role="application" aria-label="${esc(langue.t('Vue 360° '+m.titre+'. Flèches pour tourner, plus et moins pour zoomer.'))}"></canvas><div data-pins data-propre>${pins.map((p,i)=>`<button type="button" class="pv-pin" data-pin="${i}"><span>${esc(p.label)}</span></button>`).join('')}</div><b class="pv-info"></b></div>
      <div class="row" style="justify-content:flex-start"><button type="button" class="plain" data-zoom=".85" aria-label="${esc(t('Zoomer'))}">+</button><button type="button" class="plain" data-zoom="1.18" aria-label="${esc(t('Dézoomer'))}">−</button><small>${esc(t('Glissez l’image pour tourner. Au clavier : flèches, plus et moins.'))}</small></div>
      ${pins.length?`<h4>${esc(t('Points d’intérêt'))}</h4><div class="row" style="justify-content:flex-start" data-propre>${pins.map((p,i)=>`<button type="button" class="plain" data-pin="${i}">${esc(p.label)}</button>`).join('')}</div>`:''}`
    box.hidden=false;const stage=box.querySelector('.pv-stage'),marks=[...stage.querySelectorAll('.pv-pin')],info=box.querySelector('.pv-info')
    const v=panoView(stage,box.querySelector('canvas'),image,{view,onMove(aspect){
      if(!aspect)return
      marks.forEach((el,i)=>{const q=panoCore.project(view,pins[i],aspect);el.style.visibility=q.visible?'visible':'hidden';el.style.left=(50+q.x*50).toFixed(2)+'%';el.style.top=(50-q.y*50).toFixed(2)+'%'})
      info.textContent=m.cap==null?'':t('Cap '+Math.round(((m.cap+view.yaw)%360+360)%360)+'°')
    }})
    box.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.zoom)v.move(view.yaw,view.pitch,view.fov*b.dataset.zoom);if(b.dataset.pin){const p=pins[+b.dataset.pin];v.move(p.yaw,p.pitch)}}
    return ()=>v.close()
  }
  // get(id) rend les octets ; l’appelant décide du droit d’accès, vérifié par le serveur.
  async function open(button,list,get){
    const m=list.find(x=>x.id===+button.dataset.voir),box=button.closest('.media').querySelector('.view'),error=button.closest('.media').querySelector('.error');if(!m)return
    error.textContent='';if(live?.id===m.id){close();box.hidden=true;box.innerHTML='';button.textContent=t(WORD[m.type]);return}
    if(live){const old=document.querySelector(`[data-voir="${live.id}"]`);close();if(old){old.textContent=t(WORD[list.find(x=>x.id===+old.dataset.voir)?.type||'photo']);const b=old.closest('.media').querySelector('.view');b.hidden=true;b.innerHTML=''}}
    button.disabled=true;button.textContent=t('Ouverture…')
    try{
      const blob=new Blob([await get(m.id)],{type:SAFE[m.type]});if(!button.isConnected)return
      let stop=()=>{}
      if(m.type==='pano')stop=await turn(box,m,blob)
      else{
        const el=document.createElement(m.type==='video'?'video':'img'),url=URL.createObjectURL(blob);el.src=url;stop=()=>URL.revokeObjectURL(url)
        if(m.type==='video'){el.controls=true;el.playsInline=true;el.setAttribute('aria-label',m.titre);el.onerror=()=>{error.textContent=t('Vidéo illisible sur cet appareil.')}}else{el.alt=m.titre;el.onerror=()=>{error.textContent=t('Image illisible.')}}
        box.replaceChildren(el);box.hidden=false
      }
      live={id:m.id,stop};button.textContent=t(m.type==='pano'?'Fermer la vue':'Fermer')
    }catch(e){error.textContent=t(e.message);button.textContent=t(WORD[m.type]);box.hidden=true;box.innerHTML=''}finally{button.disabled=false}
  }
  async function bytes(body){
    let r;try{r=await fetch('/api/portal-file',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}catch{throw Error('Connexion interrompue. Réessayez.')}
    if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Erreur '+r.status);return r.arrayBuffer()
  }
  globalThis.vitrine={block,open,close,bytes}
})()
