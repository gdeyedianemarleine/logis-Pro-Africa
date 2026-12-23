// Vote d’un copropriétaire. Une fois la clôture faite, le résultat est recalculé ici, dans le navigateur du votant.
;(()=>{
  const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),nf=n=>Number(n).toLocaleString('fr-FR')
  if(location.hash.length>1){sessionStorage.setItem('vote',location.hash.slice(1));history.replaceState(null,'',location.pathname)}
  const token=sessionStorage.getItem('vote')||'',when=v=>new Date(v).toLocaleString('fr-FR',{dateStyle:'long',timeStyle:'short'});let code='',data=null
  async function call(more={}){
    let r
    try{r=await fetch('/api/vote',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,code,...more})})}catch{throw Error('Connexion interrompue. Réessayez : un vote déjà reçu ne sera pas compté deux fois.')}
    const out=await r.json().catch(()=>({}));if(!r.ok||out.refus)throw Error(out.refus||out.error||'Erreur '+r.status);return out
  }
  const hash=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,'0')).join('')
  async function verify(d){
    let prev=await hash('scrutin-'+d.scrutin);const totals=d.questions.map(()=>({Pour:0,Contre:0,Abstention:0}))
    for(const [i,c] of d.liste.entries()){const [b,rank,before,,weight,choices]=JSON.parse(c.texte);if(await hash(c.texte)!==c.empreinte||b!==d.scrutin||rank!==i+1||before!==prev)return false;choices.forEach((x,q)=>totals[q][x]+=weight);prev=c.empreinte}
    return prev===d.resultat.seal&&JSON.stringify(totals)===JSON.stringify(d.resultat.totals)&&(!d.recu||d.liste.some(c=>c.empreinte===d.recu))
  }
  const receipt=d=>d.recu?`<p><strong>Votre reçu de vote</strong><br><code style="overflow-wrap:anywhere">${esc(d.recu)}</code></p><small>Gardez-le. Après la clôture, il figure dans la liste des votes comptés.</small>`:''
  function draw(){
    const d=data,m=$('main');m.className='';$('quit').hidden=false;$('title').textContent=d.cabinet.nom||'Vote en ligne'
    const intro=`<div><h1>${esc(d.titre)}</h1><p class="soft">${esc(d.copropriete)} · ${esc(d.nom)}, lot ${esc(d.lots)}</p><p>Votre vote compte pour <strong>${nf(d.voix)} tantièmes</strong> sur ${nf(d.base)}.</p></div>`
    if(d.etat==='ouvert'&&!d.vote)m.innerHTML=intro+`<p>Vote ouvert jusqu’au <strong>${esc(when(d.cloture))}</strong>.</p><form id="ballot">${d.questions.map((q,i)=>`<fieldset class="card"><legend><strong>${i+1}. ${esc(q.resolution)}</strong></legend>${q.texte?`<p>${esc(q.texte)}</p>`:''}<p class="soft">Majorité : ${esc(q.majorite.toLowerCase())}</p><div class="choices">${['Pour','Contre','Abstention'].map(c=>`<label><input type="radio" name="q${i}" value="${c}" required> ${c}</label>`).join('')}</div></fieldset>`).join('')}<label class="sure"><input type="checkbox" name="sure" required> J’ai relu mes réponses. Je ne pourrai plus les modifier.</label><button>Envoyer mon vote</button><p class="error" role="alert"></p><small>Votre choix est nominatif : le syndic le verra après la clôture, pour le procès-verbal. Les autres copropriétaires verront les tantièmes et les choix, sans nom.</small></form>`
    else if(d.etat!=='clos')m.innerHTML=intro+`<section>${d.etat==='annulé'?`<h2>Vote annulé</h2><p>${esc(d.motif)}</p>`:d.vote?`<h2>Vote enregistré</h2><p>Reçu le ${esc(when(d.vote))}. Le résultat s’affichera ici après la clôture du ${esc(when(d.cloture))}.</p>`:'<h2>Vote terminé</h2><p>Le syndic doit encore établir le résultat.</p>'}${receipt(d)}</section>`
    else{
      m.innerHTML=intro+`<section><h2>Résultat</h2><p>${d.resultat.voters} votant${d.resultat.voters>1?'s':''} sur ${d.resultat.electors}, soit ${nf(d.resultat.weight)} tantièmes.</p>${d.questions.map((q,i)=>`<article class="item"><h3>${i+1}. ${esc(q.resolution)}</h3><dl>${['Pour','Contre','Abstention'].map(c=>`<dt>${c}</dt><dd>${nf(d.resultat.totals[i][c])}</dd>`).join('')}</dl></article>`).join('')}<p id="proof" role="status">Vérification du décompte…</p>${receipt(d)}<details><summary>Voir les votes comptés</summary>${d.liste.map(c=>{const v=JSON.parse(c.texte);return `<p><code style="overflow-wrap:anywhere">${esc(c.empreinte)}</code><br>${nf(v[4])} tantièmes · ${esc(v[5].join(', '))}</p>`}).join('')}</details></section>`
      const box=$('proof');if(!globalThis.crypto?.subtle)box.textContent='Ce navigateur ne peut pas vérifier le décompte sans connexion sécurisée.'
      else verify(d).then(ok=>{box.className=ok?'ok':'error';box.textContent=ok?'Décompte vérifié : vos tantièmes et tous les votes de la liste donnent bien ce résultat.':'Le décompte ne correspond pas à la liste. Contactez le syndic.'}).catch(()=>{box.textContent='Vérification impossible.'})
    }
  }
  document.addEventListener('submit',async e=>{
    e.preventDefault();const form=e.target,b=form.querySelector('button'),error=form.querySelector('.error');error.textContent='';b.disabled=true
    try{
      if(form.id==='enter'){if(!token)throw Error('Lien incomplet. Ouvrez le lien complet reçu du syndic.');code=form.elements.code.value.trim();data=await call()}
      else data=await call({action:'voter',choix:data.questions.map((_,i)=>form.elements['q'+i].value)})
      draw();scrollTo(0,0)
    }catch(err){error.textContent=err.message;b.disabled=false}
  })
  $('size').onclick=()=>$('size').setAttribute('aria-pressed',document.documentElement.classList.toggle('big'))
  $('quit').onclick=()=>{sessionStorage.removeItem('vote');location.replace('/vote.html')}
})()
