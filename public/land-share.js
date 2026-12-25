// Accès externes · portails partenaires, documents vérifiables, logiciels tiers et appareils.
;(()=>{
  const {mount,none,register,tag,edit,create}=landPilot.kit,{sheets}=landSheets
  let tab='portails',matched=null,data=null,busy=false,owner=null
  const lead=()=>['manager','superadmin'].includes(sessionUser?.role)&&!sessionUser.restrictions?.includes('exports'),write=()=>!sessionUser.restrictions?.includes('readOnly')
  const local=()=>/^(127\.|localhost$|\[?::1)/.test(new URL(base()).hostname)
  const base=()=>(window.LOGIS_API_BASE||localStorage.getItem('logis_api_base')||location.origin).replace(/\/+$/,'')
  const post=body=>api('open',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  const when=s=>s?new Date(s).toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'}):'jamais',ago=n=>new Date(n).toLocaleDateString('fr-FR')
  const qr=(text,level='M')=>{const q=qrcode(0,level);q.addData(text,'Byte');q.make();return q.createSvgTag({scalable:true})}
  const copy=async(text,b)=>{try{await navigator.clipboard.writeText(text);toast('Copié')}catch{const f=b?.closest('.stack,form,section')?.querySelector('[data-secret]');f?.focus();f?.select();toast('Sélectionnez puis copiez le texte.','error')}}
  const warn=()=>local()?'<p class="ls-warn">Cette installation est sur ce poste uniquement. Les liens et QR ne s’ouvriront pas depuis l’extérieur : créez-les dans votre espace en ligne.</p>':''
  async function load(){
    const user=sessionUser
    try{const next=await api('open');if(user!==sessionUser||page!=='foncier-acces')return;data=next;if(busy||!landPilot.typing())draw()}
    catch(e){if(page==='foncier-acces'&&user===sessionUser)mount(`${none(esc(e.message))}<button type="button" class="btn" data-again>Réessayer</button>`,{again:render})}
  }
  function render(){
    // Rien de l’écran d’un autre compte ne reste en mémoire.
    if(owner!==sessionUser){owner=sessionUser;data=null}
    if(!lead()&&sessionUser.role!=='foncier')return mount(none('Accès réservé à la direction et au service foncier.'))
    if(!lead()&&!['avancement','documents','dates','fichiers','visas'].includes(tab))tab='documents'
    data?draw():mount('<p class="ls-none" role="status">Chargement…</p>');load()
  }
  // Une action à la fois ; l’écran est relu après chaque réponse du serveur.
  async function act(body,done){
    if(busy)return;busy=true
    try{const r=await post(body);if(typeof done==='string')toast(done);await load();if(typeof done==='function')done(r);return r}catch(e){toast(e.message,'error');throw e}finally{busy=false}
  }
  const quiet=(...a)=>act(...a).catch(()=>{})
  function confirm_(title,text,label,go,danger=true){
    const root=modal(title,`<form class="stack"><p>${text}</p><div class="ls-exports"><button class="btn ${danger?'ld-red':'primary'}">${label}</button></div><p class="g-error" role="alert"></p></form>`),form=root.querySelector('form')
    form.onsubmit=async e=>{e.preventDefault();form.querySelector('button').disabled=true;try{await go(form);closeModal()}catch(err){form.querySelector('.g-error').textContent=err.message;form.querySelector('button').disabled=false}}
  }
  function ask(title,html,label,go){
    const root=modal(title,`<form class="ls-fields">${html}<p class="g-error wide" role="alert"></p><button class="btn primary wide">${label}</button></form>`),form=root.querySelector('form')
    form.onsubmit=async e=>{e.preventDefault();const b=form.querySelector('button.primary');b.disabled=true;form.querySelector('.g-error').textContent='';try{await go(form)}catch(err){form.querySelector('.g-error').textContent=err.message;b.disabled=false}}
    return form
  }
  const picks=(name,title,list)=>list.length?`<fieldset class="wide lx-picks"><legend>${title}</legend>${list.map(([id,n])=>`<label><input type="checkbox" name="${name}" value="${esc(id)}"> ${esc(n)}</label>`).join('')}</fieldset>`:''
  const checked=(form,name)=>[...form.querySelectorAll(`[name="${name}"]:checked`)].map(i=>i.value)
  const days='<label>Durée de l’accès<select name="days"><option value="7">7 jours</option><option value="30" selected>30 jours</option><option value="90">90 jours</option><option value="180">6 mois</option><option value="365">1 an</option></select></label>'
  const opens=()=>data.open.map(k=>[k,sheets[k].title]).sort((a,b)=>a[1].localeCompare(b[1]))

  // --- Portails ------------------------------------------------------------------------------------
  function invite(){
    const ctx=landGrid.ctx(),list=(s,f)=>ctx.rows(s).map(r=>[r.id,f(r)])
    const form=ask('Ouvrir un accès',`<label>Partenaire<select name="profile">${Object.keys(data.profiles).map(p=>`<option>${p}</option>`).join('')}</select></label><label>Nom de l’étude, de la banque ou de la personne<input name="name" required maxlength="150"></label>${days}
      <label>Fiche contact, facultative<select name="contact"><option value="">Aucune</option>${state.contacts.filter(c=>!c.anonymizedAt).map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label>
      <p class="ls-note wide" data-hint></p>${picks('dossiers','Dossiers visibles',list('dossiers',r=>r.objet))}${picks('parcelles','Terrains visibles',list('parcelles',r=>r.designation))}${picks('ventes','Achats visibles',list('ventes',r=>r.reference))}${picks('developments','Lotissements visibles',state.developments.map(d=>[d.id,d.name]))}${picks('clients','Compte regroupé : tout voir pour ces clients',state.contacts.filter(c=>!c.anonymizedAt).map(c=>[c.id,c.name]))}<p class="ls-note wide">Un compte regroupé suit les fiches présentes et futures de plusieurs sociétés ou personnes. Un client voit aussi ses devis et factures, et peut accepter un devis.</p>`,'Créer l’accès',async()=>{
      const f=form.elements,scope=Object.fromEntries(['dossiers','parcelles','ventes','developments','clients'].map(k=>[k,checked(form,k).map(Number)])),name=f.name.value,profile=f.profile.value
      const r=await act({action:'invite',profile,name,days:+f.days.value,contact:+f.contact.value||undefined,scope});secret(name,r)
    })
    const hint=()=>{form.querySelector('[data-hint]').textContent={Notaire:'Voit l’état des dossiers, le numéro des titres et les alertes internes des terrains choisis.',Banque:'Voit aussi les évaluations validées des terrains choisis.',Diaspora:'Suit ses dossiers et ses achats, reçoit photos et documents. Français ou anglais.',Client:'Suit ses dossiers et ses achats, dépose ses pièces.',Promoteur:'Voit l’avancement des ventes et des encaissements des lotissements choisis.'}[form.elements.profile.value]}
    form.elements.profile.onchange=hint;hint()
  }
  function secret(name,r){
    const link=base()+'/portail.html#'+r.token
    const root=modal('Accès créé · '+name,`<div class="stack"><p>Envoyez le lien par un moyen et le code par un autre. Ils ne seront plus affichés.</p>${warn()}<label>Lien<textarea data-secret readonly rows="3">${esc(link)}</textarea></label><button type="button" class="btn primary" data-link>Copier le lien</button><p class="lx-code">Code <strong>${r.code}</strong></p><button type="button" class="btn" data-code>Copier le code</button><small>Valable jusqu’au ${ago(r.expires)}. Vous pouvez le révoquer à tout moment.</small></div>`)
    root.querySelector('[data-link]').onclick=e=>copy(link,e.target);root.querySelector('[data-code]').onclick=e=>copy(r.code,e.target)
  }
  async function send(id,input){
    const file=input.files[0];if(!file)return
    try{
      if(landShowcase.heavy(kit,file))return await landShowcase.send(kit,id,file,input.dataset.accord==='1')
      if(!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(file.type))throw Error('Image JPEG, PNG, WebP ou PDF requis.')
      if(file.size>700*1024)throw Error('Fichier trop lourd : 700 Ko au maximum.')
      const body=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(r.error);r.readAsDataURL(file)})
      await act({action:'send',id,accord:input.dataset.accord==='1',file:{name:file.name.slice(-120),data:body}},'Document envoyé sur le portail')
    }catch(e){toast(e.message,'error')}
  }
  async function save(id){try{if(data.files.find(f=>f.id===id)?.lourd)return await landShowcase.save(id,data.files.find(f=>f.id===id));const f=await post({action:'file',id}),bytes=Uint8Array.from(atob(f.data),c=>c.charCodeAt(0)),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type:f.type}));a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}catch(e){toast(e.message,'error')}}
  function portals(){
    const fresh=landGrid.ctx().rows('echanges').filter(e=>['Nouveau','En cours'].includes(e.etat||'Nouveau')&&e.type!=='Message du cabinet')
    return `${warn()}<div class="lpi-bar">${write()?`<button type="button" class="btn primary" data-invite>${icon('plus',16)} Ouvrir un accès</button>`:''}${register('echanges','Tous les échanges')}</div>
      ${landShowcase.powers(kit)}
      ${fresh.length?`<section class="ls-panel"><header><h2>À traiter</h2><small>${fresh.length}</small></header>${fresh.slice(-20).reverse().map(e=>`<div class="ld-row"><button type="button" class="ph-link" data-edit="echanges:${e.id}">${esc(e.objet)}</button><small>${esc(String(e.texte||'').slice(0,140))}</small><span>${tag('warn',e.etat||'Nouveau')}</span></div>`).join('')}</section>`:''}
      ${data.partners.map(p=>{const files=data.files.filter(f=>f.partner===p.id),n=['parcelles','dossiers','ventes','developments'].reduce((k,s)=>k+(p.scope[s]||[]).length,0),group=(p.scope.clients||[]).length,over=p.expires<Date.now(),log=data.log.filter(l=>l.partner===p.id).slice(0,8);return `<section class="ls-panel"><header><h2>${esc(p.name)}</h2><small>${esc(p.profile)}</small></header><p class="ls-note">${over?'Accès expiré':'Ouvert jusqu’au '+ago(p.expires)} · ${accord(n,'élément(s) partagé(s)')}${group?' · '+accord(group,'client(s) regroupé(s)'):''} · dernière visite : ${when(p.seen)}</p>
        ${files.map(f=>`<div class="ld-row"><button type="button" class="ph-link" data-save="${f.id}">${esc(f.name)}</button><small>${{reçu:'Déposé par le partenaire',accord:'Envoyé pour accord, en attente',accepté:'Accepté par le partenaire',refusé:'Refusé par le partenaire'}[f.way]||'Envoyé par le cabinet'} · ${when(f.at)}</small>${write()?`<button type="button" class="btn" data-unfile="${f.id}">Supprimer</button>`:''}</div>`).join('')}
        ${landShowcase.limit(kit)}${log.length?`<details><summary>Journal des visites</summary>${log.map(l=>`<p class="ls-note">${when(l.at)} · ${esc(l.action)}${l.detail?' · '+esc(l.detail):''}</p>`).join('')}</details>`:''}
        ${write()?`<div class="ls-exports">${over?'':`<label class="btn lx-file">Envoyer un document<input type="file" data-send="${p.id}" accept="${landShowcase.accept(kit)}"></label><label class="btn lx-file">Demander un accord<input type="file" data-send="${p.id}" data-accord="1" accept="application/pdf"></label><button type="button" class="btn" data-reply="${p.id}">Écrire un message</button>`}<button type="button" class="btn" data-uninvite="${p.id}">Révoquer</button></div>`:''}</section>`}).join('')||none('Aucun accès ouvert. Un notaire, une banque ou un client ne voit que les éléments que vous choisissez.')}`
  }
  // --- Rendez-vous et page publique -------------------------------------------------------------------
  function slots(){
    const f=ask('Ouvrir des créneaux',`<label>Du<input type="date" name="from" required value="${landSheets.addDays(today(),1)}"></label><label>Au<input type="date" name="to" required value="${landSheets.addDays(today(),7)}"></label><label>Première heure<input type="time" name="start" required value="09:00"></label><label>Dernière heure de fin<input type="time" name="end" required value="12:00"></label><label>Durée<select name="minutes"><option value="30">30 minutes</option><option value="60" selected>1 heure</option><option value="120">2 heures</option></select></label><label>Lieu<select name="lieu"><option>Au cabinet</option><option>Sur le terrain</option><option>À distance</option></select></label><p class="ls-note wide">Du lundi au vendredi. Les créneaux déjà ouverts à la même heure sont conservés.</p>`,'Ouvrir les créneaux',async()=>{
      const v=f.elements,min=t=>{const [h,n]=t.split(':');return h*60+ +n},step=+v.minutes.value,taken=new Set(landGrid.ctx().rows('creneaux').map(s=>s.date+s.heure)),rows=[]
      if(v.to.value<v.from.value)throw Error('La fin précède le début.');if(v.from.value<=today())throw Error('Commencez au plus tôt demain.')
      for(let d=v.from.value,n=0;d<=v.to.value;d=landSheets.addDays(d,1)){
        if(++n>62)throw Error('Deux mois au maximum.');if([0,6].includes(new Date(d+'T12:00:00Z').getUTCDay()))continue
        for(let t=min(v.start.value);t+step<=min(v.end.value);t+=step){const heure=String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');if(!taken.has(d+heure))rows.push(landSheets.clean('creneaux',{libelle:'Rendez-vous',date:d,heure,duree:step,lieu:v.lieu.value,etat:'Libre'}))}
      }
      if(!rows.length)throw Error('Aucun nouveau créneau avec ces choix.');if(rows.length>400)throw Error('400 créneaux au maximum à la fois.')
      landGrid.add('creneaux',rows);closeModal();toast(accord(rows.length,'créneau(x) ouvert(s)'));draw()
    })
  }
  function meetings(){
    const all=landGrid.ctx().rows('creneaux').filter(s=>s.date>=today()).sort((a,b)=>(a.date+a.heure).localeCompare(b.date+b.heure)),taken=all.filter(s=>s.etat==='Réservé'),free=all.filter(s=>(s.etat||'Libre')==='Libre'),link=data.page&&base()+'/demarches.html#'+data.page.token
    return `<div class="lb"><div class="lpi-bar">${write()?`<button type="button" class="btn primary" data-slots>${icon('plus',16)} Ouvrir des créneaux</button>`:''}${register('creneaux','Tous les créneaux')}</div>
      <section class="ls-panel"><header><h2>Rendez-vous réservés</h2><small>${taken.length}</small></header>${taken.slice(0,60).map(s=>`<div class="ld-row"><button type="button" class="ph-link" data-edit="creneaux:${s.id}">${fmtDate(s.date)} à ${esc(s.heure)}</button><small>${esc([s.partenaire,s.motif,s.lieu].filter(Boolean).join(' · '))}</small></div>`).join('')||none('Aucun rendez-vous à venir.')}<p class="ls-note">${accord(free.length,'créneau(x) libre(s)')} sur les portails, à partir de demain.</p></section>
      <section class="ls-panel"><header><h2>Page publique du cabinet</h2><small>${data.page?'Publiée':'Non publiée'}</small></header><p>Vos prestations avec un calcul de frais, les délais que vous avez constatés et vos réponses aux questions fréquentes. Aucun nom de client.</p>${data.page?`${warn()}<p class="lx-small">${esc(link)}</p><div class="ls-exports"><button type="button" class="btn primary" data-copypage>Copier le lien</button><a class="btn" href="${esc(link)}" target="_blank" rel="noopener">Ouvrir</a>${write()?'<button type="button" class="btn" data-unpublish>Retirer la page</button>':''}</div>`:write()?'<div class="ls-exports"><button type="button" class="btn primary" data-publish>Publier la page</button></div>':''}${data.page?`<h3>Formulaire de contact</h3><p>${data.form?.active?accord(data.form.received,'demande(s) reçue(s)')+' en 24 heures, '+data.form.cap+' au plus.':'Fermé. Les visiteurs ne peuvent pas écrire.'} Les demandes arrivent dans le registre Demandes de terrain.</p>${write()?`<div class="ls-exports"><button type="button" class="btn" data-formset>${data.form?.active?'Régler ou fermer le formulaire':'Ouvrir le formulaire'}</button>${data.form?.active?'<button type="button" class="btn" data-formlink>Placer le lien sur le site</button>':''}</div>`:''}`:''}${data.page?landShowcase.address(kit):''}${landShowcase.identity(kit)}<div class="lpi-bar">${register('questions','Questions fréquentes')}${register('tarifs','Grille tarifaire')}</div><p class="ls-note">Les calculs montrent vos prix : publiez la page seulement si vous acceptez que vos confrères les voient.</p></section></div>`
  }
  // --- Documents vérifiables -------------------------------------------------------------------------
  function seal(){
    const ctx=landGrid.ctx(),ready={plans:r=>r.etat==='Validé',expertises:r=>r.etat==='Validée'},items=Object.entries(data.sealable).flatMap(([s,n])=>landSheets.right(s,sessionUser)?ctx.rows(s).filter(ready[s]||(()=>true)).map(r=>[s+':'+r.id,n+' · '+(r[sheets[s].name]||'n° '+r.id)]):[])
    if(!items.length)return toast('Validez d’abord un plan ou une évaluation.','error')
    const form=ask('Créer un QR de vérification',`<label class="wide">Document<select name="source">${items.map(([v,n])=>`<option value="${v}">${esc(n)}</option>`).join('')}</select></label><label class="wide">Fichier remis au client, facultatif<input type="file" name="file"></label><p class="ls-note wide">Le fichier n’est pas envoyé : seule son empreinte est enregistrée. La page publique montre la référence, la commune, la superficie, la date et l’auteur. Elle ne montre ni nom de client, ni montant.</p>`,'Créer le QR',async()=>{
      const [sheet,ref]=form.elements.source.value.split(':'),f=form.elements.file.files[0];if(landGrid.pending())throw Error('Attendez la fin de l’enregistrement en cours.')
      const file=f?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join(''):undefined
      const r=await act({action:'seal',sheet,ref:+ref,file});show(r.id)
    })
  }
  const address=s=>base()+'/verifier.html#'+s.token+(s.sig?'~'+s.sig:'')
  async function rentalStamp({rental,ref}){
    const line=t=>`<p style="font-size:7.5pt;color:#667;margin-top:8mm">${esc(t)}</p>`
    let s;try{s=await Promise.race([api('rental-seal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:rental,ref})}),new Promise((_,no)=>setTimeout(()=>no(Error('délai')),6000))])}catch{return line('Serveur injoignable à l’impression : aucun QR de vérification.')}
    return s.none?line(s.none):`<div data-seal="${esc(s.token)}" style="display:flex;gap:4mm;align-items:center;margin-top:6mm;break-inside:avoid"><div style="width:26mm;flex:none;line-height:0">${qr(address(s))}</div><p style="font-size:7.5pt;line-height:1.35;margin:0;overflow-wrap:anywhere">Vérifiez ce document : scannez le QR ou saisissez ce code sur ${esc(base())}/verifier.html<br>${esc(s.token)}</p></div>`
  }
  // QR posé par printSheet. Une impression n’est jamais bloquée : sans réponse du serveur, le papier dit qu’il n’a pas de QR.
  async function stampOf(o){
    if(o.rental)return rentalStamp(o)
    const line=t=>o.at?'':`<p style="font-size:7.5pt;color:#667;margin-top:8mm">${esc(t)}</p>`
    if(o.sheet&&(!(o.ref>0)||landGrid.pending()))return line('Fiche non encore enregistrée : aucun QR de vérification.')
    let s;try{s=await Promise.race([api('land-seal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o.sheet?{sheet:o.sheet,ref:o.ref}:{kind:o.kind})}),new Promise((_,no)=>setTimeout(()=>no(Error('délai')),6000))])}catch{return line('Serveur injoignable à l’impression : aucun QR de vérification.')}
    if(s.none)return line(s.none)
    if(o.at)return `<div data-seal="${esc(s.token)}" style="position:absolute;${o.at};width:18.5mm;z-index:3;background:#fff">${qr(address(s),'L')}</div>`
    return `<div data-seal="${esc(s.token)}" style="float:right;width:36mm;margin:0 0 4mm 6mm;text-align:center;break-inside:avoid"><div style="width:30mm;margin:auto">${qr(address(s))}</div><p style="font-size:6.5pt;line-height:1.3;margin:1mm 0 0">Vérifiez ce document : scannez le QR ou saisissez ce code sur ${esc(base())}/verifier.html<br>${esc(s.token)}</p></div>`
  }
  // Vignette choisie par le cabinet, réduite et floutée sur cet appareil avant l’envoi.
  function glimpse(id){
    const s=data.seals.find(x=>x.id===id),form=ask('Aperçu public',`<label class="wide">Image du document (JPEG, PNG ou WebP)<input type="file" name="image" accept="image/jpeg,image/png,image/webp" required></label><label class="wide">Netteté<select name="blur"><option value="6">Flouté, texte illisible</option><option value="0">Vignette nette</option></select></label><div class="wide" data-seen></div><p class="ls-note wide">Toute personne qui a le QR verra cette image. Vérifiez qu’elle ne montre ni nom, ni montant.</p>`,'Publier l’aperçu',async()=>{if(!out)throw Error('Choisissez une image.');await act({action:'seal-preview',id,image:out},'Aperçu publié');closeModal()})
    let out=''
    const paint=async()=>{
      const f=form.elements.image.files[0];out='';if(!f)return
      try{
        const b=await createImageBitmap(f),k=Math.min(1,420/Math.max(b.width,b.height)),c=document.createElement('canvas'),blur=+form.elements.blur.value;c.width=Math.max(1,Math.round(b.width*k));c.height=Math.max(1,Math.round(b.height*k))
        const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.imageSmoothingQuality='high'
        // Le flou passe par une image très réduite : le détail est perdu, pas seulement masqué.
        if(blur){const t=document.createElement('canvas');t.width=Math.max(1,Math.round(c.width/blur));t.height=Math.max(1,Math.round(c.height/blur));t.getContext('2d').drawImage(b,0,0,t.width,t.height);g.drawImage(t,0,0,c.width,c.height)}else g.drawImage(b,0,0,c.width,c.height)
        const url=c.toDataURL('image/jpeg',.7);if(url.length>120000)throw Error('Image trop détaillée.');out=url;form.querySelector('[data-seen]').innerHTML=`<img alt="Aperçu tel qu’il sera publié" src="${url}" style="max-width:100%;border:1px solid var(--line,#cdd9db)">`
      }catch(e){toast(e.message||'Image illisible.','error')}
    }
    form.elements.image.onchange=form.elements.blur.onchange=paint
    if(!s)closeModal()
  }
  async function compare(input){
    const f=input.files[0];if(!f)return
    try{const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join(''),r=await post({action:'file-check',digest});matched={name:f.name,found:r.found}}catch(e){toast(e.message,'error')}
    draw()
  }
  const HEX=/^[a-f0-9]{64}$/
  async function byPrint(form){
    const digest=form.elements.print.value.trim().toLowerCase().replace(/^sha256:/,''),say=form.querySelector('.g-error');if(!HEX.test(digest))return void(say.textContent='Une empreinte SHA-256 compte 64 caractères, de 0 à 9 et de a à f.')
    try{matched={name:'Empreinte '+digest.slice(0,16)+'…',found:(await post({action:'file-check',digest})).found}}catch(e){return void(say.textContent=e.message)}
    draw()
  }
  function show(id){
    const s=data.seals.find(x=>x.id===id);if(!s)return
    const root=modal('QR de vérification',`<div class="stack">${warn()}<div class="lx-qr">${qr(address(s))}</div><p><strong>${esc(s.face.document)} · ${esc(s.face.reference)}</strong></p><p class="lx-small">${esc(s.token)}</p><button type="button" class="btn primary" data-print>${icon('print',16)} Imprimer l’étiquette</button><a class="btn" href="${esc(address(s))}" target="_blank" rel="noopener">Ouvrir la page publique</a></div>`)
    root.querySelector('[data-print]').onclick=()=>printSheet('QR · '+s.face.reference,`<div style="display:flex;gap:6mm;align-items:center;border:1px solid #8aa;padding:5mm;max-width:120mm"><div style="width:34mm;flex:none">${qr(address(s))}</div><div><strong>${esc(state.agency[0].name)}</strong><p>${esc(s.face.document)}<br>${esc(s.face.reference)}</p><p style="font-size:8pt">Vérifiez ce document : scannez le QR ou saisissez ce code sur ${esc(base())}/verifier.html<br>${esc(s.token)}</p></div></div>`,{qr:false})
  }
  function documents(){
    return `${warn()}<div class="lpi-bar">${write()?`<button type="button" class="btn primary" data-seal>${icon('plus',16)} Créer un QR</button>`:''}</div>${data.seals.length?`<section class="ls-panel">${data.seals.map(s=>`<div class="ld-row"><button type="button" class="ph-link" data-show="${s.id}">${esc(s.face.reference)}</button><small>${esc(s.face.document)} · ${when(s.created)} · ${esc(s.author)}${s.file?' · fichier comparable':''}${s.auto?' · posé à l’impression':''}${s.sig?' · signé':''}${s.preview?' · aperçu publié':''}${s.revoked?'<br>Motif : '+esc(s.reason):''}</small><span>${s.revoked?tag('danger','Révoqué'):tag('ok','Vérifiable')}${!s.revoked&&write()?`<button type="button" class="btn" data-glimpse="${s.id}">${s.preview?'Changer':'Ajouter'} l’aperçu</button>${s.preview?`<button type="button" class="btn" data-unglimpse="${s.id}">Retirer l’aperçu</button>`:''}`:''}${!s.revoked&&write()&&data.full?`<button type="button" class="btn" data-unseal="${s.id}">Révoquer</button>`:''}</span></div>`).join('')}</section>`:none('Aucun document vérifiable. Le QR permet à un notaire ou à un acheteur de confirmer que le document vient du cabinet.')}<section class="ls-panel"><header><h2>Contrôler un fichier reçu</h2></header><p>L’application compare son empreinte avec les documents, dépôts et preuves enregistrés par le cabinet${lead()?', et avec les fichiers sortis du service foncier, Sage et Odoo compris : elle indique alors le compte et l’heure':''}. Le fichier reste sur cet appareil.</p><div class="ls-exports"><label class="btn lx-file">Choisir le fichier<input type="file" data-compare></label></div><form class="ls-fields" data-byprint novalidate><label class="wide">Ou coller une empreinte SHA-256<input name="print" maxlength="80" autocomplete="off" spellcheck="false"></label><p class="g-error wide" role="alert"></p><button class="btn wide">Chercher cette empreinte</button></form>${matched?`<div class="ld-row" data-found><span>${esc(matched.name)}</span>${matched.found.length?tag('ok','Identique'):tag('danger','Inconnu')}<small>${matched.found.map(f=>esc(f.type+' · '+f.nom)+' · '+when(f.date)+(f.revoque?' · <strong>révoqué</strong>':'')).join('<br>')||'Aucun fichier enregistré n’a cette empreinte. Un seul octet changé suffit : ouverture puis enregistrement, compression par une messagerie, ou modification.'}</small></div>`:''}</section><p class="ls-note">Un QR est posé automatiquement sur les fiches et rapports imprimés depuis le service foncier, sauf les brouillons. Un QR prouve l’émission par votre cabinet. Il ne remplace pas une signature électronique qualifiée.</p>${landSheets.right('plans',sessionUser)?'<section class="ls-panel" data-plans><p class="ls-none" role="status">Contrôle des numéros…</p></section>':''}`
  }
  // --- Numéros des plans émis · contrôle fait par le serveur --------------------------------------------
  async function numbers(root,values){
    const box=root.querySelector('[data-plans]'),user=sessionUser
    if(!box)return
    try{
      const r=await api('land-plans',values?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(values)}:undefined)
      if(user!==sessionUser||!box.isConnected)return
      box.innerHTML=`<header><h2>Numéros des plans émis</h2>${tag(r.ok?'ok':'danger',r.ok?'Registre intact':'Anomalie')}</header><p>${accord(r.count,'plan(s) numéroté(s)')}, dernier numéro d’ordre : ${String(r.last).padStart(5,'0')}.${r.older?' '+accord(r.older,'plan(s) plus ancien(s)')+' garde'+(r.older>1?'nt':'')+' l’ancienne numérotation.':''}</p>
        ${r.problems.length?`<ul class="ls-warn">${r.problems.slice(0,20).map(p=>`<li>${esc(p.number)} · ${esc(p.what)}</li>`).join('')}</ul>`:''}${r.list.slice(0,20).map(n=>`<div class="ld-row"><button type="button" class="ph-link" data-edit="plans:${n.plan}">${esc(n.number)}</button><small>${when(n.issued)} · ${esc(n.author)}</small></div>`).join('')}
        ${lead()&&write()?`<form class="ls-fields"><label>Préfixe du cabinet<input name="prefix" required maxlength="8" value="${esc(r.prefix)}"></label><div class="ls-exports"><button class="btn">Enregistrer le préfixe</button></div><p class="g-error" role="alert"></p></form>`:''}<p class="ls-note">Le serveur attribue le numéro à la validation du plan : préfixe, année, lieu, ordre et version. Un numéro n’est jamais réutilisé, même après une restauration. Toute retouche d’un plan émis est signalée ici. Une personne ayant accès au fichier de base de données pourrait refaire toute la chaîne : le QR de vérification et la preuve de date donnent un contrôle extérieur.</p>`
      const f=box.querySelector('form');if(f)f.onsubmit=e=>{e.preventDefault();numbers(root,{prefix:f.elements.prefix.value}).then(()=>toast('Préfixe enregistré'),err=>{f.querySelector('.g-error').textContent=err.message})}
    }catch(e){if(values)throw e;if(box.isConnected)box.innerHTML=none(esc(e.message))}
  }
  // --- Logiciels tiers -------------------------------------------------------------------------------
  function key(preset){
    const form=ask(preset?'Clé pour QGIS':'Nouvelle clé',`<label>Logiciel<input name="label" required maxlength="80" placeholder="Power BI, ERP…" value="${preset?'QGIS':''}"></label>${days}<label class="wide lx-check"><input type="checkbox" name="writable"> Autoriser l’ajout et la modification de lignes, hors finances</label><label class="wide lx-check"><input type="checkbox" name="removable"> Autoriser aussi la suppression depuis QGIS. Elle est définitive, sauf pour les lignes liées ou verrouillées, qui sont refusées</label>${preset?'':'<label class="wide lx-check"><input type="checkbox" name="court"> Exiger des jetons courts de 15 minutes (OAuth 2.0)</label>'}${picks('scope','Registres accessibles',opens())}`,'Créer la clé',async()=>{
      const f=form.elements,r=await act({action:'key',label:f.label.value,days:+f.days.value,writable:f.writable.checked,short:!!f.court?.checked,removable:f.removable.checked,scope:checked(form,'scope')});once('Clé créée',r.secret,preset?'QGIS demande un nom et un mot de passe : saisissez « qgis » puis collez cette clé. Elle ne sera plus affichée. Faites une clé par personne.':'Collez cette clé dans le logiciel concerné. Elle ne sera plus affichée. Pour OAuth 2.0 : client_id « '+esc(r.client)+' », client_secret = cette clé.')
    })
    const pen=form.elements.writable,bin=form.elements.removable;bin.onchange=()=>{if(bin.checked)pen.checked=true};pen.onchange=()=>{if(!pen.checked)bin.checked=false}
    if(preset)for(const k of ['parcelles','zones','points','leves'])form.querySelector(`[name=scope][value=${k}]`).checked=true
  }
  async function calls(id){
    try{
      const h=await post({action:'key-log',id:+id}),k=data.keys.find(x=>x.id===+id),name=s=>sheets[s]?.title||s
      modal('Appels · '+k.label,`<div class="stack"><p class="ls-note">Les 200 derniers appels, gardés 90 jours. Seul le début de l’adresse réseau est noté.</p>${h.totals.length?`<h3>Trente derniers jours</h3>${h.totals.map(t=>`<div class="ld-row"><span>${esc(name(t.sheet))}</span><small>${accord(t.calls,'appel(s)')} · ${accord(t.lines,'ligne(s)')}</small></div>`).join('')}`:''}<h3>Détail</h3>${h.calls.map(c=>`<div class="ld-row"><span>${esc(cap(c.route))}${c.sheet?' · '+esc(name(c.sheet)):''}</span><small>${when(c.at)} · ${accord(c.lines,'ligne(s)')} · ${esc(c.network||'serveur')}${c.token?' · jeton court':''}</small></div>`).join('')||none('Aucun appel noté.')}</div>`)
    }catch(e){toast(e.message,'error')}
  }
  function once(title,secret,text){const root=modal(title,`<div class="stack"><p>${text}</p><label>Valeur secrète<textarea data-secret readonly rows="2">${esc(secret)}</textarea></label><button type="button" class="btn primary">Copier</button></div>`);root.querySelector('.stack .btn').onclick=e=>copy(secret,e.target)}
  function hook(){
    const form=ask('Nouvelle notification',`<label class="wide">Adresse HTTPS du logiciel<input name="url" type="url" required maxlength="400" placeholder="https://"></label>${picks('scope','Registres suivis',[...opens(),['echanges','Échanges partenaires']])}<p class="ls-note wide">L’avis indique le registre et le numéro de la ligne, jamais son contenu.</p>`,'Ajouter',async()=>{
      const r=await act({action:'hook',url:form.elements.url.value,scope:checked(form,'scope')});once('Notification ajoutée',r.secret,'Le logiciel utilise ce secret pour vérifier la signature des avis. Il ne sera plus affiché.')
    })
  }
  function software(){
    const names=s=>s.length>3?accord(s.length,'registre(s)'):s.map(k=>esc(sheets[k].title)).join(', ')
    return `<section class="ls-panel"><header><h2>Clés d’accès</h2><small>${data.keys.length}</small></header>${data.keys.map(k=>`<div class="ld-row"><span>${esc(k.label)}</span><small>…${esc(k.tail)} · ${names(k.scope)} · ${k.removable?'lecture, écriture et suppression':k.writable?'lecture et écriture':'lecture seule'} · ${k.expires<Date.now()?'expirée':'jusqu’au '+ago(k.expires)} · utilisée : ${when(k.used)}${k.short?' · jetons courts exigés':''} · client_id ${esc(k.client)}</small><button type="button" class="btn" data-calls="${k.id}">Voir les appels</button>${write()?`<button type="button" class="btn" data-unkey="${k.id}">Révoquer</button>`:''}</div>`).join('')||none('Aucune clé.')}${write()?'<div class="ls-exports"><button type="button" class="btn primary" data-key>Créer une clé</button></div>':''}</section>
      ${landTech.qgis(kit)}
      <section class="ls-panel"><header><h2>Notifications sortantes</h2><small>${data.hooks.length}</small></header>${data.hooks.map(h=>`<div class="ld-row"><span>${esc(h.url)}</span><small>${names(h.scope)} · ${h.status?esc(h.status)+' · '+when(h.last):'aucun envoi'}${h.waiting?' · '+accord(h.waiting,'avis en attente'):''}</small>${write()?`<button type="button" class="btn" data-unhook="${h.id}">Retirer</button>`:''}</div>`).join('')||none('Aucune notification.')}${write()?'<div class="ls-exports"><button type="button" class="btn" data-hook>Ajouter une notification</button></div>':''}</section>
      <section class="ls-panel"><header><h2>Pour l’informaticien</h2></header><p>Adresse : <code>${esc(base())}/api/v1/parcelles</code></p><p>En-tête : <code>Authorization: Bearer lpa_…</code></p><p>Description complète au format OpenAPI : <code>/api/v1/openapi.json</code>. Ajoutez <code>?format=csv</code> pour un tableur ou un outil d’analyse. 120 appels par minute et par clé.</p><p>OData 4.0 en lecture, pour les outils d’analyse qui le lisent : <code>${esc(base())}/api/v1/odata</code>. Choisissez une identification par nom et mot de passe : un nom quelconque, puis la clé comme mot de passe. Metabase ne lit pas d’adresse web : importez-y le fichier CSV.</p><p>GraphQL en lecture : <code>POST /api/v1/graphql</code>, schéma à <code>/api/v1/graphql-schema</code>. Quatre niveaux et 20 000 valeurs par requête.</p><p>Jeton de 15 minutes, OAuth 2.0 « client credentials » : <code>POST /api/v1/oauth/token</code> avec <code>grant_type=client_credentials</code>, le <code>client_id</code> affiché à côté de la clé et la clé comme <code>client_secret</code>.</p></section>${landTech.jobs(kit)}`
  }
  // --- Appareils ---------------------------------------------------------------------------------------
  function machines(){
    const names={ok:['ok','Autorisé'],wait:['warn','En attente'],wipe:['danger','Effacement demandé'],wiped:['','Effacé et bloqué']}
    return `<section class="ls-panel"><label class="lx-check"><input type="checkbox" data-strict ${data.strict?'checked':''} ${write()?'':'disabled'}> N’accepter que les appareils autorisés</label><p class="ls-note">Un nouvel appareil attend alors votre accord. La direction garde toujours l’accès.</p></section>
      <section class="ls-panel"><header><h2>Adresses IP du cabinet</h2><small>${data.network.ranges.length?'Accès limité':'Accès libre'}</small></header><form data-network class="ls-fields"><label class="wide">Adresses ou réseaux autorisés, un par ligne<textarea name="ranges" rows="3" ${write()?'':'disabled'} placeholder="102.67.10.4">${esc(data.network.ranges.map(r=>r.replace(/^(.*\..*)\/32$|^(.*:.*)\/128$/,'$1$2')).join('\n'))}</textarea></label><label class="wide lx-check"><input type="checkbox" name="field" ${data.network.field||!data.network.ranges.length?'checked':''} ${write()?'':'disabled'}> Laisser entrer les agents et inspecteurs depuis le terrain</label>${write()?'<button class="btn primary">Enregistrer les adresses</button>':''}<p class="g-error wide" role="alert"></p></form><p class="ls-note">Adresse vue par le serveur en ce moment : <strong>${esc(data.network.here)}</strong>. La direction garde toujours l’accès. Demandez une adresse fixe à votre fournisseur : une adresse qui change bloquerait le personnel.</p></section>
      <section class="ls-panel"><header><h2>Appareils connus</h2><small>${data.devices.length}</small></header>${data.devices.map(d=>`<div class="ld-row"><span>${esc(d.label)}${d.here?' · cet appareil':''}</span><small>${esc(d.name)} · dernière connexion ${when(d.last)}</small><span>${tag(...names[d.state])}${write()&&!d.here?`${d.state!=='ok'?`<button type="button" class="btn" data-allow="${d.id}">Autoriser</button>`:''}${['ok','wait'].includes(d.state)?`<button type="button" class="btn" data-wipe="${d.id}">Effacer à distance</button>`:''}${d.state==='wiped'?`<button type="button" class="btn" data-forget="${d.id}">Retirer</button>`:''}`:''}</span></div>`).join('')||none('Les appareils apparaissent à leur prochaine connexion.')}</section>
      <p class="ls-note">L’effacement ferme les sessions tout de suite. Les copies locales sont retirées dès que l’appareil ouvre l’application avec Internet. Un appareil jamais reconnecté garde ses copies : changez aussi le mot de passe de la personne et signalez le vol.</p>`
  }
  const kit={save,post,act,quiet,ask,confirm_,copy,write,lead,when,warn,base,once,draw:()=>draw(),data:()=>data}
  function draw(){
    if(document.querySelector('dialog[open]')&&!busy)return
    const tabs=lead()?[['portails','Portails'],['avancement','Avancement'],['rendezvous','Rendez-vous et page publique'],['documents','Documents vérifiables'],['dates','Preuves de date'],['fichiers','Fichiers volumineux'],['logiciels','Logiciels'],['appareils','Appareils'],['securite','Sécurité'],['visas','Double visa'],['coffre','Coffre']]:[['avancement','Avancement'],['documents','Documents vérifiables'],['dates','Preuves de date'],['fichiers','Fichiers volumineux'],['visas','Double visa']]
    const shut=state.modulesOff?.includes({portails:'portails',avancement:'portails',rendezvous:'portails',logiciels:'api',dates:'preuves',fichiers:'fichiers'}[tab])?'<p class="ls-warn">Votre formule ne permet plus de créer ici. Ce qui existe reste visible et peut être révoqué. Contactez LOGIS PRO AFRICA.</p>':''
    const root=mount(`<div class="ls-tabs" role="tablist" aria-label="Accès externes">${tabs.map(([k,n])=>`<button type="button" role="tab" data-share="${k}" aria-selected="${k===tab}">${n}</button>`).join('')}</div>${shut}${{portails:portals,rendezvous:meetings,avancement:()=>landShowcase.view(kit),documents,dates:()=>landStamps.view(kit)+landTech.dates(kit),fichiers:()=>landTech.files(kit),logiciels:software,appareils:machines,securite:()=>landSafety.view(kit),visas:()=>landSafety.visas(kit),coffre:()=>landSafe.view(kit)}[tab]()}`,{
      share:k=>{tab=k;draw()},invite,slots,publish:()=>quiet({action:'publish'},'Page publiée'),copypage:(_,b)=>copy(base()+'/demarches.html#'+data.page.token,b),unpublish:()=>confirm_('Retirer la page publique ?','Son lien cesse de fonctionner. Une nouvelle publication donnera un autre lien.','Retirer',()=>act({action:'unpublish',id:1},'Page retirée')),seal,glimpse:id=>glimpse(+id),unglimpse:id=>quiet({action:'seal-preview',id:+id,image:null},'Aperçu retiré'),key:()=>key(),calls,hook,qgiskey:()=>key(true),...landTech.actions(kit),...landSafety.actions(kit),...landStamps.actions(kit),...landSafe.actions(kit),...landShowcase.actions(kit),
      formset:()=>{const f=ask('Formulaire de contact',`<label class="wide">État<select name="active"><option value="1">Ouvert aux visiteurs</option><option value="0" ${data.form?.active===false&&data.form.received?'selected':''}>Fermé</option></select></label><label class="wide">Demandes acceptées par jour<input name="cap" type="number" min="1" max="500" required value="${data.form?.cap||30}"></label><p class="ls-note wide">Le visiteur donne son accord avant l’envoi. Répondez aux demandes de suppression en retirant la ligne du registre.</p>`,'Enregistrer',async()=>{await act({action:'form-set',active:f.elements.active.value==='1',cap:+f.elements.cap.value},'Formulaire réglé');closeModal();load()})},
      formlink:()=>{const u=o=>base()+'/demarches.html?origine='+o+'#'+data.page.token;modal('Placer le lien',`<div class="stack"><label>Code pour votre site<textarea class="lx-small" rows="4" readonly>${esc(`<a href="${u('site')}" rel="noopener">Demander un terrain</a>`)}</textarea></label>${['facebook','instagram','whatsapp'].map(o=>`<label>Lien pour ${o==='whatsapp'?'WhatsApp':cap(o)}<input readonly value="${esc(u(o))}"></label>`).join('')}<p class="ls-note">Chaque lien indique d’où vient la demande. L’application ne publie rien sur ces services.</p></div>`)},show:id=>show(+id),save:id=>save(+id),reply:id=>{const p=data.partners.find(x=>x.id===+id);create('echanges',{objet:'Message · '+p.name,partenaire:p.name,profil:p.profile,acces:p.id,type:'Message du cabinet',date:today(),etat:'Traité'})},
      unfile:id=>confirm_('Supprimer ce fichier ?','Il ne sera plus disponible sur le portail.','Supprimer',()=>act({action:'unfile',id:+id},'Fichier supprimé')),
      uninvite:id=>confirm_('Révoquer cet accès ?','Le lien cesse de fonctionner. Les fichiers échangés et le journal des visites sont supprimés ; les demandes restent dans le registre.','Révoquer',()=>act({action:'uninvite',id:+id},'Accès révoqué')),
      unseal:id=>confirm_('Révoquer ce document ?','<label>Motif affiché sur la page publique<input name="reason" required maxlength="200"></label>','Révoquer',f=>act({action:'unseal',id:+id,reason:f.elements.reason.value},'Document révoqué')),
      unkey:id=>confirm_('Révoquer cette clé ?','Le logiciel perd immédiatement l’accès.','Révoquer',()=>act({action:'unkey',id:+id},'Clé révoquée')),unhook:id=>confirm_('Retirer cette notification ?','Les avis en attente sont supprimés.','Retirer',()=>act({action:'unhook',id:+id},'Notification retirée')),
      allow:id=>quiet({action:'device-allow',id},'Appareil autorisé'),forget:id=>confirm_('Retirer cet appareil ?','Il pourra se reconnecter comme un nouvel appareil.','Retirer',()=>act({action:'device-forget',id},'Appareil retiré')),
      wipe:id=>confirm_('Effacer cet appareil ?','Ses sessions sont fermées maintenant. Les saisies hors ligne non envoyées seront perdues.','Effacer à distance',()=>act({action:'device-wipe',id},'Effacement demandé'))})
    landTech.ready(root,kit);landSafety.ready(root,kit);landStamps.ready(root,kit);landSafe.ready(root,kit);landShowcase.ready(root,kit);numbers(root)
    root.querySelectorAll('[data-send]').forEach(i=>i.onchange=()=>send(+i.dataset.send,i))
    const byp=root.querySelector('[data-byprint]');if(byp)byp.onsubmit=e=>{e.preventDefault();byPrint(byp)}
    const cmp=root.querySelector('[data-compare]');if(cmp)cmp.onchange=()=>compare(cmp)
    const net=root.querySelector('[data-network]')
    if(net)net.onsubmit=async e=>{e.preventDefault();const b=net.querySelector('button');b.disabled=true;net.querySelector('.g-error').textContent='';try{await act({action:'device-network',ranges:net.elements.ranges.value.split(/[\n,;]+/).map(t=>t.trim()).filter(Boolean),field:net.elements.field.checked},'Adresses enregistrées')}catch(err){net.querySelector('.g-error').textContent=err.message;b.disabled=false}}
    const s=root.querySelector('[data-strict]');if(s)s.onchange=()=>act({action:'device-strict',value:s.checked},s.checked?'Appareils autorisés seulement':'Tous les appareils sont acceptés').catch(()=>{s.checked=!s.checked})
  }
  landPilot.add({'foncier-acces':render})
  globalThis.landShare={stampOf,reload:async()=>{await load();if(page==='foncier-acces'&&data)draw()},tab(k){tab=k;go('foncier-acces')},reset(){matched=null;tab='portails';data=null;busy=false;landTech.reset();landSafety.reset();landStamps.reset();landSafe.reset();landShowcase.reset()}}
})()
