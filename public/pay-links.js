// Liens de paiement (281, 282, 330) et accès réels aux portails locatifs (219, 220).
;(()=>{
  const {mount,none,tag,kpi}=landPilot.kit,{post,ask,when}=officeKit
  const TONES={ouvert:'info',payé:'ok','à traiter':'danger',expiré:'mute',annulé:'mute'},TRY={ouvert:'Ouvert chez Paystack, non confirmé',payé:'Confirmé','à traiter':'Somme reçue, à traiter',refusé:'Non ouvert','classé':'Classé'}
  let who=null,view=null,failed='',only=''
  const fresh=()=>{if(who!==sessionUser){who=sessionUser;view=null;failed='';only=''}}
  const rental=()=>state.service==='rental'||state.service!=='land'&&!isLandSpace()
  const isLandSpace=()=>state.service==='land'||!!state.transactionOnly
  const lead=()=>['manager','superadmin'].includes(sessionUser.role)
  const copy=async(text,b)=>{try{await navigator.clipboard.writeText(text)}catch{return toast('Copie impossible. Sélectionnez le texte.','error')}b.textContent='Copié'}
  const base=site=>site||location.origin
  const options=(list,on)=>list.map(([v,n])=>`<option value="${esc(v)}" ${String(v)===String(on??'')?'selected':''}>${esc(n)}</option>`).join('')
  async function load(){try{view=await api('pay-links');failed=''}catch(e){failed=e.message}if(page==='liens-paiement'&&!document.querySelector('dialog[open]'))render()}
  function render(){
    fresh()
    if(!view){mount(failed?`<section class="ls-panel"><p class="ls-warn" role="alert">${esc(failed)}</p><div><button type="button" class="btn" data-again>Réessayer</button></div></section>`:none('Lecture des liens de paiement…'),{again:()=>{failed='';render()}});if(!failed)load();return}
    const v=view,todo=v.liens.flatMap(l=>l.essais.filter(t=>t.state==='à traiter').map(t=>({l,t}))),rows=v.liens.filter(l=>!only||l.state===only)
    const root=mount(`<div class="ls-kpis">${kpi('Liens ouverts',v.liens.filter(l=>l.state==='ouvert').length,'À payer par vos clients')}${kpi('Payés',v.liens.filter(l=>l.state==='payé').length,'Écriture créée automatiquement')}${kpi('À traiter',todo.length,'Somme reçue, non affectée',todo.length?'bad':'')}</div>
      ${!v.pret?`<p class="ls-warn">Aucun paiement en ligne n’est possible : la clé Paystack n’est pas configurée. Il faut un contrat entre votre agence et Paystack.</p>`:v.essai?'<p class="ls-warn">Mode essai : aucune somme réelle n’est débitée.</p>':''}${!v.site?`<p class="ls-warn">Indiquez l’adresse publique de l’application dans Messagerie, Réglages : elle sert au lien envoyé au client.</p>`:''}
      <div class="lpi-bar">${v.pret?`<button type="button" class="btn primary" data-new>${icon('plus',16)} Créer un lien de paiement</button>`:''}${lead()?'<button type="button" class="btn" data-key>Régler la clé Paystack</button>':''}<label>État<select data-only>${options([['','Tous'],['ouvert','Ouverts'],['payé','Payés'],['à traiter','À traiter'],['expiré','Expirés'],['annulé','Annulés']],only)}</select></label></div>
      ${todo.length?`<section class="ls-panel"><header><h2>À traiter</h2><small>${todo.length}</small></header>${todo.map(({l,t})=>`<div class="ld-row"><b>${esc(l.label)} · ${money(l.amount)}</b><small>Payé le ${when(t.paidAt)} · ${esc(t.reference)}<br>${esc(t.note)}</small>${lead()?`<span class="ls-exports"><button type="button" class="btn" data-assign="${esc(t.reference)}">Imputer sur le solde actuel</button><button type="button" class="btn" data-close="${esc(t.reference)}">Classer</button></span>`:''}</div>`).join('')}</section>`:''}
      <section class="ls-panel"><header><h2>Liens</h2><small>${rows.length}</small></header>${rows.map(l=>{const last=l.essais[0];return `<div class="ld-row"><b>${esc(l.label)} · ${money(l.amount)}</b><small>Créé le ${when(l.created)} par ${esc(l.author)} · ${l.paid?'payé le '+when(l.paid):'valable jusqu’au '+when(l.expires)}${last?'<br>Dernier essai : '+esc(TRY[last.state]||last.state)+(last.note&&last.state!=='payé'?' · '+esc(last.note):''):''}</small>${tag(TONES[l.state]||'mute',l.state[0].toUpperCase()+l.state.slice(1))}<span class="ls-exports">${last?.state==='ouvert'?`<button type="button" class="btn" data-verify="${esc(last.reference)}">Vérifier</button>`:''}${l.state==='ouvert'?`<button type="button" class="btn" data-cancel="${l.id}">Annuler</button>`:''}</span></div>`}).join('')||none('Aucun lien.')}</section>
      <p class="ls-note">Le paiement se fait chez Paystack, par carte ou par compte mobile selon votre contrat. Le reçu n’est créé qu’après confirmation de Paystack au serveur. Les frais du prestataire ne sont pas déduits ici.</p>`,
      {new:()=>create(),key,verify:r=>act({action:'verify',reference:r},'Vérification faite'),cancel:id=>ask('Annuler ce lien ?','<p class="wide">Le client ne pourra plus payer avec ce lien. Un paiement déjà commencé apparaîtra dans À traiter.</p>','Annuler le lien',()=>act({action:'cancel',id:+id},'Lien annulé')),
        assign:r=>ask('Imputer cette somme ?','<p class="wide">Elle sera affectée aux échéances non réglées, de la plus ancienne à la plus récente.</p>','Imputer la somme',()=>act({action:'assign',reference:r},'Somme imputée')),close:r=>ask('Classer ce paiement','<label class="wide">Suite donnée<input name="suite" required minlength="5" maxlength="200" placeholder="Remboursé le…"></label>','Classer le paiement',f=>act({action:'close',reference:r,note:f.suite.value},'Paiement classé'))})
    root.querySelector('[data-only]').onchange=e=>{only=e.target.value;render()}
  }
  async function act(body,text){view=await post('pay-links',body);closeModal();toast(view.error||text,view.error?'error':undefined);if(page==='liens-paiement')render()}
  function key(){
    const v=view;if(v.source==='environnement')return toast('La clé est fixée par l’exploitant dans l’environnement.')
    const form=ask('Régler la clé Paystack',`<p class="wide">Copiez la clé secrète depuis votre compte Paystack. Elle est chiffrée et ne sera plus affichée.${v.fin?' Clé actuelle : …'+esc(v.fin)+'.':''}</p><label class="wide">Clé secrète<input name="secret" type="password" required maxlength="220" autocomplete="off" placeholder="sk_${v.essai?'test':'live'}_…"></label>${v.webhook?`<label class="wide">Adresse à saisir chez Paystack, rubrique Webhook<input readonly value="${esc(v.webhook)}"></label>`:''}${v.source?'<button type="button" class="btn wide" data-un>Retirer la clé</button>':''}`,'Enregistrer la clé',f=>act({action:'key',secret:f.secret.value},'Clé enregistrée'))
    const un=form.querySelector('[data-un]');if(un)un.onclick=()=>act({action:'unkey'},'Clé retirée').catch(e=>toast(e.message,'error'))
  }
  // Objets payables de l’espace courant.
  function targets(){
    const name=id=>state.contacts.find(c=>c.id===id)?.name||''
    if(!isLandSpace()&&state.leases?.length)return state.leases.filter(l=>rentMonths.schedule(state,l,today()).some(r=>r.balance)).map(l=>['loyer:'+l.id,name(l.tenantId)+' · '+(state.properties.find(p=>p.id===l.propertyId)?.name||'Bien')])
    const c=landGrid.ctx();return [...c.rows('ventes').filter(v=>!['Désistement','Option'].includes(v.etat)&&c.get('ventes','solde',v)>0).map(v=>['vente:'+v.id,'Vente '+v.reference+' · '+name(v.client)]),...c.rows('factures').filter(f=>f.type==='Facture'&&f.etat==='Émise'&&c.get('factures','reste',f)>0).map(f=>['facture:'+f.id,'Facture '+f.reference+' · '+name(f.client)])]
  }
  function create(preset){
    const list=targets();if(!list.length)return toast('Aucun loyer, vente ou facture à payer.','error')
    const form=ask('Créer un lien de paiement',`<label class="wide">Payer pour<select name="cible">${options(list,preset)}</select></label><label class="wide">Montant<select name="choix"></select></label><label class="wide">Validité<select name="duree">${options([[1,'1 jour'],[3,'3 jours'],[7,'7 jours'],[30,'30 jours']],7)}</select></label>`,'Créer le lien',async f=>{
      const [area,id]=f.cible.value.split(':'),r=await post('pay-links',{action:'create',area,target:+id,choice:JSON.parse(f.choix.value||'{}'),days:+f.duree.value});view=null;share(r)
    }),pick=form.elements.cible
    const quote=async()=>{
      const [area,id]=pick.value.split(':'),s=form.elements.choix,error=form.querySelector('[role=alert]');s.innerHTML='';error.textContent=''
      try{const q=await post('pay-links',{action:'quote',area,target:+id});if(pick.value!==area+':'+id)return;const due=q.choix.filter(c=>c.exigible).length;s.innerHTML=q.choix.map((c,i)=>`<option value='${JSON.stringify(c.mois?{mois:c.mois}:{type:c.type})}' ${c.mois?c.mois===Math.max(1,due)?'selected':'':i?'':'selected'}>${c.mois?accord(c.mois,'mois')+', jusqu’à '+fmtMonth(c.jusqua)+(c.exigible?', exigible':', d’avance'):esc(c.nom)} · ${money(c.montant)}</option>`).join('')}catch(e){error.textContent=e.message}
    };pick.onchange=quote;quote()
  }
  function share(r){
    const link=base(r.site)+'/paiement.html#'+r.token,text=(state.agency[0]?.name||'Votre agence')+' : '+r.libelle+', '+money(r.montant).replace(/[\u202f\u00a0]/g,' ')+'. Payez en ligne : '+link
    const root=modal('Lien de paiement prêt',`<div class="stack"><p><b>${esc(r.libelle)}</b><br>${money(r.montant)}</p><label>Lien<textarea readonly rows="3" data-secret>${esc(link)}</textarea></label><button type="button" class="btn primary" data-copy>Copier le lien</button><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">Ouvrir WhatsApp</a><a class="btn" href="sms:?body=${encodeURIComponent(text)}">Ouvrir les SMS</a><small>Vous choisissez le destinataire et envoyez vous-même. Ce lien ne sera plus affiché. Valable jusqu’au ${when(r.expire)}.</small></div>`)
    root.querySelector('[data-copy]').onclick=e=>copy(link,e.target);const box=el('dialog');box.addEventListener('close',()=>{if(page==='liens-paiement')render()},{once:true})
  }
  landPilot.add({'liens-paiement':render})

  // --- Accès aux portails locatifs ----------------------------------------------------------------------
  let access=null,owner=null
  async function accessPanel(host,contact){
    if(owner!==sessionUser){owner=sessionUser;access=null}
    if(!host||!lead()||(sessionUser.restrictions||[]).includes('exports'))return
    if(!access)try{access=await api('rental-access')}catch(e){host.innerHTML=`<p class="ls-warn" role="alert">${esc(e.message)}</p>`;return}
    if(!host.isConnected)return
    const c=state.contacts.find(x=>x.id===contact),mine=access.acces.find(a=>a.contact===contact),log=mine?access.journal.filter(j=>j.access===mine.id).slice(0,6):[]
    host.innerHTML=`<section class="panel lp-access" style="padding:18px 20px;margin-bottom:18px;display:grid;gap:10px"><h3>Accès de ${esc(c?.name||'')}</h3>${!mine?'<p>Cette personne n’a pas d’accès. Créez un lien personnel et un code pour qu’elle consulte son espace depuis son téléphone.</p>':`<p>${mine.expires<Date.now()?'Accès expiré':mine.blocked?'Accès bloqué après des codes faux':'Accès ouvert jusqu’au '+fmtDate(new Date(mine.expires).toISOString().slice(0,10))} · ${mine.seen?'dernière visite le '+when(mine.seen):'jamais ouvert'}</p>${log.length?`<ul>${log.map(j=>`<li>${when(j.at)} · ${esc(j.action)}${j.detail?' · '+esc(j.detail):''}</li>`).join('')}</ul>`:''}`}
      <div class="ls-exports"><button type="button" class="btn primary" data-open>${mine?'Remplacer l’accès':'Créer un accès'}</button>${mine?'<button type="button" class="btn" data-off>Retirer l’accès</button>':''}</div></section>`
    host.querySelector('[data-open]').onclick=()=>ask(mine?'Remplacer l’accès':'Créer un accès',`<p class="wide">${esc(c.name)} verra seulement ${c.role==='Locataire'?'ses baux, ses mois et ses quittances':'ses biens, ses loyers, ses dépenses et ses reversements'}.${mine?' L’ancien lien cessera de fonctionner.':''}</p><label class="wide">Durée<select name="jours">${options([[30,'30 jours'],[90,'3 mois'],[180,'6 mois'],[365,'1 an']],180)}</select></label>`,'Créer l’accès',async f=>{const r=await post('rental-access',{action:'invite',contact,days:+f.jours.value});access=null;secret(c.name,r);el('dialog').addEventListener('close',()=>accessPanel(host,contact),{once:true})})
    const off=host.querySelector('[data-off]');if(off)off.onclick=()=>ask('Retirer cet accès ?','<p class="wide">Le lien cesse de fonctionner tout de suite.</p>','Retirer l’accès',async()=>{access=await post('rental-access',{action:'revoke',id:mine.id});closeModal();toast('Accès retiré');accessPanel(host,contact)})
  }
  function secret(name,r){
    const link=base(r.site)+'/espace-locatif.html#'+r.token
    const root=modal('Accès créé · '+name,`<div class="stack"><p>Envoyez le lien par un moyen et le code par un autre. Ils ne seront plus affichés.</p>${r.site?'':'<p class="ls-warn">L’adresse publique n’est pas réglée : ce lien ne fonctionne que depuis ce poste.</p>'}<label>Lien<textarea data-secret readonly rows="3">${esc(link)}</textarea></label><button type="button" class="btn primary" data-link>Copier le lien</button><p class="lx-code">Code <strong>${r.code}</strong></p><button type="button" class="btn" data-code>Copier le code</button><small>Valable jusqu’au ${when(r.expires)}.</small></div>`)
    root.querySelector('[data-link]').onclick=e=>copy(link,e.target);root.querySelector('[data-code]').onclick=e=>copy(r.code,e.target)
  }
  window.rentalAccess=accessPanel
})()
