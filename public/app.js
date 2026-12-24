let pollMode=false, navTop=0

function executeHandler(callStr){
  const m=String(callStr||'').trim().match(/^([\w$.]+)(?:\((.*)\))?$/)
  if(!m)return
  const fn=m[1],argStr=m[2]??''
  const args=argStr.trim()?argStr.split(',').map(a=>a.trim().replace(/^["']|["']$/g,'')):[]
  if(typeof window[fn]==='function')window[fn](...args)
}

document.addEventListener('click', e=>{
  const el=e.target.closest('[data-onclick]')
  if(el&&el.dataset.onclick){
    e.preventDefault()
    const call=el.dataset.onclick
    try{ executeHandler(call) }catch(err){console.error('Handler error:',err)}
  }
})

function attrToData(html){
  return html.replace(/onclick\s*=\s*"([^"]+)"/g,'data-onclick="$1"').replace(/onclick\s*=\s*'([^']+)'/g,'data-onclick="$1"')
}
window.attrToData = attrToData
const money=n=>Number(n).toLocaleString('fr-FR')+' FCFA'
// accord(3,'bien(s) loué(s)') → « 3 biens loués »
// Sur téléphone, un tableau devient une fiche par ligne · chaque cellule reprend le titre de sa colonne.
function labelTables(){
  for(const row of document.querySelectorAll('.lp-table>tbody>tr:not([data-labelled])')){
    row.dataset.labelled=''
    const heads=row.closest('table').tHead?.rows[0]?.cells||[],cells=[...row.cells]
    if(!heads.length||cells.length!==heads.length||cells.some(c=>c.colSpan>1||c.dataset.label!==undefined))continue
    cells.forEach((c,i)=>{c.dataset.label=heads[i].textContent.trim()})
  }
}
if(typeof MutationObserver==='function')for(const id of ['content','dialog'])new MutationObserver(labelTables).observe(el(id),{childList:true,subtree:true})
const accord=(n,words)=>n+' '+words.replace(/\((s|x|e|es)\)/g,Number(n)>1?'$1':'').replace(/\bbails\b/g,'baux')
const today=()=>new Date().toISOString().slice(0,10)
const displayDate=(s,options)=>new Date(s).toLocaleDateString('fr-FR',{...options,timeZone:'UTC'})
const fmtDate=s=>displayDate(s,{day:'2-digit',month:'short',year:'numeric'})
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1)
const fmtMonth=s=>cap(displayDate(s+'-01',{month:'long',year:'numeric'}))
const initial=s=>esc(s.trim().split(/\s+/).slice(0,2).map(i=>i[0]).join('').toUpperCase())
let state,page,month=today().slice(0,7),writing=0
const nav={
foncier:['Espace foncier','map','','Parcelles, dossiers, ventes et équipes de terrain en un coup d’œil.'],
tableur:['Tableur foncier','lots','','Saisissez, collez depuis Excel et analysez tous vos registres fonciers.'],
'atelier-topo':['Atelier topographique','pin','','Levés, calculs, modèle de terrain, profils, volumes et plans cotés.'],
'foncier-cadastre':['Contrôle cadastral','shield','','Vérification des terrains, lots et lotissements, et consultations officielles.'],
'foncier-carte':['Carte foncière','map','','Situation, mesures, proximité et guidage vers les bornes.'],
'foncier-environnement':['Environnement du terrain','route','','Commune, voies, eau, réseaux, bâtiments et équipements proches, d’après des données ouvertes.'],
'foncier-calendrier':['Calendrier terrain','visit','','Missions, absences et conflits du mois, taux d’utilisation du matériel.'],
'foncier-relances':['Relances des échéances','clock','','Ventes de lots en retard, lettres graduées et suivi des réponses.'],
'foncier-demandes':['Demandes et lots libres','users','','Rapprochez la liste d’attente des lots vendables.'],
'foncier-objectifs':['Objectifs et prévisions','pie','','Encaissements, comparaison avec l’an passé et objectifs.'],
'foncier-clients':['Dossiers clients','file','','Parcelles, dossiers, ventes et factures d’un même client.'],
'foncier-coproprietes':['Copropriétés','building','','État de division, tantièmes, appels de fonds, assemblées et contrats.'],
'foncier-terrain':['Journée terrain','pin','','Mission du jour, pointage, contrôles avant départ, messages et alerte.'],
'foncier-equipe':['Équipe et matériel','users','','Activité, rapport de la semaine, inventaire, éléments de paie et notes.'],
'foncier-calculs':['Calculs et aides','spark','','Honoraires, devises, flux actualisés, partage, recherche, résumés et exports.'],
'foncier-acces':['Accès externes','users','','Portails partenaires, documents vérifiables, logiciels et appareils.'],
'foncier-images':['Analyse d’images','file','','Documents, factures, contrôles de scan, plans papier et orthophotos.'],
'foncier-preuves':['Preuves de terrain','camera','','Photos datées, vidéos, témoignages, visée des bornes, enquête et rapport illustré.'],
'foncier-imagerie':['Imagerie et relief','map','','Images satellite datées, comparaison avant et après, altitudes, pentes et écoulement des eaux.'],
'foncier-pv':['Procès-verbaux et signatures','sign','','Bornage, commission, palabre, enquête, constat, fiche socio-foncière et remise de lot, signés à l’écran.'],
'foncier-procedures':['Procédures foncières','file','','Délais réels, dossiers liés, enquêtes, actes, frais, courriers, courses, sources et lecture de documents.'],
'foncier-expertise':['Rapports d’expertise','trend','','Rapport complet, contre-expertise, scénarios d’aménagement, prix au m², partage, barèmes et portefeuilles.'],
'foncier-gnss':['Récepteur GNSS','pin','','Points lus en direct, fichiers NMEA et post-traitement RINEX.'],
'foncier-visites':['Visites 360°','camera','','Photos à 360° et points d’intérêt des parcelles et des lots.'],
'foncier-rapports':['Rapports et résultats','trend','','Rapports sur mesure, résultat, trésorerie, rentabilité, agences, bailleurs et alertes.'],
'foncier-tresorerie':['Trésorerie et pièces','cash','','Rapprochement bancaire et Mobile Money, avoirs, pénalités, journal, fiscalité, reçus et devises.'],
'foncier-ventes':['Force de vente','lots','','Vendeurs, objectifs, options, transferts, commissions, opérations et terrains publiés.'],
'foncier-relation':['Relation client','users','','Segments, doublons, relances de devis, enquêtes, appels, attribution et renouvellements.'],
'foncier-direction':['Direction et développement','trend','','Présentation, zones d’activité, prospects, tournées et offres aux marchés.'],
'foncier-suivi':['Couverture des 500 exigences','check','','Ce qui est disponible, partiel ou dépend d’un service externe.'],
...fieldPages,
'vie-bail':['Vie du bail','file','','Révisions, compteurs, assurances, procédures et immeubles.'],
meubles:['Locations meublées','key','','Séjours courts : calendrier, tarifs par saison, acomptes et soldes.'],
'fiscal-bailleurs':['Revenus des propriétaires','receipt','','État préparatoire des revenus fonciers, à vérifier avec un fiscaliste.'],
'assistant-ia':['Assistant et textes','spark','','Recherche dans vos textes de loi et brouillons par un modèle installé chez vous.'],
'liens-paiement':['Liens de paiement','wallet','','Paiement en ligne des loyers, ventes et factures, confirmé par le prestataire.'],
messagerie:['Messagerie','mail','','Courriels aux clients, accords, campagnes, synthèse et notifications.'],
platform:['Tableau de bord','dashboard','','Vue d’ensemble de la plateforme LOGIS PRO AFRICA'],
agencies:['Agences','building','','Gérez les agences et leur accès à la plateforme.'],
admin:['Utilisateurs','users','','Gérez les comptes et les accès à LOGIS PRO AFRICA.'],
security:['Journal de sécurité','shield','','Connexions et opérations administratives récentes.'],
subscriptions:['Abonnements','wallet','','Gérez les formules, tarifs et échéances de chaque agence.'],
posts:['Postes & clés','key','','Générez des clés d’activation à vie par poste et suivez les adresses MAC.'],
'saas-plans':['Plans SaaS','wallet','','Consultez les formules et tarifs SaaS LOGIS PRO AFRICA.'],
finance:['Rapprochements','bank','','Contrôlez les reçus et reversements.'],
accounting:['Comptabilité','pie','Enregistrer une dépense','Journal SYSCOHADA, dépenses, balance et résultat.'],
conformite:['Conformité','shield','','Obligations, justificatifs, RGPD et échéances.'],
backup:['Sauvegardes','download','','Sauvegardes chiffrées, restauration et importation CSV.'],
audit:['Journal d’activité','history','','Consultez les opérations enregistrées dans votre agence.'],
dashboard:['Tableau de bord','dashboard','','Vue d’ensemble des activités de votre agence'],
properties:['Biens immobiliers','building','Ajouter un bien','Gérez vos biens et leurs caractéristiques.'],
contacts:['Clients','users','Ajouter un client','Retrouvez vos locataires, propriétaires et prospects.'],
leases:['Contrats de bail','file','Nouveau bail','Suivez les locations et préparez vos contrats.'],
mandates:['Mandats de gestion','sign','Nouveau mandat','Gérez les accords entre votre agence et les propriétaires.'],
payments:['Paiements et reçus','wallet','Encaisser un loyer','Historique des loyers encaissés et justificatifs.'],
dues:['Suivi des loyers','clock','Encaisser un loyer','Consultez les échéances et les soldes par locataire.'],
cashbox:['Caisse & Clôture','cash','','Ouverture, encaissements du jour, écarts et clôture de caisse.'],
recovery:['Recouvrement','alert','','Impayés par ancienneté, relances et promesses de paiement.'],
maintenance:['Maintenance','tools','Nouveau ticket','Déclaration d’incidents, travaux, techniciens et coûts.'],
'logis-ai':['LOGIS AI','spark','','Assistant intelligent, prévisions financières, rentabilité et simulateurs.'],
'patrimoine-pro':['Patrimoine & Carte','map','Ajouter un bien','Vues Grille, Tableau, Carte géographique interactive et fiches détaillées.'],
crm:['CRM & Prospection','users','Nouveau prospect','Pipeline prospects, visites commerciales et assistant locataire 6 étapes.'],
portals:['Portails Client','home','','Consultez la situation d’un propriétaire ou d’un locataire.'],
reports:['Documents & Rapports','file','','Documents officiels A4/A5, avis d’échéance, reçus et exports Excel.'],
scanner:['Scanner & OCR','camera','','Terminal smartphone Android/iOS, extraction CNI/Passeport et configuration OCR.'],
'enterprise-setup':['Entreprise & Licence','brief','','Assistant de configuration entreprise (RCCM, SYSCOHADA, numérotation) et éditions.'],
updates:['Mises à jour','download','','Vérification GitHub Releases, notifications clients et téléchargements vérifiés SHA-256.'],
'sync-cloud':['Offline & Sync','refresh','','Cache local IndexedDB, file d’attente Outbox et synchronisation PWA.'],
bilans:['Bilans & analyses','pie','','Bilans mensuels et annuels des baux, pour l’agence et chaque propriétaire.'],
statements:['Relevés propriétaires','bank','Imprimer / PDF','Loyers reçus par date d’encaissement et commissions estimées.'],
proprietaires:['Propriétaires','users','Ajouter un propriétaire','Gérez vos propriétaires et leurs biens.'],
caseFiles:['Contrôles métier','shield','','Dossiers, pièces et visas internes de votre agence.'],
developments:['Lotissements','map','Nouveau lotissement','Organisez vos opérations foncières.'],
lots:['Lots de terrain','lots','Ajouter un lot','Gérez les parcelles, réservations et ventes.'],
settings:['Paramètres','settings','','Informations utilisées pour vos reçus et contrats.']}
function modal(title,html,width=580){
 el('modalTitle').textContent=title
 el('dialog').style.width=width+'px'
 el('modalBody').innerHTML=html
 if(!el('dialog').open)el('dialog').showModal()
 el('dialog').scrollTop=0
 return el('modalBody')
}
function closeModal(){el('dialog').close()}
window.closeModal=closeModal
el('dismiss').innerHTML=icon('close',21)
function toast(message,type='success'){
 const div=document.createElement('div')
 div.className=type==='error'?'error':''
 div.textContent=message
 el('toasts').append(div)
 setTimeout(()=>div.remove(),4000)
}
function cacheCurrentState(){
 if(!state||typeof window.logisOffline?.cacheState!=='function')return
 window.logisOffline.cacheState(state).catch(err=>{
 console.error('Échec de la sauvegarde locale automatique',err)
 toast('Sauvegarde locale automatique impossible : '+err.message,'error')
 })
}
window.cacheLogisState=cacheCurrentState
const sharedRevisions=new WeakMap()
let mutationEpoch=0
// Identifiant aléatoire de cet appareil, utile à son blocage ou à son effacement par la direction.
function deviceId(){
 try{
  let id=localStorage.getItem('logis_device')
  if(!/^[a-f0-9]{32}$/.test(id||'')){id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');localStorage.setItem('logis_device',id)}
  return id
 }catch{return ''}
}
async function api(path,options){
 if(options?.method&&options.method!=='GET')mutationEpoch++
 const headers=new Headers(options?.headers)
 if(sessionUser)headers.set('X-User-Id',sessionUser.id)
 if(/^(auth\/(login|me|change-password|device-wiped)|open)$/.test(path)){const id=deviceId();if(id)headers.set('X-Logis-Device',id)}
 const base=(window.LOGIS_API_BASE||localStorage.getItem('logis_api_base')||'').replace(/\/+$/,'')
 let r
 try{r=await fetch(base+'/api/'+path,{credentials:'include',...options,headers})}
 catch(err){throw Object.assign(Error('Connexion au serveur interrompue.',{cause:err}),{network:true})}
 if(r.headers.get('X-ImmoVia-Sync')==='poll')pollMode=true
 if(r.status===401&&sessionUser)endSession()
 if(path==='state?photos=0'&&r.status===204&&headers.has('X-Logis-Revision'))return null
 let data={}
 try{data=await r.json()}catch{}
 if(!r.ok){
 const err=Error(data.error||('Erreur serveur ('+r.status+')'))
 err.status=r.status
 // Double visa : l’écran propose de transmettre la demande à un second responsable.
 if(r.status===428)setTimeout(()=>window.landSafety?.propose(path,options),150)
 throw err
 }
 if(path==='state?photos=0'){
   if(!Array.isArray(data?.agency)||!Array.isArray(data?.contacts))throw Error('Réponse de synchronisation incomplète.')
   const revision=r.headers.get('X-Logis-Revision')
   if(revision)sharedRevisions.set(data,revision)
 }
 return data
}
async function write(url,method,data,key){
 writing++
 try{
 const headers={'Content-Type':'application/json'}
 if(key)headers['Idempotency-Key']=key
 const trackedCreate=method==='POST'&&key
 const payment=method==='POST'&&url==='payments'
 const user=sessionUser
 const timeout=ms=>typeof AbortSignal.timeout==='function'?AbortSignal.timeout(ms):undefined
 const row=await api(url,{method,headers,body:JSON.stringify(data),signal:trackedCreate?timeout(45000):undefined})
 if(payment&&(!row?.id||!row.receipt))throw Object.assign(Error('Confirmation du paiement incomplète.'),{network:true})
 if(trackedCreate&&!row?.id)throw Object.assign(Error('Confirmation incomplète.'),{network:true})
 if(!trackedCreate){
 state=await api('state?photos=0')
 cacheCurrentState()
 render()
 return row
 }
 // Le POST est définitif. Une vue périmée ou indisponible ne doit pas provoquer un second encaissement.
 if(sessionUser!==user||!state)return row
 try{
 const next=await api('state?photos=0',{signal:timeout(5000)})
 if(sessionUser!==user||!state)return row
 if(Array.isArray(next?.[url])&&next[url].some(p=>p.id===row.id))state=next
 }catch(err){
 if(sessionUser!==user||!state)return row
 toast('Enregistrement confirmé. Actualisation différée.', 'error')
 }
 state[url]||=[]
 if(!state[url].some(p=>p.id===row.id))state[url].push(row)
 try{cacheCurrentState();render()}catch(err){console.error('Actualisation après création',err)}
 return row
 }finally{writing--}
}
const save=(resource,data,id=null,key=null)=>write(resource+(id?'/'+id:''),id?'PUT':'POST',data,key)
function transientFailure(err){
 return err.network || [408,502,503,504].includes(err.status) ||
   (err.status===409 && /Modification simultanée|État indisponible/i.test(err.message))
}
// Les créations sans dépendance locale peuvent attendre la validation serveur.
// Les modifications, ventes et validations définitives exigent un contrôle en ligne.
async function saveOrQueue(resource,data,id,label){
 if(resource==='lots'&&data.status==='Vendu'&&window.logisOffline){
   const current=sessionUser
   if(!canWrite('lots'))throw Error('Droits insuffisants.')
   if(navigator.onLine!==false)try{return await save(resource,data,id)}catch(err){
     if(current!==sessionUser||!transientFailure(err))throw err
   }
   await window.logisOffline.saleIntent(data,id)
   return null
 }
 if(id || (resource==='lots' && data.status!=='Disponible'))return save(resource,data,id)
 if(!canWrite(resource))throw Error('Droits insuffisants.')
 const user=sessionUser
 const key=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
 try{return await save(resource,data,null,key)}
 catch(err){
   if(user!==sessionUser||!transientFailure(err)||!window.logisOffline)throw err
   await window.logisOffline.enqueue(resource,data,label,key)
   return null
 }
}
const removeRow=(resource,id)=>write(resource+'/'+id,'DELETE')
function toggleMenu(){document.body.classList.toggle('openNav')}
window.toggleMenu=toggleMenu
const rentalRoutes=new Set(['leases','dues','payments','statements','recovery','deposits','inspections','maintenance','quotes','portals','finance','logis-ai','cashbox','reports','bilans','proprietaires','patrimoine-pro','meubles','fiscal-bailleurs','vie-bail'])
const landRoutes=new Set(['foncier','tableur','atelier-topo','foncier-suivi','foncier-cadastre','foncier-carte','foncier-environnement','foncier-calendrier','foncier-relances','foncier-demandes','foncier-objectifs','foncier-clients','foncier-coproprietes','foncier-terrain','foncier-equipe','foncier-calculs','foncier-acces','foncier-images','foncier-preuves','foncier-pv','foncier-procedures','foncier-expertise','foncier-gnss','foncier-visites','foncier-direction','foncier-relation','foncier-ventes','foncier-tresorerie','foncier-rapports','foncier-imagerie','lots','developments'])
// Écrans fondés sur les règlements · réservés aux comptes qui les consultent.
const landMoney=new Set(['foncier-relances','foncier-objectifs'])
const landOnly=()=>state?.service==='land'
const hiddenRental=k=>landMoney.has(k)&&!landSheets.right('reglements',sessionUser)?true:landOnly()&&k==='dashboard'?true:state?.transactionOnly?rentalRoutes.has(k):
 state?.service==='rental'&&landRoutes.has(k)
function go(key){
 if(hiddenRental(key))key=landOnly()?'foncier':'dashboard'
 document.body.classList.remove('openNav')
 closeModal()
 location.hash=key
 if(page===key)render()
}
async function navigate(){
 let route=location.hash.startsWith('#lots/')?'lots':location.hash.slice(1)
 page=Object.hasOwn(nav,route)&&allows(route)?route:(isAdmin()?'platform':'dashboard')
 if(!onPlatform()&&!state){
   try{state=await api('state?photos=0');cacheCurrentState()}
   catch(e){
     if(e.status && e.status<500)throw e
     const cached=await window.logisOffline?.loadCachedState?.().catch(()=>null)
     if(cached?.state){
       state=cached.state
       toast('Mode hors-ligne : données en cache affichées ('+(cached.savedAt?.slice(0,10)||'local')+')')
     }else{
       toast(e.message,'error')
       if(isAdmin())go('platform');else throw e
       return
     }
   }
 }
 // Sans adresse précise, chaque compte retrouve le dernier espace utilisé.
 if(!route&&page==='dashboard'&&state?.service!=='rental'&&(state?.transactionOnly||window.logisNavigation?.preferred?.(sessionUser)==='land'))page=route='foncier'
 closeModal()
 render()
 window.logisNavigation?.visit(page)
 if(page==='lots')window.followLotQr?.()
 window.scrollTo(0,0)
 window.landGrid?.adopt()
}
function bindNavigation(platform){
 const allowed=key=>!!sessionUser&&Object.hasOwn(nav,key)&&allows(key)&&(platform
   ?isAdmin()&&platformRoutes.includes(key)
   :!hiddenRental(key)&&(key!=='caseFiles'||!!state?.caseFiles))
 window.logisNavigation?.mount({user:sessionUser,platform,routes:nav,allowed})
}
// L’actualisation directe de la plateforme recrée sa barre latérale avant le chargement réseau.
if(window.logisNavigation&&typeof window.renderPlatform==='function'){
 const drawPlatform=window.renderPlatform
 window.renderPlatform=(...args)=>{
   const loading=drawPlatform(...args)
   bindNavigation(true)
   return loading
 }
}
// Menu foncier · une rubrique par métier, ses registres et ses outils en sous-menu.
function landMenu(link){
 const geo=([tab,label,symbol])=>window.canOpenGeo560?.(tab)?`<button type="button" class="navItem" data-nav-geo="${tab}" title="${label}">${icon(symbol,19)}<span class="nav-label">${label}</span></button>`:''
 const before={parcellaire:link('foncier-cadastre')+link('foncier-carte')+link('foncier-imagerie')+link('foncier-environnement'),dossiers:link('foncier-procedures')+link('foncier-pv'),topo:link('atelier-topo')+link('foncier-gnss')+link('foncier-preuves'),commercial:link('foncier-ventes')+link('developments')+link('lots')+link('foncier-visites')+link('foncier-demandes')+link('foncier-relances')+link('foncier-direction'),copropriete:link('foncier-coproprietes'),finances:link('foncier-tresorerie')+link('foncier-rapports')+link('foncier-objectifs'),expertise:link('foncier-expertise')+link('foncier-calculs')+link('foncier-images'),moyens:link('foncier-calendrier')+link('foncier-terrain')+link('foncier-equipe'),suivi:link('foncier-relation')+link('foncier-clients')+link('foncier-acces')}
 const after={parcellaire:geo(['refs','Registre cadastral','file'])+geo(['map','Carte GPS','map']),topo:geo(['topo','Bornage','pin']),suivi:link('foncier-suivi')}
 const open=page==='tableur'&&landGrid.current()
 return Object.entries(landSheets.groups).map(([key,[name,symbol]])=>{
  const sheets=landGrid.readable().filter(d=>d.group===key).map(d=>`<button type="button" class="navItem" ${open===d.key?'aria-current="page"':''} data-land-sheet="${d.key}" title="${esc(d.title)}">${icon(symbol,17)}<span class="nav-label">${esc(d.title)}</span></button>`).join('')
  return `<h4 data-domain="land" data-sub>${esc(name)}</h4>${before[key]||''}${sheets}${after[key]||''}`
 }).join('')
}
function render(){
 if(onPlatform()){state=null;if(typeof renderBottomNav==='function')renderBottomNav();return renderPlatform()}
 const agency=state.agency[0]
 const openTickets=(state.tickets||[]).filter(t=>['Ouvert','Assigné','En cours'].includes(t.status)).length
 if(hiddenRental(page)){
   page=landOnly()?'foncier':'dashboard'
   history.replaceState(null,'','#'+page)
 }
 const shut={messagerie:'messagerie','assistant-ia':'assistant'},link=(k,badge='')=>hiddenRental(k)||state.modulesOff?.includes(shut[k])?'':`<button class="navItem ${page===k?'selected':''}" data-route="${k}" title="${nav[k][0]}" onclick="go('${k}')">${icon(nav[k][1],19)}<span class="nav-label">${nav[k][0]}</span>${badge}</button>`
 const managementTitle=state.transactionOnly?'Gestion foncière':'Gestion locative'
 navTop=el('side').querySelector('nav')?.scrollTop||0
 el('side').innerHTML=`<button class="brand" onclick="window.logisNavigation?logisNavigation.home():go('dashboard')"><img src="/mark.svg" width="35" alt=""><div class="brand-meta"><div>LOGIS <span>PRO</span></div><span class="brand-sub">AFRICA</span></div></button>
 <button class="agency" onclick="go('settings')"><b>${icon('building',19)}</b><span>${esc(agency.name)}<small>${globalThis.servicePlans?.find(state.service)?.title||'Agence immobilière'}</small></span>${icon('chevron',15)}</button>
 <nav>${link('dashboard')}${isAdmin()?'<button class="navItem" title="Super Admin" onclick="go(\'platform\')">'+icon('admin',19)+'<span class="nav-label">Super Admin</span></button>':''}
 ${!state.transactionOnly?`<h4 data-domain="rental">L’essentiel</h4>
 ${canWrite('leases')?`<button type="button" class="navItem nav-new" title="Nouvelle location" onclick="openRentalWizard()">${icon('plus',19)}<span class="nav-label">Nouvelle location</span></button>`:''}
 ${['dues','payments','leases','proprietaires','bilans'].map(k=>link(k)).join('')}
 <h4 data-domain="rental">Gestion locative</h4>
 ${link('logis-ai','<span class="nav-badge">IA</span>')}
 ${['vie-bail','meubles','recovery','deposits','statements','patrimoine-pro','portals'].map(k=>link(k)).join('')}
 <h4 data-domain="rental">Entretien des biens</h4>${link('inspections')}${link('maintenance',openTickets?`<span class="nav-badge danger">${openTickets}</span>`:'')}${link('quotes')}
 <h4 data-domain="rental">Finances & Rapports</h4>${link('cashbox')}${link('reports')}${canFinance()?link('fiscal-bailleurs')+link('finance'):''}` : ''}
 ${state.service!=='rental'?`<h4 data-domain="land">Espace foncier</h4>${link('foncier')}${link('tableur')}${landMenu(link)}` : ''}
 <h4>Clients & patrimoine</h4>${['contacts','properties','mandates','crm','visits'].map(k=>link(k)).join('')}
 <h4>Outils</h4>${link('messagerie')}${canWrite('payments')?link('liens-paiement'):''}${link('assistant-ia')}${canFinance()?link('accounting'):''}${state.caseFiles?link('caseFiles'):''}${allows('scanner')?link('scanner'):''}${window.scannerTerminalEntry?.(true)||''}${isAdmin()?link('enterprise-setup')+link('updates')+link('sync-cloud')+link('audit')+link('backup'):''}${allows('conformite')?link('conformite'):''}</nav>
 <div class="sideFoot">${canDelete()?link('settings'):''}<button class="navItem" title="Centre d’aide" onclick="help()">${icon('help',19)}<span class="nav-label">Centre d’aide</span></button></div>`
 bindNavigation(false)
 el('side').querySelector('nav').scrollTop=navTop
 const isDark=document.documentElement.getAttribute('data-theme')==='dark'
 el('top').innerHTML=`<button class="icon-btn menu" aria-label="Menu" onclick="toggleMenu()">${icon('menu',22)}</button><button class="icon-btn side-toggle" aria-label="Réduire ou agrandir le menu" title="Réduire / agrandir le menu" onclick="toggleSideCollapse()">${icon('panel',20)}</button><button class="searchBar" aria-label="Rechercher un bien, un client" onclick="searchAll()">${icon('search',19)}<span>Rechercher un bien, un client…</span><kbd>Ctrl K</kbd></button>
 <span id="netStatusPill" class="net-pill ${navigator.onLine?'':'offline'}"><i></i>${navigator.onLine?'En ligne':'Mode local'}</span>
 <button id="themeToggleBtn" class="icon-btn theme-toggle" aria-label="Changer de thème" title="Mode sombre / clair" onclick="toggleTheme()">${icon(isDark?'sun':'moon',18)}</button>
 <button aria-label="Notifications" class="icon-btn bell" onclick="notifications()">${icon('bell',21)}${agendaRows().length||(!state.transactionOnly&&(outstanding().length||(canDelete()&&conformiteCount())))?'<i></i>':''}</button>
 <button class="profile" aria-label="Mon compte" onclick="profile()"><b>${initial(sessionUser.name)}</b><span>${esc(sessionUser.name)}<small>${roleTitle()}</small></span>${icon('chevron',16)}</button>`
 const [title,,action,defaultSubtitle]=nav[page], financial=['payments','dashboard','dues'].includes(page)
 const subtitle=(state.transactionOnly&&({contacts:'Retrouvez les acquéreurs, propriétaires et prospects.',crm:'Suivez les demandes, affaires et visites commerciales.'})[page])||defaultSubtitle
 const btnResource=page==='proprietaires'?'contacts':page==='dues'||page==='dashboard'?'payments':page==='patrimoine-pro'?'properties':page==='crm'?'prospects':page==='maintenance'?'tickets':page==='recovery'?'recoveries':page==='cashbox'?'cashboxes':page==='accounting'?'expenses':page
 document.title=title+' · LOGIS PRO AFRICA'
 el('heading').innerHTML=`<div><h1>${title}</h1><p>${page==='dashboard'?'Bonjour '+esc(sessionUser.name)+' · '+esc(agency.name)+' · '+managementTitle:subtitle}</p></div><div class="actions">${['dues','statements','finance'].includes(page)?`<button class="btn" onclick="chooseMonth()">${icon('calendar',17)}${fmtMonth(month)}${icon('chevron',15)}</button>`:''}
 ${page==='dashboard'&&!state.transactionOnly?'<button class="btn" onclick="go(\'logis-ai\')">'+icon('spark',17)+'LOGIS AI</button><button class="btn" onclick="openPortfolioAnalytics()">'+icon('pie',18)+'Analytique</button>':''}
 ${['properties','leases','patrimoine-pro'].includes(page)&&!state.transactionOnly&&canWrite('leases')?'<button class="btn" onclick="openRentalWizard()">'+icon('sign',18)+'Nouvelle location</button>':''}
 ${page==='payments'?'<button class="btn" onclick="printBatchReceipts(document.querySelector(&quot;.lr-toolbar [name=period]&quot;)?.value||month)">'+icon('print',18)+'Imprimer le mois</button>':''}
 ${!page.startsWith('foncier-')&&!['messagerie','liens-paiement','vie-bail','assistant-ia','meubles','fiscal-bailleurs','foncier','tableur','atelier-topo','bilans','caseFiles','dashboard','admin','audit','settings','finance','conformite','backup','cashbox','recovery','logis-ai','portals','reports','sync-cloud','scanner','enterprise-setup','updates'].includes(page)&&(canWrite(btnResource)||page==='statements')?`<button class="btn primary" onclick="${fieldPages[page]?'runField(5)':page==='statements'?'window.print()':page==='proprietaires'?'startProprietaire()':page==='accounting'?'openExpenseForm()':page==='maintenance'?'openTicketForm()':page==='crm'?'openProspectForm()':page==='contacts'?'addGroupedClient()':page==='patrimoine-pro'?"editRecord('properties')":financial?'collect()':'editRecord(page)'}">${icon(page==='statements'?'print':page==='proprietaires'||page==='contacts'?'users':'plus',19)}${action||'Encaisser un loyer'}</button>`:''}</div>`
 window.landDesk?.watch()
 el('content').innerHTML=''
 if(page==='finance')renderFinance()
 else if(page==='accounting')renderAccounting()
 else if(page==='foncier')renderFoncier()
 else if(page==='tableur')renderTableur()
 else if(page==='atelier-topo')renderAtelier()
 else if(page==='foncier-suivi')renderCouverture()
 else if(landPilot.has(page))landPilot.render(page)
 else if(page==='backup')renderBackup()
 else if(page==='conformite')renderConformite()
 else if(page==='audit')renderAudit()
 else if(page==='maintenance')renderMaintenance()
 else if(page==='cashbox')renderCashbox()
 else if(page==='recovery')renderRecovery()
 else if(page==='logis-ai')renderLogisAI()
 else if(page==='patrimoine-pro')renderPatrimoinePro()
 else if(page==='crm')renderCrm()
 else if(page==='portals')renderPortals()
 else if(page==='caseFiles')renderCaseFiles()
 else if(page==='reports')renderReportsCenter()
 else if(page==='scanner')renderScannerCenter()
 else if(page==='enterprise-setup')renderEnterpriseConfig()
 else if(page==='updates')renderUpdatesCenter()
 else if(page==='sync-cloud')renderSyncCenter()
 else if(page==='dashboard'){dashboard();window.logisActivities?.mount()}
 else if(page==='settings')settings()
 else if(page==='statements')renderStatement()
 else if(page==='bilans')renderBilans()
 else if(page==='proprietaires')renderProprietaires()
 else if(financial)renderLoyers(page)
 else if(fieldPages[page])runField(4)
 else renderGestion(page)
 if(typeof renderBottomNav==='function')renderBottomNav()
}
function chooseMonth(){
 modal('Période',`<form id="monthForm" class="stack"><input aria-label="Mois" type="month" min="1900-01" max="9999-12" value="${month}" required><button class="btn primary">Afficher</button></form>`,350)
 el('monthForm').onsubmit=e=>{
 e.preventDefault()
 const m=e.target.elements[0].value
 if(!/^\d{4}-(0[1-9]|1[012])$/.test(m))return toast('Mois invalide','error')
 month=m;closeModal();render()
 }
}
function settings(){
 const a=state.agency[0]
 el('content').innerHTML=`<form class="panel stack" id="agencyForm"><h2>Votre agence</h2><p id="agencyReadiness" role="status"></p>${Object.entries({name:'Nom de l’agence',address:'Adresse',phone:'Téléphone',email:'Adresse e-mail',agent:'Agent responsable',license:'Numéro d’agrément'}).map(([k,v])=>`<label>${v}${k==='license'?' (facultatif)':' *'}<input type="${k==='email'?'email':'text'}" name="${k}" value="${esc(a[k])}" ${k==='license'?'':'required'}></label>`).join('')}<button class="btn primary">Enregistrer</button></form>
 ${canDelete()?`<section class="panel stack" style="margin-top:16px"><h2>Documents et entreprise</h2><button class="btn" type="button" onclick="openEnterpriseSetupWizard(1)">Informations de l’entreprise</button><div style="display:flex;flex-wrap:wrap;gap:10px"><button type="button" class="btn primary" onclick="openDocumentCustomizerModal('lease')">${icon('file',17)} Personnaliser Contrats & Reçus</button><button type="button" class="btn" onclick="setScannerTab('config');go('scanner')">${icon('camera',17)} Configurer Scanner & OCR</button>${isAdmin()?`<button type="button" class="btn" onclick="openRgpdModal()">${icon('shield',17)} Politique RGPD / ARTCI</button><button type="button" class="btn" onclick="go('backup')">${icon('download',17)} Sauvegardes & Import CSV</button><button type="button" class="btn" onclick="go('conformite')">${icon('clipboard',17)} Registre de conformité</button>`:''}</div></section>`:''}`
 if(['manager','superadmin'].includes(sessionUser?.role)&&!sessionUser.restrictions?.length){const box=document.createElement('section');box.className='panel stack';box.style.marginTop='16px';box.innerHTML='<h2>Copie des sauvegardes</h2><div data-copies-box>Chargement…</div>';el('content').append(box);mountCopies(box.lastElementChild)}
 const profile=el('agencyForm')
 const required=[...profile.querySelectorAll('input[required]')]
 function explainFields(){
   const missing=required.filter(input=>!input.value.trim()||!input.validity.valid)
   el('agencyReadiness').textContent=missing.length
     ? 'Pour enregistrer la fiche, complétez les champs obligatoires (*) · '+missing.map(input=>input.parentElement.textContent.replace(' *','')).join(', ')+'.'+
       (!profile.elements.phone.value.trim()?' Le téléphone est indispensable à l’encaissement et aux reçus.':'')
     : 'Champs obligatoires renseignés. Enregistrez toute modification avant le prochain encaissement.'
 }
 profile.addEventListener('input',explainFields)
 explainFields()
 renderTarifs(profile,a.tarifs)
 if(!canDelete()){
 el('agencyForm').querySelectorAll('input').forEach(i=>i.readOnly=true)
 el('agencyForm').querySelector('button').remove()
 el('agencyForm').onsubmit=e=>e.preventDefault()
 return
 }
 el('agencyForm').onsubmit=async e=>{
 e.preventDefault()
 try{await save('agency',agencyPayload(e.target),a.id);toast('Agence mise à jour')}catch(e){toast(e.message,'error')}
 }
}
function help(){
 if(state?.transactionOnly)return modal('Centre d’aide · Transactions',`<div class="stack"><div class="actions" style="justify-content:flex-start"><button type="button" class="btn primary" onclick="openGuide()">Mode d’emploi interactif</button><button type="button" class="btn" onclick="openDemoVideo()">Démonstration vidéo</button></div>
   <h3>Préparer une vente</h3><p>Ajoutez le propriétaire dans Clients, créez le lotissement puis ses lots. Vérifiez leur disponibilité avant de proposer une visite.</p>
   <h3>Suivre les demandes</h3><p>Dans CRM & Prospection, ouvrez l’atelier pour préparer une annonce ou un bon de visite. Comparez deux clients depuis la recherche globale.</p>
   <h3>Activités autorisées</h3><p>La direction déclare l’activité du siège dans Contrôles métier, rubrique Agrément et série de dossiers par entité. Un autre responsable doit viser le dossier. Pour changer d’activité, archivez la décision et faites viser la nouvelle déclaration.</p>
   <a href="/contact.html" target="_blank">Contacter le support</a></div>`)
 modal('Centre d’aide',`<div class="stack"><div class="actions" style="justify-content:flex-start"><button type="button" class="btn primary" onclick="openGuide()">Mode d’emploi interactif</button><button type="button" class="btn" onclick="openDemoVideo()">Démonstration vidéo</button></div><h3>Démarrer</h3>Renseignez les paramètres de l’agence. Ajoutez le propriétaire et le locataire dans Clients, puis le bien, le mandat et le bail.<h3>Encaisser un loyer</h3>Choisissez le mois et le bail dans Suivi des loyers. Vérifiez le montant effectivement reçu avant de valider. Retrouvez le justificatif dans Paiements et reçus. Pour créer un PDF, sélectionnez cette destination lors de l’impression.<h3>Préparer un contrat</h3>Les modèles habitation, bail professionnel OHADA et mandat sont des projets éditables à compléter et à faire valider avant signature.<h3>Comptabilité</h3>Les responsables et comptables peuvent consulter le journal SYSCOHADA, les dépenses et la balance générale.<h3>Documents légaux</h3><p><a href="/cgu.html" target="_blank">CGU / CGV</a> · <a href="/politique_confidentialite.html" target="_blank">Politique de confidentialité (ARTCI / RGPD)</a> · <a href="/mentions_legales.html" target="_blank">Mentions légales</a> · <a href="/contact.html" target="_blank">Contact support</a></p></div>`)
}
function searchAll(){
 if(onPlatform())return saSearch()
 modal('Recherche globale','<input type="search" id="q" placeholder="Nom, téléphone, bien, reçu…" autocomplete="off"><div id="matches"></div>')
 const input=el('q')
 if(state.transactionOnly)input.placeholder='Nom, téléphone, lot ou bien…'
 if(state.contacts?.length){
   const compare=document.createElement('button')
   compare.textContent='Comparer des fiches clients'
   compare.onclick=()=>openClientMatch(input.value)
   input.after(compare)
 }
 input.focus()
 const clean=v=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 input.oninput=()=>{
 let rows=[]
 if(input.value.trim()){
 for(const [key,[label,symbol]] of Object.entries(fieldPages))if(!hiddenRental(key)&&clean(label).includes(clean(input.value.trim())))rows.push(`<button class="match" onclick="go('${key}')">${icon(symbol)}${label}<small>Ouvrir la page</small></button>`)
 if(!state.transactionOnly)for(const l of state.leases){
 const d=dossier(l.id)
 const label=d.tenant.name+' · '+d.property.name
 if(clean([label,d.deposit?.reference,d.settlement?.reference].join(' ')).includes(clean(input.value.trim())))rows.push(`<button class="match" onclick="openDeposit(${l.id})">${icon('shield')}${esc(label)}<small>Caution et départ</small></button>`)
 }}
 for(const k of ['contacts','properties','developments','lots','leases','mandates','payments']){
 if(hiddenRental(k))continue
 for(const r of state[k]){
 const text=r.name||r.receipt|| (k==='lots'?'Lot '+r.number:state.properties.find(p=>p.id===r.propertyId)?.name)
 if(clean([text,r.phone,r.city,r.address,r.reference,r.snapshot?.tenant.name,state.contacts.find(c=>c.id===r.tenantId)?.name].join(' ')).includes(clean(input.value.trim())))
 rows.push(`<button class="match" onclick="${k==='payments'?'showReceipt('+r.id+')':"showRecord('"+k+"',"+r.id+")"}">${icon(nav[k][1])}${esc(text)}<small>${nav[k][0]}</small></button>`)
 }}
 el('matches').innerHTML=rows.slice(0,60).join('')||'<p>Aucun résultat</p>'
 }
 input.oninput()
}
function notifications(){
 if(state.transactionOnly)return modal('Notifications',transactionVisits())
 const rows=outstanding()
 modal('Notifications',`<div class="stack">${canDelete()?conformiteAlerts():''}${fieldAlerts()}<h3>${fmtMonth(month)} · ${rows.length} loyers à solder</h3>${rows.map(l=>`<button class="match" onclick="${canWrite('payments')?'collect('+l.id+')':'go(\'dues\')'}">${icon('clock')}${esc(state.contacts.find(c=>c.id===l.tenantId)?.name)}<small>${money(l.balance)}</small></button>`).join('')||'Aucun solde en attente.'}</div>`)
}
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='k'&&sessionUser&&!el('dialog').open){e.preventDefault();searchAll()}})
function refreshView(){
 window.landGrid?.refreshed()
 window.landDesk?.watch()
 // Une saisie, une caméra ou un enregistrement en cours n’est jamais interrompu par la modification d’un collègue.
 if(page==='settings'||onPlatform()||!state)return
 clearTimeout(refreshView.later)
 if(window.landProof?.busy()||window.landPano?.busy()||window.landPilot?.typing()){refreshView.later=setTimeout(refreshView,3000);return}
 if(el('dialog').open)el('dialog').addEventListener('close',render,{once:true})
 else render()
}
async function start(){
 await navigate()
 if(!onPlatform())window.logisOffline?.syncOutbox?.({silentIfEmpty:true})?.catch(err=>toast('Synchronisation automatique impossible : '+err.message,'error'))
 window.onhashchange=navigate
 if(pollMode||window.LOGIS_API_BASE||localStorage.getItem('logis_api_base')){
   // Un seul transfert à la fois. Ne jamais réappliquer une ancienne vue après
   // une écriture, une nouvelle connexion ou le remplacement du cache local.
   const owner=sessionUser
   let busy=false,closed=false,timer,delay=4000
   const changes=new WeakSet()
   const edited=e=>changes.add(e.target)
   const editing=()=>el('dialog').open||[...document.querySelectorAll('#content input,#content textarea,#content select,#content [contenteditable]')].filter(field=>!field.closest('[data-land-grid]'))
     .some(field=>field===document.activeElement||changes.has(field))
   const schedule=ms=>{clearTimeout(timer);if(!closed)timer=setTimeout(pull,ms)}
   async function pull(){
     if(closed||busy||sessionUser!==owner)return
     if(document.hidden||navigator.onLine===false||writing)return schedule(4000)
     busy=true
     const before=state,epoch=mutationEpoch
     try{
       const signal=window.AbortSignal?.timeout?.(15000)
       if(onPlatform()){
         const {user}=await api('auth/me',{signal})
         if(!closed&&user?.id!==owner.id)endSession()
         delay=30000
         return
       }
       const token=sharedRevisions.get(before)
       const headers=token?{'X-Logis-Revision':token}:{}
       const next=await api('state?photos=0',{headers,signal,cache:'no-store'})
       delay=4000
       if(!next||closed||sessionUser!==owner||onPlatform()||writing||before!==state||epoch!==mutationEpoch)return
       if(JSON.stringify(next)===JSON.stringify(before)){
         if(sharedRevisions.has(next))sharedRevisions.set(before,sharedRevisions.get(next))
         return
       }
       if(editing()||window.landGrid?.busy())return
       state=next
       cacheCurrentState()
       refreshView()
       toast('Données actualisées')
     }catch{delay=Math.min(delay*2,60000)}
     finally{busy=false;schedule(delay)}
   }
   const wake=()=>{if(!document.hidden&&!busy){delay=4000;schedule(100)}}
   const events=[[window,'online'],[window,'focus'],[window,'pageshow'],[window,'hashchange'],[document,'visibilitychange'],[el('dialog'),'close']]
   for(const [target,name] of events)target.addEventListener(name,wake)
   for(const name of ['input','change'])document.addEventListener(name,edited,true)
   schedule(delay)
   sessionStream={close:()=>{
     closed=true
     clearTimeout(timer)
     for(const [target,name] of events)target.removeEventListener(name,wake)
     for(const name of ['input','change'])document.removeEventListener(name,edited,true)
   }}
   return
 }
 const stream=sessionStream=new EventSource('/api/events')
 stream.addEventListener('expired',endSession)
 const owner=sessionUser
 let reconnect=false,request=0,retry
 const current=()=>sessionStream===stream&&sessionUser===owner
 stream.onerror=async()=>{
   reconnect=true
   try{
     const {user}=await api('auth/me')
     if(current()&&user?.id!==owner.id)endSession()
   }catch{}
 }
 const update=async message=>{
   if(!current()||onPlatform()||writing)return
   // Une cellule en cours de saisie ou d’envoi passe avant l’actualisation.
   if(window.landGrid?.busy()){clearTimeout(retry);retry=setTimeout(()=>update(message),1500);return}
   const number=++request,epoch=mutationEpoch
   clearTimeout(retry)
   try{
     const next=await api('state?photos=0')
     if(!current()||onPlatform()||writing||number!==request)return
     if(epoch!==mutationEpoch||window.landGrid?.busy()){retry=setTimeout(()=>update(message),1500);return}
     state=next
     cacheCurrentState()
     refreshView()
     toast(message)
   }catch(err){
     if(current()&&number===request&&(err.network||err.status>=500)){
       retry=setTimeout(()=>update(message),5000)
     }
   }
 }
 stream.onopen=()=>{
   if(!reconnect)return
   reconnect=false
   return update('Connexion rétablie')
 }
 stream.onmessage=e=>{
   if(!current())return
   if(onPlatform()){state=null;return}
   let event
   try{event=JSON.parse(e.data)}catch{return}
   if(event.origin&&window.landGrid?.sent(event.origin))return
   return update('Mise à jour · '+((event?.kind==='landRows'?nav.tableur:nav[event?.kind])?.[0]||'Agence'))
 }
}
boot()

