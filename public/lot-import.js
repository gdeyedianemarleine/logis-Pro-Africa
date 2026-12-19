// EX242–244. Lecture locale uniquement. Aucun lot n'est écrit avant confirmation.
;(() => {
  const limit=200
  const bytesLimit=2*1024*1024
  const fail=message=>{throw Error(message)}
  const norm=v=>String(v??'').trim().normalize('NFKC').toUpperCase().replace(/\s+/g,' ')
  const label=v=>norm(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Z0-9]/g,'')
  const names={
    number:['N° de lot','N° lot','Numéro de lot','N°','Numéro','Lot','N lot'],
    area:['Surface','Surface (m²)','Superficie','Superficie (m²)'],
    price:['Prix','Prix FCFA','Prix de vente','Prix de vente (FCFA)','Prix F CFA'],
    blockCode:['Îlot','Code îlot','Bloc'],phaseCode:['Tranche','Phase'],
    usageType:['Affectation','Usage'],idufci:['IDUFCI communiqué'],cadastralRef:['Référence cadastrale'],
    reference:['Référence','Référence foncière'],status:['Statut'],developmentId:['ID lotissement'],project:['Lotissement']
  }
  const columns=new Map(Object.entries(names).flatMap(([key,list])=>[key,...list].map(n=>[label(n),key])))
  const usages=['Commercialisable','Espace vert','Équipement collectif','Compensation','Hors marché']
  const required=['number','area','price']
  const template=['blockCode','number','area','price','phaseCode','usageType','idufci','cadastralRef','reference'].map(k=>names[k][0]).join(';')
  function csv(source){
    const text=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
    const first=text.split('\n',1)[0]
    const sep=/^sep=([;,\t])$/i.exec(first)
    const delimiter=sep?.[1]||(first.includes(';')?';':first.includes('\t')?'\t':',')
    const rows=[]
    let line=sep?2:1,start=line,cell='',cells=[],quoted=false,closed=false
    for(let i=sep?first.length+1:0;i<=text.length;i++){
      const char=text[i]??'\n'
      if(quoted){
        if(char==='"'){
          if(text[i+1]==='"'){cell+='"';i++}
          else {quoted=false;closed=true}
        }else {cell+=char;if(char==='\n')line++}
      }else if(char===delimiter||char==='\n'){
        cells.push(cell.trim())
        if(cells.length>32) fail('Ligne '+start+' · trop de colonnes.')
        cell='';closed=false
        if(char==='\n'){
          if(cells.some(Boolean))rows.push({line:start,cells})
          if(rows.length>limit+1)fail('Ligne '+start+' · maximum de 200 lots par fichier.')
          cells=[];start=++line
        }
      }else if(closed){
        if(char.trim())fail('Ligne '+start+' · caractère inattendu après les guillemets.')
      }else if(char==='"'){
        if(cell.trim())fail('Ligne '+start+' · guillemets mal placés.')
        quoted=true;cell=''
      }else cell+=char
    }
    if(quoted)fail('Ligne '+start+' · guillemets non fermés.')
    return rows
  }

  // Lecture ciblée des seules parties XML nécessaires du classeur XLSX.
  // Aucune macro, formule, relation externe ou référence réseau n'est exécutée.
  async function xlsx(buffer,agency=false){
    const view=new DataView(buffer),u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true)
    const decode=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes)
    const files=new Map()
    let e=buffer.byteLength-22
    while(e>=0&&e>=buffer.byteLength-65557&&u32(e)!==0x06054b50)e--
    if(e<0||u32(e)!==0x06054b50||u16(e+10)>1000)fail('Classeur XLSX invalide ou trop volumineux.')
    let pos=u32(e+16)
    for(let i=0;i<u16(e+10);i++){
      if(u32(pos)!==0x02014b50)fail('Archive Excel invalide.')
      const len=u16(pos+28),name=decode(new Uint8Array(buffer,pos+46,len))
      if(agency&&/(?:vbaProject\.bin|^xl\/externalLinks\/)/i.test(name))fail('Macros ou liens externes interdits.')
      if(files.has(name))fail('Fichier Excel ambigu.')
      files.set(name,pos)
      pos+=46+len+u16(pos+30)+u16(pos+32)
    }
    async function xml(name){
      const p=files.get(name)
      if(p==null)fail('Partie Excel absente · '+name)
      const offset=u32(p+42),size=u32(p+24),method=u16(p+10)
      if(u32(offset)!==0x04034b50||size>4*1024*1024||u16(p+8)&1)fail('Feuille protégée, invalide ou trop volumineuse.')
      const start=offset+30+u16(offset+26)+u16(offset+28)
      const input=new Uint8Array(buffer,start,u32(p+20))
      let bytes=input
      if(method===8){
        const stream=new Blob([input]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
        bytes=new Uint8Array(size)
        let count=0
        for await(const chunk of stream){
          if(count+chunk.length>size)fail('Données Excel incohérentes.')
          bytes.set(chunk,count);count+=chunk.length
        }
        if(count!==size)fail('Feuille Excel tronquée.')
      }else if(method!==0||input.length!==size)fail('Compression Excel non prise en charge.')
      const raw=decode(bytes)
      if(/<!DOCTYPE|<!ENTITY/i.test(raw))fail('Déclaration XML non autorisée.')
      const doc=new DOMParser().parseFromString(raw,'application/xml')
      if(doc.querySelector('parsererror'))fail('Document XML invalide.')
      return doc
    }
    const book=await xml('xl/workbook.xml'),sheet=book.querySelector('sheets > sheet')
    if(!sheet||sheet.getAttribute('state')==='hidden'||sheet.getAttribute('state')==='veryHidden')fail('La première feuille doit être visible.')
    const rels=await xml('xl/_rels/workbook.xml.rels')
    const rel=[...rels.querySelectorAll('Relationship')].find(x=>x.getAttribute('Id')===sheet.getAttribute('r:id'))
    if(agency&&(!sheet.getAttribute('r:id')||rel?.getAttribute('TargetMode')==='External'))fail('Feuille externe ou sans identifiant.')
    let target=rel?.getAttribute('Target')||''
    target=target.startsWith('/')?target.slice(1):'xl/'+target
    if(!/^xl\/worksheets\/[\w.-]+\.xml$/.test(target))fail('La première feuille doit être une feuille de calcul.')
    const text=node=>[...node.querySelectorAll('t')].map(x=>x.textContent).join('')
    const strings=files.has('xl/sharedStrings.xml')?[...(await xml('xl/sharedStrings.xml')).querySelectorAll('si')].map(text):[]
    const doc=await xml(target),rows=[]
    for(const row of doc.querySelectorAll('sheetData > row')){
      if(agency&&['1','true'].includes(row.getAttribute('hidden')))fail('Affichez les lignes masquées avant import.')
      const line=Number(row.getAttribute('r'))||rows.length+1,cells=[]
      if(agency&&(!Number.isSafeInteger(line)||line<=0||line>1048576||line<=(rows.at(-1)?.line||0)))fail('Numéro de ligne invalide.')
      for(const cell of row.querySelectorAll('c')){
        const letters=/^[A-Z]+/.exec(cell.getAttribute('r'))?.[0]
        const index=letters?[...letters].reduce((i,c)=>26*i+c.charCodeAt(0)-64,0)-1:cells.length
        if(cell.querySelector('f'))fail('Ligne '+line+' · remplacez les formules par leurs valeurs.')
        const type=cell.getAttribute('t'),raw=cell.querySelector('v')?.textContent
        if(raw==null&&type!=='inlineStr')continue
        const value=type==='s'?strings[Number(raw)]:type==='inlineStr'?text(cell):raw
        if(value==null||type==='e'||index>=32||cells[index]!=null)fail('Ligne '+line+' · cellule Excel invalide.')
        cells[index]=value.trim()
      }
      if(cells.some(Boolean))rows.push({line,cells})
      if(agency&&rows.length>1001)fail('Maximum de 1 000 lignes par fichier.')
      if(!agency&&rows.length>limit+1)fail('Ligne '+line+' · maximum de 200 lots par fichier.')
    }
    return rows
  }
  async function read(file,agency=false){
    if(!file.size||file.size>bytesLimit)fail('Choisissez un fichier non vide de 2 Mo maximum.')
    const bytes=await file.arrayBuffer()
    if(/\.xlsx$/i.test(file.name)){
      try{return await xlsx(bytes,agency)}
      catch(e){
        if(e instanceof TypeError||e instanceof RangeError)fail('Classeur illisible. Enregistrez-le au format CSV UTF-8.')
        throw e
      }
    }
    if(!/\.(csv|tsv)$/i.test(file.name))fail('Formats acceptés · CSV, TSV et XLSX.')
    let source
    try{source=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
    catch{source=new TextDecoder('windows-1252').decode(bytes)}
    if(source.includes('\0'))fail('Réenregistrez le fichier au format CSV UTF-8.')
    return csv(source)
  }

  function preview(records,project,stock){
    if(!project)fail('Sélectionnez le lotissement cible.')
    if(records.length<2)fail('Le fichier doit contenir des en-têtes et au moins un lot.')
    if(records.length>limit+1)fail('Maximum de 200 lots par fichier.')
    const header=records[0],keys=Array.from(header.cells,h=>columns.get(label(h)))
    const unknown=keys.findIndex(k=>!k)
    if(unknown>=0)fail('Ligne '+header.line+' · colonne inconnue « '+(header.cells[unknown]||unknown+1)+' ». Utilisez le modèle.')
    if(new Set(keys).size!==keys.length)fail('Ligne '+header.line+' · colonne en double.')
    for(const k of required)if(!keys.includes(k))fail('Ligne '+header.line+' · colonne requise « '+names[k][0]+' ».')
    const current=stock.filter(l=>l.developmentId===project.id)
    const lotKey=r=>JSON.stringify([norm(r.blockCode),norm(r.number)])
    const lots=new Map(current.map(x=>[lotKey(x),'en stock']))
    const ids=new Map(stock.filter(x=>x.idufci).map(x=>[norm(x.idufci),'en stock']))
    let left=Math.round(logisLand.balance(project,current).residual*100)
    const entries=records.slice(1).map(({line,cells})=>{
      const errors=[],row={developmentId:project.id,status:'Disponible'}
      if(cells.length>keys.length&&cells.slice(keys.length).some(Boolean))errors.push('Valeur sans en-tête')
      for(const [i,k] of keys.entries()){
        const value=cells[i]?.trim()||''
        if(!value){
          if(required.includes(k))errors.push(names[k][0]+' obligatoire')
          continue
        }
        if(value.length>500){errors.push(names[k][0]+' trop long');continue}
        if(k==='area'||k==='price'){
          // Autoriser les séparateurs de milliers sans joindre deux valeurs saisies par erreur.
          const grouping=/^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[,.]\d{1,2})?$/.test(value)
          const decimal=value.replace(/[ \u00a0\u202f]/g,'').replace(',','.')
          const n=Number(decimal)
          if(!grouping||n>Number.MAX_SAFE_INTEGER||(k==='price'&&/\.[0-9]*[1-9]/.test(decimal))||
            (k==='area'?n<=0||!Number.isSafeInteger(Math.round(n*100)):!Number.isSafeInteger(n))){
            errors.push(k==='area'?'Surface positive attendue, deux décimales maximum':'Prix entier positif ou nul attendu')
          }else row[k]=n
        }else if(k==='usageType'){
          const usage=usages.find(x=>label(x)===label(value))
          if(usage)row[k]=usage
          else errors.push('Affectation inconnue')
        }else if(k==='developmentId'||k==='project'){
          if(norm(value)!==norm(k==='project'?project.name:project.id))errors.push('Lotissement différent de la destination')
        }else if(k==='status'){
          if(norm(value)!=='DISPONIBLE')errors.push('Seuls les lots disponibles peuvent être importés')
        }else row[k]=value
      }
      if(['Espace vert','Équipement collectif'].includes(row.usageType)&&row.price)errors.push('Prix nul obligatoire pour cet usage')
      for(const [map,key,title] of [[lots,row.number&&lotKey(row),'Lot de cet îlot'],[ids,norm(row.idufci),'IDUFCI']]){
        if(!key)continue
        if(map.has(key))errors.push(title+' déjà présent · '+map.get(key))
        else map.set(key,'ligne '+line)
      }
      if(row.area){
        left-=Math.round(row.area*100)
        if(left<0)errors.push('Emprise disponible dépassée')
      }
      return {line,row,errors}
    })
    const invalid=entries.filter(e=>e.errors.length).length
    const rows=invalid?[]:entries.map(e=>e.row)
    const payload=JSON.stringify({rows,batchId:'0'.repeat(36)})
    if(new TextEncoder().encode(payload).length>128*1024)fail('Import supérieur à 128 Ko. Répartissez les lots entre plusieurs fichiers.')
    return {entries,invalid,rows,remaining:left/100}
  }
  globalThis.logisLotImport=Object.freeze({csv,read,preview,template})

  if(typeof window==='undefined')return
  window.openLotImport=()=>{
    if(!state.developments.length)return toast('Créez un lotissement avant d’importer des lots.','error')
    const panel=modal('Importer des lots',`
      <div class="stack" data-lot-import style="overflow-wrap:anywhere;min-width:0">
        <label>Lotissement cible<select data-project><option value="">Choisir un lotissement…</option>
          ${state.developments.map(p=>`<option value="${p.id}">${esc(p.name)} · nº ${p.id}</option>`).join('')}</select></label>
        <label>Fichier CSV ou Excel<input style="width:100%;min-width:0" type="file" accept=".csv,.tsv,.xlsx" data-source></label>
        <small>200 lots et 2 Mo maximum. Seule la première feuille Excel est lue. Utilisez des cellules texte pour conserver les zéros initiaux. Numéro, surface en m² et prix en F CFA obligatoires.</small>
        <button class="btn" type="button" data-template>Télécharger le modèle CSV</button>
        <div role="status" data-summary>La prévisualisation est locale. Aucun lot ne sera créé sans confirmation.</div>
        <div data-view></div>
        <div data-pages style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <button type="button" class="btn" data-prev>Précédent</button><span data-counter></span>
          <button type="button" class="btn" data-next>Suivant</button>
          <button type="button" class="btn" data-error>Voir la première erreur</button>
        </div>
        <div role="alert" data-notice></div>
        <button class="btn primary" type="button" data-submit disabled>Confirmer l’import</button>
      </div>`,900)
    const box=panel.querySelector('[data-lot-import]')
    globalThis.geoFiles?.mount(box)
    const get=key=>box.querySelector('[data-'+key+']')
    let pending=false,request=0,result,batchId,page=0
    const pageSize=8
    get('template').onclick=()=>{
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob(['\uFEFF'+template+'\r\n'],{type:'text/csv;charset=utf-8'}))
      a.download='modele-lots.csv';a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),1000)
    }
    function draw(){
      const entries=result?.entries||[],pages=Math.ceil(entries.length/pageSize)
      get('pages').style.display=pages>1?'flex':'none'
      get('prev').disabled=!page
      get('next').disabled=page+1>=pages
      get('error').hidden=!result?.invalid
      get('counter').textContent='Page '+(page+1)+' sur '+pages
      get('submit').disabled=pending||!result?.rows.length
      get('submit').textContent=pending?'Import en cours…':result?.rows.length?'Créer '+result.rows.length+' lot(s) disponibles':'Confirmer l’import'
      get('view').innerHTML=entries.slice(page*pageSize,(page+1)*pageSize).map(({line,row,errors})=>{
        const details=[row.phaseCode,row.usageType,row.idufci,row.cadastralRef,row.reference].filter(Boolean)
        return `<article style="padding:10px 0;border-top:1px solid var(--line)">
          <strong>Ligne ${line} · Îlot ${esc(row.blockCode||'—')} · Lot ${esc(row.number||'—')}</strong>
          <div>${row.area?.toLocaleString('fr-FR')??'—'} m² · ${row.price?.toLocaleString('fr-FR')??'—'} F CFA</div>
          ${details.length?'<small>'+esc(details.join(' · '))+'</small>':''}
          ${errors.length?'<div role="alert"><b>À corriger</b> · '+esc(errors.join(' · '))+'</div>':''}</article>`
      }).join('')
    }
    async function load(){
      if(pending)return
      const ticket=++request,file=get('source').files[0],project=state.developments.find(x=>x.id===Number(get('project').value))
      result=null;page=0;batchId=null;get('notice').textContent='';draw()
      get('summary').textContent=!project?'Choisissez le lotissement cible.':!file?'Sélectionnez un fichier.':'Vérification en cours…'
      if(!project||!file)return
      try{
        const records=await read(file)
        if(request!==ticket||!box.isConnected)return
        result=preview(records,project,state.lots)
        const count=result.entries.length
        get('summary').textContent=result.invalid?
          count+' ligne(s) · '+result.invalid+' à corriger. Aucun lot créé. Corrigez puis rechargez le fichier.':
          count+' lot(s) prêts à créer. Surface restante après import · '+result.remaining.toLocaleString('fr-FR')+' m². La disponibilité ne vaut pas autorisation de vente.'
        draw()
      }catch(e){
        if(request!==ticket)return
        get('summary').textContent='Import suspendu.'
        get('notice').textContent=e.message
      }
    }
    get('prev').onclick=()=>{page--;draw()}
    get('next').onclick=()=>{page++;draw()}
    get('error').onclick=()=>{page=Math.floor(result.entries.findIndex(x=>x.errors.length)/pageSize);draw()}
    get('source').onchange=get('project').onchange=load
    get('submit').onclick=async()=>{
      if(pending||!result?.rows.length)return
      pending=true;get('source').disabled=get('project').disabled=true;get('notice').textContent='';draw()
      try{
        batchId??=crypto.randomUUID()
        const response=await write('lots/import','POST',{rows:result.rows,batchId})
        if(response?.count!==result.rows.length)throw Error('Confirmation du serveur incomplète. Relancez le même import.')
        result=null
        if(box.isConnected)closeModal()
        toast(response.count+' lot(s) importés.')
      }catch(e){
        get('notice').textContent=e.message.replace(/^Ligne (\d+) · /, (prefix,index)=>{
          const source=result?.entries[Number(index)-2]
          return source?'Ligne '+source.line+' · ':prefix
        })
      }finally{
        pending=false;get('source').disabled=get('project').disabled=false;draw()
      }
    }
    draw()
  }
})()
