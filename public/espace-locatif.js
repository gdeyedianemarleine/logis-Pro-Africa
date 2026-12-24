// Espace du propriétaire et du locataire. Aucun compte, aucun cookie : un lien personnel et un code remis à part.
;(()=>{
  const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
  if(location.hash.length>1){sessionStorage.setItem('espace-locatif',location.hash.slice(1));history.replaceState(null,'',location.pathname)}
  const token=sessionStorage.getItem('espace-locatif')||'',fcfa=n=>Number(n).toLocaleString('fr-FR')+' FCFA',date=d=>d?d.slice(0,10).split('-').reverse().join('/'):'—'
  const month=m=>{const s=new Date(m+'-15T12:00:00Z').toLocaleDateString('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'});return s[0].toUpperCase()+s.slice(1)}
  let code='',data=null,timer
  async function call(more={}){
    let r
    try{r=await fetch('/api/rent-portal',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,code,...more})})}catch{throw Error('Connexion interrompue. Réessayez.')}
    const out=await r.json().catch(()=>({}));if(!r.ok||out.refus)throw Error(out.refus||out.error||'Erreur '+r.status);return out
  }
  const facts=l=>`<dl>${l.filter(x=>x[1]!==null&&x[1]!==undefined&&x[1]!=='').map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`,tag=(tone,s)=>`<span class="tag ${tone}">${esc(s)}</span>`
  const table=(head,rows)=>`<div class="scroll" tabindex="0" role="region" aria-label="${esc(head[0])}"><table><thead><tr>${head.map((h,i)=>`<th scope="col"${i?' class="n"':''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((c,i)=>`<td${i?' class="n"':''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  function owner(){
    const t=data.totaux,free=data.biens.filter(b=>!b.loue).length
    return `<section><div class="row"><h2>Résultat de l’année</h2><label>Année<select id="year">${data.annees.map(y=>`<option ${y===data.annee?'selected':''}>${y}</option>`).join('')}</select></label></div>
      <p class="total">${fcfa(t.net)}</p><p class="soft">Net après dépenses et commission de l’agence</p>${facts([['Loyers encaissés',fcfa(t.encaisse)],['Recettes meublées',t.meuble?fcfa(t.meuble):''],['Dépenses à votre charge',fcfa(t.depenses)],['Commission de l’agence',fcfa(t.commission)],['Loyers sans mandat connu',t.sansMandat?fcfa(t.sansMandat):'']])}
      ${data.rendement?`<p><strong>Rentabilité nette : ${data.rendement.taux.toLocaleString('fr-FR')} %</strong><br><small>Net de l’année rapporté à la valeur des biens communiquée à l’agence, ${fcfa(data.rendement.valeur)}.</small></p>`:'<p class="soft">La rentabilité s’affiche quand l’agence a enregistré la valeur de tous vos biens.</p>'}
      <div class="row"><button type="button" data-file="releve">Télécharger le relevé en PDF</button></div><p class="error" role="alert"></p></section>
    <section><h2>Vos biens</h2><p class="soft">${data.biens.length} bien${data.biens.length>1?'s':''}${free?', dont '+free+' libre'+(free>1?'s':''):''}</p><div class="grid">${data.biens.map(b=>`<article class="item"><h3>${esc(b.nom)}</h3><p class="soft">${esc(b.adresse)}</p>${tag(!b.loue?'warn':b.retard?'bad':'ok',!b.loue?'Libre':b.retard?'Loyer en retard':'Loué, à jour')}${facts([['Loyer mensuel',fcfa(b.loyer)],['Fin du bail',b.fin&&date(b.fin)],['Loyers en retard',b.retard?fcfa(b.retard):''],['Encaissé dans l’année',fcfa(b.encaisse)]])}</article>`).join('')||'<p class="soft">Aucun bien.</p>'}</div></section>
    <section><h2>Mois par mois</h2>${table(['Mois','Loyers dus','Encaissés','Net'],data.mois.map(m=>[month(m.mois),fcfa(m.attendu),fcfa(m.encaisse),fcfa(m.net)]))}</section>
    <section><h2>Reversements reçus</h2>${data.reversements.length?table(['Date','Mode','Montant'],data.reversements.map(r=>[date(r.date),esc([r.mode,r.reference].filter(Boolean).join(' · ')),fcfa(r.montant)])):'<p class="soft">Aucun reversement enregistré cette année.</p>'}</section>
    <section><h2>Dépenses à votre charge</h2>${data.depenses.length?table(['Date','Nature','Montant'],data.depenses.map(r=>[date(r.date),esc(r.nature),fcfa(r.montant)])):'<p class="soft">Aucune dépense enregistrée cette année.</p>'}</section>`
  }
  function tenant(){
    return data.baux.map(b=>`<section><div class="row"><div><h2>${esc(b.bien)}</h2><p class="soft">${esc(b.adresse)}</p></div>${tag(b.du?'bad':'ok',b.du?'Loyer à régler':'À jour')}</div>
      <p class="total">${fcfa(b.du)}</p><p class="soft">${b.du?'Reste à payer à ce jour':'Rien à payer à ce jour'}</p>${facts([['Loyer mensuel',fcfa(b.loyer)],['Échéance','Le '+b.jour+' de chaque mois'],['Bail','Du '+date(b.debut)+' au '+date(b.fin)],['Dépôt de garantie',b.depot?fcfa(b.depot):'']])}
      ${b.payables.length?data.enLigne?`<form data-pay="${b.id}"><label>Mois à payer<select name="mois">${b.payables.map((p,i)=>`<option value="${i+1}">${i?'De '+esc(month(b.payables[0].mois).toLowerCase())+' à '+esc(month(p.mois).toLowerCase()):esc(month(p.mois))} · ${fcfa(b.payables.slice(0,i+1).reduce((n,x)=>n+x.montant,0))}</option>`).join('')}</select></label><div class="row"><button>Payer en ligne</button></div><p class="error" role="alert"></p><small>Vous serez dirigé vers la page de paiement. Votre quittance apparaît ici dès que le paiement est confirmé.</small></form>`:'<p class="soft">Le paiement en ligne n’est pas ouvert. Réglez votre loyer auprès de l’agence.</p>':''}</section>
      <section><h2>Quittances et reçus</h2>${b.recus.map(r=>`<div class="row"><div><strong>${esc(month(r.mois))}</strong> · ${fcfa(r.montant)}<br><small>${esc(r.numero)} · ${date(r.date)} · ${esc(r.mode)}${r.solde?' · paiement partiel':''}</small></div>${r.rejete?tag('bad','Chèque rejeté'):`<button type="button" class="plain" data-file="quittance" data-id="${r.id}" aria-label="Télécharger ${esc(r.numero)}">Télécharger</button>`}</div>`).join('')||'<p class="soft">Aucun paiement enregistré.</p>'}<p class="error" role="alert"></p></section>
      <section><details><summary>Voir tous les mois</summary>${table(['Mois','Loyer','Payé','Reste'],b.mois.map(m=>[esc(month(m.month)),fcfa(m.amount),fcfa(m.paid),fcfa(m.rest)]))}</details></section>`).join('')||'<section><p>Aucun bail n’est rattaché à cet accès.</p></section>'
  }
  function draw(){
    const m=$('main'),c=data.cabinet;m.className='';$('quit').hidden=false;$('title').textContent=c.nom||'Votre espace'
    m.innerHTML=`<div><h1>${esc(data.nom)}</h1><p class="soft">Situation au ${date(data.date)} · accès ouvert jusqu’au ${new Date(data.expire).toLocaleDateString('fr-FR')}</p></div>${data.profil==='Propriétaire'?owner():tenant()}
      <section><h2>Joindre l’agence</h2><p>${esc([c.nom,c.adresse].filter(Boolean).join(' · '))}</p><div class="row">${c.telephone?`<a class="link" href="tel:${esc(c.telephone.replace(/[^+\d]/g,''))}">Appeler le ${esc(c.telephone)}</a>`:''}${c.courriel?`<a class="link" href="mailto:${esc(c.courriel)}">Écrire à ${esc(c.courriel)}</a>`:''}</div></section>
      <p class="soft">Ces informations viennent des écritures de l’agence. Signalez-lui toute erreur.</p>`
    clearTimeout(timer);timer=setTimeout(()=>location.reload(),15*60000)
  }
  document.addEventListener('submit',async e=>{
    e.preventDefault();const form=e.target,b=e.submitter||form.querySelector('button'),error=form.querySelector('.error');error.textContent='';b.disabled=true
    try{
      if(form.id==='enter'){if(!token)throw Error('Lien incomplet. Ouvrez le lien complet reçu de l’agence.');code=form.elements.code.value.trim();data=await call();draw()}
      else{const r=await call({action:'payer',bail:+form.dataset.pay,mois:+form.elements.mois.value});location.href='/paiement.html#'+r.lien}
    }catch(err){error.textContent=err.message}finally{b.disabled=false}
  })
  document.addEventListener('click',async e=>{
    const b=e.target.closest('button');if(!b)return
    if(b.id==='size'){const on=document.documentElement.classList.toggle('big');b.setAttribute('aria-pressed',on)}
    if(b.id==='quit'){sessionStorage.removeItem('espace-locatif');code='';data=null;location.replace('/espace-locatif.html')}
    if(b.dataset.file){
      const error=b.closest('section').querySelector('.error');error.textContent='';b.disabled=true
      try{
        const f=await call({action:b.dataset.file,...(b.dataset.id?{id:+b.dataset.id}:{annee:data.annee})}),raw=atob(f.data),a=document.createElement('a')
        a.href=URL.createObjectURL(new Blob([Uint8Array.from(raw,c=>c.charCodeAt(0))],{type:f.type}));a.download=f.nom;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
      }catch(err){error.textContent=err.message}finally{b.disabled=false}
    }
  })
  document.addEventListener('change',async e=>{if(e.target.id!=='year')return;const s=e.target;s.disabled=true;try{data=await call({action:'voir',annee:+s.value});draw();$('year').focus()}catch(err){s.disabled=false;s.closest('section').querySelector('.error').textContent=err.message}})
})()
