const platformRoutes=['platform','admin','agencies','security','subscriptions','saas-plans','posts']
const onPlatform=()=>isAdmin()&&platformRoutes.includes(page)
;(()=>{
let rangeDays=14,filter='',query='',nextAction=null,sequence=0
const palette={'Actif':'#07ae7e','Essai':'#6788ef','Échu':'#f0a239','Résilié':'#e06e68','Suspendu':'#9367ca','À configurer':'#a6b5c7'}
const folded=v=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const dateDiff=(date,day)=>Math.round((Date.parse(date)-Date.parse(day))/86400000)
const active=a=>a.status==='Actif'
const pending=a=>['Actif','Essai'].includes(a.status)&&a.days<=rangeDays
const chip=a=>`<span class="saBadge" style="--tint:${palette[a.status]}">${a.status}</span>`
const title=(text,link,call)=>`<div class="panelTitle"><h2>${text}</h2><button class="saLink" data-onclick="${call}">${link} ${icon('arrow',16)}</button></div>`
const activity=e=>`<div class="saEvent"><i>${icon(e.action==='Connexion refusée'?'alert':e.action==='Connexion'?'user':'shield',18)}</i><div><b>${esc(e.action)}</b><small>${esc(e.actor)}${e.target!==e.actor?' · '+esc(e.target):''}</small></div><time>${fmtDate(e.date.slice(0,10))} · ${esc(e.date.slice(11,16))}</time></div>`
const badge=(a)=>`<span class="saName"><b>${initial(a.name)}</b><span>${esc(a.name)}<small>${esc(a.subscription?.plan||'Sans formule')}</small></span></span>`
function decorate(data){
 for(const a of data.agencies){
 const s=a.subscription
 a.days=s?dateDiff(s.renewal,data.asOf):Infinity
 a.status=!a.active?'Suspendu':!s?'À configurer':s.status==='Résilié'?'Résilié':a.days<0?'Échu':s.status
 }
 return data
}
function frame(){
 const link=(k,label)=>`<button class="navItem ${page===k?'selected':''}" data-onclick="go('${k}')">${icon(nav[k][1],19)}${label||nav[k][0]}</button>`
 navTop=el('side').querySelector('nav')?.scrollTop||0
 el('side').innerHTML=`<button class="brand" data-onclick="go('platform')"><img src="/mark.svg" width="37" alt="">LOGIS PRO <span>AFRICA</span></button>
 <div class="saMode">${icon('admin',18)} Super Admin</div>
 <nav><h4>Plateforme</h4>${link('platform','Vue d’ensemble')}${link('agencies')}${link('admin','Utilisateurs')}${link('subscriptions')}${link('saas-plans','Plans SaaS')}${link('posts','Postes & clés')}
 <h4>Suivi</h4>${link('security')}<h4>Gestion immobilière</h4>${link('dashboard','Espace agence')}</nav>
 <div class="sideFoot"><button class="navItem" data-onclick="profile()">${icon('account',19)} Mon compte</button><button class="navItem" data-onclick="signOut()">${icon('off',19)} Déconnexion</button></div>`
 el('top').innerHTML=`<button class="icon-btn menu" aria-label="Menu" data-onclick="toggleMenu()">${icon('menu',22)}</button><button class="searchBar" data-onclick="saSearch()">${icon('search',19)}<span>Rechercher une agence, un compte…</span><kbd>Ctrl K</kbd></button>
 <button class="icon-btn bell" title="Échéances" data-onclick="saList('urgent')">${icon('bell',21)}</button>
 <button class="profile" aria-label="Mon compte" data-onclick="profile()"><b>${initial(sessionUser.name)}</b><span>${esc(sessionUser.name)}<small>Super Admin</small></span>${icon('chevron',16)}</button>`
 const [text,,,sub]=nav[page]
 el('heading').innerHTML=`<div><h1>${text}</h1><p>${sub}</p></div><div class="actions">${page==='platform'?`<button type="button" class="btn" data-agency-dashboard data-onclick="go('dashboard')">${icon('dashboard',17)} Espace agence</button><button class="btn" data-onclick="renderPlatform()" title="Actualiser les indicateurs">${icon('refresh',16)} Actualiser</button><button class="btn primary" data-onclick="saNew()">${icon('plus',18)} Nouvelle agence</button>`:page==='subscriptions'?'<button class="btn" data-onclick="renderPlatform()">Actualiser</button>':''}</div>`
 document.title=text+' · LOGIS PRO AFRICA'
 el('content').innerHTML=attrToData('<p role="status">Chargement…</p>')
 el('side').querySelector('nav').scrollTop=navTop
}
function overview({agencies:rows,events,failures,sessions,demo,workstations=[],pendingWorkstations=0}){
 const count=rows.filter(a=>a.active).length
 const clients=rows.filter(active)
 const mrr=Math.round(clients.reduce((n,a)=>n+a.subscription.amount/(a.subscription.plan==='Annuel'?12:1),0))
 const users=rows.reduce((n,a)=>n+(a.active?a.enabled:0),0)
 const urgent=rows.filter(a=>a.status==='Échu'||pending(a))
 const ranked=[...rows].filter(a=>a.active).sort((a,b)=>b.enabled-a.enabled).slice(0,7)
 const max=Math.max(1,...ranked.map(a=>a.enabled))
 const kpi=(symbol,label,value,sub,action)=>`<button class="panel kpi" data-onclick="${action}"><span><i>${icon(symbol,18)}</i>${label}</span><strong>${value}</strong><small>${sub}</small></button>`
 let arc=0,slices=[],legend=''
 for(const [status,color] of Object.entries(palette)){
   const n=rows.filter(a=>a.status===status).length
   if(!n)continue
   const end=arc+(100*n/rows.length)
   slices.push(color+' '+arc+'% '+end+'%')
   arc=end
   legend+=`<button data-onclick="saList('${status}')"><i style="background:${color}"></i>${status}<b>${n}</b></button>`
 }
 const wsBadge=s=>s==='activated'?'<span class="saBadge" style="--tint:#07ae7e">Activé</span>':s==='revoked'?'<span class="saBadge" style="--tint:#e06e68">Révoqué</span>':'<span class="saBadge" style="--tint:#f0a239">En attente</span>'
 const wsRows=workstations.slice(0,8).map(w=>`<tr>
   <td><strong>${esc(w.agencyName||'Agence #'+w.agencyId)}</strong><small style="display:block;color:#64748b">${esc(w.userName)} (${esc(w.userLogin)})</small></td>
   <td><strong>${esc(w.os)}</strong><small style="display:block;color:#64748b">${esc(w.deviceLabel)}</small></td>
   <td><code>${esc(w.fingerprint)}</code></td>
   <td>${wsBadge(w.status)}</td>
   <td>${w.activationCode?`<code style="font-weight:700;color:#064E3B">${esc(w.activationCode)}</code>`:'<small style="color:#64748b">Non généré</small>'}</td>
   <td style="white-space:nowrap">
     ${w.status!=='revoked'?`<button type="button" class="btn primary" data-ws-gen="${w.id}">${icon('key',14)} ${w.activationCode?'Régénérer':'Générer code'}</button>`:''}
     ${w.activationCode?`<button type="button" class="btn" data-ws-copy="${esc(w.activationCode)}">${icon('clipboard',14)} Copier</button>`:''}
     ${w.status!=='revoked'?`<button type="button" class="btn" data-ws-revoke="${w.id}" style="color:#b91c1c">Révoquer</button>`:''}
   </td>
 </tr>`).join('')
 el('content').innerHTML=`<section class="kpis saKpis">
 ${kpi('wallet','Revenu mensuel prévu',mrr.toLocaleString('fr-FR')+' <em>FCFA</em>',clients.length+' abonnements actifs',"saList('Actif')")}
 ${kpi('building','Agences actives',count,'Sur '+rows.length+' agences inscrites',"go('agencies')")}
 ${kpi('users','Comptes actifs',users,sessions+' avec session en cours',"go('admin')")}
 ${kpi('key','Postes clients',workstations.length,pendingWorkstations+' en attente de code',"go('posts')")}
 </section>
 <section class="panel saPanel" style="margin-top:16px">
  ${title('Postes clients détectés & Codes uniques d’activation','Tous les postes',"go('posts')")}
  ${workstations.length?`<div style="overflow-x:auto"><table class="lp-table" id="saWorkstationsTable"><thead><tr><th>Agence / Utilisateur</th><th>Système détecté</th><th>ID Poste</th><th>Statut</th><th>Code unique</th><th>Actions</th></tr></thead><tbody>${wsRows}</tbody></table></div>`:'<p style="color:#64748b;margin:8px 0">Aucun poste client enregistré pour le moment. Dès qu’un utilisateur se connecte, son système (Windows, Android, iOS, macOS, Linux) apparaît automatiquement ici.</p>'}
 </section>
 <section class="saGraphs">
 <div class="panel saPanel">${title('Comptes actifs par agence','Toutes les agences',"go('agencies')")}
 <div class="saBarList">${ranked.map(a=>`<button data-onclick="saUsers(${a.id})"><span>${esc(a.name)}</span><i><b style="width:${100*a.enabled/max}%"></b></i><strong>${a.enabled}</strong></button>`).join('')}</div></div>
 <div class="panel saPanel saMix">${title('Abonnements','Gérer',"saList('')")}
 <div class="saDistribution"><div class="saPie" style="background:conic-gradient(${slices.join(',')})"><div><b>${rows.length}</b><small>Agences</small></div></div><div class="saLegend">${legend}</div></div>
 <small>${demo?'Données et tarifs fictifs. ':''}Seuls les contrats actifs à jour entrent dans la prévision. Les paiements restent à vérifier.</small></div>
 </section>
 <section class="saGraphs">
 <div class="panel saPanel"><div class="panelTitle"><h2>Échéances à suivre</h2>
 <select id="saPeriod" aria-label="Horizon des échéances">${[7,14,30,60].map(n=>`<option value="${n}" ${n===rangeDays?'selected':''}>${n} jours</option>`).join('')}</select></div>
 <div id="saDue"></div>
 <button class="saLink" data-onclick="saList('')">Tous les abonnements ${icon('arrow',16)}</button></div>
 <div class="panel saPanel">${title('Dernière activité','Journal',"go('security')")}
 ${events.slice(0,4).map(activity).join('')||'<p>Aucun événement.</p>'}
 <button class="saSummary" data-onclick="go('security')">${icon('shield',17)} ${failures} échec(s) de connexion en 24 h</button>
 </div></section>`
 const wsTable=el('saWorkstationsTable')
 if(wsTable){
   wsTable.onclick=async e=>{
     const genBtn=e.target.closest('[data-ws-gen]')
     if(genBtn){
       genBtn.disabled=true
       try{
         const res=await api('admin/workstations/'+genBtn.dataset.wsGen+'/generate-code',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
         toast('Code unique généré : '+res.activationCode)
         renderPlatform()
       }catch(err){toast(err.message,'error');genBtn.disabled=false}
       return
     }
     const copyBtn=e.target.closest('[data-ws-copy]')
     if(copyBtn){
       try{await navigator.clipboard.writeText(copyBtn.dataset.wsCopy);toast('Code copié : '+copyBtn.dataset.wsCopy)}
       catch{toast('Code : '+copyBtn.dataset.wsCopy)}
       return
     }
     const revBtn=e.target.closest('[data-ws-revoke]')
     if(revBtn){
       if(!confirm('Révoquer définitivement ce poste client ?'))return
       revBtn.disabled=true
       try{
         await api('admin/workstations/'+revBtn.dataset.wsRevoke+'/revoke',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
         toast('Poste révoqué.')
         renderPlatform()
       }catch(err){toast(err.message,'error');revBtn.disabled=false}
     }
   }
 }
 const box=el('saDue')
 box.innerHTML=urgent.sort((a,b)=>a.days-b.days).slice(0,5).map(a=>`<button class="saDueRow" data-id="${a.id}">${badge(a)}${chip(a)}<span>${fmtDate(a.subscription.renewal)}<small>${a.days<0?'Dépassée de '+(-a.days)+' j':a.days?'Dans '+a.days+' j':'Aujourd’hui'}</small></span>${icon('right',16)}</button>`).join('')||'<p>Aucune échéance sur cette période.</p>'
 box.onclick=e=>{const id=e.target.closest('[data-id]')?.dataset.id;if(id)edit(rows.find(a=>a.id===+id))}
 el('saPeriod').onchange=e=>{rangeDays=+e.target.value;renderPlatform()}
}
function edit(a){
 const sub=a.subscription
 const box=modal('Abonnement · '+a.name,`<form id="saForm" class="stack">
 <label>Domaine de l’agence<select name="service">
 ${a.service&&a.service!=='both'?'':`<option value="">${a.service?'Locatif et foncier · domaine à choisir':'Forfait historique · 200 000 FCFA par an'}</option>`}
 ${Object.entries(servicePlans.plans).map(([key,p])=>`<option value="${key}" ${key===a.service?'selected':''}>${p.title}</option>`).join('')}
 </select></label><small id="saScope"></small>
 <label>Offre<select name="offer">
   <option value="annual">Annuel · installation et SAV</option>
   <option value="other" ${sub&&sub.plan!=='Annuel'?'selected':''}>Autre formule</option>
 </select></label>
 <label>Formule<input name="plan" required maxlength="80" value="${esc(sub?.plan)}" placeholder="Nom de l’offre"></label>
 <label>Tarif (FCFA)<input type="number" required min="0" max="10000000000" name="amount" value="${sub?.amount??''}"></label>
 <label>Statut commercial<select name="status">${['Essai','Actif','Résilié'].map(k=>`<option ${k===sub?.status?'selected':''}>${k}</option>`).join('')}</select></label>
 <label>Échéance ou fin du contrat<input required type="date" name="renewal" value="${sub?.renewal||''}"></label>
 <label id="saSign">Signataire habilité · nom et fonction<input name="signatory" maxlength="120" minlength="2"></label>
 <small id="saHint"></small>
 <p role="alert"></p><button class="btn primary">Enregistrer</button></form><div id="saHistory"></div>`,510)
 const form=box.querySelector('form')
 const history=box.querySelector('#saHistory')
 const fields=form.elements
 const submit=form.querySelector('button')
 function refresh(){
   const annual=fields.offer.value==='annual'
   const validate=annual&&fields.status.value==='Actif'
   const chosen=fields.service.value||a.service,scope=servicePlans.find(chosen)
   fields.plan.readOnly=annual
   fields.amount.readOnly=annual&&!scope
   fields.amount.min=annual&&scope?scope.min:0
   fields.amount.max=annual&&scope?scope.max:10000000000
   box.querySelector('#saScope').textContent=scope?'Installation annuelle · '+servicePlans.range(chosen):''
   if(annual){
     fields.plan.value='Annuel'
     if(!scope)fields.amount.value=200000
     else if(!fields.amount.value||fields.amount.value<scope.min||fields.amount.value>scope.max)fields.amount.value=scope.min
   }else if(fields.plan.value==='Annuel'){
     fields.plan.value=sub?.plan==='Annuel'?'':sub?.plan||''
     fields.amount.value=sub?.plan==='Annuel'?'':sub?.amount??''
   }
   fields.renewal.disabled=validate
   fields.renewal.parentElement.hidden=validate
   fields.signatory.required=validate
   fields.signatory.parentElement.hidden=!validate
   const renew=sub?.plan==='Annuel'&&sub.status==='Actif'&&sub.renewal>today()
   submit.textContent=validate?(renew?'Renouveler pour un an et émettre la proforma':'Valider un an et émettre la proforma'):'Enregistrer'
   form.querySelector('#saHint').textContent=validate?
     'Installation complète, activation et SAV inclus. Début le '+fmtDate(renew?sub.renewal:today())+'. La proforma sera disponible dans le tableau de bord du client. Aucun prélèvement automatique.':
     'L’accès au logiciel se gère dans Agences. Aucun paiement ne sera déclenché.'
 }
 fields.service.onchange=refresh
 fields.offer.onchange=()=>{
   if(fields.offer.value==='annual')fields.status.value='Actif'
   refresh()
 }
 fields.status.onchange=refresh
 if(!sub)fields.status.value='Actif'
 refresh()
 api('admin/subscriptions/'+a.id).then(({history:rows,signatory,proforma})=>{
 if(signatory){fields.signatory.value=signatory;fields.signatory.readOnly=true}
 history.innerHTML='<h3>Historique</h3>'+rows.map(s=>`<p>${esc(s.plan)} · ${esc(s.status)} · ${money(s.amount)} · ${fmtDate(s.renewal)}<small>${esc(s.at)} UTC · ${esc(s.actor)}</small></p>`).join('')
 if(proforma){
   const view=document.createElement('button')
   view.className='btn'
   view.textContent='Proforma '+proforma.reference
   view.onclick=()=>showSubscriptionProforma(proforma)
   history.prepend(view)
 }
 }).catch(e=>history.textContent=e.message)
 form.onsubmit=async e=>{
 e.preventDefault()
 const data=Object.fromEntries(new FormData(form))
 if(data.offer==='other'&&data.plan.trim()==='Annuel'){
   form.querySelector('[role=alert]').textContent='Sélectionnez l’offre annuelle.'
   return
 }
 delete data.offer
 if(!data.service)delete data.service
 data.amount=Number(data.amount);data.revision=sub?.revision||0
 form.querySelector('button').disabled=true
 try{
 const saved=await api('admin/subscriptions/'+a.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(form.isConnected){closeModal();renderPlatform();if(saved.proforma)showSubscriptionProforma(saved.proforma)}
 toast('Abonnement enregistré')
 }catch(err){form.querySelector('[role=alert]').textContent=err.message;form.querySelector('button').disabled=false}
 }
}
function list(rows){
 el('content').innerHTML=`<section class="panel saPanel"><div class="saFilters"><input type="search" aria-label="Rechercher" placeholder="Agence ou formule…" value="${esc(query)}"><select aria-label="Statut"><option value="">Tous les statuts</option><option value="urgent">Échues ou sous ${rangeDays} jours</option>${Object.keys(palette).map(k=>`<option>${k}</option>`).join('')}</select></div>
 <div id="saResults"></div></section>`
 const select=el('content').querySelector('select')
 select.value=filter
 function draw(){
 const entries=rows.filter(a=>folded(a.name+' '+(a.subscription?.plan||'')).includes(folded(query.trim()))&&(!filter||(filter==='urgent'?a.status==='Échu'||pending(a):a.status===filter)))
 el('saResults').innerHTML=`<div class="saLine saHeader"><span>Agence et formule</span><span>Statut</span><span>Tarif</span><span>Échéance</span></div>`+entries.map(a=>`<div class="saLine">${badge(a)}${chip(a)}<span>${a.subscription?money(a.subscription.amount)+(a.subscription.plan==='Annuel'?' / an':' / mois'):'—'}</span><span>${a.subscription?fmtDate(a.subscription.renewal):'—'}</span><button class="btn" data-id="${a.id}">${a.subscription?'Modifier':'Configurer'}</button></div>`).join('')+`<small>${entries.length} sur ${rows.length} agences · Le statut commercial ne change pas les droits d’accès.</small>`
 }
 draw()
 el('content').querySelector('input').oninput=e=>{query=e.target.value;draw()}
 select.onchange=()=>{filter=select.value;draw()}
 el('saResults').onclick=e=>{const id=e.target.closest('button')?.dataset.id;if(id)edit(rows.find(a=>a.id===+id))}
}
window.saList=status=>{filter=status;query='';go('subscriptions')}
window.saUsers=id=>{nextAction={scope:id};go('admin')}
window.saNew=()=>{nextAction={create:true};go('agencies')}
window.saSearch=async()=>{
 const box=modal('Recherche sur la plateforme','<input id="q" type="search" placeholder="Nom, identifiant, agence…"><div></div>')
 const input=box.querySelector('input'),output=box.lastElementChild
 input.focus()
 try{
 const {users,agencies}=await api('admin/overview')
 const entries=[...agencies.map(a=>[a.id,a.name,'Agence']),...users.map(u=>[u.agencyId,u.name+' · '+u.login,'Compte'])]
 input.oninput=()=>output.innerHTML=entries.filter(([,s])=>folded(s).includes(folded(input.value))).slice(0,40).map(([id,name,kind])=>`<button class="match" data-onclick="saUsers(${id})">${esc(name)}<small>${kind}</small></button>`).join('')||'<p>Aucun résultat</p>'
 input.oninput()
 }catch(e){output.textContent=e.message}
}
window.renderPlatform=async()=>{
 const n=++sequence
 frame()
 if(['admin','agencies','security','posts'].includes(page)){
 const intent=nextAction||{}
 nextAction=null
 return renderAdmin(({admin:'users',agencies:'agencies',security:'events',posts:'posts'})[page],intent)
 }
 try{
 const data=decorate(await api('admin/dashboard'))
 if(n!==sequence||!onPlatform())return
 if(data.agencies.some(a=>pending(a)||a.status==='Échu'))el('top').querySelector('.bell').insertAdjacentHTML('beforeend','<i></i>')
 if(page==='platform')overview(data)
 else if(page==='saas-plans')await renderSaasPlans()
 else list(data.agencies)
 }catch(e){if(onPlatform())el('content').innerHTML=`<div class="panel stack saPanel">${esc(e.message)}<button class="btn" data-onclick="renderPlatform()">Réessayer</button></div>`}
}
async function renderSaasPlans(){
 const [{plans},modules]=await Promise.all([api('admin/saas-plans'),api('admin/modules')])
 const rows=Object.entries(servicePlans.plans).map(([k,p])=>`<article class="saPlanCard"><h3>${p.title}</h3><p>${servicePlans.range(k)} par an</p><p>${p.features}</p></article>`).join('')+Object.entries(plans).filter(([,plan])=>plan.period!=='monthly').map(([name,{amount,currency,period,features}])=>`
  <article class="saPlanCard">
   <h3>${esc(name)}${name==='Annuel'?' historique':''}</h3>
   <p class="saPlanPrice">${amount?amount.toLocaleString('fr-FR')+' '+currency+'/'+(period==='yearly'?'an':'mois'):'Sur devis'}</p>
   <ul>${features.map(f=>`<li>${esc(f)}</li>`).join('')}</ul>
  </article>`).join('')
 if(page!=='saas-plans')return
 el('content').innerHTML=`<section class="saPlans">${rows}</section><section class="panel stack saPanel" id="saModules"><h2>Modules ouverts par formule</h2><p>Une case décochée ferme le module pour toutes les agences de la formule, à l’écran et sur le serveur. Les données déjà enregistrées restent lisibles.</p>${modules.plans.map((p,i)=>`<fieldset data-plan="${i}" style="border:1px solid var(--line,#cdd9db);border-radius:12px;padding:12px"><legend><b>${esc(p.plan)}</b> · ${p.agencies} agence${p.agencies>1?'s':''}</legend>${Object.entries(modules.modules).map(([k,n])=>`<label style="display:flex;gap:10px;align-items:center;min-height:44px"><input type="checkbox" value="${k}" style="width:20px;height:20px;flex:none" ${p.off.includes(k)?'':'checked'}> ${esc(n)}</label>`).join('')}<button type="button" class="btn">Enregistrer cette formule</button></fieldset>`).join('')}</section>`
 el('content').querySelectorAll('[data-plan]').forEach(f=>f.querySelector('button').onclick=async e=>{const b=e.target;b.disabled=true;try{await api('admin/modules',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({plan:modules.plans[f.dataset.plan].plan,off:[...f.querySelectorAll('input:not(:checked)')].map(i=>i.value)})});toast('Modules enregistrés')}catch(err){toast(err.message,'error')}b.disabled=false})
}
})()

// Même document figé lors de la validation, côté agence et côté plateforme.
function showSubscriptionProforma(doc){
 const {issuer,client}=doc
 const party=p=>[p.address,p.phone,p.email,p.rccm&&'RCCM '+p.rccm,p.ncc&&'NCC '+p.ncc].filter(Boolean).map(esc).join(' · ')
 const html=`<article style="padding:16px;background:white;color:#17243a;border:1px solid #cdd9db;border-radius:12px;overflow-wrap:anywhere;line-height:1.55">
   <header style="border-bottom:2px solid #064e3b;padding-bottom:12px">
     ${doc.demo?'<strong>SPÉCIMEN · DÉMONSTRATION</strong>':''}
     <h2 style="color:#064e3b">PROFORMA · ${esc(doc.reference)}</h2>
     Émise le ${fmtDate(doc.issuedAt.slice(0,10))} · Côte d’Ivoire
   </header>
   <p style="margin:12px 0"><strong>Émetteur · ${esc(issuer.name)}</strong><br>${party(issuer)}</p>
   <p style="margin:12px 0"><strong>Client · ${esc(client.name)} (agence n° ${esc(client.agencyId)})</strong><br>${party(client)}</p>
   <section style="padding:12px;background:#ecfdf5;color:#064e3b">
     <b>Abonnement annuel LOGIS PRO AFRICA</b><br>
     ${doc.services.map(esc).join(' · ')}<br>
     Début le ${fmtDate(doc.start)} · Échéance le ${fmtDate(doc.renewal)}<br>
     <strong>Montant HT · ${money(doc.amount)} (${esc(doc.currency)})</strong>
   </section>
   <h3 style="margin-top:14px">Conditions</h3>
   <ul style="padding-left:18px">${doc.clauses.map(c=>`<li>${esc(c)}</li>`).join('')}</ul>
   <footer style="border-top:1px solid #cdd9db;padding-top:12px">Signataire habilité · ${esc(issuer.signatory)}
   ${issuer.signature?`<br><img alt="Signature de l’émetteur" style="max-height:72px;max-width:100%" src="${esc(issuer.signature)}">`:'<br>Signature manuscrite ____________________'}</footer>
 </article>`
 const box=modal('Proforma · '+doc.reference,`<div class="stack">${html}<button type="button" class="btn primary" data-print-proforma>Imprimer / PDF</button></div>`,720)
 box.querySelector('[data-print-proforma]').onclick=()=>printSheet('Proforma-'+doc.reference,html)
}
