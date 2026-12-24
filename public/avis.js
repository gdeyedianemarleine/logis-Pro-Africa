// Avis d’un client après la livraison de son dossier. Aucun compte, aucun cookie ; le lien ne sert qu’une fois.
;(()=>{
  const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),token=location.hash.slice(1)
  async function call(more={}){
    let r;try{r=await fetch('/api/avis',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,...more})})}catch{throw Error('Connexion interrompue. Votre saisie est conservée, réessayez.')}
    const out=await r.json().catch(()=>({}));if(!r.ok)throw Error(out.error||'Erreur '+r.status);return out
  }
  const scale=(name,text,low,high)=>`<fieldset class="card"><legend><strong>${text}</strong></legend><div class="scale">${Array.from({length:11},(_,i)=>`<label><input type="radio" name="${name}" value="${i}" required><span>${i}</span></label>`).join('')}</div><p class="soft">0 : ${low}. 10 : ${high}.</p></fieldset>`
  const thanks=d=>{$('main').innerHTML=`<section><h1 tabindex="-1">Merci pour votre avis</h1><p>${esc(d.cabinet||'Le cabinet')} a bien reçu votre réponse.</p>${d.telephone?`<p>Une question ? Appelez le ${esc(d.telephone)}.</p>`:''}</section>`}
  function draw(d){
    $('title').textContent=d.cabinet||'Votre avis';if(d.repondu)return thanks(d)
    $('main').innerHTML=`<form id="avis"><div><h1>Votre avis sur notre travail</h1><p class="soft">Dossier : ${esc(d.dossier)}</p></div>${scale('recommander','Recommanderiez-vous notre cabinet à un proche ?','pas du tout','certainement')}${scale('note','Quelle note donnez-vous à notre travail ?','très mauvais','excellent')}<label>Votre commentaire, facultatif<textarea name="avis" rows="5" maxlength="1500"></textarea></label><label class="consent"><input type="checkbox" name="rappel"><span>Je souhaite être rappelé par le cabinet.</span></label><p class="soft">Votre réponse est liée à votre dossier et lue par le cabinet seulement.</p><div class="row"><button>Envoyer mon avis</button></div><p class="error" role="alert"></p></form>`
    $('avis').onsubmit=async e=>{e.preventDefault();const f=e.target.elements,b=e.target.querySelector('button'),error=e.target.querySelector('.error');error.textContent='';b.disabled=true;try{thanks(await call({action:'repondre',recommander:+f.recommander.value,note:+f.note.value,avis:f.avis.value,rappel:f.rappel.checked}));$('main').querySelector('h1').focus()}catch(err){error.textContent=err.message;b.disabled=false}}
  }
  $('size').onclick=e=>e.target.setAttribute('aria-pressed',String(document.documentElement.classList.toggle('big')))
  call().then(draw).catch(e=>{$('main').innerHTML=`<section><h1>Enquête indisponible</h1><p>${esc(e.message)}</p></section>`})
})()
