// Messagerie de l’agence · serveur, modèles, accords, campagnes, synthèse et journal.
;(()=>{
  const {mount,none,tag}=landPilot.kit,{post,keep,submit,ask,checked,when,tabs}=officeKit
  const DAYS=['le dimanche','le lundi','le mardi','le mercredi','le jeudi','le vendredi','le samedi','tous les jours']
  const STATES={attente:['info','En attente'],prise:['info','Envoi en cours'],'envoyé':['ok','Accepté par le serveur'],'échec':['danger','Échec'],incertain:['warn','À vérifier'],'annulé':['mute','Annulé']}
  const KINDS={essai:'Essai',etape:'Étape de dossier',vente:'Étape de vente',campagne:'Campagne',anniversaire:'Anniversaire',synthese:'Synthèse',appel:'Appel de loyer',quittance:'Reçu de loyer',devis:'Relance de devis',enquete:'Enquête de satisfaction',alerte:'Alerte de gestion'},PURPOSE={annonces:'Annonces du cabinet',dossier:'Suivi de ses dossiers',loyer:'Appels de loyer et reçus'}
  let tab='serveur',data=null,owner=null,memory={},sending=false,find=''
  const lead=()=>['manager','superadmin'].includes(sessionUser?.role)&&!sessionUser.restrictions?.includes('exports'),write=()=>!sessionUser.restrictions?.includes('readOnly')
  const act=async(body,done)=>{const r=await post('courier',body);data=r.view||r;if(done)toast(done);return r}
  const quiet=(body,done)=>act(body,done).then(draw,e=>toast(e.message,'error'))
  const TABS=()=>[...(lead()?[['serveur','Serveur'],['modeles','Modèles'],['accords','Accords'],['campagnes','Campagnes'],['synthese','Envois automatiques'],['journal','Journal']]:[]),...(window.pushPanel?[['appareil','Notifications']]:[])]
  const typing=()=>document.activeElement?.matches?.('.lpi :is(input:not([type=checkbox]),textarea,select)')
  async function load(){
    const user=sessionUser
    try{const next=await api('courier');if(user!==sessionUser||page!=='messagerie')return;data=next;if(!typing())draw()}
    catch(e){if(page==='messagerie'&&user===sessionUser)mount(`${none(esc(e.message))}<button type="button" class="btn" data-again>Réessayer</button>`,{again:render})}
  }
  function render(){
    if(owner!==sessionUser){owner=sessionUser;data=null;memory={};tab='serveur'}
    const list=TABS();if(!list.length)return mount(none('La messagerie est réservée à la direction.'))
    if(!list.some(([k])=>k===tab))tab=list[0][0]
    if(tab==='appareil')return draw()
    data?draw():mount('<p class="ls-none" role="status">Chargement…</p>');load()
  }
  const error='<p class="g-error wide" role="alert"></p>'

  function server(){
    const s=data.server,fixed=s?.source==='environnement',t=data.tested
    return `<div class="ls-cols"><section class="ls-panel"><header><h2>Votre serveur de courriel</h2><small>${s?(fixed?'Fixé par l’exploitant':'Réglé'):'Non réglé'}</small></header>
      ${s?'':'<p>Aucun message ne part tant que ce serveur n’est pas réglé. Les informations sont chez votre hébergeur de courriel.</p>'}
      ${fixed?`<p>${esc(s.host)}, port ${s.port}. Expéditeur : ${esc(s.from)}.</p>`:`<form class="ls-fields" data-keep="server"><label>Serveur SMTP<input name="host" required maxlength="253" autocomplete="off" placeholder="smtp.exemple.ci" value="${esc(s?.host||'')}"></label>
      <label>Port<select name="port">${[...new Set([465,587,2525,25,...(s?[s.port]:[])])].map(p=>`<option ${p===(s?.port||587)?'selected':''}>${p}</option>`).join('')}</select></label>
      <label>Identifiant<input name="user" maxlength="254" autocomplete="off" value="${esc(s?.user||'')}"></label><label>Mot de passe<input name="password" type="password" autocomplete="new-password" maxlength="500" placeholder="${s?.user?'Inchangé si vide':''}"></label>
      <label>Adresse d’expédition<input name="from" type="email" required value="${esc(s?.from||state.agency[0].email||'')}"></label><label>Nom affiché<input name="fromName" maxlength="100" value="${esc(s?.fromName||state.agency[0].name||'')}"></label>
      <label>Adresse de réponse, facultative<input name="replyTo" type="email" value="${esc(s?.replyTo||'')}"></label>${error}<div class="ls-exports wide"><button class="btn primary">Enregistrer le serveur</button>${s?'<button type="button" class="btn" data-unserver>Retirer le serveur</button>':''}</div></form>`}
      <p class="ls-note">La connexion est chiffrée et le certificat est vérifié. Le mot de passe est conservé chiffré et n’est jamais réaffiché. Les comptes qui exigent une connexion OAuth demandent un mot de passe d’application.</p></section>
      <div class="ls-stack"><section class="ls-panel"><header><h2>Envoyer un essai</h2></header>${s?`<form class="ls-fields" data-keep="test"><label class="wide">Adresse<input name="to" type="email" required value="${esc(state.agency[0].email||'')}"></label>${error}<button class="btn primary wide">Envoyer l’essai</button></form>`:none('Réglez d’abord le serveur.')}
      ${t?`<p>${tag(t.ok?'ok':'danger',t.ok?'Accepté':'Refusé')} ${when(t.at)}</p><p class="ls-note">Réponse du serveur : ${esc(t.reply||'aucune')}</p>`:''}</section>
      <section class="ls-panel"><header><h2>Limites et lien public</h2></header><form class="ls-fields" data-keep="limits"><label>Messages par 24 heures<input name="cap" type="number" min="1" max="2000" required value="${data.cap}"></label><label class="wide">Adresse publique de l’application<input name="site" type="url" ${data.siteFixed?'disabled':''} placeholder="https://gestion.votre-cabinet.ci" value="${esc(data.site)}"></label>${error}<button class="btn wide">Enregistrer les limites</button></form><p class="ls-note">${data.used} sur ${data.cap} utilisés. L’adresse publique sert au lien de désinscription : elle doit s’ouvrir depuis l’extérieur.</p></section></div></div>`
  }
  function templates(){
    return `<p class="ls-note">Les mots entre accolades sont remplacés à l’envoi. Un lien de désinscription s’ajoute à la fin de chaque message envoyé à un client.</p><div class="ls-stack">${data.templates.map(t=>`<section class="ls-panel"><header><h2>${esc(t.title)}</h2><small>${t.changed?'Modifié':'Texte de départ'}</small></header>
      <form class="ls-fields cm-text" data-keep="t-${t.key}" data-template="${t.key}"><label class="wide">Objet<input name="subject" required maxlength="150" value="${esc(t.subject)}"></label><label class="wide">Texte<textarea name="body" rows="8" required maxlength="8000">${esc(t.body)}</textarea></label><p class="ls-note wide">Champs possibles : ${t.vars.map(v=>'{'+v+'}').join(', ')}</p>${error}<div class="ls-exports wide"><button class="btn primary">Enregistrer le modèle</button>${t.changed?`<button type="button" class="btn" data-reset="${t.key}">Reprendre le texte de départ</button>`:''}</div></form></section>`).join('')}</div>`
  }
  function accords(){
    const on=data.accords.filter(a=>!a.revoked),q=find.toLowerCase(),list=on.filter(a=>(a.name+' '+a.email).toLowerCase().includes(q))
    return `<div class="lpi-bar"><label>Rechercher<input class="cm-find" type="search" value="${esc(find)}"></label>${write()?`<button type="button" class="btn primary" data-allow>${icon('plus',16)} Enregistrer un accord</button>`:''}</div>
      <section class="ls-panel"><header><h2>Contacts d’accord</h2><small>${on.length}</small></header>${list.map(a=>`<div class="ld-row"><span>${esc(a.name)}</span><small>${esc(a.email)} · ${PURPOSE[a.purpose]||''} · ${esc(a.source)}, le ${when(a.given)}${a.stale?' · adresse modifiée depuis, nouvel accord requis':''}</small><span>${write()?`<button type="button" class="btn" data-disallow="${a.contact}:${a.purpose}">Retirer</button>`:''}</span></div>`).join('')||none(on.length?'Aucun résultat.':'Aucun accord enregistré. Demandez l’accord de chaque client avant de lui écrire.')}</section>
      ${data.accords.some(a=>a.revoked)?`<section class="ls-panel"><header><h2>Accords retirés</h2></header>${data.accords.filter(a=>a.revoked).slice(0,50).map(a=>`<div class="ld-row"><span>${esc(a.name)}</span><small>${PURPOSE[a.purpose]||''} · ${esc(a.via||'')}, le ${when(a.revoked)}</small></div>`).join('')}</section>`:''}`
  }
  function allow(){
    const list=state.contacts.filter(c=>!c.anonymizedAt&&c.email).sort((a,b)=>a.name.localeCompare(b.name)),less=state.contacts.filter(c=>!c.anonymizedAt).length-list.length
    if(!list.length)return toast('Aucun contact n’a d’adresse de courriel.','error')
    const form=ask('Enregistrer un accord',`<fieldset class="wide lx-picks"><legend>Contacts</legend>${list.map(c=>`<label><input type="checkbox" name="contacts" value="${c.id}"> ${esc(c.name)} · ${esc(c.email)}</label>`).join('')}</fieldset>${less?`<p class="ls-note wide">${accord(less,'contact(s)')} sans courriel.</p>`:''}
      <fieldset class="wide lx-picks"><legend>Accord donné pour</legend><label><input type="checkbox" name="purposes" value="dossier" checked> Le suivi de ses dossiers</label><label><input type="checkbox" name="purposes" value="annonces"> Les annonces et messages du cabinet</label>${state.service!=='land'?'<label><input type="checkbox" name="purposes" value="loyer"> Les appels de loyer et les reçus</label>':''}</fieldset>
      <label class="wide">Comment l’accord a été donné<input name="source" required maxlength="200" placeholder="Fiche signée le…, courriel du…"></label>`,'Enregistrer l’accord',async()=>{
      const contacts=checked(form,'contacts').map(Number);if(!contacts.length)throw Error('Choisissez au moins un contact.')
      await act({action:'allow',contacts,purposes:checked(form,'purposes'),source:form.elements.source.value},'Accord enregistré');closeModal();draw()
    })
  }
  function campaigns(){
    const t=data.templates.find(x=>x.key==='campagne')
    return `<div class="ls-cols"><section class="ls-panel"><header><h2>Préparer une campagne</h2></header>${!data.server?none('Réglez d’abord le serveur de courriel.'):!write()?none('Votre compte est en lecture seule.'):`<form class="ls-fields cm-text" data-keep="campaign"><label>Nom de la campagne<input name="title" required maxlength="120"></label><label>Date d’envoi<input type="date" name="planned" required min="${today()}" value="${today()}"></label>
      <label class="wide">Destinataires<select name="audience">${data.audiences.map(a=>`<option value="${a.key}">${esc(a.title)} · ${a.count}</option>`).join('')}</select></label><label class="wide">Objet<input name="subject" required maxlength="150" value="${esc(t.subject)}"></label><label class="wide">Texte<textarea name="body" rows="10" required maxlength="8000">${esc(t.body)}</textarea></label><p class="ls-note wide">Champs possibles : {nom}, {cabinet}, {telephone}. Le nombre indique les contacts qui ont accepté les annonces.</p>${error}<button class="btn primary wide">Vérifier avant l’envoi</button></form>`}</section>
      <section class="ls-panel"><header><h2>Campagnes</h2></header>${data.campaigns.map(c=>`<div class="ld-row"><span>${esc(c.title)}</span><small>${fmtDate(c.planned)} · ${Object.entries(c.counts).map(([k,n])=>n+' '+STATES[k][1].toLowerCase()).join(', ')||'aucun message'}</small><span>${tag(c.state==='Lancée'?'info':'mute',c.state)}${write()&&c.state==='Lancée'&&c.counts.attente?`<button type="button" class="btn" data-stop="${c.id}">Arrêter</button>`:''}</span></div>`).join('')||none('Aucune campagne.')}
      <p class="ls-note">${data.cloud?'Version en ligne : les messages partent depuis le journal, ou au passage quotidien, vers 10 h. Un départ étalé exige un serveur permanent.':'Les messages partent par petits groupes chaque minute, dans la limite du plafond de '+data.cap+' par 24 heures. Le poste doit rester allumé.'}</p></section></div>`
  }
  function automatic(){
    const r=data.rules,d=data.digest,rule=(k,title,detail)=>`<label class="cm-rule"><input type="checkbox" name="${k}" value="1" ${r[k]?'checked':''} ${write()?'':'disabled'}><span><b>${title}</b><small>${detail}</small></span></label>`
    return `<div class="ls-cols"><section class="ls-panel"><header><h2>Messages aux clients</h2><small>Désactivés au départ</small></header><form class="stack" data-keep="rules">${state.service!=='rental'?rule('etape','Étape d’un dossier','Au client du dossier, s’il a accepté le suivi. Part cinq minutes après la dernière modification.')+rule('vente','Étape d’une vente','À l’acquéreur, dans les mêmes conditions.')+rule('devis','Relance d’un devis','Au client d’un devis à l’état « Envoyé », s’il a accepté le suivi. S’arrête dès que le devis change d’état.')+`<label>Relancer après (jours, séparés par une virgule)<input name="chase" required maxlength="20" value="${esc((data.chase||[7,15]).join(', '))}" ${write()?'':'disabled'}></label>`:''}${state.service!=='land'?rule('appel','Appel de loyer','Au locataire qui a accepté ces messages, avant chaque échéance non réglée. Un seul message par mois.')+`<label>Nombre de jours avant l’échéance<input type="number" name="ahead" min="0" max="20" required value="${data.ahead}" ${write()?'':'disabled'}></label>`+rule('quittance','Reçu de loyer','Avec le reçu en PDF, pour chaque paiement enregistré après l’activation.'):''}${rule('anniversaire','Anniversaire','À 8 h, aux contacts qui ont accepté les annonces et dont la date de naissance est renseignée.')}${error}${write()?'<button class="btn primary">Enregistrer ces choix</button>':''}</form></section>
      <section class="ls-panel"><header><h2>Synthèse aux associés</h2><small>${d.active?'Active':'Inactive'}</small></header><form class="ls-fields" data-keep="digest"><label>Jour<select name="day">${[1,2,3,4,5,6,0,7].map(i=>`<option value="${i}" ${i===d.day?'selected':''}>${cap(DAYS[i])}</option>`).join('')}</select></label><label>Heure d’Abidjan<select name="hour">${Array.from({length:24},(_,h)=>`<option value="${h}" ${h===d.hour?'selected':''}>${h} h</option>`).join('')}</select></label>
      <label class="wide">Adresses, une par ligne<textarea name="to" rows="3" maxlength="2600">${esc(d.to.join('\n'))}</textarea></label><label class="cm-rule wide"><input type="checkbox" name="active" value="1" ${d.active?'checked':''}><span><b>Envoyer la synthèse</b><small>Totaux de la semaine, sans aucun nom de client.</small></span></label>${error}<div class="ls-exports wide">${write()?'<button class="btn primary">Enregistrer la synthèse</button>':''}<button type="button" class="btn" data-digest>Voir le contenu</button></div></form>
      ${data.cloud?'<p class="ls-note">Version en ligne : un seul passage par jour. La synthèse est préparée vers 8 h et envoyée vers 10 h. Une autre heure exige un serveur permanent.</p>':'<p class="ls-note">Le poste doit être allumé. Un envoi manqué part à la réouverture, le jour même.</p>'}</section></div>`
  }
  function journal(){
    const ready=data.log.some(r=>r.state==='attente'&&r.due<=Date.now())
    return `<div class="lpi-bar">${write()&&data.server?`<button type="button" class="btn primary" data-send ${ready&&!sending?'':'disabled'}>${sending?'Envoi en cours…':'Envoyer les messages prêts'}</button>`:''}<p class="ls-note" role="status">${data.used} sur ${data.cap} messages utilisés en 24 heures.</p></div>
      <section class="ls-panel"><header><h2>Journal des envois</h2><small>200 derniers</small></header>${data.log.map(r=>{const [tone,name]=r.stuck?['warn','À vérifier']:STATES[r.state];return `<div class="ld-row"><span>${esc(r.subject||KINDS[r.kind])}</span><small>${KINDS[r.kind]} · ${esc(r.name||r.email||'adresse effacée')} · ${r.state==='attente'?'prévu le '+when(r.due):when(r.sent||r.claimed||r.created)}${r.reply?'<br>'+esc(r.reply):''}${r.stuck||r.state==='incertain'?'<br>Le serveur a peut-être reçu ce message. Vérifiez avant de le renvoyer.':''}</small><span>${tag(tone,name)}${write()&&r.state==='attente'?`<button type="button" class="btn" data-cancel="${r.id}">Annuler</button>`:''}${write()&&r.kind!=='essai'&&(r.stuck||['échec','incertain'].includes(r.state))?`<button type="button" class="btn" data-retry="${r.id}">Renvoyer</button>`:''}</span></div>`}).join('')||none('Aucun message. Rien ne part sans votre réglage.')}<p class="ls-note">« Accepté par le serveur » ne prouve pas que la personne a lu le message.</p></section>`
  }
  // Réserver puis envoyer, par petits groupes, tant qu’il reste des messages prêts.
  async function send(){
    if(sending)return
    sending=true;draw();let n=0
    try{
      for(let i=0;i<250;i++){
        const c=await post('courier',{action:'claim'});if(!c.batch){if(c.room===0)toast('Plafond de 24 heures atteint.','error');break}
        const r=await act({action:'deliver',batch:c.batch});n+=r.sent;if(page==='messagerie')draw()
        if(!r.sent){if(r.error)toast(r.error,'error');break}
        if(owner!==sessionUser)return
      }
      if(n)toast(accord(n,'message(s) accepté(s)'))
    }catch(e){toast(e.message,'error')}
    finally{sending=false;if(page==='messagerie')load()}
  }
  const views={serveur:server,modeles:templates,accords,campagnes:campaigns,synthese:automatic,journal}
  function draw(){
    if(page!=='messagerie')return
    const head=tabs(TABS(),tab,'Messagerie'),actions={tab:k=>{tab=k;render()}}
    if(tab==='appareil')return window.pushPanel(mount,head,actions)
    const root=mount(head+views[tab](),{...actions,unserver:()=>ask('Retirer le serveur ?','<p class="wide">Plus aucun message ne partira. Les accords et le journal sont conservés.</p>','Retirer le serveur',async()=>{await act({action:'unserver'},'Serveur retiré');closeModal();draw()}),
      reset:key=>{delete memory['t-'+key];quiet({action:'template',key,reset:true},'Texte de départ repris')},allow,disallow:v=>{const [contact,purpose]=v.split(':');quiet({action:'disallow',contact:+contact,purpose},'Accord retiré')},
      stop:id=>quiet({action:'stop',id:+id},'Campagne arrêtée'),cancel:id=>quiet({action:'cancel',id:+id},'Message annulé'),send,
      retry:id=>ask('Renvoyer ce message ?','<p class="wide">Si le premier envoi est arrivé, la personne le recevra deux fois.</p>','Renvoyer',async()=>{await act({action:'again',id:+id},'Message remis en attente');closeModal();draw()}),
      digest:()=>post('courier',{action:'digest'}).then(m=>modal(m.subject,`<p style="white-space:pre-line">${esc(m.body)}</p>`),e=>toast(e.message,'error'))})
    keep(root,memory)
    const form=k=>root.querySelector(`form[data-keep="${k}"]`),on=(k,go)=>{const f=form(k);if(f)submit(f,go,memory)}
    on('server',async f=>{await act({action:'server',host:f.host.value.trim(),port:+f.port.value,user:f.user.value.trim(),password:f.password.value,from:f.from.value.trim(),fromName:f.fromName.value,replyTo:f.replyTo.value.trim()},'Serveur enregistré');delete memory.server;draw()})
    on('test',async f=>{const r=await act({action:'test',to:f.to.value.trim()});toast(r.essai.ok?'Essai accepté par le serveur':'Essai refusé',r.essai.ok?'success':'error');draw()})
    on('limits',async f=>{await act({action:'options',cap:+f.cap.value,...(f.site.value&&!data.siteFixed?{site:f.site.value}:{})},'Limites enregistrées');delete memory.limits;draw()})
    for(const f of root.querySelectorAll('[data-template]'))submit(f,async x=>{await act({action:'template',key:f.dataset.template,subject:x.subject.value,body:x.body.value},'Modèle enregistré');delete memory[f.dataset.keep];draw()},memory)
    on('rules',async(_,f)=>{await act({action:'options',...(f.elements.ahead?{ahead:+f.elements.ahead.value}:{}),...(f.elements.chase?{chase:f.elements.chase.value.split(/[\s,;]+/).filter(Boolean).map(Number)}:{}),rules:Object.fromEntries([...f.querySelectorAll('[type=checkbox]')].map(i=>[i.name,i.checked]))},'Choix enregistrés');delete memory.rules;draw()})
    on('digest',async f=>{await act({action:'options',digest:{active:f.active.checked,day:+f.day.value,hour:+f.hour.value,to:f.to.value.split(/[\s,;]+/)}},'Synthèse enregistrée');delete memory.digest;draw()})
    const c=form('campaign')
    if(c)submit(c,async f=>{
      const a=data.audiences.find(x=>x.key===f.audience.value),body={action:'campaign',title:f.title.value,planned:f.planned.value,audience:a.key,subject:f.subject.value,body:f.body.value,confirmed:a.count}
      if(!a.count)throw Error('Aucun contact de cette sélection n’a accepté les annonces.')
      ask('Confirmer la campagne',`<p class="wide"><b>${accord(a.count,'destinataire(s)')}</b> · ${esc(a.title)} · envoi le ${fmtDate(body.planned)}</p><p class="wide"><b>${esc(body.subject)}</b></p><p class="wide cm-preview">${esc(body.body)}</p>`,'Programmer '+accord(a.count,'message(s)'),async()=>{await act(body,'Campagne enregistrée');delete memory.campaign;closeModal();draw()})
    })
    const search=root.querySelector('.cm-find');if(search)search.oninput=()=>{find=search.value;const at=search.selectionStart;draw();const next=el('content').querySelector('.cm-find');next.focus();next.setSelectionRange(at,at)}
  }
  landPilot.add({messagerie:render})
  globalThis.courierDesk={tab:k=>{tab=k;go('messagerie')}}
})()
