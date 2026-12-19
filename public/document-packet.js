// Les images restent dans le scanner. Le dossier conserve l’ordre et les empreintes des originaux.
;(()=>{
  const type='documentPacket'
  const normalize=s=>String(s||'').normalize('NFKC').trim().replace(/\s+/g,' ').toUpperCase()
  const pages=d=>d?.pages?.split(' ')||[]
  const hashes=d=>d?.hashes?.split(' ')||[]
  const face=p=>p.endsWith('R')?'image':'backImage'
  const scan=p=>Number(p.slice(0,-1))
  const valid=p=>/^[1-9]\d{0,14}[RV]$/.test(p)
  const sealed=r=>r.stage==='approved'||(r.stage==='archived'&&r.approvedBy)
  const packets=rows=>rows.filter(r=>r.caseType===type)
  const same=(r,id,ref)=>r.linkedId===id&&normalize(r.details.reference)===normalize(ref)
  function extractReference(text){
    const found=String(text||'').normalize('NFKC').match(/(?:réf(?:érence)?|ref(?:erence)?|numéro|n[°º])\s*[.:#-]?\s*([a-z0-9][a-z0-9./_-]{2,65})/i)
    return found?.[1]?.replace(/[.]+$/,'')||''
  }
  const conflict=(rows,id,ref,hash)=>rows.some(r=>!same(r,id,ref)&&hashes(r.details).includes(hash))
  const duplicate='Copie identique déjà enregistrée. Vérifiez les originaux.'
  function evaluate(d,ctx){
    const errors=[],order=pages(d),digests=hashes(d)
    const other=packets(ctx.state.caseFiles||[]).filter(r=>r.id!==ctx.id)
    const previous=other.filter(r=>sealed(r)&&same(r,ctx.record.id,d.reference)).sort((a,b)=>b.details.version-a.details.version)[0]
    const next=(previous?.details.version||0)+1
    if(d.version!==next)errors.push('Créez la version '+next+' sans remplacer les versions visées.')
    if(previous&&d.signed<previous.details.signed)errors.push('Signature antérieure à la version précédente.')
    const pending=(d.source==='Réception en ligne'||d.inspection)&&d.inspection!=='Contrôlé'
    if(ctx.stage==='approved'&&pending)errors.push('Document en quarantaine. Renvoyez le dossier pour contrôle.')
    if(d.ocrProposal&&d.ocrConfirmed!=='Oui')errors.push('Vérifiez la référence OCR sur la pièce et confirmez la référence saisie.')
    if(d.signed>ctx.today)errors.push('La signature ne peut pas être future.')
    if(other.some(r=>same(r,ctx.record.id,d.reference)&&r.stage==='review'&&r.details.version===d.version))
      errors.push('Une version attend déjà un visa.')
    if(!order.length||order.length>7||!order.every(valid)||digests.length!==order.length||!digests.every(h=>/^[a-f0-9]{64}$/.test(h))){
      errors.push('Sélectionnez de 1 à 7 faces archivées dans le scanner.')
    }else{
      if(new Set(order).size!==order.length||new Set(digests).size!==order.length||
        digests.some(h=>conflict(other,ctx.record.id,d.reference,h)))errors.push(duplicate)
      if(other.some(r=>sealed(r)&&same(r,ctx.record.id,d.reference)&&r.details.hashes===d.hashes))
        errors.push('Cette version est identique à une version déjà visée.')
      if(ctx.scanDigest&&!errors.length)order.forEach((p,i)=>{
        if(ctx.scanDigest(scan(p),face(p))!==digests[i])errors.push('Page '+(i+1)+' absente ou différente de l’original.')
      })
    }
    if(d.order!=='Validé')errors.push('Confirmez l’ordre des pages après lecture.')
    return {errors,metrics:{Classement:pending?'Quarantaine':ctx.stage==='approved'?'Visé':'Visa attendu','Nombre de pages':order.length,'Version attendue':next,'Ordre':order.join(' → ')}}
  }
  async function digest(data){
    if(!/^data:image\/(?:png|jpeg|webp);base64,/.test(data||''))throw Error('Face indisponible. Vérifiez la conservation de l’image dans le scanner.')
    const bytes=Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0))
    const sum=await crypto.subtle.digest('SHA-256',bytes)
    return Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('')
  }
  globalThis.logisPacket={
    digest,extractReference,
    quarantined:(rows,id)=>packets(rows).some(r=>!sealed(r)&&
      (r.details.source==='Réception en ligne'||r.details.inspection==='Rejeté'||r.details.inspection==='À contrôler')&&
      pages(r.details).some(p=>valid(p)&&scan(p)===Number(id))),
    inUse:(rows,id)=>packets(rows).some(r=>(r.stage!=='archived'||r.approvedBy)&&pages(r.details).some(p=>valid(p)&&scan(p)===Number(id)))
  }
  globalThis.logisCases.push({
    id:type,module:24,title:'Document signé · pages et versions',link:'contacts',evaluate,
    fields:[['reference','Référence stable du document','text'],['version','Version signée','number'],
      ['signed','Date de signature','date'],['pages','Faces ordonnées','text'],['hashes','Empreintes SHA-256','text'],
      ['source','Origine',['Interne','Réception en ligne'],true],
      ['inspection','Contrôle du fichier',['À contrôler','Contrôlé','Rejeté'],true],
      ['ocrProposal','Référence lue par OCR','text',true],['ocrConfirmed','Référence vérifiée sur la pièce',['Non','Oui'],true],
      ['order','Ordre des pages',['À contrôler','Validé']]]
  })
  if(typeof window==='undefined')return
  window.mountOriginalRegister=(form,row,read)=>{
    const locker=form.elements.namedItem('locker')
    if(locker&&row&&!row.details.locker&&read){
      locker.placeholder='Réservé au dépositaire'
      // L’aperçu ne reçoit pas la localisation privée. Le serveur relit l’original.
      if(row.caseType==='originalVault'&&row.stage==='review'){
        locker.value='Accès réservé'
        locker.dispatchEvent(new Event('input',{bubbles:true}))
      }
    }
    const panel=document.createElement('details')
    panel.open=true
    const loans=logisLoans(state.caseFiles,today())
    const deposits=state.caseFiles.filter(f=>f.caseType==='originalVault'&&f.stage==='approved')
    panel.innerHTML='<summary>Registre du coffre · '+deposits.length+' dépôts · '+loans.filter(l=>!l.returned).length+' prêts ouverts</summary>'
    const field=form.elements.namedItem('linkedId')
    const content=document.createElement('div')
    content.className='stack'
    panel.append(content)
    function draw(){
      content.replaceChildren()
      const line=(text,fill)=>{
        const node=document.createElement('div')
        node.textContent=text
        if(fill&&!read){
          const button=document.createElement('button')
          button.type='button'
          button.className='btn'
          button.textContent='Sélectionner'
          button.onclick=()=>{fill();field.dispatchEvent(new Event('input',{bubbles:true}));draw()}
          node.append(' ',button)
        }
        content.append(node)
      }
      const id=Number(field.value)
      for(const r of deposits.filter(f=>!id||f.linkedId===id)){
        const d=r.details
        line(d.reference+' · '+d.kind+' · Entrée '+d.received+(d.locker?' · Casier '+d.locker:''),
          form.elements.holder&&(()=>{field.value=r.linkedId;form.elements.reference.value=d.reference}))
      }
      for(const r of loans.filter(f=>!id||f.client===id)){
        line('Prêt #'+r.id+' · '+r.reference+' · '+r.status+' · Retour attendu '+r.due+(r.returned?' · Rendu '+r.returned:''),
          !r.returned&&form.elements.loanId&&(()=>{field.value=r.client;form.elements.loanId.value=r.id}))
      }
      if(!content.childNodes.length)line('Aucun mouvement visé.')
    }
    field.addEventListener('change',draw)
    form.querySelector('fieldset').after(panel)
    draw()
  }
  window.mountDocumentPacket=(form,row,read)=>{
    const input=k=>form.elements.namedItem(k)
    const original=input('pages'),fingerprints=input('hashes')
    for(const control of [original,fingerprints])control.parentElement.style.display='none'
    let items=pages(row?.details).map((key,i)=>({key,hash:hashes(row.details)[i]}))
    const panel=document.createElement('section')
    panel.className='stack'
    panel.innerHTML='<b>Lecteur des originaux · 7 pages maximum</b>'+
      '<small>Conservez les images dans le scanner. Pour remplacer un document visé, créez un nouveau contrôle avec la même référence et le numéro de version suivant. Chaque signature reste à contrôler sur la pièce.</small>'+
      (read?'':'<div class="case-actions"><label>Scan enregistré<input type="number" data-id min="1" placeholder="N° du scan"></label><label>Face<select data-face><option value="R">Recto</option><option value="V">Verso</option></select></label><button type="button" class="btn" data-add>Ajouter la face</button></div>')+
      '<div data-pages></div><p role="status" aria-live="polite"></p><div data-image></div>'
    form.querySelector('fieldset').after(panel)
    const list=panel.querySelector('[data-pages]'),message=panel.querySelector('[role=status]'),image=panel.querySelector('[data-image]')
    input('ocrProposal').readOnly=true
    let request=0
    const rows=()=>packets(state.caseFiles||[]).filter(f=>f.id!==row?.id)
    const linked=()=>Number(input('linkedId').value)
    const reference=()=>input('reference').value
    function clear(){
      request++
      image.replaceChildren()
      message.textContent=''
    }
    function update(){
      clear()
      original.value=items.map(x=>x.key).join(' ')
      fingerprints.value=items.map(x=>x.hash).join(' ')
      input('order').value='À contrôler'
      input('ocrProposal').value=''
      input('ocrConfirmed').value='Non'
      if(input('source').value==='Réception en ligne')input('inspection').value='À contrôler'
      draw()
      original.dispatchEvent(new Event('input',{bubbles:true}))
    }
    async function open(key,add,index){
      clear()
      const ticket=request
      try{
        if(!linked()||!reference().trim())throw Error('Sélectionnez le client et renseignez la référence.')
        if(!valid(key))throw Error('Numéro de scan invalide.')
        if(!allows('scanner'))throw Error('Accès scanner refusé.')
        if(add&&items.length>=7)throw Error('Sept pages maximum.')
        if(rows().some(r=>r.linkedId!==linked()&&pages(r.details).includes(key)))throw Error(duplicate)
        message.textContent='Contrôle de l’empreinte…'
        const data=(await api('scanner/scans/'+scan(key)))[face(key)]
        const hash=await digest(data)
        if(ticket!==request||!form.isConnected)return
        if(conflict(rows(),linked(),reference(),hash)||(add&&items.some(x=>x.hash===hash)))throw Error(duplicate)
        if(!add&&hash!==items[index].hash)throw Error('Empreinte différente de la pièce conservée.')
        if(add){items.push({key,hash});index=items.length-1;update()}
        const img=document.createElement('img')
        img.alt='Page '+(index+1)
        img.style.cssText='display:block;max-width:100%;max-height:60vh;margin:auto'
        img.src=data
        image.append(img)
        if(!read){
          const button=document.createElement('button')
          button.type='button'
          button.className='btn'
          button.textContent='Lire la référence par OCR local'
          const opened=request
          button.onclick=async()=>{
            button.disabled=true
            const report=text=>{if(opened===request)message.textContent=text}
            try{
              const [result]=await LogisScan.recognize([data],report)
              if(opened!==request||!form.isConnected)return
              const value=extractReference(result.text)
              if(!value)return report('Référence non reconnue. Saisissez-la manuellement.')
              input('ocrProposal').value=value
              input('ocrConfirmed').value='Non'
              input('ocrProposal').dispatchEvent(new Event('input',{bubbles:true}))
              report('Lecture '+Math.round(result.confidence*100)+' % · '+value+' · Comparez avec la pièce et confirmez la référence en haut du formulaire.')
            }catch(e){report(e.message)}
            finally{button.disabled=false}
          }
          image.append(button)
        }
        message.textContent='Page '+(index+1)+' sur '+items.length+' · empreinte SHA-256 vérifiée'
      }catch(e){if(ticket===request)message.textContent=e.message}
    }
    function draw(){
      list.replaceChildren()
      items.forEach(({key},i)=>{
        const line=document.createElement('div')
        line.className='case-actions'
        function button(label,action){
          const btn=document.createElement('button')
          btn.type='button';btn.className='btn';btn.textContent=label;btn.onclick=action
          line.append(btn)
        }
        button('Lire '+(i+1)+' · '+key,()=>open(key,false,i))
        if(!read){
          for(const delta of [-1,1])if(items[i+delta])button(delta<0?'Monter':'Descendre',()=>{
            items.splice(i+delta,0,...items.splice(i,1));update()
          })
          button('Retirer',()=>{items.splice(i,1);update()})
        }
        list.append(line)
      })
    }
    if(!read){
      const suggest=()=>{
        const versions=rows().filter(r=>sealed(r)&&same(r,linked(),reference())).map(r=>r.details.version)
        input('version').value=Math.max(0,...versions)+1
        update()
      }
      input('linkedId').onchange=()=>{items=[];input('ocrProposal').value='';suggest()}
      input('source').onchange=()=>{input('inspection').value='À contrôler';original.dispatchEvent(new Event('input',{bubbles:true}))}
      input('reference').oninput=()=>{
        const proposal=input('ocrProposal').value
        suggest()
        input('ocrProposal').value=proposal
        original.dispatchEvent(new Event('input',{bubbles:true}))
      }
      if(!row)suggest()
      panel.querySelector('[data-add]').onclick=()=>open(panel.querySelector('[data-id]').value+panel.querySelector('[data-face]').value,true)
    }
    draw()
  }
})()
