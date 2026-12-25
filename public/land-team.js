// Équipe foncière · badges QR de pointage, paie des journaliers et carnet de bord des véhicules.
;(()=>{
  const {mount,kpi,none,register,tag,can,edit,follow}=landPilot.kit,{addDays,odometer,lastReading}=landSheets,R=()=>landReports.kit
  const nf=(v,d=0)=>Number(v||0).toLocaleString('fr-FR',{maximumFractionDigits:d}),fcfa=v=>nf(v)+' FCFA',hours=m=>Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')
  const opts=(list,on)=>list.map(([v,n])=>`<option value="${esc(v)}" ${String(v)===String(on??'')?'selected':''}>${esc(n)}</option>`).join('')
  const first=()=>({pay:null,plan:null,sheet:null,from:'',to:'',skip:new Set(),badges:null,way:'arrivee',accord:false,car:null,seen:{}})
  let m=first(),owner=null,last=null
  const wages=()=>can('variables')&&can('journaliers'),here=k=>page==='foncier-equipe'&&last?.[0]===k
  const tabs=()=>[...(wages()?[['journaliers','Paie des journaliers']]:[]),['badges','Badges de pointage'],...(can('trajets')?[['bord','Carnet de bord']]:[])]
  const VIEWS={journaliers:pay,badges,bord:trips},has=k=>tabs().some(t=>t[0]===k)
  function view(k,top,switcher){if(owner!==sessionUser){owner=sessionUser;m=first()}last=[k,top,switcher];VIEWS[k](top,switcher)}
  const again=()=>{if(last&&here(last[0])&&!landPilot.typing())view(...last)}
  // Données du serveur : gardées à l’écran, relues quand les registres changent. Une réponse tardive d’un autre compte est ignorée.
  async function load(slot,path){
    if(m.seen[slot]===state.landRows)return
    const user=sessionUser,mark=state.landRows,mine=m;m.seen[slot]=mark
    let v;try{v=await api(path)}catch(e){v={error:e.message}}
    if(user!==sessionUser||mine!==m)return;if(JSON.stringify(v)===JSON.stringify(m[slot]))return;m[slot]=v;again()
  }
  const wait=(top,sw,d)=>mount(`${top}${d?.error?none(esc(d.error)):'<p class="ls-none" role="status">Chargement…</p>'}`,sw)
  const head=()=>{const a=state.agency[0];return `<header><strong>${esc(a.name)}</strong><br><small>${esc([a.address,a.phone].filter(Boolean).join(' · '))}</small></header>`}
  const grid=(h,rows,right=[])=>`<table><thead><tr>${h.map((x,i)=>`<th${right.includes(i)?' style="text-align:right"':''}>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>`<td${right.includes(i)?' style="text-align:right"':''}>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`

  // --- 1 · Paie des journaliers --------------------------------------------------------------------------------------------------
  const LINE=l=>[l.name,l.jours,Math.round(l.minutes/6)/10,l.base,l.sup,l.primes,l.brut,l.legal,l.avances+l.retenues,l.net]
  const HEADS=['Personne','Jours','Heures','Journées','Heures sup.','Primes','Brut','Cotisations','Avances et retenues','Net à payer'],TYPES=['t','n','n','m','m','m','m','m','m','m']
  const summary=(lines,title)=>({title,heads:HEADS,types:TYPES,rows:lines.map(LINE),total:['Total',...HEADS.slice(1).map((_,i)=>lines.reduce((n,l)=>n+LINE(l)[i+1],0))]})
  const said=s=>'Du '+fmtDate(s.from)+' au '+fmtDate(s.to),rule=s=>s.rated?'Cotisations calculées avec les taux saisis par l’agence : '+taxes(s).map(c=>`${c.nom} (salarié ${c.tauxSalarie===null?'—':nf(c.tauxSalarie,3)+' %'}, employeur ${c.tauxEmployeur===null?'—':nf(c.tauxEmployeur,3)+' %'}, depuis le ${fmtDate(c.depuis)}, source : ${c.source})`).join(' ; ')+'.':'Aucun taux de cotisation n’est saisi pour cette période. Ce document n’en calcule aucun.'
  const taxes=s=>[...new Map(s.lines.flatMap(l=>l.cotisations).map(c=>[c.nom,c])).values()]
  function pay(top,sw){
    load('pay','land-pay-sheets');const d=m.pay;if(!d||d.error)return wait(top,sw,d)
    if(m.sheet)return sheet(top,sw)
    m.to||=today();m.from||=addDays(m.to,-6);const p=m.plan,kept=p?.lines.filter(l=>!m.skip.has(l.person))||[]
    const root=mount(`${top}<div class="lt"><section class="ls-panel"><header><h2>Nouvelle feuille</h2><small>Jours pointés, non encore payés</small></header><form class="ls-fields" data-calc><label>Du<input type="date" name="from" required value="${m.from}" max="${today()}"></label><label>Au<input type="date" name="to" required value="${m.to}" max="${today()}"></label><button class="btn primary">Calculer</button></form><p class="g-error" role="alert"></p></section>
      ${p?`<section class="ls-panel" data-plan><header><h2>${said(p)}</h2><small>${accord(p.lines.length,'personne(s)')}</small></header>${p.stops.map(t=>`<p class="ls-warn">${esc(t)}</p>`).join('')}
        ${p.lines.length?`<div class="ls-scroll" tabindex="0" role="region" aria-label="Calcul de la paie"><table class="ld-table"><thead><tr>${HEADS.map((h,i)=>`<th${i?' class="n"':''} scope="col">${h}</th>`).join('')}</tr></thead><tbody>${p.lines.map(l=>`<tr><td><label class="lt-pick"><input type="checkbox" data-keep="${l.person}" ${m.skip.has(l.person)?'':'checked'}> ${esc(l.name)}</label></td>${LINE(l).slice(1).map((v,i)=>`<td class="n">${nf(v,i===1?1:0)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p>Net des personnes cochées : <strong data-net>${fcfa(kept.reduce((n,l)=>n+l.net,0))}</strong></p>`:none('Aucune journée à payer sur cette période.')}
        ${p.notes.length?`<h3>À contrôler</h3>${p.notes.map(n=>`<div class="ld-row"><button type="button" class="ph-link" data-edit="personnel:${n.person}">${esc(n.name)}</button><small>${esc(n.text)}</small></div>`).join('')}`:''}<p class="ls-note">${esc(rule(p))}</p>
        ${d.writable&&p.lines.length?`<div class="ls-exports"><button type="button" class="btn primary" data-freeze ${p.stops.length?'disabled':''}>Arrêter la feuille</button></div>`:''}</section>`:''}
      <section class="ls-panel"><header><h2>Feuilles arrêtées</h2><small>${d.sheets.length}</small></header>${d.sheets.map(s=>`<div class="ld-row"><button type="button" class="ph-link" data-opensheet="${s.id}">Feuille n° ${s.id}</button><small>${said(s)} · ${accord(s.people,'personne(s)')} · net ${fcfa(s.totals.net)} · ${esc(s.author)}</small>${tag(s.state==='annulée'?'mute':s.paid===s.people?'ok':'warn',s.state==='annulée'?'Annulée':s.paid===s.people?'Payée':s.paid+' payée(s) sur '+s.people)}</div>`).join('')||none('Aucune feuille arrêtée.')}</section>
      <div class="lpi-bar">${register('journaliers','Tarifs')}${register('cotisations','Taux de cotisation')}${register('variables','Primes et avances')}${register('pointages','Pointages')}</div>
      <p class="ls-note">Une journée arrêtée sur une feuille ne revient sur aucune autre. Les tarifs et les taux sont ceux de l’agence : faites-les confirmer par votre expert-comptable. L’application ne déclare rien à la CNPS ni aux impôts.</p></div>`,
      {...sw,opensheet:id=>openSheet(+id),freeze:()=>freeze(kept)})
    const form=root.querySelector('[data-calc]');form.onsubmit=async e=>{
      e.preventDefault();const b=form.querySelector('button'),error=root.querySelector('.g-error'),mine=m;Object.assign(m,{from:form.elements.from.value,to:form.elements.to.value});b.disabled=true;error.textContent=''
      try{const p=await officeKit.post('land-pay-sheets',{action:'preview',from:m.from,to:m.to});if(mine!==m)return;m.plan={...p,from:m.from,to:m.to};m.skip=new Set();if(here('journaliers'))view(...last)}catch(err){if(error.isConnected){error.textContent=err.message;b.disabled=false}}
    }
    root.querySelectorAll('[data-keep]').forEach(i=>i.onchange=()=>{i.checked?m.skip.delete(+i.dataset.keep):m.skip.add(+i.dataset.keep);root.querySelector('[data-net]').textContent=fcfa(p.lines.filter(l=>!m.skip.has(l.person)).reduce((n,l)=>n+l.net,0))})
  }
  async function refresh(){m.seen.pay=null;await load('pay','land-pay-sheets');if(last)view(...last)}
  function freeze(){
    const p=m.plan,list=p.lines.filter(l=>!m.skip.has(l.person));if(!list.length)return toast('Cochez au moins une personne.','error')
    officeKit.ask('Arrêter la feuille de paie',`<p class="wide">${said(p)} · ${accord(list.length,'personne(s)')} · net ${fcfa(list.reduce((n,l)=>n+l.net,0))}</p><label class="lx-check wide"><input type="checkbox" name="sure" required> J’ai contrôlé les journées, les tarifs et les avances.</label><p class="ls-note wide">Les montants seront figés. Sans paiement noté, la feuille peut encore être annulée.</p>`,'Arrêter la feuille',async()=>{const s=await officeKit.post('land-pay-sheets',{action:'close',from:p.from,to:p.to,digest:p.digest,people:list.map(l=>l.person)});m.plan=null;m.sheet=s;closeModal();toast('Feuille n° '+s.id+' arrêtée');await refresh()})
  }
  async function openSheet(id){try{const mine=m,s=await api('land-pay-sheets?id='+id);if(mine!==m)return;m.sheet=s;if(last)view(...last)}catch(e){toast(e.message,'error')}}
  function sheet(top,sw){
    const s=m.sheet,live=s.state==='arrêtée'&&m.pay.writable,none_=s.lines.every(l=>!l.paid)
    const T={...summary(s.lines,'Feuille de paie n° '+s.id),more:i=>`<span class="ls-exports" style="margin:0">${canExport()?`<button type="button" class="btn" data-slip="${s.lines[i].person}" aria-label="Bulletin de ${esc(s.lines[i].name)}">Bulletin</button>`:''}${s.lines[i].paid?tag('ok','Payée le '+fmtDate(s.lines[i].paid)):live?`<button type="button" class="btn" data-paid="${s.lines[i].person}" aria-label="Noter le paiement de ${esc(s.lines[i].name)}">Noter le paiement</button>`:''}${m.pay.lead&&m.pay.writable&&s.lines[i].name!=='Personne supprimée'&&(s.lines[i].paid||s.state==='annulée')?`<button type="button" class="btn" data-erase="${s.lines[i].person}" aria-label="Effacer le nom de ${esc(s.lines[i].name)}">Effacer le nom</button>`:''}</span>`}
    mount(`${top}<div class="lt"><div class="lpi-bar"><button type="button" class="btn" data-back>Toutes les feuilles</button>${canExport()?`<button type="button" class="btn primary" data-sign>${icon('print',16)} Imprimer pour émargement</button><button type="button" class="btn" data-file="xlsx">Excel</button><button type="button" class="btn" data-file="csv">CSV</button>`:''}${live&&none_?'<button type="button" class="btn" data-undo>Annuler la feuille</button>':''}</div>
      ${s.sound?'':'<p class="ls-warn">Cette feuille a été modifiée hors de l’application. Restaurez une sauvegarde.</p>'}${s.state==='annulée'?`<p class="ls-warn">Feuille annulée : ${esc(s.reason||'')}</p>`:''}
      <div class="ls-kpis">${kpi('Net à payer',nf(s.totals.net)+' <em>FCFA</em>',said(s))}${kpi('Brut',nf(s.totals.brut)+' <em>FCFA</em>',nf(s.totals.jours)+' journée(s)')}${kpi('Part de l’employeur',s.rated?nf(s.totals.charge)+' <em>FCFA</em>':'—',s.rated?'En plus du brut':'Aucun taux saisi')}${kpi('Personnes payées',s.lines.filter(l=>l.paid).length+' <em>/ '+s.lines.length+'</em>','Arrêtée par '+esc(s.author))}</div>${R().table(T)}<p class="ls-note">${esc(rule(s))}</p></div>`,
      {...sw,back:()=>{m.sheet=null;view(...last)},slip:id=>slip(s,+id),sign:()=>signing(s),file:k=>R().output(k,{title:'Feuille de paie n° '+s.id,subtitle:said(s)+(s.state==='annulée'?' · ANNULÉE':''),tables:[{...summary(s.lines,'Feuille'),formula:rule(s)},days(s)]}),undo:()=>undo(s),erase:id=>erase(s,+id),paid:id=>paid(s,+id)})
  }
  const days=s=>({title:'Journées',heads:['Personne','Date','Heures','Tarif du jour','Journée','Heures sup.','Prime','Total'],types:['t','d','n','m','m','m','m','m'],rows:s.lines.flatMap(l=>l.days.map(d=>[l.name,d.date,Math.round(d.minutes/6)/10,d.tarif,d.base,d.sup,d.prime,d.total]))})
  function paid(s,id){
    const l=s.lines.find(x=>x.person===id)
    officeKit.ask('Noter le paiement',`<p class="wide"><b>${esc(l.name)}</b> · net ${fcfa(l.net)}</p><label>Payé le<input type="date" name="date" required value="${today()}" max="${today()}"></label><label>Mode<select name="mode">${opts(m.pay.modes.map(x=>[x,x]))}</select></label><p class="ls-note wide">Ce paiement est définitif. L’application n’envoie pas d’argent.</p>`,'Enregistrer le paiement',async f=>{m.sheet=await officeKit.post('land-pay-sheets',{action:'pay',id:s.id,person:id,date:f.date.value,mode:f.mode.value});closeModal();toast('Paiement noté');await refresh()})
  }
  function erase(s,id){
    const l=s.lines.find(x=>x.person===id)
    officeKit.ask('Effacer un nom',`<p class="wide"><b>${esc(l.name)}</b> disparaît de toutes les feuilles de paie. Les montants restent.</p><label class="lx-check wide"><input type="checkbox" name="sure" required> J’ai imprimé les bulletins à conserver.</label><p class="ls-note wide">Ce geste est définitif. Demandez à votre expert-comptable combien de temps garder les bulletins.</p>`,'Effacer le nom',async()=>{m.sheet=await officeKit.post('land-pay-sheets',{action:'erase',id:s.id,person:id});closeModal();toast('Nom effacé');await refresh()})
  }
  const undo=s=>officeKit.ask('Annuler la feuille n° '+s.id,'<label class="wide">Motif<input name="reason" required minlength="3" maxlength="300"></label><p class="ls-note wide">Les journées et les avances redeviennent à payer.</p>','Annuler la feuille',async f=>{await officeKit.post('land-pay-sheets',{action:'cancel',id:s.id,reason:f.reason.value});m.sheet=null;m.plan=null;closeModal();toast('Feuille annulée');await refresh()})
  function signing(s){
    printSheet('Feuille de paie n° '+s.id,`${head()}<style>@page{size:A4 landscape}td:last-child{min-width:38mm;height:13mm}</style><h1>Feuille de paie des journaliers n° ${s.id}</h1><p>${said(s)}${s.state==='annulée'?' · <strong>ANNULÉE</strong>':''}</p>${grid([...HEADS,'Signature'].map(esc),[...s.lines.map(l=>[...LINE(l).map((v,i)=>i?nf(v,i===2?1:0):esc(v)),l.paid?'Payé le '+fmtDate(l.paid)+'<br>'+esc(l.mode):'']),['<b>Total</b>',...summary(s.lines,'').total.slice(1).map((v,i)=>'<b>'+nf(v,i===1?1:0)+'</b>'),'']],[1,2,3,4,5,6,7,8,9])}<p><small>${esc(rule(s))}</small></p><p>Établie le ${fmtDate(s.created.slice(0,10))} par ${esc(s.author)}. Montants en FCFA.</p><p style="margin-top:12mm">Visa de la direction</p>`,{kind:'Feuille de paie'})
  }
  function slip(s,id){
    const l=s.lines.find(x=>x.person===id),row=(n,v)=>[n,v]
    printSheet('Bulletin · '+l.name,`${head()}<h1>Bulletin de paie journalière</h1><h2>${esc(l.name)}</h2><p>${esc(l.fonction)} · ${said(s)} · feuille n° ${s.id}${s.state==='annulée'?' · <strong>ANNULÉE</strong>':''}</p>
      ${grid(['Date','Heures','Tarif du jour','Journée','Heures sup.','Prime','Total'],l.days.map(d=>[fmtDate(d.date),hours(d.minutes),nf(d.tarif),nf(d.base),d.sup?nf(d.sup)+' ('+hours(d.over)+')':'—',d.prime?nf(d.prime):'—',nf(d.total)]),[1,2,3,4,5,6])}
      ${grid(['Élément','Montant (FCFA)'],[row('Journées',nf(l.base)),row('Heures supplémentaires',nf(l.sup)),row('Primes',nf(l.primes)),...l.items.filter(v=>v.montant>0).map(v=>row('&nbsp;&nbsp;dont '+esc(v.nature+(v.objet?' · '+v.objet:'')),nf(v.montant))),row('<b>Brut</b>','<b>'+nf(l.brut)+'</b>'),...l.cotisations.filter(c=>c.tauxSalarie!==null).map(c=>row(esc(c.nom)+' · '+nf(c.tauxSalarie,3)+' % sur '+nf(c.base),'−'+nf(c.salarie))),...l.items.filter(v=>v.montant<0).map(v=>row(esc(v.nature+(v.objet?' · '+v.objet:'')),'−'+nf(-v.montant))),row('<b>Net à payer</b>','<b>'+nf(l.net)+'</b>')],[1])}
      ${l.cotisations.some(c=>c.employeur)?`<p>Part de l’employeur, non retenue sur le net : ${l.cotisations.filter(c=>c.employeur).map(c=>esc(c.nom)+' '+fcfa(c.employeur)).join(', ')}.</p>`:''}<p><small>${esc(rule(s))}</small></p><p>${l.paid?'Payé le '+fmtDate(l.paid)+' · '+esc(l.mode):'Non payé à ce jour'}</p><p style="margin-top:14mm">Signature du salarié &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Signature de l’employeur</p><p><small>Bulletin simple, établi à partir des pointages. Faites vérifier par votre expert-comptable les mentions exigées pour ce contrat.</small></p>`,{kind:'Bulletin'})
  }

  // --- 2 · Badges de pointage ---------------------------------------------------------------------------------------------------------
  const code=text=>{const q=qrcode(0,'M');q.addData(text,'Byte');q.make();return q.createSvgTag({scalable:true})}
  const time=s=>s.slice(11,16)
  function badges(top,sw){
    load('badges','land-badges');const d=m.badges;if(!d||d.error)return wait(top,sw,d)
    const ctx=landGrid.ctx(),names=new Map(ctx.rows('personnel').map(p=>[p.id,p.nom])),rows=new Map(ctx.rows('pointages').map(r=>[r.id,r])),team=ctx.rows('personnel').filter(p=>p.actif),shown=d.scans.slice(0,60)
    const changed=s=>{const r=rows.get(s.row);return !r?'Pointage supprimé':(s.way==='arrivee'?r.arrivee:r.depart)!==time(s.at)?'Heure modifiée ensuite':''}
    const root=mount(`${top}<div class="lt">${d.reader?`<section class="ls-panel"><header><h2>Lire un badge</h2></header>${readForm()}</section>`:''}
      ${d.mine?`<section class="ls-panel"><header><h2>Mon badge du jour</h2><small>${esc(d.mine.name)}</small></header><div class="lt-qr" role="img" aria-label="QR de pointage du jour">${code(d.mine.token)}</div><p class="ls-note">Valable le ${fmtDate(d.today)} seulement. Présentez-le au chef d’équipe, à l’arrivée et au départ.</p></section>`:''}
      ${d.lead&&canExport()?`<section class="ls-panel"><header><h2>Imprimer des badges</h2><small>Un QR par jour</small></header><form class="ls-fields" data-cards><label>Premier jour<input type="date" name="from" required value="${d.today}" min="${d.today}"></label><label>Nombre de jours<input type="number" name="days" min="1" max="31" required value="7"></label><fieldset class="lx-picks wide"><legend>Personnes</legend>${team.map(p=>`<label><input type="checkbox" name="who" value="${p.id}"> ${esc(p.nom)}${p.fonction?' <small>'+esc(p.fonction)+'</small>':''}</label>`).join('')||'<p>Aucune personne active.</p>'}</fieldset><button class="btn primary">Imprimer les badges</button><button type="button" class="btn" data-swapbadge>Remplacer un badge perdu</button></form></section>`:''}
      <section class="ls-panel"><header><h2>Badges lus</h2><small>31 derniers jours</small></header>${shown.map(s=>`<div class="ld-row"><b>${esc(names.get(s.person)||'Personne supprimée')}</b><small>${s.way==='arrivee'?'Arrivée':'Départ'} le ${fmtDate(s.at.slice(0,10))} à ${time(s.at)} · lu par ${esc(s.by)}</small>${changed(s)?tag('warn',changed(s)):tag('ok','Badge vérifié')}</div>`).join('')||none('Aucun badge lu.')}${d.scans.length>60?none('Les 60 plus récents sont affichés.'):''}</section>
      <p class="ls-note">Chaque QR est signé pour une personne et un seul jour. Un QR d’un autre jour, modifié ou remplacé est refusé. L’heure est celle du serveur, donc la lecture demande une connexion. Un badge ne prouve pas l’identité : le chef d’équipe reconnaît la personne.</p></div>`,{...sw,swapbadge:()=>swapBadge(team)})
    bindRead(root,null)
    const form=root.querySelector('[data-cards]');if(form)form.onsubmit=async e=>{
      e.preventDefault();const people=officeKit.checked(form,'who').map(Number),b=form.querySelector('.primary');if(!people.length)return toast('Cochez au moins une personne.','error');b.disabled=true
      try{const {cards}=await officeKit.post('land-badges',{action:'cards',from:form.elements.from.value,days:+form.elements.days.value,people});printSheet('Badges de pointage',cards.map(c=>`<section style="break-inside:avoid;margin-bottom:8mm"><h2>${esc(c.name)}</h2><p>${esc(c.role)} · ${esc(state.agency[0].name)}</p><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4mm">${c.days.map(x=>`<div style="border:1px dashed #8aa;padding:3mm;text-align:center;break-inside:avoid"><div style="width:32mm;margin:auto">${code(x.token)}</div><b>${fmtDate(x.day)}</b></div>`).join('')}</div></section>`).join(''),{qr:false});form.reset()}catch(err){toast(err.message,'error')}finally{b.disabled=false}
    }
  }
  function swapBadge(team){officeKit.ask('Remplacer un badge',`<label class="wide">Personne<select name="who">${opts(team.map(p=>[p.id,p.nom]))}</select></label><p class="ls-note wide">Tous ses QR déjà imprimés cessent d’être lus. Imprimez ensuite de nouveaux badges.</p>`,'Remplacer le badge',async f=>{const r=await officeKit.post('land-badges',{action:'renew',person:+f.who.value});closeModal();toast('Badge remplacé · '+r.name);m.seen.badges=null;load('badges','land-badges')})}
  const readForm=mission=>`<form class="ls-fields" data-read><label>Pointer<select name="way">${opts([['arrivee','Arrivée'],['depart','Départ']],m.way)}</select></label>${mission?'':`<label>Lieu<select name="lieu">${opts([['Bureau','Bureau'],['Terrain','Terrain']])}</select></label>`}<label class="ld-check wide"><input type="checkbox" name="accord"> Les personnes acceptent que la position soit relevée</label><button class="btn primary">${icon('camera',16)} Ouvrir le lecteur</button></form>`
  function bindRead(root,mission){
    const form=root.querySelector('[data-read]');if(!form)return
    // Ces choix sont gardés : ils ne comptent pas comme une saisie en cours, sinon l’écran ne se mettrait plus à jour.
    const f=form.elements,note=()=>{m.way=f.way.value;m.accord=f.accord.checked;for(const s of [f.way,f.lieu])if(s)for(const o of s.options)o.defaultSelected=o.value===s.value;f.accord.defaultChecked=m.accord}
    f.accord.checked=f.accord.defaultChecked=m.accord;form.onchange=note
    form.onsubmit=e=>{e.preventDefault();note();reader({mission:mission?.id,lieu:form.elements.lieu?.value})}
  }
  function reader({mission,lieu}){
    const way=m.way,accord=m.accord
    qrReader.open({title:way==='arrivee'?'Pointer les arrivées':'Pointer les départs',take:async token=>{
      let at={},note='';if(accord)try{const p=await landDesk.position();at={accord:true,lat:p.lat,lon:p.lon,precision:p.precision}}catch(e){note=' '+e.message+' Pointage sans position.'}
      const r=await officeKit.post('land-badges',{action:'scan',token,way,mission,lieu,...at});m.seen.badges=null;return r.name+' · '+(r.way==='arrivee'?'arrivée':'départ')+' à '+r.hour+'.'+note
    }})
    el('dialog').addEventListener('close',()=>setTimeout(follow),{once:true})
  }
  // Depuis la journée terrain : le pointage est rattaché à la mission.
  function read(mission){if(owner!==sessionUser){owner=sessionUser;m=first()}const root=modal('Lire un badge',readForm(mission),520);bindRead(root,mission)}
  function leave(id){
    const ctx=landGrid.ctx(),r=ctx.rows('pointages').find(x=>x.id===id),who=ctx.rows('personnel').find(p=>p.id===r?.personne);if(!r)return follow()
    officeKit.ask('Noter le départ',`<p class="wide"><b>${esc(who?.nom||'')}</b> · arrivée à ${esc(r.arrivee||'—')}</p><label class="ld-check wide"><input type="checkbox" name="gps"> La personne accepte que sa position soit relevée au départ</label>`,'Enregistrer le départ',async f=>{
      const depart=new Date().toTimeString().slice(0,5);let at={},note='';if(f.gps.checked)try{const p=await landDesk.position();at={latfin:p.lat,lonfin:p.lon,precisionfin:p.precision}}catch(e){note=' '+e.message+' Aucune position gardée.'}
      // En ligne, un refus du serveur s’affiche dans la fenêtre. Sans connexion, la saisie part au retour du réseau.
      if(navigator.onLine)await R().commit('depart-'+id,[{op:'set',id,cells:{depart,...at}}]);else landGrid.set('pointages',id,{depart,...at})
      closeModal();toast('Départ enregistré.'+note);follow()
    })
  }

  // --- 3 · Carnet de bord ----------------------------------------------------------------------------------------------------------------
  // Distance à vol d’oiseau : départ de la personne, terrains des missions du jour, puis retour.
  function estimate(ctx,mission,driver){
    const car=mission?.vehicule,day=mission?.debut,list=!mission?[]:ctx.rows('missions').filter(x=>x.id===mission.id||car&&day&&x.vehicule===car&&x.debut===day&&x.etat!=='Annulée')
    const spots=[...new Set(list.map(x=>x.parcelle))].map(id=>ctx.rows('parcelles').find(p=>p.id===id)).filter(p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)),from=[driver,ctx.rows('personnel').find(p=>p.id===mission?.chef)].find(p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon))
    if(!spots.length||!from||spots.length>60)return null
    const start={lat:from.lat,lon:from.lon},r=landStudio.tour(spots,start),end=r.points.at(-1);return Math.round((r.length+landSheets.metres([end.lat,end.lon],[start.lat,start.lon]))/100)/10
  }
  const send=(ops,slot)=>navigator.onLine?R().commit(slot,ops):Promise.reject(Error('Sans connexion, notez le compteur sur papier : le contrôle se fait sur le serveur.'))
  function trips(top,sw){
    const ctx=landGrid.ctx(),cars=ctx.rows('vehicules').filter(v=>v.etat!=='Hors service'),write=can('trajets','write'),get=(k,r)=>ctx.get('trajets',k,r),all=ctx.rows('trajets').filter(t=>!m.car||t.vehicule===m.car).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id),name=new Map(ctx.rows('vehicules').map(v=>[v.id,v.immatriculation])),people=new Map(ctx.rows('personnel').map(p=>[p.id,p.nom])),TONE={'Compteur en recul':'danger','Kilomètres non notés':'warn','En cours':'info'}
    const done=all.filter(t=>t.retour!==undefined&&t.retour!==null),km=done.reduce((n,t)=>n+get('parcouru',t),0),fuel=done.reduce((n,t)=>n+(t.carburant||0),0),off=all.filter(t=>TONE[get('suivi',t)]&&get('suivi',t)!=='En cours').length
    const root=mount(`${top}<div class="lt"><div class="lpi-bar"><label>Véhicule<select data-car>${opts([['','Tous'],...cars.map(v=>[v.id,v.immatriculation])],m.car)}</select></label>${register('vehicules','Véhicules')}${register('trajets','Registre')}</div>
      <div class="ls-kpis">${kpi('Kilomètres parcourus',nf(km),accord(done.length,'trajet(s) terminé(s)'))}${kpi('Carburant',nf(fuel,1)+' <em>litres</em>',km&&fuel?nf(fuel/km*100,1)+' litres aux 100 km':'Notez les litres au retour')}${kpi('Compteurs à vérifier',off,'Recul ou kilomètres non notés',off?'bad':'')}</div>
      <section class="ls-panel"><header><h2>Véhicules</h2><small>${cars.length}</small></header>${cars.filter(v=>!m.car||v.id===m.car).map(v=>{const l=lastReading(ctx.index('trajets','vehicule').get(v.id)||[]),k=odometer(v,ctx);return `<div class="ld-row"><button type="button" class="ph-link" data-edit="vehicules:${v.id}">${esc(v.immatriculation)}</button><small>${esc(v.modele||'')}${v.modele?' · ':''}${k===null?'compteur à relever':'compteur '+nf(k)+' km'}${l?.open?' · parti le '+fmtDate(l.date):''}</small>${write?l?.open?`<button type="button" class="btn primary" data-back2="${l.trip.id}">Noter le retour</button>`:`<button type="button" class="btn" data-out2="${v.id}">Noter un départ</button>`:''}</div>`}).join('')||none('Aucun véhicule enregistré.')}</section>
      <section class="ls-panel"><header><h2>Trajets</h2><small>${all.length}</small></header>${all.length?`<div class="ls-scroll" tabindex="0" role="region" aria-label="Trajets"><table class="ld-table"><thead><tr><th>Date</th><th>Véhicule</th><th>Conducteur</th><th class="n">Départ</th><th class="n">Retour</th><th class="n">Parcouru</th><th class="n">Estimé</th><th class="n">Écart</th><th>Compteur</th></tr></thead><tbody>${all.slice(0,100).map(t=>`<tr><td><button type="button" class="ph-link" data-edit="trajets:${t.id}">${fmtDate(t.date)}</button></td><td>${esc(name.get(t.vehicule)||'')}</td><td>${esc(people.get(t.conducteur)||'—')}</td><td class="n">${nf(t.depart)}</td><td class="n">${t.retour===undefined||t.retour===null?'—':nf(t.retour)}</td><td class="n">${get('parcouru',t)===null?'—':nf(get('parcouru',t),1)}</td><td class="n">${t.estime===undefined?'—':nf(t.estime,1)}</td><td class="n">${get('ecart',t)===null?'—':(get('ecart',t)>0?'+':'')+nf(get('ecart',t),1)}</td><td>${tag(TONE[get('suivi',t)]||'ok',get('suivi',t))}</td></tr>`).join('')}</tbody></table></div>${all.length>100?none('Les 100 plus récents sont affichés.'):''}`:none('Aucun trajet noté.')}</section>
      <p class="ls-note">L’estimation est à vol d’oiseau, du point de départ de la personne aux terrains du jour, puis retour. La route est toujours plus longue : un écart invite à vérifier, il ne prouve rien.</p></div>`,{...sw,out2:id=>leaveCar(+id),back2:id=>bringBack(+id)})
    root.querySelector('[data-car]').onchange=e=>{m.car=+e.target.value||null;view(...last)}
  }
  function leaveCar(id){
    const ctx=landGrid.ctx(),v=ctx.rows('vehicules').find(x=>x.id===id),jobs=ctx.rows('missions').filter(x=>!['Annulée','Terminée'].includes(x.etat)&&(!x.vehicule||x.vehicule===id)).sort((a,b)=>String(b.debut||'').localeCompare(String(a.debut||''))).slice(0,100),people=ctx.rows('personnel').filter(p=>p.actif),mine=jobs.find(x=>x.vehicule===id&&x.debut===today())
    const form=officeKit.ask('Départ · '+v.immatriculation,`<label class="wide">Mission<select name="mission">${opts([['','Sans mission'],...jobs.map(x=>[x.id,(x.debut?fmtDate(x.debut)+' · ':'')+x.objet])],mine?.id)}</select></label><label>Conducteur<select name="conducteur">${opts([['','À préciser'],...people.map(p=>[p.id,p.nom])],mine?.chauffeur||mine?.chef)}</select></label><label>Date<input type="date" name="date" required value="${today()}" max="${today()}"></label><label>Compteur au départ (km)<input name="depart" inputmode="decimal" required value="${odometer(v,ctx)??''}"></label><label>Distance estimée (km)<input name="estime" inputmode="decimal"></label><label class="wide">Motif si le compteur recule<input name="motif" maxlength="200" placeholder="Compteur remplacé"></label><p class="ls-note wide" data-hint></p>`,'Enregistrer le départ',async f=>{
      const job=jobs.find(x=>x.id===+f.mission.value),cells=landSheets.clean('trajets',{objet:(job?.objet||'Trajet du '+fmtDate(f.date.value)).slice(0,200),vehicule:id,mission:f.mission.value,conducteur:f.conducteur.value,date:f.date.value,depart:f.depart.value,estime:f.estime.value,motif:f.motif.value});for(const k in cells)if(cells[k]===null)delete cells[k]
      await send([{op:'add',sheet:'trajets',cells}],'trajet');closeModal();toast('Départ noté');view(...last)
    }),f=form.elements,guess=()=>{const v=estimate(ctx,jobs.find(x=>x.id===+f.mission.value),people.find(p=>p.id===+f.conducteur.value));if(!f.estime.dataset.own)f.estime.value=v??'';form.querySelector('[data-hint]').textContent=v===null?'Estimation impossible : il manque la position du terrain ou le point de départ de la personne. Vous pouvez la saisir.':'Estimation à vol d’oiseau, aller et retour.'}
    f.estime.oninput=()=>{f.estime.dataset.own='1'};f.mission.onchange=f.conducteur.onchange=guess;guess()
  }
  function bringBack(id){
    const t=landGrid.ctx().rows('trajets').find(x=>x.id===id)
    officeKit.ask('Retour du véhicule',`<p class="wide"><b>${esc(t.objet)}</b> · compteur au départ ${nf(t.depart)} km</p><label>Compteur au retour (km)<input name="retour" inputmode="decimal" required></label><label>Carburant (litres)<input name="carburant" inputmode="decimal"></label><label>Coût du carburant (FCFA)<input name="cout" inputmode="numeric"></label>`,'Enregistrer le retour',async f=>{const cells=landSheets.clean('trajets',{retour:f.retour.value,carburant:f.carburant.value,cout:f.cout.value});await send([{op:'set',id,cells}],'trajet-'+id);closeModal();const c=landGrid.ctx(),r=c.rows('trajets').find(x=>x.id===id),gap=c.get('trajets','ecart',r);toast(nf(r.retour-r.depart,1)+' km parcourus'+(gap===null?'':', écart de '+nf(gap,1)+' km avec l’estimation'));view(...last)})
  }
  globalThis.landTeam={tabs,has,view,read,leave,reset(){m=first();owner=null;last=null}}
})()
