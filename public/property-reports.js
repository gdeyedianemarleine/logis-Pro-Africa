// Les rapports sont construits localement à partir des données visibles de l’agence.
;(() => {
  const esc=value=>String(value??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]))
  const same=(a,b)=>String(a)===String(b)
  const date=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value?value:'—'
  const choice=(value,choices)=>choices.includes(value)?value:'—'
  const fmt=value=>value.toLocaleString('fr-FR',{maximumFractionDigits:4})
  const table=(columns,rows)=>rows.length?
    '<div style="overflow-x:auto"><table style="width:100%;overflow-wrap:anywhere"><thead><tr>'+columns.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p>Aucune donnée à afficher.</p>'

  function maintenance(data,id){
    if(!Array.isArray(data.tickets)||!/^\d+$/.test(String(id))||!data.properties?.some(p=>same(p.id,id)))throw Error('Carnet indisponible.')
    // Liste fermée. Aucun champ libre ni identité dans le document.
    const entries=data.tickets.filter(t=>same(t.propertyId,id)).sort((a,b)=>date(a.date).localeCompare(date(b.date)))
    const rows=entries.map(t=>{
      const start=date(t.date),closed=date(t.resolvedDate)
      const end=t.status==='Terminé'&&closed!=='—'&&(start==='—'||closed>=start)?closed:'—'
      return [start,choice(t.category,['Plomberie','Électricité','Climatisation','Maçonnerie','Menuiserie','Sécurité','Peinture','Autre']),
        choice(t.priority,['Basse','Normale','Haute','Urgente']),choice(t.status,['Ouvert','Assigné','En cours','Terminé','Annulé']),end]
    })
    const pending=entries.filter(t=>['Ouvert','Assigné','En cours'].includes(t.status))
    const urgent=pending.filter(t=>t.priority==='Urgente')
    const done=entries.filter(t=>t.status==='Terminé')
    const controls=(data.caseFiles||[]).filter(x=>same(x.linkedId,id)&&x.stage==='approved'&&x.details)
    const closures=controls.filter(x=>x.caseType==='chargeClosure').map(x=>[date(x.details.start),date(x.details.end)])
      .filter(([a,b])=>a!=='—'&&b!=='—'&&a<=b).sort((a,b)=>a[0].localeCompare(b[0]))
    const periods=[]
    for(const [start,end] of closures){
      const last=periods.at(-1)
      if(last&&last[1]>=start)last[1]=last[1]>end?last[1]:end
      else periods.push([start,end])
    }
    const days=periods.reduce((n,[a,b])=>n+1+(Date.parse(b)-Date.parse(a))/86400000,0)
    const summary='<p>En attente ou en cours · '+pending.length+' (dont urgents · '+urgent.length+') &nbsp; Terminés · '+done.length+'</p>'
    return '<h1>Carnet d’entretien · Bien n° '+esc(id)+'</h1>'+summary+table(['Signalé le','Catégorie','Priorité','État','Clôture'],rows)+
      (periods.length?'<h2>Fermetures pour travaux · '+days+' jours cumulés</h2>'+table(['Début','Dernier jour fermé'],periods):'')
  }

  function works(data,id,asOf){
    const project=data.developments?.find(p=>same(p.id,id))
    if(!project||!Array.isArray(data.caseFiles))throw Error('Rapport indisponible.')
    const measurements=new Map(),contracts=new Map(),attachments=new Set(),releases=new Set()
    const defects=new Map(),tasks=[],costs=new Map(),invoices=new Set()
    const key=x=>String(x).trim().replace(/\s+/g,' ').normalize('NFC').toUpperCase()
    const stamp=r=>String(r.history?.find(e=>e.stage==='approved')?.stamp||'')
    const files=data.caseFiles.filter(r=>same(r.linkedId,id)&&(r.stage==='approved'||r.stage==='archived'&&r.approvedBy)&&stamp(r).slice(0,10)<=asOf)
    files.sort((a,b)=>stamp(a).localeCompare(stamp(b))||a.id-b.id)
    for(const r of files){
      const d=r.details
      if(r.caseType==='siteMeasurement'){
        if(d.reference&&attachments.has(key(d.reference)))continue
        if(d.reference)attachments.add(key(d.reference))
        const k=JSON.stringify([key(d.section),d.work])
        const item=measurements.get(k)||{...d,measured:0,validated:0,served:new Set()}
        for(const code of (d.lots||'').split(',').filter(Boolean))item.served.add(key(code))
        item.measured+=d.measured
        item.validated+=d.validated
        measurements.set(k,item)
      }
      if(r.caseType==='sitePayment')contracts.set(key(d.contract),d)
      if(r.caseType==='siteRelease')releases.add(key(d.contract))
      if(r.caseType==='siteTask')tasks.push([d.task,d.depends||'—',d.weather,d.other])
      if(r.caseType==='siteReception'&&d.defect){
        const k=JSON.stringify([key(d.section),key(d.defect),d.received])
        defects.set(k,[d.section,d.defect,d.received,d.cleared&&d.proof&&d.cleared<=asOf?'Levée le '+d.cleared+' · '+d.proof:'Ouverte'])
      }
      if(r.caseType==='siteAllocation'&&!invoices.has(key(d.invoice))){
        invoices.add(key(d.invoice))
        // Conserver les montants ventilés lors du visa, même si le stock évolue ensuite.
        for(const [label,value] of Object.entries(r.metrics||{})){
          const lot=/^(Direct · )?(Lot .+ · nº (\d+))$/.exec(label)
          if(!lot)continue
          const item=costs.get(lot[3])||{label:lot[2],shared:0n,direct:0n}
          item[lot[1]?'direct':'shared']+=BigInt(String(value).replace(/[^0-9]/g,''))
          costs.set(lot[3],item)
        }
      }
    }
    const quantities=[...measurements.values()].map(d=>{
      const unit={'Débroussaillage':'m²','Terrassement':'m³','Voirie':'m'}[d.work]
      return [d.section,[...d.served].join(', '),d.work,...[d.planned,d.measured,d.validated].map(n=>fmt(n)+' '+unit)]
    })
    const payments=[...contracts.values()].map(d=>{
      const held=Math.round(d.gross*d.rate/100)
      return [d.contract,d.reference,fmt(d.gross),fmt(d.paid),fmt(held),fmt(d.gross-d.paid-held),releases.has(key(d.contract))?'Visée':'—']
    })
    const routes=globalThis.logisSiteRoutes(files,id,asOf).map(d=>[d.code,d.route])
    return '<h1>Avancement du chantier · '+esc(project.name||id)+'</h1><p>Fiches approuvées · Édition du '+esc(date(asOf))+'</p>'+
      '<h2>Attachements cumulés</h2>'+table(['Tronçon','Lots','Poste','Prévu','Mesuré','Validé'],quantities)+
      '<h2>Dernière situation par marché · F CFA</h2>'+table(['Marché','Situation','Brut validé','Déjà payé','Retenue déclarée','Net restant hors retenue','Libération'],payments)+
      '<h2>Réserves de réception</h2>'+table(['Tronçon','Défaut','Réception','État et preuve'],[...defects.values()])+
      '<h2>Retards en jours</h2>'+table(['Tâche','Prédécesseur','Intempéries','Autres causes'],tasks)+
      '<h2>Coût de revient par lot · F CFA</h2><p>Factures ventilées et visées uniquement.</p>'+
      table(['Lot au visa','Charges communes','Coûts directs','Total'],[...costs.values()].map(x=>[x.label,fmt(x.shared),fmt(x.direct),fmt(x.shared+x.direct)]))+
      '<h2>Accès provisoires ouverts</h2>'+table(['Chemin','Itinéraire'],routes)
  }

  function preview(title,build){
    try{
      const html=build()
      const body=modal(title,'<button type="button" class="btn primary">Imprimer</button><article style="overflow-wrap:anywhere">'+html+'</article>',850)
      body.querySelector('button').onclick=()=>printSheet(title,html)
    }catch(error){toast(error.message,'error')}
  }
  globalThis.propertyReports={maintenance,works}
  globalThis.openMaintenanceBook=id=>preview('Carnet d’entretien',()=>maintenance(state,id))
  globalThis.openWorksReport=id=>preview('Avancement du chantier',()=>works(state,id,today()))
})()
