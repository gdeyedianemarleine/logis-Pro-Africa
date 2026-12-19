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
    if((d.ocrZone||d.ocrProposal&&ctx.scanDigest)&&!validZone(d.ocrZone||"",order))errors.push('Zone OCR ou page invalide.')
    if(d.planLots){
      const ids=d.planLots.split(',').map(s=>s.trim())
      if(new Set(ids).size!==ids.length||ids.some(v=>!(/^[1-9]\d*$/.test(v))||!ctx.state.lots?.some(l=>l.id===Number(v))))
        errors.push('Indiquez des identifiants distincts de lots accessibles.')
    }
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
  function validZone(value,order){
    const [key,...rect]=value.split(':')
    const [x,y,w,h]=rect.map(Number)
    return order.includes(key)&&rect.length===4&&rect.every(n=>/^\d+$/.test(n))&&w>0&&h>0&&x+w<=100&&y+h<=100
  }
  async function digest(data){
    if(!/^data:image\/(?:png|jpeg|webp);base64,/.test(data||''))throw Error('Face indisponible. Vérifiez la conservation de l’image dans le scanner.')
    const bytes=Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0))
    const sum=await crypto.subtle.digest('SHA-256',bytes)
    return Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('')
  }
  globalThis.logisPacket={
    digest,extractReference,validZone,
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
      ['ocrZone','Zone OCR · face et rectangle en % (x, y, largeur, hauteur)','text',true],
      ['planLots','Plan partagé · identifiants des lots séparés par virgules','text',true],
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
    input('ocrZone').readOnly=true
    if(!read&&allows('scanner')&&globalThis.geoFiles){
      const orphan=document.createElement('button')
      orphan.type='button';orphan.className='btn';orphan.textContent='Scans sans dossier visible'
      const output=document.createElement('div')
      orphan.onclick=async()=>{
        try{
          if(!allows('scanner'))throw Error('Accès scanner refusé.')
          const {ids,next}=await api('scanner/scans?orphans=1'+(orphan.dataset.before?'&before='+orphan.dataset.before:''))
          orphan.dataset.before=next||''
          orphan.textContent=next?'Voir les scans précédents':'Scans sans dossier visible'
          if(!form.isConnected||!allows('scanner'))return
          output.textContent=ids.length?'À rapprocher · '+ids.join(', '):'Aucun scan à rapprocher.'
        for(const id of ids){
            const choose=document.createElement('button')
            choose.type='button';choose.className='btn';choose.textContent='Sélectionner le scan '+id
            choose.onclick=()=>{panel.querySelector('[data-id]').value=id;panel.querySelector('[data-face]').focus()}
            output.append(choose)
          }
        }catch(e){output.textContent=e.message}
      }
      panel.append(orphan,output)
    }
    if(row?.stage==='approved'&&read&&allows('scanner')&&canExport()&&globalThis.geoFiles){
      const exportBtn=document.createElement('button')
      exportBtn.type='button';exportBtn.className='btn';exportBtn.textContent='Exporter les originaux visés et le manifeste ZIP'
      exportBtn.onclick=async()=>{
        if(!canExport()||!allows('scanner')||!confirm('Exporter ces pièces confidentielles non masquées ?'))return
        exportBtn.disabled=true
        try{
          const files={},manifest={format:'LPA-1',packet:row.id,version:row.details.version,pages:[]}
          for(const {key,hash} of items){
            const data=(await api('scanner/scans/'+scan(key)))[face(key)]
            if(await digest(data)!==hash)throw Error('Empreinte non conforme.')
            const name=key+'.'+data.split(';')[0].split('/')[1]
            files[name]=Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0))
            manifest.pages.push({name,sha256:hash})
          }
          files['manifest.json']=new TextEncoder().encode(JSON.stringify(manifest,null,2))
          if(form.isConnected&&canExport()&&allows('scanner'))geoFiles.save(new Blob([fflate.zipSync(files,{level:0})],{type:'application/zip'}),'dossier-'+row.id+'.zip')
        }catch(e){message.textContent=e.message}
        finally{exportBtn.disabled=false}
      }
      panel.append(exportBtn)
    }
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
      input('ocrZone').value=''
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
        const zone=document.createElement('div')
        zone.className='case-actions'
        const defaults=input('ocrZone').value.split(':')
        zone.innerHTML=['Gauche','Haut','Largeur','Hauteur'].map((label,i)=>'<label>'+label+' (%)<input type="number" min="0" max="100" value="'+(defaults[0]===key&&validZone(input('ocrZone').value,[key])?defaults[i+1]:[0,0,100,100][i])+'"></label>').join('')
        image.append(zone)
        const coords=()=>[key,...Array.from(zone.querySelectorAll('input'),el=>el.value)].join(':')
        function crop(rect){
          if(!validZone(rect,[key])||!img.naturalWidth)throw Error('Vérifiez la zone et le chargement de la page.')
          const [x,y,w,h]=rect.split(':').slice(1).map(Number)
          const canvas=document.createElement('canvas')
          const left=Math.ceil(x*img.naturalWidth/100),top=Math.ceil(y*img.naturalHeight/100)
          const width=Math.floor((x+w)*img.naturalWidth/100)-left,height=Math.floor((y+h)*img.naturalHeight/100)-top
          if(width<=0||height<=0||width*height>32000000)throw Error('Zone vide ou trop grande.')
          canvas.width=width;canvas.height=height
          canvas.getContext('2d').drawImage(img,left,top,width,height,0,0,width,height)
          return canvas
        }
        if(read&&row?.stage==='approved'&&canExport()&&globalThis.geoFiles){
          const preview=document.createElement('button'),area=document.createElement('div')
          preview.type='button';preview.className='btn';preview.textContent='Prévisualiser uniquement la zone à diffuser'
          preview.onclick=()=>{
            area.replaceChildren()
            try{
              const rect=coords()
              if(rect.split(':').slice(1).map(Number).join(':')==='0:0:100:100')throw Error('Réduisez le cadre pour retirer les mentions privées.')
              const canvas=crop(rect),save=document.createElement('button')
              canvas.style.maxWidth='100%'
              save.type='button';save.className='btn';save.textContent='Télécharger cet extrait PNG après contrôle visuel'
              save.onclick=()=>canvas.toBlob(blob=>{if(blob&&canExport()&&allows('scanner')&&area.isConnected)geoFiles.save(blob,'extrait.png')})
              area.append(canvas,save)
            }catch(e){message.textContent=e.message}
          }
          zone.oninput=()=>area.replaceChildren()
          image.append(preview,area)
        }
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
              const rect=coords()
              const [result]=await LogisScan.recognize([crop(rect)],report)
              if(opened!==request||!form.isConnected)return
              const value=extractReference(result.text)
              if(!value)return report('Référence non reconnue. Saisissez-la manuellement.')
              input('ocrZone').value=rect
              input('ocrProposal').value=value
              input('ocrConfirmed').value='Non'
              draw()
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
        const origin=input('ocrZone').value
        if(input('ocrProposal').value&&origin.startsWith(key+':')&&validZone(origin,[key])){
          button('Revoir la zone OCR',async()=>{
            await open(key,false,i)
            const img=image.querySelector('img')
            if(!img)return
            await img.decode().catch(()=>{})
            if(!img.isConnected||!img.naturalWidth)return
            const [x,y,w,h]=origin.split(':').slice(1).map(Number)
            const width=Math.floor((x+w)*img.naturalWidth/100)-Math.ceil(x*img.naturalWidth/100)
            const height=Math.floor((y+h)*img.naturalHeight/100)-Math.ceil(y*img.naturalHeight/100)
            if(width<=0||height<=0||width*height>32000000)return
            const canvas=document.createElement('canvas')
            canvas.width=width;canvas.height=height
            canvas.style.maxWidth='100%'
            canvas.getContext('2d').drawImage(img,-Math.ceil(x*img.naturalWidth/100),-Math.ceil(y*img.naturalHeight/100))
            image.prepend(canvas)
          })
        }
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
        const proposal=input('ocrProposal').value,zone=input('ocrZone').value
        suggest()
        input('ocrProposal').value=proposal
        input('ocrZone').value=zone
        draw()
        original.dispatchEvent(new Event('input',{bubbles:true}))
      }
      if(!row)suggest()
      panel.querySelector('[data-add]').onclick=()=>open(panel.querySelector('[data-id]').value+panel.querySelector('[data-face]').value,true)
    }
    draw()
  }
})()
