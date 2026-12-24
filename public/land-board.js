// Direction · présentation plein écran, zones d’activité, prospects, tournée commerciale et offres aux marchés.
;(()=>{
  const {mount,none,register,tag,can,create,follow}=landPilot.kit,S=landStudio
  const nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d}),fcfa=v=>nf(v)+' FCFA'
  const short=n=>Math.abs(n)>=1e9?nf(n/1e9,1)+' Md':Math.abs(n)>=1e6?nf(n/1e6,1)+' M':nf(n)
  const TABS=[['presentation','Présentation'],['zones','Zones d’activité'],['prospects','Prospects'],['tournee','Tournée'],['offre','Offre à un marché']]
  const first=()=>({tab:'presentation',slide:0,team:null,visits:null,start:null,offer:{weeks:'8',tva:'18',prestation:'Bornage',lines:[{}],team:[],gear:[]}})
  let m=first(),owner=null
  const money=()=>can('factures')&&can('reglements'),options=(list,on)=>list.map(([v,n])=>`<option value="${esc(v)}" ${String(v)===String(on??'')?'selected':''}>${esc(n)}</option>`).join('')
  const number=v=>{const n=Number(String(v??'').replace(/[\s\u00a0\u202f]/g,'').replace(',','.'));return Number.isFinite(n)?n:NaN}
  const table=(head,rows,right=[])=>`<div class="ls-scroll" tabindex="0"><table class="ld-table"><thead><tr>${head.map((h,i)=>`<th${right.includes(i)?' class="n"':''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map((v,i)=>`<td${right.includes(i)?' class="n"':''}>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`

  // --- 1 · Présentation --------------------------------------------------------------------------------------
  function slides(){
    const ctx=landGrid.ctx(),f=S.figures(ctx,today()),z=S.zones(ctx,today()),year=today().slice(0,4),big=(v,n,d='')=>`<div><strong>${v}</strong><span>${n}</span>${d?`<small>${d}</small>`:''}</div>`
    const bars=(list,unit)=>{const top=Math.max(1,...list.map(x=>x[1]));return `<div class="lb-bars">${list.map(([n,v,t])=>`<div><span>${esc(n)}</span><i><b style="width:${(v/top*100).toFixed(1)}%"></b></i><strong>${t??nf(v)+(unit||'')}</strong></div>`).join('')}</div>`}
    const steps=f.steps.filter(x=>x[1]),areas=z.list.filter(x=>x.dossiers||x.honoraires>0).slice(0,7)
    return [
      ['L’activité en '+year,`<div class="lb-big">${big(nf(f.open),'dossiers en cours')}${big(nf(f.won),'dossiers obtenus',year)}${big(nf(f.rate)+' %','de dossiers en retard',accord(f.late,'dossier(s)'))}${big(nf(f.missions),'missions dans les 7 jours')}</div>`],
      ...(money()?[['Les finances en '+year,`<div class="lb-big">${big(short(f.cash),'FCFA encaissés')}${big(short(z.total),'FCFA d’honoraires facturés')}${big(short(f.due),'FCFA à recouvrer','toutes années')}</div>`]]:[]),
      ['Où en sont les dossiers',steps.length?bars(steps):'<p>Aucun dossier en cours.</p>'],
      ['Où travaille le cabinet',areas.length?bars(areas.map(x=>money()?[x.commune,Math.max(0,x.honoraires),short(x.honoraires)+' FCFA']:[x.commune,x.dossiers])):'<p>Aucune activité cette année.</p>'],
      ['À surveiller',`<div class="lb-big">${big(nf(f.litiges),'terrains en litige')}${big(f.note===null?'—':nf(f.note,1)+' / 10','satisfaction',accord(f.notes,'avis',false))}${big(nf(z.list.filter(x=>x.avis==='En recul').length),'communes en recul','sur la même période')}</div>`]]
  }
  function show(){
    const list=slides(),box=document.createElement('div');box.className='lb-show';box.tabIndex=-1;box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','Présentation')
    const before=document.activeElement
    const paint=()=>{const [title,html]=list[m.slide];box.innerHTML=`<header><span>${esc(state.agency[0].name)}</span><span>${fmtDate(today())}</span></header><div class="lb-stage" aria-live="polite"><h1>${esc(title)}</h1>${html}</div><footer><button type="button" data-go="-1" ${m.slide?'':'disabled'}>Précédent</button><span>${m.slide+1} / ${list.length}</span><button type="button" data-go="1" ${m.slide<list.length-1?'':'disabled'}>Suivant</button><button type="button" data-close>Fermer</button></footer>`}
    const move=n=>{m.slide=Math.min(list.length-1,Math.max(0,m.slide+n));paint();(box.querySelector(`[data-go="${n}"]:not(:disabled)`)||box.querySelector('[data-close]')).focus()}
    const user=sessionUser,watch=setInterval(()=>{if(user!==sessionUser)close()},500)
    const close=()=>{clearInterval(watch);document.removeEventListener('keydown',keys,true);document.removeEventListener('fullscreenchange',left);if(document.fullscreenElement===box)document.exitFullscreen().catch(()=>{});box.remove();if(before?.isConnected)before.focus()}
    const left=()=>{if(!document.fullscreenElement)close()}
    const keys=e=>{
      if(['ArrowRight','PageDown'].includes(e.key)){e.preventDefault();move(1)}else if(['ArrowLeft','PageUp'].includes(e.key)){e.preventDefault();move(-1)}else if(e.key==='Escape'){e.preventDefault();close()}
      else if(e.key==='Tab'){const b=[...box.querySelectorAll('button:not(:disabled)')],i=b.indexOf(document.activeElement);e.preventDefault();b[(i+(e.shiftKey?-1:1)+b.length)%b.length].focus()}
    }
    box.onclick=e=>{const b=e.target.closest('button');if(b?.dataset.go)move(+b.dataset.go);else if(b)close()}
    m.slide=0;paint();document.body.append(box);box.querySelector('[data-go="1"]').focus();document.addEventListener('keydown',keys,true)
    box.requestFullscreen?.().then(()=>document.addEventListener('fullscreenchange',left)).catch(()=>{})
  }
  const presentation=()=>`<section class="ls-panel"><p>Les chiffres clés en grand, sans nom de client, pour une réunion ou un conseil d’administration.</p><div class="ls-exports"><button type="button" class="btn primary" data-show>Lancer la présentation</button></div><p class="ls-note">Flèches du clavier pour avancer, Échap pour fermer.</p></section><div class="lb-thumbs">${slides().map(([t,h])=>`<section class="ls-panel"><h2>${esc(t)}</h2>${h}</section>`).join('')}</div>`

  // --- 2 · Zones -----------------------------------------------------------------------------------------------
  function zonesTab(){
    const z=S.zones(landGrid.ctx(),today()),tone={'En croissance':'ok','En recul':'danger','Demande à saisir':'info',Stable:''},cash=money()
    if(!z.list.length)return none('Aucun dossier ni demande. Les zones apparaissent dès que la commune est renseignée.')
    return `<section class="ls-panel"><header><h2>Communes</h2><small>Depuis le ${fmtDate(z.from)}, comparé à la même période de ${z.old[0].slice(0,4)}</small></header>
      ${table(['Commune','Dossiers','L’an dernier','Évolution',...(cash?['Honoraires HT','Part du cabinet']:[]),'Demandes ouvertes','Lecture'],z.list.map(x=>[esc(x.commune),nf(x.dossiers),nf(x.avant),x.tendance===null?'—':(x.tendance>0?'+':'')+nf(x.tendance)+' %',...(cash?[fcfa(x.honoraires),nf(x.part)+' %']:[]),nf(x.demandes),tag(tone[x.avis],x.avis)]),cash?[1,2,3,4,5,6]:[1,2,3,4])}
      <p class="ls-note">Une évolution s’affiche à partir de trois dossiers l’an dernier. La part est celle de l’activité de votre cabinet : les ventes des confrères ne sont pas connues, ce n’est donc pas une part de marché.</p></section>`
  }

  // --- 3 · Prospects ---------------------------------------------------------------------------------------------
  function prospects(){
    const ctx=landGrid.ctx(),people=ctx.rows('personnel').filter(p=>p.actif),open=ctx.rows('attentes').filter(a=>!['Satisfaite','Abandonnée'].includes(a.etat)),free=open.filter(a=>!a.agent),write=can('attentes','write')
    if(!m.team)m.team=people.filter(p=>p.fonction==='Chargé d’affaires').map(p=>p.id)
    m.team=m.team.filter(id=>people.some(p=>p.id===id))
    let plan=[];if(free.length&&m.team.length)plan=S.assign(ctx,m.team)
    return `<div class="lpi-bar">${register('attentes','Demandes de terrain')}</div><div class="ls-cols"><section class="ls-panel"><header><h2>Demandes sans responsable</h2><small>${free.length}</small></header>
      ${plan.length?table(['Demandeur','Commune','Proposé à'],plan.slice(0,100).map(p=>[esc(p.demandeur),esc(p.commune||'—'),esc(p.nom)+(p.proche?' '+tag('ok','Zone connue'):'')])):none(free.length?'Choisissez au moins une personne.':'Toutes les demandes ouvertes ont un responsable.')}
      ${plan.length&&write?`<div class="ls-exports"><button type="button" class="btn primary" data-assign>Attribuer ${accord(plan.length,'demande(s)')}</button></div>`:''}<p class="ls-note">La personne la moins chargée passe d’abord. À charge égale, celle dont l’agence ou les compétences citent la commune.</p></section>
      <section class="ls-panel"><header><h2>Équipe commerciale</h2></header>${people.length?people.map(p=>`<label class="lx-check"><input type="checkbox" data-person="${p.id}" ${m.team.includes(p.id)?'checked':''}> <span>${esc(p.nom)} <small>${esc(p.fonction||'')} · ${accord(open.filter(a=>a.agent===p.id).length,'demande(s) en cours')}</small></span></label>`).join(''):none('Aucune personne active dans le registre Équipe.')}</section></div>`
  }
  function assign(){
    try{const plan=S.assign(landGrid.ctx(),m.team);for(const p of plan)landGrid.set('attentes',p.id,{agent:p.agent});toast(accord(plan.length,'demande(s) attribuée(s)'));follow()}catch(e){toast(e.message,'error')}
  }

  // --- 4 · Tournée -------------------------------------------------------------------------------------------------
  // Un client sans adresse GPS est placé sur son premier terrain localisé.
  function places(){
    const ctx=landGrid.ctx(),people=new Map(state.contacts.map(c=>[c.id,c.name])),out=new Map()
    for(const r of ctx.rows('parcelles')){const s=landGeo.shape(r);if(!s||!r.proprietaire||out.has(r.proprietaire)||!people.has(r.proprietaire))continue;const [lon,lat]=landGeo.lonlat(s.closed?landCore.centroid(s.pts):s.at);out.set(r.proprietaire,{id:r.proprietaire,nom:people.get(r.proprietaire),lieu:r.designation,commune:r.commune||'',lat,lon})}
    // Identifiant négatif : une demande n’est pas une fiche client.
    if(landPilot.kit.can('attentes'))for(const a of ctx.rows('attentes'))if(Number.isFinite(a.lat)&&Number.isFinite(a.lon)&&!['Satisfaite','Abandonnée'].includes(a.etat))out.set('a'+a.id,{id:-a.id,nom:a.demandeur,lieu:'Demande de terrain',commune:a.commune||'',lat:a.lat,lon:a.lon,prospect:true})
    return [...out.values()].sort((a,b)=>a.nom.localeCompare(b.nom,'fr'))
  }
  function map(points,path){
    const W=640,H=360,xs=points.map(p=>p.lon),ys=points.map(p=>p.lat),x0=Math.min(...xs),y0=Math.min(...ys),c=Math.cos(ys[0]*Math.PI/180),k=Math.min((W-120)/((Math.max(...xs)-x0)*c||1e-3),(H-90)/(Math.max(...ys)-y0||1e-3))
    const w=(Math.max(...xs)-x0)*c*k,h=(Math.max(...ys)-y0)*k,at=p=>[(W-w)/2+(p.lon-x0)*c*k,(H+h)/2-(p.lat-y0)*k]
    return `<svg class="ls-sketch lb-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Carte des clients et prospects">${path.length>1?`<path d="M${path.map(p=>at(p).map(n=>n.toFixed(1)).join(' ')).join('L')}"/>`:''}${points.map(p=>{const [x,y]=at(p),n=path.indexOf(p);return `<g><title>${esc(p.nom||'Départ')}</title>${p.prospect&&n<0?`<rect x="${(x-5).toFixed(1)}" y="${(y-5).toFixed(1)}" width="10" height="10"/>`:`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${n<0?5:11}" class="${n<0?'off':''}"/>`}${n<0?'':`<text x="${x.toFixed(1)}" y="${(y+4).toFixed(1)}">${p.nom?path.filter(q=>q.nom).indexOf(p)+1:'D'}</text>`}</g>`}).join('')}</svg>`
  }
  function tournee(){
    const list=places();if(!list.length)return none('Aucune position. Renseignez le propriétaire et la position des parcelles, ou les coordonnées d’une demande de terrain.')
    if(!m.visits)m.visits=[]
    m.visits=m.visits.filter(id=>list.some(p=>p.id===id))
    const chosen=list.filter(p=>m.visits.includes(p.id)),r=chosen.length?S.tour(chosen,m.start):{points:[],length:0},path=[...(m.start?[m.start]:[]),...r.points]
    // Google Maps accepte neuf étapes entre le départ et l’arrivée.
    const link=r.points.length&&r.points.length<=10?'https://www.google.com/maps/dir/?api=1'+(m.start?'&origin='+m.start.lat+','+m.start.lon:'')+'&destination='+r.points.at(-1).lat.toFixed(6)+','+r.points.at(-1).lon.toFixed(6)+(r.points.length>1?'&waypoints='+r.points.slice(0,-1).map(p=>p.lat.toFixed(6)+','+p.lon.toFixed(6)).join('%7C'):''):''
    return `<div class="ls-cols"><section class="ls-panel"><header><h2>Carte des clients et prospects</h2><small>${accord(list.filter(p=>!p.prospect).length,'client(s)')}, ${accord(list.filter(p=>p.prospect).length,'prospect(s)')}</small></header>${map([...(m.start?[m.start]:[]),...list],path)}
      ${r.points.length?`<ol class="lb-tour">${r.points.map(p=>`<li><b>${esc(p.nom)}</b><small>${esc([p.lieu,p.commune].filter(Boolean).join(' · '))}</small></li>`).join('')}</ol><p>Trajet à vol d’oiseau : <strong>${nf(r.length/1000,1)} km</strong></p>`:'<p class="ls-none">Cochez les clients à visiter.</p>'}
      <div class="ls-exports"><button type="button" class="btn" data-start>${m.start?'Retirer mon point de départ':'Partir de ma position'}</button>${link?`<a class="btn primary" target="_blank" rel="noopener noreferrer" href="${esc(link)}">Ouvrir l’itinéraire</a>`:''}</div><p class="ls-note">Rond : terrain d’un client, pas son domicile. Carré bleu : coordonnées saisies sur une demande de terrain. ${r.points.length>10?'L’itinéraire Google Maps accepte dix visites au plus : réduisez la sélection. ':''}Google reçoit les positions seulement si vous ouvrez l’itinéraire.</p></section>
      <section class="ls-panel"><header><h2>Personnes à visiter</h2></header><div class="lx-picks">${list.map(p=>`<label><input type="checkbox" data-visit="${p.id}" ${m.visits.includes(p.id)?'checked':''}> <span>${esc(p.nom)} <small>${esc([p.prospect?'Prospect':'',p.commune].filter(Boolean).join(' · '))}</small></span></label>`).join('')}</div></section></div>`
  }
  function start(){
    if(m.start){m.start=null;return render()}
    if(!navigator.geolocation)return toast('Géolocalisation indisponible sur cet appareil.','error')
    navigator.geolocation.getCurrentPosition(p=>{m.start={lat:+p.coords.latitude.toFixed(6),lon:+p.coords.longitude.toFixed(6)};if(page==='foncier-direction')render()},()=>toast('Position refusée ou introuvable.','error'),{enableHighAccuracy:true,timeout:12000})
  }

  // --- 5 · Offre ------------------------------------------------------------------------------------------------------
  const built=()=>{const o=m.offer;return S.offer(landGrid.ctx(),{lines:o.lines.filter(l=>+l.tarif).map(l=>{const q={tarif:+l.tarif};for(const k of ['m2','lots','bornes','km']){const v=String(l[k]??'').trim()?number(l[k]):0;if(!(v>=0))throw Error('Quantité invalide.');q[k]=v}return q}),team:o.team,gear:o.gear,weeks:number(o.weeks),tva:number(o.tva),prestation:o.prestation})}
  function offre(){
    const ctx=landGrid.ctx(),o=m.offer,tarifs=ctx.rows('tarifs').filter(t=>t.actif),deals=ctx.rows('marches').filter(x=>['Repéré','En préparation'].includes(x.etat||'Repéré'))
    if(!money())return none('Une offre contient des prix : elle est réservée aux comptes qui voient les finances.')
    if(!tarifs.length)return `<div class="lpi-bar">${register('tarifs','Grille tarifaire')}</div>`+none('Ajoutez d’abord vos prix à la grille tarifaire.')
    let sum='';try{const b=built();sum=`<strong>${fcfa(b.total)}</strong> TTC, dont ${fcfa(b.tax)} de TVA`}catch(e){sum=esc(e.message)}
    return `<section class="ls-panel"><form data-offer class="ls-fields"><label class="wide">Appel d’offres<select name="marche">${options([['','Offre libre'],...deals.map(d=>[d.id,d.objet])],o.marche)}</select></label><label>Objet<input name="objet" maxlength="200" value="${esc(o.objet||'')}"></label><label>Destinataire<input name="maitre" maxlength="200" value="${esc(o.maitre||'')}"></label>
      <label>Démarche<select name="prestation">${options(S.methods.map(x=>[x,x]),o.prestation)}</select></label><label>Durée (semaines)<input name="weeks" inputmode="numeric" value="${esc(o.weeks)}"></label><label>TVA (%)<input name="tva" inputmode="decimal" value="${esc(o.tva)}"></label><label class="wide">Compréhension du besoin<textarea name="besoin" rows="3" maxlength="4000">${esc(o.besoin||'')}</textarea></label></form>
      <h2>Prix</h2>${o.lines.map((l,i)=>`<div class="lb-line"><label>Prestation<select data-line="${i}:tarif">${options([['','Choisir…'],...tarifs.map(t=>[t.id,t.prestation+(t.zone&&t.zone!=='Toutes'?' · '+t.zone:'')])],l.tarif)}</select></label>${[['m2','Surface (m²)'],['lots','Lots'],['bornes','Bornes'],['km','Km']].map(([k,n])=>`<label>${n}<input data-line="${i}:${k}" inputmode="decimal" value="${esc(l[k]||'')}"></label>`).join('')}<button type="button" class="btn" data-unline="${i}">Retirer</button></div>`).join('')}
      <div class="ls-exports"><button type="button" class="btn" data-addline>Ajouter une prestation</button></div><p role="status" data-sum>${sum}</p>
      <div class="ls-cols"><fieldset class="lx-picks"><legend>Équipe proposée</legend>${ctx.rows('personnel').filter(p=>p.actif).map(p=>`<label><input type="checkbox" data-team="${p.id}" ${o.team.includes(p.id)?'checked':''}> ${esc(p.nom+(p.fonction?' · '+p.fonction:''))}</label>`).join('')||'<p>Aucune personne active.</p>'}</fieldset>
      <fieldset class="lx-picks"><legend>Moyens proposés</legend>${ctx.rows('materiel').filter(x=>!['En panne','Perdu'].includes(x.etat)).map(x=>`<label><input type="checkbox" data-gear="${x.id}" ${o.gear.includes(x.id)?'checked':''}> ${esc(x.nom)}</label>`).join('')||'<p>Aucun matériel disponible.</p>'}</fieldset></div>
      ${canExport()?`<div class="ls-exports"><button type="button" class="btn primary" data-print>${icon('print',16)} Imprimer l’offre</button></div>`:''}<p class="ls-note">Trame à adapter au cahier des charges et aux formulaires du maître d’ouvrage. Les pièces administratives, la caution et les signatures restent à joindre.</p></section>`
  }
  function print(){
    let b;try{b=built();if(!m.offer.objet?.trim())throw Error('Indiquez l’objet de l’offre.')}catch(e){return toast(e.message,'error')}
    const o=m.offer,a=state.agency[0],td='style="border-bottom:1px solid #dde5e2;padding:4px;text-align:left"',grid=(h,rows)=>`<table><thead><tr>${h.map(x=>`<th ${td}>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td ${td}>${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    printSheet('Offre · '+o.objet,`<header><strong>${esc(a.name)}</strong><br><small>${esc([a.address,a.phone].filter(Boolean).join(' · '))}</small></header><h1>${esc(o.objet)}</h1>${o.maitre?`<p>À l’attention de ${esc(o.maitre)}</p>`:''}<p>${fmtDate(today())}</p>
      <h2>1. Offre technique</h2><h3>Compréhension du besoin</h3>${o.besoin?.trim()?esc(o.besoin).split('\n').map(l=>`<p>${l}</p>`).join(''):'<p style="color:#a00">À compléter</p>'}<h3>Démarche et planning</h3>${grid(['Étape','Semaines'],b.planning.map(p=>[esc(p.etape),p.debut===p.fin?p.debut:p.debut+' à '+p.fin]))}
      <h3>Équipe</h3>${b.equipe.length?grid(['Nom','Fonction','Compétences'],b.equipe.map(p=>[esc(p.nom),esc(p.fonction||''),esc(p.competences||'')])):'<p style="color:#a00">À compléter</p>'}<h3>Moyens</h3>${b.moyens.length?grid(['Matériel','Marque','Étalonnage'],b.moyens.map(x=>[esc(x.nom),esc(x.marque||''),x.etalonnage?fmtDate(x.etalonnage):'À préciser'])):'<p style="color:#a00">À compléter</p>'}
      <h3>Références du cabinet</h3>${b.refs.length?grid(['Procédure','Dossiers aboutis','Communes'],b.refs.map(r=>[esc(r.procedure),r.nombre,esc(r.communes.join(', '))])):'<p style="color:#a00">À compléter</p>'}
      <div style="break-before:page"><h2>2. Offre financière</h2>${grid(['Prestation','Détail','Montant HT'],b.priced.map(l=>[esc(l.nom),esc(l.detail),fcfa(l.ht)]))}<p>Total HT : ${fcfa(b.ht)}<br>TVA ${esc(o.tva)} % : ${fcfa(b.tax)}<br><strong>Total TTC : ${fcfa(b.total)}</strong></p><p>Délai d’exécution : ${esc(o.weeks)} semaine(s).</p><p style="margin-top:36px">Signature et cachet</p></div>`,{kind:'Offre'})
  }

  function render(){
    if(owner!==sessionUser){owner=sessionUser;m={...first(),tab:m.tab}}
    const root=mount(`<div class="ls-tabs" role="tablist" aria-label="Direction et développement">${TABS.map(([k,n])=>`<button type="button" role="tab" data-board="${k}" aria-selected="${k===m.tab}">${n}</button>`).join('')}</div><div class="lb">${{presentation,zones:zonesTab,prospects,tournee,offre}[m.tab]()}</div>`,{
      board:k=>{m.tab=k;render()},show,assign,start,print,addline:()=>{if(m.offer.lines.length<20)m.offer.lines.push({});render()},unline:i=>{m.offer.lines.splice(+i,1);if(!m.offer.lines.length)m.offer.lines.push({});render()}})
    const total=()=>{const s=root.querySelector('[data-sum]');if(s)try{const b=built();s.innerHTML=`<strong>${fcfa(b.total)}</strong> TTC, dont ${fcfa(b.tax)} de TVA`}catch(e){s.textContent=e.message}}
    const flip=(list,id,on)=>on?[...new Set([...list,id])]:list.filter(x=>x!==id)
    root.oninput=e=>{
      const t=e.target,d=t.dataset
      if(d.line){const [i,k]=d.line.split(':');m.offer.lines[i][k]=t.value;return total()}
      if(d.team){m.offer.team=flip(m.offer.team,+d.team,t.checked);return}
      if(d.gear){m.offer.gear=flip(m.offer.gear,+d.gear,t.checked);return}
      if(d.person){m.team=flip(m.team,+d.person,t.checked);return render()}
      if(d.visit){if(t.checked&&m.visits.length>=60){t.checked=false;return toast('60 visites au maximum.','error')}m.visits=flip(m.visits,+d.visit,t.checked);const y=root.querySelector('.lx-picks').scrollTop;render();const box=document.querySelector('.lpi .lx-picks');box.scrollTop=y;box.querySelector(`[data-visit="${d.visit}"]`).focus({preventScroll:true});return}
      if(t.closest('[data-offer]')){m.offer[t.name]=t.value;if(t.name==='marche'){const x=landGrid.ctx().rows('marches').find(r=>r.id===+t.value);if(x)Object.assign(m.offer,{objet:x.objet,maitre:x.maitre||''});return render()}total()}
    }
    root.onsubmit=e=>e.preventDefault()
  }
  landPilot.add({'foncier-direction':render})
  globalThis.landBoard={tab(k){m.tab=k;go('foncier-direction')},reset(){m=first();owner=null}}
})()
