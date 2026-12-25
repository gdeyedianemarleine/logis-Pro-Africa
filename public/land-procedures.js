// Procédures foncières · délais, dossiers liés, enquêtes publiques, actes et frais, courriers, courses, sources et lecture de documents.
;(()=>{
  const acts=landActs,{plain,clean,required}=landSheets,{mount,kpi,none,register,tag,can,person,label,edit,create,follow}=landPilot.kit
  const nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d}),fcfa=v=>nf(v)+' FCFA'
  const first=()=>({tab:'delais',procedure:'',enquete:null,dossier:null,model:'',letter:null,health:null,read:null,day:null,tiles:null,gps:new Set})
  let m=first(),owner=null
  const TABS=[['delais','Délais'],['lies','Dossiers liés'],['enquetes','Enquêtes'],['actes','Actes et frais'],['courriers','Courriers'],['courses','Courses'],['sources','Sources'],['lecture','QR et PDF'],['exports','Formats bailleurs']]
  const options=(list,on,empty)=>(empty===undefined?'':`<option value="">${empty}</option>`)+list.map(([v,n])=>`<option value="${esc(v)}" ${String(v)===String(on??'')?'selected':''}>${esc(n)}</option>`).join('')
  const table=(head,rows)=>`<div class="ls-scroll" tabindex="0"><table class="ld-table${head.length>4?' wide':''}"><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${v??'—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
  const panel=(title,small,html)=>`<section class="ls-panel"><header><h2>${title}</h2><small>${small}</small></header>${html}</section>`
  const open=(sheet,r,text)=>`<button type="button" class="ph-link" data-edit="${sheet}:${r.id}">${esc(text??label(sheet,r))}</button>`
  const plus=(key,text,primary)=>`<button type="button" class="btn ${primary?'primary':''}" data-${key}>${icon('plus',16)} ${text}</button>`
  const nowTime=()=>new Date().toTimeString().slice(0,5)
  const head=()=>{const a=state.agency[0];return `<header><strong>${esc(a.name)}</strong><br><small>${esc([a.address,a.phone].filter(Boolean).join(' · '))}</small></header>`}
  const put=(sheet,cells)=>landGrid.add(sheet,[clean(sheet,Object.fromEntries(Object.entries(cells).filter(([,v])=>v!==null&&v!==undefined&&v!=='')))])
  const procedures=()=>landSheets.sheets.dossiers.columns.find(c=>c.key==='procedure').options
  const toneOf=t=>({'En retard':'danger',Rejet:'danger','Quittance manquante':'warn','À payer':'warn',Payé:'ok',Publié:'ok',Constatée:'ok','Arrêté pris':'ok','Réserves à lever':'danger',Conservée:'ok','Lisibilité à vérifier':'warn'})[t]||'info'

  function render(){
    if(owner!==sessionUser?.id){m={...first(),tab:m.tab};owner=sessionUser?.id}
    if(!can('dossiers'))return mount(none('Les procédures ne sont pas accessibles à votre rôle.'))
    const ctx=landGrid.ctx(),[html,actions={},after]=views[m.tab](ctx)
    const root=mount(`<div class="ls-tabs" role="tablist" aria-label="Procédures">${TABS.map(([k,n])=>`<button type="button" role="tab" data-tab="${k}" aria-selected="${k===m.tab}">${n}</button>`).join('')}</div>${html}`,{tab(k){m.tab=k;render()},...actions})
    after?.(root)
  }
  const views={
    // --- Délais et taux · dossiers réels de l’agence -----------------------------------------------------
    delais(ctx){
      const rows=acts.outcomes(ctx,{procedure:m.procedure}),services=acts.outcomes(ctx,{procedure:m.procedure,key:'service'}),off=acts.offices(ctx)
      const line=r=>[esc(r.nom),nf(r.deposes),nf(r.encours),r.taux===null?'—':nf(r.taux)+' %'+(r.fiable?'':' <small>(peu de cas)</small>'),r.moyen===null?'—':nf(r.moyen)+' j',r.median===null?'—':nf(r.median)+' j']
      const h=['Déposés','En cours','Réussite','Délai moyen','Délai médian']
      return [`<div class="lpi-bar"><label>Procédure<select data-procedure>${options(procedures().map(p=>[p,p]),m.procedure,'Toutes')}</select></label>${register('passages','Passages')}${can('passages','write')?plus('pass','Noter un passage',true):''}</div>
        ${panel('Par commune',accord(rows.length,'commune(s)'),rows.length?table(['Commune',...h],rows.map(line)):none('Aucun dossier déposé pour cette procédure.'))}
        ${panel('Par service saisi',accord(services.length,'service(s)'),services.length?table(['Service',...h],services.map(line)):none('Aucun dossier déposé.'))}
        ${panel('Par bureau',accord(off.reduce((n,o)=>n+o.passages,0),'passage(s)'),off.length?table(['Bureau','Passages','En cours','Attente la plus longue','Délai moyen','Délai médian','Rejets'],off.map(o=>[esc(o.nom),nf(o.passages),nf(o.ouverts),o.ouverts?nf(o.attente)+' j':'—',o.moyen===null?'—':nf(o.moyen)+' j',o.median===null?'—':nf(o.median)+' j',nf(o.rejets)])):none('Notez l’entrée et la sortie d’un dossier dans chaque bureau pour mesurer les délais réels.'))}
        <p class="ls-note">Calculs sur vos dossiers. Réussite : dossiers obtenus parmi les dossiers terminés, obtenus ou abandonnés. Sous cinq dossiers terminés, le taux est peu fiable. Le délai va du dépôt à l’obtention.</p>`,
      {pass:()=>create('passages',{entree:today()})},root=>{root.querySelector('[data-procedure]').onchange=e=>{m.procedure=e.target.value;render()}}]
    },
    // --- Dossiers parents et enfants ---------------------------------------------------------------------
    lies(ctx){
      const kids=ctx.index('dossiers','parent'),roots=acts.roots(ctx),families=roots.filter(d=>kids.get(d.id)?.length),write=can('dossiers','write')
      return [`<div class="lpi-bar">${write?plus('parent','Créer un dossier de lotissement',true):''}${register('dossiers','Registre')}</div>
        ${families.length?families.map(d=>{const f=acts.family(ctx,d.id),place=state.developments.find(x=>x.id===d.programme);return panel(esc(d.objet),place?esc(place.name):'',`<div class="ls-kpis">${kpi('Obtenus',nf(f.done)+' <em>/ '+nf(f.total)+'</em>','dossiers')}${kpi('En retard',nf(f.late),'sur l’objectif fixé',f.late?'bad':'')}${kpi('Incomplets',nf(f.missing),'pièces à réunir')}${kpi('Frais',fcfa(f.frais),fcfa(f.paye)+' réglés')}</div>
          <ul class="pc-tree">${f.list.map(({row:r,level})=>`<li style="--level:${Math.min(level,5)}">${open('dossiers',r)}<small>${esc([r.procedure,person(r.client)?.name,ctx.get('dossiers','manquantes',r)&&'manque '+ctx.get('dossiers','manquantes',r)].filter(Boolean).join(' · '))}</small>${tag(['Obtenu','Remis'].includes(r.etape)?'ok':r.etape==='Abandonné'?'danger':'info',r.etape||'Constitution')}</li>`).join('')}</ul>${write?`<div class="ls-exports"><button type="button" class="btn" data-child="${d.id}">${icon('plus',16)} Ajouter un dossier enfant</button></div>`:''}`)}).join(''):none('Aucun dossier lié. Créez le dossier du lotissement, puis rattachez-lui les dossiers des lots.')}
        ${write&&roots.length?panel('Rattacher un dossier','',`<form class="ls-fields" data-link><label>Dossier<select data-from>${options(roots.filter(d=>!kids.get(d.id)?.length).map(d=>[d.id,d.objet]),'','Choisir')}</select></label><label>Dossier parent<select data-to>${options(ctx.rows('dossiers').map(d=>[d.id,d.objet]),'','Choisir')}</select></label><div class="g-actions wide"><button class="btn">Rattacher</button></div></form>`):''}`,
      {parent:()=>create('dossiers',{procedure:'Approbation de lotissement',ouverture:today()}),child:id=>{const d=ctx.rows('dossiers').find(x=>x.id===+id);create('dossiers',{parent:d.id,programme:d.programme,commune:d.commune,client:d.client,ouverture:today()})}},
      root=>{const f=root.querySelector('[data-link]');if(f)f.onsubmit=e=>{e.preventDefault();const a=+f.querySelector('[data-from]').value,b=+f.querySelector('[data-to]').value;if(!a||!b||a===b)return toast('Choisissez deux dossiers différents.','error');landGrid.set('dossiers',a,{parent:b});toast('Dossier rattaché');follow()}}]
    },
    // --- Enquête publique ----------------------------------------------------------------------------------
    enquetes(ctx){
      const all=ctx.rows('enquetes').slice().reverse(),write=can('enquetes','write');if(!all.some(e=>e.id===m.enquete))m.enquete=all[0]?.id??null
      const e=all.find(x=>x.id===m.enquete),bar=`<div class="lpi-bar">${all.length?`<label>Enquête<select data-pick>${options(all.map(x=>[x.id,x.objet]),m.enquete)}</select></label>`:''}${write?plus('new','Ouvrir une enquête',!all.length):''}${register('enquetes','Registre')}</div>`
      if(!e)return [bar+none('Aucune enquête publique. Saisissez la décision d’ouverture et les dates qu’elle fixe.'),{new:()=>create('enquetes')}]
      const notes=ctx.index('observations','enquete').get(e.id)||[],pvs=ctx.index('proces','enquete').get(e.id)||[],pv=k=>pvs.find(p=>p.modele===k&&p.etat!=='Annulé'),done=k=>pv(k)?.etat==='Clos',status=ctx.get('enquetes','suivi',e)
      const steps=[['Décision d’ouverture',!!e.decision,e.decision],['Affichage',!!e.affichage,e.affichage&&fmtDate(e.affichage)],['Publication',!!e.publication,e.publication],['PV d’ouverture signé',done('Ouverture d’enquête'),'','Ouverture d’enquête'],['Observations traitées',!!e.cloture&&e.cloture<ctx.today&&!ctx.get('enquetes','attente',e),accord(notes.length,'observation(s)')],['PV de clôture signé',done('Clôture d’enquête'),'','Clôture d’enquête'],['Avis du commissaire',!!e.avis,e.avis],['Réserves levées',!e.reserves&&!!e.avis||!!e.levees,e.levees&&fmtDate(e.levees)],['Arrêté pris',!!e.acte,label('actes',ctx.rows('actes').find(a=>a.id===e.acte))]]
      return [`${bar}<section class="ls-panel"><header><h2>${esc(e.objet)}</h2>${tag(toneOf(status),status)}</header><p>${e.ouverture?'Du '+fmtDate(e.ouverture)+(e.cloture?' au '+fmtDate(e.cloture):''):'Dates à saisir'}${e.lieu?' · '+esc(e.lieu):''}</p>
          <ol class="pc-steps">${steps.map(([n,ok,detail,model])=>`<li class="${ok?'ok':''}"><b>${n}</b><small>${ok?'Fait'+(detail?' · '+esc(detail):''):'À faire'}</small>${model&&can('proces','write')?pv(model)?`<button type="button" class="btn" data-pv="${pv(model).id}">Ouvrir le PV</button>`:`<button type="button" class="btn" data-write="${model}">Rédiger le PV</button>`:''}</li>`).join('')}</ol><div class="ls-exports"><button type="button" class="btn" data-edit="enquetes:${e.id}">Mettre à jour l’enquête</button><button type="button" class="btn" data-print>${icon('print',16)} Imprimer le registre</button></div></section>
        ${panel('Registre des observations',nf(notes.length),`${notes.map(o=>`<div class="ld-row">${open('observations',o)}<small>${esc([fmtDate(o.date),o.sens,o.auteur].filter(Boolean).join(' · '))}</small>${tag(o.reponse?'ok':'warn',o.reponse?'Répondu':'Sans réponse')}</div>`).join('')||none('Aucune observation.')}${can('observations','write')?`<div class="ls-exports">${plus('note','Ajouter une observation')}</div>`:''}`)}
        <p class="ls-note">Les étapes aident au suivi. La durée et les formalités applicables sont celles de la décision d’ouverture et des textes en vigueur.</p>`,
      {new:()=>create('enquetes'),note:()=>create('observations',{enquete:e.id,date:today(),mode:'Registre'}),pv:id=>landPv.open(+id),write:k=>landPv.start(k,{enquete:e.id,dossier:e.dossier||''},{lieu:e.lieu||'',values:{'Décision d’ouverture':e.decision||'','Objet de l’enquête':e.objet,...(k==='Clôture d’enquête'?{'Période réelle de l’enquête':e.ouverture&&e.cloture?'Du '+fmtDate(e.ouverture)+' au '+fmtDate(e.cloture):'','Nombre d’observations reçues':String(notes.length),'Oppositions reçues':notes.filter(o=>o.sens==='Défavorable').map(o=>o.objet).join('\n')||'Aucune','Réponses apportées':notes.filter(o=>o.reponse).map(o=>o.objet+' : '+o.reponse).join('\n')}:{'Clôture prévue le':e.cloture||'','Lieu et horaires de consultation':e.lieu||''})}}),
        print:()=>printSheet('Registre · '+e.objet,`${head()}<h1>Registre d’enquête publique</h1><h2>${esc(e.objet)}</h2><p>${esc([e.decision,e.autorite,e.commissaire&&'Commissaire-enquêteur : '+e.commissaire].filter(Boolean).join(' · '))}</p><table><thead><tr><th>Date</th><th>Observation</th><th>Sens</th><th>Réponse</th></tr></thead><tbody>${notes.map(o=>`<tr><td>${fmtDate(o.date)}</td><td><strong>${esc(o.objet)}</strong><br>${esc(o.texte||'')}${o.auteur?'<br><small>'+esc(o.auteur)+'</small>':''}</td><td>${esc(o.sens||'')}</td><td>${esc(o.reponse||'')}</td></tr>`).join('')}</tbody></table>`)},
      root=>{root.querySelector('[data-pick]').onchange=x=>{m.enquete=+x.target.value;render()}}]
    },
    // --- Actes, Journal officiel, mises en valeur, frais et archives -----------------------------------------
    actes(ctx){
      const list=ctx.rows('actes').slice().reverse(),duties=ctx.rows('obligations').filter(o=>!o.constat).sort((a,b)=>String(a.echeance||'9').localeCompare(b.echeance||'9')),fees=can('fraisdossier')?ctx.rows('fraisdossier'):[],by=new Map(),keep=ctx.rows('archives').slice().reverse()
      for(const f of fees){const x=by.get(f.nature)||{n:0,due:0,paid:0};x.n++;x[f.paye?'paid':'due']+=f.montant;by.set(f.nature,x)}
      return [`${panel('Actes et Journal officiel',nf(list.length),`${list.slice(0,20).map(a=>{const s=ctx.get('actes','suivi',a);return `<div class="ld-row">${open('actes',a)}<small>${esc([a.nature,a.date&&'signé le '+fmtDate(a.date),a.numerojo&&'JO n° '+a.numerojo+(a.datejo?' du '+fmtDate(a.datejo):'')].filter(Boolean).join(' · '))}</small>${tag(toneOf(s),s)}</div>`}).join('')||none('Aucun acte.')}<div class="ls-exports">${can('actes','write')?plus('act','Ajouter un acte'):''}${register('actes','Registre')}</div>`)}
        ${panel('Mises en valeur à constater',nf(duties.length),`${duties.slice(0,20).map(o=>{const s=ctx.get('obligations','suivi',o);return `<div class="ld-row">${open('obligations',o)}<small>${esc([o.echeance&&'avant le '+fmtDate(o.echeance),o.avancement!==undefined&&nf(o.avancement)+' %'].filter(Boolean).join(' · '))}</small>${tag(toneOf(s),s)}${can('proces','write')?`<button type="button" class="btn" data-visit="${o.id}">Rédiger le constat</button>`:''}</div>`}).join('')||none('Aucune obligation ouverte.')}<div class="ls-exports">${can('obligations','write')?plus('duty','Ajouter une obligation'):''}${register('obligations','Registre')}</div>`)}
        ${can('fraisdossier')?panel('Frais par nature',accord(fees.length,'ligne(s)'),`${by.size?table(['Nature','Lignes','Payé','À payer'],[...by].map(([k,x])=>[esc(k),nf(x.n),fcfa(x.paid),fcfa(x.due)])):none('Aucun frais détaillé.')}<div class="ls-exports">${can('fraisdossier','write')?plus('fee','Ajouter un frais'):''}${register('fraisdossier','Registre')}</div>`):''}
        ${panel('Archives',nf(keep.length),`${keep.slice(0,20).map(a=>{const s=ctx.get('archives','suivi',a);return `<div class="ld-row">${open('archives',a)}<small>${esc([a.emplacement,'jusqu’au '+fmtDate(ctx.get('archives','echeance',a))].filter(Boolean).join(' · '))}</small>${tag(toneOf(s),s)}${can('archives','write')?`<label class="btn lx-file">${a.photo?'Remplacer la copie':'Ajouter une copie'}<input type="file" accept="image/*" data-scan="${a.id}"></label>`:''}${person(a.client)?`<button type="button" class="btn" data-client="${a.client}">Ouvrir la fiche client</button>`:''}${landPv.photo.picture(a.photo,a.piece)}</div>`}).join('')||none('Aucune archive. Fixez la durée de conservation avec votre conseil.')}<div class="ls-exports">${can('archives','write')?plus('keep','Conserver une pièce'):''}${register('archives','Registre')}</div><p class="ls-note">La copie est réduite pour la lecture à l’écran. Gardez l’original et une sauvegarde hors de l’application.</p>`)}`,
      {client:id=>landPilot.client(+id),act:()=>create('actes'),duty:()=>create('obligations',{avancement:0}),fee:()=>create('fraisdossier',{payeur:'Client'}),keep:()=>create('archives',{debut:today(),annees:10,support:'Papier et numérique'}),
        visit(id){const o=ctx.rows('obligations').find(x=>x.id===+id),a=ctx.rows('actes').find(x=>x.id===o.acte);landPv.start('Constat de mise en valeur',{dossier:o.dossier||a?.dossier||'',parcelle:a?.parcelle||''},{values:{'Acte et obligation contrôlés':[a?.reference,o.objet].filter(Boolean).join(' : '),'Avancement constaté (%)':o.avancement===undefined?'':nf(o.avancement)}})}},
      root=>root.querySelectorAll('[data-scan]').forEach(i=>i.onchange=async()=>{const id=+i.dataset.scan,f=i.files[0];if(!f)return;try{const photo=await landPv.photo.send(f);landGrid.set('archives',id,{photo,verifie:today()});toast('Copie ajoutée');follow()}catch(e){toast(e.message,'error')}})]
    },
    // --- Courriers complets et modèles modifiables -------------------------------------------------------------
    courriers(ctx){
      const models=acts.letters(ctx),files=ctx.rows('dossiers').slice().reverse();if(!models.some(x=>x.titre===m.model))m.model=models[0].titre;if(!files.some(d=>d.id===m.dossier))m.dossier=files[0]?.id??null
      const model=models.find(x=>x.titre===m.model),d=files.find(x=>x.id===m.dossier),plot=ctx.rows('parcelles').find(p=>p.id===d?.parcelle),a=state.agency[0]
      const values={client:person(d?.client)?.name,dossier:d?.objet,procedure:d?.procedure,service:d?.service,recepisse:d?.recepisse,depot:d?.depot&&fmtDate(d.depot),parcelle:plot?.designation,titre:[plot?.titre,plot?.numero].filter(Boolean).join(' n° '),commune:d?.commune||plot?.commune,pieces:d&&ctx.get('dossiers','manquantes',d),agence:a.name,telephone:a.phone,date:fmtDate(today())}
      const key=m.model+':'+m.dossier;if(m.letter?.key!==key){const o=acts.merge(model.objet||model.titre,values),t=acts.merge(model.texte,values);m.letter={key,objet:o.text,texte:t.text,left:[...new Set([...o.left,...t.left])],to:model.usage==='Demande de complément au client'?values.client||'':model.usage==='Demande d’état foncier'?'Conservation foncière':d?.service||''}}
      const l=m.letter
      return [`<section class="ls-panel"><form class="ls-fields" data-letter><label>Modèle<select data-model>${options(models.map(x=>[x.titre,x.titre+(x.propre?' · agence':'')]),m.model)}</select></label><label>Dossier<select data-file>${options(files.map(x=>[x.id,x.objet]),m.dossier,files.length?undefined:'Aucun dossier')}</select></label><label>Destinataire<input data-k="to" maxlength="200" value="${esc(l.to)}"></label><label class="wide">Objet<input data-k="objet" maxlength="240" value="${esc(l.objet)}"></label><label class="wide">Texte<textarea data-k="texte" rows="16" maxlength="8000">${esc(l.texte)}</textarea></label>
          ${l.left.length?`<p class="ls-warn wide">À compléter dans le texte : ${esc(l.left.join(', '))}.</p>`:''}<p class="g-error wide" role="alert"></p><div class="g-actions wide">${can('modeles','write')?'<button type="button" class="btn" data-adapt>Modifier ce modèle</button>':''}<button type="button" class="btn" data-print>${icon('print',16)} Imprimer</button>${can('courriers','write')?'<button class="btn primary">Consigner l’envoi</button>':''}</div></form></section><div class="lpi-bar">${register('modeles','Modèles de l’agence')}${register('courriers','Courriers envoyés')}</div>
        <p class="ls-note">Les modèles internes sont des propositions de rédaction. Modifiez-les pour créer la version de votre agence. L’application n’envoie pas ce courrier à l’administration.</p>`,
      {adapt(){const own=ctx.rows('modeles').find(x=>x.id===model.id);if(own)return edit('modeles',own.id);create('modeles',{titre:model.titre,usage:model.usage,objet:model.objet,texte:model.texte,actif:true})},
        print(){if(/\[[a-z]+ à compléter\]/.test(l.objet+l.texte))return toast('Complétez les mots entre crochets avant d’imprimer.','error');printSheet(l.objet,`${head()}<p style="text-align:right">Le ${fmtDate(today())}</p><p>${esc(l.to)}</p><p><strong>Objet : ${esc(l.objet)}</strong></p><p style="white-space:pre-line;line-height:1.7">${esc(l.texte)}</p><p style="margin-top:40px">${esc(a.name)}</p>`)}},
      root=>{const f=root.querySelector('[data-letter]');f.querySelector('[data-model]').onchange=e=>{m.model=e.target.value;render()};f.querySelector('[data-file]').onchange=e=>{m.dossier=+e.target.value||null;render()};f.oninput=e=>{const k=e.target.dataset.k;if(k)l[k]=e.target.value}
        f.onsubmit=e=>{e.preventDefault();try{if(!l.objet.trim())throw Error('Indiquez l’objet.');if(/\[[a-z]+ à compléter\]/.test(l.objet+l.texte))throw Error('Complétez les mots entre crochets.');put('courriers',{objet:l.objet.trim(),sens:'Départ',dossier:m.dossier,destinataire:l.to.trim(),date:today(),reference:d?.recepisse,resultat:l.texte});toast('Envoi consigné');follow()}catch(x){f.querySelector('.g-error').textContent=x.message}}}]
    },
    // --- Déplacements des coursiers -------------------------------------------------------------------------------
    courses(ctx){
      const day=m.day||today(),list=ctx.rows('courses').filter(c=>c.date===day).sort((a,b)=>String(a.depart||'z').localeCompare(b.depart||'z')),write=can('courses','write')
      return [`<div class="lpi-bar"><label>Jour<input type="date" data-day value="${day}"></label>${write?plus('new','Ajouter une course',true):''}${register('courses','Registre')}</div>
        ${list.length?`<div class="lpi-list">${list.map(c=>{const s=c.etat||'Prévu',next=s==='Prévu'?['go','Partir']:s==='En route'?['there','Je suis arrivé']:s==='Sur place'?['done','Terminer']:null;return `<article class="ls-panel"><div><h2>${esc(c.objet)}</h2><p>${esc([c.bureau,label('personnel',ctx.rows('personnel').find(p=>p.id===c.agent))].filter(Boolean).join(' · '))}</p><small>${[c.depart&&'Départ '+esc(c.depart),c.arrivee&&'arrivée '+esc(c.arrivee),c.fin&&'fin '+esc(c.fin),Number.isFinite(c.lat)&&'position notée à '+nf(c.precision||0)+' m près'].filter(Boolean).join(' · ')||'Aucun horaire'}</small>${c.resultat?`<small>${esc(c.resultat)}</small>`:''}</div>${tag(s==='Terminé'?'ok':s==='Annulé'?'danger':'info',s)}<div class="lpi-act">${write&&next?`${next[0]==='there'?`<label class="lx-check"><input type="checkbox" data-gps="${c.id}" ${m.gps.has(c.id)?'checked':''}> Joindre ma position</label>`:''}<button type="button" class="btn primary" data-${next[0]}="${c.id}">${next[1]}</button>`:''}<button type="button" class="btn" data-edit="courses:${c.id}">Modifier</button></div></article>`}).join('')}</div>`:none('Aucune course ce jour.')}
        <p class="ls-note">Il n’y a pas de suivi continu. La position est lue une seule fois, à l’arrivée, si la personne coche la case. Elle est visible par l’équipe de l’agence.</p>`,
      {new:()=>create('courses',{date:day,etat:'Prévu'}),go(id){landGrid.set('courses',+id,{etat:'En route',depart:nowTime()});follow()},
        async there(id){const cells={etat:'Sur place',arrivee:nowTime()},want=document.querySelector(`[data-gps="${id}"]`)?.checked;if(want)try{const p=await new Promise((ok,no)=>navigator.geolocation?navigator.geolocation.getCurrentPosition(ok,()=>no(Error('Position indisponible. L’arrivée est notée sans position.')),{enableHighAccuracy:true,timeout:15000}):no(Error('Position indisponible sur cet appareil.')));Object.assign(cells,{lat:+p.coords.latitude.toFixed(6),lon:+p.coords.longitude.toFixed(6),precision:Math.round(p.coords.accuracy)})}catch(e){toast(e.message,'error')}landGrid.set('courses',+id,cells);follow()},
        done(id){const box=modal('Terminer la course',`<form class="ls-fields"><label class="wide">Résultat *<input data-r required maxlength="200" placeholder="Dossier déposé, récépissé reçu…"></label><div class="g-actions wide"><button class="btn primary">Terminer</button></div></form>`,480);box.querySelector('form').onsubmit=e=>{e.preventDefault();const v=box.querySelector('[data-r]').value.trim();if(!v)return;closeModal();landGrid.set('courses',+id,{etat:'Terminé',fin:nowTime(),resultat:v});follow()}}},
      root=>{root.querySelector('[data-day]').onchange=e=>{m.day=e.target.value||null;render()};root.querySelectorAll('[data-gps]').forEach(i=>i.onchange=()=>m.gps[i.checked?'add':'delete'](+i.dataset.gps))}]
    },
    // --- Sources · état mesuré et marche à suivre ---------------------------------------------------------------------
    sources(ctx){
      const h=m.health,own=ctx.rows('connecteurs'),web=landGeo.platforms||[],links=web.map(p=>({...p,url:/^https:\/\/[^\s]+$/i.test(own.find(c=>plain(c.service)===plain(p.name))?.portail||'')?own.find(c=>plain(c.service)===plain(p.name)).portail:p.url}))
      const HELP={sentinel:'Gardez les images déjà affichées ou chargez une orthophoto dans Analyse d’images.',relief:'Utilisez vos points levés dans Atelier topographique, onglet Relief.',overture:'Saisissez les repères vus sur place dans le registre Repères, ou importez une couche GeoJSON.',horodatage:'Gardez le fichier d’origine sans le modifier et redemandez la preuve plus tard.',chaine:'La preuve reste « En attente ». Réessayez plus tard.',tuiles:'La carte locale, les parcelles et les mesures restent utilisables sans fond.'}
      const rows=h?[...h.sources,...(m.tiles?[m.tiles]:[])]:[]
      return [`<div class="lpi-bar"><button type="button" class="btn primary" data-measure ${m.busy?'disabled':''}>${m.busy?'Mesure en cours…':'Mesurer maintenant'}</button>${h?`<small>Mesuré le ${new Date(h.at).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'medium'})}</small>`:''}</div>
        ${panel('Sources ouvertes utilisées par l’application',h?accord(rows.filter(s=>s.etat==='Répond').length,'source(s) disponible(s)')+' sur '+rows.length:'',rows.length?rows.map(s=>`<div class="ld-row"><b>${esc(s.nom)}</b><small>${esc(s.usage)} · ${esc(s.hote)} · ${nf(s.ms)} ms${s.code?' · code '+s.code:''}${s.cause?' · '+esc(s.cause):''}</small>${tag(s.etat==='Répond'?'ok':'danger',s.etat)}${s.etat==='Répond'?'':`<p class="pc-help"><b>En attendant :</b> ${esc(HELP[s.key])}</p>`}</div>`).join(''):none('Mesurez la réponse réelle de chaque source. Aucune donnée de l’agence n’est envoyée.'))}
        ${panel('Services officiels','Portail ou guichet',`${links.map((p,i)=>`<div class="ld-row"><b>${esc(p.name)}</b><small>${esc(p.ask)}</small>${p.url?`<a class="btn" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer" data-portal="${i}">${icon('link',15)} Ouvrir le portail</a>`:''}<button type="button" class="btn" data-fallback="${i}">${p.url?'Le portail ne répond pas':'Préparer la visite au guichet'}</button></div>`).join('')}<p class="ls-note">Aucune connexion informatique n’existe avec ces services. Leur disponibilité n’est donc pas mesurée ici. Chaque ouverture du portail est notée dans Courriers et démarches.</p>`)}
        <div class="lpi-bar">${register('courriers','Consultations notées')}${register('verifications','Vérifications officielles')}${register('connecteurs','Services externes')}</div>`,
      {measure,fallback:i=>fallback(ctx,links[+i])},root=>root.querySelectorAll('[data-portal]').forEach(a=>a.addEventListener('click',()=>logVisit(links[+a.dataset.portal].name,a.href)))]
    },
    lecture(){
      const r=m.read,d=r?.info
      return [`<section class="ls-panel"><header><h2>Lire un QR ou un PDF</h2><small>Rien ne quitte l’appareil</small></header><div class="ls-exports"><label class="btn primary lx-file">${icon('camera',16)} Photographier un QR<input type="file" accept="image/*" capture="environment" data-doc></label><label class="btn lx-file">Choisir une image ou un PDF<input type="file" accept="image/*,application/pdf" data-doc></label></div><p role="status" data-status>${esc(m.status||'')}</p></section>
        ${r?`<section class="ls-panel"><header><h2>${esc(r.nom)}</h2><small>${esc(r.kind)}</small></header><p class="ls-warn">Ce contenu est seulement lu. Il ne prouve pas que le document est authentique : comparez-le avec le registre du service émetteur.</p>${r.ocr!==undefined?`<p class="ls-note">Texte lu sur l’image, lisibilité ${r.ocr} %. Relisez chaque numéro sur l’original.${r.nature?' Nature proposée : '+esc(r.nature)+'.':''}</p>`:''}
          ${r.codes.length?r.codes.map((c,i)=>`<h3>QR ${i+1} · ${esc(c.nature)}</h3><dl class="pv-text">${c.champs.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}<div><dt>Contenu exact</dt><dd>${esc(c.brut)}</dd></div></dl>${c.hote?`<p>${c.official?'Le nom du site se termine par .gouv.ci. Vérifiez-le quand même avant de saisir une information.':'Ce site n’est pas en .gouv.ci. Demandez au service émetteur s’il l’utilise vraiment.'}</p><div class="ls-exports"><button type="button" class="btn" data-copy="${i}">Copier l’adresse</button></div>`:''}`).join(''):'<p>Aucun QR lisible.</p>'}
          ${r.facts?`<h3>Fichier PDF</h3><dl class="pv-text">${r.facts.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`:''}${r.spots?.length?`<h3>Mentions repérées dans le texte</h3><dl class="pv-text">${r.spots.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`:''}${r.text?`<details class="lt-help"><summary>Texte complet</summary><p class="pc-raw">${esc(r.text)}</p></details>`:r.facts?'<p>Aucun texte lisible dans ce PDF. '+esc(r.ocrFail||'')+'</p>':''}
          <p class="ls-note">Empreinte SHA-256 : <code>${esc(r.sha)}</code></p>${can('pieces','write')?'<div class="ls-exports"><button type="button" class="btn primary" data-piece>Ajouter aux pièces</button></div>':''}</section>`:''}`,
      {copy:i=>navigator.clipboard.writeText(r.codes[+i].brut).then(()=>toast('Adresse copiée'),()=>toast('Copie refusée par le navigateur.','error')),piece:()=>create('pieces',{nom:r.nom.slice(0,200),numero:r.spots?.find(s=>/titre/.test(s[0]))?.[1]?.slice(0,200),controle:'À contrôler',note:('Lu le '+fmtDate(today())+'. Empreinte SHA-256 : '+r.sha+(r.codes[0]?'\nQR : '+r.codes[0].brut:'')).slice(0,7900)})},
      root=>root.querySelectorAll('[data-doc]').forEach(i=>i.onchange=()=>readFile(i.files[0]))]
    },
    exports(ctx){
      const list=ctx.rows('formats').filter(f=>f.registre!=='beneficiaires')
      return [`<div class="lpi-bar">${can('formats','write')?plus('new','Ajouter un format',true):''}${register('formats','Registre')}</div>${list.length?`<div class="lpi-list">${list.map(f=>{let n='',bad='';try{const r=acts.exportRows(ctx,f);n=accord(r.length-1,'ligne(s)')+', '+accord(r[0].length,'colonne(s)')}catch(e){bad=e.message}return `<article class="ls-panel"><div><h2>${esc(f.nom)}</h2><p>${esc(landSheets.sheets[f.registre]?.title||f.registre)}</p><small>${esc(bad||n)}</small></div>${tag(bad?'danger':'ok',bad?'À corriger':'Prêt')}<div class="lpi-act"><button type="button" class="btn" data-edit="formats:${f.id}">Modifier</button>${bad||!canExport()?'':`<button type="button" class="btn primary" data-csv="${f.id}">Télécharger le CSV</button>`}</div></article>`}).join('')}</div>`:none('Aucun format. Recopiez les colonnes demandées par le cahier des charges du programme.')}
        <p class="ls-note">Aucun format de bailleur n’est fourni : chaque programme publie le sien. Écrivez une colonne par ligne, par exemple « demandeur ; Applicant ».</p>`,
      {new:()=>create('formats',{registre:'ruraux',colonnes:'reference ; Référence\nvillage ; Village\ndemandeur ; Demandeur\nsurface ; Surface (ha)\netape ; Étape',separateur:'Point-virgule',dates:'JJ/MM/AAAA'}),
        csv(id){const f=list.find(x=>x.id===+id);if(!can(f.registre))return toast('Registre non accessible à votre rôle.','error');const name=(s,v)=>s==='contacts'?person(v)?.name||'':s==='developments'?state.developments.find(d=>d.id===v)?.name||'':s==='lots'?String(state.lots.find(l=>l.id===v)?.number??''):label(s,ctx.rows(s).find(r=>r.id===v)),sep={'Virgule':',','Tabulation':'\t'}[f.separateur]||';'
          landGrid.download(plain(f.nom).replace(/[^a-z0-9]+/g,'-').slice(0,60)+'-'+today()+'.csv','\ufeff'+acts.exportRows(ctx,f,name).map(r=>r.map(v=>sep===';'?landGrid.safe(typeof v==='number'?String(v).replace('.',','):v):'"'+String(typeof v==='string'&&/^[=+\-@\t\r]/.test(v)?"'"+v:v).replace(/"/g,'""')+'"').join(sep)).join('\r\n'));toast('Fichier créé')}}]
    }
  }
  function logVisit(name,url,ref=''){
    if(!can('courriers','write'))return
    put('courriers',{objet:'Consultation du portail '+name,sens:'Consultation',destinataire:name,date:today(),reference:String(ref).slice(0,200),resultat:'Portail ouvert à '+nowTime()+' : '+new URL(url).host+'. Résultat à consigner.'})
  }
  function fallback(ctx,p){
    const steps=[...(p.url?['Vérifiez votre connexion puis réessayez dans quelques minutes.','Notez l’heure et le message affiché.']:[]),'Préparez la référence, une copie du titre et la procuration si vous agissez pour un client.','Demandez la vérification au guichet et gardez le récépissé.','Consignez le résultat dans Contrôle cadastral. Sans réponse, le terrain reste « À vérifier ».']
    const box=modal(p.name,`<ol class="pc-guide">${steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol><div class="g-actions">${p.url&&can('courriers','write')?'<button type="button" class="btn" data-fail>Noter la panne</button>':''}<button type="button" class="btn primary" data-letter>Préparer la demande écrite</button></div>`,520)
    box.querySelector('[data-letter]').onclick=()=>{closeModal();m.tab='courriers';m.model=acts.letters(ctx).find(l=>l.usage==='Demande d’état foncier')?.titre||'';render()}
    const f=box.querySelector('[data-fail]');if(f)f.onclick=()=>{put('courriers',{objet:'Portail '+p.name+' indisponible',sens:'Consultation',destinataire:p.name,date:today(),resultat:'Constaté à '+nowTime()+'. Vérification à refaire ou demande au guichet.'});closeModal();toast('Panne notée');follow()}
  }
  async function measure(){
    if(m.busy)return;m.busy=true;render();const user=sessionUser?.id
    // Le fond de carte est demandé par le navigateur : une seule image du monde entier, sans position.
    const tile=new Promise(done=>{const t=performance.now(),i=new Image(),end=etat=>{clearTimeout(limit);done({key:'tuiles',nom:'Fond de carte OpenStreetMap',usage:'Carte foncière',hote:'tile.openstreetmap.org',etat,ms:Math.round(performance.now()-t)})},limit=setTimeout(()=>end('Ne répond pas'),8000);i.referrerPolicy='strict-origin-when-cross-origin';i.onload=()=>end('Répond');i.onerror=()=>end('Ne répond pas');i.src='https://tile.openstreetmap.org/0/0/0.png'})
    try{const [h,t]=await Promise.all([api('land-health'),tile]);if(sessionUser?.id===user){m.health=h;m.tiles=t}}catch(e){toast(e.message,'error')}
    m.busy=false;if(page==='foncier-procedures'&&m.tab==='sources')render()
  }
  // --- Lecture locale -------------------------------------------------------------------------------------------------
  let engine=null
  const qr=()=>engine||=new Promise((ok,no)=>{if(globalThis.jsQR)return ok(globalThis.jsQR);const s=document.createElement('script');s.src='/jsqr.js';s.onload=()=>ok(globalThis.jsQR);s.onerror=()=>{engine=null;no(Error('Lecteur de QR non chargé. Vérifiez la connexion.'))};document.head.append(s)})
  // Plusieurs tailles, puis chaque quart de l’image : un petit QR en bas de page reste lisible.
  async function codes(source,w,h){
    const read=await qr(),found=new Set(),c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true})
    const look=(sx,sy,sw,sh,side)=>{const k=Math.min(1.6,side/Math.max(sw,sh));c.width=Math.max(1,Math.round(sw*k));c.height=Math.max(1,Math.round(sh*k));x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(source,sx,sy,sw,sh,0,0,c.width,c.height);const hit=read(x.getImageData(0,0,c.width,c.height).data,c.width,c.height);if(hit?.data)found.add(hit.data)}
    for(const side of [900,1500])if(!found.size)look(0,0,w,h,side)
    for(const fx of [0,.4])for(const fy of [0,.4])look(w*fx,h*fy,w*.6,h*.6,1000)
    return [...found]
  }
  async function readFile(file){
    if(!file)return
    const say=t=>{m.status=t;const s=document.querySelector('[data-status]');if(s)s.textContent=t},turn=m.turn=(m.turn||0)+1
    try{
      if(file.size>25*1024*1024)throw Error('Fichier trop lourd : 25 Mo au maximum.')
      say('Lecture en cours…');const bytes=new Uint8Array(await file.arrayBuffer()),sha=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join(''),out={nom:file.name,sha,codes:[]}
      if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
        const signed=/\/ByteRange\s*\[/.test(new TextDecoder('latin1').decode(bytes)),pdf=await import('/geo-pdf/pdf.min.mjs');pdf.GlobalWorkerOptions.workerSrc='/geo-pdf/pdf.worker.min.mjs'
        const task=pdf.getDocument({data:bytes,isEvalSupported:false,useWasm:false,useWorkerFetch:false,enableXfa:false,maxImageSize:16000000})
        try{
          const doc=await task.promise,info=(await doc.getMetadata().catch(()=>({}))).info||{},stamp=v=>{const x=/^D:(\d{4})(\d\d)(\d\d)/.exec(v||'');return x?x[3]+'/'+x[2]+'/'+x[1]:''},found=new Set(),lines=[]
          for(let n=1;n<=Math.min(doc.numPages,6);n++){say('Page '+n+' sur '+Math.min(doc.numPages,6));const p=await doc.getPage(n);lines.push((await p.getTextContent()).items.map(i=>i.str+(i.hasEOL?'\n':' ')).join(''))
            const v0=p.getViewport({scale:1}),v=p.getViewport({scale:Math.min(4,2000/Math.max(v0.width,v0.height))}),c=document.createElement('canvas');c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);await p.render({canvasContext:c.getContext('2d',{alpha:false}),viewport:v,background:'#fff',annotationMode:pdf.AnnotationMode.DISABLE}).promise;for(const t of await codes(c,c.width,c.height))found.add(t)}
          out.kind='PDF';out.codes=[...found];out.text=lines.join('\n').replace(/[ \t]+/g,' ').trim().slice(0,20000);out.spots=acts.spot(out.text)
          out.facts=[['Pages lues',Math.min(doc.numPages,6)+' sur '+doc.numPages],['Titre inscrit',info.Title],['Auteur inscrit',info.Author],['Logiciel',info.Producer],['Créé le',stamp(info.CreationDate)],['Modifié le',stamp(info.ModDate)],['Signature numérique',signed?'Présente dans le fichier, non vérifiée ici':'Aucune trouvée']].filter(f=>f[1])
        }finally{await task.destroy()}
      }else{
        if(!/^image\//.test(file.type))throw Error('Choisissez une image ou un PDF.')
        const url=URL.createObjectURL(file),img=new Image();try{img.src=url;try{await img.decode()}catch{throw Error('Image illisible.')}out.kind='Image';out.codes=await codes(img,img.naturalWidth,img.naturalHeight)}finally{URL.revokeObjectURL(url)}
      }
      // Sans QR ni texte, le lecteur de texte local prend le relais sans autre geste.
      if(!out.codes.length&&!out.text?.trim()){
        say('Aucun QR. Lecture du texte en cours…')
        try{
          const {canvas}=await landLens.raster(file,1,2200),[r]=await LogisScan.recognize([canvas],say),text=(r?.text||'').trim()
          if(text.replace(/[^\p{L}\d]/gu,'').length>=12)Object.assign(out,{text,ocr:Math.round(r.confidence*100),spots:acts.spot(text),nature:landVision.classify(text).type})
        }catch(e){out.ocrFail=e.message}
        if(!out.text&&out.kind==='Image')throw Error(out.ocrFail||'Aucun QR et aucun texte lisibles. Rapprochez-vous et évitez les reflets.')
      }
      if(turn!==m.turn)return
      out.codes=out.codes.map(acts.describe);m.read=out;m.status=''
    }catch(e){if(turn!==m.turn)return;m.read=null;m.status=e.name==='PasswordException'?'Ce PDF est protégé par un mot de passe.':/PDF/.test(e.name||'')?'PDF illisible ou endommagé.':e.message}
    if(page==='foncier-procedures'&&m.tab==='lecture')render()
  }
  landPilot.add({'foncier-procedures':render})
  globalThis.landProcedures={tab(k){m.tab=k;go('foncier-procedures')},visit:logVisit,required,reset(){m=first()}}
})()
