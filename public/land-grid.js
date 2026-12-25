// Tableur foncier · grille virtualisée, vues Kanban, Fiches, Carte et Synthèse.
// La saisie reste à l’écran tant que le serveur ne l’a pas confirmée.
;(()=>{
  const {sheets,groups,right,value,complete,context,plain,schedule,riskLabel}=landSheets
  const ROW=36,HEAD=38,LIMIT=500
  const native={
    developments:{key:'developments',group:'parcellaire',title:'Lotissements',one:'un lotissement',native:true,name:'name',hint:'Fiches du module Lotissements. Les contrôles cadastraux continuent de s’appliquer.',
      cols:['name*|Lotissement|text','city*|Commune|text','village|Village ou quartier|text','ownerId*|Propriétaire|ref:contacts','area*|Surface (m²)|num','lots|Lots|calc:num','libres|Vendables|calc:num','valeur|Valeur des lots libres|calc:money','reference|Référence|text','regime|Régime|pick:À qualifier,Urbain,Rural','sourceRef|Pièce source|text','roadArea|Voirie (m²)|num','facilityArea|Équipements (m²)|num','planVersion|Version du plan|text'],
      sent:['name','city','area','ownerId','reference','village','formerName','regime','sourceRef','roadArea','facilityArea','planVersion','visa'],
      calc:{lots:r=>state.lots.filter(l=>l.developmentId===r.id&&l.status!=='Inactif').length,libres:r=>state.lots.filter(l=>l.developmentId===r.id&&l.status==='Disponible').length,
        valeur:r=>state.lots.reduce((n,l)=>n+(l.developmentId===r.id&&l.status==='Disponible'?l.price:0),0)}},
    lots:{key:'lots',group:'parcellaire',title:'Lots à vendre',one:'un lot',native:true,name:'number',stage:'status',hint:'Stock commercial. Une vente ou une réservation garde les contrôles du module Lots.',
      cols:['number*|N° de lot|text','blockCode|Îlot|text','developmentId*|Lotissement|ref:developments','area*|Surface (m²)|num','price*|Prix (FCFA)|money','prixm2|Prix au m²|calc:money','status*|Statut|pick:Disponible,Réservé,Vendu','clientId|Client|ref:contacts','usageType|Affectation|pick:Commercialisable,Espace vert,Équipement collectif,Compensation,Hors marché','freeze|Gel|pick:Technique,Opposition,Litige','idufci|IDUFCI|text','cadastralRef|Référence cadastrale|text','reference|Référence|text'],
      sent:['developmentId','phaseCode','blockCode','number','idufci','cadastralRef','usageType','freeze','area','price','status','clientId','reference'],
      calc:{prixm2:r=>r.area?Math.round(r.price/r.area):null}}
  }
  for(const def of Object.values(native)){
    def.columns=def.cols.map(spec=>{
      const [name,label,kind]=spec.split('|'),[type,options]=[kind.split(':')[0],kind.split(':').slice(1).join(':')]
      return {key:name.replace('*',''),label,required:name.endsWith('*'),type:type==='calc'?'num':type,...(type==='calc'?{calc:true,format:options}:{}),...(type==='pick'?{options:options.split(',')}:{}),...(type==='ref'?{ref:options}:{})}
    })
    def.inputs=def.columns.filter(c=>!c.calc)
  }
  const all={...sheets,...native}
  const views=new Map(),own=new Set()
  let root,def,view,editor=null,current='parcelles',pop=null,cached=null,cachedRows=null,stamp=0,cachedStamp=-1

  const $=q=>root?.querySelector(q)
  const drawn={undo:'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',redo:'m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',upload:'M12 16V4m0 0L7 9m5-5 5 5M4 17v3h16v-3',columns:'M4 4h16v16H4zM10 4v16M15 4v16'}
  const glyph=k=>`<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${drawn[k]}"/></svg>`
  const may=(perm,d=def)=>d.native?(perm==='del'?canDelete(d.key):perm==='read'||canWrite(d.key)):right(d.key,sessionUser,perm)
  const readable=()=>Object.values(all).filter(d=>may('read',d))
  function ctx(){
    if(!cached||cachedRows!==state.landRows||cachedStamp!==stamp){
      cached=context(state.landRows||[],today())
      cachedRows=state.landRows
      cachedStamp=stamp
    }
    return cached
  }
  const rowsOf=d=>d.native?state[d.key].filter(r=>r.status!=='Inactif'):ctx().rows(d.key)
  const byId=(d,id)=>d.native?state[d.key].find(r=>r.id===id):(state.landRows.find(r=>r.id===id)&&{...state.landRows.find(r=>r.id===id).cells,id})
  const get=(d,col,row)=>col.calc?d.calc[col.key](row,ctx()):row[col.key]
  let names=null,namesFor=null
  function refMap(kind){
    if(namesFor!==state||names.stamp!==stamp){names=new Map();names.stamp=stamp;namesFor=state}
    if(!names.has(kind)){
      const list=kind==='contacts'?(state.contacts||[]).map(c=>[c.id,c.name,c.phone]):kind==='lots'?state.lots.map(l=>[l.id,'Lot '+l.number+(l.blockCode?' · Îlot '+l.blockCode:''),state.developments.find(d=>d.id===l.developmentId)?.name])
        :kind==='developments'?state.developments.map(d=>[d.id,d.name,d.city]):ctx().rows(kind).map(r=>[r.id,String(r[sheets[kind].name]??'n° '+r.id),'n° '+r.id])
      names.set(kind,new Map(list.map(([id,label,hint])=>[id,{v:id,label,hint}])))
    }
    return names.get(kind)
  }
  const nf=(v,d=2)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d})
  const fdate=d=>d?d.slice(8)+'/'+d.slice(5,7)+'/'+d.slice(0,4):''
  function text(col,v){
    if(v===null||v===undefined||v==='')return ''
    if(col.type==='ref')return refMap(col.ref).get(v)?.label??'Fiche n° '+v
    if(col.type==='bool')return v?'Oui':''
    if(col.type==='date')return fdate(v)
    if(col.format==='pct')return nf(v,1)+' %'
    if(col.type==='money'||col.format==='money')return nf(v,0)
    if(col.type==='coord')return nf(v,8)
    if(col.type==='num')return nf(v)
    return String(v)
  }
  const raw=(col,v)=>v===null||v===undefined?'':col.type==='ref'?text(col,v):col.type==='date'?fdate(v):col.type==='bool'?(v?'Oui':'Non'):typeof v==='number'?String(v).replace('.',','):String(v)
  const right_=col=>['num','money','coord'].includes(col.type)
  const good=['Sécurisé','Conforme','Valide','Validé','Validée','Obtenu','Délivré','Soldé','Soldée','À jour','Dans les temps','Disponible','Terminé','Terminée','Levée','Libre','Résolue','Suffisant','Répondu','Confirmée','Gagné','Réceptionné','Signée','Livré','En stock','Remis','Accepté','Immatriculation','Concordant','Complète','Complet','Atteint','Adoptée','Rendu','Présent','Libérée','Reconduit','Affichée','Engagé','Transmis'],
    bad=['Litigieux','Risque élevé','Non conforme','Expiré','En retard','Rejeté','Rejetée','Ouverte','Conflit','Budget dépassé','À commander','À relancer','Plus de 90 j','61 à 90 j','En panne','Perdu','Tribunal','Hors service','À faire','Double vente','Refusé','Refusée','Discordance','Dépassée','Non atteint','Délai trop court','Incomplet','À réclamer','Voix à corriger','Confirmé','Convention manquante'],
    warn=['À vérifier','À renouveler','Proche','À échoir','1 à 30 j','31 à 60 j','Complément demandé','En maintenance','Réservé','Médiation','À valider','À relire','Demandé','En attente','Suspendu','À contrôler','Demandée','Non comparé','À compléter','À envoyer','Sorti','Absente','Prise en charge','Retard probable','Budget sous tension','À évaluer','Attestation à remettre']
  const tone=v=>good.includes(v)?'ok':bad.includes(v)?'danger':warn.includes(v)?'warn':'muted'
  const isTag=col=>col.type==='pick'&&!col.open||col.format==='tag'
  function cellHtml(col,v){
    const t=text(col,v)
    if(!t)return ''
    if(col.format==='score')return `<span class="tb-score" data-level="${v>=50?'danger':v>=20?'warn':'ok'}"><i style="width:${v}%"></i><b>${v}</b></span>`
    if(isTag(col))return `<span class="tb-tag ${tone(t)}">${esc(t)}</span>`
    if(col.type==='bool')return '<span class="tb-check" role="img" aria-label="Oui">'+icon('check',15)+'</span>'
    return esc(t)
  }

  // Préférences d’affichage, jamais les données.
  const prefKey=()=>'logis_tableur_'+(sessionUser?.agencyId||0)+'_'+(sessionUser?.id||0)
  function prefs(next){
    try{
      if(next)localStorage.setItem(prefKey(),JSON.stringify(next))
      else return JSON.parse(localStorage.getItem(prefKey()))||{}
    }catch{return {}}
  }
  function keep(){
    const p=prefs()
    p.sheet=current
    ;(p.sheets||={})[current]={hidden:[...view.hidden],widths:view.widths,mode:view.mode}
    prefs(p)
  }
  function viewOf(key){
    if(!views.has(key)){
      const p=prefs().sheets?.[key]||{}
      views.set(key,{mode:p.mode||(matchMedia('(max-width:760px)').matches?'fiches':'grille'),sort:null,filters:{},search:'',hidden:new Set(p.hidden||all[key]?.hide||[]),widths:p.widths||{},order:null,cur:[0,0],anchor:[0,0],scroll:[0,0],draft:{},by:null,sum:null,shown:60})
    }
    return views.get(key)
  }
  const cols=()=>def.columns.filter(c=>c.key===def.name||!view.hidden.has(c.key))
  const width=c=>view.widths[c.key]||(c.key===def.name?210:c.format==='score'?96:c.type==='long'?220:c.type==='bool'?96:c.type==='date'?118:right_(c)?128:c.type==='ref'?170:148)
  function order(){
    if(view.order)return view.order
    let rows=rowsOf(def)
    const q=plain(view.search).split(' ').filter(Boolean)
    if(q.length)rows=rows.filter(r=>{const t=plain(def.columns.map(c=>text(c,get(def,c,r))).join(' ')+' '+r.id);return q.every(x=>t.includes(x))})
    for(const [key,f] of Object.entries(view.filters)){
      const col=def.columns.find(c=>c.key===key)
      rows=rows.filter(r=>f.has(text(col,get(def,col,r))))
    }
    if(view.sort){
      const [key,dir]=view.sort,col=def.columns.find(c=>c.key===key)
      const keys=new Map(rows.map(r=>{const v=get(def,col,r);return [r.id,right_(col)||col.type==='date'?v??null:text(col,v)||null]}))
      const order=new Intl.Collator('fr',{numeric:true,sensitivity:'base'})
      rows=rows.slice().sort((a,b)=>{
        const x=keys.get(a.id),y=keys.get(b.id)
        if(x===null||y===null)return (x===null)-(y===null)||a.id-b.id
        return (typeof x==='number'?x-y:order.compare(x,y))*dir||a.id-b.id
      })
    }
    return view.order=rows.map(r=>r.id)
  }
  const resort=()=>{view.order=null;stamp++}

  // --- Enregistrement ---------------------------------------------------------
  const queue=[]
  let sending=null,trouble='',timer=null,temp=0,cacheTimer=null
  const history=[],future=[]
  const token=()=>'tableur-'+Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('')
  const pending=()=>queue.length+(sending?.ops.length||0)
  // Chaque onglet tient son journal. Un verrou du navigateur indique qu’il est encore ouvert :
  // sans verrou, le prochain onglet du même compte reprend la saisie laissée en attente.
  const tab=token(),shelf='logis.tableur.v1.'
  let kept=true
  const mark=()=>shelf+JSON.stringify([logisNavigation.scope(sessionUser,false),tab])
  navigator.locks?.request(shelf+tab,()=>new Promise(()=>{})).catch(()=>{})
  function keep(){
    if(!sessionUser||!window.logisNavigation?.scope)return
    if(!pending()){unstash(mark());kept=true;return}
    const before=kept
    return stash(mark(),{temp,sending:sending?.ops.length?{key:sending.key,ops:sending.ops}:null,queue}).then(ok=>{kept=ok;if(ok!==before)show();return ok})
  }
  // Écriture chiffrée sur l’appareil. Si la page se ferme avant la fin du chiffrement, la saisie est écrite telle quelle :
  // elle sera chiffrée à la prochaine reprise.
  const waiting=new Map()
  async function stash(name,value){
    const body=JSON.stringify(value);waiting.set(name,body)
    try{
      const text=window.logisOffline?.sealText?await logisOffline.sealText(name,JSON.parse(body)):body
      if(waiting.get(name)!==body)return true
      localStorage.setItem(name,text);waiting.delete(name);return true
    }catch{if(waiting.get(name)===body)waiting.delete(name);return false}
  }
  const unstash=name=>{waiting.delete(name);localStorage.removeItem(name)}
  const unwrap=(name,text)=>window.logisOffline?.openText?logisOffline.openText(name,text):Promise.resolve(JSON.parse(text||'null'))
  addEventListener('pagehide',()=>{for(const [name,body] of waiting)try{localStorage.setItem(name,body)}catch{}})
  let adopting=null
  function adopt(){
    if(!sessionUser||!state?.landRows||!window.logisNavigation?.scope||!navigator.locks)return
    return adopting??=recover().catch(()=>{}).finally(()=>{adopting=null})
  }
  async function recover(){
    aside()
    const user=sessionUser,owner=logisNavigation.scope(user,false)
    const names=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).filter(k=>k?.startsWith(shelf))
    for(const name of names){
      let from,id
      try{[from,id]=JSON.parse(name.slice(shelf.length))}catch{continue}
      if(from!==owner||id===tab)continue
      await navigator.locks.request(shelf+id,{ifAvailable:true},async lock=>{
        if(!lock||user!==sessionUser||pending())return
        const saved=await unwrap(name,localStorage.getItem(name))
        if(!saved||user!==sessionUser||pending())return
        // Même clé pour le lot déjà parti : le serveur ne l’enregistre qu’une fois.
        temp=Math.min(temp,saved.temp||0,...state.landRows.map(r=>r.id))
        sending=saved.sending?{...saved.sending,user}:null
        if(sending)own.add(sending.key)
        queue.push(...saved.queue||[])
        ;[...(sending?.ops||[]),...queue].forEach(applyLocal)
        if(await keep()===false)return
        localStorage.removeItem(name)
        stamp++
        const n=pending()
        if(n)toast('Reprise de '+accord(n,'modification(s)')+' du tableur en attente.')
        sync()
        if(root?.isConnected)draw()
        await (sending?send():flush())
      })
      if(pending())return
    }
  }
  function sync(){keep();show()}
  function show(){
    const node=$('[data-sync]')
    if(!node)return
    const n=pending()
    node.dataset.state=trouble?'off':n?'busy':'ok'
    node.innerHTML=trouble?icon('alert',15)+`<span>${n} modification${n>1?'s':''} ${kept?'en attente · conservée':'non enregistrée'}${n>1?'s':''}${kept?' sur cet appareil':' · gardez cette page ouverte'}</span><button type="button" data-act="retry">Réessayer</button>`
      :n?'<i class="tb-spin"></i><span>Enregistrement…</span>':icon('check',15)+'<span>Enregistré</span>'
    const refusals=aside();if(refusals.length)node.insertAdjacentHTML('beforeend',`<button type="button" class="tb-aside" data-act="conflicts">${accord(refusals.length,'saisie(s)')} à vérifier</button>`)
  }
  const local=id=>state.landRows.find(r=>r.id===id)
  function patch(id,cells){
    const r=local(id)
    if(!r)return
    const next={...r.cells,...cells}
    for(const k of Object.keys(next))if(next[k]===null||next[k]===undefined)delete next[k]
    r.cells=next
  }
  function applyLocal(op){
    // Une ligne déjà présente, reprise d’une copie locale, n’est pas ajoutée deux fois.
    if(op.op==='add'){state.landRows=state.landRows.filter(r=>r.id!==op.id);state.landRows.push({id:op.id,sheet:op.sheet,cells:Object.fromEntries(Object.entries(op.cells).filter(([,v])=>v!==null)),editor:sessionUser.name})}
    else if(op.op==='del')state.landRows=state.landRows.filter(r=>r.id!==op.id)
    else patch(op.id,op.cells)
  }
  function push(ops){
    for(const op of ops){
      applyLocal(op)
      const parent=op.op==='set'&&op.id<0&&queue.find(o=>o.op==='add'&&o.id===op.id)
      if(parent)Object.assign(parent.cells,op.cells)
      else queue.push(op)
    }
    stamp++
    sync()
    clearTimeout(timer)
    timer=setTimeout(flush,200)
  }
  const waits=op=>op.op!=='add'&&op.id<0||Object.entries(op.cells||{}).some(([k,v])=>v<0&&all[op.sheet||local(op.id)?.sheet]?.columns.find(c=>c.key===k)?.type==='ref')
  function flush(){
    if(sending||!queue.length||!sessionUser)return
    let n=0
    while(n<queue.length&&n<LIMIT&&!waits(queue[n]))n++
    if(!n){queue.shift();return flush()}
    sending={key:token(),ops:queue.splice(0,n),user:sessionUser}
    own.add(sending.key)
    keep()
    return send()
  }
  async function send(){
    const batch=sending
    if(!batch||batch.user!==sessionUser)return
    clearTimeout(timer)
    let result
    try{
      result=await api('land-rows',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':batch.key},
        body:JSON.stringify({ops:batch.ops.map(({op,id,sheet,cells,was})=>op==='add'?{op,sheet,cells}:op==='del'?{op,id}:{op,id,cells,was})})})
      if(!Array.isArray(result.rows)||result.rows.length!==batch.ops.length)throw Object.assign(Error('Confirmation incomplète.'),{network:true})
    }catch(err){
      if(batch!==sending||!state)return
      if(transientFailure(err)||err.status>=500){
        trouble=err.message
        sync()
        timer=setTimeout(send,6000)
        return
      }
      return refused(batch,err)
    }
    if(!state)return
    const ids=new Map()
    batch.ops.forEach((op,i)=>{
      const row=result.rows[i]
      if(op.op==='add'){ids.set(op.id,row.id);if(row.deleted){state.landRows=state.landRows.filter(r=>r.id!==op.id);return}}
      if(row.deleted)return
      const r=local(op.id)
      // Au retour du réseau, l’état peut avoir été relu pendant l’envoi : la ligne confirmée revient à l’écran.
      if(!r){if(op.op==='add'&&!local(row.id))state.landRows.push(row);return}
      // Les cellules retouchées depuis l’envoi restent prioritaires à l’écran.
      const later=Object.assign({},...queue.filter(o=>o.op==='set'&&o.id===op.id).map(o=>o.cells))
      Object.assign(r,row)
      patch(row.id,later)
    })
    if(ids.size){
      // Après une reprise, le serveur peut avoir déjà fourni la ligne créée : une seule reste affichée.
      const mine=new Map(state.landRows.map(r=>[r.id,r])),fresh=new Set(ids.values())
      state.landRows=state.landRows.filter(r=>!fresh.has(r.id)||mine.get(r.id)===r)
      remap(ids)
    }
    sending=null
    trouble=''
    stamp++
    clearTimeout(cacheTimer)
    cacheTimer=setTimeout(()=>window.cacheLogisState?.(),1500)
    sync()
    if(root?.isConnected)draw()
    if(queue.length)flush()
  }
  // Un écran ouvert avant la réponse du serveur retrouve sa fiche par son ancien numéro.
  const moved=new Map(),resolve=id=>moved.get(id)??id
  function remap(ids){
    for(const [a,b] of ids)moved.set(a,b)
    const fix=(sheet,cells)=>{for(const c of all[sheet]?.columns||[])if(c.type==='ref'&&cells&&ids.has(cells[c.key]))cells[c.key]=ids.get(cells[c.key])}
    for(const r of state.landRows)fix(r.sheet,r.cells)
    for(const o of queue){fix(o.sheet||local(o.id)?.sheet,o.cells);if(ids.has(o.id))o.id=ids.get(o.id)}
    for(const h of [...history,...future])for(const x of h.list){fix(x.sheet,x.before);fix(x.sheet,x.after);if(ids.has(x.id))x.id=ids.get(x.id)}
    for(const v of views.values()){
      if(v.order)v.order=v.order.map(id=>ids.get(id)??id)
      if(v.formId&&ids.has(v.formId))v.formId=ids.get(v.formId)
    }
    for(const form of document.querySelectorAll('form[data-land-row]')){const id=ids.get(Number(form.dataset.landRow));if(id)form.dataset.landRow=id}
  }
  // Saisies refusées par le serveur, conservées jusqu’à la décision de l’utilisateur.
  // Une clé par saisie : deux onglets n’effacent jamais les saisies l’un de l’autre.
  const box2='logis.tableur.conflits.v2.',slotOf=id=>box2+JSON.stringify([logisNavigation.scope(sessionUser,false),id])
  let stored=null
  function aside(){
    const owner=logisNavigation.scope(sessionUser,false);if(stored?.owner!==owner){stored={owner,list:[]};loadAside()}
    return JSON.parse(JSON.stringify(stored.list))
  }
  async function loadAside(){
    const mine=stored,names=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)),list=[]
    for(const name of names){
      let from,id;if(!name?.startsWith(box2))continue
      try{[from,id]=JSON.parse(name.slice(box2.length))}catch{continue}
      if(from===mine.owner)try{const x=await unwrap(name,localStorage.getItem(name));if(x?.id===id)list.push(x)}catch{}
    }
    if(mine!==stored||!sessionUser)return
    const known=new Set(list.map(x=>x.id));mine.list=[...list.filter(x=>localStorage.getItem(slotOf(x.id))!==null),...mine.list.filter(x=>!known.has(x.id)&&waiting.has(slotOf(x.id)))].sort((a,b)=>a.at.localeCompare(b.at))
    // Saisies refusées gardées par une version précédente.
    const old='logis.tableur.conflits.v1.'+mine.owner;try{const l=JSON.parse(localStorage.getItem(old)||'[]');if(l.length&&await setAside([...aside(),...l.filter(x=>!known.has(x.id))]))localStorage.removeItem(old)}catch{}
    show()
  }
  function setAside(list){
    aside();const before=new Map(stored.list.map(x=>[x.id,JSON.stringify(x)])),work=[]
    for(const id of before.keys())if(!list.some(x=>x.id===id))unstash(slotOf(id))
    for(const x of list)if(before.get(x.id)!==JSON.stringify(x))work.push(stash(slotOf(x.id),x))
    stored.list=JSON.parse(JSON.stringify(list))
    return Promise.all(work).then(done=>{const ok=done.every(Boolean);if(!ok)toast('Stockage de l’appareil plein. Notez la saisie refusée avant de quitter.','error');return ok})
  }
  addEventListener('storage',e=>{if(stored&&sessionUser&&(!e.key||e.key.startsWith(box2)))loadAside()})
  const tag=(op,why)=>{
    const sheet=op.sheet||local(op.id)?.sheet,d=all[sheet],r=local(op.id)?.cells||op.cells||{}
    return {id:token(),at:new Date().toISOString(),sheet,row:op.id,op:op.op,cells:op.cells||{},was:op.was||{},name:String(r[d?.name]??'').slice(0,120),why}
  }
  // Même ligne modifiée plusieurs fois : une seule décision, première valeur connue et dernière saisie.
  function hold(found){
    const list=aside()
    for(const x of found){
      const old=list.find(y=>y.sheet===x.sheet&&y.row===x.row&&y.op!=='del'&&x.op==='set'&&(x.row>0||found.includes(y)))
      if(old){old.cells={...old.cells,...x.cells};old.was={...x.was,...old.was}}else list.push(x)
    }
    return setAside(list)
  }
  async function refused(batch,err){
    // Une ligne refusée ne bloque pas les autres : elle est mise de côté, le reste repart.
    if(batch.ops.length){
      const at=/^Ligne (\d+) · /.exec(err.message),bad=batch.ops.length===1?0:at?Number(at[1])-1:-1,why=err.message.replace(/^Ligne \d+ · /,''),first=batch.ops[bad]
      const lost=bad<0?batch.ops.slice():batch.ops.filter(o=>o.id===first.id),rest=batch.ops.filter(o=>!lost.includes(o)),ids=new Set(lost.map(o=>o.id)),found=lost.map(o=>tag(o,why))
      const gone=new Set(lost.filter(o=>o.op==='add').map(o=>o.id))
      queue.unshift(...rest)
      for(let i=0;i<queue.length;i++){
        const o=queue[i],tied=Object.entries(o.cells||{}).some(([k,v])=>gone.has(v)&&all[o.sheet||local(o.id)?.sheet]?.columns.find(c=>c.key===k)?.type==='ref')
        if(!ids.has(o.id)&&!tied)continue
        found.push(tag(o,ids.has(o.id)?why:'Dépend d’une ligne refusée.'));queue.splice(i,1);if(o.op==='add'){gone.add(o.id);ids.add(o.id);i=-1}else i--
      }
      // L’envoi reste réservé pendant la relecture du serveur.
      sending={key:batch.key,ops:[],user:batch.user};hold(found);sync()
    }
    history.length=future.length=0
    toast(err.message,'error')
    try{
      const fresh=await api('land-rows')
      if(!state)return
      state.landRows=fresh
      queue.forEach(applyLocal)
      trouble=''
      sending=null
    }catch(e){
      sending=null
      trouble='Actualisation requise.'
      timer=setTimeout(()=>refused({ops:[]},e),6000)
    }
    for(const v of views.values())v.order=null
    stamp++
    sync()
    if(root?.isConnected)draw()
    if(queue.length)flush()
  }
  addEventListener('online',()=>{if(sending&&trouble)send();else if(queue.length)flush();else adopt()})
  addEventListener('beforeunload',e=>{if(pending()&&sessionUser&&!kept){e.preventDefault();e.returnValue=''}})

  // Saisies refusées : valeur saisie, valeur du serveur et choix explicite.
  function review(){
    const list=aside();if(!list.length)return toast('Aucune saisie à vérifier.')
    const box=modal('Saisies à vérifier',`<p class="ls-note">Le serveur n’a pas accepté ces saisies. Elles restent sur cet appareil jusqu’à votre choix.</p><ul class="tb-conflicts">${list.map(x=>{
      const d=all[x.sheet],r=x.row>0?local(x.row):null,show=(k,v)=>{const c=d?.columns.find(c=>c.key===k);return v===null||v===undefined||v===''?'vide':c?.type==='ref'&&v<0?'ligne non enregistrée':c?text(c,v):String(v)}
      const lines=Object.entries(x.cells).filter(([,v])=>x.op==='set'||v!==null)
      return `<li><h3>${esc(d?.title||x.sheet)} · ${esc(x.name||(x.op==='add'?'nouvelle ligne':'ligne '+x.row))}</h3><p>${esc(x.why)} <small>${esc(fmtDate(x.at.slice(0,10)))} à ${esc(new Date(x.at).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'}))}</small></p>
        ${x.op==='del'?'<p>Suppression demandée.</p>':`<table><thead><tr><th>Champ</th><th>Votre saisie</th>${x.op==='set'?'<th>Valeur du serveur</th>':''}</tr></thead><tbody>${lines.map(([k,v])=>`<tr><th>${esc(d?.columns.find(c=>c.key===k)?.label||k)}</th><td>${esc(show(k,v))}</td>${x.op==='set'?`<td>${r?esc(show(k,r.cells[k])):'ligne supprimée'}</td>`:''}</tr>`).join('')}</tbody></table>`}
        <div class="lma-acts">${x.op==='add'?`<button type="button" class="btn primary" data-take="${x.id}">Corriger et enregistrer</button>`:r?`<button type="button" class="btn primary" data-take="${x.id}">${x.op==='del'?'Redemander la suppression':'Appliquer ma saisie'}</button>`:''}<button type="button" class="btn" data-drop="${x.id}">${x.op==='add'?'Abandonner ma saisie':'Garder la valeur du serveur'}</button></div></li>`}).join('')}</ul>`)
    box.onclick=e=>{
      const b=e.target.closest('[data-take],[data-drop]');if(!b)return
      const x=aside().find(y=>y.id===(b.dataset.take||b.dataset.drop));if(!x)return review()
      if(b.dataset.take){
        if(!right(x.sheet,sessionUser,x.op==='del'?'del':'write'))return toast('Droits insuffisants pour cette opération.','error')
        const r=local(x.row)
        if(x.op==='add'){
          closeModal();setAside(aside().filter(y=>y.id!==x.id));focusOn(x.sheet)
          // Un lien vers une ligne jamais enregistrée ne peut pas être repris.
          return openForm(null,Object.fromEntries(Object.entries(x.cells).filter(([k,v])=>v!==null&&!(v<0&&all[x.sheet].columns.find(c=>c.key===k)?.type==='ref'))))
        }
        focusOn(x.sheet);setAside(aside().filter(y=>y.id!==x.id))
        commit([{id:x.row,sheet:x.sheet,before:x.op==='del'?{...r.cells}:Object.fromEntries(Object.keys(x.cells).map(k=>[k,r.cells[k]??null])),after:x.op==='del'?null:x.cells}])
      }else setAside(aside().filter(y=>y.id!==x.id))
      sync();if(aside().length)review();else closeModal()
    }
  }

  // Une action annulable = liste d’états avant/après par ligne.
  function commit(list,{track=true}={}){
    if(!list.length)return
    const ops=list.map(x=>x.before===null?{op:'add',id:x.id,sheet:x.sheet,cells:{...x.after}}:x.after===null?{op:'del',id:x.id,sheet:x.sheet}
      :{op:'set',id:x.id,cells:{...x.after},was:{...x.before}})
    if(track){history.push({list});if(history.length>100)history.shift();future.length=0}
    const open=view?.order
    push(ops)
    if(open)for(const x of list){
      if(x.sheet!==current)continue
      if(x.before===null&&!open.includes(x.id))open.push(x.id)
      if(x.after===null){const i=open.indexOf(x.id);if(i>=0)open.splice(i,1)}
    }
    draw()
  }
  function replay(from,to,back){
    const h=from.pop()
    if(!h)return toast(back?'Rien à annuler.':'Rien à rétablir.')
    const list=h.list.map(x=>back?{...x,before:x.after,after:x.before}:x)
    for(const x of list){
      const perm=x.before===null?'write':x.after===null?'del':'write'
      if(!right(x.sheet,sessionUser,perm))return toast('Droits insuffisants pour cette opération.','error')
      if(x.before===null){const id=--temp;for(const y of h.list)if(y===x||y.id===x.id)y.id=id;x.id=id}
    }
    to.push(h)
    commit(list,{track:false})
  }
  function editable(row,col){
    if(col.calc)return 'Colonne calculée automatiquement.'
    if(!may('write'))return 'Lecture seule pour votre rôle.'
    if(!row)return ''
    if(def.final)return 'Écriture définitive. Saisissez une annulation motivée.'
    if(def.locked?.(row)&&!def.free?.includes(col.key)&&!(!def.sealed?.(row)&&def.unlock?.[col.key]&&['manager','superadmin'].includes(sessionUser.role)))return 'Ligne validée et verrouillée. Créez une nouvelle version.'
    return ''
  }
  function change(entries){
    if(def.native)return changeNative(entries)
    const list=[]
    for(const [id,cells] of entries){
      const row=byId(def,id),before={},after={}
      if(!row)continue
      for(const [k,v] of Object.entries(cells))if((row[k]??null)!==(v??null)){before[k]=row[k]??null;after[k]=v??null}
      if(!Object.keys(after).length)continue
      const next={...row,...after}
      try{complete(def.key,next)}catch(e){toast(e.message,'error');continue}
      list.push({id,sheet:def.key,before,after})
    }
    commit(list)
    return list.length
  }
  async function changeNative(entries){
    const d=def
    let done=0
    try{
      for(const [id,cells] of entries){
        const row=state[d.key].find(r=>r.id===id)
        if(!row||Object.entries(cells).every(([k,v])=>(row[k]??null)===(v??null)))continue
        const data=Object.fromEntries(d.sent.map(k=>[k,row[k]??null]))
        Object.assign(data,cells)
        if(d.key==='lots'&&data.status==='Disponible')data.clientId=null
        data.expectedRevision=row.revision??0
        await api(d.key+'/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
        done++
      }
      if(done)toast(done>1?done+' fiches mises à jour':'Fiche mise à jour')
    }catch(e){toast((entries.length>1?done+' sur '+entries.length+' enregistrées · ':'')+e.message,'error')}
    if(done)try{state=await api('state?photos=0');window.cacheLogisState?.()}catch{}
    stamp++
    if(root?.isConnected)draw()
  }

  // --- Page -------------------------------------------------------------------
  const modes=[['grille','Tableur','lots'],['kanban','Kanban','panel'],['fiches','Fiches','file'],['carte','Carte','map'],['synthese','Synthèse','pie']]
  // Trace de consultation, si la direction l’a choisie : une ligne par registre ouvert, pas une par affichage.
  let look=''
  function looked(key){
    const sign=sessionUser.id+':'+key;if(look===sign||all[key].native||!state.landGuard?.trace||!navigator.onLine)return
    look=sign;api('land-exports',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({list:key})}).catch(()=>{look=''})
  }
  function renderTableur(){
    const list=readable(),p=prefs()
    if(!root)current=p.sheet||current
    if(!list.some(d=>d.key===current))current=list[0].key
    def=all[current]
    view=viewOf(current)
    looked(current)
    if((view.mode==='kanban'&&!def.stage)||(view.mode==='carte'&&!def.geo))view.mode='grille'
    const focus=root?.isConnected?null:document.activeElement===document.body&&view.focused
    closeEditor()
    const host=el('content')
    host.innerHTML=`<section class="tb" data-land-grid aria-label="Tableur foncier">
      <label class="tb-theme">Rubrique<select data-theme-pick>${Object.entries(groups).filter(([g])=>list.some(d=>d.group===g)).map(([g,[name]])=>`<option value="${g}" ${g===def.group?'selected':''}>${esc(name)}</option>`).join('')}</select></label>
      <div class="tb-tabs" role="tablist" aria-label="Registres">${list.filter(d=>d.group===def.group).map(d=>
        `<button type="button" role="tab" data-sheet="${d.key}" aria-selected="${d.key===current}">${esc(d.title)}<small>${rowsOf(d).length}</small></button>`).join('')}</div>
      <div class="tb-head"><div><h2>${esc(def.title)}</h2><p>${esc(def.hint)}</p></div><div class="tb-sync" data-sync role="status"></div></div>
      <div class="tb-bar">
        ${may('write')?`<button type="button" class="btn primary" data-act="new">${icon('plus',16)} <span>Ajouter ${esc(def.one)}</span></button>`:''}
        <label class="tb-search">${icon('search',16)}<input type="search" aria-label="Filtrer les lignes" placeholder="Filtrer les lignes" value="${esc(view.search)}"></label>
        <div class="tb-modes" role="group" aria-label="Vue">${modes.filter(([k])=>(k!=='kanban'||def.stage)&&(k!=='carte'||def.geo)).map(([k,name,symbol])=>`<button type="button" data-mode="${k}" aria-pressed="${view.mode===k}" title="${name}">${icon(symbol,16)}<span>${name}</span></button>`).join('')}</div>
        <div class="tb-tools">
          <button type="button" data-act="undo" title="Annuler (Ctrl+Z)" aria-label="Annuler">${glyph('undo')}</button>
          <button type="button" data-act="redo" title="Rétablir (Ctrl+Y)" aria-label="Rétablir">${glyph('redo')}</button>
          <button type="button" data-act="columns" title="Colonnes affichées" aria-label="Colonnes affichées">${glyph('columns')}</button>
          ${may('write')&&!def.native?`<button type="button" data-act="import" title="Importer un fichier Excel ou CSV" aria-label="Importer">${glyph('upload')}</button>`:''}
          ${canExport()?`<button type="button" data-act="export" title="Exporter pour Excel (CSV)" aria-label="Exporter">${icon('download',17)}</button>`:''}
          <button type="button" data-act="print" title="Imprimer la fiche sélectionnée" aria-label="Imprimer la fiche">${icon('print',17)}</button>
          <button type="button" data-act="help" title="Raccourcis clavier" aria-label="Raccourcis clavier">${icon('help',17)}</button>
        </div>
      </div>
      <div class="tb-chips" data-chips></div>
      <div class="tb-body" data-body></div>
      <div class="tb-foot">
        <div class="tb-status" data-status aria-live="off"></div></div>
    </section>`
    root=host.firstElementChild
    bind()
    sync()
    draw()
    const tab=$('.tb-tabs [aria-selected=true]')
    if(tab)tab.parentNode.scrollLeft=tab.offsetLeft-40
    $('[data-theme-pick]').onchange=e=>openSheet(readable().find(d=>d.group===e.target.value).key)
    // Le titre de la page et le menu suivent la rubrique ouverte.
    const title=el('heading')?.querySelector('h1')
    if(title){title.textContent=groups[def.group][0];document.title=groups[def.group][0]+' · LOGIS PRO AFRICA'}
    for(const b of document.querySelectorAll('#side [data-land-sheet]')){
      const on=b.dataset.landSheet===current
      if(on)b.setAttribute('aria-current','page')
      else b.removeAttribute('aria-current')
      if(on)b.closest('details').open=true
    }
    if(focus)$('.tb-scroll')?.focus({preventScroll:true})
  }
  function openSheet(key,{id,filter,search,mode}={}){
    if(!Object.hasOwn(all,key)||!may('read',all[key]))return toast('Registre non accessible à votre rôle.','error')
    current=key
    const v=viewOf(key)
    if(filter||search!==undefined||id){v.filters={};v.search=search||'';v.order=null}
    for(const [k,values] of Object.entries(filter||{}))v.filters[k]=new Set(values)
    if(mode)v.mode=mode
    root=root||document.createElement('i')
    const p=prefs();p.sheet=key;prefs(p)
    if(page==='tableur')renderTableur();else go('tableur')
    if(id)setTimeout(()=>{if(page==='tableur'&&current===key&&byId(def,id))openForm(id)},60)
  }
  function focusOn(key){current=key;def=all[key];view=viewOf(key)}
  function draw(){
    if(!root?.isConnected||!def)return
    const body=$('[data-body]')
    const active=Object.entries(view.filters)
    $('[data-chips]').innerHTML=active.length||view.sort||view.search?`${view.search?`<button type="button" data-chip="?">Recherche · ${esc(view.search)} ${icon('close',12)}</button>`:''}${active.map(([k,s])=>`<button type="button" data-chip="${k}">${esc(def.columns.find(c=>c.key===k).label)} · ${esc([...s].slice(0,2).map(v=>v||'Vide').join(', '))}${s.size>2?' +'+(s.size-2):''} ${icon('close',12)}</button>`).join('')}
      ${view.sort?`<button type="button" data-chip="!">Tri · ${esc(def.columns.find(c=>c.key===view.sort[0]).label)} ${view.sort[1]>0?'croissant':'décroissant'} ${icon('close',12)}</button>`:''}`:''
    body.dataset.mode=view.mode
    if(view.mode==='grille')drawGrid(body)
    else{
      closeEditor()
      if(view.mode==='kanban')drawKanban(body)
      else if(view.mode==='carte')drawMap(body)
      else if(view.mode==='synthese')drawSummary(body)
      else drawCards(body)
      status()
    }
    const badge=$('.tb-tabs [aria-selected=true] small')
    if(badge)badge.textContent=rowsOf(def).length
  }

  // --- Grille -----------------------------------------------------------------
  const ghost=()=>may('write')?1:0
  function drawGrid(body){
    let box=body.querySelector('.tb-scroll')
    if(!box){
      body.innerHTML=`<div class="tb-fx"><b data-address></b><input data-fx aria-label="Contenu de la cellule" autocomplete="off" spellcheck="false">${def.final&&may('write')?`<button type="button" class="btn primary" data-act="draft">Enregistrer la ligne</button>`:''}</div>
        <div class="tb-scroll" tabindex="0" role="grid" aria-label="${esc(def.title)}" aria-multiselectable="true"><div class="tb-canvas"><div class="tb-row tb-headrow" role="row"></div><div data-rows></div></div></div>`
      box=body.querySelector('.tb-scroll')
      box.scrollLeft=view.scroll[0]
      box.scrollTop=view.scroll[1]
      let frame
      // Un menu ne se ferme que si la grille a bougé depuis son ouverture.
      box.onscroll=()=>{const at=pop?.at;view.scroll=[box.scrollLeft,box.scrollTop];if(!at||at[0]!==box.scrollLeft||at[1]!==box.scrollTop)hidePop();cancelAnimationFrame(frame);frame=requestAnimationFrame(rows)}
      new ResizeObserver(()=>{if(box.isConnected)rows()}).observe(box)
    }
    const list=cols(),sizes=list.map(width),total=48+sizes.reduce((a,b)=>a+b,0)
    const canvas=box.firstElementChild
    canvas.style.setProperty('--cols','48px '+sizes.map(w=>w+'px').join(' '))
    canvas.style.width=total+'px'
    canvas.style.height=HEAD+(order().length+ghost())*ROW+'px'
    box.setAttribute('aria-rowcount',order().length+1)
    box.setAttribute('aria-colcount',list.length)
    canvas.firstElementChild.innerHTML='<div class="tb-num" role="columnheader" aria-label="Ligne"></div>'+list.map((c,i)=>
      `<div class="tb-th${i?'':' tb-pin'}" role="columnheader" aria-sort="${view.sort?.[0]===c.key?view.sort[1]>0?'ascending':'descending':'none'}"><button type="button" data-col="${c.key}" tabindex="-1" title="${esc(c.label)}">${c.calc?'<em title="Calculé">ƒ</em>':''}<span>${esc(c.label)}${c.required?' *':''}</span>${view.filters[c.key]?icon('search',12):''}${view.sort?.[0]===c.key?`<b>${view.sort[1]>0?'↑':'↓'}</b>`:icon('chevron',12)}</button><i data-size="${c.key}"></i></div>`).join('')
    clampCursor()
    rows()
    status()
  }
  function clampCursor(){
    const maxR=Math.max(0,order().length+ghost()-1),maxC=cols().length-1
    for(const p of [view.cur,view.anchor]){p[0]=Math.min(Math.max(0,p[0]),maxR);p[1]=Math.min(Math.max(0,p[1]),maxC)}
  }
  const range=()=>[Math.min(view.cur[0],view.anchor[0]),Math.min(view.cur[1],view.anchor[1]),Math.max(view.cur[0],view.anchor[0]),Math.max(view.cur[1],view.anchor[1])]
  function rows(){
    const box=$('.tb-scroll')
    if(!box)return
    const ids=order(),list=cols(),d=def,count=ids.length+ghost()
    const from=Math.max(0,Math.floor(box.scrollTop/ROW)-4),to=Math.min(count,Math.ceil((box.scrollTop+box.clientHeight)/ROW)+4)
    const [r0,c0,r1,c1]=range()
    const map=new Map(rowsOf(d).map(r=>[r.id,r]))
    let html=''
    for(let r=from;r<to;r++){
      const id=ids[r],row=id===undefined?view.draft:map.get(id)
      const draft=id===undefined,locked=!draft&&row&&d.locked?.(row)
      html+=`<div class="tb-row${draft?' tb-draft':''}${locked?' tb-locked':''}${id<0?' tb-wait':''}" role="row" aria-rowindex="${r+2}" style="top:${HEAD+r*ROW}px" ${draft?'':`data-id="${id}"`}><div class="tb-num" role="rowheader" data-r="${r}">${draft?icon('plus',14):locked?icon('lock',13)||r+1:r+1}</div>${list.map((c,i)=>{
        const v=row?(draft?(c.calc?null:row[c.key]):get(d,c,row)):null
        const sel=r>=r0&&r<=r1&&i>=c0&&i<=c1,cur=r===view.cur[0]&&i===view.cur[1]
        return `<div class="tb-cell${i?'':' tb-pin'}${right_(c)&&c.format!=='score'?' n':''}${c.calc?' calc':''}${sel?' sel':''}${cur?' cur':''}" role="gridcell" aria-colindex="${i+1}" aria-selected="${sel}" ${cur?'id="tb-cur"':''} data-r="${r}" data-c="${i}">${cellHtml(c,v)||(draft&&!i&&!Object.keys(view.draft).length?'<span class="tb-hint">Nouvelle ligne</span>':draft&&c.required&&Object.keys(view.draft).length&&!cellHtml(c,v)?'<span class="tb-hint">Requis</span>':'')}</div>`
      }).join('')}</div>`
    }
    $('[data-rows]').innerHTML=html
    if(!ids.length&&!$('.tb-none')&&(view.search||Object.keys(view.filters).length))$('.tb-canvas').insertAdjacentHTML('beforeend','<p class="tb-none">Aucune ligne ne correspond aux filtres.</p>')
    else if(ids.length)$('.tb-none')?.remove()
    if($('#tb-cur'))box.setAttribute('aria-activedescendant','tb-cur');else box.removeAttribute('aria-activedescendant')
    const col=list[view.cur[1]],row=current_()
    const fx=$('[data-fx]')
    if(col&&document.activeElement!==fx){
      $('[data-address]').textContent=col.label+' · '+(row?view.cur[0]+1:'nouvelle')
      fx.value=raw(col,row?get(def,col,row):view.draft[col.key])
      fx.disabled=!!editable(row,col)
      fx.title=editable(row,col)
    }
  }
  function current_(){return byId(def,order()[view.cur[0]])}
  function reveal(){
    const box=$('.tb-scroll')
    if(!box)return
    const [r,c]=view.cur,sizes=cols().map(width),top=r*ROW,left=sizes.slice(0,c).reduce((a,b)=>a+b,0)
    if(top<box.scrollTop)box.scrollTop=top
    else if(top+ROW+HEAD>box.scrollTop+box.clientHeight)box.scrollTop=top+ROW+HEAD-box.clientHeight+4
    if(c){
      const visible=box.clientWidth-48-sizes[0]
      if(left-sizes[0]<box.scrollLeft)box.scrollLeft=left-sizes[0]
      else if(left+sizes[c]-sizes[0]>box.scrollLeft+visible)box.scrollLeft=Math.min(left-sizes[0],left+sizes[c]-sizes[0]-visible)
    }
  }
  function move(r,c,extend){
    leaveDraft(r)
    view.cur=[r,c]
    if(!extend)view.anchor=[r,c]
    clampCursor()
    if(!extend)view.anchor=[...view.cur]
    reveal()
    rows()
    status()
  }
  // Une ligne complète est créée dès que ses colonnes requises sont remplies.
  function draftReady(){
    try{complete(def.key,view.draft);return true}catch(e){return e.message}
  }
  function saveDraft(){
    if(def.native)return false
    const ok=draftReady()
    if(ok!==true)return ok
    const id=--temp,cells={...view.draft}
    view.draft={}
    commit([{id,sheet:def.key,before:null,after:cells}])
    return true
  }
  function leaveDraft(next){
    if(view.cur[0]===order().length&&next!==view.cur[0]&&Object.keys(view.draft).length&&!def.native&&!def.final){
      const r=saveDraft()
      if(r!==true)toast(r,'error')
    }
  }
  function assign(r,cells){
    const id=order()[r]
    if(id!==undefined)return change([[id,cells]])
    for(const [k,v] of Object.entries(cells))if(v===null)delete view.draft[k];else view.draft[k]=v
    if(!def.final&&draftReady()===true)saveDraft()
    else draw()
  }
  // Interprète un texte saisi ou collé · les fiches liées sont reconnues par leur nom.
  function parse(col,input){
    if(col.type==='ref'){
      const t=plain(input)
      if(!t)return null
      const hits=[...refMap(col.ref).values()].filter(o=>plain(o.label)===t)
      if(hits.length===1)return hits[0].v
      const num=/^(?:n°|#)\s*(\d+)$/i.exec(String(input).trim())
      if(num&&refMap(col.ref).has(+num[1]))return +num[1]
      throw Error(col.label+' · '+(hits.length?'plusieurs fiches portent ce nom.':'« '+String(input).slice(0,40)+' » introuvable. Choisissez dans la liste.'))
    }
    return value(col,input)
  }
  function choices(col){
    if(col.type==='pick'){
      const extra=col.open?[...new Set(rowsOf(def).map(r=>r[col.key]).filter(v=>v&&!col.options.includes(v)))]:[]
      const own=[...col.options,...extra],known=new Set(own.map(plain))
      return [...own.map(v=>({v,label:v})),...(window.landRef?.suggest(col)||[]).filter(o=>!known.has(plain(o.v)))]
    }
    return [...refMap(col.ref).values()].reverse()
  }
  function hidePop(){pop?.remove();pop=null}
  // Liste filtrable commune à la grille et au formulaire.
  function combo(input,col,pick){
    hidePop()
    let list=choices(col)
    const box=document.createElement('div')
    pop=box
    box.className='tb-pop tb-combo'
    box.setAttribute('role','listbox')
    box.id='tb-list'
    input.setAttribute('role','combobox')
    input.setAttribute('aria-controls','tb-list')
    input.setAttribute('aria-expanded','true')
    ;(input.closest('dialog')||document.body).append(box)
    let hits=[],at=0,typed=false,moved=false
    const place=()=>{
      const r=input.getBoundingClientRect(),h=Math.min(280,box.scrollHeight)
      box.style.left=Math.max(6,Math.min(r.left,innerWidth-Math.max(r.width,240)-6))+'px'
      box.style.minWidth=Math.max(r.width,240)+'px'
      box.style.top=(r.bottom+h+8>innerHeight&&r.top>h?r.top-h-4:r.bottom+4)+'px'
    }
    const show=()=>{
      const q=typed?plain(input.value).split(' ').filter(Boolean):[]
      hits=list.filter(o=>{const t=plain(o.label+' '+(o.hint||''));return q.every(x=>t.includes(x))}).slice(0,60)
      at=typed?0:Math.max(0,hits.findIndex(o=>o.label===input.value))
      box.innerHTML=hits.map((o,i)=>`<div role="option" id="tb-o${i}" data-i="${i}" aria-selected="${i===at}"><span>${esc(o.label)}</span>${o.hint?`<small>${esc(o.hint)}</small>`:''}</div>`).join('')||`<p>${col.open?'Valeur libre · Entrée pour garder':'Aucun choix correspondant'}</p>`
      mark()
      place()
    }
    const mark=()=>{[...box.children].forEach((n,i)=>n.setAttribute?.('aria-selected',String(i===at)));box.children[at]?.scrollIntoView?.({block:'nearest'});input.setAttribute('aria-activedescendant','tb-o'+at)}
    box.onpointerdown=e=>{e.preventDefault();const o=e.target.closest('[data-i]');if(o)pick(hits[+o.dataset.i])}
    show()
    // Les noms de lieux arrivent à la première ouverture ; sans eux, la liste de l’agence suffit.
    if(window.landRef?.field(col)&&!landRef.data)landRef.load().then(()=>{if(pop===box){list=choices(col);show()}},()=>{})
    return {
      input(){typed=true;moved=false;show()},
      key(e){if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();moved=true;at=(at+(e.key==='ArrowDown'?1:-1)+hits.length)%(hits.length||1);mark();return true}return false},
      // Une valeur libre est gardée si elle ne commence aucun choix de la liste.
      choice(){
        const t=plain(input.value)
        if(typed&&!t)return {v:null,label:''}
        if(!typed||!col.open)return hits[at]?.ref&&!moved&&hits[at].label!==input.value?null:hits[at]||null
        // Un lieu du référentiel ne remplace jamais une saisie libre sans un choix explicite.
        if(moved&&hits[at])return hits[at]
        return hits.find(o=>plain(o.label)===t)||(hits[at]&&!hits[at].ref&&plain(hits[at].label).startsWith(t)?hits[at]:null)
      },
      typed:()=>typed
    }
  }
  function closeEditor(){
    const e=editor
    editor=null
    hidePop()
    e?.node.remove()
  }
  function edit(start){
    if(def.native&&view.cur[0]===order().length)return editRecord(def.key)
    const [r,c]=view.cur,col=cols()[c],row=current_()
    const why=editable(row,col)
    if(why)return toast(why)
    if(col.type==='bool'&&start===undefined){
      const v=row?row[col.key]:view.draft[col.key]
      return assign(r,{[col.key]:v?null:true})
    }
    closeEditor()
    const sizes=cols().map(width),node=document.createElement(col.type==='long'?'textarea':'input'),box=$('.tb-scroll')
    node.className='tb-editor'
    node.setAttribute('aria-label',col.label)
    node.autocomplete='off'
    if(col.type==='date')node.placeholder='JJ/MM/AAAA'
    if(right_(col)||col.type==='date')node.inputMode=right_(col)?'decimal':'numeric'
    node.value=start??raw(col,row?row[col.key]:view.draft[col.key])
    node.style.cssText=`left:${48+(c?sizes.slice(0,c).reduce((a,b)=>a+b,0):box.scrollLeft)}px;top:${HEAD+r*ROW}px;width:${Math.max(sizes[c],col.type==='long'?300:0)}px;height:${col.type==='long'?110:ROW}px`
    $('.tb-canvas').append(node)
    const picker=['pick','ref'].includes(col.type)?combo(node,col,o=>finish({v:o.v},1,0)):null
    if(start!==undefined)picker?.input()
    const me=editor={node}
    let done=false
    function finish(chosen,dr=0,dc=0){
      if(done||editor!==me)return true
      let v
      try{v=chosen?chosen.v:parse(col,node.value)}
      catch(e){toast(e.message,'error');node.classList.add('bad');node.focus();return false}
      done=true
      closeEditor()
      const before=view.cur[0],wasDraft=before===order().length
      assign(r,{[col.key]:v})
      if(dr||dc)step(wasDraft&&def.final?0:dr,dc)
      $('.tb-scroll')?.focus({preventScroll:true})
      return true
    }
    me.finish=finish
    node.oninput=()=>{node.classList.remove('bad');picker?.input()}
    node.onkeydown=e=>{
      e.stopPropagation()
      if(e.isComposing||picker?.key(e))return
      if(e.key==='Escape'){done=true;closeEditor();$('.tb-scroll').focus({preventScroll:true});return}
      if(e.key==='Enter'&&e.altKey&&col.type==='long'){node.setRangeText('\n',node.selectionStart,node.selectionEnd,'end');return}
      if(e.key!=='Enter'&&e.key!=='Tab')return
      e.preventDefault()
      const back=e.shiftKey?-1:1
      finish(picker?.choice(),e.key==='Enter'?back:0,e.key==='Tab'?back:0)
    }
    node.onblur=()=>setTimeout(()=>{
      if(done||editor!==me||document.activeElement===node)return
      const typed=picker?.typed()
      if(picker&&!typed){done=true;return closeEditor()}
      if(!finish(typed?picker.choice():null)){done=true;closeEditor()}
    },80)
    node.focus()
    if(start===undefined)node.select?.()
    else node.setSelectionRange?.(node.value.length,node.value.length)
  }
  function step(dr,dc){
    let [r,c]=view.cur
    const list=cols()
    // La tabulation saute les colonnes calculées.
    do c+=dc;while(dc&&list[c]?.calc)
    if(c>=cols().length){c=0;r++}
    if(c<0){c=cols().length-1;r--}
    move(Math.max(0,r+dr),c)
  }
  function selected(){
    const [r0,,r1]=range()
    return order().slice(r0,r1+1)
  }
  function status(){
    const node=$('[data-status]')
    if(!node)return
    const total=rowsOf(def).length,shown=order().length
    let extra=''
    if(view.mode==='grille'){
      const [r0,c0,r1,c1]=range()
      if(r1>r0||c1>c0){
        const list=cols().slice(c0,c1+1),map=new Map(rowsOf(def).map(r=>[r.id,r])),nums=[]
        let filled=0
        for(const id of order().slice(r0,r1+1))for(const c of list){
          const v=get(def,c,map.get(id))
          if(v===null||v===undefined||v==='')continue
          filled++
          if(right_(c)&&typeof v==='number')nums.push(v)
        }
        const sum=nums.reduce((a,b)=>a+b,0)
        extra=`<span>Remplies <b>${filled}</b></span>${nums.length?`<span>Somme <b>${nf(sum)}</b></span><span>Moyenne <b>${nf(sum/nums.length)}</b></span><span>Min <b>${nf(Math.min(...nums))}</b></span><span>Max <b>${nf(Math.max(...nums))}</b></span>`:''}`
      }
    }
    node.innerHTML=extra+`<span>${shown===total?'':'<b>'+shown+'</b> sur '}<b>${total}</b> ligne${total>1?'s':''}</span>`
  }

  // --- Presse-papiers ---------------------------------------------------------
  const quoteTsv=v=>/["\n\t]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v
  function matrix(){
    const [r0,c0,r1,c1]=range(),list=cols().slice(c0,c1+1)
    return order().slice(r0,r1+1).map(id=>{const row=byId(def,id);return list.map(c=>raw(c,get(def,c,row)))})
  }
  function readTsv(source){
    const out=[[]]
    let cell='',quoted=false,s=source.replace(/\r\n?/g,'\n').replace(/\n$/,'')
    for(let i=0;i<=s.length;i++){
      const ch=s[i]
      if(quoted&&ch!==undefined){
        if(ch==='"'){if(s[i+1]==='"'){cell+='"';i++}else quoted=false}
        else cell+=ch
      }else if(ch==='"'&&!cell)quoted=true
      else if(ch==='\t'||ch==='\n'||ch===undefined){out.at(-1).push(cell);cell='';if(ch==='\n')out.push([])}
      else cell+=ch
    }
    return out
  }
  function paste(source){
    if(!may('write'))return toast('Lecture seule pour votre rôle.','error')
    let grid=readTsv(source)
    if(grid.length>2000)return toast('Collez 2 000 lignes au maximum. Utilisez l’import pour un fichier plus grand.','error')
    const [r0,c0,r1,c1]=range(),ids=order(),list=cols(),errors=[],sets=new Map(),adds=[]
    // Une seule valeur collée remplit toute la sélection.
    if(grid.length===1&&grid[0].length===1)grid=Array.from({length:r1-r0+1},()=>Array(c1-c0+1).fill(grid[0][0]))
    grid.forEach((line,i)=>{
      const id=ids[r0+i],row=id===undefined?null:byId(def,id),cells={}
      line.forEach((t,j)=>{
        const col=list[c0+j]
        if(!col||col.calc)return
        const why=editable(row,col)
        if(why)return errors.push(why)
        try{cells[col.key]=parse(col,t)}catch(e){errors.push('Ligne '+(i+1)+' · '+e.message)}
      })
      if(!Object.keys(cells).length)return
      if(row)sets.set(id,cells)
      else{
        if(def.native)return errors.push('Utilisez le bouton Ajouter pour créer '+def.one+'.')
        const clean=Object.fromEntries(Object.entries(cells).filter(([,v])=>v!==null))
        if(!Object.keys(clean).length)return
        try{complete(def.key,clean);adds.push(clean)}catch(e){errors.push('Ligne '+(i+1)+' · '+e.message)}
      }
    })
    const n=sets.size&&!def.native?change([...sets]):0
    if(def.native&&sets.size)change([...sets])
    if(adds.length)addMany(adds)
    view.cur=[r0+grid.length-1,Math.min(list.length-1,c0+grid[0].length-1)]
    view.anchor=[r0,c0]
    draw()
    const done=[n?n+' ligne'+(n>1?'s':'')+' modifiée'+(n>1?'s':''):'',adds.length?adds.length+' ajoutée'+(adds.length>1?'s':''):''].filter(Boolean).join(' · ')
    if(errors.length)toast((done?done+'. ':'')+errors.length+' élément'+(errors.length>1?'s':'')+' ignoré'+(errors.length>1?'s':'')+' · '+errors[0],'error')
    else if(done)toast(done)
  }
  function addMany(list){
    commit(list.map(after=>({id:--temp,sheet:def.key,before:null,after})))
  }
  function clearCells(){
    const [r0,c0,r1,c1]=range(),list=cols().slice(c0,c1+1).filter(c=>!c.calc),ids=order().slice(r0,r1+1)
    if(!ids.length){view.draft={};return draw()}
    const why=list.map(c=>editable(byId(def,ids[0]),c)).find(Boolean)
    if(why||!list.length)return toast(why||'Colonne calculée automatiquement.')
    change(ids.map(id=>[id,Object.fromEntries(list.map(c=>[c.key,null]))]))
  }
  function fillDown(){
    const [r0,c0,r1,c1]=range()
    const top=r1>r0?r0:r0-1,ids=order(),src=byId(def,ids[top])
    if(!src)return
    const list=cols().slice(c0,c1+1).filter(c=>!editable(byId(def,ids[r1]),c))
    change(ids.slice(top+1,r1+1).map(id=>[id,Object.fromEntries(list.map(c=>[c.key,src[c.key]??null]))]))
  }
  function removeRows(ids){
    if(!ids.length)return
    if(!may('del'))return toast('Suppression non autorisée pour votre rôle.','error')
    if(def.native)return toast('Supprimez cette fiche depuis son module d’origine.')
    if(ids.some(id=>def.locked?.(byId(def,id))))return toast('Une ligne validée ne peut pas être supprimée.','error')
    const d=def,box=modal('Supprimer '+(ids.length>1?ids.length+' lignes':'une ligne'),`<div class="stack"><p>${esc(ids.slice(0,4).map(id=>text(d.columns[0],byId(d,id)?.[d.name])).join(', '))}${ids.length>4?' et '+(ids.length-4)+' autres':''} · registre ${esc(d.title)}.</p><p>Vous pourrez annuler tant que cette page reste ouverte.</p><div class="g-actions"><button type="button" class="btn" data-no>Conserver</button><button type="button" class="btn danger" data-yes>Supprimer</button></div></div>`,440)
    box.querySelector('[data-no]').onclick=closeModal
    box.querySelector('[data-yes]').onclick=()=>{
      closeModal()
      if(def!==d)return
      commit(ids.map(id=>{const r=local(id);return r&&{id,sheet:d.key,before:{...r.cells},after:null}}).filter(Boolean))
      clampCursor()
      draw()
    }
  }
  function duplicate(ids){
    if(!may('write')||def.native||def.final)return toast('Duplication indisponible pour ce registre.')
    const list=ids.map(id=>({...local(id)?.cells,...(def.key==='plans'&&id>0?{remplace:id}:{})})).filter(c=>Object.keys(c).length)
    if(def.key==='plans')for(const c of list){c.version=(c.version||1)+1;c.etat='Brouillon';delete c.empreinte;delete c.emission}
    if(def.key==='expertises')for(const c of list)if(c.etat==='Validée'){c.etat='Brouillon';delete c.instantane}
    addMany(list)
    toast(list.length>1?list.length+' lignes dupliquées':'Ligne dupliquée')
  }

  // --- Menus ------------------------------------------------------------------
  function menuAt(anchor,html){
    hidePop()
    pop=document.createElement('div')
    pop.className='tb-pop tb-menu'
    const grid=root?.querySelector('.tb-scroll');if(grid)pop.at=[grid.scrollLeft,grid.scrollTop]
    pop.innerHTML=html
    document.body.append(pop)
    const r=anchor.getBoundingClientRect()
    pop.style.left=Math.max(6,Math.min(r.left,innerWidth-pop.offsetWidth-6))+'px'
    pop.style.top=Math.max(6,Math.min(r.bottom+4,innerHeight-pop.offsetHeight-6))+'px'
    const me=pop
    setTimeout(()=>addEventListener('pointerdown',function out(e){if(pop!==me)return removeEventListener('pointerdown',out,true);if(!me.contains(e.target)){hidePop();removeEventListener('pointerdown',out,true)}},true))
    me.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();hidePop();anchor.focus?.()}}
    me.querySelector('button,input')?.focus()
    return me
  }
  function columnMenu(anchor,key){
    const col=def.columns.find(c=>c.key===key)
    const counts=new Map()
    for(const r of rowsOf(def)){const t=text(col,get(def,col,r));counts.set(t,(counts.get(t)||0)+1)}
    const values=[...counts].sort((a,b)=>a[0].localeCompare(b[0],'fr',{numeric:true})).slice(0,300),set=view.filters[key]
    const box=menuAt(anchor,`<strong>${esc(col.label)}</strong><div class="tb-line"><button type="button" data-s="1">↑ Croissant</button><button type="button" data-s="-1">↓ Décroissant</button></div>
      ${key===def.name?'':`<button type="button" data-hide>Masquer la colonne</button>`}
      <label class="tb-search">${icon('search',14)}<input type="search" aria-label="Chercher une valeur" placeholder="Chercher une valeur"></label>
      <div class="tb-values">${values.map(([v,n],i)=>`<label><input type="checkbox" data-v="${i}" ${!set||set.has(v)?'checked':''}><span>${esc(v)||'<em>Vide</em>'}</span><small>${n}</small></label>`).join('')}</div>
      <div class="tb-line"><button type="button" data-none>Tout décocher</button><button type="button" class="on" data-ok>Appliquer</button></div>`)
    box.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{view.sort=[key,+b.dataset.s];hidePop();resort();draw()})
    const hide=box.querySelector('[data-hide]')
    if(hide)hide.onclick=()=>{view.hidden.add(key);keep();hidePop();draw()}
    box.querySelector('input[type=search]').oninput=e=>{const q=plain(e.target.value);box.querySelectorAll('.tb-values label').forEach((l,i)=>l.hidden=!plain(values[i][0]).includes(q))}
    box.querySelector('[data-none]').onclick=()=>box.querySelectorAll('[data-v]').forEach(i=>i.checked=false)
    box.querySelector('[data-ok]').onclick=()=>{
      const keepers=[...box.querySelectorAll('.tb-values label')].filter(l=>!l.hidden&&l.firstElementChild.checked).map(l=>values[+l.firstElementChild.dataset.v][0])
      if(keepers.length===values.length)delete view.filters[key];else view.filters[key]=new Set(keepers)
      hidePop();resort();view.cur=[0,view.cur[1]];view.anchor=[...view.cur];draw()
    }
  }
  function columnsMenu(anchor){
    const box=menuAt(anchor,`<strong>Colonnes affichées</strong><div class="tb-values">${def.columns.map(c=>`<label><input type="checkbox" data-k="${c.key}" ${c.key===def.name?'checked disabled':view.hidden.has(c.key)?'':'checked'}><span>${esc(c.label)}</span></label>`).join('')}</div><div class="tb-line"><button type="button" data-all>Tout afficher</button></div>`)
    box.onchange=e=>{const k=e.target.dataset.k;if(e.target.checked)view.hidden.delete(k);else view.hidden.add(k);keep();draw()}
    box.querySelector('[data-all]').onclick=()=>{view.hidden.clear();view.widths={};keep();hidePop();draw()}
  }
  function rowMenu(anchor){
    const ids=selected(),one=ids.length===1
    if(!ids.length)return
    const items=[[one?'Ouvrir la fiche':'',()=>openForm(ids[0])],[may('write')&&!def.native&&!def.final?(def.key==='plans'?'Créer la version suivante':'Dupliquer'):'',()=>duplicate(ids)],[one?'Imprimer la fiche':'',()=>printRow(ids[0])],
      ['Copier',()=>copyText()],[may('del')&&!def.native?'Supprimer '+(one?'la ligne':ids.length+' lignes'):'',()=>removeRows(ids)]].filter(([t])=>t)
    const box=menuAt(anchor,items.map(([t],i)=>`<button type="button" data-i="${i}">${esc(t)}</button>`).join(''))
    box.onclick=e=>{const b=e.target.closest('[data-i]');if(b){hidePop();items[+b.dataset.i][1]()}}
  }
  const copyText=()=>{
    const list=def.columns
    navigator.clipboard?.writeText(selected().map(id=>list.map(c=>quoteTsv(raw(c,get(def,c,byId(def,id))))).join('\t')).join('\n')).then(()=>toast('Copié'),()=>toast('Copie refusée par le navigateur.','error'))
  }

  // --- Événements -------------------------------------------------------------
  function bind(){
    root.onclick=e=>{
      const b=e.target.closest('button')
      if(!b)return
      const d=b.dataset
      if(d.group){const first=readable().find(x=>x.group===d.group);if(first)openSheet(first.key);return}
      if(d.sheet)return openSheet(d.sheet)
      if(d.mode){view.mode=d.mode;keep();root.querySelectorAll('[data-mode]').forEach(x=>x.setAttribute?.('aria-pressed',String(x.dataset.mode===d.mode)));closeEditor();$('[data-body]').innerHTML='';return draw()}
      if(d.chip){if(d.chip==='?'){view.search='';$('.tb-search input').value=''}else if(d.chip==='!')view.sort=null;else delete view.filters[d.chip];resort();return draw()}
      if(d.col)return columnMenu(b,d.col)
      if(d.open)return openForm(+d.open)
      if(d.more){view.shown+=60;return draw()}
      const act={new:()=>def.native?editRecord(def.key):view.mode==='grille'&&!def.final&&!matchMedia('(max-width:760px)').matches?(move(order().length,0),edit()):openForm(null),retry:()=>{if(sending)send();else flush()},conflicts:()=>review(),undo:()=>replay(history,future,true),redo:()=>replay(future,history,false),
        columns:()=>columnsMenu(b),import:importFile,export:exportCsv,print:()=>{const id=order()[view.cur[0]];id===undefined?toast('Sélectionnez une ligne à imprimer.'):printRow(id)},help:shortcuts,
        draft:()=>{const r=saveDraft();if(r!==true)toast(r,'error');else toast('Ligne enregistrée')}}[d.act]
      act?.()
    }
    let wait
    $('.tb-search input').oninput=e=>{clearTimeout(wait);wait=setTimeout(()=>{view.search=e.target.value;view.shown=60;view.cur=[0,view.cur[1]];view.anchor=[...view.cur];resort();draw()},140)}
    const body=$('[data-body]')
    let drag=false,last=null,lastTap=0,pressed=null
    body.addEventListener('pointerdown',e=>{
      const size=e.target.closest('[data-size]')
      if(size)return resize(e,size)
      const cell=e.target.closest('.tb-cell,.tb-num[data-r]')
      if(!cell||e.target.closest('.tb-editor'))return
      if(editor&&!editor.finish(null)){e.preventDefault();return}
      const r=+cell.dataset.r,c=cell.dataset.c===undefined?null:+cell.dataset.c
      if(e.pointerType==='touch'){last=[r,c];return}
      if(e.button===2&&selected().includes(order()[r]))return
      e.preventDefault()
      $('.tb-scroll').focus({preventScroll:true})
      // Les lignes sont redessinées à chaque clic, le navigateur n’émet donc pas de double-clic.
      const twice=!e.shiftKey&&e.button===0&&pressed?.r===r&&pressed.c===c&&e.timeStamp-pressed.at<450
      pressed=twice?null:{r,c,at:e.timeStamp}
      if(twice){drag=false;const id=order()[r];return void setTimeout(()=>c===null?id!==undefined&&openForm(id):edit())}
      if(c===null){leaveDraft(r);view.cur=[r,cols().length-1];if(!e.shiftKey)view.anchor=[r,0];else view.anchor=[view.anchor[0],0];clampCursor();rows();status();drag='row'}
      else{move(r,c,e.shiftKey);drag='cell'}
    })
    body.addEventListener('pointermove',e=>{
      if(!drag)return
      const cell=document.elementFromPoint(e.clientX,e.clientY)?.closest?.('.tb-cell,.tb-num[data-r]')
      if(!cell||!root.contains(cell))return
      const r=+cell.dataset.r,c=drag==='row'?cols().length-1:+(cell.dataset.c??0)
      if(r===view.cur[0]&&c===view.cur[1])return
      view.cur=[r,c]
      clampCursor();rows();status()
    })
    addEventListener('pointerup',function up(){if(!body.isConnected)return removeEventListener('pointerup',up);drag=false})
    body.addEventListener('click',e=>{
      const cell=e.target.closest('.tb-cell')
      if(!cell||!last)return
      const [r,c]=last,again=view.cur[0]===r&&view.cur[1]===c
      last=null
      move(r,c)
      if(again&&Date.now()-lastTap<900)edit()
      lastTap=Date.now()
    })
    body.addEventListener('contextmenu',e=>{const c=e.target.closest('.tb-cell,.tb-num[data-r]');if(c&&!editor){e.preventDefault();rowMenu({getBoundingClientRect:()=>({left:e.clientX,bottom:e.clientY,top:e.clientY})})}})
    body.addEventListener('focusin',()=>{view.focused=true})
    body.addEventListener('focusout',e=>{if(e.relatedTarget)view.focused=false})
    body.addEventListener('keydown',keys)
    body.addEventListener('copy',e=>{if(!gridFocused())return;e.preventDefault();e.clipboardData.setData('text/plain',matrix().map(l=>l.map(quoteTsv).join('\t')).join('\n'))})
    body.addEventListener('cut',e=>{if(!gridFocused())return;e.preventDefault();e.clipboardData.setData('text/plain',matrix().map(l=>l.map(quoteTsv).join('\t')).join('\n'));clearCells()})
    body.addEventListener('paste',e=>{if(!gridFocused())return;e.preventDefault();paste(e.clipboardData.getData('text/plain'))})
  }
  const gridFocused=()=>document.activeElement===$('.tb-scroll')
  function resize(e,handle){
    e.preventDefault()
    e.stopPropagation()
    const col=def.columns.find(c=>c.key===handle.dataset.size),x=e.clientX,w=width(col)
    const onmove=m=>{view.widths[col.key]=Math.round(Math.max(64,Math.min(640,w+m.clientX-x)));drawGrid($('[data-body]'))}
    const up=()=>{removeEventListener('pointermove',onmove);removeEventListener('pointerup',up);keep()}
    addEventListener('pointermove',onmove)
    addEventListener('pointerup',up)
  }
  function keys(e){
    if(e.target===$('[data-fx]')){
      if(e.key==='Escape'){e.target.blur();rows();$('.tb-scroll').focus()}
      if(e.key==='Enter'){
        e.preventDefault()
        const col=cols()[view.cur[1]]
        try{assign(view.cur[0],{[col.key]:parse(col,e.target.value)})}catch(err){return toast(err.message,'error')}
        $('.tb-scroll').focus({preventScroll:true})
        step(1,0)
      }
      return
    }
    if(!gridFocused()||e.isComposing)return
    const ctrl=e.ctrlKey||e.metaKey,[r,c]=view.cur,last=order().length+ghost()-1,pageRows=Math.max(1,Math.floor($('.tb-scroll').clientHeight/ROW)-2)
    const go_=(a,b)=>{e.preventDefault();e.stopPropagation();move(a,b,e.shiftKey)}
    if(ctrl&&!e.altKey){
      const k=e.key.toLowerCase()
      const cmd={z:()=>e.shiftKey?replay(future,history,false):replay(history,future,true),y:()=>replay(future,history,false),d:fillDown,a:()=>{view.anchor=[0,0];view.cur=[Math.max(0,order().length-1),cols().length-1];rows();status()},
        home:()=>move(0,0,e.shiftKey),end:()=>move(order().length-1,cols().length-1,e.shiftKey),arrowdown:()=>move(order().length-1,c,e.shiftKey),arrowup:()=>move(0,c,e.shiftKey),arrowright:()=>move(r,cols().length-1,e.shiftKey),arrowleft:()=>move(r,0,e.shiftKey),
        delete:()=>removeRows(selected()),f:()=>$('.tb-search input').focus()}[k]
      if(cmd){e.preventDefault();e.stopPropagation();cmd()}
      return
    }
    switch(e.key){
      case 'ArrowDown':return go_(r+1,c)
      case 'ArrowUp':return go_(r-1,c)
      case 'ArrowRight':return go_(r,c+1)
      case 'ArrowLeft':return go_(r,c-1)
      case 'PageDown':return go_(Math.min(last,r+pageRows),c)
      case 'PageUp':return go_(r-pageRows,c)
      case 'Home':return go_(r,0)
      case 'End':return go_(r,cols().length-1)
      case 'Tab':
        // Sortie du tableau possible aux extrémités.
        if(e.shiftKey&&!r&&!c||!e.shiftKey&&r>=last&&c>=cols().length-1)return
        e.preventDefault()
        return step(0,e.shiftKey?-1:1)
      case 'Enter':case 'F2':e.preventDefault();return edit()
      case 'Delete':case 'Backspace':e.preventDefault();return clearCells()
      case 'Escape':view.anchor=[...view.cur];hidePop();return rows()
      case ' ':
        e.preventDefault()
        if(cols()[c].type==='bool')return edit()
        {const id=order()[r];if(id!==undefined)openForm(id);return}
    }
    if(e.key.length===1&&!e.altKey){
      e.preventDefault()
      e.stopPropagation()
      const why=editable(current_(),cols()[c])
      if(why)return toast(why)
      if(cols()[c].type==='bool')return edit()
      edit(e.key)
    }
  }
  function shortcuts(){
    modal('Raccourcis du tableur',`<dl class="tb-keys">${[['Flèches, Tab, Entrée','Se déplacer'],['F2, double-clic ou saisie directe','Modifier une cellule'],['=500*25000','Calculer dans une cellule numérique'],['Maj + flèches ou glisser','Sélectionner une plage, avec somme et moyenne'],['Ctrl+C, Ctrl+X, Ctrl+V','Échanger avec Excel'],['Ctrl+D','Recopier vers le bas'],['Ctrl+Z, Ctrl+Y','Annuler, rétablir'],['Suppr','Effacer les cellules'],['Ctrl+Suppr','Supprimer les lignes'],['Espace','Ouvrir la fiche ou cocher'],['Ctrl+F','Filtrer les lignes'],['Alt+Entrée','Retour à la ligne dans un texte long']].map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`,520)
  }

  // --- Vues -------------------------------------------------------------------
  const summaryCols=d=>d.columns.filter(c=>c.key!==d.name&&c.key!==d.stage&&c.type!=='long')
  function lines(row,n){
    return summaryCols(def).map(c=>[c,get(def,c,row)]).filter(([c,v])=>text(c,v)&&c.type!=='bool').slice(0,n).map(([c,v])=>`<div><dt>${esc(c.label)}</dt><dd>${cellHtml(c,v)}</dd></div>`).join('')
  }
  function empty(){
    const filtered=view.search||Object.keys(view.filters).length
    return `<div class="tb-empty">${icon(groups[def.group][1],28)}<strong>${filtered?'Aucune ligne ne correspond aux filtres':'Aucune ligne dans '+esc(def.title)}</strong><p>${filtered?'Retirez un filtre pour élargir la liste.':esc(def.hint)}</p></div>`
  }
  function drawCards(body){
    const ids=order(),map=new Map(rowsOf(def).map(r=>[r.id,r]))
    body.innerHTML=ids.length?`<div class="tb-cards">${ids.slice(0,view.shown).map(id=>{
      const row=map.get(id)
      return `<article class="tb-card"><button type="button" data-open="${id}"><strong>${esc(text(def.columns[0],row[def.name]))||'Sans titre'}</strong>${def.stage&&row[def.stage]?`<span class="tb-tag ${tone(row[def.stage])}">${esc(row[def.stage])}</span>`:''}</button><dl>${lines(row,5)}</dl></article>`
    }).join('')}</div>${ids.length>view.shown?`<button type="button" class="btn tb-more" data-more="1">Afficher ${Math.min(60,ids.length-view.shown)} lignes de plus</button>`:''}`:empty()
  }
  function drawKanban(body){
    const stage=def.columns.find(c=>c.key===def.stage),ids=order(),map=new Map(rowsOf(def).map(r=>[r.id,r])),lanes=new Map([...(ids.some(id=>!map.get(id)[stage.key])?['']:[]),...stage.options].map(o=>[o,[]]))
    for(const id of ids){const k=map.get(id)[stage.key]||'';if(!lanes.has(k))lanes.set(k,[]);lanes.get(k).push(id)}
    const old=body.querySelector('.tb-kanban')?.scrollLeft||0
    body.innerHTML=`<div class="tb-kanban">${[...lanes].map(([name,list])=>`<section data-lane="${esc(name)}" aria-label="${esc(name||'Sans étape')}"><h3><span class="tb-tag ${tone(name)}">${esc(name||'Sans étape')}</span><small>${list.length}</small></h3><div>${list.slice(0,50).map(id=>{
      const row=map.get(id),why=editable(row,stage)
      return `<article class="tb-card" draggable="${!why}" data-card="${id}"><button type="button" data-open="${id}"><strong>${esc(text(def.columns[0],row[def.name]))||'Sans titre'}</strong></button><dl>${lines(row,3)}</dl>${why?'':`<label class="tb-stage"><span>Étape</span><select data-stage="${id}">${name?'':'<option value=""></option>'}${stage.options.map(o=>`<option ${o===name?'selected':''}>${esc(o)}</option>`).join('')}</select></label>`}</article>`
    }).join('')}${list.length>50?`<p>${list.length-50} autres · affinez les filtres</p>`:''}</div></section>`).join('')}</div>`
    const board=body.firstElementChild
    board.scrollLeft=old
    const set=(id,v)=>{if(byId(def,id)?.[stage.key]!==v)change([[id,{[stage.key]:v||null}]])}
    board.onchange=e=>{if(e.target.dataset.stage)set(+e.target.dataset.stage,e.target.value)}
    let held=null
    board.ondragstart=e=>{held=+e.target.closest?.('[data-card]')?.dataset.card||null;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(held))}
    board.ondragover=e=>{const lane=e.target.closest('[data-lane]');if(held&&lane){e.preventDefault();board.querySelectorAll('.over').forEach(n=>n!==lane&&n.classList.remove('over'));lane.classList.add('over')}}
    board.ondragend=()=>{held=null;board.querySelectorAll('.over').forEach(n=>n.classList.remove('over'))}
    board.ondrop=e=>{const lane=e.target.closest('[data-lane]');if(held&&lane){e.preventDefault();const id=held;held=null;set(id,lane.dataset.lane)}}
  }
  // Plan schématique local · aucun fond de carte externe n’est appelé.
  function ringOf(row){
    try{const pts=landCore.readPoints(row.contour||'').map(p=>[p.x,p.y]);return pts.length>2?pts:null}catch{return null}
  }
  function drawMap(body){
    const items=order().map(id=>byId(def,id)).map(r=>{
      const ring=ringOf(r),zone=Number.isFinite(r.lon)?landCore.zoneOf(r.lon):30
      const at=ring?landCore.centroid(ring):Number.isFinite(r.lat)&&Number.isFinite(r.lon)?landCore.toUtm(r.lon,r.lat,30):null
      return at&&{r,ring:ring&&zone===30?ring:null,at}
    }).filter(Boolean)
    if(!items.length){body.innerHTML='<div class="tb-empty">'+icon('map',28)+'<strong>Aucune parcelle localisée</strong><p>Renseignez la latitude et la longitude, ou le contour UTM, pour placer une parcelle.</p></div>';return}
    const pts=items.flatMap(i=>i.ring||[i.at]),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1])
    const [x0,x1,y0,y1]=[xs.reduce((a,b)=>Math.min(a,b)),xs.reduce((a,b)=>Math.max(a,b)),ys.reduce((a,b)=>Math.min(a,b)),ys.reduce((a,b)=>Math.max(a,b))]
    const W=1000,H=520,k=Math.min((W-140)/Math.max(x1-x0,60),(H-110)/Math.max(y1-y0,60)),px=p=>[W/2+(p[0]-(x0+x1)/2)*k,H/2-(p[1]-(y0+y1)/2)*k]
    const unit=10**Math.floor(Math.log10(180/k)),bar=[5,2,1].map(n=>n*unit).find(n=>n*k<=180),labelled=[]
    body.innerHTML=`<div class="tb-map"><svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Situation des parcelles">
      ${items.map(({r,ring,at})=>{const risk=ctx().risk(r),level=risk.score,cls=level>=50?'danger':level>=20?'warn':'ok',[x,y]=px(at),name=text(def.columns[0],r[def.name])
        // Une étiquette n’est posée que si elle ne recouvre pas une voisine.
        const wide=name.length*7+14,free=labelled.every(l=>Math.abs(l[1]-y)>17||x+wide<l[0]||l[0]+l[2]<x)
        if(free)labelled.push([x,y,wide])
        return `<g class="plot ${cls}" tabindex="0" role="button" data-plot="${r.id}" aria-label="${esc(name)} · ${riskLabel(risk)}"><title>${esc(name)} · ${riskLabel(risk)} (${level})</title>${ring?`<polygon points="${ring.map(p=>px(p).map(n=>n.toFixed(1)).join()).join(' ')}"/>`:''}<circle cx="${x}" cy="${y}" r="16" class="hit"/>${cls==='danger'?`<rect x="${x-7}" y="${y-7}" width="14" height="14" transform="rotate(45 ${x} ${y})"/>`:cls==='warn'?`<path d="M${x} ${y-9}L${x+9} ${y+7}H${x-9}Z"/>`:`<circle cx="${x}" cy="${y}" r="7"/>`}${free?`<text x="${x+(x>W-160?-13:13)}" y="${y+4}" text-anchor="${x>W-160?'end':'start'}">${esc(name.slice(0,26))}</text>`:''}</g>`}).join('')}
      <g class="scale" transform="translate(24 ${H-24})"><path d="M0 -6V0H${bar*k}V-6"/><text x="${bar*k/2}" y="-9" text-anchor="middle">${bar>=1000?nf(bar/1000)+' km':nf(bar)+' m'}</text></g><g class="scale" transform="translate(${W-34} 44)"><path d="M0 14V-14M-6 -6L0 -16L6 -6"/><text y="30" text-anchor="middle">N</text></g></svg>
      <div class="tb-legend"><span class="ok">● Sécurisé</span><span class="warn">▲ À vérifier</span><span class="danger">◆ Litigieux ou risque élevé</span><span>${items.length} parcelle${items.length>1?'s':''} localisée${items.length>1?'s':''} sur ${order().length} · plan schématique sans fond de carte</span></div></div>`
    const svg=body.querySelector('svg'),open=e=>{const g=e.target.closest('[data-plot]');if(g)openForm(+g.dataset.plot)}
    svg.onclick=open
    svg.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open(e)}}
  }
  function drawSummary(body){
    const dims=def.columns.filter(c=>c.type==='ref'||c.type==='pick'||c.format==='tag'||c.type==='date'||c.type==='bool'||c.type==='text'&&!c.calc&&c.key!==def.name)
    const nums=def.columns.filter(c=>['num','money'].includes(c.type)&&!['score','pct'].includes(c.format)&&!/%/.test(c.label))
    const by=dims.find(c=>c.key===view.by)||dims.find(c=>c.key===(def.group1||def.stage))||dims[0],sum=nums.find(c=>c.key===view.sum)
    const acc=new Map(),map=new Map(rowsOf(def).map(r=>[r.id,r]))
    for(const id of order()){
      const r=map.get(id),v=get(def,by,r),k=(by.type==='date'&&v?fdate(v).slice(3):text(by,v))||'Non renseigné',a=acc.get(k)||[0,0]
      a[0]++
      a[1]+=sum?Number(get(def,sum,r))||0:1
      acc.set(k,a)
    }
    const avg=sum&&view.fn==='avg'
    const count=order().length,whole=[...acc.values()].reduce((n,a)=>n+a[1],0)
    if(avg)for(const a of acc.values())a[1]/=a[0]
    const rowsList=[...acc].sort((a,b)=>b[1][1]-a[1][1]),max=Math.max(1,...rowsList.map(r=>Math.abs(r[1][1]))),total=avg?whole/(count||1):whole
    body.innerHTML=`<div class="tb-sum"><div class="tb-line"><label>Regrouper par<select data-by>${dims.map(c=>`<option value="${c.key}" ${c===by?'selected':''}>${esc(c.label)}</option>`).join('')}</select></label><label>Calculer<select data-fn><option value="sum">Total</option><option value="avg" ${view.fn==='avg'?'selected':''}>Moyenne</option></select></label><label>Mesurer<select data-sum><option value="">Nombre de lignes</option>${nums.map(c=>`<option value="${c.key}" ${c===sum?'selected':''}>${esc(c.label)}</option>`).join('')}</select></label></div>
      ${rowsList.length?`<table><thead><tr><th>${esc(by.label)}</th><th class="n">Lignes</th><th class="n">${esc(sum?.label||'Part')}</th><th aria-hidden="true"></th></tr></thead><tbody>${rowsList.slice(0,100).map(([k,[n,v]])=>`<tr title="${esc(k)} · ${nf(v)}"><td>${esc(k)}</td><td class="n">${n}</td><td class="n">${sum?nf(v,sum.type==='money'?0:2):nf(n/order().length*100,0)+' %'}</td><td class="bar" aria-hidden="true"><i class="${v<0?'neg':''}" style="width:${Math.abs(v)/max*100}%"></i></td></tr>`).join('')}</tbody><tfoot><tr><th>${avg?'Moyenne générale':'Total'}</th><th class="n">${order().length}</th><th class="n">${sum?nf(total,sum.type==='money'?0:2):'100 %'}</th><th></th></tr></tfoot></table>`:empty()}</div>`
    body.querySelector('[data-by]').onchange=e=>{view.by=e.target.value;draw()}
    body.querySelector('[data-fn]').onchange=e=>{view.fn=e.target.value;draw()}
    body.querySelector('[data-sum]').onchange=e=>{view.sum=e.target.value;draw()}
  }

  // --- Fiche ------------------------------------------------------------------
  const linked=(d,id)=>Object.values(sheets).filter(s=>may('read',s)).flatMap(s=>{
    const c=s.inputs.filter(c=>c.ref===d.key).map(c=>c.key)
    return c.length?ctx().rows(s.key).filter(r=>c.some(k=>r[k]===id)).map(r=>[s,r]):[]
  })
  function openForm(id,preset={}){
    if(def.native)return id?showRecord(def.key,id):editRecord(def.key)
    const d=def,row=id===null?{...view.draft,...preset}:byId(d,id)
    if(!row)return
    const readonly=!may('write')||id!==null&&(d.final||d.locked?.(row)&&!d.unlock&&!d.free)
    const meta=id===null?null:local(id),values={}
    const locked=c=>id!==null&&!!editable(row,c)
    const flags=d.key==='parcelles'&&id!==null?ctx().risk(row):null
    const links=id===null?[]:linked(d,id)
    if(id>0&&state.landGuard?.trace&&navigator.onLine)api('land-exports',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({view:id})}).catch(()=>{})
    const box=modal(id===null?'Ajouter · '+d.title:text(d.columns[0],row[d.name])||d.title,`<form class="tb-form" data-land-row="${id??''}" novalidate>
      ${flags?`<div class="tb-risk" data-level="${flags.score>=50?'danger':flags.score>=20?'warn':'ok'}"><strong>${flags.score}<small>/100</small></strong><div><b>${riskLabel(flags)}</b>${flags.flags.length?`<ul>${flags.flags.map(f=>`<li>${esc(f)}</li>`).join('')}</ul>`:'<p>Aucun signal dans les données saisies.</p>'}<small>Aide à la revue. Seul le service compétent confirme un droit.</small></div></div>`:''}
      ${d.key==='parcelles'&&id!==null&&Number.isFinite(row.lat)&&Number.isFinite(row.lon)?`<div class="tb-go"><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${row.lat},${row.lon}">${icon('route',16)} Itinéraire</a><a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('Position du terrain · https://www.google.com/maps?q='+row.lat+','+row.lon)}">${icon('phone',16)} Partager par WhatsApp</a></div>`:''}
      <div class="tb-fields">${d.columns.map(c=>{
        const v=id===null&&c.calc?null:get(d,c,row)
        if(c.calc)return id===null?'':`<div class="tb-field calc"><span>${esc(c.label)}</span><output>${cellHtml(c,v)||'—'}</output></div>`
        const off=readonly||locked(c)?'disabled':'',common=`name="${c.key}" ${off} ${c.required?'required aria-required="true"':''}`
        const field=c.type==='long'?`<textarea ${common} rows="3">${esc(raw(c,v))}</textarea>`:c.type==='bool'?`<input type="checkbox" ${common} ${v?'checked':''}>`
          :c.type==='date'?`<input type="date" ${common} value="${v||''}">`:c.type==='pick'&&!c.open?`<select ${common}><option value=""></option>${c.options.map(o=>`<option ${o===v?'selected':''}>${esc(o)}</option>`).join('')}</select>`
          :`<input ${common} value="${esc(raw(c,v))}" autocomplete="off" ${right_(c)?'inputmode="decimal"':''} ${['pick','ref'].includes(c.type)?'data-combo':''}>`
        return `<label class="tb-field ${c.type==='long'?'wide':''} ${c.type==='bool'?'check':''}"><span>${esc(c.label)}${c.required?' *':''}</span>${field}</label>`
      }).join('')}</div>
      ${links.length?`<section class="tb-links"><h3>Lignes liées</h3>${links.slice(0,30).map(([s,r],i)=>`<button type="button" data-link="${i}"><small>${esc(s.title)}</small>${esc(text(s.columns[0],r[s.name]))}</button>`).join('')}</section>`:''}
      ${meta?.updatedAt?`<p class="tb-meta">Modifié le ${esc(new Date(meta.updatedAt).toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'}))} par ${esc(meta.editor||'')}</p>`:''}
      <p class="g-error" role="alert"></p>
      <div class="g-actions">${id===null&&!readonly?'<button type="button" class="btn" data-fill>Proposer les champs vides</button>':''}${id!==null&&may('del')&&!d.locked?.(row)?'<button type="button" class="btn" data-del>Supprimer</button>':''}${id!==null?'<button type="button" class="btn" data-print>Imprimer</button>':''}${id!==null&&may('write')&&!d.final?`<button type="button" class="btn" data-dup>${d.key==='plans'?'Créer la version suivante':'Dupliquer'}</button>`:''}${readonly?'':`<button class="btn primary">${id===null?'Enregistrer '+(d.final?'définitivement':'la ligne'):'Enregistrer les changements'}</button>`}</div></form>`,760)
    const form=box.querySelector('form'),error=form.querySelector('.g-error')
    for(const c of d.inputs)values[c.key]=row[c.key]??null
    form.querySelectorAll('[data-combo]').forEach(input=>{
      const col=d.columns.find(c=>c.key===input.name)
      let picker
      const take=o=>{input.value=o.label||'';if(col.type==='ref')values[col.key]=o.v;input.dataset.label=input.value;hidePop();picker=null;input.setAttribute('aria-expanded','false')}
      if(row[col.key])input.dataset.label=input.value
      const open=()=>{if(!input.disabled&&!picker)picker=combo(input,col,take)}
      input.onfocus=input.onclick=open
      input.oninput=()=>{open();picker.input()}
      input.onkeydown=e=>{if(e.key==='ArrowDown'&&!picker)open();if(picker?.key(e))return;if(e.key==='Enter'&&picker){e.preventDefault();const o=picker.choice();if(o)take(o);else{hidePop();picker=null}}if(e.key==='Escape'&&picker){e.preventDefault();e.stopPropagation();hidePop();picker=null}}
      input.onblur=()=>{hidePop();picker=null}
    })
    // Propositions tirées des fiches semblables de l’agence. Rien n’est enregistré sans « Ajouter ».
    const fill=form.querySelector('[data-fill]')
    if(fill)fill.onclick=()=>{
      const now={};for(const c of d.inputs){const f=form.elements[c.key];if(!f)continue;if(c.type==='ref')now[c.key]=f.value&&f.value===f.dataset.label?values[c.key]:null;else if(c.type==='bool')now[c.key]=f.checked||null;else now[c.key]=f.value.trim()||null}
      const list=landLearn.suggest(ctx(),d.key,now);form.querySelector('.tb-guess')?.remove()
      for(const s of list){const f=form.elements[s.key],c=d.columns.find(x=>x.key===s.key);if(s.type==='ref'){values[s.key]=s.value;f.value=f.dataset.label=text(c,s.value)}else f.value=raw(c,s.value)}
      error.insertAdjacentHTML('beforebegin',list.length?`<div class="tb-guess" role="status"><b>Proposé d’après vos fiches, à relire :</b><ul>${list.map(s=>`<li>${esc(s.label)} : même valeur dans ${Math.round(s.share*100)} % des ${s.count} fiches de même « ${esc(s.from)} »</li>`).join('')}</ul></div>`:'<p class="tb-guess" role="status">Aucune proposition. Remplissez d’abord une liste, par exemple la commune ou la procédure. Il faut cinq fiches semblables.</p>')
    }
    form.onsubmit=e=>{
      e.preventDefault()
      error.textContent=''
      const cells={}
      for(const c of d.inputs){
        const f=form.elements[c.key]
        if(f.disabled)continue
        try{cells[c.key]=c.type==='bool'?(f.checked||null):c.type==='ref'?(!f.value.trim()?null:f.value===f.dataset.label?values[c.key]:parse(c,f.value)):value(c,f.value)}
        catch(err){error.textContent=err.message;f.focus();return}
      }
      const next={...row,...cells}
      try{complete(d.key,next)}catch(err){error.textContent=err.message;const miss=d.inputs.find(c=>c.required&&!next[c.key]);if(miss)form.elements[miss.key].focus();return}
      if(def!==d)return closeModal()
      const at=Number(form.dataset.landRow)||null
      closeModal()
      if(id===null){
        view.draft={}
        commit([{id:--temp,sheet:d.key,before:null,after:Object.fromEntries(Object.entries(cells).filter(([,v])=>v!==null))}])
        toast('Ligne ajoutée')
      }else change([[at,cells]])
    }
    const on=(q,fn)=>{const b=form.querySelector(q);if(b)b.onclick=()=>fn(Number(form.dataset.landRow))}
    on('[data-del]',n=>removeRows([n]))
    on('[data-print]',printRow)
    on('[data-dup]',n=>{closeModal();duplicate([n])})
    form.querySelectorAll('[data-link]').forEach(b=>b.onclick=()=>{const [s,r]=links[+b.dataset.link];closeModal();openSheet(s.key,{id:r.id})})
    if(id===null)form.querySelector('input,select,textarea')?.focus()
  }

  // --- Fichiers et impression --------------------------------------------------
  const safe=v=>{v=String(v);return '"'+(/^[=+\-@\t\r]/.test(v)&&!/^-?\d+(,\d+)?$/.test(v)?"'":'')+v.replace(/"/g,'""')+'"'}
  // Chaque fichier sorti porte le nom de la personne, et la sortie est inscrite au journal quand le serveur répond.
  function trace(name){
    try{if(navigator.onLine)api('land-exports',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:String(name).slice(0,160)})}).catch(()=>{})}catch{}
  }
  const who_=()=>'Export LOGIS PRO · '+sessionUser.name+' · compte '+sessionUser.id+' · '+new Date().toISOString().slice(0,16).replace('T',' ')+' UTC'
  // Dernière ligne d’un tableau destiné à être lu. L’import la reconnaît et l’ignore.
  const csvMark=()=>'\r\n'+safe(who_())
  function signed(name,content){
    if(typeof content!=='string')return content
    const who=who_()
    if(/\.dxf$/i.test(name))return '999\r\n'+who.normalize('NFD').replace(/[^\x20-\x7e]/g,c=>c==='·'?'-':'')+'\r\n'+content
    if(/\.(kml|xml)$/i.test(name))return content.replace(/^(<\?xml[^>]*\?>)?/,h=>h+'<!-- '+who.replace(/--+/g,'-').replace(/[<>&]/g,'')+' -->')
    if(/\.(svg|html?)$/i.test(name))return content.replace(/^(\s*<(?:\?xml|!doctype)[^>]*>)?/i,h=>h+'<!-- '+who.replace(/--+/g,'-').replace(/[<>&]/g,'')+' -->')
    // GeoJSON admet des champs supplémentaires ; les autres JSON gardent leur forme exacte.
    if(/\.geojson$/i.test(name))try{return JSON.stringify({...JSON.parse(content),export:who})}catch{}
    return content
  }
  async function download(name,content,type='text/csv;charset=utf-8'){
    content=signed(name,content);trace(name)
    if(content instanceof Blob&&/\.(png|jpe?g)$/i.test(name))content=landXport.markImage(new Uint8Array(await content.arrayBuffer()),who_())
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([content],{type}))
    a.download=name
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),5000)
  }
  function exportCsv(){
    if(!canExport())return toast('Export non autorisé pour ce compte.','error')
    const list=cols(),map=new Map(rowsOf(def).map(r=>[r.id,r]))
    const out=[list.map(c=>safe(c.label)),...order().map(id=>list.map(c=>{const v=get(def,c,map.get(id));return typeof v==='number'&&c.type!=='ref'?String(Math.round(v*1e8)/1e8).replace('.',','):safe(raw(c,v))}))]
    download(def.key+'-'+today()+'.csv','\ufeff'+out.map(l=>l.join(';')).join('\r\n')+csvMark())
    toast(order().length+' lignes exportées')
  }
  function importFile(){
    const input=document.createElement('input')
    input.type='file'
    input.accept='.csv,.tsv,.xlsx'
    input.onchange=async()=>{
      const file=input.files[0]
      if(!file)return
      try{importTable(await logisLotImport.read(file,5000),file.name)}catch(e){toast(e.message,'error')}
    }
    input.click()
  }
  function importTable(table,name='fichier'){
    const d=def,lines_=table.map(r=>Array.from(r.cells||r)).filter(r=>r.some(v=>String(v??'').trim()))
    if(lines_.length<2)return toast('Le fichier doit contenir une ligne de titres et des données.','error')
    if(lines_.length>5001)return toast('Importez 5 000 lignes au maximum par fichier.','error')
    const [head,...data]=lines_,used=new Set()
    const guess=head.map(h=>{const t=plain(h),c=d.inputs.find(c=>!used.has(c.key)&&t&&(plain(c.label)===t||plain(c.key)===t))||d.inputs.find(c=>!used.has(c.key)&&t.length>2&&plain(c.label).startsWith(t));if(c)used.add(c.key);return c?.key||''})
    const box=modal('Importer · '+d.title,`<div class="stack tb-import"><p><b>${esc(name)}</b> · ${data.length} lignes. Associez chaque colonne du fichier, puis contrôlez le résultat.</p><div class="tb-map-cols">${head.map((h,i)=>`<label><span>${esc(h||'Colonne '+(i+1))}<small>${esc(String(data[0][i]??'').slice(0,40))}</small></span><select data-h="${i}"><option value="">Ignorer</option>${d.inputs.map(c=>`<option value="${c.key}" ${guess[i]===c.key?'selected':''}>${esc(c.label)}${c.required?' *':''}</option>`).join('')}</select></label>`).join('')}</div><div data-check role="status"></div><div class="g-actions"><button type="button" class="btn primary" data-go>Importer</button></div></div>`,680)
    let ready=[]
    const check=()=>{
      const map=[...box.querySelectorAll('[data-h]')].map(s=>s.value),errors=[]
      ready=[]
      data.forEach((line,i)=>{
        const cells={}
        try{
          map.forEach((k,j)=>{if(!k)return;const c=d.columns.find(c=>c.key===k);let t=String(line[j]??'')
            // Excel transmet une date sous forme de nombre de jours depuis 1899.
            if(c.type==='date'&&/^\d{5}(\.\d+)?$/.test(t))t=new Date(Date.UTC(1899,11,30)+Math.floor(+t)*86400000).toISOString().slice(0,10)
            const v=parse(c,t);if(v!==null)cells[k]=v})
          complete(d.key,cells)
          ready.push(cells)
        }catch(e){errors.push('Ligne '+(i+2)+' · '+e.message)}
      })
      const dup=map.filter(Boolean).some((k,i,a)=>a.indexOf(k)!==i)
      if(dup)ready=[]
      box.querySelector('[data-check]').innerHTML=dup?'<p class="g-error">Une même colonne est associée deux fois.</p>':`<p><b>${ready.length}</b> ligne${ready.length>1?'s':''} prête${ready.length>1?'s':''}${errors.length?' · <b>'+errors.length+'</b> à corriger':''}</p>${errors.length?`<ul>${errors.slice(0,6).map(e=>`<li>${esc(e)}</li>`).join('')}</ul>`:''}`
      const b=box.querySelector('[data-go]')
      b.disabled=!ready.length
      b.textContent=ready.length?'Importer '+ready.length+' ligne'+(ready.length>1?'s':''):'Aucune ligne à importer'
    }
    box.onchange=check
    check()
    box.querySelector('[data-go]').onclick=()=>{
      closeModal()
      if(def!==d)return
      addMany(ready)
      toast(ready.length+' lignes importées')
    }
  }
  function printRow(id){
    const d=def
    if(d.native)return showRecord(d.key,id)
    const row=byId(d,id)
    if(!row)return
    if(d.key==='factures'&&globalThis.landBooks)return landBooks.invoice(row)
    const agency=state.agency[0],name=text(d.columns[0],row[d.name]),risk=d.key==='parcelles'?ctx().risk(row):null
    const table=(head,rows)=>`<table style="width:100%;border-collapse:collapse"><thead><tr>${head.map(h=>`<th style="text-align:left;border-bottom:1.5px solid #064E3B;padding:4px">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td style="border-bottom:1px solid #dde5e2;padding:4px">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
    const ring=d.geo&&ringOf(row),links=linked(d,id)
    const plan=d.key==='ventes'?schedule(row):[]
    printSheet(d.title+' · '+name,`<header><strong>${esc(agency.name)}</strong><br><small>${esc([agency.address,agency.phone].filter(Boolean).join(' · '))}</small></header>
      <h1>${esc({diligence:'Note de vérification foncière',echeancier:'Échéancier de vente',facture:row.type||'Facture',mission:'Ordre de mission',expertise:'Note d’évaluation'}[d.report]||d.title)}</h1><h2>${esc(name)}</h2>
      ${table(['Rubrique','Valeur'],d.columns.filter(c=>c.key!=='contour').map(c=>[c.label,text(c,get(d,c,row))]).filter(r=>r[1]))}
      ${risk?`<h2>Indice de risque · ${risk.score}/100 · ${riskLabel(risk)}</h2>${risk.flags.length?'<ul>'+risk.flags.map(f=>'<li>'+esc(f)+'</li>').join('')+'</ul>':'<p>Aucun signal dans les données saisies.</p>'}<p><small>Note interne établie à partir des données saisies. Elle ne remplace ni l’état foncier, ni le certificat de localisation, ni l’avis du service compétent.</small></p>`:''}
      ${ring?`<h2>Contour levé</h2><p>${nf(landCore.area(ring))} m² · périmètre ${nf(landCore.perimeter(ring))} m</p>${landAtelier.sketch(ring)}${table(['Sommet','X','Y'],ring.map((p,i)=>['S'+(i+1),nf(p[0],3),nf(p[1],3)]))}`:''}
      ${plan.length?`<h2>Échéances</h2>${table(['Date','Montant (FCFA)'],[...(row.apport?[[fdate(row.date)+' · apport',nf(row.apport,0)]]:[]),...plan.map(p=>[fdate(p.date),nf(p.amount,0)])])}`:''}
      ${links.length?`<h2>Éléments liés</h2>${table(['Registre','Élément'],links.slice(0,60).map(([s,r])=>[s.title,text(s.columns[0],r[s.name])]))}`:''}
      ${d.key==='factures'?'<p><small>Document de l’agence. Il ne constitue pas une facture normalisée électronique (FNE) de la DGI.</small></p>':''}
      ${d.key==='expertises'?'<p><small>Valeurs indicatives calculées avec les références de l’agence. À valider et signer par l’expert compétent.</small></p>':''}
      <p style="margin-top:28px">Établi le ${fdate(today())} par ${esc(sessionUser.name)}</p>`,{sheet:d.key,ref:id})
  }

  globalThis.renderTableur=renderTableur
  globalThis.landGrid={trace,open:openSheet,
    // Saisie depuis un autre écran, sans le quitter.
    create(key,preset={}){if(!right(key,sessionUser,'write'))return toast('Droits insuffisants pour cette opération.','error');focusOn(key);openForm(null,preset)},
    edit(key,id){if(!Object.hasOwn(all,key)||!may('read',all[key]))return toast('Registre non accessible à votre rôle.','error');focusOn(key);openForm(resolve(id))},
    resolve,
    set(key,id,cells){id=resolve(id);const row=byId(all[key],id);if(!row||!right(key,sessionUser,'write'))return toast('Droits insuffisants pour cette opération.','error');focusOn(key);commit([{id,sheet:key,before:Object.fromEntries(Object.keys(cells).map(k=>[k,row[k]??null])),after:cells}])},
    remove(key,id){id=resolve(id);const row=byId(all[key],id);if(!row||!right(key,sessionUser,'del'))return toast('Droits insuffisants pour cette opération.','error');focusOn(key);commit([{id,sheet:key,before:{...local(id).cells},after:null}])},
    current:()=>current,who:who_,csvMark,adopt,add(sheet,list){commit(list.map(after=>({id:--temp,sheet,before:null,after})))},busy:()=>!!editor||!!pop?.isConnected||pending()>0,pending,review,aside:()=>sessionUser?aside().length:0,sent:k=>own.has(k),own:k=>own.add(k),all,readable,ctx,text,refName:(sheet,id)=>refMap(sheet).get(id)?.label||'',download,safe,importTable,
    reset(){moved.clear();queue.length=history.length=future.length=0;sending=null;trouble='';views.clear();cached=null},
    refreshed(){stamp++;if(state?.landRows)[...(sending?.ops||[]),...queue].forEach(applyLocal);for(const v of views.values())v.order=null}}
})()
