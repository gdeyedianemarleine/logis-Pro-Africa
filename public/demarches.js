// Page publique du cabinet · prestations, calcul de frais, délais constatés et questions fréquentes. Aucun compte, aucun cookie.
;(()=>{
  const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),nf=v=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:2}),money=v=>nf(v)+' FCFA'
  const token=location.hash.slice(1),nom=/^\/c\/([a-z0-9-]{3,40})$/.exec(location.pathname)?.[1],who=nom&&!token?{nomPage:nom}:{token},FIELDS={m2:'Surface (m²)',lots:'Nombre de lots',bornes:'Nombre de bornes',km:'Déplacement (km)'}
  // Repères généraux. Le cabinet publie ses propres réponses, qui passent avant.
  const BASE=[
    ['Qu’est-ce qu’un ACD ?','L’arrêté de concession définitive est l’acte par lequel l’administration attribue définitivement un terrain urbain. Il se demande auprès du guichet unique du foncier et de l’habitat.'],
    ['Une attestation villageoise suffit-elle ?','Non. Elle prouve une cession coutumière, mais elle ne remplace pas un titre délivré par l’administration. Faites vérifier le terrain avant de payer.'],
    ['Que vérifier avant d’acheter ?','L’identité du vendeur, le numéro du titre, l’état foncier récent, les limites sur le terrain, l’absence de litige et la concordance entre le plan et la surface réelle.'],
    ['Comment protéger une terre rurale ?','La loi n° 98-750 relative au domaine foncier rural prévoit une enquête, puis un certificat foncier individuel ou collectif. Rapprochez-vous de la sous-préfecture et de l’AFOR.'],
    ['À quoi sert un bornage contradictoire ?','Il fixe les limites en présence des voisins. Un géomètre-expert mesure, pose les bornes et rédige un procès-verbal que les parties signent.'],
    ['Le montant calculé ici est-il un devis ?','Non. C’est une estimation des honoraires du cabinet. Les taxes, timbres et droits de l’administration ne sont pas compris.']]
  let data
  async function call(more={}){
    let r
    try{r=await fetch('/api/public-page',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({...who,...more})})}catch{throw Error('Connexion interrompue. Réessayez.')}
    const out=await r.json().catch(()=>({}));if(!r.ok)throw Error(out.error||'Erreur '+r.status);return out
  }
  const ask=([q,r])=>`<details><summary>${esc(q)}</summary><p style="white-space:pre-line">${esc(r)}</p></details>`
  function inputs(){const t=data.tarifs.find(x=>x.id===+$('tarif').value);$('fields').innerHTML=t.champs.map(k=>`<label>${FIELDS[k]}<input name="${k}" inputmode="decimal" required></label>`).join('')||'<p class="soft">Prix forfaitaire.</p>';$('result').innerHTML=''}
  function draw(){
    const c=data.cabinet;$('title').textContent=c.nom||'Démarches foncières';document.title='Démarches foncières · '+(c.nom||'Logis Pro Africa');const m=$('main');m.className='';portalLook.apply(data.identite,c.nom)
    m.innerHTML=`<div><h1>Vos démarches foncières</h1><p class="soft">${esc([c.adresse,c.telephone,c.courriel].filter(Boolean).join(' · '))}</p></div>
    ${data.tarifs.length?`<section><h2>Estimer les honoraires</h2><form id="fee" style="display:grid;gap:14px"><label>Prestation<select id="tarif">${data.tarifs.map(t=>`<option value="${t.id}">${esc(t.nom)}${t.zone!=='Toutes'?' · '+esc(t.zone):''}</option>`).join('')}</select></label><div class="grid" id="fields"></div><div class="row"><button>Calculer</button></div><p class="error" role="alert"></p></form><div id="result" role="status"></div></section>`:''}
    ${data.terrains?.length?`<section id="lands"><h2>Terrains disponibles</h2><label>Commune<select id="town"><option value="">Toutes</option>${[...new Set(data.terrains.map(t=>t.commune).filter(Boolean))].map(c=>`<option>${esc(c)}</option>`).join('')}</select></label><div id="plots"></div></section>`:''}
    ${vitrine.block('Vues 360°',data.vues||[])}
    ${data.delais.length?`<section><h2>Délais constatés par le cabinet</h2><dl>${data.delais.map(d=>`<dt>${esc(d.procedure)}<br><small>${nf(d.count)} dossiers aboutis</small></dt><dd>${nf(d.median)} jours en général<br><small>8 dossiers sur 10 en ${nf(d.safe)} jours au plus</small></dd>`).join('')}</dl><p class="soft">Du dépôt à l’obtention, sur les dossiers passés. Ce n’est pas un engagement.</p></section>`:''}
    <section><h2>Questions fréquentes</h2>${[...data.questions.map(x=>[x.q,x.r]),...BASE].map(ask).join('')}<p class="soft">Informations générales. Elles ne remplacent ni un conseil juridique, ni la réponse de l’administration.</p></section>`
    if(data.tarifs.length)inputs()
    if(data.formulaire)contact()
    if(data.terrains?.length)plots()
  }
  // Terrains publiés par le cabinet. Le choix préremplit la demande ; rien n’est réservé.
  const place=t=>[t.ilot&&'Îlot '+t.ilot,'Lot '+t.lot].filter(Boolean).join(', ')
  function plots(all){
    const town=$('town').value,list=data.terrains.map((t,i)=>({...t,i})).filter(t=>!town||t.commune===town)
    $('plots').innerHTML=`<dl>${list.slice(0,all?500:20).map(t=>`<dt>${esc(place(t))}<br><small>${esc([t.programme,t.commune,t.usage].filter(Boolean).join(' · '))}</small></dt><dd>${nf(t.surface)} m²${t.prix?'<br>'+money(t.prix):''}${data.formulaire?`<br><button type="button" class="ghost" data-plot="${t.i}" aria-label="Demander ${esc(place(t))}">Demander</button>`:''}</dd>`).join('')}</dl>${!all&&list.length>20?`<button type="button" class="ghost" data-every>Voir les ${nf(list.length)} terrains</button>`:''}<p class="soft">Liste du cabinet à ce jour. Une demande ne réserve pas le terrain.</p>`
  }
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-every]'))return plots(true)
    const b=e.target.closest('[data-plot]'),f=$('ask');if(!b)return;if(!f){$('contact')?.scrollIntoView();return}
    const t=data.terrains[+b.dataset.plot],line='Je souhaite le terrain : '+place(t)+', '+t.programme+'.',msg=f.elements.message;if(!f.elements.commune.value)f.elements.commune.value=t.commune
    msg.value=[...msg.value.split('\n').filter(l=>l&&!l.startsWith('Je souhaite le terrain : ')),line].join('\n');f.elements.nom.focus()
  })
  // Demande de rappel · la saisie reste à l’écran en cas d’échec ; le ticket limite les envois automatiques.
  let ticket
  async function send(body){
    let r;try{r=await fetch('/api/public-contact',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({...who,...body})})}catch{throw Error('Connexion interrompue. Votre saisie est conservée, réessayez.')}
    const out=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(Error(out.error||'Erreur '+r.status),{status:r.status});return out
  }
  function contact(){
    const nom=esc(data.cabinet.nom||'le cabinet')
    $('main').firstElementChild.insertAdjacentHTML('afterend',`<section id="contact"><h2>Demander un terrain</h2><form id="ask" style="display:grid;gap:14px"><div class="grid"><label>Votre nom<input name="nom" required maxlength="120" autocomplete="name"></label><label>Téléphone<input name="telephone" type="tel" maxlength="30" autocomplete="tel"></label><label>Courriel<input name="courriel" type="email" maxlength="254" autocomplete="email"></label><label>Commune souhaitée<input name="commune" maxlength="80"></label><label>Surface minimale (m²)<input name="surface" inputmode="decimal"></label><label>Budget maximal (FCFA)<input name="budget" inputmode="numeric"></label></div><label>Votre demande<textarea name="message" maxlength="1500"></textarea></label>
      <label class="trap" aria-hidden="true">Ne pas remplir<input name="site" tabindex="-1" autocomplete="off"></label>
      <label class="consent"><input type="checkbox" name="accord" required><span>J’accepte que ${nom} enregistre ces informations pour répondre à ma demande. Je peux demander leur suppression au cabinet.</span></label><p class="soft">Un téléphone ou un courriel suffit. N’envoyez aucune pièce d’identité ici.</p><div class="row"><button>Envoyer ma demande</button></div><p class="error" role="alert"></p></form></section>`)
    send({action:'ticket'}).then(r=>ticket=r.ticket).catch(()=>{})
  }
  async function submit(f){
    const v=k=>f.elements[k].value.trim(),n=(k,name)=>{const s=v(k).replace(/[\s\u00a0\u202f]/g,'').replace(',','.');if(!s)return undefined;if(!Number.isFinite(+s)||+s<0){f.elements[k].focus();throw Error('Indiquez un nombre pour : '+name+'.')}return +s}
    if(!v('telephone')&&!v('courriel')){f.elements.telephone.focus();throw Error('Indiquez un téléphone ou un courriel.')}
    const body={nom:v('nom'),telephone:v('telephone'),courriel:v('courriel'),commune:v('commune'),surface:n('surface','surface'),budget:n('budget','budget'),message:v('message'),site:v('site'),accord:f.elements.accord.checked,origine:new URLSearchParams(location.search).get('origine')||'site'}
    if(!ticket){ticket=(await send({action:'ticket'})).ticket;await new Promise(r=>setTimeout(r,3200))}
    try{await send({...body,ticket})}catch(e){if(e.status===409&&/trop longtemps/.test(e.message)){ticket=null;return submit(f)}throw e}
    $('contact').innerHTML='<h2 tabindex="-1">Demande reçue</h2><p role="status">Le cabinet a enregistré votre demande. Il pourra vous rappeler.</p>';$('contact').firstElementChild.focus()
  }
  document.addEventListener('change',e=>{if(e.target.id==='tarif')inputs();if(e.target.id==='town')plots()})
  document.addEventListener('submit',async e=>{
    e.preventDefault();const f=e.target,b=f.querySelector('button'),error=f.querySelector('.error'),q={}
    if(f.id==='ask'){error.textContent='';b.disabled=true;try{await submit(f)}catch(err){error.textContent=err.message}finally{b.disabled=false}return}
    error.textContent='';$('result').innerHTML='';b.disabled=true
    try{
      for(const i of f.querySelectorAll('input')){const v=Number(i.value.replace(/[\s\u00a0\u202f]/g,'').replace(',','.'));if(!i.value.trim()||!Number.isFinite(v)||v<0){i.focus();throw Error('Indiquez un nombre pour : '+i.closest('label').textContent.trim()+'.')}q[i.name]=v}
      const r=await call({tarif:+$('tarif').value,...q})
      $('result').innerHTML=`<p class="total">${money(r.total)} TTC</p><dl>${r.lignes.map(l=>`<dt>${esc(l[0])}</dt><dd>${money(l[3])}</dd>`).join('')}${r.plancher?`<dt>Minimum du cabinet appliqué</dt><dd>${money(r.ht)}</dd>`:''}<dt>TVA 18 %</dt><dd>${money(r.tva)}</dd></dl><p class="soft">Estimation indicative, hors frais de l’administration. Demandez un devis au cabinet.</p>`
    }catch(err){error.textContent=err.message}finally{b.disabled=false}
  })
  document.addEventListener('click',e=>{const b=e.target.closest('[data-voir]');if(b)vitrine.open(b,data.vues,id=>vitrine.bytes({...who,vue:id}))})
  langue.heard(()=>{if(data?.vues?.length){vitrine.close();const old=document.querySelector('.medias');if(old)old.outerHTML=vitrine.block('Vues 360°',data.vues)}})
  call().then(r=>{data=r;draw()}).catch(e=>{$('main').innerHTML=`<section><h1>Page indisponible</h1><p>${esc(e.message)}</p></section>`})
})()
