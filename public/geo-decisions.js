// Les décisions et leurs preuves suivent le même circuit de double visa que les autres dossiers.
;(() => {
  const fold=s=>String(s??'').trim().normalize('NFKC').toUpperCase()
  const selected=d=>d.choice==='Terrain'?d.mobile:d.office
  function currentSurvey(lotId,files=[]){
    const current=files.filter(c=>c.caseType==='geoSurveyChoice'&&c.linkedId===lotId&&c.stage==='approved')
      .sort((a,b)=>String(b.history?.at(-1)?.stamp||'').localeCompare(a.history?.at(-1)?.stamp||'')||b.id-a.id)[0]
    if(!current)return null
    const d=current.details
    return {id:current.id,points:selected(d),crs:d.crs,visa:d.visa}
  }
  globalThis.logisCases.push({
    module:11,id:'geoSurveyChoice',title:'Arbitrage des tracés terrain et bureau',link:'lots',
    fields:[['crs','Projection commune en mètres','text'],['accuracy','Précision (m)','decimal'],
      ['mobile','Terrain hors ligne · A 0 0; B 20 0; C 20 25; D 0 25','text'],
      ['office','Bureau · mêmes axes et unités','text'],['choice','Tracé retenu',['Terrain','Bureau']],
      ['reason','Justification technique','text'],['technician','Technicien responsable','text'],
      ['visa','Référence du visa professionnel','text'],['officeId','Dossier de référence au bureau','number',true]],
    evaluate(d,ctx){
      const errors=[],metrics={}
      if(d.officeId){
        const project=ctx.state.developments.find(p=>p.id===ctx.record.developmentId)
        const match=project&&conflicts(ctx.state,project,d.crs,d.mobile).find(r=>r.lot.id===ctx.record.id)
        if(!match||match.file.id!==d.officeId||match.file.details.points!==d.office)
          errors.push('Relevé de bureau absent, remplacé ou modifié. Rouvrez le plan du programme.')
      }
      if(d.reason.length<8)errors.push('Motivez le choix du tracé.')
      if(ctx.record.status==='Inactif')errors.push('Sélectionnez un lot actif.')
      for(const [name,points] of [['Terrain',d.mobile],['Bureau',d.office]]){
        const result=caseTools.review(caseTools.find('landSurvey'),{points,crs:d.crs,accuracy:d.accuracy,
          source:'Relevé professionnel',visa:d.visa},ctx)
        errors.push(...result.errors.map(e=>name+' · '+e))
        metrics[name]=result.metrics['Aire projetée']||'À vérifier'
      }
      metrics['Choix proposé']=d.choice+' · '+d.technician
      return {errors,metrics}
    }
  })
  // Même système projeté et même version du programme, sans conversion implicite.
  const epsg=s=>fold(s).replace(/^UTM (29|30|31)N$/,'EPSG:326$1')
  function conflicts(state,project,crs,mobile){
    if(!project.planVersion||!/^EPSG:326(29|30|31)$/.test(epsg(crs)))return []
    const files=state.caseFiles||[]
    const latest=new Map()
    for(const f of files){
      if(f.stage!=='approved'||f.caseType!=='lotSurvey'||f.details.plan!==project.planVersion)continue
      if((latest.get(f.linkedId)?.id||0)<f.id)latest.set(f.linkedId,f)
    }
    const signature=points=>{
      const pairs=points.split(';').filter(x=>x.trim()).map(x=>x.trim().split(/\s+/).slice(1).map(v=>Number(v.replace(',','.'))))
      return pairs.map((a,i)=>[a.join(','),pairs[(i+1)%pairs.length].join(',')].sort().join('|')).sort().join(';')
    }
    const source=signature(mobile),result=[]
    for(const lot of state.lots||[]){
      const current=latest.get(lot.id)
      if(lot.status==='Inactif'||lot.developmentId!==project.id||!current)continue
      const d=current.details
      if(epsg(d.crs)!==epsg(crs)||!d.points||signature(d.points)===source)continue
      result.push({lot,file:current,initial:{linkedId:lot.id,details:{crs,mobile,office:d.points,officeId:current.id}}})
    }
    return result
  }
  function snapshot(state,file){
    return state.lots.filter(l=>l.status!=='Inactif'&&l.developmentId===file.linkedId&&fold(l.phaseCode)===fold(file.details.phase))
      .map(l=>({id:l.id,number:l.number,block:l.blockCode,area:l.area,survey:currentSurvey(l.id,state.caseFiles)}))
      .sort((a,b)=>a.id-b.id)
  }
  function changes(before,after){
    const first=new Map(before.map(l=>[l.id,l])),next=new Map(after.map(l=>[l.id,l]))
    const rows=[]
    for(const [id,a] of first){
      const b=next.get(id)
      if(!b){rows.push([id,'Supprimé de la tranche',a.number,'—']);continue}
      if(a.number!==b.number||a.block!==b.block)rows.push([id,'Renuméroté',[a.block,a.number].join(' / '),[b.block,b.number].join(' / ')])
      if(a.area!==b.area)rows.push([id,'Surface modifiée',a.area,b.area])
      if(a.survey?.points!==b.survey?.points||a.survey?.crs!==b.survey?.crs){
        const comparable=a.survey&&b.survey&&fold(a.survey.crs)===fold(b.survey.crs)
        const coords=s=>s.points.split(';').map(x=>x.trim().split(/\s+/).slice(1).map(Number).join(',')).sort().join(';')
        if(!comparable||coords(a.survey)!==coords(b.survey))
          rows.push([id,comparable?'Déplacé ou redessiné':'Tracé à rapprocher',a.survey?.points||'—',b.survey?.points||'—'])
      }
    }
    for(const [id,b] of next)if(!first.has(id))rows.push([id,'Créé dans la tranche','—',b.number])
    return rows
  }
  function withdrawals(state,date){
    const lots=new Map(state.lots.map(l=>[l.id,l]))
    return state.caseFiles.filter(c=>c.caseType==='salesListing'&&c.stage==='approved'&&
      (c.withdrawalRequired||!globalThis.prospectSales.available(lots.get(c.linkedId),state,date)))
  }
  function render(root,state){
    root.replaceChildren()
    if(!state.caseFiles||!state.lots)return
    const make=(parent,type,label='')=>{
      const el=document.createElement(type)
      el.textContent=label
      parent.append(el)
      return el
    }
    const pane=make(root,'details')
    make(pane,'summary','Décisions foncières et retraits')
    const ads=withdrawals(state,new Date().toISOString().slice(0,10))
    make(pane,'h4','Retraits externes en attente · '+ads.length)
    for(const ad of ads)make(pane,'p','#'+ad.id+' · lot '+ad.linkedId+' · '+ad.details.channel+
      ' — Archiver l’annonce avec la référence de confirmation du canal.')
    const choices=state.caseFiles.filter(c=>c.caseType==='geoSurveyChoice'&&c.stage!=='archived')
    make(pane,'h4','Arbitrages de tracés · '+choices.length)
    for(const c of choices){
      const item=make(pane,'details')
      make(item,'summary','Lot '+c.linkedId+' · dossier '+c.id+' · '+(c.stage==='approved'?'Visé':'En attente'))
      for(const [name,key] of [['Terrain','mobile'],['Bureau','office'],['Choix','choice'],['Motif','reason']])
        make(item,'p',name+' — '+(c.details[key]||'À compléter'))
    }
    const plans=state.caseFiles.filter(c=>c.caseType==='landPlan'&&c.planSnapshot)
    make(pane,'h4','Évolution des plans par tranche')
    if(!plans.length)make(pane,'p','Soumettez une version du plan pour enregistrer les lots témoins.')
    for(const p of plans){
      const item=make(pane,'details')
      make(item,'summary','Programme '+p.linkedId+' · tranche '+p.details.phase+' · '+p.details.version)
      const prior=p.details.previous&&plans.find(o=>o.linkedId===p.linkedId&&o.approvedBy&&
        fold(o.details.phase)===fold(p.details.phase)&&fold(o.details.version)===fold(p.details.previous))
      if(p.details.previous&&!prior)make(item,'p','Version précédente sans relevé comparable.')
      for(const [label,values] of [['Évolution depuis la version précédente',prior&&changes(prior.planSnapshot,p.planSnapshot)],
        ['Écarts avec le stock actuel',changes(p.planSnapshot,snapshot(state,p))]]){
        if(!values)continue
        make(item,'p',label+' · '+values.length)
        if(!values.length)continue
        const wrap=make(item,'div')
        wrap.style.overflowX='auto'
        const table=make(wrap,'table')
        const head=make(table,'tr')
        for(const title of ['Lot','Écart','Avant','Après'])make(head,'th',title)
        for(const row of values){
          const tr=make(table,'tr')
          for(const value of row)make(tr,'td',value)
        }
      }
    }
  }
  globalThis.logisDecisions=Object.freeze({currentSurvey,snapshot,changes,withdrawals,render,conflicts})
})()
