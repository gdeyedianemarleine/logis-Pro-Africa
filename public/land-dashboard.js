// Libellés issus du suivi GEO. Les accès sont recalculés pour chaque session.
;(()=>{
  const geoLabels=[
    ["GEO001", "Conserver la graphie de chaque plan"],
    ["GEO002", "Rechercher par ancienne désignation"],
    ["GEO003", "Détecter une homonymie territoriale"],
    ["GEO004", "Changer de tranche en cours de saisie"],
    ["GEO005", "Distinguer absence d’îlot et îlot inconnu"],
    ["GEO006", "Relier lot commercial et parcelle cadastrale"],
    ["GEO007", "Distinguer titre mère et titre individuel"],
    ["GEO008", "Contrôler la portée d’une section cadastrale"],
    ["GEO009", "Gérer les identifiants contestés"],
    ["GEO010", "Reconstituer une filiation"],
    ["GEO011", "Préparer la requête SIGFU"],
    ["GEO012", "Enregistrer une indisponibilité du portail"],
    ["GEO013", "Documenter une recherche sans réponse correspondante"],
    ["GEO014", "Conserver plusieurs candidats externes"],
    ["GEO015", "Comparer les valeurs champ par champ"],
    ["GEO016", "Qualifier la portée d’une capture"],
    ["GEO017", "Préparer une demande d’état des droits réels"],
    ["GEO018", "Vérifier le périmètre de la réponse"],
    ["GEO019", "Tracer les restrictions relevées"],
    ["GEO020", "Relancer une vérification périmée"],
    ["GEO021", "Chercher autour d’une position"],
    ["GEO022", "Dessiner une zone de prospection"],
    ["GEO023", "Localiser par clic sur la carte"],
    ["GEO024", "Afficher les parcelles voisines"],
    ["GEO025", "Classer par distance routière"],
    ["GEO026", "Définir le point d’accès"],
    ["GEO027", "Superposer des couches datées"],
    ["GEO028", "Comparer deux fonds à échelle fixe"],
    ["GEO029", "Préparer une tournée hors ligne"],
    ["GEO030", "Gérer le refus de localisation"],
    ["GEO031", "Consigner la méthode de levé"],
    ["GEO032", "Conserver les unités de départ"],
    ["GEO033", "Contrôler le calage d’un plan scanné"],
    ["GEO034", "Détecter les sommets quasi confondus"],
    ["GEO035", "Calculer l’erreur de fermeture d’un cheminement"],
    ["GEO036", "Comparer les limites par segment"],
    ["GEO037", "Contrôler les enclaves et trous"],
    ["GEO038", "Mesurer une emprise réservée"],
    ["GEO039", "Identifier une absence d’accès apparent"],
    ["GEO040", "Repérer les conflits entre programmes"],
    ["GEO041", "Contrôler un paquet Shapefile"],
    ["GEO042", "Sélectionner les couches GeoPackage"],
    ["GEO043", "Lire un tableau de bornes"],
    ["GEO044", "Isoler les références externes KML"],
    ["GEO045", "Qualifier les calques DAO"],
    ["GEO046", "Conserver la provenance d’une extraction OCR"],
    ["GEO047", "Gérer un plan couvrant plusieurs lots"],
    ["GEO048", "Réconcilier les fichiers orphelins"],
    ["GEO049", "Préparer une copie expurgée"],
    ["GEO050", "Vérifier un dossier exporté"],
    ["GEO051", "Bloquer une opération sur plusieurs lots"],
    ["GEO052", "Propager une opposition à la parcelle mère"],
    ["GEO053", "Analyser une nouvelle version du plan"],
    ["GEO054", "Réexaminer les engagements après division"],
    ["GEO055", "Empêcher un visa sur dossier obsolète"],
    ["GEO056", "Retirer une annonce devenue litigieuse"],
    ["GEO057", "Résoudre un conflit de relevés hors ligne"],
    ["GEO058", "Mesurer la couverture cartographique"],
    ["GEO059", "Suivre les demandes aux services"],
    ["GEO060", "Contrôler une restauration géographique"],
  ]
  const groups=[
    ['Terrains et droits','file',[8,9,10]],
    ['Lotissements et travaux','building',[12,14]],
    ['Îlots et lots','lots',[13]],
    ['Bornage et cadastre','map',[11]],
    ['Acquéreurs et prospection','users',[5,15]],
    ['Réservations et ventes','sign',[16,17]],
    ['Échéanciers et marges','coins',[18,22]],
    ['Mandats, litiges et suivi','brief',[3,23,24,25]]
  ]
  const normalize=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
  const link=e=>e.caseType&&caseTools.find(e.caseType)?.link
  const included=e=>logisLandActivity(e,link(e))
  const active=()=>sessionUser&&state&&state.service!=='rental'
  function access(e){
    if(e.geo)return (e.id==='GEO060'?isAdmin()&&allows('backup')&&canExport()&&!deniedForAccount('backup')&&!deniedForAccount('scanner'):window.canOpenGeo560?.(e.id))?'open':''
    if(logisActivities.accessible(e))return 'open'
    return logisLandDraft(sessionUser,state.service,e,link(e))&&canWrite(link(e))?'draft':''
  }
  function catalogue(){
    return [...logisExCatalog.filter(included),...geoLabels.map(([id,title])=>({id,title,geo:true,group:'Registre cadastral',module:11}))]
  }
  function openTool(e,back){
    if(!active())return
    const right=access(e)
    if(!right)return toast('Droits insuffisants pour cette activité.','error')
    if(right==='draft')return prepareLandDraft(e)
    if(e.geo)return e.id==='GEO060'?go('backup'):openGeo560(null,{code:e.id})
    return logisActivities.launch(e,back)
  }
  // Liste ouverte et recherche : conservées quand une actualisation redessine la page.
  let kept=null
  function mount(){
    const host=document.querySelector('[data-land-hub]')
    if(!host)return
    if(!active()){host.hidden=true;host.replaceChildren();return}
    const user=sessionUser,rows=catalogue()
    const entries=rows.map(e=>({e,right:access(e),text:normalize([e.id,e.title,e.group,e.criterion].join(' '))}))
    const drafts=(state.caseFiles||[]).filter(f=>f.stage==='draft'&&rows.some(e=>e.id===f.originEx&&e.caseType===f.caseType))
    const shortcuts=[['developments','Lotissements','building'],['lots','Lots','lots'],['crm','Prospects','users']]
      .filter(([route])=>allows(route)&&!hiddenRental(route))
    if(window.canOpenGeo560?.('map'))shortcuts.push(['map','Carte GPS','map'])
    const permitted=entries.filter(x=>x.right).length
    const prepare=entries.filter(x=>x.right==='draft').length
    host.hidden=false
    host.innerHTML=`<div class="land-heading"><div><h2>Gestion foncière</h2>
      <p>${permitted} activités accessibles${prepare?' dont '+prepare+' à préparer':''} · ${esc(roleTitle())}</p></div>
      <div class="land-shortcuts">${shortcuts.map(([k,t,i])=>`<button type="button" data-land-route="${k}">${icon(i,17)}${t}</button>`).join('')}
      ${drafts.length&&canWrite('caseFiles')?'<button type="button" data-land-inbox>Brouillons · '+drafts.length+'</button>':''}</div></div>
      <div class="land-groups">${groups.map(([name,symbol,modules],i)=>{
        const count=entries.filter(x=>modules.includes(x.e.module)&&x.right).length
        return `<button type="button" data-land-group="${i}" aria-expanded="false">${icon(symbol,20)}<span>${name}</span><small>${count||'Accès limité'}</small></button>`
      }).join('')}</div>
      <div class="land-tools"><input type="search" aria-label="Rechercher dans le foncier" placeholder="Outil, code EX ou GEO…">
        <button type="button" data-land-all aria-expanded="false">Tout le foncier</button></div>
      <div data-land-results hidden><div class="land-tools"><p role="status"></p><button type="button" data-land-close>Réduire</button></div>
      <div class="land-list"></div></div>`
    const input=host.querySelector('input'),result=host.querySelector('[data-land-results]'),list=result.querySelector('.land-list')
    function show(n){
      kept={user,n,query:input.value,top:0}
      const q=normalize(input.value).replace(/^(ex|geo)\s*(\d{1,3})$/,(_,k,v)=>k+v.padStart(3,'0'))
      const terms=q.split(/\s+/)
      const filtered=entries.filter(x=>(n===null||groups[n][2].includes(x.e.module))&&terms.every(t=>x.text.includes(t)))
      result.hidden=false
      host.querySelectorAll('[data-land-group]').forEach(b=>b.setAttribute('aria-expanded',String(+b.dataset.landGroup===n)))
      host.querySelector('[data-land-all]').setAttribute('aria-expanded',String(n===null&&!q))
      const count=filtered.filter(x=>x.right).length
      result.querySelector('[role=status]').textContent=(n===null?'Foncier':groups[n][0])+' · '+count+' accessibles sur '+filtered.length
      list.innerHTML=filtered.map(({e,right})=>{
        const label=right==='draft'?'Préparer pour la direction':right?'Ouvrir':'Accès réservé'
        const body=`<small>${esc(e.group)} · ${e.id}</small><strong>${esc(e.title)}</strong><span>${label}${right?' →':''}</span>`
        return right?`<button type="button" data-land-code="${e.id}">${body}</button>`:`<article data-land-reserved="${e.id}">${body}</article>`
      }).join('')||'<p>Aucun résultat. Essayez un autre mot ou un code.</p>'
      list.scrollTop=0
    }
    list.onscroll=()=>{if(kept&&list.isConnected)kept.top=list.scrollTop}
    if(kept?.user===user){const {n,query,top}=kept;input.value=query;show(n);list.scrollTop=top}
    else kept=null
    input.oninput=()=>show(null)
    host.onclick=async ev=>{
      const b=ev.target.closest('button')
      if(!b||user!==sessionUser||!active())return
      const d=b.dataset
      try{
        if(d.landRoute)return d.landRoute==='map'?await openGeo560(null,{tab:'map'}):go(d.landRoute)
        if('landInbox' in d){
          const root=modal('Brouillons fonciers',`<div class="act-list">${drafts.slice().reverse().map(f=>
            `<button type="button" class="btn" data-receive="${f.id}">#${f.id} · ${esc(f.originEx)} · ${esc(caseTools.find(f.caseType).title)} · ${esc(f.author)}</button>`).join('')}</div>`)
          root.querySelectorAll('[data-receive]').forEach(btn=>btn.onclick=()=>{
            if(user===sessionUser&&canWrite('caseFiles'))openExistingCase(+btn.dataset.receive)
          })
          return
        }
        if('landClose' in d||b.getAttribute('aria-expanded')==='true'){
          kept=null
          result.hidden=true
          input.value=''
          list.replaceChildren()
          host.querySelectorAll('[aria-expanded]').forEach(x=>x.setAttribute('aria-expanded','false'))
          return
        }
        if(d.landCode){
          const entry=rows.find(x=>x.id===d.landCode)
          return await openTool(entry,()=>{closeModal();b.focus()})
        }
        input.value=''
        show('landGroup' in d?+d.landGroup:null)
        if(result.getBoundingClientRect().top>innerHeight-140)result.scrollIntoView({block:'start'})
      }catch(error){toast(error.message,'error')}
    }
  }
  window.logisLandDashboard={mount,catalogue,access,openTool}
})()
