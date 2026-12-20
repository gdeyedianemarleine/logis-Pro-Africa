// Atelier local. Aucune photo n’est transmise ni ajoutée à la fiche du client.
;(()=>{
  const {available,withdrawn,suspended,candidates,list,planStatus,buyerStatement,expiry,campaignReport,outcome}=globalThis.prospectSales
  const amount=n=>Number(n).toLocaleString('fr-FR')+' FCFA'
  function listing(lot,state,date){
    if(!available(lot,state,date)||!(lot.price>0&&lot.area>0))return ''
    // Ne jamais interpoler les textes libres du bien dans une annonce.
    return 'Terrain à vendre · '+Number(lot.area).toLocaleString('fr-FR')+' m² · '+amount(lot.price)+' · Réf. L'+Number(lot.id)
  }
  function selection(id,state,date){
    const row=state.caseFiles?.find(r=>r.caseType==='salesSelection'&&r.stage==='approved'&&r.id===id)
    if(!row||!(row.details.expires>=date))return []
    const selected=list(row.details.lots).map(n=>state.lots.find(l=>String(l.id)===n))
    if(selected.some(l=>!l||suspended(l,state)))return []
    return selected.map(l=>listing(l,state,date)).filter(Boolean)
  }
  function visitLines(row,state){
    if(row?.caseType!=='salesTour'||row.stage!=='approved'||row.details.status==='Absence')return []
    const ids=[String(row.linkedId),...list(row.details.others)]
    const lots=ids.map(id=>state.lots.find(l=>String(l.id)===id))
    if(lots.some(l=>!l||suspended(l,state)))return []
    return lots
      .sort((a,b)=>[a.developmentId,a.phaseCode,a.blockCode].join('/').localeCompare([b.developmentId,b.phaseCode,b.blockCode].join('/'),'fr',{numeric:true}))
      .map(l=>'Programme '+l.developmentId+' · Îlot '+(l.blockCode||'—')+' · Lot '+l.number+' · '+l.area+' m²')
  }
  async function watermark(file,label){
    if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12000000)throw Error('Choisissez une photo JPEG, PNG ou WebP de 12 Mo maximum.')
    if(!label.trim())throw Error('Indiquez le texte du filigrane.')
    const bitmap=await createImageBitmap(file)
    const canvas=document.createElement('canvas')
    try{
      const ratio=Math.min(1,2048/Math.max(bitmap.width,bitmap.height))
      canvas.width=Math.max(1,Math.round(ratio*bitmap.width))
      canvas.height=Math.max(1,Math.round(ratio*bitmap.height))
      const ctx=canvas.getContext('2d',{alpha:false})
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
      const size=Math.max(1,Math.min(canvas.height/6,canvas.width/16))
      ctx.fillStyle='rgba(0,0,0,.58)'
      ctx.fillRect(0,canvas.height-size*1.6,canvas.width,size*1.6)
      ctx.fillStyle='#fff'
      ctx.font='bold '+size+'px sans-serif'
      ctx.textAlign='center'
      ctx.fillText(label.trim(),canvas.width/2,canvas.height-size*.46,canvas.width*.92)
      // Nouvel encodage à partir des seuls pixels, sans les segments EXIF de la source.
      return canvas
    }finally{bitmap.close()}
  }
  function statementLines(id,state){
    const data=buyerStatement(id,state)
    return [...data.lines.map(r=>'Reçu '+r.payment+' · '+(r.lotId?'Lot n° '+r.lotId:'Crédit non affecté')+' · '+amount(r.value)),
      'Total des reçus ventilés · '+amount(data.received),
      'Imputé · '+amount(data.allocated)+' · Crédit non affecté · '+amount(data.credit),
      'Ce relevé reprend les ventilations visées, y compris archivées. Il ne vaut ni reçu ni transfert de propriété.']
  }
  function nearTerm(row,today,files=[]){
    const days=(Date.parse(row.details.target)-Date.parse(today))/86400000
    return outcome(row,files)==='En cours'&&days>=0&&days<30
  }
  function paymentRequest(row,state,date){
    if(row?.caseType!=='salesOption'||row.stage!=='approved')return ''
    const ids=[String(row.linkedId),...list(row.details.others)]
    if(state.lots?.some(l=>ids.includes(String(l.id))&&suspended(l,state)))return ''
    const end=expiry(row,state.caseFiles)
    const total=row.metrics?.['À demander, sans valeur de reçu']
    if(end<date||!/[1-9]/.test(total||''))return ''
    if(state.caseFiles.some(r=>r.caseType==='salesCancellation'&&r.stage==='approved'&&
      r.linkedId===row.linkedId&&r.details.option.trim().normalize('NFKC').toUpperCase().replace(/\s+/g,' ')===
      row.details.reference.trim().normalize('NFKC').toUpperCase().replace(/\s+/g,' ')))return ''
    return 'Demande de règlement · '+row.details.reference+' · '+total+' · Valable jusqu’au '+end+' inclus. Ce document ne vaut pas reçu.'
  }
  function crmReview(state,date){
    const files=state.caseFiles||[],barriers=new Map(),ads=[]
    const tasks=new Map()
    const taskLabel=row=>row.status==='confirmed'?'Retrait confirmé · n° '+row.confirmedId:
      row.status==='pending'?'Confirmation attendue · demande n° '+row.requestId:'Retrait manuel à demander'
    for(const row of state.withdrawals||[])if(row.listingId)tasks.set(row.listingId,row)
    for(const c of files){
      if(c.stage!=='approved')continue
      const d=c.details
      if(c.caseType==='salesTour'&&d.barrier!=='Aucun'&&d.status!=='Prévue')
        barriers.set(d.barrier,(barriers.get(d.barrier)||0)+1)
      if(c.caseType!=='salesListing')continue
      const lot=state.lots.find(l=>l.id===c.linkedId)
      const task=tasks.get(c.id)
      if(task)tasks.delete(c.id)
      const action=task?taskLabel(task):!available(lot,state,date)||!lot.price?
        (d.connector==='Oui'?'Demander le retrait':'Retrait manuel à effectuer'):
        lot.price!==d.published?'Corriger à '+amount(lot.price):'Prix conforme'
      ads.push({id:c.id,lot:c.linkedId,channel:d.channel,published:d.published,action})
    }
    // L’archivage d’une annonce ne vaut pas confirmation du diffuseur.
    for(const task of state.withdrawals||[])if((!task.listingId||tasks.has(task.listingId))&&task.status!=='confirmed')
      ads.push({id:task.listingId,lot:task.lotId,channel:task.channel,published:null,action:taskLabel(task)})
    return {campaigns:campaignReport(files),barriers:[...barriers].sort((a,b)=>b[1]-a[1]),ads:ads.sort((a,b)=>a.lot-b.lot)}
  }
  function dashboard(root){
    const {campaigns,barriers,ads}=crmReview(state,today())
    function section(title,rows){
      const head=document.createElement('h3')
      head.textContent=title
      root.append(head)
      for(const text of rows.length?rows:['Aucune donnée visée.']){
        const p=document.createElement('div')
        p.textContent=text
        root.append(p)
      }
    }
    section('Conversions · une fois par affaire',campaigns.map(g=>g.channel+' · '+g.campaign+' · '+g.won+' / '+g.count+' ('+g.percent.toLocaleString('fr-FR')+' %)'))
    section('Freins signalés après rendez-vous',barriers.map(([reason,count])=>reason+' · '+count))
    section('Suivi des annonces · actions à effectuer',ads.map(a=>'Lot #'+a.lot+(a.id?' · annonce n° '+a.id:'')+' · '+a.channel+
      (a.published==null?'':' · '+amount(a.published))+' · '+a.action))
    if(state.withdrawals?.some(r=>r.status!=='confirmed')&&globalThis.openGeo560){
      const b=document.createElement('button')
      b.className='btn'
      b.textContent='Suivre les retraits dans le registre cadastral'
      b.onclick=()=>globalThis.openGeo560().catch(err=>toast(err.message,'error'))
      root.append(b)
    }
    if(canWrite('caseFiles'))for(const id of ['salesOutcome','salesListing','salesTour']){
      const b=document.createElement('button')
      b.className='btn'
      b.textContent='+ '+caseTools.find(id).title
      b.onclick=()=>newCaseFile(id)
      root.append(b)
    }
  }
  globalThis.prospectTools={crmReview,listing,selection,visitLines,watermark,statementLines,nearTerm,paymentRequest}
  function photos(root){
    root.innerHTML=`<label>Photo locale<input type="file" accept="image/jpeg,image/png,image/webp"></label>
      <label>Filigrane<input type="text" maxlength="50" value="LOGIS PRO AFRICA"></label>
      <label>Autorisation de diffusion<select><option value="">Interne ou contestée</option><option value="ok">Diffusion autorisée et vérifiée</option></select></label>
      <small>Vérifiez les visages, plaques et coordonnées visibles. Les métadonnées GPS disparaissent de la copie. L’original reste intact.</small>
      <button class="btn">Prévisualiser</button><div class="stack" role="status"></div>`
    const output=root.querySelector('[role=status]')
    let version=0
    root.oninput=()=>{version++;output.replaceChildren()}
    root.querySelector('button').onclick=async()=>{
      const current=++version
      const allowed=()=>root.isConnected&&el('dialog').open&&current===version&&root.querySelector('select').value==='ok'&&canExport()
      output.textContent='Préparation…'
      try{
        const canvas=await watermark(root.querySelector('[type=file]').files[0],root.querySelector('[type=text]').value)
        if(current!==version||!root.isConnected)return
        canvas.style.cssText='max-width:100%;max-height:42vh;object-fit:contain'
        output.replaceChildren(canvas)
        if(!allowed())return output.append('Aperçu interne uniquement.')
        const save=document.createElement('button')
        save.className='btn primary'
        save.textContent='Télécharger la copie JPEG'
        save.onclick=()=>canvas.toBlob(blob=>{
          if(!allowed())return
          if(!blob)return toast('Encodage impossible.','error')
          const a=document.createElement('a')
          a.href=URL.createObjectURL(blob)
          a.download='annonce.jpg'
          a.click()
          setTimeout(()=>URL.revokeObjectURL(a.href),30000)
        },'image/jpeg',.9)
        output.append(save)
      }catch(e){if(current===version)output.textContent=e.message}
    }
  }
  function printVisit(row){
    const lines=visitLines(row,state)
    if(!lines.length||!canExport())return
    const w=window.open('','_blank')
    if(!w)return toast('Autorisez l’ouverture de la fenêtre d’impression.','error')
    const doc=w.document,d=row.details
    doc.title='Bon de visite'
    doc.body.style.cssText='font:15px/1.5 system-ui;margin:36px;overflow-wrap:anywhere'
    function line(tag,text){
      const node=doc.createElement(tag)
      node.textContent=text
      doc.body.append(node)
      return node
    }
    line('h1','Bon de visite · '+d.reference)
    line('p',d.date+' · '+d.start+' – '+d.end+' · '+d.status)
    line('p','Rendez-vous · '+d.meeting)
    const table=line('table','')
    table.style.width='100%'
    for(const text of lines){
      const tr=table.insertRow()
      tr.insertCell().textContent=text
      tr.insertCell().textContent='□ Visité'
      tr.style.height='52px'
    }
    line('p','Observations ______________________________________')
    line('p','Visa du visiteur __________________  Visa de l’agent __________________')
    w.print()
  }
  globalThis.openProspectTools=(section)=>{
    const box=modal('Atelier de prospection',`<div class="stack" style="overflow-wrap:anywhere">
      <label>Outil<select id="prospectMode"><option>Annonces de lots</option><option>Photos et filigrane</option>
      ${state.caseFiles?'<option>Sélections privées</option><option>Bons de visite</option><option>Baisses de prix</option><option>Affaires et demandes</option><option>Achats sous 30 jours</option><option>Options et réservations</option><option>Offres par lot</option><option>Échéanciers en vigueur</option><option>Relevés acquéreurs</option><option>Conversions, freins et annonces</option>':''}</select></label>
      <section class="stack" id="prospectPanel"></section></div>`,720)
    const mode=box.querySelector('#prospectMode')
    if(section==='photos')mode.selectedIndex=1
    let watch
    function render(){
      clearInterval(watch)
      const panel=box.querySelector('#prospectPanel')
      const root=panel.cloneNode(false)
      panel.replaceWith(root)
      const kind=mode.selectedIndex
      if(kind===1)return photos(root)
      if(kind===11)return dashboard(root)
      const files=(state.caseFiles||[]).filter(c=>c.stage==='approved')
      const types=['','', 'salesSelection','salesTour','salesPriceDrop','salesOpportunity','salesOpportunity','salesOption','salesOffer','salePlan']
      const rows=kind===10?state.contacts.filter(p=>state.caseFiles.some(c=>c.caseType==='saleAllocation'&&c.details.buyer===p.id&&
        (c.stage==='approved'||c.stage==='archived'&&(c.approvedBy||c.history?.some(h=>h.stage==='approved'))))):
        kind===8?state.lots.filter(l=>files.some(c=>c.caseType==='salesOffer'&&c.linkedId===l.id)):
        kind===0?state.lots.filter(l=>listing(l,state,today())):files.filter(c=>c.caseType===types[kind]&&
        (kind!==2||selection(c.id,state,today()).length)&&(kind!==3||visitLines(c,state).length)&&
        (kind!==6||nearTerm(c,today(),state.caseFiles))&&(kind!==9||planStatus(c,state,today())))
      const name=id=>state.contacts.find(c=>c.id===id)?.name||'Client #'+id
      const title=r=>kind===10?name(r.id)+' · #'+r.id:[0,8].includes(kind)?'Lot '+r.number+' · #'+r.id:'#'+r.id+' · '+(r.details.reference||'Lot #'+r.linkedId)+' · '+([2,5,6].includes(kind)?name(r.linkedId):[7,9].includes(kind)?'Lot #'+r.linkedId:r.details.date||r.details.channel)
      root.innerHTML=`<select aria-label="Dossier ou lot">${rows.map((r,i)=>'<option value="'+i+'">'+esc(title(r))+'</option>').join('')||'<option>Aucun dossier disponible</option>'}</select><div class="stack" role="status"></div>`
      const pick=root.querySelector('select'),out=root.querySelector('[role=status]')
      const navigation=document.createElement('div')
      out.after(navigation)
      const button=(label,fn,target=root)=>{
        const b=document.createElement('button')
        b.className='btn'
        b.textContent=label
        b.onclick=fn
        target.append(b)
        return b
      }
      if(canWrite('caseFiles')&&globalThis.newCaseFile){
        const links=[['salesListing'],[],['salesSelection'],['salesTour','salesObservation'],['salesPriceDrop','buyerSearch','clientCommunication'],['salesOpportunity','salesMessage','salesResponse','salesOutcome'],
          ['salesOpportunity'],['salesOption','optionNotice','optionExtension','salesCancellation'],
          ['salesOffer','deedClosing'],['salePlan','planAmendment','saleDiscount'],['saleAllocation']]
        // Reprendre la sélection au clic, y compris après un changement de dossier.
        const origins={salesListing:'EX289',salesSelection:'EX285',salesTour:'EX291',salesObservation:'EX296',
          salesPriceDrop:'EX299',salesOpportunity:'EX283',salesMessage:'EX282',salesResponse:'EX284',salesOutcome:'EX300',
          salesOption:'EX302',optionNotice:'EX307',optionExtension:'EX310',salesOffer:'EX321',deedClosing:'EX335',
          salePlan:'EX342',planAmendment:'EX354',saleDiscount:'EX358',saleAllocation:'EX349'}
        for(const id of links[kind]){
          const def=caseTools.find(id)
          button('+ '+def.title,()=>{
            if(!canWrite('caseFiles')||!state.caseFiles)return
            const row=rows[pick.selectedIndex]
            const details={},initial={details,originEx:origins[id]}
            if(row){
              const d=row.details
              if([0,8].includes(kind))initial.linkedId=row.id
              else if(kind===10)details.buyer=row.id
              else if(caseTools.find(row.caseType)?.link===def.link)initial.linkedId=row.linkedId
              if(kind===3&&id==='salesObservation'&&d.status==='Effectuée')details.tour=d.reference
              if(kind===4&&id==='salesPriceDrop')details.listing=d.listing
              if(kind===5&&outcome(row,state.caseFiles)==='En cours'){
                if(id==='salesMessage'||id==='salesResponse')details.opportunity=d.reference
                if(id==='salesOutcome')details.source=row.id
              }
              if(kind===7){
                if(id==='optionNotice'||id==='optionExtension')details.source=row.id
                if(id==='optionExtension')details.previous=expiry(row,files)
                if(id==='salesCancellation')details.option=d.reference
              }
              if(kind===8&&id==='deedClosing'){
                const accepted=files.find(c=>c.caseType==='salesOffer'&&c.linkedId===row.id&&c.details.decision==='Acceptée')
                if(accepted)details.buyer=details.promisedBuyer=accepted.details.buyer
              }
              if(kind===9&&id==='saleDiscount')details.plan=row.id
              if(kind===9&&id==='planAmendment')details.initial=row.id
            }
            clearInterval(watch)
            newCaseFile(id,initial)
          }).dataset.salesCase=id
        }
      }
      const line=text=>{const p=document.createElement('div');p.textContent=text;out.append(p)}
      function update(){
        clearInterval(watch)
        out.replaceChildren()
        navigation.replaceChildren()
        const row=rows[pick.selectedIndex]
        if(!row)return
        const d=row.details
        const lotId=[0,8].includes(kind)?row.id:[3,4,7,9].includes(kind)?row.linkedId:null
        if(lotId&&allows('lots')&&state.lots.some(l=>l.id===lotId))
          button('Ouvrir la fiche du lot n° '+lotId,()=>{clearInterval(watch);showRecord('lots',lotId)},navigation).dataset.salesLot=lotId
        if(kind===0){
          const current=listing(row,state,today())
          if(!current)return render()
          line(current)
          watch=setInterval(()=>{
            if(!out.isConnected||!el('dialog').open){clearInterval(watch);return}
            if(listing(state.lots.find(l=>l.id===row.id),state,today())!==current)render()
          },1000)
        }
        if(kind===2){
          const current=selection(row.id,state,today())
          if(!current.length)return line('Sélection indisponible.')
          line('Consultation interne jusqu’au '+d.expires+' inclus.')
          current.forEach(line)
          const allowed=()=>canWrite('caseFiles')&&canExport()&&typeof openClientSharing==='function'
          if(allowed())button('Préparer le partage privé',()=>{
            const contact=state.contacts.find(c=>c.id===row.linkedId)
            if(!contact||!allowed()||!selection(row.id,state,today()).length)return render()
            clearInterval(watch)
            openClientSharing(contact)
            const source=el('modalBody').querySelector('[name=source]')
            if(source)source.value='Sélection:'+row.id
          },out)
          watch=setInterval(()=>{
            if(!out.isConnected||!el('dialog').open){
              clearInterval(watch)
              out.replaceChildren()
              pick.replaceChildren()
              return
            }
            const refreshed=selection(row.id,state,today())
            if(JSON.stringify(refreshed)!==JSON.stringify(current))render()
          },1000)
        }
        if(kind===3){
          line(d.date+' · '+d.start+' – '+d.end+' · '+d.meeting)
          visitLines(row,state).forEach(line)
          if(canExport())button('Imprimer le bon de visite',()=>printVisit(row),out)
        }
        if(kind===4){
          const lot=state.lots.find(l=>l.id===row.linkedId)
          const old=files.find(c=>c.id===d.listing&&c.caseType==='salesListing'&&c.linkedId===row.linkedId)
          if(withdrawn(state,row.linkedId,d.listing)||!available(lot,state,today()))return line('Annonce retirée ou lot indisponible. Relance suspendue.')
          if(!(lot?.price>0&&old?.details.published>lot.price))return line('Baisse non confirmée.')
          line(amount(old.details.published)+' → '+amount(lot.price)+' · '+d.channel+' · Aucun envoi')
          const ids=candidates(lot,state,today(),d.channel)
          if(!ids.length)line('Aucun candidat autorisé correspondant.')
          ids.forEach(id=>line('#'+id+' · '+name(id)))
        }
        if(kind===7){
          const end=expiry(row,files)
          const days=Math.round((Date.parse(end)-Date.parse(today()))/86400000)
          line(d.kind+' · '+name(d.buyer)+' · '+end+' inclus')
          line(days<0?(d.kind==='Réservation'?'Réservation maintenue':d.received?'Revue financière requise':'Option échue'):days+' jour(s) restant(s)')
          line(row.metrics?.['Conditions figées au visa']||'Tarif à vérifier sur le dossier')
          line('Fonds confirmés · '+amount(d.received))
          const request=paymentRequest(row,state,today())
          if(request){
            line(request)
            if(canExport())button('Imprimer la demande',()=>{
              const latest=state.caseFiles?.find(c=>c.id===row.id)
              if(!canExport()||paymentRequest(latest,state,today())!==request)return render()
              printSheet('Demande de règlement','<h1>Demande de règlement</h1><p>'+esc(request)+'</p>')
            },out)
          }
        }
        if(kind===8){
          for(const c of files.filter(c=>c.caseType==='salesOffer'&&c.linkedId===row.id)){
            const x=c.details
            line(x.reference+' · '+x.decision+' · Net vendeur '+amount(x.price-x.fees)+' · Délai '+x.delay+' jour(s) · Validité '+x.until)
          }
        }
        if(kind===9){
          const status=planStatus(row,state,today())
          if(!status)return line('Échéancier remplacé.')
          line('Principal restant · '+amount(status.outstanding)+' · Frais convenus hors capital · '+amount(d.fees))
          line('Exigible · '+amount(status.due)+' · Retard · '+status.delay+' jour(s)')
          line('Remises appliquées aux premiers termes ouverts · '+amount(status.reduction)+' · Crédit · '+amount(status.credit))
          line(status.next?'Premier terme ouvert · '+status.next:status.outstanding?'Appels suspendus jusqu’au '+d.freezeUntil:'Principal soldé, sans transfert de propriété')
          line('Calcul selon le principal déclaré au plan. Vérifiez les reçus dans le relevé acquéreur.')
          for(const t of status.payments)line(t.date+' · '+amount(t.amount)+' · Versé '+amount(t.applied)+' · Remise '+amount(t.discount)+' · Reste '+amount(t.open))
        }
        if(kind===10){
          try{
            const lines=statementLines(row.id,state)
            lines.forEach(line)
            if(canExport())button('Imprimer le relevé',()=>printSheet('Relevé acquéreur','<h1>Relevé acquéreur · '+esc(row.name)+'</h1>'+lines.map(t=>'<p>'+esc(t)+'</p>').join('')),out)
          }catch(e){line(e.message)}
        }
        if(kind===5||kind===6){
          const related=state.caseFiles.filter(c=>(c.stage==='approved'||c.stage==='archived'&&c.approvedBy)&&c.linkedId===row.linkedId&&c.details.opportunity?.trim().normalize('NFKC').replace(/\s+/g,' ').toUpperCase()===d.reference.normalize('NFKC').replace(/\s+/g,' ').toUpperCase())
          const messages=related.filter(c=>c.caseType==='salesMessage').sort((a,b)=>a.details.received.localeCompare(b.details.received))
          line(d.channel+' · '+d.campaign+' · '+outcome(row,state.caseFiles)+' · '+(d.messages+messages.length)+' demande(s) depuis le '+d.opened+' · Achat prévu le '+d.target)
          for(const c of messages)line(c.details.received+' · '+c.details.channel+' · '+c.details.summary)
          const response=related.find(c=>c.caseType==='salesResponse')
          if(response)line('Première réponse · '+response.metrics['Délai ouvré'])
        }
      }
      pick.onchange=update
      update()
    }
    mode.onchange=render
    render()
  }
})()
