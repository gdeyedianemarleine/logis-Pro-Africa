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
    const rows=data.tickets.filter(t=>same(t.propertyId,id)).sort((a,b)=>date(a.date).localeCompare(date(b.date))).map(t=>[
      date(t.date),choice(t.category,['Plomberie','Électricité','Climatisation','Maçonnerie','Menuiserie','Sécurité','Peinture','Autre']),
      choice(t.priority,['Basse','Normale','Haute','Urgente']),choice(t.status,['Ouvert','Assigné','En cours','Terminé','Annulé']),date(t.resolvedDate)
    ])
    return '<h1>Carnet d’entretien · Bien n° '+esc(id)+'</h1>'+table(['Signalé le','Catégorie','Priorité','État','Clôture'],rows)
  }

  function works(data,id,asOf){
    const project=data.developments?.find(p=>same(p.id,id))
    if(!project||!Array.isArray(data.caseFiles))throw Error('Rapport indisponible.')
    const measurements=new Map(),contracts=new Map()
    const key=x=>String(x).trim().replace(/\s+/g,' ').normalize('NFC').toUpperCase()
    const stamp=r=>String(r.history?.at(-1)?.stamp||'')
    const files=data.caseFiles.filter(r=>same(r.linkedId,id)&&r.stage==='approved')
    files.sort((a,b)=>stamp(a).localeCompare(stamp(b))||a.id-b.id)
    for(const r of files){
      const d=r.details
      if(r.caseType==='siteMeasurement'){
        const k=JSON.stringify([key(d.section),d.work])
        const item=measurements.get(k)||{...d,measured:0,validated:0}
        item.measured+=d.measured
        item.validated+=d.validated
        measurements.set(k,item)
      }
      if(r.caseType==='sitePayment')contracts.set(key(d.contract),d)
    }
    const quantities=[...measurements.values()].map(d=>{
      const unit={'Débroussaillage':'m²','Terrassement':'m³','Voirie':'m'}[d.work]
      return [d.section,d.work,...[d.planned,d.measured,d.validated].map(n=>fmt(n)+' '+unit)]
    })
    const payments=[...contracts.values()].map(d=>[d.contract,d.reference,fmt(d.gross),fmt(d.paid),fmt(Math.round(d.gross*d.rate/100))])
    const routes=globalThis.logisSiteRoutes(files,id,asOf).map(d=>[d.code,d.route])
    return '<h1>Avancement du chantier · '+esc(project.name||id)+'</h1><p>Fiches approuvées · Édition du '+esc(date(asOf))+'</p>'+
      '<h2>Attachements cumulés</h2>'+table(['Tronçon','Poste','Prévu','Mesuré','Validé'],quantities)+
      '<h2>Dernière situation par marché · F CFA</h2>'+table(['Marché','Situation','Brut validé','Déjà payé','Retenue déclarée'],payments)+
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
