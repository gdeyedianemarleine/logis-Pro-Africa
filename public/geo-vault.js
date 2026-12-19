;(function(){
  'use strict'
  function check(condition,message){if(!condition)throw Error(message)}
  async function sha256(data){
    check(globalThis.crypto?.subtle,'Le contrôle du fichier requiert une connexion sécurisée HTTPS.')
    const bytes=await crypto.subtle.digest('SHA-256',data)
    return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
  }
  function encode(bytes){
    let text=''
    for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384))
    return btoa(text)
  }
  async function checkedBlob(row,received){
    check(received.id===row.id&&received.sha256===row.sha256&&received.size===row.size&&received.name===row.name&&
      typeof received.base64==='string' && received.base64.length===Math.ceil(row.size/3)*4,'Réponse différente de la pièce demandée.')
    const bytes=Uint8Array.from(atob(received.base64),s=>s.charCodeAt(0))
    check(bytes.length===row.size&&await sha256(bytes)===row.sha256,'Empreinte différente. Téléchargement annulé.')
    return new Blob([bytes],{type:'application/octet-stream'})
  }
  const volume=n=>n<1024?n+' octets':(n/1024).toLocaleString('fr-FR',{maximumFractionDigits:1})+' Kio'
  function render(ctx){
    const {account,esc,lot}=ctx
    if(!ctx.writable||!['manager','superadmin'].includes(account?.role)||account.restrictions?.length)return
    const section=document.createElement('section')
    section.className='geo-card geo-vault'
    section.textContent='Lecture du coffre des originaux…'
    ctx.root.prepend(section)
    const active=()=>section.isConnected&&section.closest('dialog')?.open!==false&&
      (typeof sessionUser==='undefined'||(sessionUser?.agencyId===account.agencyId&&sessionUser?.id===account.id&&
        sessionUser?.role===account.role&&!sessionUser.restrictions?.length))
    const names=new Map(ctx.developments.map(p=>[p.id,p.name]))
    const label=l=>[names.get(l.developmentId),l.phaseCode,l.blockCode?'Îlot '+l.blockCode:'','Lot '+l.number,'n° '+l.id].filter(Boolean).join(' · ')
    const lots=new Map(ctx.lots.map(l=>[l.id,label(l)]))
    const post=(path,data)=>api(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
    const query=selector=>section.querySelector(selector)
    async function load(){
      const {originals,capacity,maxPiece,used,maxFiles}=await api('geo-vault',{cache:'no-store'})
      if(!active())return
      check(Array.isArray(originals)&&Number.isSafeInteger(maxPiece),'Liste des originaux indisponible.')
      const onLot=originals.filter(e=>e.lotIds.includes(lot.id))
      const pending=originals.filter(e=>!e.lotIds.length)
      const elsewhere=originals.filter(e=>e.lotIds.length&&!e.lotIds.includes(lot.id))
      const renderRow=entry=>`<details data-origin="${entry.id}">
        <summary>n° ${entry.id} · ${esc(entry.name)} · ${volume(entry.size)}</summary>
        <p>Déposé par ${esc(entry.actor)} · ${esc(new Date(entry.at).toLocaleString('fr-FR'))}</p>
        <p>Empreinte SHA-256 · ${esc(entry.sha256)}</p>
        <p>${entry.lotIds.length?entry.lotIds.map(id=>esc(lots.get(id)||'n° '+id)).join(' / '):'Aucun lot identifié'}</p>
        <div class="geo-row">
          <button type="button" data-download>Récupérer l’original</button>
          ${entry.lotIds.includes(lot.id)?'':'<button type="button" data-link>Rattacher au lot courant</button>'}
        </div></details>`
      section.innerHTML=`<h3>Coffre privé des originaux</h3>
        <p class="geo-note">Direction habilitée · ${originals.length} / ${maxFiles} pièces · ${volume(used)} sur ${volume(capacity)} utilisés.
        Les pièces déposées ici sont conservées sur le serveur de l’agence. Au-delà de ${volume(maxPiece)}, utilisez le manifeste local ci-dessous.</p>
        <details><summary>Déposer un original</summary>
          <label>PDF, PNG, JPEG, TIFF, ZIP ou GeoPackage
            <input type="file" data-upload accept=".pdf,.jpg,.jpeg,.png,.tif,.tiff,.zip,.gpkg"></label>
          <label>Lots concernés · laisser vide si le dossier reste à identifier
            <select data-targets multiple size="4">${[lot,...ctx.lots.filter(l=>l.id!==lot.id)].map(l=>
              `<option value="${l.id}">${esc(label(l))}</option>`).join('')}</select></label>
          <div class="geo-row"><button type="button" data-current>Choisir le lot courant</button>
          <button type="button" data-none>Aucun lot</button>
          <button type="button" class="primary" data-submit>Déposer au coffre</button></div>
          <p class="geo-note" data-status></p>
          <p class="geo-note">Les fichiers identiques partagent le premier original. Un rattachement rouvre le contrôle des lots ajoutés et actualise cet onglet. Sauvegardez vos autres saisies avant de continuer.</p>
        </details>
        <details open><summary>Originaux du lot · ${onLot.length}</summary>${onLot.map(renderRow).join('')}</details>
        <details ${pending.length?'open':''}><summary>Originaux sans lot · ${pending.length}</summary>${pending.map(renderRow).join('')}</details>
        <details><summary>Autres originaux de l’agence · ${elsewhere.length}</summary>${elsewhere.map(renderRow).join('')}</details>
        <p class="geo-note">Téléchargements privés et journalisés. Faites contrôler les fichiers avant ouverture. Une empreinte ne certifie pas leur authenticité.</p>
        <p role="status" aria-live="polite"></p>`
      const targets=query('[data-targets]')
      const ids=()=>Array.from(targets.selectedOptions,o=>Number(o.value))
      const status=()=>{query('[data-status]').textContent=ids().length?ids().length+' lot(s) sélectionné(s).':'Cette pièce sera classée dans la file des originaux sans lot.'}
      targets.onchange=status
      query('[data-current]').onclick=()=>{targets.options[0].selected=true;status()}
      query('[data-none]').onclick=()=>{targets.selectedIndex=-1;status()}
      status()
      let busy=false
      section.onclick=async event=>{
        const button=event.target.closest('button[data-submit],button[data-link],button[data-download]')
        if(!button||busy||!active())return
        const row=originals.find(e=>e.id===Number(button.closest('[data-origin]')?.dataset.origin))
        const message=query('[role=status]')
        let confirmed=false
        try{
          busy=true
          section.inert=true
          message.textContent='Contrôle de la pièce…'
          if(button.hasAttribute('data-download')){
            const received=await post('geo-vault/'+row.id,{})
            const file=await checkedBlob(row,received)
            if(!active())return
            const a=document.createElement('a')
            a.href=URL.createObjectURL(file)
            a.download=row.name
            a.click()
            setTimeout(()=>URL.revokeObjectURL(a.href),30000)
            message.textContent='Empreinte conforme. Téléchargement demandé.'
            return
          }
          let payload
          if(row){
            if(!confirm('Rattacher « '+row.name+' » à '+label(lot)+' ? Le visa de ce lot sera à réexaminer.')){
              message.textContent=''
              return
            }
            payload={action:'link',source:row.id,lotIds:[lot.id],sha256:row.sha256}
          }else{
            const file=query('[data-upload]').files[0]
            check(file && file.size>0 && file.size<=maxPiece,'Choisissez une pièce non vide de '+volume(maxPiece)+' maximum.')
            const bytes=new Uint8Array(await file.arrayBuffer())
            payload={action:'deposit',name:file.name,base64:encode(bytes),lotIds:ids(),sha256:await sha256(bytes)}
          }
          if(!active())return
          message.textContent='Enregistrement privé…'
          const saved=await post('geo-vault',payload)
          if(!active())return
          check(Number.isSafeInteger(saved.id)&&saved.id>0&&Array.isArray(saved.lotIds),'Confirmation absente. Vérifiez le coffre avant de réessayer.')
          confirmed=true
          const note=(saved.replay?'Original déjà enregistré':'Enregistrement confirmé')+' · n° '+saved.id
          message.textContent=note
          if(typeof toast==='function')toast(note)
          // Les liens changent la révision du registre. Les orphelins ne modifient aucun visa.
          if(saved.lotIds.length)await ctx.refresh()
          else {
            await load()
            if(active())query('[role=status]').textContent=note
          }
        }catch(err){
          if(active()){
            message.textContent=(confirmed?'Enregistrement confirmé. Actualisation différée. ':'')+err.message
            ctx.notify(message.textContent)
          }
        }finally{section.inert=false;busy=false}
      }
    }
    load().catch(error=>{if(active()){section.textContent=error.message;ctx.notify(error.message)}})
  }
  globalThis.geovault={render,checkedBlob}
})()
