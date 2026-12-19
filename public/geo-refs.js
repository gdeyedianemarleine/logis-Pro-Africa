// Références déclarées, séparées de la fiche commerciale et des décisions.
// Les clés de recherche ne sont jamais utilisées comme valeurs enregistrées.
;(()=>{
  'use strict'
  const fail=message=>{throw Error(message)}
  const fold=v=>String(v??'').normalize('NFKC').trim().replace(/\s+/gu,' ').toUpperCase()
  const plain=v=>fold(v).normalize('NFD').replace(/\p{M}/gu,'')
  const nearby=v=>plain(v).replace(/\d+/g,n=>n.replace(/^0+(?=\d)/,''))
  const eq=(a,b)=>fold(a)===fold(b)
  const idKey=v=>fold(v).replace(/\s+/gu,'')
  const validId=v=>Number.isSafeInteger(v)&&v>0
  const unique=values=>[...new Set(values)]
  const dateOK=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&
    Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
  const dayBefore=v=>new Date(Date.parse(v)-86400000).toISOString().slice(0,10)
  const privileged=ctx=>['superadmin','manager'].includes(ctx.user?.role)&&validId(ctx.user?.id)
  const typeNames={designation:'Désignation',parcel:'Lien cadastral',title:'Titre déclaré',idufci:'IDUFCI déclaré',lineage:'Filiation',resolution:'Examen motivé'}
  const dataset=ctx=>(ctx.records||[]).filter(r=>r.kind==='refs')
  const local=ctx=>dataset(ctx).filter(r=>r.lotId===ctx.lot.id)
  const byType=(rows,type)=>rows.filter(r=>r.data.type===type)
  const active=rows=>rows.findLast(r=>r.data.type==='designation'&&!r.data.to)
  const address=p=>[p?.city,p?.village].filter(Boolean).join(' · ')
  const blockText=d=>d.blockMode==='absent'?'Sans îlot selon le plan':d.block?'Îlot '+d.block:'Îlot inconnu'
  const label=(l,p)=>[p?.name,address(p),l.phaseCode?'Tranche '+l.phaseCode:'',l.blockCode?'Îlot '+l.blockCode:'','Lot '+l.number,'#'+l.id].filter(Boolean).join(' · ')

  // Une lecture serveur examine chaque lot de la même révision. Les index ne
  // survivent pas à son tableau d'événements, ni à un ajout en cours de requête.
  const cache=new WeakMap()
  function once(ctx,key,build){
    if(!ctx.revision||!ctx.records)return build(ctx)
    let batch=cache.get(ctx.records)
    if(!batch||batch.revision!==ctx.revision||batch.length!==ctx.records.length){
      batch={revision:ctx.revision,length:ctx.records.length}
      cache.set(ctx.records,batch)
    }
    return batch[key]??=build(ctx)
  }
  function index(ctx){return once(ctx,'entries',makeIndex)}
  function makeIndex(ctx){
    const projects=new Map((ctx.developments||[]).map(p=>[p.id,p]))
    if(ctx.project)projects.set(ctx.project.id,ctx.project)
    const byLot=new Map()
    for(const r of dataset(ctx)){
      if(!byLot.has(r.lotId))byLot.set(r.lotId,[])
      byLot.get(r.lotId).push(r)
    }
    const lots=new Map((ctx.lots||[]).map(l=>[l.id,l]))
    lots.set(ctx.lot.id,ctx.lot)
    return Array.from(lots.values(),lot=>({
      lot,project:projects.get(lot.developmentId),rows:byLot.get(lot.id)||[]
    }))
  }

  // Le catalogue immobilier renseigne déjà la filiation des divisions exécutées.
  // Les liens documentaires s'y ajoutent sans retirer de parent à un lot.
  function graph(ctx){return once(ctx,'edges',makeGraph)}
  function makeGraph(ctx){
    const edges=new Map()
    const add=(child,parent)=>{
      if(!edges.has(child))edges.set(child,new Set())
      edges.get(child).add(parent)
    }
    for(const l of [...(ctx.lots||[]),ctx.lot]){
      if(l.parentLotId)add(l.id,l.parentLotId)
      for(const child of l.childIds||[])add(child,l.id)
    }
    for(const r of dataset(ctx))if(r.data.type==='lineage')
      for(const p of r.data.parents)add(r.lotId,p)
    return edges
  }
  function parents(ctx){return [...(graph(ctx).get(ctx.lot.id)||[])]}
  function tree(edges,start){
    const levels=new Map([[start,0]])
    const queue=[start]
    for(let i=0;i<queue.length;i++){
      const child=queue[i]
      for(const p of edges.get(child)||[]){
        if(p===start)fail('Filiation circulaire. Vérifiez les parents du lot.')
        if(!levels.has(p)){levels.set(p,levels.get(child)+1);queue.push(p)}
      }
    }
    levels.delete(start)
    return levels
  }
  const ancestors=ctx=>[...tree(graph(ctx),ctx.lot.id).keys()]

  function history(entry){
    const {rows}=entry
    const result=[]
    let next
    for(let i=rows.length-1;i>=0;i--){
      const r=rows[i],d=r.data
      if(d.type!=='designation')continue
      const period=d.to?'du '+d.from+' au '+d.to:
        !next?'depuis le '+d.from:next.from>d.from?'du '+d.from+' au '+dayBefore(next.from):
          'à partir du '+d.from+' · version remplacée'
      result.push({...d,period,id:r.id,actor:r.actor,at:r.at})
      if(!d.to)next=d
    }
    return result
  }
  function search(ctx,query={}){
    const section=fold(query.section),parcel=fold(query.parcel),jurisdiction=fold(query.jurisdiction)
    const cadastral=section||parcel||jurisdiction
    if(cadastral&&!(section&&parcel&&jurisdiction))
      fail('Renseignez ensemble le ressort de référence, la section et la parcelle.')
    const term=nearby(query.text)
    if(!term&&!cadastral)fail('Saisissez un numéro, un lotissement ou une référence cadastrale.')
    const out=[]
    for(const entry of index(ctx)){
      const {lot,project,rows}=entry
      const links=byType(rows,'parcel').map(r=>r.data).filter(d=>
        !cadastral||eq(d.jurisdiction,jurisdiction)&&eq(d.section,section)&&eq(d.parcel,parcel))
      if(cadastral&&!links.length)continue
      const all=history(entry)
      const current=active(rows)?.data
      const matches=(...attrs)=>!term||attrs.some(v=>nearby(v).includes(term))
      const hit=matches(lot.number,lot.idufci,lot.cadastralRef,project?.name,project?.city,
        project?.village,project?.reference,project?.planVersion)
      const versions=hit?all:all.filter(d=>matches(d.number,d.plan,d.approval,d.version,d.locality,d.program))
      if(hit||versions.length||claims(entry).some(value=>matches(value)))
        out.push({lotId:lot.id,label:label(lot,project),approval:current?.approval||'Non renseignée',
          reference:project?.reference||'',versions,links})
    }
    return out
  }

  function claims(entry){
    const ids=new Map()
    const keep=value=>{if(value&&!ids.has(idKey(value)))ids.set(idKey(value),value)}
    for(const {data} of entry.rows){
      keep(data.catalogId)
      if(data.type==='idufci')keep(data.value)
    }
    keep(entry.lot.idufci)
    return [...ids.values()]
  }
  // Un arbitrage ne vaut que pour les versions comparées. L'état est recalculé
  // côté serveur et le motif ne peut ni modifier un identifiant ni fusionner les lots.
  function stamp(entry){
    const {lot,project,rows}=entry
    return JSON.stringify([lot.id,lot.developmentId,project?.name,project?.city,project?.village,project?.regime,
      project?.planRevision,project?.planVersion,lot.phaseCode,lot.blockCode,lot.number,lot.idufci,lot.cadastralRef,lot.area,
      rows.findLast(r=>r.data.type==='designation'||r.data.type==='idufci')?.id||0])
  }
  function resolution(entry,issue,token){
    return entry.rows.findLast(r=>r.data.type==='resolution'&&r.data.issue===issue&&r.data.stamp===token)?.data
  }
  function effectiveId(entry){
    const values=claims(entry)
    if(values.length<=1)return values[0]||''
    const selected=resolution(entry,'idufci',stamp(entry))?.selected
    return values.includes(selected)?selected:''
  }
  function current(ctx){
    const entry={lot:ctx.lot,project:ctx.project,rows:local(ctx)}
    const data=type=>byType(entry.rows,type).map(r=>r.data)
    return {designation:active(entry.rows)?.data||null,parcels:data('parcel'),titles:data('title'),
      idufci:effectiveId(entry),claims:claims(entry)}
  }
  function similar(a,b){
    const p=a.project,q=b.project
    if(a.lot.developmentId!==b.lot.developmentId&&
       (!p?.name||plain(p.name)!==plain(q?.name)||plain(p.city)!==plain(q?.city)))return false
    const possible=(a,b)=>!a||!b||nearby(a)===nearby(b)
    const left=active(a.rows)?.data,right=active(b.rows)?.data
    const designations=(lot,d)=>[{number:lot.number,phase:lot.phaseCode,block:lot.blockCode},...(d?[d]:[])]
    return designations(a.lot,left).some(x=>designations(b.lot,right).some(y=>
      x.number&&nearby(x.number)===nearby(y.number)&&possible(x.phase,y.phase)&&possible(x.block,y.block)))
  }
  function keys(entry){
    return unique([entry.lot.number,active(entry.rows)?.data.number].filter(Boolean).map(v=>'lot:'+nearby(v))
      .concat(claims(entry).map(v=>'idufci:'+idKey(v))))
  }
  function makeLookup(ctx){
    const entries=index(ctx),byId=new Map(),byKey=new Map()
    for(const entry of entries){
      byId.set(entry.lot.id,entry)
      for(const key of keys(entry)){
        if(!byKey.has(key))byKey.set(key,[])
        byKey.get(key).push(entry)
      }
    }
    return {byId,byKey,tracked:new Set((ctx.records||[]).map(r=>r.lotId))}
  }
  function implicated(ctx){
    const {tracked}=once(ctx,'lookup',makeLookup)
    return anomalies(ctx).some(a=>a.otherId&&tracked.has(a.otherId))
  }
  function anomalies(ctx){
    const {byId,byKey}=once(ctx,'lookup',makeLookup)
    const entry=byId.get(ctx.lot.id)
    const entries=unique(keys(entry).flatMap(k=>byKey.get(k)||[]))
    const values=claims(entry),selected=effectiveId(entry),token=stamp(entry)
    const issues=[]
    const authors=e=>e.rows.filter(r=>['designation','idufci'].includes(r.data.type)).map(r=>r.userId)
    if(values.length>1&&!selected)
      issues.push({issue:'idufci',stamp:token,values,authors:authors(entry),message:'IDUFCI contesté. Plusieurs identifiants sont déclarés pour cette emprise.'})
    for(const other of entries){
      if(other.lot.id===entry.lot.id)continue
      const otherId=other.lot.id
      if(selected){
        const preferred=effectiveId(other)
        const others=preferred?[preferred]:claims(other)
        if(others.some(v=>idKey(v)===idKey(selected)))issues.push({otherId,
          message:'IDUFCI également revendiqué sur le lot #'+otherId+'. Clarifiez les identifiants des deux dossiers.'})
      }
      if(other.lot.status==='Inactif'||!similar(entry,other))continue
      const pair=token+'|'+stamp(other)
      if(!resolution(entry,'names',pair))issues.push({issue:'names',stamp:pair,otherId,
        authors:[...authors(entry),...authors(other)],message:'Homonymie possible avec '+label(other.lot,other.project)+'. Comparer les plans.'})
    }
    return issues
  }
  function blockers(ctx){
    const {project:p,lot:l}=ctx
    const d=current(ctx).designation
    const messages=[]
    if(!p?.city||!p?.name||!['Urbain','Rural'].includes(p.regime))messages.push('Localité, lotissement ou régime foncier à préciser.')
    if(!d)messages.push('Désignation actuelle manquante. Renseignez le plan, sa version et la référence du lot.')
    else{
      if(!d.plan||!d.version||!d.source||!d.number)messages.push('Références du plan ou source à compléter.')
      if(p?.regime==='Urbain'&&!d.approval)messages.push('Référence de l’approbation du plan manquante.')
      if(!p?.planVersion||!eq(p.planVersion,d.version))messages.push('La version du plan ne correspond pas au lotissement.')
      if(!eq(l.number,d.number)||!eq(l.phaseCode,d.phase)||!eq(l.blockCode,d.block))
        messages.push('Lot, tranche ou îlot différent de la fiche commerciale.')
      if(d.blockMode==='unknown'||d.blockMode==='numbered'&&!d.block||d.blockMode==='absent'&&!d.blockProof)
        messages.push('Îlot inconnu. Précisez le numéro ou justifiez son absence sur le plan.')
      if(d.program&&(!eq(d.program,p?.name)||!eq(d.locality,address(p))||d.developmentId!==l.developmentId))
        messages.push('Lotissement ou localité modifiés. Reprenez les références.')
    }
    return unique([...messages,...anomalies(ctx).map(a=>a.message)])
  }

  function validate(input,ctx){
    if(!input||typeof input!=='object'||Array.isArray(input)||!Object.hasOwn(input,'type')||
       typeof input.type!=='string'||!Object.hasOwn(typeNames,input.type))fail('Type de référence inconnu.')
    const {type}=input
    const rows=local(ctx)
    function allow(...fields){
      const accepted=new Set(['type','source',...fields])
      if(Object.keys(input).some(k=>!accepted.has(k)))fail('Champ non prévu pour ce type de référence.')
    }
    function txt(k,label,max=120,optional=false){
      const raw=input[k]
      if(optional&&raw===undefined)return ''
      if(typeof raw!=='string'||raw.length>max||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(raw))
        fail(label+' · texte attendu, '+max+' caractères maximum.')
      const value=raw.trim()
      if(!value&&!optional)fail(label+' obligatoire.')
      return value
    }
    function date(k,required=true){
      const v=input[k]
      if(!required&&(v===undefined||v===''))return ''
      if(!dateOK(v)||v>ctx.today)fail('Date invalide ou future.')
      return v
    }
    const source=txt('source','Source ou justificatif',200)
    const output={type,source}
    // La fiche commerciale reste modifiable. Conserver l'identifiant connu au
    // moment de chaque déclaration pour qu'un effacement ne lève pas l'écart.
    if(ctx.lot.idufci&&['designation','idufci'].includes(type))output.catalogId=ctx.lot.idufci
    const number=()=>txt('number','Numéro',80)
    const jurisdiction=()=>txt('jurisdiction','Ressort de référence')
    if(type==='designation'){
      allow('plan','version','phase','blockMode','block','number','approval','from','to','blockProof')
      const blockMode=input.blockMode
      if(!['numbered','absent','unknown'].includes(blockMode))fail('Précisez la situation de l’îlot.')
      const block=txt('block','Numéro d’îlot',80,blockMode!=='numbered')
      const blockProof=txt('blockProof','Justification de l’absence d’îlot sur le plan',200,blockMode!=='absent')
      if(block&&blockMode!=='numbered'||blockProof&&blockMode!=='absent')fail('Numéro ou justification incompatible avec le statut de l’îlot.')
      const from=date('from'),to=date('to',false)
      if(to&&(to<from||to>=ctx.today))fail('Pour une ancienne désignation, la fin doit être incluse entre le début et hier.')
      const last=active(rows)
      if(!to&&last&&last.data.from>from)fail('Date antérieure à la désignation actuelle. Précisez la fin de la période historique.')
      const p=ctx.project
      if(!p||p.id!==ctx.lot.developmentId)fail('Lotissement introuvable.')
      Object.assign(output,{
        plan:txt('plan','Référence du plan'),version:txt('version','Version',80),
        approval:txt('approval','Référence de l’approbation',120,true),phase:txt('phase','Tranche',80,true),
        blockMode,block,blockProof,number:number(),from,to,
        developmentId:p.id,program:p.name||'',locality:address(p)
      })
      if((to?byType(rows,'designation'):[last]).some(r=>r&&Object.keys(output).every(k=>r.data[k]===output[k])))
        fail('Cette désignation est déjà enregistrée.')
    }else if(type==='parcel'){
      allow('section','parcel','jurisdiction','justification')
      Object.assign(output,{section:txt('section','Section',60),parcel:txt('parcel','Parcelle',80),
        jurisdiction:jurisdiction(),justification:txt('justification','Motif du rattachement',240)})
      if(byType(rows,'parcel').some(r=>['section','parcel','jurisdiction'].every(k=>eq(r.data[k],output[k]))))
        fail('Cette parcelle est déjà rattachée au lot dans ce ressort.')
    }else if(type==='title'){
      allow('level','number','jurisdiction')
      if(!['mother','individual'].includes(input.level))fail('Précisez la portée du titre.')
      Object.assign(output,{level:input.level,number:number(),jurisdiction:jurisdiction()})
      for(const {data:d} of byType(rows,'title')){
        if(!eq(d.number,output.number)||!eq(d.jurisdiction,output.jurisdiction))continue
        if(d.level!==output.level)fail('Un titre mère ne tient pas lieu de titre individuel dans le même ressort.')
        if(eq(d.source,source))fail('Cette référence de titre est déjà enregistrée.')
      }
    }else if(type==='idufci'){
      allow('value')
      output.value=txt('value','IDUFCI',100)
      if(byType(rows,'idufci').some(r=>eq(r.data.source,source)&&eq(r.data.value,output.value)))
        fail('Cette déclaration est déjà enregistrée.')
    }else if(type==='lineage'){
      allow('operation','parents','date')
      const {operation,parents:ids}=input
      if(!['division','merge'].includes(operation)||!Array.isArray(ids)||ids.length>20||
        (operation==='division'?ids.length!==1:ids.length<2))fail('Indiquez un parent pour une division ou deux à vingt parents pour une fusion.')
      if(!ids.every(validId)||unique(ids).length!==ids.length)fail('Identifiants des parents invalides ou répétés.')
      const edges=graph(ctx)
      const lots=new Set(ctx.lots.map(l=>l.id))
      for(const id of ids){
        if(!lots.has(id))fail('Parent introuvable dans cette agence.')
        if(id===ctx.lot.id||tree(edges,id).has(ctx.lot.id))fail('Cette filiation formerait une boucle.')
      }
      const existing=[...(edges.get(ctx.lot.id)||[])]
      if(existing.some(id=>!ids.includes(id))||byType(rows,'lineage').length)
        fail('La filiation déjà enregistrée doit être conservée.')
      Object.assign(output,{operation,parents:[...ids],date:date('date')})
    }else{
      allow('issue','stamp','reason','selected','otherId')
      if(!privileged(ctx))fail('Examen réservé à la direction.')
      const issue=anomalies(ctx).find(a=>a.issue&&a.issue===input.issue&&a.stamp===input.stamp&&a.otherId===input.otherId)
      if(!issue)fail('Anomalie absente ou modifiée. Rechargez le dossier.')
      if(issue.authors.includes(ctx.user.id))fail('Un responsable distinct des déclarants doit examiner cet écart.')
      const reason=txt('reason','Motif circonstancié',300)
      if(reason.length<8)fail('Détaillez le motif de la décision.')
      Object.assign(output,{issue:issue.issue,stamp:issue.stamp,reason})
      if(issue.issue==='idufci'){
        if(!issue.values.includes(input.selected))fail('Choisissez un IDUFCI parmi les déclarations conservées.')
        output.selected=input.selected
      }else{
        if(input.selected!==undefined)fail('Cette revue est limitée aux désignations comparées.')
        output.otherId=issue.otherId
      }
    }
    return output
  }

  function render(ctx){
    const {lot,project={},esc}=ctx
    const root=document.createElement('div')
    root.className='geo-refs'
    ctx.root.replaceChildren(root)
    const e=v=>esc(String(v??''))
    const rows=local(ctx),state=current(ctx),d=state.designation
    const btn=(name,caption,primary=false)=>'<button type="button" data-'+name+(primary?' class="primary"':'')+'>'+e(caption)+'</button>'
    const field=(key,name,value='',max=120,required=true)=>'<label>'+name+'<input type="text" name="'+key+'" maxlength="'+max+'" value="'+e(value)+'"'+(required?' required':'')+'></label>'
    const date=(name,text,value='',required=true)=>'<label>'+text+'<input type="date" max="'+ctx.today+'" name="'+name+'" value="'+e(value)+'"'+(required?' required':'')+'></label>'
    const select=(name,title,options,val)=>'<label>'+title+'<select required name="'+name+'">'+options.map(([key,text])=>
      '<option value="'+e(key)+'"'+(key===val?' selected':'')+'>'+e(text)+'</option>').join('')+'</select></label>'
    const form=(type,content,caption,extra='')=>'<form data-ref="'+type+'" '+extra+'><div class="geo-grid">'+content+
      field('source','Source ou pièce justificative','',200)+'</div>'+btn('commit',caption,true)+'</form>'
    const part=(type,title,content,caption,open=false)=>ctx.writable?
      '<details class="geo-card"'+(open?' open':'')+'><summary><strong>'+title+'</strong></summary>'+form(type,content,caption)+'</details>':''
    const identity=(o)=>[o.program,o.locality,'Plan '+o.plan,'Version '+o.version,'Approbation '+(o.approval||'non renseignée'),
      o.phase?'Tranche '+o.phase:'',blockText(o),'Lot '+o.number].filter(Boolean).join(' · ')
    const follow=(id,caption)=>'<button type="button" data-follow="'+Number(id)+'">'+e(caption)+'</button>'
    const evidence=field('jurisdiction','Ressort de référence')
    const info=rows.filter(r=>r.data.type!=='designation').slice().reverse().map(r=>{
      const v=r.data
      let text=''
      switch(v.type){
        case 'title':text=(v.level==='mother'?'Titre mère':'Titre individuel')+' '+v.number+' · '+v.jurisdiction;break
        case 'parcel':text=[v.jurisdiction,'section '+v.section,'parcelle '+v.parcel,v.justification].join(' · ');break
        case 'lineage':text=(v.operation==='merge'?'Fusion':'Division')+' du '+v.date+' · '+v.parents.map(id=>'#'+id).join(', ');break
        case 'idufci':text=v.value;break
        case 'resolution':text=(v.issue==='names'?'Lot distinct de #'+v.otherId:'IDUFCI retenu '+v.selected)+' · '+v.reason
      }
      return '<p><strong>'+e(typeNames[v.type])+'</strong> · '+e(text)+'<br><small>'+e([v.source,r.actor,r.at].join(' · '))+'</small></p>'
    }).join('')
    const treeCards=[]
    const lotsById=new Map(ctx.lots.map(l=>[l.id,l]))
    const developments=new Map(ctx.developments.map(p=>[p.id,p]))
    const edges=graph(ctx)
    const lineage=(child,depth)=>{
      const ids=edges.get(child)
      if(!ids?.size)return
      treeCards.push('<div><p>'+e(depth===0?'Parents du lot actuel':'Parents du lot #'+child+' · génération '+(depth+1))+
        '</p><div class="geo-row">'+[...ids].map(id=>{
          const l=lotsById.get(id)
          return l?follow(id,label(l,developments.get(l.developmentId))):'Lot absent #'+e(id)
        }).join('')+'</div></div>')
    }
    try{
      lineage(lot.id,0)
      for(const [id,level] of tree(edges,lot.id))lineage(id,level)
    }catch(err){treeCards.push('<p class="geo-error">'+e(err.message)+'</p>')}
    const issues=anomalies(ctx)
    const notes=blockers(ctx)
    const review=issues.map((item,i)=>{
      if(!item.issue)return ''
      const permitted=ctx.writable&&privileged(ctx)&&!item.authors.includes(ctx.user.id)
      const detail=item.issue==='names'?follow(item.otherId,'Consulter le lot #'+item.otherId):''
      return '<details class="geo-card"><summary>'+e(item.message)+'</summary>'+detail+
        (permitted?form('resolution',
          (item.issue==='idufci'?select('selected','IDUFCI retenu',[['','Choisir'],...item.values.map(v=>[v,v])]):
            '<p>Confirmez que les deux lots sont distincts uniquement après comparaison des plans et des preuves.</p>')+
          field('reason','Motif de la décision','',300),item.issue==='idufci'?'Retenir cet identifiant':'Confirmer deux lots distincts','data-review="'+i+'"'):
          '<p>Examen par un responsable distinct des déclarants requis.</p>')+'</details>'
    }).join('')
    const defaults=d||{number:lot.number,phase:lot.phaseCode,block:lot.blockCode,
      blockMode:lot.blockCode?'numbered':'unknown',plan:project.reference,version:project.planVersion}
    const inspector='<section class="geo-card"><h3>Rechercher une désignation</h3>'+
      '<form data-search><div class="geo-grid">'+field('text','N° actuel ou ancien, plan, lotissement, IDUFCI','',120,false)+'</div>'+
      '<details><summary>Recherche cadastrale par ressort</summary><div class="geo-grid">'+
        field('jurisdiction','Ressort','',120,false)+field('section','Section','',60,false)+field('parcel','Parcelle','',80,false)+
      '</div></details><div class="geo-row">'+btn('find','Rechercher',true)+btn('clear','Effacer')+'</div></form>'+
      '<div data-results aria-live="polite"></div></section>'
    const versions=history({rows}).map(v=>'<p><strong>'+e(identity(v))+'</strong><br>'+e(v.period)+
      '<br><small>'+e([v.blockProof,v.source,v.actor,v.at].filter(Boolean).join(' · '))+'</small></p>').join('')
    const related=ctx.developments.filter(p=>p.id!==project.id&&plain(p.name)===plain(project.name))
    const sameNames=related.length?'<p class="geo-note">Autres programmes de même nom. Vérifiez les localités et les approbations.</p>'+
      [project,...related].map(p=>{
        const linked=ctx.lots.filter(l=>l.developmentId===p.id)
        const approvals=unique(linked.map(l=>active(local({...ctx,lot:l}))?.data.approval).filter(Boolean))
        return '<p>'+e([p.name,address(p),'#'+p.id,'Approbation '+(approvals.join(', ')||'non renseignée')].join(' · '))+'</p>'
      }).join(''):''
    const titleSummary=level=>state.titles.filter(t=>t.level===level).map(t=>t.number+' ('+t.jurisdiction+')').join(', ')||'Non renseigné'
    root.innerHTML='<section class="geo-card"><h3>Références du lot</h3><p>'+e(d?identity(d):label(lot,project))+'</p>'+
      (notes.length?'<ul class="geo-error">'+notes.map(m=>'<li>'+e(m)+'</li>').join('')+'</ul>':'<p class="geo-note">Aucun écart détecté sur les références déclarées. Les droits restent à vérifier.</p>')+
      sameNames+'<p>IDUFCI retenu · '+e(state.idufci||(state.claims.length?'À examiner':'Non renseigné'))+'</p>'+
      (state.claims.length>1?'<p>Déclarations conservées · '+e(state.claims.join(', '))+'</p>':'')+
      '<p>Titre mère · '+e(titleSummary('mother'))+'<br>Titre individuel · '+e(titleSummary('individual'))+'</p></section>'+
      review+inspector+
      part('designation','Consigner une désignation du plan',
        field('plan','Référence du plan',defaults.plan)+field('version','Version',defaults.version,80)+
        field('approval','Référence d’approbation du plan',defaults.approval,120,false)+
        field('phase','Tranche si prévue',defaults.phase,80,false)+
        select('blockMode','Situation de l’îlot',[['numbered','Numéroté'],['absent','Absence prévue au plan'],['unknown','Inconnu']],defaults.blockMode)+
        field('block','Numéro d’îlot',defaults.block,80,false)+field('blockProof','Mention du plan justifiant l’absence',defaults.blockProof,200,false)+
        field('number','Numéro de lot',defaults.number,80)+date('from','Utilisé depuis le')+
        date('to','Utilisé jusqu’au (ancien numéro uniquement)','',false),'Enregistrer la désignation',!d)+
      '<details class="geo-card"><summary><strong>Historique des désignations</strong></summary>'+(versions||'<p>Aucune désignation enregistrée.</p>')+'</details>'+
      part('parcel','Relier une parcelle cadastrale',evidence+field('section','Section','',60)+field('parcel','N° de parcelle','',80)+
        field('justification','Motif du rattachement','',240),'Ajouter ce lien')+
      part('title','Consigner un titre',select('level','Portée',[['','À préciser'],['mother','Titre mère'],['individual','Titre individuel']])+
        field('number','Numéro du titre','',80)+evidence,'Consigner le titre')+
      part('idufci','Déclarer un IDUFCI',field('value','Identifiant communiqué','',100),'Ajouter la déclaration')+
      '<section class="geo-card"><h3>Filiation</h3>'+(treeCards.join('')||'<p>Aucun parent déclaré.</p>')+'</section>'+
      (byType(rows,'lineage').length?'':part('lineage','Documenter les lots parents',
        select('operation','Opération',[['division','Division'],['merge','Fusion']])+date('date','Date de l’opération')+
        '<label>Parents (plusieurs choix pour une fusion)<select name="parents" multiple required size="5">'+
        ctx.lots.filter(l=>l.id!==lot.id).map(l=>'<option value="'+Number(l.id)+'"'+(edges.get(lot.id)?.has(l.id)?' selected':'')+'>'+
        e(label(l,developments.get(l.developmentId)))+'</option>').join('')+'</select></label>','Enregistrer la filiation'))+
      '<section class="geo-card"><h3>Liens, déclarations et examens</h3>'+(info||'<p>Aucun lien complémentaire.</p>')+'</section>'

    const results=root.querySelector('[data-results]'),finder=root.querySelector('[data-search]')
    function lookup(){
      try{
        const matches=search(ctx,Object.fromEntries(new FormData(finder)))
        results.innerHTML='<p>'+matches.length+' dossier(s) · aucune sélection automatique</p>'
        let offset=0
        const more=document.createElement('button')
        more.type='button'
        more.textContent='Voir la suite'
        function page(){
          more.remove()
          results.insertAdjacentHTML('beforeend',matches.slice(offset,offset+25).map(m=>
            '<article class="geo-card">'+follow(m.lotId,m.label)+'<p>'+e(['Approbation '+m.approval,m.reference].filter(Boolean).join(' · '))+'</p>'+
            m.versions.map(v=>'<p>'+e(identity(v)+' · '+v.period)+'</p>').join('')+
            m.links.map(p=>'<p>'+e([p.jurisdiction,p.section,p.parcel,p.justification].join(' · '))+'</p>').join('')+'</article>').join(''))
          offset+=25
          if(offset<matches.length)results.append(more)
        }
        more.onclick=page
        page()
      }catch(err){results.textContent=err.message}
    }
    finder.onsubmit=event=>{event.preventDefault();lookup()}
    finder.querySelector('[data-find]').onclick=lookup
    finder.querySelector('[data-clear]').onclick=()=>{finder.reset();results.replaceChildren()}
    root.onclick=event=>{
      const button=event.target.closest('[data-follow]')
      if(button&&root.contains(button))ctx.select(Number(button.dataset.follow))
    }
    const designation=root.querySelector('[data-ref="designation"]')
    if(designation){
      const f=designation.elements
      let phase=f.phase.value
      const update=()=>{
        for(const [control,mode] of [[f.block,'numbered'],[f.blockProof,'absent']]){
          control.disabled=f.blockMode.value!==mode
          control.required=!control.disabled
          control.closest('label').hidden=control.disabled
          control.closest('label').style.display=control.disabled?'none':''
        }
      }
      f.blockMode.onchange=update
      f.phase.onchange=()=>{
        if(eq(f.phase.value,phase))return
        if((f.block.value||f.number.value||f.blockProof.value)&&
          !confirm('Changer de tranche effacera les références d’îlot et de lot de cette saisie. Continuer ?')){
          f.phase.value=phase
          return
        }
        phase=f.phase.value
        f.block.value=f.number.value=f.blockProof.value=''
        f.blockMode.value='unknown'
        update()
      }
      update()
    }
    for(const editor of root.querySelectorAll('[data-ref]')){
      editor.onsubmit=event=>event.preventDefault()
      const submit=editor.querySelector('[data-commit]')
      submit.onclick=async()=>{
        if(submit.disabled||!editor.reportValidity())return
        const formData=new FormData(editor)
        const data={type:editor.dataset.ref,...Object.fromEntries(formData)}
        if(data.type==='lineage')data.parents=formData.getAll('parents').map(Number)
        if(data.type==='resolution'){
          const item=issues[Number(editor.dataset.review)]
          data.issue=item.issue
          data.stamp=item.stamp
          if(item.otherId)data.otherId=item.otherId
        }
        submit.disabled=true
        try{
          validate(data,ctx)
          await ctx.save(data)
        }catch(err){ctx.notify(err.message)}
        finally{submit.disabled=false}
      }
    }
  }
  globalThis.georefs=Object.freeze({render,validate,current,search,parents,ancestors,blockers,anomalies,implicated})
})()
