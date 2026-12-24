// Mode d’emploi interactif. Aucune donnée d’agence : seules les étapes cochées restent sur l’appareil.
;(()=>{
  const el=id=>document.getElementById(id),params=new URLSearchParams(location.search)
  const lock={rental:'locatif',land:'foncier'}[params.get('service')]
  const SAVE='logis.guide.v1'
  let done={};try{done=JSON.parse(localStorage.getItem(SAVE))||{}}catch{}
  if(typeof done!=='object'||Array.isArray(done))done={}
  let kind=lock||'locatif',id=''
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c])
  const fold=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  const guide=()=>LOGIS_GUIDE[kind],cards=()=>guide().parties.flatMap(([part,list])=>list.map(c=>({part,id:c[0],route:c[1],title:c[2],goal:c[3],steps:c[4],note:c[5]})))
  const ticks=(c,k=kind)=>Array.isArray(done[k+'/'+c.id])?done[k+'/'+c.id]:[]
  const finished=c=>c.steps.every((_,i)=>ticks(c).includes(i))
  const keep=()=>{try{localStorage.setItem(SAVE,JSON.stringify(done))}catch{}}
  const time=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')
  function span(chapter){
    const v=globalThis.LOGIS_VIDEO?.[kind],i=v?v.chapitres.findIndex(c=>c[0]===chapter):-1
    return i<0?null:[v.chapitres[i][1],v.chapitres[i+1]?.[1]??v.duree]
  }
  function menu(){
    const words=fold(el('recherche').value).split(/\s+/).filter(Boolean),all=cards()
    const found=all.filter(c=>{const t=fold([c.part,c.title,c.goal,c.note,...c.steps].join(' '));return words.every(w=>t.includes(w))})
    el('sommaire').innerHTML=guide().parties.map(([part])=>{
      const list=found.filter(c=>c.part===part)
      return list.length?`<h2>${esc(part)}</h2>`+list.map(c=>`<a href="#${kind}/${c.id}" class="${finished(c)?'fait':''}" ${c.id===id?'aria-current="page"':''}><i aria-hidden="true">${finished(c)?'✓':''}</i><span>${esc(c.title)}${finished(c)?'<span hidden> · terminé</span>':''}</span></a>`).join(''):''
    }).join('')+(words.length?found.length?'':'<p role="status">Aucune fiche. Essayez un autre mot.</p>':`<h2>Vérifier</h2><a href="#${kind}/quiz" ${id==='quiz'?'aria-current="page"':''}><i aria-hidden="true">?</i><span>Testez-vous</span></a>`)
    const n=all.filter(finished).length
    el('compte').textContent=`${n} fiche${n>1?'s':''} sur ${all.length}`
    el('barre').value=100*n/all.length
  }
  function play(box,[from,to],title){
    box.innerHTML=`<video controls playsinline aria-label="${esc(title)}" src="/formation-${kind}.mp4"><track default kind="captions" srclang="fr" label="Français" src="/formation-${kind}.vtt"></video>`
    const v=box.firstElementChild
    v.onloadedmetadata=()=>{v.currentTime=from;v.play().catch(()=>{})}
    // Arrêt en fin de chapitre. Relancer la lecture continue la vidéo.
    let stop=to
    v.ontimeupdate=()=>{if(stop&&v.currentTime>=stop-.15&&v.currentTime<stop+1){stop=0;v.pause()}}
    v.onerror=()=>{box.outerHTML='<p role="status">Vidéo indisponible. Vérifiez votre connexion : les étapes ci-dessous restent lisibles.</p>'}
    v.focus()
  }
  function page(){
    const all=cards(),i=all.findIndex(c=>c.id===id),c=all[i],main=el('fiche')
    if(id==='quiz')return quiz(main)
    const clip=span(c.id),near=(d,label)=>all[i+d]?`<a class="bouton" href="#${kind}/${all[i+d].id}">${label} ${esc(all[i+d].title)}</a>`:'<span></span>'
    main.innerHTML=`<p class="partie">${esc(c.part)}</p><h1>${esc(c.title)}</h1><p class="but">${esc(c.goal)}</p>
      <figure class="ecran"><img src="/guide/${kind}-${c.id}.webp" width="960" height="540" alt="Écran « ${esc(c.title)} » avec des données fictives">${clip?`<button type="button" class="fort" data-play>▶ Voir en vidéo · ${time(clip[1]-clip[0])}</button>`:''}</figure>
      <div class="outils"><a class="bouton fort" href="/#${c.route}">Ouvrir cet écran</a></div>
      <div class="colonnes"><section><h2>Étapes</h2><ol class="etapes">${c.steps.map((s,n)=>`<li><label><input type="checkbox" data-step="${n}" ${ticks(c).includes(n)?'checked':''}><span>${esc(s)}</span></label></li>`).join('')}</ol></section>
      <section class="savoir"><h2>À savoir</h2><p>${esc(c.note)}</p></section></div>
      <div class="suite">${near(-1,'←')}${all[i+1]?near(1,'Suite :'):`<a class="bouton" href="#${kind}/quiz">Testez-vous</a>`}</div>`
    const img=main.querySelector('img');img.onerror=()=>{img.hidden=true}
    main.querySelector('[data-play]')?.addEventListener('click',()=>play(main.querySelector('.ecran'),clip,c.title))
    main.querySelectorAll('[data-step]').forEach(b=>b.onchange=()=>{
      done[kind+'/'+c.id]=[...main.querySelectorAll('[data-step]:checked')].map(x=>+x.dataset.step);keep();menu()
    })
  }
  function quiz(main){
    main.innerHTML=`<p class="partie">Vérifier</p><h1>Testez-vous</h1><p class="but">Six situations courantes. La réponse s’affiche aussitôt.</p>${guide().quiz.map(([q,list],n)=>`<fieldset><legend>${esc(q)}</legend>${list.map((a,k)=>`<label><input type="radio" name="q${n}" value="${k}">${esc(a)}</label>`).join('')}<p role="status"></p></fieldset>`).join('')}<p id="score" role="status"></p>`
    const good=new Map()
    main.querySelectorAll('fieldset').forEach((f,n)=>f.onchange=e=>{
      const [,,right,why,to]=guide().quiz[n],ok=+e.target.value===right;good.set(n,ok)
      f.querySelector('p').innerHTML=`<b class="${ok?'juste':'faux'}">${ok?'Exact.':'Pas tout à fait.'}</b> ${esc(why)} <a href="#${kind}/${to}">Revoir la fiche</a>`
      if(good.size===guide().quiz.length)el('score').textContent=`Résultat : ${[...good.values()].filter(Boolean).length} sur ${good.size}.`
    })
  }
  function paper(){
    el('papier').innerHTML=`<h1>Logis Pro Africa · ${esc(guide().titre)}</h1><p>Mode d’emploi</p>`+guide().parties.map(([p,list])=>`<section><h2>${esc(p)}</h2>${list.map(c=>`<article><h3>${esc(c[2])}</h3><p>${esc(c[3])}</p><ol>${c[4].map(s=>`<li>${esc(s)}</li>`).join('')}</ol><p><b>À savoir.</b> ${esc(c[5])}</p></article>`).join('')}</section>`).join('')
  }
  function open(focus){
    let [k,c]=decodeURIComponent(location.hash.slice(1)).split('/')
    if(lock)k=lock
    if(Object.hasOwn(LOGIS_GUIDE,k))kind=k
    id=c==='quiz'||cards().some(x=>x.id===c)?c:cards()[0].id
    el('domaine').textContent=guide().titre
    el('choix').hidden=!!lock
    el('choix').innerHTML=lock?'':Object.entries(LOGIS_GUIDE).map(([k,g])=>`<button type="button" data-kind="${k}" aria-pressed="${k===kind}">${k==='locatif'?'Locatif':'Foncier'}</button>`).join('')
    menu();page();paper()
    document.title=(id==='quiz'?'Testez-vous':cards().find(x=>x.id===id).title)+' · Mode d’emploi · Logis Pro Africa'
    if(focus){scrollTo(0,0);el('fiche').focus({preventScroll:true})}
    el('sommaire').querySelector('[aria-current]')?.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  el('choix').onclick=e=>{const k=e.target.closest('[data-kind]')?.dataset.kind;if(k){el('recherche').value='';location.hash=k+'/'+LOGIS_GUIDE[k].parties[0][1][0][0]}}
  el('recherche').oninput=menu
  el('zero').onclick=()=>{for(const k of Object.keys(done))if(k.startsWith(kind+'/'))delete done[k];keep();menu();page()}
  el('imprimer').onclick=()=>print()
  addEventListener('hashchange',()=>open(true))
  open(false)
})()
