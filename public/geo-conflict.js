// GEO057. Les saisies libres restent locales. Seuls les relevés explicitement
// enregistrés sont transmissibles avec leur révision originale et leur UUID.
;(()=>{
  'use strict'
  const map=()=>globalThis.geomap
  const ensure=(value,message)=>{if(!value)throw Error(message)}
  const now=()=>new Date().toISOString()
  const currentUser=()=>typeof sessionUser!=='undefined'?sessionUser:null
  const meter=Math.PI*6371008.8/180
  function compare(current,proposed){
    const a=current&&map().validate(current),b=map().validate(proposed)
    const view=map().viewport([...(a?.contour||[]),...b.contour])
    const xy=([x,y])=>[(x-view.center[0])*meter*Math.cos(view.center[1]*Math.PI/180),(y-view.center[1])*meter]
    const distance=(a,b)=>{const [x,y]=xy(a),[u,v]=xy(b);return Math.hypot(x-u,y-v)}
    function measure(ring){
      const points=ring.map(xy)
      let area=0,perimeter=0
      for(let i=0;i<points.length;i++){
        const [x,y]=points[i],[u,v]=points[(i+1)%points.length]
        area+=x*v-y*u
        perimeter+=Math.hypot(x-u,y-v)
      }
      return {area:Math.abs(area/2),perimeter,vertices:ring.length}
    }
    const left=a?measure(a.contour):null,right=measure(b.contour)
    return {current:left,proposed:right,view,delta:left?right.area-left.area:null,
      shift:a?distance(map().centroid(a.contour),map().centroid(b.contour)):null,
      gateway:a?.access&&b.access?distance(a.access,b.access):null,
      relation:a?map().relation(a.contour,b.contour):null}
  }
  function comparisons(ctx){
    const records=ctx.records.filter(r=>r.lotId===ctx.lot.id)
    const maps=records.filter(r=>r.kind==='map')
    const resolutions=new Map(records.filter(r=>r.kind==='decision'&&r.data.action==='resolve').map(r=>[r.data.source,r]))
    return records.filter(r=>r.kind==='decision'&&r.data.action==='proposal').map(proposal=>{
      const resolution=resolutions.get(proposal.id)
      const current=resolution?maps.find(r=>r.id===resolution.data.currentId):maps.at(-1)
      return {proposal,resolution,current}
    }).reverse()
  }
  const fmt=n=>n.toLocaleString('fr-FR',{maximumFractionDigits:2})
  function panel(ctx,entry){
    const {current,proposal,resolution}=entry,{esc}=ctx
    const a=current?.data,b=proposal.data.proposal,m=compare(a,b)
    const shape=(d,key)=>d?`<polygon class="${key}" points="${d.contour.map(p=>map().project(m.view,p).join(',')).join(' ')}"/>`:''
    const details=(d,item,tag,r)=>d?`<details class="geo-card"><summary>${tag} · n° ${r.id}</summary>
       <p>${esc(r.actor||'Agent')} · ${esc(r.at)}</p><p>${esc(d.provider)} · ${esc(d.rights)}</p>
       <strong>${item.vertices} sommets · ${fmt(item.area)} m² · ${fmt(item.perimeter)} m de périmètre</strong>
       <p>Portail · ${d.access?esc(d.access.join(' ')):'Non renseigné'}</p>
       <ol>${d.contour.map(p=>'<li>'+esc(p.join(' '))+'</li>').join('')}</ol></details>`:'<p>Aucun tracé serveur lors de la comparaison.</p>'
    const canResolve=ctx.writable&&!ctx.offline&&['manager','superadmin','foncier'].includes(ctx.user.role)&&!!ctx.resolve
    const node=document.createElement('details')
    node.className='geo-card gc-comparison'
    node.dataset.geoConflict=proposal.id
    node.open=!resolution
    node.innerHTML=`<summary>${resolution?'Arbitrage enregistré':'Tracé à arbitrer'} · proposition n° ${proposal.id}</summary>
      <p>Vert continu · serveur. Orange pointillé · proposition. Nord en haut.</p>
      <svg viewBox="0 0 720 450" role="img" aria-label="Comparaison des contours à la même échelle">${shape(a,'gc-current')}${shape(b,'gc-proposed')}</svg>
      ${a?`<p>Proposition moins serveur · ${m.delta>0?'+':''}${fmt(m.delta)} m². Déplacement des centroïdes · ${fmt(m.shift)} m.
        ${m.gateway!==null?'Écart des portails · '+fmt(m.gateway)+' m.':''}
        ${({area:'Surfaces superposées',edge:'Bord commun',vertex:'Contact ponctuel',none:'Contours disjoints'})[m.relation]}.</p>`:''}
      <small>Estimations locales à partir des coordonnées WGS84. Vérifier les mesures sur un plan métrique avant décision.</small>
      <div class="geo-grid">${details(a,m.current,'Serveur',current)}${details(b,m.proposed,'Proposition',proposal)}</div>
      ${resolution?`<p>${esc(resolution.actor||'Agent')} · ${esc(resolution.at)} · ${resolution.data.choice==='proposed'?'Proposition retenue':'Version serveur maintenue'} · ${esc(resolution.data.reason)}</p>`:
        canResolve?`<form><label>Décision technique<select name="choice" required><option value="">Examiner les deux versions…</option>
        <option value="current">${a?'Conserver la version serveur':'Écarter la proposition sans créer de contour'}</option>
        <option value="proposed">Retenir la proposition</option></select></label>
        <label>Motif et référence du contrôle<textarea name="reason" minlength="8" maxlength="600" required></textarea></label>
        <button type="button" class="primary" data-arbitrate>Enregistrer l’arbitrage</button>
        <small>Cette décision ne vaut pas visa commercial.</small><p role="alert" class="geo-error"></p></form>`:'<p>Arbitrage réservé à un technicien ou responsable habilité en ligne.</p>'}`
    const f=node.querySelector('form')
    if(f){
      f.onsubmit=e=>e.preventDefault()
      const button=f.querySelector('button')
      button.onclick=async()=>{
        if(button.disabled||!f.reportValidity())return
        button.disabled=true
        try{
          const reason=f.elements.reason.value.trim()
          ensure(reason.length>=8,'Précisez un motif de huit caractères minimum.')
          ensure(navigator.onLine!==false,'Reconnectez-vous et actualisez avant l’arbitrage.')
          await ctx.resolve({action:'resolve',source:proposal.id,choice:f.elements.choice.value,reason})
        }catch(err){f.querySelector('[role=alert]').textContent=err.message;ctx.notify(err.message)}
        finally{button.disabled=false}
      }
    }
    return node
  }
  // Stockage local minimal. Clé de chiffrement non exportable, propre au périmètre.
  const base=()=>globalThis.LOGIS_API_BASE||localStorage.getItem('logis_api_base')||''
  const identity=u=>JSON.stringify([base().replace(/\/+$/,''),u?.agencyId,u?.id,u?.login])
  const permissions=u=>JSON.stringify([identity(u),u?.role,[...(u?.restrictions||[])].sort()])
  function active(owner){
    try{
      const u=currentUser()
      if(!u?.id||!u.agencyId||!u.login||u.mustChangePassword||!u.active||permissions(u)!==owner)return false
      const session=JSON.parse(sessionStorage.getItem('logis_offline_session_v1'))
      return localStorage.getItem('logis_active_account_v1')===identity(u)&&session?.scope===identity(u)&&
        session.expiresAt>Date.now()&&permissions(session.user)===owner
    }catch{return false}
  }
  function snapshot(data){
    // Aucun prix, titulaire, identité, décision, pièce ou dossier dans la copie.
    const lots=data.lots.filter(l=>l.status!=='Inactif').map(({id,number,blockCode,phaseCode,area,developmentId,status})=>
      ({id,number,blockCode,phaseCode,area,developmentId,status}))
    const ids=new Set(lots.map(l=>l.id))
    const records=[...map().latest(data.records).values()].filter(r=>ids.has(r.lotId)).map(({id,lotId,at,data})=>
      ({id,lotId,kind:'map',at,data:map().validate(data)}))
    const status=Object.fromEntries(lots.map(l=>[l.id,{state:'Hors ligne',contour:!!data.status[l.id]?.contour}]))
    return {lots,records,status,plans:{},revision:data.revision,syncedAt:data.syncedAt,today:data.today,offline:true,
      writable:!!data.writable,user:{id:data.user.id,role:data.user.role},
      developments:data.developments.map(({id,name,city})=>({id,name,city}))}
  }
  let opening
  const retired=new WeakSet()
  function database(){
    if(!opening)opening=new Promise((resolve,reject)=>{
      const request=indexedDB.open('logis_releves_v1',1)
      request.onupgradeneeded=()=>request.result.createObjectStore('items')
      request.onerror=()=>reject(request.error)
      request.onsuccess=()=>{
        const db=request.result
        // Fermée par le navigateur ou supprimée à la demande : la prochaine lecture rouvre la base.
        db.onclose=()=>{opening=null}
        db.onversionchange=()=>{retired.add(db);db.close();opening=null}
        resolve(db)
      }
    }).catch(e=>{opening=null;throw e})
    return opening
  }
  const bytes=s=>new TextEncoder().encode(s)
  async function vault(account){
    const owner=permissions(account)
    const check=()=>ensure(active(owner),'Session modifiée ou expirée. Reconnectez-vous avant de reprendre le relevé.')
    check()
    let db=await database()
    const prefix=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes(owner))),v=>v.toString(16).padStart(2,'0')).join('')+':'
    const tx=(method,...args)=>new Promise((resolve,reject)=>{
      check()
      const write=['put','add','delete'].includes(method)
      let trans
      try{trans=db.transaction('items',write?'readwrite':'readonly',{durability:'strict'})}
      catch{trans=db.transaction('items',write?'readwrite':'readonly')}
      const op=trans.objectStore('items')[method](...args)
      trans.oncomplete=()=>resolve(op.result)
      trans.onabort=()=>reject(trans.error||Error('Stockage local indisponible.'))
    })
    const keyId=prefix+'key'
    let key
    async function unlock(){
      key=await tx('get',keyId)
      if(key)return
      const fresh=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
      try{await tx('add',fresh,keyId);key=fresh}
      catch(err){key=await tx('get',keyId);if(!key)throw err}
    }
    // Une connexion fermée n’a rien écrit : l’opération entière est reprise sur la base rouverte, avec sa clé.
    const lasting=work=>async(...args)=>{
      for(let turn=0;;turn++){
        try{
          if(turn){db=await database();await unlock()}
          return await work(...args)
        }catch(err){
          if(turn>=2||retired.has(db)||err?.name!=='InvalidStateError')throw err
          opening=null
        }
      }
    }
    await lasting(unlock)()
    async function put(id,data){
      const iv=crypto.getRandomValues(new Uint8Array(12))
      const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes(prefix+id)},key,bytes(JSON.stringify(data)))
      await tx('put',{iv,encrypted},prefix+id)
    }
    async function get(id){
      const value=await tx('get',prefix+id)
      if(!value)return null
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:value.iv,additionalData:bytes(prefix+id)},key,value.encrypted)
      check()
      return JSON.parse(new TextDecoder().decode(plain))
    }
    async function list(part){
      const ids=await tx('getAllKeys',IDBKeyRange.bound(prefix+part,prefix+part+'\uffff'))
      return ids.map(id=>id.slice(prefix.length))
    }
    return {owner,get:lasting(get),put:lasting(put),list:lasting(list),remove:lasting(id=>tx('delete',prefix+id)),check}
  }
  async function cache(account,data){
    try{
      ensure(account.id===data.user.id&&account.role===data.user.role&&
        JSON.stringify([...(account.restrictions||[])].sort())===JSON.stringify([...(data.user.restrictions||[])].sort()),'Compte différent.')
      const v=await vault(account)
      await v.put('map',snapshot(data))
      return true
    }catch{return false}
  }
  async function offline(account){
    try{return await (await vault(account)).get('map')}catch{return null}
  }
  const busy=new Set()
  // Une seule carte est visible à la fois. Ne pas conserver les anciens écrans de clients.
  let mounted
  const emit=()=>mounted?.()
  const uuid=()=>crypto.randomUUID()
  const pendingKey=input=>'pending:'+input.lotId+':'+input.operation
  function validInput(input,lotId){
    ensure(input?.kind==='map'&&input.lotId===lotId&&Number.isSafeInteger(lotId)&&lotId>0&&
      input.keepConflict===true&&/^[a-f0-9]{64}$/.test(input.revision)&&/^[a-f0-9-]{36}$/.test(input.operation),
      'Brouillon incompatible avec cette fiche.')
    map().validate(input.data)
  }
  async function migrate(v,account,lotId){
    const id='geo560:draft:'+JSON.stringify([base(),account.agencyId,account.id,account.login,lotId])
    const raw=sessionStorage.getItem(id)
    if(!raw)return
    const input=JSON.parse(raw)
    validInput(input,lotId)
    await v.put(pendingKey(input),input)
    v.check()
    if(sessionStorage.getItem(id)===raw)sessionStorage.removeItem(id)
  }
  const syncing=new Map()
  async function transmit(v,id,input,send){
    validInput(input,input.lotId)
    ensure(id===pendingKey(input),'Identifiant local incorrect.')
    if(busy.has(id))return
    busy.add(id)
    try{
      v.check()
      const result=await send(input)
      ensure(result?.id,'Confirmation absente. Le relevé reste en attente.')
      await v.remove(id)
      return result
    }finally{busy.delete(id);emit()}
  }
  async function flush(account){
    if(!account||navigator.onLine===false||!active(permissions(account)))return 0
    const v=await vault(account)
    let count=0
    for(const id of await v.list('pending:')){
      if(busy.has(id))continue
      const input=await v.get(id)
      if(!input)continue
      try{
        const result=await transmit(v,id,input,async body=>{
          const auth=await api('auth/me')
          ensure(auth.user&&permissions(auth.user)===v.owner,'Compte ou accès modifié.')
          v.check()
          const live=await api('geo560')
          ensure(live.writable&&live.user.id===account.id&&live.user.role===account.role&&
            live.lots.some(l=>l.id===body.lotId&&l.status!=='Inactif'),'Lot ou droit indisponible.')
          v.check()
          return api('geo560',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
        })
        if(result){
          count++
          if(active(v.owner)&&typeof toast==='function')toast(result.conflict?'Relevé transmis. Arbitrage technique requis.':'Relevé confirmé · n° '+result.id)
        }
      }catch(err){
        if(err.network||!active(v.owner)||[401,403].includes(err.status))break
      }
    }
    return count
  }
  async function sync(account){
    if(!account)return 0
    const key=permissions(account)
    if(!syncing.has(key))syncing.set(key,flush(account).finally(()=>syncing.delete(key)))
    return syncing.get(key)
  }

  function mount(ctx,{find,paint}){
    const host=ctx.root.querySelector('.gm-plan')
    for(const item of comparisons(ctx).reverse())host.prepend(panel(ctx,item))
    if(!ctx.writable||!ctx.account)return
    const box=document.createElement('section')
    box.className='geo-card gc-local'
    box.innerHTML='<p role="status" data-work-status>Préparation du stockage local…</p><div data-local-list></div>'
    host.prepend(box)
    const line=box.querySelector('[data-work-status]'),list=box.querySelector('[data-local-list]')
    const keys=['draft','access','provider','rights']
    const raw=()=>Object.fromEntries(keys.map(k=>[k,find(k).value]))
    const lotId=ctx.lot.id,work='work:'+lotId+':',queue='pending:'+lotId+':'
    let workId=null,revision=ctx.revision,touched=false,clock=0
    const storage=vault(ctx.account)
    const warn=()=>{line.textContent='Stockage local indisponible. Gardez cette page ouverte et enregistrez en ligne.'}
    const live=()=>box.isConnected&&active(permissions(ctx.account))
    const button=(text,handler)=>{
      const b=document.createElement('button')
      b.type='button';b.textContent=text
      b.onclick=async()=>{
        if(!live()||b.disabled)return
        b.disabled=true
        try{await handler()}catch(err){if(live())ctx.notify(err.message)}finally{b.disabled=false}
      }
      return b
    }
    let serial=Promise.resolve()
    function change(){
      touched=true
      const values=raw(),baseRevision=revision
      const tick=++clock
      const id=workId??=work+uuid()
      line.textContent='Conservation de la saisie…'
      serial=serial.then(async()=>{
        const v=await storage
        await v.put(id,{values,revision:baseRevision,at:now()})
        if(tick===clock)line.textContent='Saisie conservée sur cet appareil. Enregistrez la version pour la transmettre.'
      }).catch(warn)
    }
    function reset(){
      touched=true
      clock++
      const id=workId
      workId=null;revision=ctx.revision
      if(id)serial=serial.then(async()=>{await (await storage).remove(id);await show()}).catch(warn)
      line.textContent='Version serveur reprise.'
    }
    function restore(id,item){
      ensure(live(),'Session modifiée.')
      if(touched&&workId!==id&&!confirm('Remplacer le tracé affiché par cette saisie locale ?'))return
      touched=true
      workId=id;revision=item.revision
      for(const k of keys)find(k).value=item.values[k]
      line.textContent=revision===ctx.revision?'Saisie locale reprise. Vérifiez le tracé avant de l’enregistrer.':
        'Saisie reprise sur une ancienne version. Le serveur conservera les deux tracés pour arbitrage.'
      try{paint()}catch{line.textContent+=' Complétez les coordonnées en cours de saisie.'}
    }
    let displayedPending=false
    async function show(first=false){
      const v=await storage
      const ids=(await v.list(queue)).filter(id=>!busy.has(id))
      const works=await v.list(work)
      const content=document.createDocumentFragment()
      if(ids.length){
        const label=document.createElement('strong')
        label.textContent=ids.length===1?'1 relevé local non confirmé':ids.length+' relevés locaux non confirmés'
        content.append(label)
      }
      for(const id of ids){
        const input=await v.get(id)
        if(!input)continue
        validInput(input,lotId)
        const section=document.createElement('div')
        section.className='geo-row'
        const text=document.createElement('span')
        text.textContent=input.data.provider+' · '+input.data.contour.length+' sommets · '+input.operation.slice(0,8)
        const coords=document.createElement('details')
        const title=document.createElement('summary')
        title.textContent='Coordonnées'
        const points=document.createElement('p')
        points.textContent=input.data.contour.map(p=>p.join(' ')).join(' / ')
        coords.append(title,points)
        section.append(text,coords,button('Transmettre le brouillon',async()=>{
          const sent=await transmit(v,id,input,d=>ctx.save(d.data,d))
          if(sent&&live())await show()
        }),button('Abandonner le brouillon',async()=>{
          if(busy.has(id)||!confirm('Abandonner cet envoi local ? Une transmission déjà reçue par le serveur restera enregistrée.'))return
          await v.remove(id)
          await show()
        }))
        content.append(section)
      }
      for(const id of works){
        const item=await v.get(id)
        if(!item||!live())continue
        if(first&&works.length===1&&!ids.length&&!touched)restore(id,item)
        if(id!==workId)content.append(button('Reprendre la saisie du '+item.at.slice(0,16).replace('T',' ')+' UTC',()=>restore(id,item)))
      }
      if(live()){
        if(displayedPending&&!ids.length&&!touched)line.textContent='Aucun envoi local en attente. Actualisez pour consulter les versions serveur.'
        displayedPending=ids.length>0
        list.replaceChildren(content)
      }
    }
    function update(){
      if(!box.isConnected){mounted=null;return}
      if(live())show().catch(warn)
    }
    mounted=update
    const cleanup=new MutationObserver(()=>{
      if(!box.isConnected){if(mounted===update)mounted=null;cleanup.disconnect()}
    })
    cleanup.observe(document.body,{childList:true,subtree:true})
    const ready=storage.then(async v=>{
      await migrate(v,ctx.account,lotId)
      if(!touched)line.textContent='Brouillons locaux protégés. Les versions enregistrées hors ligne seront transmises au retour du réseau.'
      await show(true)
    }).catch(warn)
    for(const key of keys)find(key).addEventListener('input',change)
    async function save(data){
      await ready
      ensure(live(),'Session modifiée ou expirée. Reconnectez-vous.')
      const input={lotId,kind:'map',data,revision,keepConflict:true,operation:uuid()}
      validInput(input,lotId)
      let v
      const id=pendingKey(input)
      const old=workId,editAtSave=clock
      await serial
      try{
        v=await storage
        ensure(!(await v.list(queue)).length,'Transmettez d’abord le relevé en attente ou conservez la nouvelle saisie locale.')
      }catch(err){
        if(v)throw err
        ensure(navigator.onLine!==false,'Stockage indisponible. Conservez cette page ouverte.')
        return ctx.save(data,input)
      }
      ensure(clock===editAtSave,'Saisie modifiée. Vérifiez le tracé et enregistrez à nouveau.')
      await v.put(id,input)
      if(old&&editAtSave===clock)await v.remove(old)
      if(old===workId&&editAtSave===clock){workId=null;clock++;touched=false}
      try{
        if(navigator.onLine===false)throw Object.assign(Error('Hors ligne'),{network:true})
        await transmit(v,id,input,d=>ctx.save(d.data,d))
      }catch(err){
        line.textContent='Envoi non confirmé. Le relevé est conservé sur cet appareil.'
        await show()
        if(!err.network)throw err
      }
    }
    return {save,change,reset}
  }
  globalThis.geoconflict={compare,comparisons,snapshot,cache,offline,sync,mount}
  if(typeof window!=='undefined'){
    const resume=()=>{if(!document.hidden)sync(currentUser()).catch(()=>{})}
    window.addEventListener('online',resume)
    window.addEventListener('focus',resume)
    document.addEventListener('visibilitychange',resume)
    window.setInterval(resume,30000)
  }
})()
