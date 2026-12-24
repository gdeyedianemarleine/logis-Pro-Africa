// Page du payeur. Le montant, le libellé et l’état viennent du serveur ; la carte ou le compte mobile est saisi chez Paystack.
;(()=>{
  const main=document.getElementById('main'),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),fcfa=n=>Number(n).toLocaleString('fr-FR')+' FCFA'
  if(location.hash.length>1)sessionStorage.setItem('paiement',location.hash.slice(1))
  const back=new URLSearchParams(location.search).get('reference');history.replaceState(null,'',location.pathname)
  const token=sessionStorage.getItem('paiement')||'';let mail=''
  async function call(body){
    let r
    try{r=await fetch('/api/pay-page',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}catch{throw Error('Connexion interrompue. Réessayez.')}
    const out=await r.json().catch(()=>({}));if(!r.ok)throw Error(out.error||'Erreur '+r.status);return out
  }
  const phone=c=>c?.telephone?` <a class="link" href="tel:${esc(c.telephone.replace(/[^+\d]/g,''))}">Appeler l’agence</a>`:''
  function draw(d,error=''){
    document.getElementById('title').textContent=d.cabinet.nom||'Paiement en ligne'
    const paid=d.etat==='payé',held=d.etat==='à traiter',open=d.etat==='ouvert'
    const word=paid?['ok','Paiement reçu','Merci. L’agence a enregistré votre paiement et votre reçu.']:held?['warn','Paiement reçu, à vérifier','L’agence a bien reçu la somme. Elle vérifie à quoi l’affecter. Ne payez pas une seconde fois.']:open?null:['bad','Lien fermé','Ce lien n’est plus valable. Demandez-en un nouveau à l’agence.']
    main.innerHTML=`<section><h1>${esc(d.libelle)}</h1><p class="total">${fcfa(d.montant)}</p>${d.essai?'<p class="warn"><strong>Mode essai : aucune somme réelle n’est débitée.</strong></p>':''}
      ${d.retour==='non confirmé'&&open?'<p class="warn" role="status"><strong>Paiement non confirmé.</strong> Si vous venez de payer, patientez puis vérifiez. Ne payez pas une seconde fois avant cette vérification.</p>':''}
      ${word?`<p class="${word[0]}" role="status"><strong>${word[1]}</strong></p><p>${word[2]}</p>`:d.pret?`<form><label>Votre courriel<input type="email" name="courriel" required maxlength="254" autocomplete="email" value="${esc(mail)}"></label><button>Payer ${fcfa(d.montant)}</button><p class="error" role="alert">${esc(error)}</p><small>Vous allez quitter ce site pour Paystack, qui reçoit votre courriel, le montant et la référence. Vos données de carte ou de compte mobile ne passent pas par l’agence.</small></form>`:'<p>Le paiement en ligne n’est pas disponible pour le moment. Contactez l’agence.</p>'}
      ${back&&open?'<button type="button" class="plain" id="again">Vérifier mon paiement</button>':''}<p>${phone(d.cabinet)}</p></section>`
    const form=main.querySelector('form');if(form){
      form.elements.courriel.oninput=e=>{mail=e.target.value}
      form.onsubmit=async e=>{
        e.preventDefault();const b=form.querySelector('button');b.disabled=true;form.querySelector('.error').textContent=''
        try{
          const r=await call({token,action:'payer',email:form.elements.courriel.value.trim()})
          if(!r.url)return draw(r)
          const u=new URL(r.url);if(u.protocol!=='https:'||u.hostname!=='checkout.paystack.com')throw Error('Adresse de paiement inattendue. Paiement interrompu.')
          location.assign(u.href)
        }catch(err){form.querySelector('.error').textContent=err.message;b.disabled=false}
      }
    }
    const again=document.getElementById('again');if(again)again.onclick=start
  }
  async function start(){
    try{
      const d=back?await call({action:'retour',reference:back}):token?await call({token}):null
      if(!d)throw Error('Lien incomplet. Ouvrez le lien complet reçu de l’agence.')
      if(!token&&d.etat==='ouvert')d.pret=false
      draw(d)
    }catch(err){main.innerHTML=`<section><h1>Paiement</h1><p class="error" role="alert">${esc(err.message)}</p><button type="button" id="again">Réessayer</button></section>`;document.getElementById('again').onclick=start}
  }
  start()
})()
