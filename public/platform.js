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
 <h4>Suivi</h4>${link('security')}<h4>Gestion locative</h4>${link('dashboard','Espace agence')}</nav>
 <div class="sideFoot"><button class="navItem" data-onclick="profile()">${icon('account',19)} Mon compte</button><button class="navItem" data-onclick="signOut()">${icon('off',19)} Déconnexion</button></div>`
 el('top').innerHTML=`<button class="icon-btn menu" aria-label="Menu" data-onclick="toggleMenu()">${icon('menu',22)}</button><button class="searchBar" data-onclick="saSearch()">${icon('search',19)}<span>Rechercher une agence, un compte…</span><kbd>Ctrl K</kbd></button>
 <button class="icon-btn bell" title="Échéances" data-onclick="saList('urgent')">${icon('bell',21)}</button>
 <button class="profile" aria-label="Mon compte" data-onclick="profile()"><b>${initial(sessionUser.name)}</b><span>${esc(sessionUser.name)}<small>Super Admin</small></span>${icon('chevron',16)}</button>`
 const [text,,,sub]=nav[page]
 el('heading').innerHTML=`<div><h1>${text}</h1><p>${sub}</p></div><div class="actions">${page==='platform'?`<button class="btn" data-onclick="renderPlatform()" title="Actualiser les indicateurs">${icon('refresh',16)} Actualiser</button><button class="btn primary" data-onclick="saNew()">${icon('plus',18)} Nouvelle agence</button>`:page==='subscriptions'?'<button class="btn" data-onclick="renderPlatform()">Actualiser</button>':''}</div>`
 document.title=text+' · LOGIS PRO AFRICA'
 el('content').innerHTML=attrToData('<p role="status">Chargement…</p>')
 el('side').querySelector('nav').scrollTop=navTop
}
function overview({agencies:rows,events,failures,sessions,demo,workstations=[],pendingWorkstations=0}){
 const count=rows.filter(a=>a.active).length
 const clients=rows.filter(active)
 const mrr=clients.reduce((n,a)=>n+a.subscription.amount,0)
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
 <label>Formule<input name="plan" required maxlength="80" value="${esc(sub?.plan)}" placeholder="Nom de l’offre"></label>
 <label>Tarif mensuel (FCFA)<input type="number" required min="0" max="10000000000" name="amount" value="${sub?.amount??''}"></label>
 <label>Statut commercial<select name="status">${['Essai','Actif','Résilié'].map(k=>`<option ${k===sub?.status?'selected':''}>${k}</option>`).join('')}</select></label>
 <label>Échéance ou fin du contrat<input required type="date" name="renewal" value="${sub?.renewal||''}"></label>
 <small>Suivi manuel. À l’échéance, l’abonnement quitte les prévisions le lendemain. L’accès se gère dans Agences. Aucun paiement ni facture ne sera généré.</small>
 <p role="alert"></p><button class="btn primary">Enregistrer</button></form><div id="saHistory"></div>`,510)
 const form=box.querySelector('form')
 const history=box.querySelector('#saHistory')
 if(sub)api('admin/subscriptions/'+a.id).then(({history:rows})=>{
 history.innerHTML='<h3>Historique</h3>'+rows.map(s=>`<p>${esc(s.plan)} · ${esc(s.status)} · ${money(s.amount)} · ${fmtDate(s.renewal)}<small>${esc(s.at)} UTC · ${esc(s.actor)}</small></p>`).join('')
 }).catch(e=>history.textContent=e.message)
 form.onsubmit=async e=>{
 e.preventDefault()
 const data=Object.fromEntries(new FormData(form))
 data.amount=Number(data.amount);data.revision=sub?.revision||0
 form.querySelector('button').disabled=true
 try{
 await api('admin/subscriptions/'+a.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(form.isConnected){closeModal();renderPlatform()}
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
 el('saResults').innerHTML=`<div class="saLine saHeader"><span>Agence et formule</span><span>Statut</span><span>Tarif mensuel</span><span>Échéance</span></div>`+entries.map(a=>`<div class="saLine">${badge(a)}${chip(a)}<span>${a.subscription?money(a.subscription.amount):'—'}</span><span>${a.subscription?fmtDate(a.subscription.renewal):'—'}</span><button class="btn" data-id="${a.id}">${a.subscription?'Modifier':'Configurer'}</button></div>`).join('')+`<small>${entries.length} sur ${rows.length} agences · Le statut commercial ne change pas les droits d’accès.</small>`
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
 const {plans}=await api('admin/saas-plans')
 const rows=Object.entries(plans).map(([name,{amount,currency,period,features}])=>`
  <article class="saPlanCard">
   <h3>${esc(name)}</h3>
   <p class="saPlanPrice">${amount?amount.toLocaleString('fr-FR')+' '+currency+'/'+period:'Sur devis'}</p>
   <ul>${features.map(f=>`<li>${esc(f)}</li>`).join('')}</ul>
  </article>`).join('')
 el('content').innerHTML=`<section class="saPlans">${rows}</section>`
}
})()
