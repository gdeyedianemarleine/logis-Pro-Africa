;(() => {
  const tenant = 'Locataire', owner = 'Propriétaire'
  const relation = (key,label,source,role) => ({key,label,source,role})
  const field = (key,label,type='text',props={}) => ({key,label,type,...props})
  const choice = (key,label,...options) => ({key,label,options})
  const number = (key,label,min=0,max,step=1) => field(key,label,'number',{min,max,step})
  const optional = f => ({...f,optional:true})
  const geoField = () => ({key:'city',label:'Commune ou ville',type:'geo',autocomplete:true})
  const address = field('address','Adresse')
  const ownerField = relation('ownerId',owner,'contacts',owner)
  const property = relation('propertyId','Bien','properties')
  const dates = [field('start','Date de début','date'), field('end','Date de fin','date')]
  const rent = number('rent','Loyer mensuel (FCFA)',1)
  const area = number('area','Surface (m²)',0.01,undefined,0.01)
  const notes = optional(field('notes','Clauses particulières (imprimées)','textarea'))
  const reference = optional(field('reference','Référence foncière'))
  const layoutModel=globalThis.propertyLayout
  const schemas = {
    contacts:{
      title:'Contact', columns:['name','role','phone','email'], filter:'role',
      fields:[field('name','Nom complet ou raison sociale'),choice('role','Profil',tenant,owner,'Prospect'),
        field('phone','Téléphone','tel'),optional(field('email','E-mail','email')),optional(address),
        optional(field('postalAddress','Adresse postale')),optional(field('landmark','Repère d’accès')),
        optional(field('birthName','Nom de naissance')),optional(field('usageName','Nom d’usage')),
        optional(field('lastName','Nom de famille')),optional(field('firstName','Prénom(s)')),
        optional(field('birthDate','Date de naissance','date')),optional(field('birthPlace','Lieu de naissance')),
        optional(field('nationality','Nationalité')),optional({key:'idType',label:'Type de pièce d’identité',identity:true}),
        optional(field('idNumber','Numéro de pièce')),optional(field('idExpiry','Date d’expiration','date')),
        optional(field('identity','Autres informations d’identité'))]
    },
    properties:{
      title:'Bien immobilier',columns:['name','occupancy','type','ownerId','rent','rooms','unitCount'],filter:'occupancy',
      fields:[
        ownerField,field('name','Nom ou désignation'),
        choice('type','Type',...layoutModel.types),
        geoField(),address,
        number('unitCount','Nombre de biens de ce type',1,500),
        ...Object.entries(layoutModel.labels).map(([key,label])=>key==='rooms'?number(key,label,1):optional(number(key,label))),
        optional(area),{...rent,label:'Loyer par bien (FCFA)'},
        optional(number('latitude','Latitude GPS',-90,90,0.000001)),
        optional(number('longitude','Longitude GPS',-180,180,0.000001))
      ]
    },
    leases:{
      title:'Bail',columns:['tenantId','propertyId','end','rent','term'],filter:'term',
      fields:[property,relation('tenantId',tenant,'contacts',tenant),...dates,rent,number('dueDay','Jour d’échéance',1,28),
        number('deposit','Dépôt de garantie (FCFA)'),number('advance','Avance · premiers loyers (FCFA)'),notes]
    },
    mandates:{
      title:'Mandat de gestion',columns:['landlord','propertyId','end','commission','term'],filter:'term',
      fields:[ownerField,optional(property),number('commission','Commission globale (%)',0,100,0.01),...dates,optional(choice('landRight','Pouvoir foncier','Gestion seule','Réservation et vente')),notes]
    },
    developments:{
      title:'Lotissement',columns:['name','ownerId','area','lots','available'],filter:'city',
      fields:[field('name','Nom du lotissement'),geoField(),area,ownerField,reference,
        optional(field('village','Village ou quartier')),optional(field('formerName','Ancien toponyme')),
        optional(choice('regime','Régime présumé','À qualifier','Urbain','Rural')),optional(field('sourceRef','Référence de la pièce source')),
        optional(number('roadArea','Voirie hors lots (m²)',0,undefined,0.01)),
        optional(number('facilityArea','Équipements hors lots (m²)',0,undefined,0.01)),
        optional(field('planVersion','Version du plan')),optional(field('visa','Visa interne de cette version (direction)'))]
    },
    lots:{
      title:'Lot',columns:['blockCode','number','developmentId','area','price','status','clientId'],filter:'status',
      fields:[relation('developmentId','Lotissement','developments'),optional(field('phaseCode','Tranche')),optional(field('blockCode','Îlot')),field('number','N° de lot'),
        optional(field('idufci','IDUFCI communiqué')),optional(field('cadastralRef','Référence cadastrale')),
        optional(choice('usageType','Affectation','Commercialisable','Espace vert','Équipement collectif','Compensation','Hors marché')),
        optional(choice('freeze','Gel indépendant du statut','Technique','Opposition','Litige')),
        area,number('price','Prix de vente (FCFA)'),choice('status','Statut','Disponible','Réservé','Vendu'),
        optional(relation('clientId','Client','contacts')),reference]
    }
  }
  const issues = l => {
    const project=find('developments',l.developmentId)
    const list=logisLand.reasons(project,l,state.mandates,today())
    if(l.geoHold)list.push('Contrôle cadastral en attente ou opposition')
    if(l.held&&!l.geoHold){
      const reasons=globalThis.logisOptionLock?.(l,state.caseFiles,today())??logisLand.holds(l,state.caseFiles,today())
      list.push(...(reasons.length?reasons:['Engagement ou contrôle de commercialisation en cours']))
    }
    if(l.status==='Réservé' && l.reservedPlanRevision!==(project?.planRevision??0))list.push('Plan modifié, réservation à réexaminer')
    return list
  }
  const marketable = l => l.status==='Disponible' && !issues(l).length
  const computed = {term:'Statut',occupancy:'Occupation',landlord:owner,lots:'Lots',available:'Vendables'}
  const find = (r,id) => state[r].find(x=>x.id===id)
  const title = (r,row) => row.name || (r==='lots' ? 'Lot '+row.number+(row.blockCode?' · Îlot '+row.blockCode:'')+' · '+row.status+' · n° '+row.id : schemas[r].title+' n° '+row.id)
  const active = x => x.start<=today() && today()<=x.end
  const getField = (r,k) => schemas[r].fields.find(f=>f.key===k)
  const label = (r,k) => computed[k] || ({price:'Prix',unitCount:'Unités',rooms:'Pièces',advance:'Avance',rent:'Loyer',commission:'Commission'})[k] || getField(r,k).label
  function value(r,x,k) {
    const raw=x[k], f=getField(r,k)
    switch(k) {
      case 'term':return active(x)?'En cours':x.start>today()?'À venir':'Échu'
      case 'occupancy':return x.mergedInto?'Fusionné':state.leases.some(b=>b.propertyId===x.id && active(b))?'Loué':'Libre'
      case 'landlord':return find('contacts',x.ownerId||find('properties',x.propertyId)?.ownerId)?.name || '—'
      case 'ownerId':if(r==='mandates'&&!x.ownerId)return find('contacts',find('properties',x.propertyId)?.ownerId)?.name||'—'
        break
      case 'propertyId':
        if(r==='mandates' && (!x.propertyId || x.scope==='owner_all')){
          const oid=x.ownerId||find('properties',x.propertyId)?.ownerId
          const nb=state.properties.reduce((n,p)=>n+(!p.mergedInto&&p.ownerId===oid?(p.unitCount||1):0),0)
          return `Tous les biens du propriétaire (${nb})`
        }
        return find('properties',x.propertyId)?.name || '—'
      case 'unitCount':return (x.unitCount||1)+' unité'+(Number(x.unitCount||1)>1?'s':'')
      case 'lots':case 'available':return state.lots.filter(l=>l.developmentId===x.id && l.status!=='Inactif' && (k==='lots'||marketable(l))).length
      case 'deposit':case 'advance':case 'rent':case 'price':return money(raw)
      case 'commission':return raw+' %'
    }
    if(raw==null || raw==='') return '—'
    if(f.source) return find(f.source,raw)?.name || '—'
    return f.type==='date'?fmtDate(raw):raw
  }
  function display(r,x,k,detail=false) {
    const v=value(r,x,k), f=getField(r,k)
    const sub=!detail && k==='name' ? x.city : null
    if(r==='properties'&&k==='rooms')return esc(layoutModel.summary(x))
    if(r==='lots' && k==='status' && v==='Disponible' && !marketable(x))return '<span class="wait">Libre sous contrôle</span>'
    if(['term','status','occupancy','role'].includes(k)) {
      const cls=['En cours','Loué','Disponible',tenant].includes(v)?'good':['Réservé','À venir',owner].includes(v)?'wait':''
      return `<span class="g-status ${cls}">${esc(v)}</span>`
    }
    if(detail && f?.source && x[k]) return link(f.source,x[k],v)
    return esc(String(v))+(sub?`<small>${esc(sub)}</small>`:'')
  }
  const link=(r,id,text)=>`<button class="g-link" data-source="${r}" data-id="${id}">${esc(text)}</button>`
  const action=(key,text,symbol,cls='')=>`<button type="button" class="g-btn ${cls}" data-action="${key}">${symbol?icon(symbol,16):''}${text}</button>`
  const contract=r=>['leases','mandates'].includes(r)
  const normalize = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  const surface = n => n.toLocaleString('fr-FR',{maximumFractionDigits:2})+' m²'
  function remainingArea(project,exceptId) {
    return Math.max(0,logisLand.balance(project,state.lots.filter(l=>l.developmentId===project.id && l.id!==exceptId)).residual)
  }
  function landSummary(project) {
    const lots=state.lots.filter(l=>l.developmentId===project.id)
    const sold=lots.filter(l=>l.status==='Vendu')
    const reserved=lots.filter(l=>l.status==='Réservé')
    const available=lots.filter(marketable)
    const total=rows=>money(rows.reduce((sum,l)=>sum+l.price,0))
    const soldArea=sold.reduce((sum,l)=>sum+l.area,0)
    const soldValue=sold.reduce((sum,l)=>sum+l.price,0)
    return `<div class="g-hint">
      <strong>${project.visa && project.reviewedBy?'Visa interne · '+esc(project.visa)+' · '+esc(project.reviewedBy)+' · '+fmtDate(project.reviewedOn):'Plan en instruction'}</strong><br>
      Rendement parcellaire · ${logisLand.balance(project,lots).yieldPercent.toLocaleString('fr-FR',{maximumFractionDigits:2})} %<br>
      Surface résiduelle hors voies et équipements · ${surface(remainingArea(project))}<br>
      Vendables · ${available.length} (${total(available)})<br>
      Réservés · ${reserved.length} (${total(reserved)})<br>
      Ventes · ${sold.length} (${total(sold)} de prix de vente)
      ${soldArea?`<br>Surface vendue · ${surface(soldArea)} (${Math.round(100*soldArea/project.area)} % du lotissement) · Prix moyen au m² vendu · ${money(Math.round(soldValue/soldArea))}`:''}
    </div>`
  }
  const profiles=[owner,tenant,'Prospect']
  const canSeeIdentity=()=>allows('scanner')&&!deniedForAccount('contacts')
  const canSeeFiles=()=>Array.isArray(state.caseFiles)&&!deniedForAccount('caseFiles')
  const documentFilters={
    expired:'Pièce expirée',soon:'Expiration sous 30 jours',missing:'Identité incomplète',
    packet:'Justificatif à faire viser',review:'Contrôle à finaliser',valid:'Dossier validé'
  }
  // Une fiche peut cumuler plusieurs alertes. Les profils CRM partagent parfois les mêmes identifiants.
  function clientAlerts(){
    if(!canSeeIdentity()||!window.clientDocumentStatus)return null
    const files=canSeeFiles(),byClient=new Map(), statuses=new Map()
    const now=today(),limit=new Date(Date.parse(now)+30*86400000).toISOString().slice(0,10)
    if(files)for(const f of state.caseFiles){
      if(!byClient.has(f.linkedId))byClient.set(f.linkedId,[])
      byClient.get(f.linkedId).push(f)
    }
    for(const row of state.contacts){
      const status=clientDocumentStatus(row,{caseFiles:byClient.get(row.id)||[]},now)
      if(!status.eligible)continue
      const alerts=[]
      if(status.expired)alerts.push('expired')
      else if(row.idExpiry&&row.idExpiry<=limit)alerts.push('soon')
      if(status.missing.length||(!status.expired&&status.errors.length))alerts.push('missing')
      if(files){
        if(!status.packets.length)alerts.push('packet')
        else if(status.valid)alerts.push('valid')
        else if(!status.errors.length)alerts.push('review')
      }
      statuses.set(row,alerts)
    }
    const filters=Object.keys(documentFilters).filter(k=>files||!['packet','review','valid'].includes(k))
    const counts=Object.fromEntries(filters.map(k=>[k,0]))
    for(const alerts of statuses.values())for(const k of alerts)counts[k]++
    function buttons(dashboard){
      const items=filters.filter(k=>!dashboard||k!=='valid'&&counts[k])
      if(!items.length)return ''
      return `<div class="client-alerts" role="group" aria-label="Pièces des clients">
        ${dashboard?'<strong>Pièces à suivre</strong>':'<button type="button" data-doc-filter="">Tous les dossiers</button>'}
        ${items.map(k=>`<button type="button" data-doc-filter="${k}">${documentFilters[k]} <b>${counts[k]}</b></button>`).join('')}
      </div>`
    }
    function badge(row){
      if(!statuses.has(row))return ''
      const alerts=statuses.get(row)
      const text=alerts.map(k=>['expired','soon'].includes(k)?documentFilters[k]+' · '+fmtDate(row.idExpiry):documentFilters[k])
      return `<button type="button" data-doc-status="${alerts[0]||'ok'}">${text.join(' / ')||'Identité renseignée'} →</button>`
    }
    return {filters,statuses,buttons,badge}
  }
  window.mountClientAlerts=()=>{
    const root=document.querySelector('#content .np-board')||document.querySelector('#content .dash-quick-bar')
    const html=root&&clientAlerts()?.buttons(true)
    if(!html)return
    root.insertAdjacentHTML('afterend',html)
    root.nextElementSibling.onclick=e=>{
      const key=e.target.closest('[data-doc-filter]')?.dataset.docFilter
      if(!key||!canSeeIdentity())return
      view={r:'contacts',query:'',filter:'',offset:0,documents:key}
      go('contacts')
    }
  }
  function clientDocuments(row,editable){
    if(row.anonymizedAt||![owner,tenant].includes(row.role)||!canSeeIdentity())return ''
    const files=canSeeFiles()
    const checks=files?state.caseFiles.filter(f=>f.linkedId===row.id&&['documentPacket','clientVerification'].includes(f.caseType)):[]
    const {packets,expired,valid,errors}=clientDocumentStatus(row,{caseFiles:checks},today())
    const writer=files&&canWrite('caseFiles')
    const stages={draft:'Brouillon',review:'Visa attendu',approved:'Visé'}
    return `<section class="g-hint client-docs">
      <strong>Justificatifs · ${esc(row.role)}</strong>
      <p>Identité · ${errors.length?esc(errors.join(' ')):'Pièce renseignée'}</p>
      <p>Documents administratifs · ${!files?'Contrôle réservé aux responsables':packets.length?packets.length+' dossier(s) visé(s)':'Aucun dossier visé'}</p>
      ${files?`<p>Validation interne · ${expired?'À renouveler':valid?'Dossier validé':'À contrôler'}</p>
      <small>Enregistrez les documents dans le scanner, puis joignez leurs faces au dossier. Après le premier visa, comparez les pièces aux originaux et soumettez le contrôle à un autre responsable.</small>`:''}
      <div class="g-actions">
      ${editable?action('completeID','Compléter l’identité','edit'):''}
      ${writer?action('scanAdmin','Scanner un justificatif','camera'):''}
      ${writer?action('packet','Joindre un document','file'):''}
      ${writer&&packets.length&&!errors.length&&!valid?action('verifyClient','Contrôler le dossier','shield'):''}
      </div>
      ${checks.filter(f=>f.stage!=='archived').map(f=>`<button type="button" class="btn" data-control="${f.id}">N° ${f.id} · ${f.caseType==='documentPacket'?esc(f.details.reference||'Document'):'Identité et justificatif'} · ${f.caseType==='clientVerification'&&f.stage!=='draft'&&!clientDocumentStatus(row,{caseFiles:checks},today(),f).valid?'À revoir':stages[f.stage]}</button>`).join('')}
    </section>`
  }
  let view={}
  function openProjectLots(id){
    if(!allows('lots')||!find('developments',id))return toast('Lotissement inaccessible.','error')
    view={r:'lots',query:'',filter:'',project:id,offset:0}
    go('lots')
  }
  window.openProjectLots=openProjectLots
  const canDivide=row=>row.status==='Disponible'&&!row.freeze&&!row.held&&!row.geoHold&&row.usageType&&row.usageType!=='Compensation'
  function landEntries(r){
    const entries=canWrite('caseFiles')&&state.caseFiles?window.logisActivities.catalogue():
      (window.logisExCatalog||[]).filter(e=>window.prepareLandDraft&&window.logisLandDraft?.(sessionUser,state.service,e,r))
    return entries.filter(e=>e.module>=9&&e.module<=17&&e.caseType&&caseTools.find(e.caseType)?.link===r)
  }
  function landControls(r,id,row){
    if(!window.logisActivities||state.service==='rental')return ''
    const available=landEntries(r)
    if(!available.length)return ''
    const writer=canWrite('caseFiles')&&state.caseFiles
    const eligible=r==='lots'&&marketable(row)
    const policy=eligible&&(!writer||state.caseFiles.some(c=>c.caseType==='optionPolicy'&&c.linkedId===row.developmentId&&c.stage==='approved'))
    const groups=new Map()
    for(const e of available){
      if(r==='lots'){
        if(row.status==='Inactif'||e.id==='EX252'&&!canDivide(row))continue
        if(row.status==='Vendu'&&['salesTour','salesOption','optionQueue','salesOffer','salesPriceDrop'].includes(e.caseType))continue
        if(e.caseType==='salesOption'&&!policy)continue
      }
      if(!groups.has(e.group))groups.set(e.group,[])
      groups.get(e.group).push(e)
    }
    const related=(writer||[]).filter(c=>c.linkedId===id&&c.stage!=='archived'&&available.some(e=>e.caseType===c.caseType))
    return '<div class="stack" data-land-actions>'+
      (groups.size?'<label>Préparer une opération sur cette fiche<select data-land-operation style="width:100%;min-width:0"><option value="">Choisir une opération…</option>'+
        [...groups].map(([label,items])=>'<optgroup label="'+esc(label)+'">'+items.map(e=>'<option value="'+e.id+'">'+esc(e.title)+' · '+e.id+'</option>').join('')+'</optgroup>').join('')+
        '</select></label><button type="button" class="g-btn" data-prepare-land disabled>'+(writer?'Préparer le dossier':'Préparer un brouillon foncier')+'</button>':'')+
      (eligible&&!policy?
        '<button type="button" class="g-btn" data-option-policy>Définir les conditions du lotissement avant une option</button>':'')+
      (related.length?'<details class="g-related"><summary>Dossiers en cours et visés ('+related.length+')</summary>'+
        related.map(c=>'<button type="button" class="g-link" data-land-file="'+c.id+'">'+esc(caseTools.find(c.caseType).title)+' · n° '+c.id+' · '+({draft:'Brouillon',review:'En revue',approved:'Visé'})[c.stage]+'</button>').join('')+'</details>':'')+'</div>'
  }
  function renderGestion(r) {
    if(view.r!==r) view={r,query:'',filter:'',offset:0}
    const {columns,filter,fields}=schemas[r], panel=document.getElementById('content')
    const clients=r==='contacts'?[...state.contacts,...(allows('crm')?state.prospects||[]:[])
      .filter(p=>p.stage!=='Converti').map(p=>({id:p.id,name:p.name,role:'Prospect',phone:p.phone,email:p.email,crmStage:p.stage}))]:null
    const docs=clients&&clientAlerts()
    if(!docs?.filters.includes(view.documents))view.documents=''
    let options=getField(r,filter)?.options || [...new Set(state[r].map(x=>value(r,x,filter)))]
    if(r==='lots'&&state.lots.some(l=>l.status==='Inactif')&&!options.includes('Inactif'))options=[...options,'Inactif']
    if(!options.includes(view.filter)) view.filter=''
    panel.innerHTML=`<section class="g-panel">
      ${r==='contacts'?`<div class="client-groups" role="group" aria-label="Profils clients">
        ${['',...profiles].map(role=>`<button type="button" data-profile="${role}">${role?role+'s':'Tous'} <b>${clients.filter(x=>!role||x.role===role).length}</b></button>`).join('')}
      </div>${docs?.buttons(false)||''}`:''}
      <div class="g-tools">
        <input type="search" aria-label="Rechercher" placeholder="Rechercher…" value="${esc(view.query)}">
        ${r==='contacts'?'':`<select aria-label="${label(r,filter)}"><option value="">${label(r,filter)} · Tous</option>
        ${options.map(o=>`<option ${view.filter===o?'selected':''}>${esc(o)}</option>`).join('')}</select>`}
        ${r==='lots'?`<select aria-label="Lotissement" data-project><option value="">Tous les lotissements</option>
          ${state.developments.map(d=>`<option value="${d.id}" ${view.project===d.id?'selected':''}>${esc(d.name)} · ${esc(d.city)}</option>`).join('')}
        </select>`:''}
        ${r==='lots'&&state.caseFiles?'<select data-frontage aria-label="Façade"><option value="">Toutes les façades</option><option value="Simple">Simple façade</option><option value="Double">Double façade</option></select><select data-use aria-label="Usage recherché"><option value="">Tous les usages</option><option>Commercial</option><option>Résidentiel</option></select>':''}
        ${r==='contacts'?action('match','Comparer des fiches','search'):''}
        ${r==='lots'&&globalThis.canOpenGeo560?.()?action('geo560','Registre cadastral','search'):''}
        ${r==='lots'&&allows('developments')?action('openProject','Fiche du lotissement','map'):''}
        ${r==='lots'?action('historyLots','Stock à date','calendar'):''}
        ${r==='lots'&&canWrite('lots')?action('importLots','Importer des lots','plus'):''}
        ${r==='lots'?'<select data-stock aria-label="Disponibilité commerciale"><option value="">Tout le stock</option><option value="yes">Vendables</option><option value="no">Libres sous contrôle</option></select><select data-block aria-label="Îlot"><option value="">Tous les îlots</option>'+[...new Set(state.lots.map(l=>l.blockCode).filter(Boolean))].sort().map(code=>`<option>${esc(code)}</option>`).join('')+'</select>':''}
        ${r==='leases'&&canDelete()?action('customize','Personnaliser contrat','settings'):''}
        ${canExport()?action('csv','Exporter', 'download','g-push'):''}
      </div>${r==='lots'?'<div class="lot-overview" aria-live="polite"></div>':''}<div class="g-results"></div></section>`
    const results=panel.querySelector('.g-results')
    const projectFilter=panel.querySelector('[data-project]')
    if(projectFilter) {
      const back=panel.querySelector('[data-action=openProject]')
      const scope=()=>{
        if(back)back.hidden=!view.project
        const blockSelect=panel.querySelector('[data-block]')
        const blocks=new Set(state.lots.filter(l=>l.developmentId===view.project).map(l=>l.blockCode))
        for(const option of blockSelect.options)option.hidden=!!(option.value&&view.project&&!blocks.has(option.value))
        if(blockSelect.selectedOptions[0]?.hidden){blockSelect.value='';view.block=''}
      }
      if(back)back.onclick=()=>showRecord('developments',view.project)
      view.project=Number(projectFilter.value)
      scope()
      projectFilter.onchange=()=>{view.project=Number(projectFilter.value);view.offset=0;scope();draw()}
    }
    if(r==='contacts')panel.querySelector('[data-action=match]').onclick=()=>openClientMatch(view.query)
    const registerButton=r==='lots'&&panel.querySelector('[data-action=geo560]')
    if(registerButton)registerButton.onclick=()=>window.openGeo560(view.project)
    if(r==='lots')panel.querySelector('[data-action=historyLots]').onclick=()=>openStockHistory(view.project)
    const upload=panel.querySelector('[data-action=importLots]')
    if(upload)upload.onclick=()=>openLotImport(view.project)
    const stock=panel.querySelector('[data-stock]'), block=panel.querySelector('[data-block]')
    const frontage=panel.querySelector('[data-frontage]'),use=panel.querySelector('[data-use]')
    const attributes=new Map()
    if(r==='lots'&&state.caseFiles){
      const byLot=new Map()
      for(const c of state.caseFiles){
        if(!['lotEligibility','lotReferences'].includes(c.caseType))continue
        if(!byLot.has(c.linkedId))byLot.set(c.linkedId,[])
        byLot.get(c.linkedId).push(c)
      }
      for(const lot of state.lots)attributes.set(lot.id,logisLand.attributes(lot,byLot.get(lot.id),today()))
    }
    for(const [key,select] of Object.entries({stock,block,frontage,use}))if(select){
      if([...select.options].some(o=>!o.hidden&&o.value===view[key]))select.value=view[key]
      else view[key]=''
      select.onchange=()=>{view[key]=select.value;view.offset=0;draw()}
    }
    if(r==='contacts')for(const b of panel.querySelectorAll('[data-profile]'))b.onclick=()=>{
      view.filter=b.dataset.profile
      view.offset=0
      draw()
    }
    if(r==='contacts')for(const b of panel.querySelectorAll('[data-doc-filter]'))b.onclick=()=>{
      view.documents=b.dataset.docFilter
      view.offset=0
      draw()
    }
    let rows
    function draw() {
      const query=normalize(view.query.trim())
      rows=(clients||state[r]).filter(x=>(r!=='lots'||x.status!=='Inactif'||view.filter==='Inactif') &&
        (!frontage||attributes.get(x.id)?.matches(frontage.value,use.value)) &&
        (!block?.value||x.blockCode===block.value) &&
        (!stock?.value || (x.status==='Disponible' && marketable(x)===(stock.value==='yes'))) && (!view.project || x.developmentId===view.project) && (!view.filter || value(r,x,filter)===view.filter) &&
        (!query || normalize(fields.map(f=>value(r,x,f.key)).join(' ')+' '+(attributes.get(x.id)?.former||'')).includes(query))).reverse()
      if(r==='contacts'){
        for(const b of panel.querySelectorAll('[data-doc-filter]')){
          const key=b.dataset.docFilter
          b.setAttribute('aria-pressed',String(key===view.documents))
          if(key)b.querySelector('b').textContent=rows.filter(x=>docs.statuses.get(x)?.includes(key)).length
        }
        if(view.documents)rows=rows.filter(x=>docs.statuses.get(x)?.includes(view.documents))
        rows.sort((a,b)=>profiles.indexOf(a.role)-profiles.indexOf(b.role)||a.name.localeCompare(b.name,'fr'))
        for(const b of panel.querySelectorAll('[data-profile]'))b.setAttribute('aria-pressed',String(b.dataset.profile===view.filter))
      }
      if(r==='lots'){
        const total=rows.reduce((s,l)=>s+l.area,0)
        const priced=rows.filter(l=>l.price>0)
        const value=priced.reduce((s,l)=>s+l.price,0)
        const area=priced.reduce((s,l)=>s+l.area,0)
        const pending=rows.filter(l=>l.status!=='Vendu'&&(!l.reference||!l.price)).length
        panel.querySelector('.lot-overview').innerHTML=`
          <div><small>Vendables maintenant</small><strong>${rows.filter(marketable).length}</strong></div>
          <div><small>Lots sélectionnés</small><strong>${rows.length} · ${surface(total)}</strong></div>
          <div><small>Prix cumulés hors encaissements</small><strong>${money(value)}</strong></div>
          <div><small>Prix moyen pondéré au m²</small><strong>${area?money(Math.round(value/area)):'—'}</strong></div>
          <div><small>Prix ou référence à compléter</small><strong>${pending} lot${pending===1?'':'s'}</strong></div>`
      }
      const limit=15
      if(view.offset>=rows.length) view.offset=0
      const start=view.offset, end=Math.min(rows.length,start+limit)
      results.innerHTML=rows.length?`<div class="g-scroll"><table class="g-grid">
        <thead><tr>${columns.map(k=>`<th>${label(r,k)}</th>`).join('')}<th></th></tr></thead>
        <tbody>${rows.slice(start,end).map(x=>`<tr data-id="${x.id}" ${x.crmStage?'data-crm="1"':''} tabindex="0">
          ${columns.map(k=>`<td data-label="${label(r,k)}">${display(r,x,k)}${docs&&k==='name'?docs.badge(x):''}${k==='role'&&x.crmStage?' · CRM · '+esc(x.crmStage):''}</td>`).join('')}
          <td><div class="g-row-actions">${x.crmStage?'':rowActions(r,x)}${contract(r)?action('print','Document','print'):icon('chevron',16)}</div></td>
        </tr>`).join('')}</tbody></table></div>
        <div class="g-tail"><span>${start+1}–${end} sur ${rows.length}</span>
        ${rows.length>limit?`<div>${action('prev','Précédent')} ${action('next','Suivant')}</div>`:''}</div>`
        :'<div class="g-empty">'+(state[r].length?'Aucun résultat pour ces critères.':'Aucune fiche enregistrée.')+'</div>'
      if(rows.length>limit) {
        results.querySelector('[data-action=prev]').disabled=!start
        results.querySelector('[data-action=next]').disabled=end===rows.length
      }
    }
    panel.querySelector('input').oninput=e=>{view.query=e.target.value;view.offset=0;draw()}
    if(r!=='contacts')panel.querySelector('select').onchange=e=>{view.filter=e.target.value;view.offset=0;draw()}
    const customBtn=panel.querySelector('[data-action=customize]')
    if(customBtn) customBtn.onclick=()=>typeof window.openDocumentCustomizerModal==='function'&&window.openDocumentCustomizerModal('lease')
    if(canExport())panel.querySelector('[data-action=csv]').onclick=async()=>{
      if(r==='contacts'){
        try{await api('export-check',{method:'POST'})}
        catch(e){return toast(e.message,'error')}
      }
      const quote=v=>'"'+String(v).replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"'
      const table=[fields.map(f=>f.label),...rows.map(x=>fields.map(f=>f.type==='number'?x[f.key]??'':value(r,x,f.key)))]
      if(r==='contacts'&&rows.some(x=>x.crmStage)){
        table[0].push('Source','Étape CRM')
        rows.forEach((x,i)=>table[i+1].push(x.crmStage?'CRM':'Clients',x.crmStage||''))
      }
      if(r==='lots'){
        table[0].push('Vendable','Contrôles en attente')
        rows.forEach((lot,i)=>table[i+1].push(marketable(lot)?'Oui':'Non',lot.status==='Vendu'?'':issues(lot).join(' · ')))
      }
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob(['\ufeff'+table.map(row=>row.map(quote).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
      a.download=r+'-'+today()+'.csv'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),1000)
    }
    results.onclick=e=>{
      const cmd=e.target.closest('button')?.dataset.action, row=e.target.closest('tr[data-id]')
      if(row?.dataset.crm)return canWrite('prospects')?openProspectForm(+row.dataset.id):go('crm')
      if(row&&['edit','delete','rent'].includes(cmd)){
        const id=+row.dataset.id
        return cmd==='edit'?editRecord(r,id):cmd==='delete'?confirmRemoval(r,id):openRentalWizard({propertyId:id})
      }
      if(row) return cmd==='print'?window.printContract(r,+row.dataset.id):showRecord(r,+row.dataset.id)
      if(['next','prev'].includes(cmd)){ view.offset+=cmd==='next'?15:-15;draw() }
    }
    results.onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('tr'))e.target.click()}
    draw()
  }
  const editableRow=(r,row)=>canWrite(r)&&!(r==='lots'&&['Vendu','Inactif'].includes(row.status))&&!row.mergedInto
  const removableRow=(r,row)=>canDelete(r)&&!row.sourceDraftId&&!row.parentLotId&&!row.mergedInto&&!row.mergedFrom&&
    !row.ownerHistory&&(r!=='lots'||row.status==='Disponible')
  const rentable=row=>!!window.openRentalWizard&&!state.transactionOnly&&canWrite('leases')&&!row.mergedInto&&
    !(row.unitCount>1)&&!rentMonths.occupant(state,row.id,today(),today())
  const rowIcon=(key,text,symbol,cls='')=>`<button type="button" class="g-btn g-icon ${cls}" data-action="${key}" aria-label="${text}" title="${text}">${icon(symbol,16)}</button>`
  function rowActions(r,row){
    if(!['properties','contacts','leases'].includes(r))return ''
    const name=esc(title(r,row))
    return (r==='properties'&&rentable(row)?action('rent','Louer','sign'):'')+
      (editableRow(r,row)?rowIcon('edit','Modifier '+name,'edit'):'')+
      (removableRow(r,row)?rowIcon('delete','Supprimer '+name,'trash','g-danger'):'')
  }
  // Les liens connus sont montrés avant la demande. Le serveur garde la décision finale.
  function removalBlockers(r,id){
    const list=[]
    for(const [other,schema] of Object.entries(schemas)){
      const keys=schema.fields.filter(f=>f.source===r).map(f=>f.key)
      for(const x of keys.length?state[other]||[]:[])if(keys.some(k=>x[k]===id))
        list.push(link(other,x.id,title(other,x)+(contract(other)?' · '+value(other,x,'propertyId')+' · '+value(other,x,'term'):'')))
    }
    const receipts=r==='leases'?(state.payments||[]).filter(p=>p.leaseId===id):[]
    for(const p of receipts)list.push(link('payments',p.id,p.receipt+' · '+fmtMonth(p.month)+' · '+money(p.amount)))
    return list
  }
  function confirmRemoval(r,id,back){
    const row=find(r,id)
    if(!row)return
    const blockers=removalBlockers(r,id)
    const advice={properties:'Supprimez d’abord ses baux sans reçu, ou modifiez la fiche. Un bien déjà loué reste dans l’historique.',
      contacts:'Supprimez d’abord les fiches liées, ou modifiez cette fiche pour corriger une erreur.',
      leases:'Un bail déjà encaissé reste dans l’historique. Modifiez sa date de fin pour l’arrêter.'}[r]
    const confirmation=modal(blockers.length?'Suppression impossible pour le moment':'Confirmer la suppression',`
      ${blockers.length?`<p>« ${esc(title(r,row))} » est utilisé par ${blockers.length} fiche${blockers.length>1?'s':''}.${advice?' '+advice:''}</p>
        <div class="g-related">${blockers.slice(0,8).join('')}${blockers.length>8?'<small>et '+(blockers.length-8)+' autres</small>':''}</div>`:
        `<p>Supprimer définitivement la fiche « ${esc(title(r,row))} » ?</p>`}
      <div class="g-error" role="alert"></div><div class="g-actions">
      ${action('cancel',blockers.length?'Fermer':'Annuler')} ${blockers.length?(editableRow(r,row)?action('edit','Modifier la fiche','edit','g-push'):''):action('remove','Supprimer','trash','g-danger g-push')}</div>`,460)
    confirmation.querySelectorAll('[data-source]').forEach(b=>b.onclick=()=>b.dataset.source==='payments'?showReceipt(+b.dataset.id):showRecord(b.dataset.source,+b.dataset.id))
    confirmation.querySelector('[data-action=cancel]').onclick=()=>back?back():closeModal()
    const change=confirmation.querySelector('[data-action=edit]')
    if(change)change.onclick=()=>editRecord(r,id)
    const remove=confirmation.querySelector('[data-action=remove]')
    if(remove)remove.onclick=async()=>{
      remove.disabled=true
      try {
        await removeRow(r,id)
        if(remove.isConnected) closeModal()
        toast('Fiche supprimée')
      } catch(err) {
        remove.disabled=false
        confirmation.querySelector('.g-error').textContent=err.message
      }
    }
  }
  // Échéancier du bail, mois à encaisser en tête.
  function leaseSchedule(row){
    const open=rentMonths.schedule(state,row,today()).filter(m=>m.balance)
    const due=open.filter(m=>m.kind!=='next')
    const prepaid=due.filter(m=>m.advance&&m.kind==='advance')
    const names={late:'En retard',due:'À encaisser',advance:'Payé d’avance',next:'À venir'}
    const list=due.length?due:open.slice(0,1)
    return {label:due.length&&due.length===prepaid.length?'Encaisser l’avance ('+due.length+' mois)':due.length>1?'Encaisser ('+due.length+' mois)':'Encaisser',
      html:`<div class="g-related" data-schedule><strong>Loyers à encaisser${due.length?' · '+money(due.reduce((n,m)=>n+m.balance,0)):''}</strong>
        ${list.length?list.slice(0,6).map(m=>`<span class="g-month">${fmtMonth(m.month)}<small>${names[m.kind]} · échéance du ${fmtDate(m.dueDate)}</small><b>${money(m.balance)}</b></span>`).join('')+
          (list.length>6?'<small>et '+(list.length-6)+' autres mois</small>':''):'<span>Tous les loyers du bail sont encaissés.</span>'}</div>`}
  }
  function showRecord(r,id) {
    const row=find(r,id)
    if(!row) return toast('Fiche introuvable','error')
    const {fields,columns}=schemas[r]
    const related=[]
    const sold=r==='lots' && row.status==='Vendu'
    const inactive=r==='lots' && row.status==='Inactif'
    const resource=['lots','developments','properties','mandates','contacts','leases'].includes(r)?r:undefined
    const editable=resource?editableRow(r,row):canWrite()&&!row.mergedInto
    const removable=removableRow(resource,row)
    const schedule=r==='leases'&&!state.transactionOnly?leaseSchedule(row):null
    for(const [other,schema] of Object.entries(schemas)) {
      const joins=schema.fields.filter(f=>f.source===r)
      if(!joins.length) continue
      for(const x of state[other]) {
        if(joins.some(f=>x[f.key]===id)) related.push(link(other,x.id,title(other,x)+(contract(other)?' · '+value(other,x,'propertyId')+' · '+value(other,x,'term'):'')))
      }
    }
    if(r==='properties'){
      for(const m of state.mandates.filter(m=>m.ownerId===row.ownerId&&!m.propertyId))
        related.push(link('mandates',m.id,'Mandat global · '+value('mandates',m,'term')))
    }
    if(r==='contacts'||r==='properties'){
      for(const v of state.visits.filter(v=>v[r==='contacts'?'clientId':'propertyId']===id))related.push(link('visits',v.id,v.type+' · '+fmtDate(v.date)+' · '+v.status))
      for(const l of state.leases.filter(l=>l[r==='contacts'?'tenantId':'propertyId']===id))related.push(link('deposits',l.id,'Caution et départ · Bail n° '+l.id))
    }
    const project=r==='leases'&&row.sourceDraftId&&state.caseFiles?.find(c=>c.caseType==='tenantDraft'&&c.id===row.sourceDraftId)
    const receipts=r==='leases'?state.payments.filter(p=>p.leaseId===id).reverse():[]
    const keys=[...fields.map(f=>f.key),...columns.filter(k=>computed[k])]
    const node=modal(schemas[r].title+' n° '+id,`
      ${row.mergedInto?'<p>Fusion du '+esc(row.mergedIntoAt||row.mergedAt)+' · '+link('properties',row.mergedInto,'Voir le nouveau bien')+'</p>':''}
      ${row.mergedFrom?'<p>Locaux d’origine · '+row.mergedFrom.map(id=>link('properties',id,'Bien n° '+id)).join(' et ')+'</p>':''}
      ${row.childIds?'<p>Division interne du '+esc(row.divisionDate)+' · '+row.childIds.map(id=>link('lots',id,'Lot enfant n° '+id)).join(' · ')+'</p>':''}
      ${row.parentLotId?'<p>'+link('lots',row.parentLotId,'Voir le lot d’origine n° '+row.parentLotId)+'</p>':''}
      ${row.holderId?'<p>Mutation enregistrée le '+esc(row.holderSince)+' · '+link('contacts',row.holderId,'Titulaire n° '+row.holderId)+'</p>':''}
      ${row.ownerHistory?.map(h=>'<p>'+esc(h.effective)+' · Bailleur n° '+esc(h.from)+' → n° '+esc(h.to)+'</p>').join('')||''}
      ${project&&!state.transactionOnly?action('project','PROJET-'+project.linkedId+'-'+project.details.application+' · Dossier n° '+project.id,'file'):''}
      <dl class="g-list">${keys.map(k=>`<div class="${k==='notes'?'g-wide':''}"><dt>${getField(r,k)?.label||computed[k]}</dt><dd>${display(r,row,k,true)}</dd></div>`).join('')}</dl>
      ${schedule?.html||''}
      ${schedule&&propertyHistory.visible()?propertyHistory.leaseRents(row):''}
      ${r==='properties'&&!row.mergedInto&&propertyHistory.visible()?propertyHistory.property(row):''}
      ${r==='contacts'?clientDocuments(row,editable):''}
      ${r==='contacts'&&allows('scanner')&&(row.idFrontImage||row.idBackImage)?`<details><summary>Pièce d’identité</summary><div class="g-list">${captureImages(identityFaces(row))}</div></details>`:''}
      ${r==='properties'&&allows('scanner')&&row.attachmentCount?`<div data-gallery>${action('gallery','Voir les photos et documents ('+row.attachmentCount+')','camera')}</div>`:''}
      ${r==='developments'?landSummary(row):''}
      ${r==='developments'&&allows('lots')?action('projectLots','Voir les lots de ce lotissement','lots'):''}
      ${r==='lots'||r==='developments'?landControls(r,id,row):''}
      ${r==='lots'&&!sold&&!inactive?'<p class="g-hint">'+(issues(row).map(esc).join(' · ')||'Contrôles de commercialisation satisfaits')+'</p>':''}
      ${sold?'<p class="g-hint">Vente définitive enregistrée</p>':''}
      ${related.length?`<div class="g-related"><strong>Fiches associées</strong>${related.join('')}</div>`:''}
      ${receipts.length?`<details class="g-related"><summary>Reçus de paiement (${receipts.length})</summary>
        ${receipts.map(p=>link('payments',p.id,p.receipt+' · '+fmtMonth(p.month)+' · '+money(p.amount))).join('')}</details>`:''}
      <div class="g-actions">
        ${removable?action('delete','Supprimer','trash','g-danger'):''}
        ${r==='contacts'&&canDelete()?(canExport()?action('rgpd-export','Export RGPD','download'):'')+(canDelete('contacts')?action('rgpd-anon','Anonymiser','shield'):''):''}
        ${contract(r)?action('print','Document','print'):''}
        ${r==='lots'&&canDivide(row)&&state.caseFiles&&canWrite('caseFiles')?action('divide','Préparer la division','plus'):''}
        ${r==='lots'&&canExport()?action('qr','Fiche avec QR','print'):''}
        ${['lots','developments'].includes(r)&&globalThis.canOpenGeo560?.()?action('registry','Registre cadastral','search')+action('registryMap','Carte et GPS','map'):''}
        ${r==='developments'&&state.service!=='rental'&&canWrite('developments')?action('survey','Plan et bornage','map'):''}
        ${r==='developments'&&state.caseFiles?action('works','Avancement technique','file'):''}
        ${r==='properties'&&state.tickets?action('maintenanceBook','Carnet d’entretien','file'):''}
        ${r==='contacts'&&state.service!=='rental'?action('landClient','Dossier foncier','map'):''}
        ${r==='contacts'&&state.caseFiles&&canWrite('caseFiles')&&canExport()?action('share','Partage privé','shield'):''}
        ${r==='developments'?action('simulate','Simuler un découpage','lots'):''}
        ${r==='developments'&&canWrite('lots')&&remainingArea(row)>0?action('newLot','Ajouter un lot','plus'):''}
        ${editable?action('edit','Modifier','edit','g-push'):''}
        ${r==='properties'&&rentable(row)?action('rent','Louer ce bien','sign','g-primary'):''}
        ${r==='leases'?(canWrite()?action('visit','Visite','visit')+action('remind','Relancer','alert')+action('renew','Renouveler','refresh'):'')+action('notice','Avis échéance','file')+action('timeline','Dossier 360°','dashboard')+action('exit','Caution et départ','shield'):''}
        ${r==='leases'&&canWrite('payments')?action('collect',schedule?.label||'Encaisser','wallet','g-primary'):''}
      </div>`,(r==='leases'||r==='properties')&&propertyHistory.visible()?1040:780)
    if(r==='contacts'){
      for(const b of node.querySelectorAll('[data-control]'))b.onclick=()=>openClientControl(id,Number(b.dataset.control))
      for(const [key,fn] of Object.entries({
        completeID:()=>editRecord('contacts',id),
        scanAdmin:()=>{closeModal();go('scanner')},
        packet:()=>newCaseFile('documentPacket',{linkedId:id,details:{version:1}}),
        verifyClient:()=>newCaseFile('clientVerification',{linkedId:id})
      })){
        const button=node.querySelector('[data-action="'+key+'"]')
        if(button)button.onclick=fn
      }
    }
    node.querySelectorAll('[data-source]').forEach(b=>b.onclick=()=>b.dataset.source==='visits'?openVisit(+b.dataset.id):b.dataset.source==='deposits'?openDeposit(+b.dataset.id):b.dataset.source==='payments'?showReceipt(+b.dataset.id):showRecord(b.dataset.source,+b.dataset.id))
    const rentButton=node.querySelector('[data-action=rent]')
    if(rentButton)rentButton.onclick=()=>openRentalWizard({propertyId:id})
    const gallery=node.querySelector('[data-gallery]')
    if(gallery)gallery.querySelector('button').onclick=async()=>{
      try{
        const full=await api('properties/'+id)
        gallery.innerHTML=captureImages(propertyImages(full.attachments||[]))||'Aucune pièce disponible.'
      }catch(err){toast(err.message,'error')}
    }
    const projectLots=node.querySelector('[data-action=projectLots]')
    if(projectLots)projectLots.onclick=()=>openProjectLots(id)
    const operation=node.querySelector('[data-land-operation]')
    if(operation){
      const prepare=node.querySelector('[data-prepare-land]')
      operation.onchange=()=>{prepare.disabled=!operation.value}
      prepare.onclick=()=>{
        const entry=landEntries(r).find(e=>e.id===operation.value)
        if(!entry||caseTools.find(entry.caseType)?.link!==r)return toast('Opération inaccessible.','error')
        const defaults={
          EX252:{former:row.number,change:'Projet de division'},
          EX295:{status:'Absence'},EX297:{status:'Prévue'},
          EX312:{kind:'Réservation'},EX314:{kind:'Réservation'},
          EX315:{operation:'Substitution'},EX316:{operation:'Bénéficiaire'},EX319:{operation:'Passage en vente'},
          EX317:{initiator:'Client'},EX318:{initiator:'Agence'},
          EX329:{result:'En attente'},EX330:{result:'Levée'},EX331:{result:'Défaillante'}
        }
        const initial={originEx:entry.id,linkedId:id,details:defaults[entry.id]}
        if(window.logisLandDraft?.(sessionUser,state.service,entry,r))return prepareLandDraft(entry,initial)
        newCaseFile(entry.caseType,initial)
      }
    }
    const policy=node.querySelector('[data-option-policy]')
    if(policy)policy.onclick=()=>newCaseFile('optionPolicy',{linkedId:row.developmentId})
    for(const b of node.querySelectorAll('[data-land-file]'))b.onclick=()=>openExistingCase(Number(b.dataset.landFile))
    for(const name of ['registry','registryMap']){
      const button=node.querySelector('[data-action='+name+']')
      if(button)button.onclick=()=>openGeo560(r==='lots'?row.developmentId:id,{lotId:r==='lots'?id:null,tab:name==='registryMap'?'map':undefined})
    }
    const divide=node.querySelector('[data-action=divide]')
    if(divide)divide.onclick=()=>newCaseFile('lotReferences',{originEx:'EX252',linkedId:id,details:{former:row.number,change:'Projet de division'}})
    const source=node.querySelector('[data-action=project]')
    if(source)source.onclick=()=>openLeaseSource(project.id)
    const newLot=node.querySelector('[data-action=newLot]')
    for(const [name,handler] of Object.entries({qr:()=>printLotQr(row),survey:()=>openSurvey(row),works:()=>openWorksReport(id),maintenanceBook:()=>openMaintenanceBook(id),share:()=>openClientSharing(row)})){
      const button=node.querySelector('[data-action='+name+']')
      if(button)button.onclick=handler
    }
    if(r==='developments')node.querySelector('[data-action=simulate]').onclick=()=>openLandSimulation(row,remainingArea(row))
    if(newLot)newLot.onclick=()=>editRecord('lots',null,{developmentId:id})
    const landClient=node.querySelector('[data-action=landClient]')
    if(landClient)landClient.onclick=()=>landPilot.client(id)
    if(editable)node.querySelector('[data-action=edit]').onclick=()=>editRecord(r,id)
    if(r==='contacts'&&canDelete()){
      if(canExport())node.querySelector('[data-action=rgpd-export]').onclick=()=>exportContactRgpd(id)
      if(canDelete('contacts'))node.querySelector('[data-action=rgpd-anon]').onclick=()=>anonymizeContactRgpd(id,()=>closeModal())
    }
    if(contract(r)) node.querySelector('[data-action=print]').onclick=()=>window.printContract(r,id)
    if(r==='leases'){
      if(canWrite()){
        node.querySelector('[data-action=visit]').onclick=()=>editVisit(null,id)
        node.querySelector('[data-action=remind]').onclick=()=>openReminderModal(id)
        node.querySelector('[data-action=renew]').onclick=()=>renewLeaseModal(id)
      }
      node.querySelector('[data-action=notice]').onclick=()=>window.printRentNotice(id)
      node.querySelector('[data-action=timeline]').onclick=()=>openLeaseTimeline(id)
      node.querySelector('[data-action=exit]').onclick=()=>openDeposit(id)
    }
    if(r==='leases'&&canWrite('payments')) node.querySelector('[data-action=collect]').onclick=()=>collect(id)
    if(removable)node.querySelector('[data-action=delete]').onclick=()=>confirmRemoval(r,id,()=>showRecord(r,id))
  }
  function control(f,v) {
    const attrs=`name="${f.key}" ${f.optional?'':'required'}`
    if(f.identity)return `<select ${attrs}><option value="">Sélectionner…</option>${logisIdTypes.options(v)}</select>`
    const initial=esc(String(v??''))
    const options=f.source?state[f.source].filter(x=>!x.mergedInto&&(!f.role||x.role===f.role))
        .map(x=>[x.id,x.name+' · '+(x.phone||x.city)]):f.options?.map(s=>[s,s])
    if(options) return `<select ${attrs}><option value="">${options.length?'Sélectionner…':'Aucune fiche disponible'}</option>
      ${options.map(([k,t])=>`<option value="${esc(String(k))}" ${String(k)===String(v)?'selected':''}>${esc(t)}</option>`).join('')}</select>
      ${!options.length&&!f.optional?`<small>À créer au préalable · ${f.role||schemas[f.source].title}</small>`:''}`
    if(f.type==='geo') {
      const regions = window.ciGeo?.regions || {}
      const regionsList = Object.keys(regions)
      return `<div class="g-geo">
        <select name="region" data-region="${f.key}"><option value="">Région…</option>
          ${regionsList.map(r=>`<option value="${esc(r)}">${esc(r)}</option>`).join('')}
        </select>
        <select name="town" data-town="${f.key}" disabled><option value="">Ville…</option></select>
        <select name="commune" data-commune="${f.key}" disabled><option value="">Commune…</option></select>
        <input type="hidden" name="${f.key}" value="${initial}">
        <button type="button" class="geo-btn" data-geo-btn="${f.key}">
          ${navigator.geolocation ? '📍 Géolocaliser' : 'Géolocalisation non supportée'}
        </button>
        <div class="geo-status" data-geo-status="${f.key}"></div>
      </div>`
    }
    if(f.type==='textarea') return `<textarea ${attrs} rows="3">${initial}</textarea>`
    const bounds=f.type==='number'?`min="${f.min}" step="${f.step}" ${f.max?'max="'+f.max+'"':''}`:''
    return `<input type="${f.type}" ${attrs} value="${initial}" ${bounds}>`
  }
  function bindLot(form,initial,id) {
    const {developmentId,area,price,status,clientId,reference}=form.elements
    const hint=form.querySelector('[data-lot-hint]')
    const reserved=initial.status==='Réservé'&&id
    if(reserved||initial.freeze&&id){
      const locked=['developmentId','number','area','phaseCode','blockCode','idufci','cadastralRef']
      if(reserved)locked.push('price','usageType')
      for(const field of locked)form.elements[field].disabled=true
    }
    const submit=form.querySelector('[type=submit]')
    const update=()=>{
      const project=find('developments',Number(developmentId.value))
      const selling=status.value==='Vendu'
      clientId.required=status.value!=='Disponible'
      clientId.disabled=!clientId.required || (initial.status==='Réservé' && !!initial.clientId)
      reference.required=selling
      price.min=selling?1:0
      submit.textContent=selling?'Confirmer la vente définitive':'Enregistrer'
      const details=[]
      if(reserved)details.push('Le prix et les références du lot sont verrouillés tant que la réservation est active.')
      if(initial.freeze&&id)details.push('Le gel doit être levé et enregistré avant toute modification de l’emprise.')
      if(id&&clientId.required&&status.value!==initial.status){
        if(initial.geoHold)details.push('Contrôle cadastral en attente ou opposition.')
        if(reserved&&initial.reservedPlanRevision!==(project?.planRevision??0))details.push('Plan modifié, réservation à réexaminer.')
        const buyer=Number(clientId.value)||null
        const locks=globalThis.logisOptionLock?.({...initial,clientId:buyer},state.caseFiles,today())||[]
        if(locks.length)details.push(...locks)
        else if(initial.held&&!state.caseFiles)details.push('Engagement en cours. La direction doit vérifier le bénéficiaire.')
      }
      if(project){
        details.push(...logisLand.reasons(project,{price:price.valueAsNumber||0,freeze:form.elements.freeze.value,usageType:form.elements.usageType.value},state.mandates,today()))
        const remaining=remainingArea(project,id)
        area.max=remaining
        details.push('Surface attribuable · '+surface(remaining))
        if(area.valueAsNumber>remaining)details.push('Dépassement de '+surface(area.valueAsNumber-remaining))
        else if(area.valueAsNumber>0)details.push('Après attribution · '+surface(remaining-area.valueAsNumber))
      } else area.removeAttribute('max')
      if(area.valueAsNumber>0 && price.valueAsNumber>0)
        details.push('Prix au m² · '+money(Math.round(price.valueAsNumber/area.valueAsNumber)))
      if(selling)details.push('Hors connexion, seule une intention locale est conservée. Vérifiez le stock en ligne avant de confirmer. Client, prix positif et référence foncière obligatoires. La vente sera verrouillée.')
      else if(status.value==='Réservé')details.push('Client obligatoire. Libérez le lot avant de changer de client.')
      else if(initial.status==='Réservé')details.push('Enregistrer libérera le lot et retirera le client.')
      hint.textContent=details.join(' • ')
      hint.hidden=!details.length
    }
    form.addEventListener('input',update)
    update()
  }
  function captureImages(images,editable=false) {
    return images.map(({image,label,key})=>{
      if(!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image))return ''
      return `<figure style="margin:0;min-width:0"><img src="${esc(image)}" alt="${esc(label)}" style="width:100%;object-fit:contain;max-height:300px">
        <figcaption>${esc(label)} ${editable?`<button type="button" class="g-btn" data-remove-image="${key}">Retirer</button>`:''}</figcaption></figure>`
    }).join('')
  }
  const identityFaces=record=>[
    {label:'Recto',key:'idFrontImage',image:record.idFrontImage},
    {label:'Verso',key:'idBackImage',image:record.idBackImage}
  ]
  const propertyImages=items=>items.map((item,key)=>({key,image:item.image,label:item.category==='photo'?'Photo':'Document'}))
  function bindCaptures(form,r,initial) {
    const changes={}
    const area=form.querySelector('[data-captures]')
    if(!area)return changes
    const person=r==='contacts'
    const owner=sessionUser
    const active=()=>sessionUser===owner&&canWrite(r)
    const current={...initial}
    if(person&&!initial.id)for(const key of ['idFrontImage','idBackImage']){
      if(current[key])changes[key]=current[key]
    }
    let attachments=[...(initial.attachments||[])]
    let revision=initial.attachmentRevision||0
    let lastCompression=''
    const render=()=>{
      area.innerHTML=`<div class="g-actions">
        ${person?action('id_card','Scanner une pièce','camera')+action('qr_identity','Afficher le QR du PC','phone')+logisIdentityFaces.actions(current)+logisIdentityFaces.files():
          action('photo','Photo du bien','camera')+action('document','Numériser un document','file')}
        </div>${person?'<small>La photo remplace uniquement la face choisie. Le scan complet permet aussi la lecture des champs.</small>':'<small>4 images maximum. Pour une série, les images sont jointes au premier bien.</small>'}
        ${lastCompression?`<small role="status">Dernier ajout · ${esc(lastCompression)}</small>`:''}
        <div class="g-list">${captureImages(person?identityFaces(current):propertyImages(attachments),true)}</div>`
    }
    const storeAttachments=()=>{
      changes.attachments=attachments
      changes.attachmentRevision=revision
      render()
    }
    const restore=()=>{
      if(!active())return
      modal((initial.id?'Modifier':'Ajouter')+' · '+schemas[r].title,'',620).append(form)
    }
    area.onclick=async e=>{
      const button=e.target.closest('button')
      if(!button||!active()||!allows('scanner'))return
      const {action:category,removeImage:key,scanFace:target,fileFace}=button.dataset
      if(fileFace)return logisIdentityFaces.pick(image=>{
        if(!active()||!form.isConnected)return
        changes[fileFace]=current[fileFace]=image
        lastCompression=''
        render()
        toast('Image ajoutée. Enregistrez pour confirmer le changement.')
      })
      if(category==='load'){
        button.disabled=true
        try{
          const full=await api('properties/'+initial.id)
          if(!active()||!allows('scanner'))return
          attachments=[...(full.attachments||[])]
          revision=full.attachmentRevision||0
          render()
        }catch(err){button.disabled=false;toast(err.message,'error')}
        return
      }
      if(key!==undefined){
        lastCompression=''
        if(person){changes[key]=current[key]=null;render()}
        else {attachments.splice(Number(key),1);storeAttachments()}
        return
      }
      if(!person && attachments.length>=4)return toast('Retirez une image avant d’en ajouter une autre.','error')
      openIdScannerModal({
        category:target?'document':category==='qr_identity'?'id_card':category,startMobile:category==='qr_identity',title:button.textContent.trim(),onCancel:restore,
        onExtracted:(fields,front,back,compressionInfo)=>{
          if(!active())return
          restore()
          if(!allows('scanner'))return
          if(!person){
            const image=front||fields.imageDataUrl
            if(!image)return toast('Aucune image reçue.','error')
            lastCompression=compressionInfo||''
            attachments.push({category,image})
            return storeAttachments()
          }
          const controls=form.elements
          const record={...current,idNumber:controls.idNumber.value,idType:controls.idType.value}
          const patch=logisIdentityFaces.changes(record,fields,front,back,target)
          if(!patch)return
          lastCompression=compressionInfo||''
          for(const key of ['idFrontImage','idBackImage']){
            if(Object.hasOwn(patch,key))changes[key]=current[key]=patch[key]
          }
          if(!target){
            for(const key of ['lastName','firstName','birthDate','birthPlace','nationality','idType','idNumber','address','email','phone']){
              if(fields[key]||Object.hasOwn(patch,key))controls[key].value=fields[key]||patch[key]
            }
            if(fields.expiryDate||fields.idExpiry||Object.hasOwn(patch,'idExpiry'))
              controls.idExpiry.value=fields.expiryDate||fields.idExpiry||''
            if(fields.firstName&&fields.lastName||!controls.name.value.trim()&&(fields.firstName||fields.lastName))
              controls.name.value=[controls.firstName.value,controls.lastName.value].filter(Boolean).join(' ')
          }
          render()
          toast(target?'Photo ajoutée. Enregistrez pour confirmer le changement.':'Vérifiez les informations lues avant d’enregistrer.')
        }
      })
    }
    if(!person&&initial.attachmentCount)area.innerHTML=action('load','Gérer les pièces du bien ('+initial.attachmentCount+')','file')
    else render()
    return changes
  }
  // Le bien se choisit parmi ceux du propriétaire qui sont libres sur toute la période.
  function bindFreeProperties(form,id,initial){
    const {ownerFilter,propertyId,tenantId,start,end}=form.elements
    const hint=form.querySelector('[data-stock-hint]')
    const names=new Map(state.contacts.map(c=>[c.id,c.name]))
    ownerFilter.value=''
    // Durée d’un an renouvelable : l’échéance suit la date d’entrée. Un bail existant reste corrigeable.
    let automatic=!id&&!initial.end
    if(automatic){
      end.readOnly=true
      const label=end.closest('label')?.firstChild
      if(label?.nodeType===3)label.textContent='Échéance · 1 an, renouvelable'
    }
    const refresh=()=>{
      if(automatic&&/^\d{4}-\d\d-\d\d$/.test(start.value))end.value=rentMonths.yearEnd(start.value)
      const from=start.value||today(),to=end.value>=from?end.value:from
      const free=rentMonths.freeProperties(state,{start:from,end:to,exceptId:id})
      const counts=new Map()
      for(const p of free)counts.set(p.ownerId,(counts.get(p.ownerId)||0)+1)
      const chosen=Number(propertyId.value||initial.propertyId)||0
      let ownerId=Number(ownerFilter.value||(chosen&&!ownerFilter.dataset.ready?find('properties',chosen)?.ownerId:0))
      const owners=[...new Set(state.properties.filter(p=>!p.mergedInto).map(p=>p.ownerId))]
        .sort((a,b)=>(counts.get(b)||0)-(counts.get(a)||0)||String(names.get(a)).localeCompare(String(names.get(b)),'fr'))
      ownerFilter.innerHTML='<option value="">Tous les propriétaires · '+free.length+' bien'+(free.length>1?'s':'')+' libre'+(free.length>1?'s':'')+'</option>'+
        owners.map(key=>`<option value="${key}" ${key===ownerId?'selected':''}>${esc(names.get(key)||'Propriétaire')} · ${counts.get(key)?counts.get(key)+' libre'+(counts.get(key)>1?'s':''):'aucun bien libre'}</option>`).join('')
      ownerFilter.dataset.ready='1'
      const listed=free.filter(p=>!ownerId||p.ownerId===ownerId)
      const current=chosen&&find('properties',chosen)
      const occupied=current&&!free.includes(current)
      const keep=current&&(!ownerId||current.ownerId===ownerId)
      propertyId.innerHTML='<option value="">'+(listed.length?'Sélectionner un bien libre…':'Aucun bien libre sur cette période')+'</option>'+
        (keep&&occupied?`<option value="${chosen}">${esc(current.name)} · non disponible</option>`:'')+
        listed.map(p=>`<option value="${p.id}">${esc([p.name,p.type,p.city].filter(Boolean).join(' · '))} · ${money(p.rent)}${ownerId?'':' · '+esc(names.get(p.ownerId)||'')}</option>`).join('')
      propertyId.value=keep?String(chosen):''
      const busy=keep&&occupied&&rentMonths.occupant(state,chosen,from,to,id)
      const message=keep&&occupied?(busy?'Bien déjà loué du '+fmtDate(busy.start)+' au '+fmtDate(busy.end)+'. Choisissez un bien libre ou une autre période.':
        current.unitCount>1?'Séparez d’abord les '+current.unitCount+' biens de cette fiche avant de les louer.':'Ce bien ne peut pas être loué sur cette période.'):''
      propertyId.setCustomValidity(message)
      const property=keep&&!occupied&&current
      hint.textContent=message||(property?'Bailleur · '+(names.get(property.ownerId)||'—')+' · '+[property.address,property.city].filter(Boolean).join(', '):
        listed.length+' bien'+(listed.length>1?'s':'')+' libre'+(listed.length>1?'s':'')+' du '+fmtDate(from)+' au '+fmtDate(to)+'. Les biens déjà loués ne sont pas proposés.')
      hint.classList.toggle('g-error',!!message)
      for(const option of tenantId.options){
        const tenant=Number(option.value)
        if(!tenant)continue
        option.dataset.name||=option.textContent
        const lease=leaseOccupancy.conflict(state,{id,tenantId:tenant,start:from,end:to})
        option.textContent=option.dataset.name+(lease?' · déjà locataire de '+(find('properties',lease.propertyId)?.name||'un autre bien'):'')
      }
    }
    end.addEventListener('input',()=>{automatic=false})
    for(const field of [start,end,ownerFilter])field.addEventListener('change',refresh)
    propertyId.addEventListener('change',refresh)
    refresh()
  }
  function bindAdvance(form){
    const {advance,rent,start,end}=form.elements
    const hint=document.createElement('small')
    hint.dataset.advanceHint=''
    hint.setAttribute('aria-live','polite')
    advance.after(hint)
    const update=()=>{
      const list=start.value&&end.value>=start.value?rentMonths.advance({start:start.value,end:end.value,rent:Number(rent.value),advance:Number(advance.value)}):[]
      hint.textContent=list.length?'Règle '+list.map(a=>fmtMonth(a.month)+(a.amount<Number(rent.value)?' en partie':'')).join(', ')+'.':'Aucun loyer payé d’avance.'
    }
    form.addEventListener('input',update)
    form.addEventListener('change',update)
    update()
  }
  function editRecord(r,id=null,defaults={}) {
    const expectedVersion=id?state.editVersions?.[r]?.[id]:undefined
    if(!canWrite(['lots','developments','properties','mandates','contacts','leases'].includes(r)?r:undefined))return id?showRecord(r,id):undefined
    const {title}=schemas[r]
    const fields=schemas[r].fields.filter(f=>r!=='mandates'||f.key!=='propertyId')
    const tarifs=state.agency[0].tarifs
    let initial=id?find(r,id):{...tarifsFiche(r,tarifs),...defaults,start:defaults.start||today(),status:defaults.status||'Disponible'}
    if(!id&&r==='lots'&&!initial.developmentId&&view.r==='lots'&&view.project)initial.developmentId=view.project
    if(!id&&r==='contacts'&&view.r===r&&view.filter&&!initial.role)initial.role=view.filter
    if(!initial) return toast('Fiche introuvable','error')
    if(r==='lots' && ['Vendu','Inactif'].includes(initial.status) && id)return showRecord(r,id)
    if(r==='properties')initial={...(initial.type?layoutModel.normalize(initial):initial),unitCount:initial.unitCount||1}
    if(r==='mandates' && !initial.ownerId)initial={...initial,ownerId:find('properties',initial.propertyId)?.ownerId}
    const fromProject=r==='leases'&&initial.sourceDraftId
    if(fromProject&&!id&&(!canWrite('caseFiles')||state.transactionOnly))return toast('Projet de bail inaccessible.','error')
    const historical=r==='mandates' && id && initial.propertyId && initial.scope!=='owner_all'
    const node=modal((id?'Modifier':fromProject?'Projet':'Ajouter')+' · '+title,`
      <form class="g-form">
        ${fromProject&&!id?`<p class="g-hint g-wide" data-draft-reference>${esc(initial.projectRef)} · Dossier n° ${initial.sourceDraftId}. Complétez la date de fin et vérifiez les montants. L’enregistrement crée un bail sans signature automatique.</p>`:''}
        ${r==='developments'?'<p class="g-hint">Le visa interne ne vaut pas titre foncier. Toute modification du plan ou de son emprise exige un nouveau visa. Ne compter ici que les voies et équipements situés hors lots.</p>':''}
        ${['contacts','properties'].includes(r)&&allows('scanner')?'<div class="g-wide" data-captures></div>':''}
        ${r==='leases'&&!fromProject?`<label class="g-wide">Propriétaire
          <select name="ownerFilter" aria-describedby="lease-stock"><option value="">Tous les propriétaires</option></select>
          <small id="lease-stock" data-stock-hint aria-live="polite"></small></label>`:''}
        ${fields.map(f=>`${r==='properties'&&f.key==='rooms'?'<div class="g-wide" data-layout><strong>Composition par logement</strong><p aria-live="polite" data-room-summary></p><div data-room-presets style="display:flex;gap:6px;flex-wrap:wrap"></div></div>':''}<label class="${f.type==='textarea'?'g-wide':''}">${f.label}${f.optional?'':' *'}${control(f,initial[f.key])}</label>`).join('')}
        ${r==='properties'&&id&&initial.unitCount>1?`<label class="g-wide">Fiche regroupée<select name="division">
          <option value="">Conserver cette fiche</option><option value="split">Séparer les ${initial.unitCount} biens · conserver les dossiers sur le premier</option>
        </select></label>`:''}
        ${r==='properties'||r==='mandates'?'<p class="g-hint" data-preview aria-live="polite"></p>':''}
        ${r==='lots'?'<p class="g-hint" data-lot-hint aria-live="polite"></p>':''}
        ${r==='leases'?'<p class="g-hint">Vérifiez les montants proposés avant signature. Pour l’habitation, le dépôt et l’avance sont limités chacun à deux mois de loyer. L’avance règle les loyers des premiers mois, elle ne s’y ajoute pas. Pour les locaux commerciaux, le modèle de bail professionnel OHADA (AUDCG) est généré automatiquement.</p>':''}
        <div class="g-error" role="alert"></div>
        <div class="g-actions">${action('cancel','Annuler')}<button type="submit" class="g-btn g-primary g-push">Enregistrer</button></div>
      </form>`,620)
    const form=node.querySelector('form')
    form.querySelector('[data-action=cancel]').onclick=()=>closeModal()
    const captures=bindCaptures(form,r,initial)
    if(r==='contacts'){
      if(defaults.role===owner)form.elements.role.disabled=true
      form.elements.birthDate.max=today()
    }
    if(!id)bindTarifs(form,r,tarifs)
    if(!['manager','superadmin'].includes(sessionUser.role)){
      for(const key of ['visa','landRight'])if(form.elements[key])form.elements[key].disabled=true
      if(initial.freeze && form.elements.freeze)form.elements.freeze.disabled=true
    }
    if(r==='lots')bindLot(form,initial,id)
    if(r==='properties'){
      const {unitCount,rooms,type,rent,division}=form.elements
      unitCount.readOnly=!!id
      const inputs=form.elements
      const roomSummary=form.querySelector('[data-room-summary]')
      const presets=form.querySelector('[data-room-presets]')
      const read=()=>Object.fromEntries(['type',...Object.keys(layoutModel.labels)].map(k=>[k,inputs[k].value]))
      const describe=()=>{
        const {row,errors}=layoutModel.prepare(read())
        roomSummary.textContent=type.value?(errors[0]||layoutModel.summary(row)):'Choisissez le type de bien pour configurer les pièces.'
        roomSummary.style.color=type.value&&errors.length?'var(--danger, #b42318)':''
      }
      function updateCount(){
        if(!layoutModel.multiple(type.value)||!rooms.value)return
        const living=Number(inputs.salons.value)||1
        inputs.salons.value=living>=Number(rooms.value)?1:living
        inputs.bedrooms.value=Math.max(0,Number(rooms.value)-Number(inputs.salons.value))
      }
      function configure(changed=false){
        const kind=type.value,studio=kind==='Studio',multiple=layoutModel.multiple(kind)
        const fixed=layoutModel.preset(kind)
        const previousRooms=Number(rooms.value)
        rooms.min=layoutModel.minimum(kind)
        for(const key of Object.keys(layoutModel.labels)){
          const input=inputs[key]
          input.readOnly=Object.hasOwn(fixed,key)
          if(input.readOnly)input.value=fixed[key]
          const hide=(kind==='Commerce'||studio)&&['bedrooms','salons'].includes(key)
          input.closest('label').style.display=hide?'none':''
          if(hide&&!input.readOnly)input.value=''
        }
        if(studio)inputs.terraces.max=1
        else inputs.terraces.removeAttribute('max')
        if(multiple&&changed){
          rooms.value=Math.max(2,previousRooms)
          updateCount()
        }else if(kind==='Commerce'&&!rooms.value)rooms.value=1
        presets.replaceChildren()
        if(multiple)for(const count of [2,3,4,5]){
          const button=document.createElement('button')
          button.type='button'
          button.className='g-btn'
          button.dataset.rooms=count
          button.textContent=count+' pièces'
          button.onclick=()=>{
            rooms.value=count
            inputs.salons.value=1
            updateCount()
            describe()
          }
          presets.append(button)
        }
        describe()
      }
      type.addEventListener('change',()=>configure(true))
      form.addEventListener('input',event=>{
        const name=event.target.name
        if(layoutModel.multiple(type.value)){
          if(name==='rooms')updateCount()
          if(['salons','bedrooms'].includes(name)&&inputs.salons.value&&inputs.bedrooms.value)
            rooms.value=Number(inputs.salons.value)+Number(inputs.bedrooms.value)
        }
        describe()
      })
      configure()
      const preview=()=>{
        const count=unitCount.valueAsNumber||1
        const split=count>1 && (!id || division?.value==='split')
        form.querySelector('[data-preview]').textContent=split
          ? count+' fiches numérotées et louables séparément · Loyer mensuel total à pleine occupation : '+money(count*Number(rent.value))
          : 'Les caractéristiques et le loyer sont indiqués pour un seul bien.'
        form.querySelector('[type=submit]').textContent=split?(id?'Séparer':'Créer')+' les '+count+' biens':'Enregistrer'
      }
      form.addEventListener('input',preview)
      preview()
    }
    if(r==='mandates'){
      const {ownerId,commission}=form.elements
      ownerId.disabled=!!id
      const preview=()=>{
        const properties=state.properties.filter(p=>!p.mergedInto&&p.ownerId===Number(ownerId.value))
        const rent=properties.reduce((sum,p)=>sum+p.rent*(p.unitCount||1),0)
        form.querySelector('[data-preview]').textContent=historical
          ? 'Mandat historique limité à '+find('properties',initial.propertyId)?.name
          : 'Tous les biens actuels et futurs du propriétaire.'+(ownerId.value?
            ' Parc actuel : '+properties.reduce((n,p)=>n+(p.unitCount||1),0)+' biens · Loyers mensuels : '+money(rent)+
            ' · Commission si tout est encaissé : '+money(Math.round(rent*Number(commission.value)/100)):'')
      }
      form.addEventListener('input',preview)
      preview()
    }
    if(r==='leases') {
      leaseOccupancy.bind(form,id)
      if(fromProject){
        form.elements.propertyId.disabled=true
        form.elements.tenantId.disabled=true
        form.elements.start.readOnly=true
        if(!id){
          form.elements.rent.dispatchEvent(new Event('input'))
          form.querySelector('[type=submit]').textContent='Créer le bail sans signature'
        }
      }
      form.elements.propertyId.onchange=e=>{
        const prop=find('properties',+e.target.value)
        form.elements.rent.value=prop?.rent??''
        form.elements.deposit.value=""
        form.elements.advance.value=""
        form.elements.rent.dispatchEvent(new Event('input',{bubbles:true}))
      }
      form.elements.rent.oninput=e=>{
        const rent=Number(e.target.value)
        if(rent>0){
          if(!form.elements.deposit.value) form.elements.deposit.value=Math.round(rent*2)
          if(!form.elements.advance.value) form.elements.advance.value=Math.round(rent*2)
        }
      }
      if(!fromProject)bindFreeProperties(form,id,initial)
      bindAdvance(form)
    }
    if(contract(r)) {
      form.elements.start.onchange=()=>{form.elements.end.min=form.elements.start.value}
      form.elements.start.onchange()
    }
    if(r==='properties'||r==='developments') {
      form.querySelectorAll('[data-region]').forEach(el=>{
        const key=el.dataset.region
        const town = form.querySelector('[data-town="'+key+'"]')
        const commune = form.querySelector('[data-commune="'+key+'"]')
        const hiddenInput = form.querySelector('[name="'+key+'"]')
        const fillTowns = (region, keepValue) => {
          const towns = region ? (window.ciGeo?.regions?.[region] || {}) : {}
          const townList = Object.keys(towns)
          town.innerHTML = `<option value="">Ville…</option>${townList.map(t=>`<option value="${esc(t)}">${esc(t)}</option>`).join('')}`
          town.disabled = townList.length===0
          commune.innerHTML = '<option value="">Commune…</option>'
          commune.disabled = true
          if (!keepValue) hiddenInput.value = ''
        }
        el.onchange=e=>{ fillTowns(e.target.value, false) }
        const savedCity = hiddenInput.value.trim()
        let matched = false
        if (savedCity && window.ciGeo?.regions) {
          outer: for (const [regName, townsObj] of Object.entries(window.ciGeo.regions)) {
            for (const [townName, townData] of Object.entries(townsObj || {})) {
              const commList = townData?.quartiers ? Object.keys(townData.quartiers) : (townData?.communes || [])
              if (townName === savedCity || commList.includes(savedCity)) {
                el.value = regName
                fillTowns(regName, true)
                town.value = townName
                town.disabled = false
                commune.innerHTML = `<option value="">Commune…</option>${commList.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('')}`
                commune.disabled = commList.length===0
                if (commList.includes(savedCity)) commune.value = savedCity
                matched = true
                break outer
              }
            }
          }
        }
        if (!matched) fillTowns(el.value, Boolean(savedCity))
      });
      form.querySelectorAll('[data-town]').forEach(el=>{
        el.onchange=e=>{
          const key=e.target.dataset.town; const commune = form.querySelector('[data-commune="'+key+'"]');
          const selected = el.value;
          const region = form.querySelector('[data-region="'+key+'"]').value;
          const townData = window.ciGeo?.regions?.[region]?.[selected];
          const commList = townData?.quartiers ? Object.keys(townData.quartiers) : (townData?.communes || []);
          commune.innerHTML = `<option value="">Commune…</option>${commList.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('')}`;
          commune.disabled = commList.length===0;
          form.querySelector('[name="'+key+'"]').value = selected || '';
          commune.value = '';
        };
      });
      form.querySelectorAll('[data-commune]').forEach(el=>{
        el.onchange=e=>{
          const key=e.target.dataset.commune;
          const comm = el.value;
          const region = form.querySelector('[data-region="'+key+'"]').value;
          const town = form.querySelector('[data-town="'+key+'"]').value;
          const quartiers = window.ciGeo?.regions?.[region]?.[town]?.quartiers?.[comm] || [];
          const input = form.querySelector('[name="'+key+'"]');
          input.value = comm;
        };
      });
      form.querySelectorAll('[data-geo-btn]').forEach(btn=>{
        btn.onclick=()=>{
          const key = btn.dataset.geoBtn;
          const statusEl = form.querySelector('[data-geo-status="'+key+'"]');
          const region = form.querySelector('[data-region="'+key+'"]');
          const town = form.querySelector('[data-town="'+key+'"]');
          const commune = form.querySelector('[data-commune="'+key+'"]');
          const hiddenInput = form.querySelector('[name="'+key+'"]');
          btn.disabled = true;
          btn.innerHTML = '📡 Recherche GPS…';
          if(statusEl){ statusEl.textContent = 'Acquisition GPS en temps réel…'; statusEl.style.color = '#064E3B'; }
          window.getGeolocation((result) => {
            btn.disabled = false;
            btn.innerHTML = '📍 Géolocaliser';
            if(result.error){
              if(statusEl){ statusEl.textContent = result.error; statusEl.style.color = '#dc2626'; }
              toast(result.error, 'error');
              return;
            }
            const { latitude, longitude, accuracy } = result.coordinates;
            if(form.elements.latitude) form.elements.latitude.value = latitude;
            if(form.elements.longitude) form.elements.longitude.value = longitude;
            const resolvedCity = result.commune || result.city || result.quartier || `${latitude}, ${longitude}`;
            if(hiddenInput) hiddenInput.value = resolvedCity;
            if(form.elements.address && !form.elements.address.value.trim() && result.address){
              form.elements.address.value = result.address.slice(0, 220);
            }
            const normStr = s => String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
            const targetCity = normStr(result.city || '');
            const targetComm = normStr(result.commune || '');
            if(region && window.ciGeo?.regions){
              outer: for(const [regName, townsObj] of Object.entries(window.ciGeo.regions)){
                for(const [townName, townData] of Object.entries(townsObj || {})){
                  const commList = townData?.quartiers ? Object.keys(townData.quartiers) : (townData?.communes || []);
                  const matchedComm = commList.find(c => targetComm && normStr(c).includes(targetComm));
                  if(matchedComm || (targetCity && normStr(townName).includes(targetCity))){
                    region.value = regName;
                    region.dispatchEvent(new Event('change'));
                    if(town){ town.value = townName; town.dispatchEvent(new Event('change')); }
                    if(commune && matchedComm){ commune.value = matchedComm; commune.dispatchEvent(new Event('change')); }
                    break outer;
                  }
                }
              }
            }
            if(statusEl){
              statusEl.textContent = `Position GPS capturée : ${resolvedCity} (${latitude}, ${longitude}${accuracy ? ' · ±'+accuracy+'m' : ''})`;
              statusEl.style.color = '#064E3B';
            }
            toast(`Position détectée : ${resolvedCity}`);
          });
        };
      });
    }
    form.onsubmit=async e=>{
      e.preventDefault()
      const submit=form.querySelector('[type=submit]')
      if(submit.disabled)return
      const data={...captures}
      if(expectedVersion)data.expectedVersion=expectedVersion
      for(const f of fields) {
        const raw=form.elements[f.key].value.trim()
        if(f.optional&&!raw){data[f.key]=null;continue}
        data[f.key]=f.type==='number'||f.source?Number(raw):raw
      }
      if(r==='properties'){
        const {row,errors}=layoutModel.prepare(data)
        if(errors.length){form.querySelector('.g-error').textContent=errors.join(' · ');return}
        Object.assign(data,row)
      }
      if(r==='properties' && data.unitCount>1 && (!id || form.elements.division?.value==='split'))data.splitUnits=true
      if(r==='developments' && id)data.expectedRevision=initial.revision??0
      if(r==='lots'){
        if(data.status==='Disponible')data.clientId=null
        if(id)data.expectedRevision=initial.revision??0
      }
      submit.disabled=true
      try {
        if(fromProject&&!id)data.sourceDraftId=initial.sourceDraftId
        const row=fromProject&&!id?await save('leases',data,null,'lease-draft-'+initial.sourceDraftId):
          await saveOrQueue(r,data,id,[schemas[r].title,data.name||data.number||data.start].filter(Boolean).join(' · '))
        if(!row)return closeModal()
        if(submit.isConnected) {
          if(contract(r)) showRecord(r,row.id)
          else if(r==='contacts'&&defaults.role===owner)openOwner(row.id)
          else if(r==='properties'&&defaults.ownerId)openOwner(data.ownerId)
          else closeModal()
        }
        toast(data.splitUnits?data.unitCount+' biens enregistrés':'Fiche enregistrée')
      } catch(err) {
        submit.disabled=false
        form.querySelector('.g-error').textContent=err.message
      }
    }
  }
  window.addGroupedClient=()=>openClientWizard({role:view.r==='contacts'?view.filter:''})
  Object.assign(window,{renderGestion,editRecord,showRecord})
})()