let ownerId
function renderStatement(){
 const owners=new Map(state.contacts.filter(c=>c.role==='Propriétaire').map(c=>[c.id,c.name]))
 const payments=state.payments.filter(p=>!p.rejectedAt&&p.date.startsWith(month))
 for(const {snapshot:{owner}} of payments)if(!owners.has(owner.id))owners.set(owner.id,owner.name)
 if(!owners.has(ownerId))ownerId=payments[0]?.snapshot.owner.id||owners.keys().next().value
 const rows=payments.filter(p=>p.snapshot.owner.id===ownerId)
 let sum=0,fees=0,missing=false
 const lines=rows.map(p=>{
 const {property,mandate}=p.snapshot
 const fee=mandate?Math.round(p.amount*mandate.commission/100):null
 if(fee===null)missing=true
 sum+=p.amount;fees+=fee||0
 return `<tr><td>${fmtDate(p.date)}</td><td>${esc(property.name)}</td><td><button onclick="showReceipt(${p.id})">${esc(p.receipt)}</button></td><td>${money(p.amount)}</td><td>${mandate?mandate.commission+' %':'À vérifier'}</td><td>${fee===null?'—':money(fee)}</td></tr>`
 }).join('')
 el('content').innerHTML=`<section class="panel stack statement"><div><h2>${esc(state.agency[0].name)} · ${fmtMonth(month)}</h2><p>Relevé de gestion · ${esc(owners.get(ownerId)||'Aucun propriétaire')}</p></div>
 <select aria-label="Propriétaire" onchange="ownerId=+this.value;renderStatement()">${[...owners].map(([id,name])=>`<option value="${id}" ${id===ownerId?'selected':''}>${esc(name)}</option>`).join('')}</select>
 <div class="tableWrap"><table><thead><tr><th>Date</th><th>Bien</th><th>Reçu</th><th>Loyer perçu</th><th>Taux</th><th>Commission</th></tr></thead><tbody>${lines||'<tr><td colspan="6">Aucun encaissement.</td></tr>'}</tbody></table></div>
 <p>Total perçu · ${money(sum)}<br>Commissions calculées · ${money(fees)}</p>
 <h2>${missing?'Mandat à vérifier avant reversement':'Net estimé à reverser · '+money(sum-fees)}</h2>
 <small>Les commissions sont arrondies par reçu au franc CFA, selon le mandat enregistré à la date du paiement. Hors taxes, frais et reversements déjà effectués. Ce relevé indicatif ne prouve aucun transfert.</small></section>`
 window.mountOwnerRecovery?.(el('content').querySelector('.statement'), ownerId, month)
}
