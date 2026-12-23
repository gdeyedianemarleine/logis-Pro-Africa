// Espace partenaire · notaire, banque, diaspora, client ou promoteur. Aucun compte, aucun cookie.
;(()=>{
  const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
  // Le jeton quitte la barre d’adresse ; l’onglet le garde pour un rechargement. Le code n’est jamais conservé.
  if(location.hash.length>1){sessionStorage.setItem('portail',location.hash.slice(1));history.replaceState(null,'',location.pathname)}
  const token=sessionStorage.getItem('portail')||'',EN={
    'À accepter ou refuser':'To accept or decline','Refusé':'Declined','Répondre au document':'Answer this document','Téléchargez d’abord le document.':'Download the document first.','J’ai lu ce document et j’accepte ses termes.':'I have read this document and accept its terms.','Accepter le document':'Accept the document','Confirmez avoir lu le document.':'Confirm that you have read the document.','Document accepté.':'Document accepted.','Document refusé.':'Document declined.','Document accepté':'Document accepted','Document refusé':'Document declined',
    'Montant à payer':'Amount to pay','Payer en ligne':'Pay online','Solde complet':'Full balance',    'Espace partenaire':'Partner area','Texte agrandi':'Larger text','Fermer':'Close','Votre espace':'Your area','Saisissez le code à huit chiffres que le cabinet vous a remis séparément.':'Enter the eight-digit code the firm gave you separately.','Code d’accès':'Access code','Ouvrir':'Open',
    'Terrains':'Plots','Dossiers':'Files','Achats':'Purchases','Lotissements':'Developments','Écrire au cabinet':'Contact the firm','Échanges':'Messages','Documents':'Documents','Surface':'Area','Surface levée':'Surveyed area','Titre':'Title','N° du titre':'Title no.','Contrôle du titre':'Title check','Lotissement':'Development','Commune':'District','Alertes internes':'Internal alerts','Aucune alerte enregistrée':'No alert recorded',
    'Étape':'Step','Déposé le':'Filed on','Échéance prévue':'Expected date','Obtenu le':'Obtained on','Pièces manquantes':'Missing documents','Complément demandé par le service':'The office asked for more documents','Prix':'Price','Réglé':'Paid','Reste':'Balance','Exigible à ce jour':'Due to date','Prochaines échéances':'Next instalments','Voir les échéances':'Show instalments','Lots':'Plots','Vendu':'Sold','Encaissé':'Collected',
    'Votre besoin':'What you need','Message simple':'Simple message','Concerne':'About','Aucun élément précis':'Nothing in particular','Message':'Message','Envoyer':'Send','Joindre un document':'Attach a document','Télécharger':'Download','Réponse du cabinet':'Reply from the firm','Aucun échange pour le moment.':'No message yet.','Aucun document pour le moment.':'No document yet.','Envoyé par vous':'Sent by you','Envoyé par le cabinet':'Sent by the firm','Accès ouvert jusqu’au':'Access open until','Imprimer':'Print',
    'Nouveau':'New','En cours':'In progress','Traité':'Done','Refusé':'Declined','Images JPEG, PNG, WebP ou PDF, 700 Ko au maximum.':'JPEG, PNG, WebP images or PDF, 700 KB maximum.','Envoyé au cabinet.':'Sent to the firm.','Document déposé.':'Document uploaded.','Évaluation validée':'Validated valuation','Valeur':'Value','Valeur de liquidation':'Forced-sale value','Fichier trop lourd : 700 Ko au maximum.':'File too large: 700 KB maximum.','Lien incomplet. Ouvrez le lien complet reçu du cabinet.':'Incomplete link. Open the full link sent by the firm.',
    'Ces informations viennent des registres du cabinet. Elles ne remplacent ni un état foncier, ni un titre délivré par l’administration.':'This information comes from the firm’s own records. It does not replace a land registry statement or a title issued by the authorities.',
    'Certificat de localisation':'Location certificate','Bornage':'Boundary survey','Dossier technique':'Technical file','État foncier':'Land registry statement','Mutation':'Title transfer','Expertise immobilière':'Property valuation','Contre-expertise':'Second valuation','Garantie hypothécaire':'Mortgage security','Vérification foncière':'Land check','Visite du terrain':'Site visit','Photos ou vidéo du terrain':'Photos or video of the plot','Procuration à préparer':'Power of attorney to prepare','Point sur le dossier':'File update','Rendez-vous à distance':'Remote appointment','Rendez-vous':'Appointment','Devis':'Quote','Copie d’un document':'Copy of a document','Point commercial':'Sales update','Plan de lotissement':'Development plan','Récolement':'As-built check',
    'Devis et factures':'Quotes and invoices','Émis le':'Issued on','Valable jusqu’au':'Valid until','À régler avant':'Due before','Montant hors taxe':'Amount before tax','Remise':'Discount','TVA':'VAT','Débours':'Expenses','Total':'Total','Envoyé':'Sent','Accepté':'Accepted','Émise':'Issued','Répondre au devis':'Answer this quote','Votre nom complet':'Your full name','J’ai lu ce devis et j’accepte son montant.':'I have read this quote and accept its amount.','Accepter le devis':'Accept the quote','Refuser':'Decline','Motif, seulement pour refuser':'Reason, only to decline','Devis accepté.':'Quote accepted.','Devis refusé.':'Quote declined.','Devis expiré':'Quote expired',
    'Votre accord est daté et conservé par le cabinet. Ce n’est pas une signature électronique qualifiée.':'Your agreement is dated and kept by the firm. It is not a qualified electronic signature.','Confirmez avoir lu le devis.':'Confirm that you have read the quote.',
    'Prendre rendez-vous':'Book an appointment','Vos rendez-vous':'Your appointments','Créneau':'Time slot','Objet du rendez-vous':'Purpose of the appointment','Réserver':'Book','Annuler ce rendez-vous':'Cancel this appointment','Rendez-vous réservé.':'Appointment booked.','Rendez-vous annulé.':'Appointment cancelled.','Aucun créneau libre pour le moment. Écrivez au cabinet.':'No free slot for now. Write to the firm.','Au cabinet':'At the firm','Sur le terrain':'On site','À distance':'Remote','Heure d’Abidjan':'Abidjan time','Afficher':'Show','Tous les comptes':'All accounts','Compte':'Account','Accord':'Agreement','Devis accepté':'Quote accepted','Devis refusé':'Quote declined','Annulation':'Cancellation',
    'Constitution':'Preparation','Levé':'Survey','Dessin':'Drawing','Déposé':'Filed','En instruction':'Under review','Signature':'Signature','Obtenu':'Obtained','Remis':'Handed over','Sécurisé':'Low risk','À vérifier':'To check','Risque élevé':'High risk','Litigieux':'Disputed','Conforme':'Compliant','Non conforme':'Not compliant','À faire':'To do','Demandé':'Requested','Aucun':'None','Oui':'Yes','Non':'No'
  }
  let account='',english=/^en/i.test(navigator.language||''),code='',data=null,timer
  const t=s=>english?EN[s]??s:s,loc=()=>english?'en-GB':'fr-FR',nf=(v,d=0)=>Number(v).toLocaleString(loc(),{maximumFractionDigits:d}),money=v=>nf(v)+' FCFA',date=d=>d?new Date(d.length>10?d:d+'T12:00:00').toLocaleDateString(loc()):'—'
  async function call(more={}){
    let r
    try{r=await fetch('/api/portal',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,code,...more})})}catch{throw Error(english?'No connection. Try again.':'Connexion interrompue. Réessayez.')}
    const out=await r.json().catch(()=>({}));if(!r.ok)throw Error(out.error||'Erreur '+r.status);return out
  }
  function chrome(){
    document.documentElement.lang=english?'en':'fr'
    for(const [id,s] of [['size','Texte agrandi'],['quit','Fermer'],['hello','Votre espace'],['intro','Saisissez le code à huit chiffres que le cabinet vous a remis séparément.'],['codeLabel','Code d’accès'],['open','Ouvrir']])if($(id))$(id).textContent=t(s)
    $('title').textContent=data?.cabinet.nom||t('Espace partenaire');$('lang').textContent=english?'Français':'English';$('lang').lang=english?'fr':'en'
  }
  const facts=list=>`<dl>${list.filter(x=>x[1]!==null&&x[1]!==undefined&&x[1]!=='').map(([k,v])=>`<dt>${esc(t(k))}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`
  const tone={Sécurisé:'ok','À vérifier':'warn','Risque élevé':'bad',Litigieux:'bad',Nouveau:'warn','En cours':'warn',Traité:'ok',Refusé:'bad',Envoyé:'warn',Accepté:'ok',Émise:'ok','Devis expiré':'bad'},tag=s=>`<span class="tag ${tone[s]||''}">${esc(t(s))}</span>`
  const payer=(type,id,choix)=>`<form data-payer="${type}:${id}" style="display:grid;gap:10px">${choix.length>1?`<label>${esc(t('Montant à payer'))}<select name="choix">${choix.map(([k,n,v])=>`<option value="${k}">${esc(t(n))} · ${money(v)}</option>`).join('')}</select></label>`:''}<button>${esc(t('Payer en ligne'))}</button><p class="error" role="alert"></p></form>`
  const block=(name,list,html)=>list.length?`<section><h2>${esc(t(name))}</h2><div class="grid">${list.map(html).join('')}</div></section>`:''
  function draw(message=''){
    chrome();const m=$('main'),only=l=>account?l.filter(x=>x.compte===account):l,many=data.comptes.length>1,owner=x=>many&&x.compte?`<p class="soft">${esc(x.compte)}</p>`:'',draft=m.querySelector('textarea')?.value||'';m.className='';$('quit').hidden=false
    m.innerHTML=`<div><h1>${esc(data.nom)}</h1><p class="soft">${esc(t('Accès ouvert jusqu’au'))} ${esc(new Date(data.expire).toLocaleDateString(loc()))}${data.cabinet.telephone?' · '+esc(data.cabinet.telephone):''}</p></div>
    ${message?`<p role="status" class="ok"><strong>${esc(t(message))}</strong></p>`:''}
    ${many?`<section><label>${esc(t('Afficher'))}<select id="account"><option value="">${esc(t('Tous les comptes'))}</option>${data.comptes.map(c=>`<option ${c===account?'selected':''}>${esc(c)}</option>`).join('')}</select></label></section>`:''}
    ${block('Dossiers',only(data.dossiers),d=>`<article class="item"><h3>${esc(d.objet)}</h3>${owner(d)}<ol class="steps" role="img" aria-label="${esc(t('Étape')+' '+(d.rang+1)+' / '+data.etapes.length+' · '+t(d.etape))}">${data.etapes.map((_,i)=>`<li${i<=d.rang?' class="on"':''}></li>`).join('')}</ol><p><strong>${esc(t(d.complement?'Complément demandé par le service':d.etape))}</strong></p>${facts([['Commune',d.commune],['Déposé le',d.depot&&date(d.depot)],[d.obtenu?'Obtenu le':'Échéance prévue',(d.obtenu||d.echeance)&&date(d.obtenu||d.echeance)],['Pièces manquantes',d.manquantes]])}</article>`)}
    ${block('Terrains',only(data.parcelles),p=>`<article class="item"><h3>${esc(p.nom)}</h3>${owner(p)}${p.niveau?tag(p.niveau):''}${facts([['Commune',p.commune],['Lotissement',[p.lotissement,p.ilot&&'îlot '+p.ilot,p.lot&&'lot '+p.lot].filter(Boolean).join(', ')],['Titre',t(p.titre)],['N° du titre',p.numero],['Contrôle du titre',t(p.controle)],['Surface',p.surface&&nf(p.surface,1)+' m²'],['Surface levée',p.levee&&nf(p.levee,1)+' m²']])}
      ${p.alertes?`<div><strong>${esc(t('Alertes internes'))}</strong>${p.alertes.length?`<ul lang="fr">${p.alertes.map(a=>`<li>${esc(a)}</li>`).join('')}</ul>`:`<p>${esc(t('Aucune alerte enregistrée'))}</p>`}</div>`:''}${(p.evaluations||[]).map(e=>`<div><strong>${esc(t('Évaluation validée'))} · ${esc(e.objet)}</strong>${facts([['Valeur',e.comparaison&&money(e.comparaison)],['Valeur de liquidation',e.liquidation&&money(e.liquidation)]])}</div>`).join('')}</article>`)}
    ${block('Devis et factures',only(data.factures),f=>`<article class="item"><h3>${esc(f.reference)}</h3>${owner(f)}${tag(f.type==='Devis'&&f.etat==='Envoyé'&&!f.ouvert?'Devis expiré':f.etat)}${facts([['Votre besoin',t(f.prestation)],['Émis le',f.date&&date(f.date)],[f.type==='Devis'?'Valable jusqu’au':'À régler avant',f.echeance&&date(f.echeance)],['Montant hors taxe',money(f.ht)],['Remise',f.remise&&nf(f.remise,2)+' %'],['TVA',nf(f.tva,2)+' %'],['Débours',f.debours&&money(f.debours)],['Total',money(f.total)],['Reste',f.reste!==null&&money(f.reste)]].filter(x=>x[1]))}
      ${f.ouvert?`<details><summary>${esc(t('Répondre au devis'))}</summary><form data-quote="${f.id}" style="display:grid;gap:12px;margin-top:12px"><label>${esc(t('Votre nom complet'))}<input name="nom" required maxlength="120" autocomplete="name"></label><label class="tick"><input type="checkbox" name="lu"> <span>${esc(t('J’ai lu ce devis et j’accepte son montant.'))}</span></label><button value="oui">${esc(t('Accepter le devis'))}</button><label>${esc(t('Motif, seulement pour refuser'))}<input name="motif" maxlength="500"></label><button value="non" class="plain">${esc(t('Refuser'))}</button><p class="error" role="alert"></p><small>${esc(t('Votre accord est daté et conservé par le cabinet. Ce n’est pas une signature électronique qualifiée.'))}</small></form></details>`:''}${data.enLigne&&f.type==='Facture'&&f.etat==='Émise'&&f.reste>0?payer('facture',f.id,[]):''}</article>`)}
    ${block('Achats',only(data.ventes),v=>`<article class="item"><h3>${esc(v.reference)}</h3>${owner(v)}${v.prix?`<progress max="${v.prix}" value="${Math.min(v.prix,Math.max(0,v.encaisse))}" aria-label="${esc(t('Réglé'))}"></progress>`:''}${facts([['Prix',money(v.prix)],['Réglé',money(v.encaisse)],['Reste',money(v.solde)],['Exigible à ce jour',money(v.exigible)]])}${v.echeances.length?`<details><summary>${esc(t('Voir les échéances'))}</summary>${facts(v.echeances.map(e=>[date(e.date),money(e.amount)]))}</details>`:''}${data.enLigne&&v.solde>0&&!['Désistement','Option'].includes(v.etat)?payer('vente',v.id,[...(v.exigible>0?[['exigible','Exigible à ce jour',v.exigible]]:[]),['solde','Solde complet',v.solde]]):''}</article>`)}
    ${block('Lotissements',data.lotissements,l=>`<article class="item"><h3>${esc(l.nom)}</h3>${facts([['Lots',nf(l.lots)],...Object.entries(l.etats).map(([k,n])=>[k,nf(n)]),['Vendu',money(l.vendu)],['Encaissé',money(l.encaisse)]])}</article>`)}
    <section><h2>${esc(t('Prendre rendez-vous'))}</h2>${data.rendezvous.map(r=>`<div class="row"><div><strong>${date(r.date)} · ${esc(r.heure)}</strong><br><small>${esc([t(r.lieu),r.motif].filter(Boolean).join(' · '))}</small></div>${r.annulable?`<button type="button" class="plain" data-cancel="${r.id}">${esc(t('Annuler ce rendez-vous'))}</button>`:''}</div>`).join('')}
      ${data.creneaux.length?`<form id="book" style="display:grid;gap:14px"><div class="grid"><label>${esc(t('Créneau'))}<select name="slot">${data.creneaux.map(s=>`<option value="${s.id}">${esc([new Date(s.date+'T12:00:00').toLocaleDateString(loc(),{weekday:'long',day:'numeric',month:'long'})+' · '+s.heure,s.duree&&s.duree+' min',t(s.lieu)].filter(Boolean).join(' · '))}</option>`).join('')}</select></label><label>${esc(t('Objet du rendez-vous'))}<input name="motif" required maxlength="200"></label></div><small>${esc(t('Heure d’Abidjan'))} (GMT)</small><div class="row"><button>${esc(t('Réserver'))}</button></div><p class="error" role="alert"></p></form>`:`<p class="soft">${esc(t('Aucun créneau libre pour le moment. Écrivez au cabinet.'))}</p>`}<p class="error" role="alert" id="cancelError"></p></section>
    <section><h2>${esc(t('Écrire au cabinet'))}</h2><form id="ask" style="display:grid;gap:14px"><div class="grid"><label>${esc(t('Votre besoin'))}<select name="nature"><option value="">${esc(t('Message simple'))}</option>${data.natures.map(n=>`<option value="${esc(n)}">${esc(t(n))}</option>`).join('')}</select></label>
      <label>${esc(t('Concerne'))}<select name="about"><option value="">${esc(t('Aucun élément précis'))}</option>${data.dossiers.map(d=>`<option value="dossier:${d.id}">${esc(d.objet)}</option>`).join('')}${data.parcelles.map(p=>`<option value="parcelle:${p.id}">${esc(p.nom)}</option>`).join('')}</select></label></div>
      <label>${esc(t('Message'))}<textarea name="texte" required maxlength="3000">${esc(message?'':draft)}</textarea></label><div class="row"><button>${esc(t('Envoyer'))}</button></div><p class="error" role="alert"></p></form></section>
    <section><h2>${esc(t('Échanges'))}</h2>${data.echanges.slice().reverse().map(e=>`<div class="talk"><div class="row"><strong>${esc(t(e.cabinet?'Envoyé par le cabinet':e.nature||'Message'))}</strong>${e.cabinet?'':tag(e.etat)}</div><p>${esc(e.texte)}</p><small>${date(e.date)}</small>${e.repondu?`<div class="answer"><strong>${esc(t('Réponse du cabinet'))}</strong><p>${esc(e.reponse)}</p></div>`:''}</div>`).join('')||`<p class="soft">${esc(t('Aucun échange pour le moment.'))}</p>`}</section>
    <section><div class="row"><h2>${esc(t('Documents'))}</h2><label class="file noprint">${esc(t('Joindre un document'))}<input type="file" id="file" accept="image/jpeg,image/png,image/webp,application/pdf"></label></div><small>${esc(t('Images JPEG, PNG, WebP ou PDF, 700 Ko au maximum.'))}</small><p class="error" role="alert" id="fileError"></p>
      ${data.fichiers.map(f=>`<div class="row"><div><strong>${esc(f.name)}</strong><br><small>${esc(t({reçu:'Envoyé par vous',accord:'À accepter ou refuser',accepté:'Accepté',refusé:'Refusé'}[f.way]||'Envoyé par le cabinet'))} · ${date(f.at)} · ${nf(Math.ceil(f.size/1024))} Ko</small></div><button type="button" class="plain" data-file="${f.id}">${esc(t('Télécharger'))}</button></div>${f.way==='accord'?`<details><summary>${esc(t('Répondre au document'))}</summary><form data-deal="${f.id}" style="display:grid;gap:12px;margin-top:12px"><p class="soft">${esc(t('Téléchargez d’abord le document.'))}</p><label>${esc(t('Votre nom complet'))}<input name="nom" required maxlength="120" autocomplete="name"></label><label class="tick"><input type="checkbox" name="lu"> <span>${esc(t('J’ai lu ce document et j’accepte ses termes.'))}</span></label><button value="oui">${esc(t('Accepter le document'))}</button><label>${esc(t('Motif, seulement pour refuser'))}<input name="motif" maxlength="500"></label><button value="non" class="plain">${esc(t('Refuser'))}</button><p class="error" role="alert"></p><small>${esc(t('Votre accord est daté et conservé par le cabinet. Ce n’est pas une signature électronique qualifiée.'))}</small></form></details>`:''}`).join('')||`<p class="soft">${esc(t('Aucun document pour le moment.'))}</p>`}</section>
    <p class="soft">${esc(t('Ces informations viennent des registres du cabinet. Elles ne remplacent ni un état foncier, ni un titre délivré par l’administration.'))}</p>`
    clearTimeout(timer);timer=setTimeout(()=>location.reload(),15*60000)
  }
  // Une photo de téléphone est réduite avant l’envoi ; un PDF part tel quel.
  async function shrink(file){
    if(file.type==='application/pdf'){if(file.size>700*1024)throw Error(t('Fichier trop lourd : 700 Ko au maximum.'));return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(r.error);r.readAsDataURL(file)})}
    const img=new Image(),url=URL.createObjectURL(file)
    try{
      img.src=url;await img.decode()
      for(const side of [2000,1500,1000]){
        const k=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k)
        const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height)
        const out=c.toDataURL('image/jpeg',.8);if(out.length*.75<690*1024)return out
      }
      throw Error(t('Fichier trop lourd : 700 Ko au maximum.'))
    }finally{URL.revokeObjectURL(url)}
  }
  let pending=null
  // Même contenu renvoyé après une coupure : même clé, donc une seule opération.
  const keyed=(...parts)=>{const body=JSON.stringify(parts);if(pending?.body!==body)pending={body,key:crypto.randomUUID()};return pending.key}
  document.addEventListener('submit',async e=>{
    e.preventDefault();const form=e.target,button=e.submitter||form.querySelector('button'),error=form.querySelector('.error');error.textContent='';button.disabled=true
    try{
      if(form.id==='enter'){if(!token)throw Error(t('Lien incomplet. Ouvrez le lien complet reçu du cabinet.'));code=form.elements.code.value.trim();data=await call();draw()}
      else if(form.dataset.quote){
        const f=form.elements,id=+form.dataset.quote,bill=data.factures.find(x=>x.id===id),accord=button.value!=='non'
        if(accord&&!f.lu.checked)throw Error(t('Confirmez avoir lu le devis.'))
        data=await call({action:'repondre',id,accord,lu:f.lu.checked,nom:f.nom.value,motif:f.motif.value,empreinte:bill.empreinte,key:keyed('devis',id,accord,f.nom.value,f.motif.value,bill.empreinte)});pending=null;draw(accord?'Devis accepté.':'Devis refusé.')
      }else if(form.dataset.deal){
        const f=form.elements,file=data.fichiers.find(x=>x.id===+form.dataset.deal),accord=button.value!=='non';if(accord&&!f.lu.checked)throw Error(t('Confirmez avoir lu le document.'))
        data=await call({action:'accorder',id:file.id,sha:file.sha,accord,lu:f.lu.checked,nom:f.nom.value,motif:f.motif.value});draw(accord?'Document accepté.':'Document refusé.')
      }else if(form.dataset.payer){
        const [type,id]=form.dataset.payer.split(':'),r=await call({action:'payer',type,id:+id,choix:form.elements.choix?.value||(type==='vente'?'solde':undefined)});location.href='/paiement.html#'+r.lien
      }else if(form.id==='book'){
        const f=form.elements;data=await call({action:'reserver',id:+f.slot.value,motif:f.motif.value,key:keyed('rdv',f.slot.value,f.motif.value)});pending=null;draw('Rendez-vous réservé.')
      }
      else{
        const f=form.elements,[kind,id]=f.about.value.split(':'),key=keyed(f.nature.value,f.about.value,f.texte.value)
        data=await call({action:'demander',type:f.nature.value?'Demande':'Message',nature:f.nature.value||undefined,texte:f.texte.value,...(kind?{[kind]:+id}:{}),key});pending=null;draw('Envoyé au cabinet.')
      }
    }catch(err){error.textContent=err.message}finally{button.disabled=false}
  })
  document.addEventListener('change',async e=>{
    if(e.target.id==='account'){account=e.target.value;draw();return $('account').focus()}
    if(e.target.id!=='file'||!e.target.files[0])return
    const file=e.target.files[0],error=$('fileError');error.textContent='';e.target.disabled=true
    try{data=await call({action:'deposer',file:{name:file.name.slice(-120),data:await shrink(file)}});draw('Document déposé.')}catch(err){error.textContent=err.message;e.target.disabled=false;e.target.value=''}
  })
  document.addEventListener('click',async e=>{
    const b=e.target.closest('button');if(!b)return
    if(b.id==='lang'){english=!english;data?draw():chrome()}
    if(b.id==='size'){const on=document.documentElement.classList.toggle('big');b.setAttribute('aria-pressed',String(on))}
    if(b.id==='quit'){sessionStorage.removeItem('portail');location.replace(location.pathname)}
    if(b.dataset.cancel){
      b.disabled=true;$('cancelError').textContent=''
      try{data=await call({action:'reserver',annuler:true,id:+b.dataset.cancel,key:keyed('annuler',b.dataset.cancel,data.rendezvous.length)});pending=null;draw('Rendez-vous annulé.')}catch(err){$('cancelError').textContent=err.message;b.disabled=false}
    }
    if(b.dataset.file){
      b.disabled=true
      try{const f=await call({action:'fichier',id:+b.dataset.file}),bytes=Uint8Array.from(atob(f.data),c=>c.charCodeAt(0)),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:f.type}));a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
      catch(err){$('fileError').textContent=err.message}finally{b.disabled=false}
    }
  })
  chrome()
})()
