// Bureau foncier · copropriétés, journée terrain, équipe et matériel, calculs et aides.
;(()=>{
  const office=landOffice,{sheets,addDays,addMonths,checks}=landSheets,{mount,kpi,none,register,tag,can,person,label,edit,create,follow}=landPilot.kit
  const nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d}),fcfa=v=>nf(v)+' FCFA'
  const memory={copro:null,mission:null,team:'activite',month:null,tool:'honoraires',values:{},since:null,draft:''}
  const nowTime=()=>new Date().toTimeString().slice(0,5)
  const author=id=>state.landRows.find(r=>r.id===id)?.author||sessionUser.name
  // Colonnes chiffrées à droite, textes à gauche.
  const table=(head,rows,wide)=>{const n=head.map((_,i)=>i>0&&rows.every(r=>/^[\s\d+\-−—,.%]*(m²)?( FCFA)?$/.test(String(r[i]))));return `<div class="ls-scroll" tabindex="0"><table class="ld-table${wide?' wide':''}"><thead><tr>${head.map((h,i)=>`<th${n[i]?' class="n"':''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>`<td${n[i]?' class="n"':''}>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}
  const facts=list=>`<dl class="ls-facts">${list.map(([k,v,cls])=>`<div class="${cls||''}"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`
  const tabs=(list,on,key,name)=>`<div class="ls-tabs" role="tablist" aria-label="${name}">${list.map(([k,n])=>`<button type="button" role="tab" data-${key}="${k}" aria-selected="${k===on}">${n}</button>`).join('')}</div>`
  const head=()=>{const a=state.agency[0];return `<header><strong>${esc(a.name)}</strong><br><small>${esc([a.address,a.phone].filter(Boolean).join(' · '))}</small></header>`}
  const foot=()=>`<p style="margin-top:26px">Établi le ${fmtDate(today())} par ${esc(sessionUser.name)}</p>`
  const paper=(h,rows)=>`<table style="width:100%;border-collapse:collapse"><thead><tr>${h.map(x=>`<th style="text-align:left;border-bottom:1.5px solid #064E3B;padding:4px">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td style="border-bottom:1px solid #dde5e2;padding:4px">${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`
  const csv=(name,rows)=>canExport()?landGrid.download(name+'-'+today()+'.csv','\ufeff'+rows.map(r=>r.map(v=>landGrid.safe(typeof v==='number'?String(v).replace('.',','):v)).join(';')).join('\r\n')):toast('Export non autorisé pour ce compte.','error')
  const add=(sheet,list)=>landGrid.add(sheet,list.map(cells=>landSheets.clean(sheet,Object.fromEntries(Object.entries(cells).filter(([,v])=>v!==null&&v!==undefined&&v!=='')))))
  const position=()=>new Promise((ok,no)=>navigator.geolocation?navigator.geolocation.getCurrentPosition(p=>ok({lat:+p.coords.latitude.toFixed(6),lon:+p.coords.longitude.toFixed(6),precision:Math.round(p.coords.accuracy)}),e=>no(Error(e.code===1?'Position refusée.':'Position introuvable.')),{enableHighAccuracy:true,timeout:12000,maximumAge:30000}):no(Error('Géolocalisation indisponible.')))
  const options=(list,on)=>list.map(([v,n])=>`<option value="${esc(v)}" ${String(v)===String(on)?'selected':''}>${esc(n)}</option>`).join('')

  // --- 1 · Copropriétés -------------------------------------------------------------------
  function copro(){
    const ctx=landGrid.ctx(),all=ctx.rows('copros'),write=can('copros','write'),money=can('appels')
    if(!all.some(c=>c.id===memory.copro))memory.copro=all[0]?.id||null
    const co=all.find(c=>c.id===memory.copro),bar=`<div class="lpi-bar">${all.length?`<label>Copropriété<select data-pick>${options(all.map(c=>[c.id,c.nom]),memory.copro)}</select></label>`:''}${write?`<button type="button" class="btn primary" data-new>${icon('plus',16)} Nouvelle copropriété</button>`:''}${register('copros','Registre')}</div>`
    if(!co)return mount(bar+none('Aucune copropriété. Créez la première, puis ajoutez ses lots.'),{new:()=>create('copros',{base:10000,fonds:5})})
    const lots=office.lotsOf(ctx,co.id),get=(s,k,r)=>ctx.get(s,k,r),base=co.base||10000,kept=get('copros','retenus',co),draft=lots.some(l=>get('coprolots','propose',l)&&get('coprolots','propose',l)!==l.tantiemes)
    const calls=lots.flatMap(l=>(ctx.index('appels','lot').get(l.id)||[]).map(a=>({a,l}))),late=calls.filter(x=>get('appels','suivi',x.a)==='En retard'),meetings=(ctx.index('assemblees','copro').get(co.id)||[]).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))),deals=ctx.index('contrats','copro').get(co.id)||[]
    const state_=get('copros','controle',co)
    const root=mount(`${bar}<div class="ls-kpis">${kpi('Lots',lots.length,accord(lots.filter(l=>l.proprietaire).length,'copropriétaire(s) renseigné(s)'))}${kpi('Tantièmes',nf(kept)+' <em>/ '+nf(base)+'</em>',state_,state_==='Complète'?'':'bad')}${money?kpi('Reste à recouvrer',nf(get('copros','solde',co))+' <em>FCFA</em>',accord(late.length,'appel(s) en retard'),late.length?'bad':''):''}${kpi('Budget annuel',co.budget?nf(co.budget)+' <em>FCFA</em>':'—','Fonds de travaux '+nf(co.fonds||0,1)+' %')}</div>
      <section class="ls-panel"><header><h2>État de division</h2><small>Base ${nf(base)}</small></header>
        ${lots.length?table(['Lot','Situation','Surface','Coef.','Proposés','Retenus','Quote-part','Copropriétaire'],lots.map(l=>[`<button type="button" class="ph-link" data-edit="coprolots:${l.id}">${esc(l.numero)}</button>`,esc([l.nature,l.batiment,l.etage].filter(Boolean).join(' · ')),l.surface?nf(l.surface,2)+' m²':'—',nf(l.coefficient??1,2),nf(get('coprolots','propose',l)||0),l.tantiemes===undefined?'—':nf(l.tantiemes),l.tantiemes===undefined?'—':nf(get('coprolots','quote',l),2)+' %',esc(person(l.proprietaire)?.name||'—')]),true):none('Ajoutez les lots avec leur surface et leur coefficient.')}
        <div class="ls-exports">${write?`<button type="button" class="btn" data-lot>${icon('plus',16)} Ajouter un lot</button>`:''}${write&&lots.length&&draft?'<button type="button" class="btn" data-keep>Retenir les tantièmes proposés</button>':''}${lots.length&&canExport()?`<button type="button" class="btn" data-edd>${icon('print',16)} Projet d’état de division</button>`:''}${money&&can('appels','write')&&lots.length?`<button type="button" class="btn primary" data-call>${icon('coins',16)} Préparer un appel de fonds</button>`:''}</div></section>
      <div class="ls-cols"><section class="ls-panel"><header><h2>Assemblées</h2><small>${meetings.length}</small></header>${meetings.slice(0,6).map(m=>`<div class="ld-row"><button type="button" class="ph-link" data-edit="assemblees:${m.id}">${esc(m.objet)}</button><small>${m.date?fmtDate(m.date):'Date à fixer'} · convocation : ${esc(get('assemblees','respect',m).toLowerCase()||'—')}${get('assemblees','atteint',m)?' · quorum '+get('assemblees','atteint',m).toLowerCase():''}</small><span><button type="button" class="btn" data-vote="${m.id}">Résolutions</button>${canExport()?`<button type="button" class="btn" data-minutes="${m.id}">Procès-verbal</button>`:''}</span></div>`).join('')||none('Aucune assemblée.')}${write?'<button type="button" class="ls-link" data-meeting>Préparer une assemblée</button>':''}</section>
        <section class="ls-panel"><header><h2>Assurances et contrats</h2><small>${deals.length}</small></header>${deals.slice(0,8).map(d=>{const s=get('contrats','suivi',d);return `<div class="ld-row"><button type="button" class="ph-link" data-edit="contrats:${d.id}">${esc(d.objet)}</button><small>${esc([d.nature,d.prestataire,d.fin?'fin le '+fmtDate(d.fin):''].filter(Boolean).join(' · '))}</small>${s?tag(s==='Expiré'?'danger':s==='À renouveler'?'warn':'ok',s):''}</div>`}).join('')||none('Aucun contrat.')}${write?'<button type="button" class="ls-link" data-deal>Ajouter un contrat</button>':''}</section></div>
      ${money&&calls.length?`<section class="ls-panel"><header><h2>Appels de fonds</h2><small>${calls.length}</small></header>${table(['Objet','Lot','Échéance','Appelé','Réglé','Reste','Suivi'],calls.sort((a,b)=>String(b.a.echeance).localeCompare(String(a.a.echeance))||a.a.id-b.a.id).slice(0,40).map(({a,l})=>[`<button type="button" class="ph-link" data-edit="appels:${a.id}">${esc(a.objet)}</button>`,esc(l.numero),a.echeance?fmtDate(a.echeance):'—',nf(a.montant),nf(a.regle||0),nf(get('appels','reste',a)),tag({Soldé:'ok','En retard':'danger'}[get('appels','suivi',a)]||'warn',get('appels','suivi',a))]),true)}${calls.length>40?none('Les 40 plus récents sont affichés. Le registre contient tout.'):''}</section>`:''}
      <p class="ls-note">Le règlement de copropriété et l’état de division définitifs sont établis par un notaire, sur les mesures d’un géomètre-expert. Les pièces imprimées ici sont des projets.</p>`,
    {new:()=>create('copros',{base:10000,fonds:5}),lot:()=>create('coprolots',{copro:co.id,coefficient:1}),meeting:()=>create('assemblees',{copro:co.id,objet:'Assemblée générale '+today().slice(0,4),type:'Ordinaire',etat:'À convoquer'}),deal:()=>create('contrats',{copro:co.id}),
      keep(){for(const l of lots)landGrid.set('coprolots',l.id,{tantiemes:get('coprolots','propose',l)});toast('Tantièmes retenus. Faites-les valider par le géomètre-expert.');follow()},call:()=>callForm(co),vote:id=>votes(+id),minutes:id=>minutes(+id),edd:()=>division(co)})
    const pick=root.querySelector('[data-pick]');if(pick)pick.onchange=e=>{memory.copro=+e.target.value;copro()}
  }
  function callForm(co){
    const quarter='T'+Math.ceil(+today().slice(5,7)/3)+' '+today().slice(0,4),yearly=landGrid.ctx().get('copros','annuel',co)
    const box=modal('Appel de fonds · '+co.nom,`<form class="ls-fields"><label class="wide">Objet<input name="objet" required maxlength="200" value="Charges ${quarter}"></label><label>Nature<select name="nature">${sheets.appels.columns.find(c=>c.key==='nature').options.map(o=>`<option>${o}</option>`).join('')}</select></label><label>Montant total (FCFA)<input name="montant" inputmode="numeric" required value="${yearly?Math.round(yearly/4):''}"></label><label>Date<input type="date" name="date" required value="${today()}"></label><label>Échéance<input type="date" name="echeance" required value="${addDays(today(),30)}"></label><div class="wide" data-out aria-live="polite"></div><p class="g-error wide" role="alert"></p><div class="g-actions wide"><button class="btn primary">Créer les appels</button></div></form>`,640)
    const form=box.querySelector('form'),f=form.elements,read=()=>{const ctx=landGrid.ctx();return {ctx,list:office.calls(ctx,co.id,landSheets.value({type:'money',label:'Montant'},f.montant.value)||0,{objet:f.objet.value.trim(),nature:f.nature.value,date:f.date.value,echeance:f.echeance.value})}}
    const show=()=>{const error=form.querySelector('.g-error'),out=form.querySelector('[data-out]');try{const {ctx,list}=read(),names=new Map(ctx.rows('coprolots').map(l=>[l.id,l.numero]));error.textContent='';out.innerHTML=table(['Lot','Montant'],list.map(a=>[esc(names.get(a.lot)),fcfa(a.montant)]));return list}catch(e){out.innerHTML='';error.textContent=e.message}}
    form.oninput=show;show()
    form.onsubmit=e=>{e.preventDefault();const list=show();if(!list)return;add('appels',list);closeModal();toast(accord(list.length,'appel(s) créé(s)'));follow()}
  }
  function votes(id){
    const ctx=landGrid.ctx(),m=ctx.rows('assemblees').find(a=>a.id===id),list=ctx.index('votes','assemblee').get(id)||[]
    const box=modal('Résolutions · '+m.objet,`${list.map(v=>`<div class="ld-row"><button type="button" class="ph-link" data-v="${v.id}">${esc(v.resolution)}</button><small>${esc(v.majorite||'Majorité à préciser')} · pour ${nf(v.pour||0)}, contre ${nf(v.contre||0)}, abstention ${nf(v.abstention||0)}</small>${ctx.get('votes','resultat',v)?tag(ctx.get('votes','resultat',v)==='Adoptée'?'ok':'danger',ctx.get('votes','resultat',v)):''}</div>`).join('')||none('Aucune résolution.')}${can('votes','write')?'<div class="g-actions"><button type="button" class="btn primary" data-add>Ajouter une résolution</button></div>':''}`,620)
    box.onclick=e=>{const b=e.target.closest('[data-v]');if(b){closeModal();return edit('votes',+b.dataset.v)}if(e.target.closest('[data-add]')){closeModal();create('votes',{assemblee:id,majorite:'Simple des voix exprimées'})}}
  }
  function minutes(id){
    const ctx=landGrid.ctx(),m=ctx.rows('assemblees').find(a=>a.id===id),co=ctx.rows('copros').find(c=>c.id===m.copro),lots=office.lotsOf(ctx,co.id),list=ctx.index('votes','assemblee').get(id)||[]
    printSheet('Procès-verbal · '+m.objet,`${head()}<h1>Projet de procès-verbal</h1><h2>${esc(co.nom)} · ${esc(m.objet)}</h2><p>${esc([m.type?'Assemblée '+m.type.toLowerCase():'',m.date?'du '+fmtDate(m.date):'',m.heure?'à '+m.heure:'',m.lieu].filter(Boolean).join(', '))}</p><p>Convocation : ${m.convocation?fmtDate(m.convocation):'—'}. Tantièmes présents ou représentés : ${m.presents===undefined?'—':nf(m.presents)} sur ${nf(co.base||10000)}. Quorum : ${ctx.get('assemblees','atteint',m)||'à vérifier'}.</p>${m.note?'<h2>Ordre du jour</h2><p style="white-space:pre-line">'+esc(m.note)+'</p>':''}
      <h2>Résolutions</h2>${list.length?paper(['Résolution','Majorité','Pour','Contre','Abstention','Résultat'],list.map(v=>[esc(v.resolution)+(v.note?'<br><small>'+esc(v.note)+'</small>':''),esc(v.majorite||''),nf(v.pour||0),nf(v.contre||0),nf(v.abstention||0),ctx.get('votes','resultat',v)||'—'])):'<p>Aucune résolution enregistrée.</p>'}
      <h2>Feuille de présence</h2>${paper(['Lot','Copropriétaire','Tantièmes','Signature'],lots.map(l=>[esc(l.numero),esc(person(l.proprietaire)?.name||''),l.tantiemes===undefined?'':nf(l.tantiemes),'<br><br>']))}<p style="margin-top:22px">Président de séance &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Secrétaire &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Scrutateur</p>${foot()}`)
  }
  function division(co){
    const ctx=landGrid.ctx(),lots=office.lotsOf(ctx,co.id)
    printSheet('État de division · '+co.nom,`${head()}<h1>Projet d’état descriptif de division</h1><h2>${esc(co.nom)}</h2><p>${esc([co.commune,ctx.rows('parcelles').find(p=>p.id===co.parcelle)?.designation].filter(Boolean).join(' · '))}</p>${paper(['Lot','Bâtiment','Étage','Nature et description','Surface','Tantièmes'],lots.map(l=>[esc(l.numero),esc(l.batiment||''),esc(l.etage||''),esc([l.nature,l.description].filter(Boolean).join(' · ')),l.surface?nf(l.surface,2)+' m²':'',l.tantiemes===undefined?'à fixer':nf(l.tantiemes)+' / '+nf(co.base||10000)]))}<p><b>Total retenu : ${nf(ctx.get('copros','retenus',co))} sur ${nf(co.base||10000)}</b> · répartition ${ctx.get('copros','controle',co).toLowerCase()}</p><p><small>Projet de travail. L’état de division et le règlement de copropriété doivent être établis par un notaire, sur les mesures d’un géomètre-expert, puis publiés.</small></p>${foot()}`)
  }

  // --- 2 · Journée terrain ------------------------------------------------------------------
  function field(){
    const ctx=landGrid.ctx(),day=today(),write=can('messages','write'),near=ctx.rows('missions').filter(m=>m.debut&&!['Annulée'].includes(m.etat)&&(m.fin||m.debut)>=addDays(day,-1)&&m.debut<=addDays(day,7)||m.etat==='En cours').sort((a,b)=>a.debut<b.debut?-1:1)
    const others=ctx.rows('missions').filter(m=>!near.includes(m)&&m.etat!=='Annulée').slice(-20).reverse(),all=[...near,...others]
    if(!all.some(m=>m.id===memory.mission))memory.mission=all[0]?.id||null
    const m=all.find(x=>x.id===memory.mission),people=ctx.rows('personnel').filter(p=>p.actif)
    const sos=write?`<button type="button" class="ld-sos" data-sos>${icon('alert',20)}<span><b>Alerter le cabinet</b><small>Envoie votre position aux écrans ouverts. N’appelle pas les secours.</small></span></button>`:''
    if(!m)return mount(sos+none('Aucune mission planifiée.')+register('missions','Registre des missions'),{sos:()=>alarm(null)})
    const dossier=ctx.rows('dossiers').find(d=>d.id===m.dossier),plot=ctx.rows('parcelles').find(p=>p.id===m.parcelle),client=person(dossier?.client||plot?.proprietaire),check=(ctx.index('controles','mission').get(m.id)||[]).at(-1),times=(ctx.index('pointages','mission').get(m.id)||[]).filter(t=>t.date===day),talk=(ctx.index('messages','mission').get(m.id)||[]).slice(-30)
    const typing=document.activeElement?.closest?.('[data-say]')?document.activeElement.selectionStart:null
    const root=mount(`${sos}<div class="lpi-bar"><label>Mission<select data-pick>${options(all.map(x=>[x.id,(x.debut?fmtDate(x.debut)+' · ':'')+x.objet]),m.id)}</select></label>${register('missions','Registre')}</div>
      <div class="ls-cols"><div class="ls-stack"><section class="ls-panel"><header><h2>${esc(m.objet)}</h2>${tag(m.etat==='En cours'?'ok':'mute',m.etat||'Planifiée')}</header>
        ${facts([['Dates',m.debut?fmtDate(m.debut)+(m.fin&&m.fin!==m.debut?' au '+fmtDate(m.fin):''):'—'],['Terrain',esc(plot?.designation||'—')],['Client',client?esc(client.name)+(client.phone?`<br><a href="tel:${esc(client.phone.replace(/[^+\d]/g,''))}">${esc(client.phone)}</a>`:''):'—'],['Matériel',esc([label('materiel',ctx.rows('materiel').find(x=>x.id===m.materiel)),label('vehicules',ctx.rows('vehicules').find(x=>x.id===m.vehicule))].filter(Boolean).join(' · ')||'—')]])}
        ${m.note?`<p class="ld-pre">${esc(m.note)}</p>`:''}<div class="ls-exports">${plot&&Number.isFinite(plot.lat)&&Number.isFinite(plot.lon)?`<a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${plot.lat},${plot.lon}">${icon('route',16)} Itinéraire</a><button type="button" class="btn" data-map="${plot.id}">${icon('map',16)} Bornes sur la carte</button>`:''}<button type="button" class="btn" data-edit="missions:${m.id}">Ouvrir la mission</button></div></section>
        <section class="ls-panel"><header><h2>Pointage du jour</h2><small>${accord(times.length,'personne(s)')}</small></header>${times.map(t=>`<div class="ld-row"><b>${esc(label('personnel',ctx.rows('personnel').find(p=>p.id===t.personne)))}</b><small>${esc(t.arrivee||'—')} → ${esc(t.depart||'en cours')}${ctx.get('pointages','distance',t)===null?'':' · à '+nf(ctx.get('pointages','distance',t))+' m du terrain'}</small>${t.depart||!can('pointages','write')?'':`<button type="button" class="btn" data-leave="${t.id}">Départ</button>`}</div>`).join('')}
          ${can('pointages','write')?`<form class="ld-inline" data-clock><label>Personne<select name="who">${options(people.map(p=>[p.id,p.nom]),m.chef)}</select></label><label class="ld-check"><input type="checkbox" name="gps"> Joindre ma position</label><button class="btn primary">Arrivée</button></form>`:''}</section></div>
      <div class="ls-stack"><section class="ls-panel"><header><h2>Avant de partir</h2><small>${check?nf(ctx.get('controles','faits',check))+' sur '+checks.length:'Non commencé'}</small></header><div class="ld-checks">${checks.map(([k,n])=>`<label><input type="checkbox" data-tick="${k}" ${check?.[k]?'checked':''} ${can('controles','write')?'':'disabled'}> ${n}</label>`).join('')}</div></section>
        <section class="ls-panel"><header><h2>Messages</h2><small>Terrain et bureau</small></header><div class="ld-talk" role="log">${talk.map(t=>`<p class="${author(t.id)===sessionUser.name?'me':''}"><small>${esc(author(t.id))} · ${fmtDate(t.date)}${t.heure?' à '+esc(t.heure):''}</small>${esc(t.texte)}</p>`).join('')||none('Aucun message sur cette mission.')}</div>${write?'<form class="ld-inline" data-say><label class="ld-grow">Message<textarea name="text" rows="2" maxlength="2000" required></textarea></label><button class="btn primary">Envoyer</button></form>':''}</section></div></div>`,
    {sos:()=>alarm(m),map:id=>landMap.focus(+id),leave:id=>{try{landGrid.set('pointages',+id,{depart:nowTime()});toast('Départ enregistré');follow()}catch(e){toast(e.message,'error')}}})
    root.querySelector('[data-pick]').onchange=e=>{memory.mission=+e.target.value;memory.draft='';field()}
    root.querySelectorAll('[data-tick]').forEach(box=>box.onchange=()=>{
      // La fiche de contrôle naît à la première case, puis se complète.
      const now=(landGrid.ctx().index('controles','mission').get(m.id)||[]).at(-1),cells={[box.dataset.tick]:box.checked||null,date:day}
      if(now)landGrid.set('controles',now.id,cells);else add('controles',[{...cells,objet:('Contrôle · '+m.objet).slice(0,200),mission:m.id}])
      root.querySelector('.ld-checks').previousElementSibling.querySelector('small').textContent=root.querySelectorAll('[data-tick]:checked').length+' sur '+checks.length
    })
    const say=root.querySelector('[data-say]')
    if(say){const t=say.elements.text;t.value=memory.draft;t.oninput=()=>{memory.draft=t.value};if(typing!==null){t.focus({preventScroll:true});t.setSelectionRange(typing,typing)}}
    if(say)say.onsubmit=e=>{e.preventDefault();const text=say.elements.text.value.trim();if(!text)return;memory.draft='';add('messages',[{texte:text,mission:m.id,dossier:m.dossier,parcelle:m.parcelle,date:day,heure:nowTime()}]);follow()}
    const clock=root.querySelector('[data-clock]');if(clock)clock.onsubmit=async e=>{
      e.preventDefault()
      const who=+clock.elements.who.value;if(!who)return toast('Ajoutez d’abord une personne dans Équipe.','error')
      if(times.some(t=>t.personne===who&&!t.depart))return toast('Cette personne est déjà pointée.','error')
      const button=clock.querySelector('button');button.disabled=true
      let at={};if(clock.elements.gps.checked)try{at=await position()}catch(err){toast(err.message+' Pointage enregistré sans position.','error')}
      add('pointages',[{objet:('Présence · '+m.objet).slice(0,200),personne:who,date:day,lieu:'Terrain',mission:m.id,arrivee:nowTime(),...at}]);follow()
    }
  }
  function alarm(m){
    const box=modal('Alerter le cabinet',`<form class="ls-fields"><p class="wide">L’alerte s’affiche sur les écrans fonciers ouverts de l’agence. <b>En cas de danger immédiat, appelez d’abord la police (110, 111 ou 170) ou les pompiers (180).</b></p><label class="wide">Que se passe-t-il ?<input name="text" required maxlength="200" value="Équipe en difficulté"></label><label class="wide ld-check"><input type="checkbox" name="gps" checked> Joindre ma position</label><p class="g-error wide" role="alert"></p><div class="g-actions wide"><button class="btn ld-red">Envoyer l’alerte</button></div></form>`,520)
    const form=box.querySelector('form')
    form.onsubmit=async e=>{
      e.preventDefault();form.querySelector('.ld-red').disabled=true
      const text=form.elements.text.value.trim()
      let at={},note='';if(form.elements.gps.checked)try{at=await position()}catch(err){note=' '+err.message}
      add('alertes',[{objet:text,mission:m?.id,date:today(),heure:nowTime(),etat:'Ouverte',...at}])
      closeModal();toast(navigator.onLine?'Alerte transmise.'+note:'Sans connexion : l’alerte partira dès le retour du réseau. Appelez le cabinet.',navigator.onLine?undefined:'error');follow()
    }
  }
  // Bandeau commun aux écrans fonciers tant qu’une alerte reste ouverte.
  function watch(){
    document.getElementById('landAlarm')?.remove()
    if(!sessionUser||!state?.landRows||state.service==='rental')return
    const open=landGrid.ctx().rows('alertes').filter(a=>a.etat==='Ouverte')
    if(!open.length)return
    const a=open.at(-1),bar=document.createElement('div')
    bar.id='landAlarm';bar.className='ld-alarm';bar.setAttribute('role','alert')
    bar.innerHTML=`${icon('alert',20)}<div><b>${esc(a.objet)}</b><small>${esc(author(a.id))} · ${fmtDate(a.date)}${a.heure?' à '+esc(a.heure):''}${open.length>1?' · '+open.length+' alertes ouvertes':''}</small></div>${Number.isFinite(a.lat)&&Number.isFinite(a.lon)?`<a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lon}">Voir la position</a>`:''}${can('alertes','write')?'<button type="button" class="btn">Prendre en charge</button>':''}`
    const take=bar.querySelector('button');if(take)take.onclick=()=>{landGrid.set('alertes',a.id,{etat:'Prise en charge'});watch()}
    el('content').before(bar)
  }

  // --- 3 · Équipe et matériel -----------------------------------------------------------------
  function team(){
    const list=[['activite','Activité'],['semaine','Rapport de la semaine'],['affecter','Qui envoyer ?'],['materiel','Étiquettes et inventaire'],...(can('variables')?[['paie','Éléments de paie']]:[]),['notes','Notes de service']]
    if(!list.some(x=>x[0]===memory.team))memory.team='activite'
    const ctx=landGrid.ctx(),day=today(),ym=memory.month||day.slice(0,7),from=ym+'-01',to=addDays(addMonths(from,1),-1),top=tabs(list,memory.team,'team','Équipe et matériel'),switcher={team:k=>{memory.team=k;team()}}
    const monthBar=more=>`<div class="lpi-bar"><label>Mois<input type="month" data-month value="${ym}" required></label>${more||''}</div>`
    const bind=root=>{const i=root.querySelector('[data-month]');if(i)i.onchange=()=>{if(i.value){memory.month=i.value;team()}};return root}
    if(memory.team==='activite'){
      const rows=office.productivity(ctx,from,to),jam=office.bottlenecks(ctx,ym)
      return bind(mount(`${top}${monthBar(register('temps','Feuilles de temps')+register('seuils','Seuils d’alerte'))}${jam.map(j=>`<div class="ld-row ld-jam">${tag(j.tone,j.title)}<small>${esc(j.detail)}</small><button type="button" class="btn" data-register="${j.sheet}">Voir</button></div>`).join('')}<section class="ls-panel"><header><h2>Production par personne</h2><small>${fmtMonth(ym)}</small></header>${rows.length?table(['Personne','Levés','Plans validés','Dossiers obtenus','Heures','Facturables','Retouches'],rows.map(r=>[`<button type="button" class="ph-link" data-edit="personnel:${r.row.id}">${esc(r.row.nom)}</button>`,r.surveys,r.plans,r.files,nf(r.hours,1),nf(r.billable,1),r.redo===null?'—':r.redo+' %']),true):none('Aucune personne active.')}</section><p class="ls-note">Ces chiffres dépendent des saisies de l’équipe. Ils ne mesurent ni la difficulté des dossiers, ni la qualité du travail.</p>`,switcher))
    }
    if(memory.team==='semaine'){
      const end=day,start=addDays(day,-6),money=can('reglements')&&can('ventes'),now=office.weekly(ctx,start,end,money),old=office.weekly(ctx,addDays(start,-7),addDays(start,-1),money),jam=office.bottlenecks(ctx,day.slice(0,7)),signs=['manager','superadmin'].includes(sessionUser.role)?office.signals(ctx):[]
      const body=now.map(([n,v],i)=>[n,nf(v),nf(old[i][1]),(v-old[i][1]>0?'+':'')+nf(v-old[i][1])])
      return mount(`${top}<section class="ls-panel"><header><h2>Du ${fmtDate(start)} au ${fmtDate(end)}</h2><small>Comparé aux 7 jours d’avant</small></header>${table(['Activité','Cette semaine','Avant','Écart'],body)}${canExport()?`<div class="ls-exports"><button type="button" class="btn primary" data-print>${icon('print',16)} Imprimer le rapport</button></div>`:''}</section>
        ${jam.length?`<section class="ls-panel"><header><h2>À débloquer</h2></header>${jam.map(j=>`<div class="ld-row">${tag(j.tone,j.title)}<small>${esc(j.detail)}</small></div>`).join('')}</section>`:''}${signs.length?`<section class="ls-panel"><header><h2>Écritures à revoir</h2><small>${signs.length}</small></header>${signs.slice(0,30).map(s=>`<div class="ld-row"><button type="button" class="ph-link" data-edit="${s.sheet}:${s.id}">${esc(s.name)}</button><small>${esc(s.detail)}</small>${tag('warn',s.title)}</div>`).join('')}<p class="ls-note">Un signal invite à vérifier. Il ne prouve aucune faute.</p></section>`:''}`,
      {...switcher,print:()=>printSheet('Rapport hebdomadaire',`${head()}<h1>Rapport hebdomadaire</h1><h2>Du ${fmtDate(start)} au ${fmtDate(end)}</h2>${paper(['Activité','Cette semaine','Semaine précédente','Écart'],body)}${jam.length?'<h2>À débloquer</h2><ul>'+jam.map(j=>'<li>'+esc(j.title+' · '+j.detail)+'</li>').join('')+'</ul>':''}${foot()}`)})
    }
    if(memory.team==='affecter'){
      const v=memory.values.crew||={debut:day,fin:day,skill:''},rows=v.debut?office.crew(ctx,v):[]
      const root=mount(`${top}<section class="ls-panel"><form class="ls-fields"><label>Du<input type="date" name="debut" required value="${v.debut}"></label><label>Au<input type="date" name="fin" value="${v.fin}"></label><label>Compétence recherchée<input name="skill" value="${esc(v.skill)}" placeholder="drone, rural, bornage…"></label><div class="g-actions"><button class="btn">Chercher</button></div></form></section><section class="ls-panel"><header><h2>Personnes proposées</h2><small>${accord(rows.filter(r=>r.free).length,'disponible(s)')}</small></header>${rows.map(r=>`<div class="ld-row"><b>${esc(r.row.nom)}</b><small>${esc([r.row.fonction,r.row.competences,accord(r.load,'mission(s) active(s)')].filter(Boolean).join(' · '))}</small>${tag(!r.free?'danger':r.expired?'warn':r.fit?'ok':'info',!r.free?r.why:r.expired?'Habilitation à renouveler':r.fit?'Compétence trouvée':'Disponible')}${r.free&&can('missions','write')?`<button type="button" class="btn" data-send="${r.row.id}">Planifier</button>`:''}</div>`).join('')||none('Aucune personne active.')}</section><p class="ls-note">Classement : disponibilité, habilitation, compétence citée, puis charge. La distance n’est pas prise en compte.</p>`,{...switcher,send:id=>create('missions',{debut:v.debut,fin:v.fin||v.debut,chef:+id,etat:'Planifiée'})})
      const form=root.querySelector('form');form.onsubmit=e=>{e.preventDefault();for(const k of ['debut','fin','skill'])v[k]=form.elements[k].value;team()}
      return
    }
    if(memory.team==='materiel'){
      const since=memory.since||day.slice(0,8)+'01',rows=office.inventory(ctx,since),ok=rows.filter(r=>r.seen).length
      const root=mount(`${top}<div class="lpi-bar"><label>Inventaire depuis le<input type="date" data-since value="${since}"></label>${canExport()?`<button type="button" class="btn" data-labels>${icon('print',16)} Imprimer les étiquettes QR</button>`:''}${register('mouvements','Registre des mouvements')}</div><div class="ls-kpis">${kpi('Appareils',rows.length,'Hors appareils perdus')}${kpi('Retrouvés',ok,'Depuis le '+fmtDate(since))}${kpi('À retrouver',rows.length-ok,'Aucun pointage',rows.length-ok?'bad':'')}</div>
        ${can('mouvements','write')?`<section class="ls-panel"><form class="ld-inline" data-scan><label class="ld-grow">Code de l’étiquette ou n° de série<input name="code" required autocomplete="off"></label><label>Mouvement<select name="move">${options(['Inventaire','Sortie','Retour'].map(x=>[x,x]),'Inventaire')}</select></label><button class="btn primary">Enregistrer</button>${'BarcodeDetector' in globalThis?`<button type="button" class="btn" data-photo>${icon('camera',16)} Photographier le QR</button>`:''}</form></section>`:''}
        <section class="ls-panel">${rows.map(({row,seen})=>{const last=office.gear(ctx,row.id),s=last&&ctx.get('mouvements','situation',last);return `<div class="ld-row"><button type="button" class="ph-link" data-edit="materiel:${row.id}">${esc(row.nom)}</button><small>${esc([row.type,row.serie,last?last.nature+' le '+fmtDate(last.date)+(last.destination?' · '+last.destination:''):''].filter(Boolean).join(' · '))}</small>${s?tag(s==='En retard'||s==='Incomplet'?'danger':s==='Sorti'?'warn':'ok',s):''}${tag(seen?'ok':'mute',seen?'Vu le '+fmtDate(seen.date):'Non pointé')}</div>`}).join('')||none('Aucun appareil enregistré.')}</section>`,{...switcher,labels,photo:()=>photo(root)})
      root.querySelector('[data-since]').onchange=e=>{if(e.target.value){memory.since=e.target.value;team()}}
      const form=root.querySelector('[data-scan]');if(form)form.onsubmit=e=>{
        e.preventDefault()
        const code=landSheets.plain(form.elements.code.value),hit=ctx.rows('materiel').find(m=>landSheets.plain('MAT-'+m.id)===code||m.serie&&landSheets.plain(m.serie)===code)
        if(!hit)return toast('Aucun appareil ne porte ce code.','error')
        const move=form.elements.move.value,cells={objet:(move+' · '+hit.nom).slice(0,200),materiel:hit.id,nature:move,date:day}
        // Une sortie ou un retour se complète avec la personne et les accessoires.
        if(move!=='Inventaire')return create('mouvements',cells)
        add('mouvements',[cells]);toast(hit.nom+' pointé');follow()
      }
      return
    }
    if(memory.team==='paie'){
      const rows=office.payroll(ctx,ym),out=rows.map(r=>[r.row.nom,r.row.fonction||'',r.days,r.hours,r.off,r.bonus,r.extra,r.daily,r.held,r.net])
      return bind(mount(`${top}${monthBar(`${can('variables','write')?`<button type="button" class="btn primary" data-prime>${icon('plus',16)} Ajouter une prime ou une avance</button>`:''}${register('variables','Registre')}${canExport()?'<button type="button" class="btn" data-csv>Exporter (CSV)</button>':''}`)}<section class="ls-panel"><header><h2>Variables de paie</h2><small>${fmtMonth(ym)}</small></header>${rows.length?table(['Personne','Jours pointés','Heures','Jours d’absence','Primes','Heures sup.','Journées','Avances et retenues','Total variable'],out.map(r=>[esc(r[0]),r[2],nf(r[3],1),r[4],...r.slice(5).map(v=>nf(v))]),true):none('Aucune personne active.')}</section><p class="ls-note">Seules les lignes validées comptent. Cet état ne calcule ni salaire, ni cotisation CNPS, ni impôt : transmettez-le à votre logiciel de paie.</p>`,{...switcher,prime:()=>create('variables',{mois:from,etat:'À valider'}),csv:()=>csv('variables-paie-'+ym,[['Personne','Fonction','Jours pointés','Heures','Jours d’absence','Primes','Heures supplémentaires','Journées','Avances et retenues','Total variable'],...out])}))
    }
    const notes=ctx.rows('annonces').filter(a=>ctx.get('annonces','visible',a)==='Affichée').sort((a,b)=>String(b.date).localeCompare(String(a.date)))
    mount(`${top}<div class="lpi-bar">${can('annonces','write')?`<button type="button" class="btn primary" data-note>${icon('plus',16)} Publier une note</button>`:''}${register('annonces','Toutes les notes')}</div>${notes.map(n=>`<article class="ls-panel"><header><h2><button type="button" class="ph-link" data-edit="annonces:${n.id}">${esc(n.titre)}</button></h2><small>${esc([n.nature,n.date?fmtDate(n.date):''].filter(Boolean).join(' · '))}</small></header><p class="ld-pre">${esc(n.texte||'')}</p>${n.source?`<small>Source : ${esc(n.source)}</small>`:''}</article>`).join('')||none('Aucune note affichée.')}`,{...switcher,note:()=>create('annonces',{date:day,nature:'Note de service'})})
  }
  function labels(){
    const list=landGrid.ctx().rows('materiel'),code=text=>{const q=qrcode(0,'M');q.addData(text,'Byte');q.make();return q.createSvgTag({scalable:true})}
    printSheet('Étiquettes du matériel',`<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6mm">${list.map(m=>`<div style="border:1px dashed #8aa;padding:4mm;break-inside:avoid;text-align:center"><div style="width:28mm;margin:auto">${code('MAT-'+m.id)}</div><b>MAT-${m.id}</b><br>${esc(m.nom)}<br><small>${esc(m.serie||'')}</small></div>`).join('')}</div>`)
  }
  function photo(root){
    const input=document.createElement('input');input.type='file';input.accept='image/*';input.setAttribute('capture','environment')
    input.onchange=async()=>{try{const image=await createImageBitmap(input.files[0]),[hit]=await new BarcodeDetector({formats:['qr_code']}).detect(image);image.close();if(!hit)throw Error('Aucun QR lisible sur la photo.');root.querySelector('[name=code]').value=hit.rawValue}catch(e){toast(e.message||'Lecture impossible.','error')}}
    input.click()
  }

  // --- 4 · Calculs et aides -----------------------------------------------------------------------
  const number=(v,name)=>landSheets.value({type:'num',label:name},v)??0
  const input=(k,n,v,more='')=>`<label>${n}<input name="${k}" value="${esc(v??'')}" ${more||'inputmode="decimal"'}></label>`
  const select=(k,n,v,list)=>`<label>${n}<select name="${k}">${options(list,v)}</select></label>`
  const area=(k,n,v,rows=5)=>`<label class="wide">${n}<textarea name="${k}" rows="${rows}">${esc(v??'')}</textarea></label>`
  const pairs=text=>String(text||'').split('\n').map(l=>l.trim()).filter(Boolean).map((l,i)=>{const [a,b]=l.split(';').map(x=>x.trim());return {name:a,value:number(b,'Ligne '+(i+1))}})
  const tools={
    honoraires:{name:'Honoraires',start:()=>({tarif:landGrid.ctx().rows('tarifs').find(t=>t.actif)?.id||'',m2:500,lots:1,bornes:4,km:0,remise:0,tva:18,devise:'EUR',cours:''}),
      form:v=>{const list=landGrid.ctx().rows('tarifs').filter(t=>t.actif);return select('tarif','Prestation',v.tarif,list.length?list.map(t=>[t.id,t.prestation+(t.zone&&t.zone!=='Toutes'?' · '+t.zone:'')]):[['','Grille vide']])+input('m2','Surface (m²)',v.m2)+input('lots','Lots',v.lots)+input('bornes','Bornes',v.bornes)+input('km','Distance (km)',v.km)+input('remise','Remise (%)',v.remise)+input('tva','TVA (%)',v.tva)+input('cours','1 USD en FCFA (facultatif)',v.cours)},
      run(v){
        const t=landGrid.ctx().rows('tarifs').find(x=>x.id===+v.tarif);if(!t)return {html:none('Ajoutez vos prix dans la grille tarifaire.')+register('tarifs','Ouvrir la grille')}
        const q=Object.fromEntries(['m2','lots','bornes','km','remise','tva'].map(k=>[k,number(v[k],k)])),r=office.fee(t,q),usd=number(v.cours,'Cours du dollar')
        return {html:table(['Poste','Quantité','Prix unitaire','Montant'],r.lines.map(l=>[l[0],nf(l[1],2),nf(l[2],2),nf(l[3])]))+facts([...(r.floor?[['Minimum appliqué',fcfa(r.gross)]]:[]),['Honoraires HT',fcfa(r.net)],['TVA',fcfa(r.tax)],['Total TTC',fcfa(r.total)],['En euros',nf(office.toEuro(r.total),2)+' €'],...(usd?[['En dollars, indicatif',nf(r.total/usd,2)+' $']]:[])])+(t.note?`<p class="ls-note">${esc(t.note)}</p>`:'')+'<p class="ls-note">Estimation indicative, sans valeur de devis. Euro : parité fixe de 655,957 FCFA. Le cours du dollar est celui que vous saisissez.</p>',
          actions:can('factures','write')?[['Créer le devis',()=>create('factures',{type:'Devis',date:today(),ht:r.gross,remise:q.remise||null,tva:q.tva,etat:'Brouillon',prestation:t.prestation,reference:'DEV-'+today().replaceAll('-','')+'-'+nowTime().replace(':','')})]]:[]}
      }},
    lots:{name:'Prix des lots',start:()=>({programme:'',angle:'',voie:'',campagne:''}),
      form:v=>select('programme','Lotissement',v.programme,[['','Choisir…'],...state.developments.map(d=>[d.id,d.name])])+select('campagne','Campagne de remise',v.campagne,[['','Aucune'],...landGrid.ctx().rows('campagnes').map(c=>[c.id,c.nom+' · '+c.remise+' %'])])+area('angle','Lots d’angle à ajouter · un par ligne, « Îlot / Lot »',v.angle,3)+area('voie','Lots en bordure de grande voie à ajouter · « Îlot / Lot »',v.voie,3),
      run(v){
        if(!v.programme)return {html:none('Choisissez un lotissement.')+register('grilles','Ouvrir les règles de prix')}
        const ctx=landGrid.ctx(),rows=ctx.rows('grilles'),plain=landSheets.plain,typed=k=>new Set(v[k].split('\n').map(l=>l.split('/').map(plain).join('/')).filter(Boolean)),corners=typed('angle'),roads=typed('voie'),promo=ctx.rows('campagnes').find(c=>c.id===+v.campagne&&(!c.lotissement||c.lotissement===+v.programme)&&c.fin>=today()),all=state.lots.filter(l=>l.developmentId===+v.programme&&l.status==='Disponible'&&l.area>0),data={ctx,lots:state.lots,developments:state.developments}
        const list=all.map(l=>{const g=planCore.rule(rows,l);if(!g)return {l};const plot=landGeo.match(data,'lots',l),f=plot?planCore.facade(ctx,plot,[],true):null,key=[l.blockCode||'',l.number].map(plain).join('/'),corner=!!f?.corner||corners.has(key),major=!!f?.major||roads.has(key);return {l,corner,major,...planCore.price(g,l.area,{corner,major})}})
        const done=list.filter(x=>x.lines),moved=done.filter(x=>x.value!==x.l.price),cut=x=>promo?Math.round(x*(1-promo.remise/100)):null
        const off=v.campagne&&!promo?`<p class="ls-warn">${icon('alert',18)} Cette campagne est terminée ou vise un autre lotissement.</p>`:''
        if(!all.length)return {html:none('Aucun lot disponible avec une surface dans ce lotissement.')}
        return {html:off+(done.length<list.length?`<p class="ls-warn">${icon('alert',18)} ${accord(list.length-done.length,'lot(s)')} sans règle de prix active.</p>`:'')+table(['Lot','Surface (m²)','Majorations','Prix actuel','Prix calculé',...(promo?['Prix en campagne']:[])],done.slice(0,300).map(x=>[esc([x.l.blockCode&&'Îlot '+x.l.blockCode,'Lot '+x.l.number].filter(Boolean).join(' · ')),nf(x.l.area,2),esc([x.corner&&'Angle',x.major&&'Grande voie'].filter(Boolean).join(', ')||'Standard'),nf(x.l.price||0),`<span title="${esc(x.lines.map(l=>l[0]+' : '+nf(l[1])).join('\n'))}">${nf(x.value)}</span>`,...(promo?[nf(cut(x.value))]:[])]),true)+facts([['Lots calculés',done.length],['Prix à changer',moved.length],['Valeur du stock',fcfa(done.reduce((n,x)=>n+x.value,0))],...(promo?[['Remise totale possible',fcfa(done.reduce((n,x)=>n+x.value-cut(x.value),0))]]:[])])+`<p class="ls-note">Majorations calculées sur le prix de base, puis additionnées et arrondies selon votre règle. L’angle et la grande voie viennent du contour de la parcelle liée et des emprises de voie enregistrées, complétés par votre saisie. Seuls les lots disponibles changent. Une campagne ne modifie pas le prix public : rattachez-la à la vente, le serveur contrôle ses conditions.</p>`+register('grilles','Règles de prix')+' '+register('campagnes','Campagnes'),
          actions:[...(moved.length&&canWrite('lots')?[['Appliquer '+accord(moved.length,'prix'),()=>applyPrices(moved)]]:[]),...(canExport()?[['Exporter la grille (CSV)',()=>csv('prix-lots',[['Îlot','Lot','Surface m2','Angle','Grande voie','Prix actuel','Prix calculé'],...done.map(x=>[x.l.blockCode||'',x.l.number,x.l.area,x.corner?'Oui':'Non',x.major?'Oui':'Non',x.l.price||0,x.value])])]]:[])]}
      }},
    revenus:{name:'Flux actualisés',start:()=>({income:3000000,growth:2,rate:10,years:10,exit:0,age:12,life:60,care:'Moyen'}),
      form:v=>input('income','Revenu net annuel (FCFA)',v.income)+input('growth','Hausse par an (%)',v.growth)+input('rate','Taux d’actualisation (%)',v.rate)+input('years','Durée (ans)',v.years)+input('exit','Valeur de revente (FCFA)',v.exit)+input('age','Âge du bâti (ans)',v.age)+input('life','Durée de vie retenue (ans)',v.life)+select('care','Entretien',v.care,['Bon','Moyen','Mauvais'].map(x=>[x,x])),
      run(v){const r=office.dcf({income:number(v.income,'Revenu'),growth:number(v.growth,'Hausse'),rate:number(v.rate,'Taux'),years:number(v.years,'Durée'),exit:number(v.exit,'Revente')}),w=office.wear(number(v.age,'Âge'),number(v.life,'Durée de vie'),v.care)
        return {html:facts([['Valeur actuelle',fcfa(r.value)],['Vétusté indicative',w===null?'—':nf(w,1)+' %']])+table(['Année','Flux','Valeur actuelle'],r.flows.map(f=>[f.year,nf(f.flow),nf(f.present)]))+'<p class="ls-note">Flux perçus en fin d’année. Vétusté : âge ÷ durée de vie, × 0,8 si l’entretien est bon, × 1,25 s’il est mauvais, limitée à 80 %. L’expert choisit et justifie chaque hypothèse.</p>'}}},
    partage:{name:'Partage et tirage',start:()=>({heirs:'Héritier A ; 2\nHéritier B ; 1\nHéritier C ; 1',lots:'Lot 1 ; 12000000\nLot 2 ; 9000000\nLot 3 ; 7000000\nLot 4 ; 8000000',phrase:''}),
      form:v=>area('heirs','Héritiers · Nom ; Parts',v.heirs)+area('lots','Lots · Nom ; Valeur (FCFA)',v.lots)+`<label class="wide">Phrase de tirage choisie ensemble<input name="phrase" value="${esc(v.phrase)}" maxlength="120" autocomplete="off"></label>`,
      run(v){if(v.phrase.trim().length<6)return {html:none('Choisissez ensemble une phrase de tirage de 6 caractères au moins, puis conservez-la.')}
        const r=office.draw(pairs(v.heirs).map(h=>({name:h.name,parts:h.value})),pairs(v.lots),v.phrase),body=r.heirs.map(h=>[esc(h.name),nf(h.parts,2),esc(h.lots.join(', ')||'—'),nf(h.got),nf(h.due),(h.balance>0?'Reçoit ':h.balance<0?'Verse ':'')+nf(Math.abs(h.balance))])
        const cols=['Héritier','Parts','Lots','Valeur reçue','Valeur due','Soulte']
        return {html:table(cols,body,true)+`<p>Ordre de sortie : ${esc(r.order.join(', '))}</p><p class="ls-note">Le même texte redonne toujours le même tirage : chacun peut le vérifier. Fixez les parts et la phrase avant de lancer le calcul. Le partage exige l’accord des héritiers et l’acte prévu par la loi.</p>`,
          actions:canExport()?[['Imprimer le procès-verbal',()=>printSheet('Tirage au sort des lots',`${head()}<h1>Projet de procès-verbal de tirage</h1><p>Phrase de tirage : <b>${esc(v.phrase)}</b><br>Ordre de sortie : ${esc(r.order.join(', '))}<br>Valeur totale : ${fcfa(r.total)}</p>${paper(cols,body)}<h2>Signatures</h2>${paper(['Héritier','Signature'],r.heirs.map(h=>[esc(h.name),'<br><br>']))}${foot()}`)]]:[]}}},
    chercher:{name:'Recherche en phrase',start:()=>({text:'Terrains litigieux à Songon'}),form:v=>`<label class="wide">Votre demande<input name="text" value="${esc(v.text)}" placeholder="lots de plus de 600 m² à Songon, moins de 20 millions"></label>`,
      run(v){const r=office.ask(landGrid.ctx(),v.text);return {html:r.read.length?`<p>Compris : ${r.read.map(x=>tag('info',x)).join(' ')}</p><p><b>${accord(r.rows.length,'terrain(s)')}</b></p>${r.rows.slice(0,50).map(x=>`<div class="ld-row"><button type="button" class="ph-link" data-edit="parcelles:${x.id}">${esc(x.designation)}</button><small>${esc([x.commune,x.levee||x.surface?nf(x.levee||x.surface)+' m²':'',x.prix?fcfa(x.prix):''].filter(Boolean).join(' · '))}</small></div>`).join('')}`:none('Aucun critère reconnu. Citez une commune, une surface, un prix, un titre, un lot ou un niveau de risque.')}}},
    resumer:{name:'Résumé d’un dossier',start:()=>({item:''}),form:v=>{const ctx=landGrid.ctx();return `<label class="wide">Terrain ou dossier<select name="item"><option value="">Choisir…</option><optgroup label="Dossiers">${options(ctx.rows('dossiers').map(r=>['dossiers:'+r.id,r.objet]),v.item)}</optgroup><optgroup label="Terrains">${options(ctx.rows('parcelles').map(r=>['parcelles:'+r.id,r.designation]),v.item)}</optgroup></select></label>`},
      run(v){if(!v.item)return {html:none('Choisissez un terrain ou un dossier.')}
        const [sheet,id]=v.item.split(':'),r=office.digest(landGrid.ctx(),sheet,+id,k=>can(k));if(!r)return {html:none('Élément introuvable.')}
        const name=label(sheet,r.row),events=r.events.map(e=>[fmtDate(e.date),esc(sheets[e.sheet].title),esc(e.title),esc(e.what+(e.state?' · '+e.state:''))])
        return {html:`<h2>${esc(name)}</h2>${r.lines.map(l=>`<p>${esc(l)}</p>`).join('')}<ol class="ld-time">${r.events.map(e=>`<li><time>${fmtDate(e.date)}</time><button type="button" class="ph-link" data-edit="${e.sheet}:${e.id}">${esc(e.title)}</button><small>${esc(sheets[e.sheet].title+' · '+e.what+(e.state?' · '+e.state:''))}</small></li>`).join('')}</ol>`,actions:canExport()?[['Imprimer le résumé',()=>printSheet('Résumé · '+name,`${head()}<h1>Résumé</h1><h2>${esc(name)}</h2>${r.lines.map(l=>'<p>'+esc(l)+'</p>').join('')}<h2>Chronologie</h2>${paper(['Date','Registre','Élément','Fait'],events)}${foot()}`)]]:[]}}},
    delais:{name:'Délais observés',start:()=>({procedure:'ACD',commune:''}),form:v=>{const c=landGrid.ctx();return select('procedure','Procédure',v.procedure,sheets.dossiers.columns.find(x=>x.key==='procedure').options.map(o=>[o,o]))+select('commune','Commune',v.commune,[['','Toutes'],...[...new Set(c.rows('dossiers').map(d=>d.commune).filter(Boolean))].sort().map(x=>[x,x])])},
      run(v){const r=office.delays(landGrid.ctx(),v);return {html:r.count?facts([['Délai médian',nf(r.median)+' jours'],['8 dossiers sur 10 en',nf(r.safe)+' jours'],['Dossiers mesurés',r.count]])+(r.wide?`<p class="ls-note">Moins de trois dossiers dans cette commune : toutes les communes sont prises en compte.</p>`:'')+(r.reliable?'':'<p class="ls-warn">Moins de cinq dossiers : ne promettez pas ce délai à un client.</p>'):none('Aucun dossier déposé puis obtenu pour ce choix.')}}},
    annonce:{name:'Texte d’annonce',start:()=>({lot:'',lang:'fr'}),form:v=>select('lot','Terrain',v.lot,[['','Choisir…'],...state.lots.filter(l=>l.status!=='Inactif').slice(0,500).map(l=>['l'+l.id,'Lot '+[l.blockCode,l.number].filter(Boolean).join(' · ')+' · '+(state.developments.find(d=>d.id===l.developmentId)?.name||'')]),...landGrid.ctx().rows('parcelles').map(p=>['p'+p.id,p.designation])])+select('lang','Langue',v.lang,[['fr','Français'],['en','Anglais']]),
      run(v){if(!v.lot)return {html:none('Choisissez un lot ou une parcelle.')}
        const ctx=landGrid.ctx(),id=+v.lot.slice(1),agency=[state.agency[0].name,state.agency[0].phone].filter(Boolean).join(' · ');let data,warn=[]
        if(v.lot[0]==='l'){const l=state.lots.find(x=>x.id===id),d=state.developments.find(x=>x.id===l.developmentId);data={name:'Lot '+[l.blockCode,l.number].filter(Boolean).join(' · ')+(d?' · '+d.name:''),area:l.area,price:l.price,commune:d?.city,agency};warn=landLotBlocks(l,new Map(state.developments.map(x=>[x.id,x])),today())}
        else{const p=ctx.rows('parcelles').find(x=>x.id===id),near=Number.isFinite(p.lat)&&Number.isFinite(p.lon)?ctx.rows('reperes').map(r=>({name:r.nom,distance:Math.round(office.metres([p.lat,p.lon],[r.lat,r.lon])/10)*10})).filter(r=>r.distance<=3000).sort((a,b)=>a.distance-b.distance).slice(0,3):[];data={name:p.designation,area:p.levee||p.surface,price:p.prix,commune:p.commune,quartier:p.quartier,titre:p.titre,near,agency};if(landSheets.riskLabel(ctx.risk(p))!=='Sécurisé')warn=ctx.risk(p).flags}
        const text=office.pitch(data,v.lang)
        return {html:(warn.length?`<p class="ls-warn">${icon('alert',18)} Ne publiez pas encore : ${esc(warn.slice(0,3).join(' ; '))}.</p>`:'')+`<p class="ld-pre ld-copy">${esc(text)}</p>`,actions:[['Copier le texte',async()=>{try{await navigator.clipboard.writeText(text);toast('Texte copié')}catch{toast('Copie refusée. Sélectionnez le texte à la main.','error')}}]]}}},
    exporter:{name:'Exports SIG et statistiques',start:()=>({}),form:()=>'<p class="ls-note wide">Contours en WGS 84 / UTM 30 Nord. Ceux du fuseau 29 sont convertis.</p>',
      run(){const ctx=landGrid.ctx(),plots=ctx.rows('parcelles').map(r=>({r,s:landGeo.shape(r)})).filter(x=>x.s),closed=plots.filter(x=>x.s.closed)
        return {html:facts([['Terrains localisés',plots.length],['Contours fermés',closed.length]])+'<p class="ls-note">Shapefile : contours fermés, pour QGIS ou ArcGIS. KMZ : tous les terrains localisés, pour Google Earth. Statistiques : sans nom, numéro de titre ni adresse, positions arrondies à un kilomètre environ. Dans une petite commune, un terrain peut rester reconnaissable.</p>',
          actions:canExport()?[['Shapefile (ZIP)',()=>{const files=office.shapefile(closed.map(({r,s})=>({ring:s.pts,nom:r.designation,commune:r.commune,titre:r.titre,surface:r.levee??r.surface})));landGrid.download('terrains-'+today()+'.zip',fflate.zipSync(files),'application/zip')}],
            ['KMZ (Google Earth)',()=>landGrid.download('terrains-'+today()+'.kmz',fflate.zipSync({'doc.kml':fflate.strToU8(landMap.kml())}),'application/vnd.google-earth.kmz')],['Statistiques anonymes (CSV)',()=>csv('terrains-statistiques',office.anonymous(ctx))]]:[]}}}
  }
  // Un lot modifié entre-temps par une autre personne est refusé par le serveur : son prix reste inchangé.
  function applyPrices(list){
    const box=modal('Appliquer les prix calculés ?',`<div class="stack"><p>${accord(list.length,'lot(s) disponible(s)')} vont changer de prix public.</p><p class="g-error" role="alert"></p><button type="button" class="btn primary" data-yes>Appliquer les prix</button></div>`,460),b=box.querySelector('[data-yes]')
    b.onclick=async()=>{
      b.disabled=true;let done=0,error=''
      for(const {l,value} of list){const data=Object.fromEntries(landGrid.all.lots.sent.map(k=>[k,l[k]??null]));try{await api('lots/'+l.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,price:value,clientId:null,expectedRevision:l.revision??0})});done++}catch(e){error||='Lot '+l.number+' · '+e.message}}
      try{state=await api('state?photos=0');window.cacheLogisState?.()}catch{}
      closeModal();toast(done+' prix sur '+list.length+' enregistrés'+(error?'. '+error:''),error?'error':undefined);if(page==='foncier-calculs')aids()
    }
  }
  function aids(){
    const tool=tools[memory.tool],v=memory.values[memory.tool]||=tool.start()
    const root=mount(`${tabs(Object.entries(tools).map(([k,t])=>[k,t.name]),memory.tool,'tool','Calculs et aides')}<div class="ls-work"><form class="ls-panel" novalidate><div class="ls-fields">${tool.form(v)}</div></form><section class="ls-panel" data-out aria-live="polite"></section></div>`,{tool:k=>{memory.tool=k;aids()},act:i=>{try{acts[+i][1]()}catch(e){toast(e.message,'error')}}})
    let acts=[],wait
    const form=root.querySelector('form'),out=root.querySelector('[data-out]')
    // La saisie est gardée tout de suite : un écran redessiné la retrouve.
    const keep=()=>{for(const f of form.elements)if(f.name)v[f.name]=f.value}
    const run=()=>{keep();try{const r=tool.run(v);acts=r.actions||[];out.innerHTML=r.html+(acts.length?`<div class="ls-exports">${acts.map((a,i)=>`<button type="button" class="btn${i?'':' primary'}" data-act="${i}">${a[0]}</button>`).join('')}</div>`:'')}catch(e){acts=[];out.innerHTML=`<p class="ls-warn">${icon('alert',18)} ${esc(e.message)}</p>`}}
    form.oninput=()=>{keep();clearTimeout(wait);wait=setTimeout(()=>{if(form.isConnected)run()},180)}
    form.onsubmit=e=>{e.preventDefault();run()}
    run()
    root.querySelector('[aria-selected=true]').scrollIntoView({block:'nearest',inline:'center'})
  }
  landPilot.add({'foncier-coproprietes':copro,'foncier-terrain':field,'foncier-equipe':team,'foncier-calculs':aids})
  globalThis.landDesk={watch,tool(k){memory.tool=k;go('foncier-calculs')},mission(id){memory.mission=id;go('foncier-terrain')},reset(){Object.assign(memory,{copro:null,mission:null,team:'activite',month:null,tool:'honoraires',values:{},since:null,draft:''})}}
})()
