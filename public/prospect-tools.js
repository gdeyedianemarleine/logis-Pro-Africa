// Atelier local. Aucune photo n’est transmise ni ajoutée à la fiche du client.
;(()=>{
  const {available,candidates,list}=globalThis.prospectSales
  const amount=n=>Number(n).toLocaleString('fr-FR')+' FCFA'
  function listing(lot,state,date){
    if(!available(lot,state,date)||!(lot.price>0&&lot.area>0))return ''
    // Ne jamais interpoler les textes libres du bien dans une annonce.
    return 'Terrain à vendre · '+Number(lot.area).toLocaleString('fr-FR')+' m² · '+amount(lot.price)+' · Réf. L'+Number(lot.id)
  }
  function selection(id,state,date){
    const row=state.caseFiles?.find(r=>r.caseType==='salesSelection'&&r.stage==='approved'&&r.id===id)
    if(!row||!(row.details.expires>=date))return []
    return list(row.details.lots).map(n=>listing(state.lots.find(l=>String(l.id)===n),state,date)).filter(Boolean)
  }
  function visitLines(row,state){
    if(row?.caseType!=='salesTour'||row.stage!=='approved'||row.details.status==='Absence')return []
    const ids=[String(row.linkedId),...list(row.details.others)]
    return ids.map(id=>state.lots.find(l=>String(l.id)===id)).filter(Boolean)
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
  globalThis.prospectTools={listing,selection,visitLines,watermark}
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
      const allowed=()=>root.isConnected&&current===version&&root.querySelector('select').value==='ok'&&canExport()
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
  globalThis.openProspectTools=()=>{
    const box=modal('Atelier de prospection',`<div class="stack" style="overflow-wrap:anywhere">
      <label>Outil<select id="prospectMode"><option>Annonces de lots</option><option>Photos et filigrane</option>
      ${state.caseFiles?'<option>Sélections privées</option><option>Bons de visite</option><option>Baisses de prix</option><option>Affaires et demandes</option>':''}</select></label>
      <section class="stack" id="prospectPanel"></section></div>`,720)
    const mode=box.querySelector('#prospectMode')
    let watch
    function render(){
      clearInterval(watch)
      const panel=box.querySelector('#prospectPanel')
      const root=panel.cloneNode(false)
      panel.replaceWith(root)
      const kind=mode.selectedIndex
      if(kind===1)return photos(root)
      const files=(state.caseFiles||[]).filter(c=>c.stage==='approved')
      const types=['','', 'salesSelection','salesTour','salesPriceDrop','salesOpportunity']
      const rows=kind===0?state.lots.filter(l=>listing(l,state,today())):files.filter(c=>c.caseType===types[kind]&&
        (kind!==2||selection(c.id,state,today()).length)&&(kind!==3||visitLines(c,state).length))
      const name=id=>state.contacts.find(c=>c.id===id)?.name||'Client #'+id
      const title=r=>kind===0?'Lot '+r.number+' · #'+r.id:'#'+r.id+' · '+(r.details.reference||'Lot #'+r.linkedId)+' · '+([2,5].includes(kind)?name(r.linkedId):r.details.date||r.details.channel)
      root.innerHTML=`<select aria-label="Dossier ou lot">${rows.map((r,i)=>'<option value="'+i+'">'+esc(title(r))+'</option>').join('')||'<option>Aucun dossier disponible</option>'}</select><div class="stack" role="status"></div>`
      const pick=root.querySelector('select'),out=root.querySelector('[role=status]')
      const button=(label,fn,target=root)=>{
        const b=document.createElement('button')
        b.className='btn'
        b.textContent=label
        b.onclick=fn
        target.append(b)
      }
      if(canWrite('caseFiles')&&globalThis.newCaseFile){
        const links=[['salesListing'],[],['salesSelection'],['salesTour','salesObservation'],['salesPriceDrop','buyerSearch','clientCommunication'],['salesOpportunity','salesMessage','salesResponse']]
        for(const id of links[kind])button('+ '+caseTools.find(id).title,()=>newCaseFile(id))
      }
      const line=text=>{const p=document.createElement('div');p.textContent=text;out.append(p)}
      function update(){
        clearInterval(watch)
        out.replaceChildren()
        const row=rows[pick.selectedIndex]
        if(!row)return
        const d=row.details
        if(kind===0)line(listing(row,state,today()))
        if(kind===2){
          const current=selection(row.id,state,today())
          if(!current.length)return line('Sélection indisponible.')
          line('Consultation interne jusqu’au '+d.expires+' inclus.')
          current.forEach(line)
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
          if(!(lot?.price>0&&old?.details.published>lot.price))return line('Baisse non confirmée.')
          line(amount(old.details.published)+' → '+amount(lot.price)+' · '+d.channel+' · Aucun envoi')
          const ids=candidates(lot,state,today(),d.channel)
          if(!ids.length)line('Aucun candidat autorisé correspondant.')
          ids.forEach(id=>line('#'+id+' · '+name(id)))
        }
        if(kind===5){
          const related=files.filter(c=>c.linkedId===row.linkedId&&c.details.opportunity?.trim().normalize('NFKC').replace(/\s+/g,' ').toUpperCase()===d.reference.normalize('NFKC').replace(/\s+/g,' ').toUpperCase())
          const messages=related.filter(c=>c.caseType==='salesMessage').sort((a,b)=>a.details.received.localeCompare(b.details.received))
          line(d.result+' · '+(d.messages+messages.length)+' demande(s) depuis le '+d.opened+' · Achat prévu le '+d.target)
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
