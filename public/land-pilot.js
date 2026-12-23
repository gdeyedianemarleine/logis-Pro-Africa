// Pilotage foncier · calendrier terrain, relances, demandes, objectifs et dossier client.
;(()=>{
  const plan=landPlan,{sheets,addDays,addMonths}=landSheets
  const nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d})
  const fcfa=v=>nf(v)+' FCFA'
  const short=n=>Math.abs(n)>=1e9?nf(n/1e9,1)+' Md':Math.abs(n)>=1e6?nf(n/1e6,1)+' M':nf(n)
  const can=(sheet,perm='read')=>landSheets.right(sheet,sessionUser,perm)
  const label=(sheet,row)=>row?String(row[sheets[sheet].name]??sheets[sheet].title+' n° '+row.id):''
  const person=id=>state.contacts.find(c=>c.id===id)
  const tag=(tone,text)=>`<span class="lp-tone ${tone}">${esc(text)}</span>`
  const memory={month:null,view:'calendrier',chef:'',days:90,year:null,client:null,step:'',request:'tous'}
  const pages={'foncier-calendrier':calendar,'foncier-relances':reminders,'foncier-demandes':requests,'foncier-objectifs':goals,'foncier-clients':clients}
  // L’écran suit la saisie, puis le numéro définitif donné par le serveur.
  let watching=null
  // Un formulaire commencé n’est jamais redessiné par une actualisation : son contenu serait perdu.
  // Le message de mission garde lui-même son brouillon.
  function typing(){
    if(document.activeElement?.matches?.('.lpi :is(input:not([type=checkbox]),textarea,select)'))return true
    return [...document.querySelectorAll('.lpi form:not([data-say]) :is(input,textarea,select)')].some(f=>f.type==='checkbox'||f.type==='radio'?f.checked!==f.defaultChecked
      :f.tagName==='SELECT'?f.selectedIndex!==Math.max(0,[...f.options].findLastIndex(o=>o.defaultSelected)):f.value!==f.defaultValue)
  }
  function follow(){
    const here=page
    clearInterval(watching)
    const again=()=>{if(page===here&&pages[here]&&!document.querySelector('dialog[open]'))pages[here]()}
    again()
    let n=0
    watching=setInterval(()=>{if(typing()||++n<=60&&(landGrid.pending()||window.landProof?.busy()))return;clearInterval(watching);if(!window.landProof?.busy())again()},250)
  }
  function entry(fn){fn();const box=el('dialog');if(box.open)box.addEventListener('close',()=>setTimeout(follow),{once:true});else follow()}
  const create=(sheet,preset)=>entry(()=>landGrid.create(sheet,preset))
  const edit=(sheet,id)=>entry(()=>landGrid.edit(sheet,id))
  function mount(html,actions={}){
    el('content').innerHTML=`<section class="ls lpi">${html}</section>`
    const root=el('content').firstElementChild,tab=root.querySelector('.ls-tabs [aria-selected=true]')
    // Sur téléphone, l’onglet ouvert reste visible.
    if(tab){const bar=tab.parentElement;bar.scrollTo({left:bar.scrollLeft+tab.getBoundingClientRect().left-bar.getBoundingClientRect().left-(bar.clientWidth-tab.offsetWidth)/2,behavior:'instant'})}
    root.onclick=e=>{
      const b=e.target.closest('button');if(!b)return
      const d=b.dataset
      if(d.edit){const [sheet,id]=d.edit.split(':');return edit(sheet,+id)}
      if(d.register)return landGrid.open(d.register)
      for(const [k,fn] of Object.entries(actions))if(d[k]!==undefined)return fn(d[k],b)
    }
    return root
  }
  const kpi=(name,value,detail,tone='')=>`<div class="ls-kpi ${tone}"><span>${name}</span><strong>${value}</strong><small>${detail}</small></div>`
  const none=text=>`<p class="ls-none">${text}</p>`
  const register=(sheet,text)=>`<button type="button" class="btn" data-register="${sheet}">${icon('lots',16)} ${text}</button>`

  // --- 1 · Calendrier terrain ---------------------------------------------------
  function calendar(){
    const ctx=landGrid.ctx(),now=today(),ym=memory.month||now.slice(0,7),days=plan.month(ym),chiefs=ctx.rows('personnel')
    const names=new Map(chiefs.map(p=>[p.id,p.nom])),write=can('missions','write')
    const list=plan.missions(ctx,days[0],days.at(-1)).filter(m=>!memory.chef||landOffice.crewOf(m).includes(+memory.chef))
    const away=plan.absences(ctx,days[0],days.at(-1)).filter(a=>!memory.chef||a.personne===+memory.chef)
    const conflict=m=>ctx.get('missions','conflit',m)==='Conflit'
    const chip=m=>`<button type="button" class="lpi-chip ${conflict(m)?'danger':m.etat==='Terminée'?'mute':m.etat==='En cours'?'ok':'info'}" data-edit="missions:${m.id}" title="${esc(label('missions',m)+(landOffice.crewOf(m).map(id=>' · '+(names.get(id)||'')).join(''))+(conflict(m)?' · planning en conflit':''))}">${conflict(m)?icon('alert',12):''}<span>${esc(label('missions',m))}</span></button>`
    const active=days.filter(d=>d.slice(0,7)===ym&&(list.some(m=>m.debut<=d&&plan.until(m)>=d)||away.some(a=>a.debut<=d&&plan.until(a)>=d)))
    const on=d=>[...list.filter(m=>m.debut<=d&&plan.until(m)>=d).map(chip),...away.filter(a=>a.debut<=d&&plan.until(a)>=d).map(a=>`<span class="lpi-away">Absence · ${esc(names.get(a.personne)||'équipe')}</span>`)]
    const tabs=`<div class="ls-tabs" role="tablist" aria-label="Calendrier terrain">${[['calendrier','Calendrier'],['usage','Utilisation du matériel']].map(([k,n])=>`<button type="button" role="tab" data-view="${k}" aria-selected="${k===memory.view}">${n}</button>`).join('')}</div>`
    const actions={view:v=>{memory.view=v;calendar()},move:n=>{memory.month=n==='0'?null:addMonths(ym+'-01',+n).slice(0,7);calendar()},day:d=>create('missions',{debut:d,fin:d,etat:'Planifiée',...(memory.chef?{chef:+memory.chef}:{})})}
    if(memory.view==='usage'){
      const from=addDays(now,1-memory.days),block=(sheet,field,title)=>{
        const rows=plan.usage(ctx,sheet,field,from,now)
        return `<section class="ls-panel"><header><h2>${title}</h2><small>${memory.days} derniers jours</small></header>${rows.length?`<div class="lpi-usage">${rows.map(u=>`<button type="button" data-edit="${sheet}:${u.row.id}"><span>${esc(label(sheet,u.row))}</span><i aria-hidden="true"><b style="width:${u.rate}%"></b></i><strong>${u.rate} %</strong><small>${u.days} j · ${accord(u.count,'mission(s)')}</small></button>`).join('')}</div>`:none('Aucune ligne dans ce registre.')}</section>`
      }
      mount(`${tabs}<div class="lpi-bar"><label>Période<select data-days>${[30,90,180,365].map(n=>`<option value="${n}" ${n===memory.days?'selected':''}>${n} jours</option>`).join('')}</select></label></div>
        <div class="ls-cols">${block('materiel','materiel','Instruments')}<div class="ls-stack">${block('vehicules','vehicule','Véhicules')}${block('personnel','chef','Chefs de brigade')}</div></div>
        <p class="ls-note">Part des jours calendaires couverts par au moins une mission non annulée. Un taux bas ne dit rien de l’état de l’appareil.</p>`,actions)
        .querySelector('[data-days]').onchange=e=>{memory.days=+e.target.value;calendar()}
      return
    }
    const root=mount(`${tabs}
      <div class="lpi-bar"><div class="lpi-nav"><button type="button" class="btn" data-move="-1" aria-label="Mois précédent">${icon('right',16)}</button><h2 aria-live="polite">${fmtMonth(ym)}</h2><button type="button" class="btn" data-move="1" aria-label="Mois suivant">${icon('right',16)}</button><button type="button" class="btn" data-move="0">Aujourd’hui</button></div>
        <label>Personne<select data-chef><option value="">Toute l’équipe</option>${chiefs.map(p=>`<option value="${p.id}" ${p.id===+memory.chef?'selected':''}>${esc(p.nom)}</option>`).join('')}</select></label>
        ${write?`<button type="button" class="btn primary" data-day="${now.slice(0,7)===ym?now:ym+'-01'}">${icon('plus',16)} Planifier une mission</button>`:''}${register('missions','Registre')}</div>
      <div class="lpi-cal" role="group" aria-label="${fmtMonth(ym)}">${['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'].map(d=>`<b>${d}</b>`).join('')}${days.map(d=>{const items=on(d);return `<div class="${d.slice(0,7)!==ym?'out':''} ${d===now?'now':''}" data-date="${d}">${write?`<button type="button" class="lpi-day" data-day="${d}" aria-label="Planifier le ${fmtDate(d)}">${+d.slice(8)}</button>`:`<span class="lpi-day">${+d.slice(8)}</span>`}${items.slice(0,3).join('')}${items.length>3?`<small>+ ${items.length-3}</small>`:''}</div>`}).join('')}</div>
      <div class="lpi-agenda">${active.length?active.map(d=>`<section class="ls-panel"><h2>${fmtDate(d)}${d===now?' · aujourd’hui':''}</h2>${on(d).join('')}</section>`).join(''):none('Aucune mission ce mois-ci.')}</div>
      <p class="ls-note">Rouge : une personne, un véhicule ou un instrument est déjà pris. Gris : mission terminée.</p>`,actions)
    root.querySelector('[data-chef]').onchange=e=>{memory.chef=e.target.value;calendar()}
  }

  // --- 2 · Relances ---------------------------------------------------------------
  function reminders(){
    const ctx=landGrid.ctx(),all=plan.reminders(ctx),list=all.filter(r=>!memory.step||(memory.step==='attente'?r.waiting:!r.waiting&&r.level===memory.step))
    const count=k=>all.filter(r=>k==='attente'?r.waiting:!r.waiting&&r.level===k).length
    const total=all.reduce((n,r)=>n+r.amount,0)
    mount(`<div class="ls-kpis">${kpi('Ventes en retard',all.length,'Au moins une échéance impayée')}${kpi('Montant échu',short(total)+' <em>FCFA</em>','Hors échéances à venir',total?'bad':'')}${kpi('À relancer',all.filter(r=>!r.waiting).length,'Aucun délai en cours')}${kpi('Réponse attendue',count('attente'),'Délai de la dernière lettre en cours')}</div>
      <div class="lpi-bar"><div class="lpi-filters" role="group" aria-label="Filtrer">${[['','Toutes',all.length],...plan.levels.map(([n])=>[n,n,count(n)]),['attente','Réponse attendue',count('attente')]].map(([k,n,c])=>`<button type="button" class="btn" data-step="${k}" aria-pressed="${k===memory.step}">${n} <small>${c}</small></button>`).join('')}</div>${register('ventes','Registre des ventes')}</div>
      <div class="lpi-list">${list.map(r=>{const buyer=person(r.sale.client);return `<article class="ls-panel"><div><h2><button type="button" class="ph-link" data-edit="ventes:${r.sale.id}">${esc(label('ventes',r.sale))}</button></h2>
        <p>${esc(buyer?.name||'Acquéreur non renseigné')}${buyer?.phone?' · <a href="tel:'+esc(buyer.phone.replace(/[^+\d]/g,''))+'">'+esc(buyer.phone)+'</a>':''}</p><small>${accord(r.late.length,'échéance(s) impayée(s)')} · depuis le ${fmtDate(r.since)} (${nf(r.days)} j)</small>
        ${r.sent.length?`<small>${r.sent.map(l=>esc(String(l.objet).split(' · ')[0])+' le '+fmtDate(l.date)).join(' · ')}</small>`:''}</div>
        <strong>${fcfa(r.amount)}</strong><div class="lpi-act">${r.waiting?tag('info','Réponse avant le '+fmtDate(r.last.reponse)):tag(r.step>1?'danger':'warn','À envoyer · '+r.level)}<button type="button" class="btn ${r.waiting?'':'primary'}" data-letter="${r.sale.id}">${icon('file',16)} Préparer la lettre</button></div></article>`}).join('')||none(all.length?'Aucune vente dans ce filtre.':'Aucune échéance de vente en retard.')}</div>
      <p class="ls-note">Trois niveaux : rappel, relance, puis mise en demeure. Le niveau suivant est proposé après chaque envoi consigné. L’application n’envoie rien elle-même.</p>`,
      {step:k=>{memory.step=k;reminders()},letter:id=>letter(all.find(r=>r.sale.id===+id))})
  }
  function letter(r){
    if(!r)return
    const agency=state.agency[0],buyer=person(r.sale.client),write=can('courriers','write')
    const text=(level,limit)=>`${buyer?.name||'Madame, Monsieur'},

${level==='Rappel'?'Sauf erreur de notre part, nous n’avons pas reçu le règlement des échéances suivantes':level==='Relance'?'Malgré notre rappel, les échéances suivantes restent impayées':'Malgré nos courriers précédents, les échéances suivantes restent impayées'}, au titre de la vente ${r.sale.reference} :

${r.late.map(e=>'- échéance du '+fmtDate(e.date)+' : '+fcfa(e.rest)).join('\n')}

Total échu : ${fcfa(r.amount)}.

${level==='Mise en demeure'?'Nous vous mettons en demeure de régler cette somme au plus tard le ':'Nous vous remercions de régler cette somme au plus tard le '}${fmtDate(limit)}.${level==='Mise en demeure'?' À défaut, nous examinerons les suites prévues par votre contrat.':' Si un paiement vient d’être effectué, transmettez-nous son justificatif.'}

${agency.name}${agency.phone?' · '+agency.phone:''}`
    const box=modal('Lettre · '+r.sale.reference,`<form class="ls-fields lpi-letter"><label>Niveau<select name="level">${plan.levels.map(([n])=>`<option ${n===r.level?'selected':''}>${n}</option>`).join('')}</select></label>
      <label>Règlement attendu le<input type="date" name="limit" required min="${today()}" value="${addDays(today(),r.delay)}"></label><label class="wide">Texte de la lettre<textarea name="text" rows="16" required maxlength="8000"></textarea></label>
      ${r.step>1?'<p class="ls-note wide">Faites relire une mise en demeure par votre juriste. Sa forme et son mode de remise dépendent du contrat.</p>':''}<p class="g-error wide" role="alert"></p>
      <div class="g-actions wide"><button type="button" class="btn" data-print>${icon('print',16)} Imprimer</button>${write?'<button class="btn primary">Consigner l’envoi</button>':''}</div></form>`,760)
    const form=box.querySelector('form'),f=form.elements
    let touched=false
    const fill=()=>{if(!touched&&f.limit.value)f.text.value=text(f.level.value,f.limit.value)}
    f.level.onchange=()=>{f.limit.value=addDays(today(),plan.levels.find(([n])=>n===f.level.value)[1]);fill()}
    f.limit.onchange=fill
    f.text.oninput=()=>{touched=true}
    fill()
    form.querySelector('[data-print]').onclick=()=>printSheet(f.level.value+' · '+r.sale.reference,`<header><strong>${esc(agency.name)}</strong><br><small>${esc([agency.address,agency.phone].filter(Boolean).join(' · '))}</small></header><p style="text-align:right">Le ${fmtDate(today())}</p><h1>${esc(f.level.value)}</h1><p style="white-space:pre-line;line-height:1.7">${esc(f.text.value)}</p>`)
    form.onsubmit=e=>{
      e.preventDefault()
      const cells={objet:(f.level.value+' · '+(buyer?.name||r.sale.reference)).slice(0,240),sens:'Départ',destinataire:(buyer?.name||'').slice(0,240)||null,date:today(),reponse:f.limit.value,reference:r.sale.reference,resultat:f.text.value}
      for(const k of Object.keys(cells))if(cells[k]===null)delete cells[k]
      try{landGrid.add('courriers',[landSheets.clean('courriers',cells)])}catch(err){form.querySelector('.g-error').textContent=err.message;return}
      closeModal();toast('Envoi consigné dans Courriers & démarches');follow()
    }
  }

  // --- 3 · Demandes et lots libres --------------------------------------------------
  const matches=ctx=>{const projects=new Map(state.developments.map(d=>[d.id,d])),date=today();return plan.requests(ctx,landOpenLots(),state.developments,l=>landLotBlocks(l,projects,date))}
  const found=r=>r.free?accord(r.free,'lot(s) vendable(s)'):accord(r.lots.length,'lot(s) à régulariser')
  function requests(){
    const ctx=landGrid.ctx(),all=matches(ctx),write=can('attentes','write')
    const list=all.filter(r=>memory.request==='tous'||(memory.request==='avec')===r.lots.length>0)
    const wish=r=>[r.commune,r.surface?nf(r.surface)+' m² minimum':'',r.budget?fcfa(r.budget)+' maximum':''].filter(Boolean).join(' · ')||'Aucun critère'
    mount(`<div class="ls-kpis">${kpi('Demandes ouvertes',all.length,'Par ordre d’arrivée')}${kpi('Avec un lot vendable',all.filter(r=>r.free).length,'À rappeler en priorité')}${kpi('Lot à régulariser',all.filter(r=>r.lots.length&&!r.free).length,'Un contrôle reste à lever')}${kpi('Sans solution',all.filter(r=>!r.lots.length).length,'Restent en liste d’attente')}</div>
      <div class="lpi-bar"><div class="lpi-filters" role="group" aria-label="Filtrer">${[['tous','Toutes'],['avec','Avec un lot compatible'],['sans','Sans solution']].map(([k,n])=>`<button type="button" class="btn" data-request="${k}" aria-pressed="${k===memory.request}">${n}</button>`).join('')}</div>
        ${write?`<button type="button" class="btn primary" data-new>${icon('plus',16)} Ajouter une demande</button>`:''}${register('attentes','Registre')}</div>
      <div class="lpi-list">${list.map(r=>`<article class="ls-panel"><div><h2><button type="button" class="ph-link" data-edit="attentes:${r.row.id}">${esc(label('attentes',r.row))}</button></h2><p>${esc(wish(r.row))}</p>
        <small>N° ${r.rank} dans la liste${r.row.date?' · depuis le '+fmtDate(r.row.date):''}${r.row.telephone?' · <a href="tel:'+esc(r.row.telephone.replace(/[^+\d]/g,''))+'">'+esc(r.row.telephone)+'</a>':''}</small></div>
        ${tag(r.row.etat==='Lot proposé'||r.row.etat==='Visite prévue'?'info':'mute',r.row.etat||'En attente')}<div class="lpi-act"><button type="button" class="btn ${r.free?'primary':''}" ${r.lots.length?'':'disabled'} data-match="${r.row.id}">${r.lots.length?found(r):'Aucun lot compatible'}</button></div></article>`).join('')||none(all.length?'Aucune demande dans ce filtre.':'Aucune demande ouverte. Ajoutez la première pour la comparer aux lots libres.')}</div>
      <p class="ls-note">Un lot convient si la commune, la surface et le prix respectent la demande. Un lot sans prix n’est pas proposé à une demande avec budget. Un lot à régulariser ne se propose qu’après les contrôles manquants. Proposer un lot ne le réserve pas.</p>`,
      {request:k=>{memory.request=k;requests()},new:()=>create('attentes',{date:today(),etat:'En attente'}),match:id=>{
        const r=all.find(x=>x.row.id===+id)
        const box=modal('Lots compatibles · '+label('attentes',r.row),`<p class="ls-note">${esc(wish(r.row))}</p><ul class="lpi-lots">${r.lots.slice(0,40).map(({lot,project,others,blocks})=>`<li><div><b>Lot ${esc([lot.blockCode,lot.number].filter(Boolean).join(' · '))}</b><small>${esc(project?.name||'')} · ${esc(project?.city||'')}</small><small>${nf(lot.area)} m² · ${fcfa(lot.price)}</small>${others.length?`<small class="lpi-warn">Déjà proposé à ${esc(others.map(o=>o.demandeur).join(', '))}</small>`:''}${blocks.length?`<small class="lpi-warn">${esc(blocks.join(' · '))}</small>`:''}</div>
          ${r.row.lot===lot.id?tag('info','Proposé'):blocks.length?`<button type="button" class="btn" data-open="${lot.id}">Voir le lot</button>`:write?`<button type="button" class="btn" data-lot="${lot.id}">Proposer</button>`:''}</li>`).join('')}</ul>${r.lots.length>40?none('Les 40 premiers lots sont affichés, les vendables d’abord.'):''}`,620)
        box.onclick=e=>{const see=e.target.closest('[data-open]');if(see)return showRecord('lots',+see.dataset.open);const b=e.target.closest('[data-lot]');if(!b)return;landGrid.set('attentes',r.row.id,{lot:+b.dataset.lot,etat:'Lot proposé'});closeModal();toast('Lot proposé. Pensez à appeler le demandeur.');follow()}
      }})
  }

  // --- 4 · Objectifs et prévisions ----------------------------------------------------
  const names12=['Janv.','Févr.','Mars','Avr.','Mai','Juin','Juil.','Août','Sept.','Oct.','Nov.','Déc.']
  const total=a=>a.reduce((n,v)=>n+v,0)
  function goals(){
    const ctx=landGrid.ctx(),current=+today().slice(0,4),year=memory.year||current,done=plan.collected(ctx,year),before=plan.collected(ctx,year-1),next=plan.forecast(ctx,year),list=plan.goals(ctx,year,state.lots)
    const max=Math.max(1,...done.map((v,i)=>Math.max(0,v)+next[i]),...before),h=v=>(Math.max(0,v)/max*100).toFixed(1)
    // Comparaison à période égale : une année en cours s’arrête au même jour l’an passé.
    const stop=year===current?(year-1)+today().slice(4):(year-1)+'-12-31',same=ctx.rows('reglements').filter(r=>r.date?.slice(0,4)===String(year-1)&&r.date<=stop).reduce((n,r)=>n+(r.montant||0),0)
    const gap=same>0?Math.round((total(done)-same)/same*100):null
    const bar=(name,value,target,unit)=>{if(!target)return '';const p=Math.round(value/target*100);return `<div class="lpi-goal"><span>${name}</span><i role="img" aria-label="${p} % de l’objectif"><b style="width:${Math.max(0,Math.min(100,p))}%"></b></i><strong>${p} %</strong><small>${unit(value)} sur ${unit(target)}</small></div>`}
    mount(`<div class="lpi-bar"><label>Année<select data-year>${Array.from({length:6},(_,i)=>current+1-i).map(y=>`<option ${y===year?'selected':''}>${y}</option>`).join('')}</select></label>${can('objectifs','write')?`<button type="button" class="btn primary" data-new>${icon('plus',16)} Fixer un objectif</button>`:''}${register('objectifs','Registre')}</div>
      <div class="ls-kpis">${kpi('Encaissé en '+year,short(total(done))+' <em>FCFA</em>','Règlements fonciers')}${kpi('Par rapport à '+(year-1),gap===null?'—':(gap>0?'+':'')+nf(gap)+' %',same>0?short(same)+' FCFA '+(year===current?'à la même date':'sur l’année'):'Aucun encaissement à comparer')}${kpi('Attendu d’ici fin '+year,short(total(next))+' <em>FCFA</em>','Échéances déjà prévues')}${kpi('Fin d’année prévue',short(total(done)+total(next))+' <em>FCFA</em>','Encaissé + attendu')}</div>
      <section class="ls-panel"><header><h2>Encaissements par mois</h2><small>FCFA</small></header>
        <div class="lpi-key"><span><i class="now"></i>${year}</span><span><i class="old"></i>${year-1}</span><span><i class="plan"></i>Attendu</span></div>
        <div class="lpi-chart">${names12.map((m,i)=>`<button type="button" aria-label="${m} · ${year} : ${fcfa(done[i])}, ${year-1} : ${fcfa(before[i])}, attendu : ${fcfa(next[i])}"><span class="lpi-cols"><i class="old" style="height:${h(before[i])}%"></i><span><i class="plan" style="height:${h(next[i])}%"></i><i class="now" style="height:${h(done[i])}%"></i></span></span><small>${m}</small><span class="lpi-tip" role="presentation"><b>${m}</b>${year} · ${fcfa(done[i])}<br>${year-1} · ${fcfa(before[i])}${next[i]?'<br>Attendu · '+fcfa(next[i]):''}</span></button>`).join('')}</div>
        <details><summary>Voir les chiffres</summary><div class="ls-scroll" tabindex="0"><table><thead><tr><th>Mois</th><th>${year}</th><th>${year-1}</th><th>Attendu</th></tr></thead><tbody>${names12.map((m,i)=>`<tr><td>${m}</td><td>${nf(done[i])}</td><td>${nf(before[i])}</td><td>${nf(next[i])}</td></tr>`).join('')}</tbody></table></div></details></section>
      <section class="ls-panel"><header><h2>Objectifs ${year}</h2><small>${accord(list.length,'objectif(s)')}</small></header>${list.map(g=>`<article class="lpi-target"><h3><button type="button" class="ph-link" data-edit="objectifs:${g.goal.id}">${esc(g.goal.nom)}</button><small>${esc(g.goal.lotissement?state.developments.find(d=>d.id===g.goal.lotissement)?.name||'Lotissement':'Toute l’agence')}</small></h3>${bar('Encaissements',g.cash,g.goal.encaissement,v=>short(v)+' FCFA')}${bar('Lots vendus',g.sold,g.goal.lots,nf)}${g.files===null?'':bar('Dossiers obtenus',g.files,g.goal.dossiers,nf)}</article>`).join('')||none('Aucun objectif pour '+year+'.')}</section>
      <p class="ls-note">L’attendu additionne les échéances de vente et de facture à venir. Il n’inclut ni les retards, ni les ventes futures, et ne garantit pas le paiement.</p>`,
      {new:()=>create('objectifs',{annee:year,nom:'Objectif '+year})}).querySelector('[data-year]').onchange=e=>{memory.year=+e.target.value;goals()}
  }

  // --- 5 · Dossier foncier du client -----------------------------------------------------
  function clientData(id){
    const ctx=landGrid.ctx()
    return {ctx,who:person(id),groups:plan.client(ctx,id,k=>can(k)),lots:state.lots.filter(l=>l.clientId===id),projects:state.developments.filter(d=>d.ownerId===id)}
  }
  function clients(){
    const ctx=landGrid.ctx(),known=new Set([...state.lots.map(l=>l.clientId),...state.developments.map(d=>d.ownerId)].filter(Boolean))
    for(const def of Object.values(sheets))if(can(def.key))for(const c of def.inputs)if(c.ref==='contacts')for(const r of ctx.rows(def.key))if(r[c.key])known.add(r[c.key])
    const people=state.contacts.filter(c=>known.has(c.id)).sort((a,b)=>a.name.localeCompare(b.name,'fr'))
    if(memory.client&&!person(memory.client))memory.client=null
    if(!memory.client){
      const root=mount(`<label class="tb-search">${icon('search',16)}<input type="search" aria-label="Rechercher un client" placeholder="Nom ou téléphone"></label><div class="lpi-people">${people.map(c=>`<button type="button" class="ls-panel" data-client="${c.id}" data-find="${esc(landSheets.plain(c.name+' '+(c.phone||'')))}"><b>${esc(c.name)}</b><small>${esc([c.role,c.phone].filter(Boolean).join(' · '))}</small></button>`).join('')||none('Aucun client relié à une parcelle, un dossier ou une vente.')}</div>`,{client:id=>{memory.client=+id;clients()}})
      root.querySelector('input').oninput=e=>{const q=landSheets.plain(e.target.value);for(const b of root.querySelectorAll('[data-find]'))b.hidden=!b.dataset.find.includes(q)}
      return
    }
    const {who,groups,lots,projects}=clientData(memory.client),of=k=>groups.find(g=>g[0]===k)?.[1]||[]
    const money=can('reglements'),due=of('ventes').reduce((n,s)=>n+(s.etat==='Désistement'?0:Math.max(0,ctx.get('ventes','solde',s))),0)+of('factures').reduce((n,f)=>n+Math.max(0,ctx.get('factures','reste',f)),0)
    const state_=(k,r)=>{const stage=sheets[k].stage;return stage&&r[stage]?String(r[stage]):''}
    const detail=(k,r)=>{const c=sheets[k].columns.find(c=>c.type==='date'&&!c.calc&&r[c.key]),m=sheets[k].columns.find(c=>c.type==='money'&&!c.calc&&r[c.key]);return [c?fmtDate(r[c.key]):'',m?fcfa(r[m.key]):''].filter(Boolean).join(' · ')}
    mount(`<div class="lpi-bar"><button type="button" class="btn" data-back>${icon('right',16)} Tous les clients</button><button type="button" class="btn" data-card>${icon('users',16)} Fiche client</button>${canExport()?`<button type="button" class="btn" data-print>${icon('print',16)} Imprimer le dossier</button>`:''}</div>
      <section class="ls-panel lpi-who"><h2>${esc(who.name)}</h2><p>${esc([who.role,who.phone,who.email].filter(Boolean).join(' · '))}</p></section>
      <div class="ls-kpis">${kpi('Parcelles et lots',of('parcelles').length+lots.length,accord(lots.length,'lot(s) attribué(s)'))}${kpi('Dossiers en cours',of('dossiers').filter(d=>!['Obtenu','Remis','Abandonné'].includes(d.etape)).length,'Sur '+accord(of('dossiers').length,'dossier(s)'))}${money?kpi('Reste à payer',short(due)+' <em>FCFA</em>','Ventes et factures',due?'bad':''):''}${kpi('Litiges ouverts',of('oppositions').filter(o=>o.etat!=='Levée').length,'Sur ses parcelles et dossiers')}</div>
      ${globalThis.landCrm?.panel(who.id)||''}
      <div class="lpi-dossier">${[...(lots.length?[['Lots',lots.map(l=>`<li><button type="button" data-lot="${l.id}"><b>Lot ${esc([l.blockCode,l.number].filter(Boolean).join(' · '))}</b><small>${esc(state.developments.find(d=>d.id===l.developmentId)?.name||'')} · ${nf(l.area)} m²</small>${tag('mute',l.status)}</button></li>`)]]:[]),...(projects.length?[['Lotissements',projects.map(d=>`<li><button type="button" data-project="${d.id}"><b>${esc(d.name)}</b><small>${esc(d.city||'')}</small></button></li>`)]]:[]),
        ...groups.map(([k,rows])=>[sheets[k].title,rows.map(r=>`<li><button type="button" data-edit="${k}:${r.id}"><b>${esc(label(k,r))}</b><small>${esc(detail(k,r))}</small>${state_(k,r)?tag('mute',state_(k,r)):''}</button></li>`)])]
        .map(([name,items])=>`<details class="ls-panel" open><summary>${esc(name)} <small>${items.length}</small></summary><ul>${items.slice(0,50).join('')}</ul>${items.length>50?none('Les 50 plus récents sont affichés.'):''}</details>`).join('')||none('Aucun élément foncier pour ce client.')}</div>`,
      {phone:id=>landCrm.call(id+'::'),see:v=>edit(v.split(':')[0],+v.split(':')[1]),back:()=>{memory.client=null;clients()},card:()=>showRecord('contacts',who.id),lot:id=>showRecord('lots',+id),project:id=>showRecord('developments',+id),print:()=>printSheet('Dossier foncier · '+who.name,`<header><strong>${esc(state.agency[0].name)}</strong></header><h1>Dossier foncier</h1><h2>${esc(who.name)}</h2><p>${esc([who.phone,who.email].filter(Boolean).join(' · '))}</p>${money?'<p>Reste à payer · '+fcfa(due)+'</p>':''}
        ${lots.length?'<h2>Lots</h2><ul>'+lots.map(l=>'<li>Lot '+esc([l.blockCode,l.number].filter(Boolean).join(' · '))+' · '+esc(state.developments.find(d=>d.id===l.developmentId)?.name||'')+' · '+esc(l.status)+'</li>').join('')+'</ul>':''}${groups.map(([k,rows])=>'<h2>'+esc(sheets[k].title)+'</h2><ul>'+rows.map(r=>'<li>'+esc([label(k,r),detail(k,r),state_(k,r)].filter(Boolean).join(' · '))+'</li>').join('')+'</ul>').join('')}<p>Établi le ${fmtDate(today())} par ${esc(sessionUser.name)}</p>`,{kind:'Dossier foncier'})})
    globalThis.landCrm?.history(who.id,groups)
  }

  // --- Tableau de bord ---------------------------------------------------------------------
  function dashboard(){
    const ctx=landGrid.ctx(),now=today(),cards=[]
    const card=(route,title,note,body)=>cards.push(`<section class="ls-panel" data-pilot="${route}"><header><h2>${title}</h2><small>${note}</small></header>${body}<button type="button" class="ls-link" data-go="${route}">Ouvrir ${icon('right',14)}</button></section>`)
    const rows=list=>`<ul class="lpi-mini">${list.slice(0,4).map(([a,b,c])=>`<li><span><b>${esc(a)}</b><small>${esc(b)}</small></span>${c||''}</li>`).join('')}</ul>`
    const week=plan.missions(ctx,now,addDays(now,13)).filter(m=>m.etat!=='Terminée')
    card('foncier-calendrier','Terrain · 14 prochains jours',accord(week.length,'mission(s)'),week.length?rows(week.map(m=>[label('missions',m),fmtDate(m.debut)+(m.fin&&m.fin!==m.debut?' au '+fmtDate(m.fin):''),ctx.get('missions','conflit',m)==='Conflit'?tag('danger','Conflit'):tag('mute',m.etat||'Planifiée')])):none('Aucune mission prévue.'))
    if(can('reglements')){
      const late=plan.reminders(ctx).filter(r=>!r.waiting)
      card('foncier-relances','Relances à envoyer',accord(late.length,'vente(s)'),late.length?rows(late.map(r=>[label('ventes',r.sale),(person(r.sale.client)?.name||'Acquéreur non renseigné')+' · '+fcfa(r.amount),tag(r.step>1?'danger':'warn',r.level)])):none('Aucune relance à envoyer.'))
    }
    const asked=matches(ctx),ready=asked.filter(r=>r.lots.length&&(r.row.etat||'En attente')==='En attente')
    card('foncier-demandes','Demandes à rappeler','Sur '+accord(asked.length,'demande(s)'),ready.length?rows(ready.map(r=>[label('attentes',r.row),r.row.commune||'Toutes communes',tag(r.free?'ok':'warn',found(r))])):none(asked.length?'Aucun lot ne correspond aux demandes en attente.':'Aucune demande ouverte.'))
    if(can('reglements')){
      const y=+now.slice(0,4),list=plan.goals(ctx,y,state.lots).filter(g=>g.goal.encaissement)
      card('foncier-objectifs','Objectifs '+y,'Encaissements',list.length?rows(list.map(g=>[g.goal.nom,short(g.cash)+' sur '+short(g.goal.encaissement)+' FCFA',tag('info',Math.round(g.cash/g.goal.encaissement*100)+' %')])):none('Aucun objectif chiffré pour cette année.'))
    }
    const hot=globalThis.landReports?.crossed()||[]
    if(hot.length)card('foncier-rapports','Alertes de gestion',accord(hot.length,'limite(s) franchie(s)'),rows(hot.map(([a,b])=>[a,b,tag('danger','À traiter')])))
    landCadastre.cards({ctx,card,rows,tag,none})
    return `<div class="lpi-dash">${cards.join('')}</div>`
  }
  globalThis.landPilot={typing,kit:{mount,kpi,none,register,tag,can,person,label,edit,create,follow},create,edit,follow,add:more=>Object.assign(pages,more),render:key=>pages[key](),dashboard,has:key=>Object.hasOwn(pages,key),client(id){memory.client=id;go('foncier-clients')}}
})()
