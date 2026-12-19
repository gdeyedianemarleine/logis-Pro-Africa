// Retraits déclaratifs. Un dossier d'annonce a son propre numéro, même si son
// diffuseur relaie d'autres annonces du même lot.
;(()=>{
  const key=s=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase()
  const id=n=>Number.isSafeInteger(n)&&n>0
  const same=(a,b)=>key(a)===key(b)
  const fail=(message,status=422)=>{throw Object.assign(Error(message),{status})}

  // Conserver les coordonnées de travail du retrait au moment de la décision.
  // Une levée, une renumérotation ou un archivage CRM ne clôturent aucune tâche.
  function capture(ctx,action='hold'){
    const affected=new Set([ctx.lot.id])
    if(action==='hold'){
      const byId=new Map(ctx.lots.map(l=>[l.id,l]))
      for(const ad of ctx.listings||[]){
        if(ad.stage!=='approved'||affected.has(ad.linkedId))continue
        const lot=byId.get(ad.linkedId)
        if(lot&&georefs.ancestors({...ctx,lot}).includes(ctx.lot.id))affected.add(lot.id)
      }
    }
    const closed=new Set(queue({...ctx,lot:null}).filter(r=>r.status==='confirmed').map(r=>r.listingId))
    return (ctx.listings||[]).filter(a=>a.stage==='approved'&&affected.has(a.linkedId)&&!closed.has(a.id))
      .map(a=>({listingId:a.id,lotId:a.linkedId,channel:a.channel}))
  }

  // Une seule lecture du journal pour tous les lots d'une révision serveur.
  const byRecords=new WeakMap()
  function queue(ctx){
    let batch=ctx.revision&&byRecords.get(ctx.records)
    if(!batch||batch.revision!==ctx.revision||batch.size!==ctx.records.length){
      const all=project(ctx)
      const byLot=new Map()
      for(const a of all){
        if(!byLot.has(a.lotId))byLot.set(a.lotId,[])
        byLot.get(a.lotId).push(a)
      }
      batch={revision:ctx.revision,size:ctx.records.length,all,byLot}
      if(ctx.revision)byRecords.set(ctx.records,batch)
    }
    return (ctx.lot?batch.byLot.get(ctx.lot.id)||[]:batch.all).map(row=>({...row}))
  }

  function project(ctx){
    const rows=new Map()
    const index=(lotId,listingId,channel)=>lotId+':'+(listingId?'#'+listingId:'@'+key(channel))
    for(const r of ctx.records){
      if(r.kind!=='decision')continue
      const {lotId,data:d}=r
      if(d.action==='hold'||d.action==='suspend'){
        for(const a of d.withdrawals||[]){
          const k=index(a.lotId,a.listingId,a.channel)
          if(!rows.has(k))rows.set(k,{lotId:a.lotId,channel:a.channel,listingId:a.listingId,requestId:null,confirmedId:null,status:'required'})
        }
      }
      if(d.action!=='withdraw')continue
      const listingId=d.listingId||null,k=index(lotId,listingId,d.channel)
      if(!d.confirmed){
        rows.set(k,{lotId,channel:d.channel,listingId,requestId:r.id,confirmedId:null,status:'pending'})
      }else{
        const previous=rows.get(k)
        if(previous?.status==='pending'&&(!d.requestId||d.requestId===previous.requestId)){
          previous.status='confirmed'
          previous.confirmedId=r.id
        }
      }
    }
    return [...rows.values()]
  }

  function blockers(ctx){
    return queue(ctx).filter(a=>a.listingId&&a.status!=='confirmed').map(a=>
      'Annonce n° '+a.listingId+' · '+a.channel+(a.status==='required'?' · retrait à demander':' · confirmation de retrait attendue'))
  }

  function validate(input,ctx){
    if(input?.action!=='withdraw'||typeof input.channel!=='string'||!input.channel.trim()||
      input.channel.length>500)fail('Diffuseur requis.')
    if(typeof input.reason!=='string'||input.reason.trim().length<8||input.reason.length>600)
      fail('Motif requis, de 8 à 600 caractères.')
    if(input.confirmed!==undefined&&typeof input.confirmed!=='boolean')fail('Confirmation invalide.')
    const channel=input.channel.trim(),confirmed=input.confirmed===true
    if(input.listingId!==undefined&&!id(input.listingId))fail('Numéro d’annonce invalide.')
    if(input.requestId!==undefined&&(!confirmed||!id(input.requestId)))fail('Numéro de demande invalide.')
    const rows=queue(ctx).filter(r=>same(r.channel,channel))
    const matches=rows.filter(r=>r.status==='pending'&&(!input.listingId||r.listingId===input.listingId)&&
      (!input.requestId||r.requestId===input.requestId))
    const data={action:'withdraw',channel,confirmed,reason:input.reason.trim()}
    if(confirmed){
      if(!matches.length)fail('Consignez la demande avant la confirmation.')
      if(matches.length>1)fail('Plusieurs demandes ouvertes. Sélectionnez la demande dans le suivi des retraits.')
      const request=matches[0]
      data.channel=request.channel
      data.requestId=request.requestId
      if(request.listingId)data.listingId=request.listingId
      return data
    }
    const eligible=new Map()
    for(const a of ctx.listings||[])if(a.linkedId===ctx.lot.id&&a.stage==='approved'&&same(a.channel,channel))
      eligible.set(a.id,a.channel)
    for(const row of rows)if(row.listingId)eligible.set(row.listingId,row.channel)
    if(input.listingId&&!eligible.has(input.listingId))fail('Annonce introuvable pour ce lot et ce diffuseur.')
    if(!input.listingId&&eligible.size>1)fail('Plusieurs annonces sur ce canal. Choisissez le numéro dans le suivi des retraits.')
    const listingId=input.listingId||eligible.keys().next().value
    if(matches.length)fail('La demande de retrait attend déjà une confirmation.',409)
    if(listingId){
      if(rows.some(r=>r.listingId===listingId&&r.status==='confirmed'))fail('Retrait déjà confirmé pour cette annonce.',409)
      data.listingId=listingId
      data.channel=eligible.get(listingId)
    }else if(channel.length>100)fail('Diffuseur limité à 100 caractères.')
    return data
  }

  function render(ctx){
    const {esc,root}=ctx
    const rows=queue(ctx)
    const known=new Set(rows.map(r=>r.listingId))
    const held=ctx.status[ctx.lot.id]?.blocked||ctx.lot.freeze
    for(const a of ctx.listings||[])if(a.stage==='approved'&&a.linkedId===ctx.lot.id&&!known.has(a.id))
      rows.push({listingId:a.id,channel:a.channel,status:held?'required':'published'})
    if(!rows.length)return
    const group=document.createElement('section')
    group.className='geo-card'
    group.dataset.withdrawals=''
    const count=rows.filter(r=>['required','pending'].includes(r.status)).length
    const status={published:'Annonce visée',required:'Retrait à demander',pending:'Confirmation attendue',confirmed:'Retrait confirmé'}
    group.innerHTML='<h3>Retraits externes · '+count+' à traiter</h3>'+
      '<p class="geo-note">'+(held?'Diffusion interne suspendue. ':'')+
      'Contactez chaque diffuseur puis consignez sa réponse. Aucun message n’est envoyé automatiquement.</p><div class="geo-grid"></div>'
    for(const row of rows){
      const box=document.createElement('div')
      box.className='geo-card'
      const confirmed=row.status==='pending'
      box.innerHTML='<strong>'+esc(row.channel)+(row.listingId?' · annonce n° '+esc(row.listingId):'')+'</strong>'+
        '<p>'+status[row.status]+(row.requestId?' · demande n° '+esc(row.requestId):'')+
        (row.confirmedId?' · confirmation n° '+esc(row.confirmedId):'')+'</p>'
      if(ctx.writable&&row.status!=='confirmed'){
        const form=document.createElement('form')
        form.innerHTML='<label>'+(confirmed?'Référence ou détail de la confirmation reçue':'Référence ou détail de la demande envoyée')+
          '<textarea name="reason" rows="2" required minlength="8" maxlength="600"></textarea></label>'+
          '<p role="alert" class="geo-error"></p><button type="submit">'+(confirmed?'Consigner la confirmation':'Consigner la demande')+'</button>'
        form.onsubmit=async e=>{
          e.preventDefault()
          const submit=form.querySelector('button')
          if(submit.disabled)return
          submit.disabled=true
          const input={action:'withdraw',channel:row.channel,reason:form.elements.reason.value,confirmed}
          if(row.listingId)input.listingId=row.listingId
          if(confirmed)input.requestId=row.requestId
          try{await ctx.save(input)}
          catch(error){form.querySelector('[role=alert]').textContent=error.message}
          finally{submit.disabled=false}
        }
        box.append(form)
      }
      group.querySelector('.geo-grid').append(box)
    }
    if(root.firstElementChild)root.firstElementChild.after(group)
    else root.append(group)
  }

  globalThis.geoWithdraw=Object.freeze({capture,queue,validate,blockers,render})
})()
