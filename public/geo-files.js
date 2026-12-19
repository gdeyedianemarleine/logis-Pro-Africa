// geoFiles sert les pièces de dossier et les imports, geofiles le registre des contrôles fonciers.
// Les deux API gardent leurs formats de validation et de restitution distincts.
// Préqualification locale. Aucun contenu entrant ne devient du HTML, un script ou une requête.
;(()=>{
  const check=(yes,msg='Fichier invalide ou format non pris en charge.')=>{if(!yes)throw Error(msg)}
  const lower=s=>s.trim().toLowerCase()
  const decode=b=>new TextDecoder('utf-8',{fatal:true}).decode(b)
  function survey(rows){
    const headers=rows[0].cells.map(lower)
    const idx=key=>headers.indexOf(key)
    check(['borne','rang','x','y','crs'].every(k=>idx(k)>=0)&&new Set(headers).size===headers.length,'Colonnes requises · borne, rang, x, y, crs.')
    const groups=new Map()
    for(const {line,cells} of rows.slice(1)){
      const get=k=>cells[idx(k)]||''
      const prefix='Ligne '+line+' · '
      const name=JSON.stringify(['id_source','releve','anneau'].map(get))
      const p={borne:get('borne'),rang:Number(get('rang')),crs:get('crs')}
      check(p.borne&&p.crs&&Number.isSafeInteger(p.rang)&&p.rang>0,prefix+'Borne, rang ou projection invalide.')
      for(const axis of ['x','y']){
        const value=get(axis).replace(',','.')
        check(/^-?\d+(\.\d+)?$/.test(value)&&Number.isFinite(+value),prefix+'Coordonnée invalide.')
        p[axis]=+value
      }
      if(!groups.has(name))groups.set(name,[])
      const group=groups.get(name)
      check(!group.some(x=>x.rang===p.rang||x.borne===p.borne||x.crs!==p.crs),prefix+'Doublon ou projections différentes.')
      group.push(p)
    }
    check(groups.size,'Aucun point.')
    return Array.from(groups,([name,points])=>({groupe:JSON.parse(name),points:points.sort((a,b)=>a.rang-b.rang)}))
  }
  function shape(names,prj){
    const bases=names.map(lower).filter(n=>n.endsWith('.shp')).map(n=>n.slice(0,-4))
    check(bases.length===1,'Un seul paquet .shp à la fois.')
    for(const ext of ['shp','dbf','shx'])check(names.map(lower).filter(n=>n===bases[0]+'.'+ext).length===1,'Composant absent ou ambigu · '+ext)
    const entries=names.map(lower).filter(n=>n===bases[0]+'.prj')
    const code=entries.length===1&&/^\s*(?:GEOGCS|PROJCS|GEOGCRS|PROJCRS)\s*\[/i.test(prj)&&prj.match(/(?:AUTHORITY|ID)\s*\[\s*"EPSG"\s*,\s*"?(4326|32629|32630)"?\s*\]\s*\]\s*$/i)?.[1]
    return {nom:bases[0],projection:code?'EPSG:'+code:'Indéterminée',statut:code?'Déclaration à confirmer sur le plan':'En attente de qualification'}
  }
  // Lecture locale ciblée. Aucun chemin n’est écrit sur disque. On n’extrait que le PRJ.
  async function packedShape(buffer){
    check(buffer.byteLength<=16*1024*1024,'Archive trop volumineuse.')
    const v=new DataView(buffer),u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true)
    let end=buffer.byteLength-22
    while(end>=0&&end>=buffer.byteLength-65557&&u32(end)!==0x06054b50)end--
    check(end>=0&&u32(end)===0x06054b50&&u16(end+10)<=32&&end+22+u16(end+20)===v.byteLength,'Archive ZIP invalide ou excédant 32 entrées.')
    let pos=u32(end+16),prj=''
    const names=[],paths=new Set()
    for(let i=0;i<u16(end+10);i++){
      check(u32(pos)===0x02014b50&&!(u16(pos+8)&1),'Fichier ZIP protégé ou non conforme.')
      const len=u16(pos+28),full=decode(new Uint8Array(buffer,pos+46,len))
      check(!full.startsWith('/')&&!full.includes('\\')&&!full.includes('\0')&&!full.split('/').includes('..'),'Chemin ZIP non admis.')
      const name=lower(full.split('/').pop())
      if(/\.(shp|dbf|shx|prj)$/.test(name)){
        check(!names.includes(name),'Plusieurs fichiers de même nom.')
        names.push(name)
        paths.add(full.slice(0,full.lastIndexOf('/')+1))
        const local=u32(pos+42),size=u32(pos+24),method=u16(pos+10),compressed=u32(pos+20)
        check(u32(local)===0x04034b50&&u16(local+8)===method&&[0,8].includes(method)&&
          decode(new Uint8Array(buffer,local+30,u16(local+26)))===full,'Entrée ZIP non conforme.')
        const start=local+30+u16(local+26)+u16(local+28)
        check(start+compressed<=u32(end+16)&&size<=64*1024*1024,'Composant ZIP trop volumineux ou tronqué.')
        if(name.endsWith('.prj')){
          check(size<=65536,'Projection de plus de 64 Ko.')
          let stream=new Blob([new Uint8Array(buffer,start,compressed)]).stream()
          if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
          const bytes=new Uint8Array(size)
          let offset=0
          for await(const chunk of stream){
            check(offset+chunk.length<=size)
            bytes.set(chunk,offset);offset+=chunk.length
          }
          check(offset===size)
          prj=decode(bytes)
        }
      }
      pos+=46+len+u16(pos+30)+u16(pos+32)
    }
    check(pos===end&&paths.size===1,'Les composants du plan doivent partager un même répertoire.')
    return shape(names,prj)
  }
  // Lecture limitée aux tables système et gpkg_contents, jamais de requête SQL sur le fichier importé.
  function layers(bytes,allowed){
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
    check(decode(bytes.slice(0,16))==='SQLite format 3\0'&&view.getUint32(68)===0x47504b47&&view.getUint32(56)===1,'GeoPackage UTF-8 requis.')
    const size=view.getUint16(16)||0
    const page=size===1?65536:size
    check(page>=512&&!(page&(page-1))&&bytes.length%page===0)
    const visited=new Set()
    function table(n,depth=0){
      check(n>0&&n<=bytes.length/page&&!visited.has(n)&&depth<12&&visited.size<128)
      visited.add(n)
      const start=(n-1)*page,end=start+page,base=start+(n===1?100:0),type=bytes[base]
      check(type===5||type===13)
      const count=view.getUint16(base+3),offset=base+(type===5?12:8)
      check(offset+count*2<=end&&count<=1000)
      const rows=[]
      for(let i=0;i<count;i++){
        let pos=start+view.getUint16(offset+i*2)
        check(pos>=offset+count*2&&pos<end)
        if(type===5){rows.push(...table(view.getUint32(pos),depth+1));continue}
        function int(){
          let v=0
          for(let k=0;k<5;k++){check(pos<end);const b=bytes[pos++];v=v*128+(b&127);if(b<128)return v}
          throw Error('Entier SQLite non pris en charge.')
        }
        const length=int();int()
        const stop=pos+length,header=pos+int()
        check(stop<=end&&header<=stop&&pos<=header,'Métadonnées SQLite trop volumineuses.')
        const types=[]
        while(pos<header)types.push(int())
        check(pos===header)
        rows.push(types.map(t=>{
          const len=t>=12?Math.floor((t-12)/2):[0,1,2,3,4,6,8,8,0,0][t]
          const p=pos;pos+=len;check(pos<=stop)
          if(t>=13&&t%2)return decode(bytes.subarray(p,pos))
          if(t>=1&&t<=4)return bytes.subarray(p,pos).reduce((a,b)=>a*256+b,0)
          return null
        }))
      }
      if(type===5)rows.push(...table(view.getUint32(base+8),depth+1))
      return rows
    }
    const info=table(1).find(r=>r[0]==='table'&&r[1]==='gpkg_contents')
    check(info,'Catalogue gpkg_contents absent.')
    return table(info[3]).filter(r=>r[1]==='features'&&allowed.has(r[0])).map(r=>r[0])
  }
  function dxf(text){
    const lines=text.replace(/\r/g,'').split('\n'),out=[]
    let item=null,section='',sectionNext=false
    const sectioned=lines.some(x=>x.trim()==='SECTION')
    for(let i=0;i+1<lines.length;i+=2){
      const tag=lines[i].trim(),value=lines[i+1].trim()
      if(tag==='0'){
        if(item?.closed&&item.layer&&item.vertices>=3)out.push(item)
        sectionNext=value==='SECTION'
        if(value==='ENDSEC')section=''
        item=value==='LWPOLYLINE'&&(!sectioned||section==='ENTITIES')?{layer:'',closed:false,vertices:0,coordinates:[],arcs:false}:null
      }else if(sectionNext&&tag==='2'){section=value;sectionNext=false}
      else if(item){
        if(tag==='8')item.layer=value
        if(tag==='70')item.closed=Boolean(Number(value)&1)
        if(tag==='10'){item.vertices++;item.coordinates.push([value?Number(value):NaN])}
        if(tag==='20'&&item.vertices)item.coordinates.at(-1).push(value?Number(value):NaN)
        if(tag==='42'&&Number(value)!==0)item.arcs=true
      }
    }
    return out
  }
  function convertDxf(text){
    const polygons=[],rejected=[]
    for(const item of dxf(text)){
      try{
        check(!item.arcs,'Segment courbe à convertir dans le logiciel de DAO.')
        const points=item.coordinates
        if(points[0][0]!==points.at(-1)[0]||points[0][1]!==points.at(-1)[1])points.push(points[0])
        polygons.push({calque:item.layer,contour:surveyTools.validateRing(points,true)})
      }catch(error){rejected.push({calque:item.layer,motif:error.message})}
    }
    return {polygonesÀQualifier:polygons,rejets:rejected,référentiel:'Unités et projection à contrôler avant utilisation'}
  }
  function kml(text){
    check(!/<!DOCTYPE|<!ENTITY/i.test(text),'Déclarations externes interdites.')
    const xml=new DOMParser().parseFromString(text,'application/xml')
    check(xml.documentElement.localName==='kml'&&!xml.querySelector('parsererror'),'KML non valide.')
    const select=name=>Array.from(xml.getElementsByTagNameNS('*',name))
    const links=select('href').length
    for(const tag of ['NetworkLink','Link','Icon','description','href'])for(const node of select(tag))node.remove()
    return {liensIsolés:links,contours:select('Polygon').length,repères:select('Point').length}
  }
  function orphans(scans,rows){
    const keys=new Set(rows.filter(r=>r.caseType==='documentPacket'&&(r.stage!=='archived'||r.approvedBy)).flatMap(r=>(r.details.pages||'').split(' ').map(k=>Number(k.slice(0,-1)))))
    return scans.filter(s=>s.hasImages&&!keys.has(s.id)).map(s=>s.id)
  }
  async function verify(manifest,files){
    check(manifest?.format==='LPA-1'&&Array.isArray(manifest.pages)&&manifest.pages.length>0&&manifest.pages.length<=7)
    const results=[]
    check(new Set(files.map(f=>f.name)).size===files.length,'Noms de pièces ambigus.')
    for(const {name,sha256} of manifest.pages){
      check(/^\d+[RV]\.(png|jpeg|webp)$/.test(name)&&/^[0-9a-f]{64}$/.test(sha256)&&!results.some(r=>r.name===name))
      const file=files.find(f=>f.name===name)
      if(!file){results.push({name,état:'Absente'});continue}
      const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer())
      const sum=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
      results.push({name,état:sum===sha256?'Conforme':'Modifiée'})
    }
    for(const {name} of files)if(!/\.json$/i.test(name)&&!results.some(r=>r.name===name))results.push({name,état:'Hors manifeste'})
    return results
  }
  function save(blob,name){
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob);a.download=name;a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  function mount(box){
    const panel=document.createElement('details')
    panel.innerHTML='<summary>Contrôler un plan ou un dossier exporté</summary><div class="stack"><small>Lecture locale sans création de lots. Bornes CSV (borne, rang, x, y, crs), Shapefile ZIP ou composants décompressés, KML, DXF texte, GeoPackage ou manifeste JSON et images. 16 Mo maximum.</small><label>Fichiers à examiner<input type="file" multiple></label><div data-layers></div><pre style="white-space:pre-wrap;max-height:280px;overflow:auto" role="status"></pre><button type="button" class="btn" hidden>Télécharger le contrôle JSON</button></div>'
    box.prepend(panel)
    const field=panel.querySelector('input'),status=panel.querySelector('pre'),btn=panel.querySelector('button')
    const selector=panel.querySelector('[data-layers]')
    let run=0
    field.onchange=async()=>{
      const key=++run,files=Array.from(field.files),names=files.map(f=>lower(f.name))
      btn.hidden=true;status.textContent='';selector.replaceChildren()
      if(!files.length)return
      try{
        check(files.filter(f=>/\.(?:prj|json)$/i.test(f.name)).length<=1&&files.length<=16&&new Set(names).size===files.length&&files.reduce((a,f)=>a+f.size,0)<=16*1024*1024,'Fichiers trop volumineux, trop nombreux ou homonymes.')
        const find=ext=>files.find(f=>lower(f.name).endsWith('.'+ext))
        const first=files[0]
        let result
        if(find('json'))result=await verify(JSON.parse(await find('json').text()),files)
        else if(find('shp'))result=shape(names,await find('prj')?.text()||'')
        else if(files.length!==1)throw Error('Chargez un seul plan à la fois.')
        else if(find('zip'))result=await packedShape(await first.arrayBuffer())
        else if(find('csv'))result=survey(logisLotImport.csv(await first.text()))
        else if(find('gpkg'))result={couchesAdmissibles:layers(new Uint8Array(await first.arrayBuffer()),new Set(['lots','parcelles','bornes','ilots']))}
        else if(find('dxf'))result=convertDxf(await first.text())
        else if(find('kml'))result=kml(await first.text())
        else throw Error('Format non pris en charge.')
        if(run!==key)return
        const show=value=>{
          const json=JSON.stringify(value,null,2)
          status.textContent=json
          btn.hidden=!canExport()
          btn.onclick=()=>canExport()&&save(new Blob([json],{type:'application/json'}),'controle-sig.json')
        }
        if(result.couchesAdmissibles){
          selector.textContent='Couches admissibles à simuler'
          const fields=result.couchesAdmissibles.map(name=>{
            const label=document.createElement('label'),input=document.createElement('input')
            input.type='checkbox';input.value=name
            label.append(input,' '+name);selector.append(label)
            return input
          })
          selector.onchange=()=>show({couchesSélectionnées:fields.filter(i=>i.checked).map(i=>i.value)})
          selector.onchange()
        }else show(result)
      }catch(e){if(run===key)status.textContent=e.message}
    }
  }
  globalThis.geoFiles={mount,verify,save,shape,packedShape,layers,dxf,convertDxf,survey,kml,orphans}
})()

// Les octets restent sur le poste. Aucun résultat de simulation ne vaut visa.
;(function () {
  'use strict'
  function check(condition, message) {
    if (!condition) throw Error(message)
  }
  function string(value, max=160) {
    check(typeof value==='string' && value.trim() && value.length<=max &&
      !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value),'Texte vide, trop long ou contenant des caractères interdits.')
    return value.trim()
  }
  const natural = n => Number.isSafeInteger(n) && n>0
  function fileName(name) {
    check(string(name,220)===name && !/[\\/:]/.test(name) && !/^\.{1,2}$/.test(name),'Nom de pièce ambigu. Utilisez un nom simple.')
    return name
  }
  function filesOf(entries,allowEmpty=false) {
    check(Array.isArray(entries) && entries.length && entries.length<=100,'Sélectionnez entre 1 et 100 fichiers.')
    const seen=new Set()
    return entries.map(entry=>{
      const name=fileName(entry?.name)
      const key=name.normalize('NFC').toLowerCase()
      check(!seen.has(key),'Deux fichiers portent le même nom.')
      seen.add(key)
      check((natural(entry.size) || (allowEmpty && entry.size===0)) && typeof entry.sha256==='string' && /^[0-9a-f]{64}$/.test(entry.sha256),'Taille ou empreinte SHA-256 invalide.')
      return {name,size:entry.size,sha256:entry.sha256}
    })
  }
  function zoneOf(zone) {
    check(Array.isArray(zone) && zone.length===4 && zone.every(n=>Number.isFinite(n)&&n>=0&&n<=100) &&
      zone[2]>0 && zone[3]>0 && zone[0]+zone[2]<=100 && zone[1]+zone[3]<=100,'Zone hors page. Indiquez x, y, largeur et hauteur en pourcentage.')
    return [...zone]
  }
  function registry(records) {
    const byId=new Map()
    for (const {kind,data,id,actor,at} of records) {
      if(kind!=='files')continue
      if(data.action==='register')byId.set(id,{...data,id,actor,at,lotIds:[...data.lotIds],ocr:[]})
      const origin=byId.get(data.source)
      if(!origin)continue
      if(data.action==='link')origin.lotIds.push(...data.lotIds)
      if(data.action==='ocr')origin.ocr.push(data)
    }
    return [...byId.values()]
  }
  function validate(input,ctx) {
    check(input && typeof input==='object' && !Array.isArray(input),'Déclaration de pièces requise.')
    const {action,source,lotIds}=input
    const entries=registry(ctx.records)
    const original=entries.find(x=>x.id===source)
    if(action==='register'||action==='link'){
      const valid=new Set(ctx.lots.map(l=>l.id))
      check(Array.isArray(lotIds) && lotIds.length<=500 && new Set(lotIds).size===lotIds.length &&
        lotIds.every(id=>natural(id)&&valid.has(id)), 'Sélection de lots invalide ou hors agence.')
      check((action==='register'&&!lotIds.length)||lotIds.includes(ctx.lot.id),'Incluez le lot courant dans le rapprochement.')
      if(action==='register'){
        const files=filesOf(input.files)
        const fingerprint=files.map(f=>f.sha256).sort().join()
        const duplicate=entries.find(e=>e.files.map(f=>f.sha256).sort().join()===fingerprint)
        check(!duplicate,'Dossier déjà inscrit sous le n° '+duplicate?.id+'. Rattachez le dossier existant.')
        return {action,label:string(input.label),files,lotIds:[...lotIds]}
      }
      check(original && lotIds.every(id=>!original.lotIds.includes(id)), 'Dossier absent ou lot déjà rattaché.')
      return {action,source,lotIds:[...lotIds]}
    }
    check(action==='ocr' && original?.lotIds.includes(ctx.lot.id),'Dossier introuvable sur ce lot.')
    const {name,page,reference,zone}=input
    check(original.files.some(f=>f.name===name) && natural(page) && page<=10000,'Vérifiez la pièce et son numéro de page.')
    return {action,source,name,page,reference:string(reference),zone:zoneOf(zone)}
  }
  async function manifest(files,allowEmpty=false) {
    check(files.length>0 && files.length<=100,'Sélectionnez entre 1 et 100 fichiers.')
    check(globalThis.crypto?.subtle,'Calcul de l’empreinte indisponible. Utilisez une connexion HTTPS.')
    const entries=[]
    for(const file of files){
      fileName(file.name)
      check((allowEmpty||file.size>0) && file.size<=128*1024*1024,'Pièce vide ou supérieure à 128 Mio.')
      const bytes=await file.arrayBuffer()
      const digest=await crypto.subtle.digest('SHA-256',bytes)
      entries.push({name:file.name,size:bytes.byteLength,sha256:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')})
    }
    return filesOf(entries,allowEmpty)
  }
  function compare(expected,actual) {
    const left=filesOf(expected), right=actual.length===0?[]:filesOf(actual,true)
    const result=[]
    for(const f of left){
      const found=right.find(i=>i.name===f.name)
      if(!found)result.push({name:f.name,status:'Absente'})
      else if(found.size!==f.size||found.sha256!==f.sha256)result.push({name:f.name,status:'Modifiée'})
    }
    for(const f of right)if(!left.some(i=>i.name===f.name))result.push({name:f.name,status:'Supplémentaire'})
    return result
  }

  // Lecture limitée du catalogue SQLite, sans exécuter le SQL du fichier.
  function geoPackage(buffer) {
    const b=new DataView(buffer)
    const read=(p,n)=>new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(buffer,p,n))
    const bad='Catalogue GeoPackage invalide ou structure non prise en charge.'
    check(b.byteLength>=512 && read(0,16)==='SQLite format 3\0' && ['GPKG','GP10','GP11'].includes(read(68,4)) && b.getUint32(56)===1,bad)
    const size=b.getUint16(16)===1?65536:b.getUint16(16)
    check(size>=512 && !(size&(size-1)) && !(b.byteLength%size),bad)
    let p,limit,cells=0
    function number() {
      let out=0
      for(let i=0;i<8;i++) {
        check(p<limit,bad)
        const byte=b.getUint8(p++)
        out=out*128+(byte&127)
        if(!(byte&128))return out
      }
      throw Error(bad)
    }
    function rows(root) {
      const found=[],seen=new Set()
      function visit(pg,depth) {
        check(natural(pg)&&pg*size<=b.byteLength && depth<12 && !seen.has(pg),bad)
        seen.add(pg)
        const start=(pg-1)*size,h=start+(pg===1?100:0),type=b.getUint8(h)
        check(type===5||type===13,bad)
        const count=b.getUint16(h+3)
        cells+=count
        check(cells<=4096,'Catalogue trop volumineux.')
        for(let i=0;i<count;i++){
          limit=start+size-b.getUint8(20)
          const off=h+(type===5?12:8)+i*2
          check(off+2<=limit,bad)
          p=start+b.getUint16(off)
          check(p>=off+2&&p<limit,bad)
          if(type===5){visit(b.getUint32(p),depth+1);continue}
          const length=number()
          number() // rowid
          check(p+length<=limit,bad)
          limit=p+length
          const head=p+number()
          check(head<=limit,bad)
          const types=[]
          while(p<head)types.push(number())
          check(p===head,bad)
          found.push(types.map(t=>{
            const len=t>=12?Math.floor((t-12)/2):[0,1,2,3,4,6,8,8,0,0][t]
            const offset=p
            p+=len
            check(p<=limit,bad)
            if(t>=13 && t%2)return read(offset,len)
            if(t===8||t===9)return t-8
            if(t>=1 && t<=6){
              let val=b.getInt8(offset)
              for(let j=1;j<len;j++)val=val*256+b.getUint8(offset+j)
              return val
            }
            return null
          }))
        }
        if(type===5)visit(b.getUint32(h+8),depth+1)
      }
      visit(root,0)
      return found
    }
    const tables=new Map(rows(1).filter(r=>r[0]==='table').map(r=>[r[1],r[3]]))
    const names=new Set(rows(tables.get('gpkg_contents')).filter(r=>r[1]==='features').map(r=>r[0]))
    return rows(tables.get('gpkg_geometry_columns')).filter(([name,,type])=>
      names.has(name)&&tables.has(name)&&! /^(gpkg_|sqlite_|rtree_)/i.test(name)&&['POLYGON','MULTIPOLYGON'].includes(type))
      .map(([name,,type,srs])=>({name:string(name),type,srs}))
  }
  const permittedLayers=(candidates,approved)=>candidates.filter(c=>approved.includes(c.name)&&['POLYGON','MULTIPOLYGON'].includes(c.type))

  // Lire le répertoire central puis décompresser uniquement les annexes utiles,
  // sans écrire de chemin sur disque. Plafonner aussi les octets effectivement lus.
  async function shapeArchive(file) {
    const bad='Archive ZIP invalide, chiffrée, trop grande ou non prise en charge.'
    check(file.size>=22 && file.size<=32*1024*1024,bad)
    const buffer=await file.arrayBuffer(),v=new DataView(buffer)
    const u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true)
    let end=buffer.byteLength-22
    while(end>=Math.max(0,buffer.byteLength-65557) && u32(end)!==0x06054b50)end--
    check(end>=0 && u32(end)===0x06054b50 && end+22+u16(end+20)===buffer.byteLength && u32(end+4)===0,bad)
    const count=u16(end+10)
    let p=u32(end+16),total=0
    check(count===u16(end+8) && count<=64 && p+u32(end+12)===end,bad)
    const files=[],names=new Set()
    const table=Uint32Array.from({length:256},(_,n)=>{
      for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0)
      return n
    })
    let directory
    for(let i=0;i<count;i++){
      check(p+46<=end && u32(p)===0x02014b50 && !(u16(p+8)&1),bad)
      const len=u16(p+28),method=u16(p+10),compressed=u32(p+20),size=u32(p+24),offset=u32(p+42),crc=u32(p+16)
      const next=p+46+len+u16(p+30)+u16(p+32)
      check(next<=end && len<=512,bad)
      const path=new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(buffer,p+46,len))
      p=next
      check(!path.startsWith('/')&&!path.includes('\\')&&!path.split('/').some(s=>s==='..'||s==='.'),bad)
      if(!/\.(shp|shx|dbf|prj)$/i.test(path))continue
      const dir=path.slice(0,path.lastIndexOf('/')+1)
      const name=fileName(path.slice(dir.length))
      directory??=dir
      check(dir===directory&&!names.has(name.toLowerCase()),'Un seul paquet est autorisé par archive.')
      names.add(name.toLowerCase())
      total+=size
      check(total<=64*1024*1024 && offset+30<=end && u32(offset)===0x04034b50 &&
        u16(offset+8)===method && !(u16(offset+6)&1) && (method===0||method===8),bad)
      const begin=offset+30+u16(offset+26)+u16(offset+28)
      check(begin+compressed<=u32(end+16),bad)
      const packed=file.slice(begin,begin+compressed)
      let stream=packed.stream()
      if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
      const reader=stream.getReader(),chunks=[]
      let sum=0xffffffff,received=0
      while(true){
        const chunk=await reader.read()
        if(chunk.done)break
        received+=chunk.value.length
        if(received>size){await reader.cancel();throw Error(bad)}
        for(const byte of chunk.value)sum=table[(sum^byte)&255]^(sum>>>8)
        chunks.push(chunk.value)
      }
      check(received===size && ((sum^0xffffffff)>>>0)===crc,'Archive ZIP altérée ou incomplète.')
      files.push(new File(chunks,name))
    }
    check(p===end,bad)
    return files
  }

  async function shapefile(files) {
    if(files.length===1 && /\.zip$/i.test(files[0].name)){
      try{files=await shapeArchive(files[0])}
      catch(err){
        if(err instanceof TypeError||err instanceof RangeError)throw Error('Archive ZIP illisible. Décompressez le dossier avant de le sélectionner.')
        throw err
      }
    }
    const main=files.filter(f=>/\.shp$/i.test(f.name))
    check(main.length===1,'Sélectionnez un seul paquet Shapefile décompressé.')
    const base=main[0].name.slice(0,-4).toLowerCase()
    const part=ext=>files.find(f=>f.name.toLowerCase()===base+'.'+ext)
    for(const ext of ['shp','shx','dbf']){
      const file=part(ext)
      check(file,'Paquet incomplet. Pièce manquante .'+ext)
      const head=new DataView(await file.slice(0,100).arrayBuffer())
      check(ext==='dbf'?file.size>=33&&head.getUint16(8,true)>=33:
        file.size>=100 && head.getUint32(0)===9994 && head.getUint32(24)*2===file.size &&
        head.getUint32(28,true)===1000,'En-tête .'+ext+' invalide.')
    }
    const prj=part('prj')
    if(!prj || prj.size>64000)return {epsg:null,status:'En attente de qualification'}
    const wkt=(await prj.text()).trim()
    const code=/^(?:EPSG\s*:\s*)(4326|32629|32630)$/i.exec(wkt)?.[1] ||
      (/^(?:PROJCS|PROJCRS|GEOGCS|GEOGCRS)\s*\[/i.test(wkt) && /,\s*(?:AUTHORITY|ID)\s*\[\s*"EPSG"\s*,\s*"?(4326|32629|32630)"?\s*\]\s*\]$/i.exec(wkt)?.[1])
    return code?{epsg:Number(code),status:'Déclaration à vérifier'}:{epsg:null,status:'En attente de qualification'}
  }

  function boundaries(text,fields=['rang','borne','x','y']) {
    const lines=text.trim().split(/\r?\n/)
    check(lines.length>=2 && lines.length<=10001,'Le tableau doit contenir entre 1 et 10 000 bornes.')
    const sep=lines[0].includes(';')?';':lines[0].includes('\t')?'\t':','
    const row=line=>line.split(sep).map(s=>s.trim().replace(/^"([^"]*)"$/,'$1'))
    const header=row(lines.shift()).map(x=>x.toLowerCase())
    const indices=fields.map(k=>header.indexOf(k.toLowerCase()))
    check(indices.length===4&&indices.every(i=>i>=0)&&new Set(indices).size===4&&new Set(header).size===header.length,'Vérifiez les quatre colonnes et les doublons d’en-tête.')
    const seen=new Set()
    return lines.map((line,i)=>{
      const parts=row(line)
      const [rank,label,x,y]=indices.map(j=>parts[j])
      const message='Ligne '+(i+2)+' invalide ou rang répété.'
      check(parts.length===header.length && /^\d+$/.test(rank) && natural(Number(rank)) && !seen.has(Number(rank)) && label && !/^[=+@-]/.test(label),message)
      seen.add(Number(rank))
      const coord=s=>{
        check(/^[+-]?\d+(?:[.,]\d+)?$/.test(s)&&Number.isFinite(Number(s.replace(',','.'))),message)
        return Number(s.replace(',','.'))
      }
      return {rank:Number(rank),label:string(label),x:coord(x),y:coord(y)}
    }).sort((a,b)=>a.rank-b.rank)
  }
  function kml(text) {
    // Ne jamais monter le XML, même dans un document détaché.
    check(!/<!DOCTYPE|<!ENTITY/i.test(text)&&/<(?:[\w.-]+:)?kml\b/i.test(text),'KML invalide ou contenant des entités interdites.')
    const count=tag=>(text.match(new RegExp('<(?:[\\w.-]+:)?'+tag+'(?:\\s|/?>)','gi'))||[]).length
    return {points:count('Point'),polygons:count('Polygon'),networkLinks:count('NetworkLink'),href:count('href'),isolated:true}
  }
  function dxfSource(text) {
    check(typeof text==='string'&&text.length<=4*1024*1024&&!text.includes('\0'),'DXF texte uniquement, 4 Mio maximum.')
    const lines=text.trim().split(/\r?\n/).map(s=>s.trim())
    check(lines.length%2===0&&lines.at(-1)==='EOF'&&lines.length<=400000,'DXF texte incomplet ou trop complexe.')
    const layers=new Map(),items=[]
    let section='',units=0,entities=false
    for(let i=0;i<lines.length;){
      check(lines[i]==='0','Structure DXF invalide.')
      const type=lines[i+1]
      i+=2
      const fields=new Map(),axes=[]
      while(i<lines.length && lines[i]!=='0'){
        const code=lines[i]
        check(/^[1-9]\d{0,3}$/.test(code),'Code DXF non reconnu.')
        if(code==='10'||code==='20')axes.push(code)
        if(!fields.has(code))fields.set(code,[])
        fields.get(code).push(lines[i+1])
        i+=2
      }
      const read=k=>fields.get(k)?.[0]
      if(type==='SECTION'){
        check(!section&&read('2'),'Section DXF mal formée.')
        section=read('2')
        if(section==='ENTITIES'){
          check(!entities,'Sections ENTITIES multiples.')
          entities=true
        }
        if(section==='HEADER'){
          for(let j=0;j<i;j+=2)if(lines[j]==='9'&&lines[j+1]==='$INSUNITS'){
            check(lines[j+2]==='70'&&/^\d+$/.test(lines[j+3]),'Unité DXF illisible.')
            units=Number(lines[j+3])
          }
        }
        continue
      }
      if(type==='ENDSEC'){section='';continue}
      if(type==='EOF'){check(!section&&i===lines.length,'DXF tronqué.');continue}
      if(section!=='ENTITIES')continue
      const name=string(read('8')||'0')
      if(!layers.has(name))layers.set(name,{name,candidates:0,excluded:0})
      const layer=layers.get(name)
      if(type!=='LWPOLYLINE'||Number(read('90'))<3||!Number.isInteger(Number(read('90')))||!(Number(read('70'))&1)){
        layer.excluded++
        continue
      }
      layer.candidates++
      const id=items.length+1
      check(id<=5000,'DXF limité à 5 000 polylignes.')
      const item={name,id,count:Number(read('90'))}
      items.push(item)
      try{
        const numeric=v=>typeof v==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(v)&&Number.isFinite(Number(v))
        check(['8','70','90','210','220','230'].every(k=>(fields.get(k)?.length||0)<=1)&&[1,129].includes(Number(read('70'))),'Attributs ou indicateurs DXF ambigus.')
        check(item.count<=201&&axes.every((code,j)=>code===(j%2?'20':'10'))&&['10','20'].every(k=>fields.get(k)?.length===item.count&&fields.get(k).every(numeric)),'Nombre de sommets ou coordonnées XY incohérents.')
        check(['30','38','39','40','41','42','43','210','220','67','60'].every(k=>(fields.get(k)||[]).every(n=>numeric(n)&&Number(n)===0))&&
          (read('230')===undefined||Number(read('230'))===1),'Courbe, largeur, extrusion, espace papier ou objet invisible non pris en charge.')
        item.points=fields.get('10').map((x,j)=>[Number(x),Number(fields.get('20')[j])])
        if(item.points.at(-1).every((n,i)=>n===item.points[0][i]))item.points.pop()
        check(item.points.length>=3&&item.points.length<=200,'Contour limité à 3–200 sommets distincts.')
      }catch(error){item.error=error.message;delete item.points}
    }
    return {layers:[...layers.values()],items,units}
  }
  const dxf=text=>dxfSource(text).layers

  // Inverse transverse de Mercator, ellipsoïde WGS84. Séries de Snyder limitées au fuseau sélectionné.
  function wgs84([x,y],grid){
    check([x,y].every(Number.isFinite),'Coordonnées XY invalides.')
    if(grid==='EPSG:4326')return [x,y]
    check(['EPSG:32629','EPSG:32630'].includes(grid),'Choisissez une grille explicite WGS84.')
    check(x>=160000&&x<=840000&&y>=0&&y<=9330000,'Coordonnées hors grille UTM nord en mètres.')
    const zone=Number(grid.slice(-2)),a=6378137,f=1/298.257223563,e=f*(2-f),ep=e/(1-e)
    const mu=y/.9996/(a*(1-e/4-3*e**2/64-5*e**3/256))
    const r=(1-Math.sqrt(1-e))/(1+Math.sqrt(1-e))
    const phi=mu+(3*r/2-27*r**3/32)*Math.sin(2*mu)+(21*r**2/16-55*r**4/32)*Math.sin(4*mu)+
      151*r**3/96*Math.sin(6*mu)+1097*r**4/512*Math.sin(8*mu)
    const t=Math.tan(phi)**2,c=ep*Math.cos(phi)**2,q=1-e*Math.sin(phi)**2
    const n=a/Math.sqrt(q),rho=a*(1-e)/q**1.5,d=(x-500000)/(.9996*n)
    const lat=phi-n*Math.tan(phi)/rho*(d**2/2-(5+3*t+10*c-4*c*c-9*ep)*d**4/24+
      (61+90*t+298*c+45*t*t-252*ep-3*c*c)*d**6/720)
    const offset=(d-(1+2*t+c)*d**3/6+(5-2*c+28*t-3*c*c+8*ep+24*t*t)*d**5/120)/Math.cos(phi)*180/Math.PI
    check(Math.abs(offset)<=3.000001&&lat*180/Math.PI<=84,'Hors du fuseau UTM choisi. Vérifiez les axes et la projection.')
    return [zone*6-183+offset,lat*180/Math.PI]
  }
  function convertDxf(source,layer,id,grid){
    check(['EPSG:4326','EPSG:32629','EPSG:32630'].includes(grid),'Grille source obligatoire.')
    check(!source.units||(source.units===6&&grid!=='EPSG:4326'),'Unité DXF incompatible. Utilisez un fichier en mètres pour UTM, sans unité pour les degrés.')
    const item=source.items.find(i=>i.name===layer&&i.id===id)
    check(item?.points,item?.error||'Choisissez une polyligne fermée admissible sur le calque qualifié.')
    check(globalThis.geomap?.validate,'Module de validation des contours indisponible.')
    const contour=item.points.map(p=>wgs84(p,grid))
    return geomap.validate({contour}).contour
  }
  function dxfPanel(out,source,ctx){
    const {esc}=ctx
    out.innerHTML='<p>Seules les polylignes LWPOLYLINE fermées, planes et sans arcs de la section ENTITIES sont admises. Textes et cotations exclus.</p>'+
      '<div class="geo-grid"><label>Calque de limites à qualifier<select data-dxf-layer><option value="">Choisir un calque</option>'+
      source.layers.map((l,i)=>`<option value="${i}" ${!source.items.some(o=>o.name===l.name&&o.points)?'disabled':''}>${esc(l.name)} · ${l.candidates} fermée(s), ${l.excluded} exclu(s)</option>`).join('')+
      '</select></label><label>Polyligne à convertir<select data-dxf-object></select></label>'+
      '<label>Grille source<select data-dxf-grid><option value="">Vérifier le plan</option><option value="EPSG:32629">WGS84 UTM 29N · Est Nord (m)</option><option value="EPSG:32630">WGS84 UTM 30N · Est Nord (m)</option><option value="EPSG:4326">WGS84 · longitude latitude (°)</option></select></label></div>'+
      `<p>Unité DXF · ${source.units===6?'mètre':source.units?'incompatible (code '+source.units+')':'non déclarée'}. Comparez les axes et le fuseau aux indications du géomètre.</p>`+
      source.items.filter(i=>i.error).slice(0,10).map(i=>`<p>Objet n° ${i.id} exclu · ${esc(i.error)}</p>`).join('')+
      '<div data-dxf-result></div>'
    const layer=out.querySelector('[data-dxf-layer]'),object=out.querySelector('[data-dxf-object]'),grid=out.querySelector('[data-dxf-grid]'),result=out.querySelector('[data-dxf-result]')
    function preview(){
      result.replaceChildren()
      if(!object.value||!grid.value||!layer.value)return
      try{
        const name=source.layers[+layer.value].name,id=Number(object.value),crs=grid.value
        const contour=convertDxf(source,name,id,crs)
        const view=geomap.viewport(contour),old=geomap.latest(ctx.records).get(ctx.lot.id)?.data
        const points=contour.map(p=>geomap.project(view,p).join(',')).join(' ')
        const provider='DXF '+crs+' · '+name.slice(0,75)+' · n° '+id
        result.innerHTML=`<h4>Contour converti · lot ${esc(String(ctx.lot.number))} · fiche n° ${ctx.lot.id}</h4>
          <svg viewBox="0 0 720 450" role="img" aria-label="Contour proposé, nord en haut"><polygon points="${points}" stroke="#09655d" fill="#c3efe9" stroke-width="4"/></svg>
          <p>${contour.length} sommets · WGS84, longitude puis latitude. Confirmez le calque et la concordance avec la parcelle d’origine.</p>
          <pre>${contour.map(p=>p.map(v=>v.toFixed(9)).join(' ')).join('\n')}</pre>
          ${ctx.writable&&ctx.saveMap?`<label>Droits d’usage<input data-dxf-rights maxlength="120" placeholder="À préciser"></label>
            <label class="geo-row"><input type="checkbox" data-dxf-check> Calque de limites, grille et lot vérifiés. ${old?'Cette version succédera au contour courant.':''}</label>
            <button type="button" class="primary" data-dxf-save>Enregistrer ce contour sur le lot courant</button>`:''}`
        const save=result.querySelector('[data-dxf-save]')
        if(save)save.onclick=async()=>{
          save.disabled=true
          try{
            check(result.querySelector('[data-dxf-check]').checked,'Confirmez le calque, la grille et le lot.')
            const rights=string(result.querySelector('[data-dxf-rights]').value,120)
            const data=geomap.validate({contour,rights,provider,...(old?.access?{access:old.access}:{})})
            await ctx.saveMap(data)
          }catch(error){ctx.notify(error.message)}
          finally{save.disabled=false}
        }
      }catch(error){result.textContent=error.message}
    }
    layer.onchange=()=>{
      const selected=source.layers[Number.parseInt(layer.value,10)]
      object.innerHTML='<option value="">Choisir le tracé</option>'+source.items.filter(i=>i.name===selected?.name&&i.points).map(i=>
        `<option value="${i.id}">N° ${i.id} · ${i.points.length} sommets · départ ${i.points[0].join(' ')}</option>`).join('')
      preview()
    }
    object.onchange=grid.onchange=preview
    layer.onchange()
  }

  // Recréer les pixels opaques et encoder une nouvelle image, sans recopier le conteneur.
  async function raster(file) {
    check(file && file.size<=20*1024*1024,'Choisissez une image PNG ou JPEG de 20 Mio maximum.')
    const sig=new Uint8Array(await file.slice(0,8).arrayBuffer())
    check(sig.join()==='137,80,78,71,13,10,26,10'||sig.slice(0,3).join()==='255,216,255','Seuls les originaux PNG et JPEG sont acceptés.')
    const bitmap=await createImageBitmap(file)
    const w=bitmap.width,h=bitmap.height
    const canvas=document.createElement('canvas')
    try {
      check(w*h<=16000000 && w<=8192 && h<=8192,'Image trop grande pour une copie fiable.')
      canvas.width=w
      canvas.height=h
      const g=canvas.getContext('2d',{alpha:false})
      g.fillStyle='white'
      g.fillRect(0,0,w,h)
      g.drawImage(bitmap,0,0)
      return canvas
    }finally{bitmap.close()}
  }
  async function redact(file,zones) {
    check(Array.isArray(zones) && zones.length && zones.length<=40,'Indiquez entre 1 et 40 zones à masquer.')
    zones.forEach(zoneOf)
    return paintMasks(await raster(file),zones)
  }
  function paintMasks(canvas,zones){
    const {width:w,height:h}=canvas
    const g=canvas.getContext('2d')
    g.fillStyle='black'
    for(const [x,y,l,t] of zones){
      const left=Math.floor(x*w/100),top=Math.floor(y*h/100)
      g.fillRect(left,top,Math.ceil((x+l)*w/100)-left,Math.ceil((y+t)*h/100)-top)
    }
    return canvas
  }

  function maskPlan(value,pages){
    const plan=Array.from({length:pages},()=>[])
    const lines=value.trim().split(/\r?\n/).filter(s=>s.trim())
    check(lines.length<=100,'Maximum de 100 masques par dossier.')
    for(const line of lines){
      const parts=line.trim().split(/\s+/)
      let first=0,last=pages
      if(parts.length===5){
        const n=Number(parts.shift())
        check(natural(n)&&n<=pages,'Vérifiez le numéro de page à masquer.')
        first=n-1;last=n
      }
      check(parts.length===4,'Saisissez éventuellement une page, puis X Y largeur hauteur.')
      const zone=zoneText(parts.join(' '))
      for(let p=first;p<last;p++)plan[p].push(zone)
    }
    return plan
  }
  async function flattenedPages(file,masks){
    check(file?.size>0&&file.size<=20*1024*1024,'Une seule image ou un seul PDF de 20 Mio maximum.')
    const isPdf=(await file.slice(0,5).text())==='%PDF-'
    if(!isPdf){
      const canvas=await raster(file)
      return [paintMasks(canvas,maskPlan(masks,1)[0])]
    }
    const pdf=await import('/geo-pdf/pdf.min.mjs')
    pdf.GlobalWorkerOptions.workerSrc='/geo-pdf/pdf.worker.min.mjs'
    const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useWasm:false,
      useWorkerFetch:false,enableXfa:false,stopAtErrors:true,maxImageSize:16000000})
    try{
      const doc=await task.promise
      check(doc.numPages>0&&doc.numPages<=12,'Le PDF doit contenir de 1 à 12 pages.')
      const plan=maskPlan(masks,doc.numPages)
      const result=[]
      let total=0
      for(let i=1;i<=doc.numPages;i++){
        const page=await doc.getPage(i)
        const viewport=page.getViewport({scale:2})
        const w=Math.ceil(viewport.width),h=Math.ceil(viewport.height)
        total+=w*h
        check(w>0&&h>0&&w<=8192&&h<=8192&&w*h<=16000000&&total<=24000000,'PDF trop volumineux après rasterisation. Préparez une sélection de pages plus courte.')
        const canvas=document.createElement('canvas')
        canvas.width=w;canvas.height=h
        await page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport,background:'#fff',
          annotationMode:pdf.AnnotationMode.DISABLE}).promise
        canvas.dataset.pdf='true'
        result.push(paintMasks(canvas,plan[i-1]))
        page.cleanup()
      }
      return result
    }catch(error){
      if(error.name==='PasswordException')throw Error('PDF protégé. Demandez une copie autorisée, lisible sans mot de passe.')
      if(error.name==='InvalidPDFException')throw Error('PDF illisible ou incomplet.')
      throw error
    }finally{await task.destroy()}
  }

  // Chaque objet PDF est construit ici. Seules les composantes RGB déjà masquées sont encodées.
  async function imagePdf(canvases){
    check(canvases.length&&canvases.length<=12&&typeof CompressionStream==='function','Export PDF non pris en charge sur cet appareil.')
    const parts=[],offsets=[0]
    let size=0
    const put=bytes=>{
      if(typeof bytes==='string')bytes=new TextEncoder().encode(bytes)
      size+=bytes.byteLength
      parts.push(bytes)
    }
    const begin=()=>{offsets.push(size);put((offsets.length-1)+' 0 obj\n')}
    put('%PDF-1.4\n')
    begin();put('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
    begin();put('<< /Type /Pages /Count '+canvases.length+' /Kids ['+canvases.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>\nendobj\n')
    for(const [i,canvas] of canvases.entries()){
      const {width:w,height:h}=canvas
      const scale=canvas.dataset.pdf==='true'?0.5:Math.min(1,842/Math.max(w,h))
      const width=(w*scale).toFixed(3),height=(h*scale).toFixed(3)
      begin()
      put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Im ${4+3*i} 0 R >> >> /Contents ${5+3*i} 0 R >>\nendobj\n`)
      const rgba=canvas.getContext('2d').getImageData(0,0,w,h).data
      const rgb=new Uint8Array(w*h*3)
      for(let p=0,q=0;p<rgba.length;p+=4){rgb[q++]=rgba[p];rgb[q++]=rgba[p+1];rgb[q++]=rgba[p+2]}
      const stream=new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'))
      const compressed=new Uint8Array(await new Response(stream).arrayBuffer())
      begin()
      put(`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${compressed.length} >>\nstream\n`)
      put(compressed);put('\nendstream\nendobj\n')
      const draw=`q\n${width} 0 0 ${height} 0 0 cm\n/Im Do\nQ\n`
      begin();put(`<< /Length ${draw.length} >>\nstream\n${draw}endstream\nendobj\n`)
    }
    const start=size
    put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n')
    for(const offset of offsets.slice(1))put(String(offset).padStart(10,'0')+' 00000 n \n')
    put(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`)
    return new Blob(parts,{type:'application/pdf'})
  }
  function maskEditor(target,masks,canvases,allowExport){
    const update=()=>{
      target.querySelector('[data-ready]').checked=false
      const plan=maskPlan(masks.value,canvases.length)
      target.querySelector('[data-mask-count]').textContent=plan.map((items,i)=>`Page ${i+1} · ${items.length} masque(s)`).join(' / ')
    }
    target.innerHTML='<p>Pour ajouter un masque, touchez deux coins opposés du rectangle sur la même page. Vérifiez chaque page. Les parties non masquées restent lisibles, y compris par OCR.</p>'
    canvases.forEach((canvas,page)=>{
      const note=document.createElement('p')
      const reset=()=>{note.textContent='Page '+(page+1)+' · Premier coin à placer.'}
      reset()
      let start
      canvas.onclick=event=>{
        const rect=canvas.getBoundingClientRect()
        const end=[(event.clientX-rect.left)*100/rect.width,(event.clientY-rect.top)*100/rect.height]
          .map(v=>Math.min(10000,Math.max(0,Math.round(v*100))))
        if(!start){
          target.querySelector('[data-ready]').checked=false
          canvas.dataset.pending='1'
          start=end
          note.textContent='Page '+(page+1)+' · Choisissez le coin opposé.'
          return
        }
        const zone=[Math.min(start[0],end[0]),Math.min(start[1],end[1]),Math.abs(start[0]-end[0]),Math.abs(start[1]-end[1])].map(v=>v/100)
        start=null
        delete canvas.dataset.pending
        reset()
        if(!zone[2]||!zone[3])return
        if(masks.value.trim().split(/\r?\n/).length>=100){note.textContent='Maximum de 100 masques atteint.';return}
        masks.value=(masks.value.trim()+'\n'+[page+1,...zone].join(' ')).trim()
        paintMasks(canvas,[zone])
        update()
      }
      target.append(note,canvas)
    })
    target.insertAdjacentHTML('beforeend','<p data-mask-count></p><label class="geo-row"><input type="checkbox" data-ready> J’ai vérifié toutes les pages et les éléments sensibles à masquer.</label>'+
      (allowExport?'<div class="geo-row"><button type="button" data-action="pdf">Télécharger le PDF aplati</button>'+
      (canvases.length===1?'<button type="button" data-action="png">Télécharger le PNG expurgé</button>':'')+'</div>':'<p>Export interdit pour ce compte.</p>'))
    update()
  }
  async function readZone(file,entry,zone) {
    check(globalThis.LogisScan?.recognize,'Lecteur OCR local indisponible.')
    check(file && !compare([entry],await manifest([file])).length,'Sélectionnez l’original exact de la pièce dans la liste locale.')
    const [x,y,l,t]=zoneOf(zone)
    const raw=await raster(file)
    const crop=document.createElement('canvas')
    crop.width=Math.ceil(l*raw.width/100)
    crop.height=Math.ceil(t*raw.height/100)
    crop.getContext('2d').drawImage(raw,-Math.floor(x*raw.width/100),-Math.floor(y*raw.height/100))
    const [result]=await globalThis.LogisScan.recognize([crop])
    const text=result?.text?.replace(/\s+/g,' ').trim()
    check(text && text.length<=160,'Lecture vide ou trop longue. Recadrez la zone ou saisissez la référence.')
    return {text,crop}
  }

  async function checkFolder(file,files) {
    check(file && file.size<=262144,'Choisissez un manifeste JSON de 256 Kio maximum.')
    let packet
    try {packet=JSON.parse(await file.text())} catch {throw Error('Manifeste JSON illisible.')}
    check(packet?.version===1,'Version de manifeste inconnue.')
    return compare(packet.files,files.length?await manifest(files,true):[])
  }

  function download(blob,name) {
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download=name
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  function zoneText(s) {
    const tokens=s.trim().split(/\s+/)
    check(tokens.every(t=>/^\d+(?:[.,]\d+)?$/.test(t)),'Saisissez quatre nombres séparés par des espaces.')
    return zoneOf(tokens.map(t=>Number(t.replace(',','.'))))
  }

  async function simulate(files,out,fields,ctx) {
    const {esc}=ctx
    const main=files.find(f=>/\.shp$/i.test(f.name))||files[0]
    check(main,'Sélectionnez un fichier.')
    const ext=main.name.split('.').pop().toLowerCase()
    out.replaceChildren()
    if(ext==='dwg')throw Error('DWG natif non pris en charge. Demandez un DXF texte avec grille et unités documentées.')
    if(ext==='shp'||ext==='zip'){
      const result=await shapefile(files)
      out.textContent=result.status+(result.epsg?' · EPSG '+result.epsg:' · projection inconnue ou absente.')
      return
    }
    check(files.length===1,'Simulez chaque source séparément.')
    check(main.size<=(ext==='gpkg'?64:4)*1024*1024,'Source volumineuse. Utilisez le manifeste seul.')
    if(ext==='kml'){
      const k=kml(await main.text())
      out.textContent=`Points ${k.points} · Polygones ${k.polygons} · NetworkLink ${k.networkLinks} · href ${k.href}. Toutes les références restent isolées.`
    }else if(ext==='csv'||ext==='tsv'){
      const rows=boundaries(await main.text(),fields.split(';').map(x=>x.trim()))
      out.innerHTML=`${rows.length} bornes classées par rang. Aperçu des 50 premières.
        <table><thead><tr><th>Rang</th><th>Borne</th><th>X</th><th>Y</th></tr></thead><tbody>${rows.slice(0,50).map(r=>
          `<tr><td>${r.rank}</td><td>${esc(r.label)}</td><td>${r.x}</td><td>${r.y}</td></tr>`).join('')}</tbody></table>`
    }else if(ext==='dxf'){
      let source
      try{source=dxfSource(new TextDecoder('utf-8',{fatal:true}).decode(await main.arrayBuffer()))}
      catch(err){if(err instanceof TypeError)throw Error('Demandez un DXF texte au format UTF-8.');throw err}
      check(source.layers.length&&source.layers.length<=500,'Aucun calque ou plus de 500 calques.')
      dxfPanel(out,source,ctx)
    }else if(ext==='gpkg'){
      let layers
      try {layers=geoPackage(await main.arrayBuffer())}
      catch(error){
        if(error instanceof RangeError || error instanceof TypeError)throw Error('Catalogue incomplet ou encodage non pris en charge.')
        throw error
      }
      check(layers.length && layers.length<=500,'Aucune couche admissible ou catalogue dépassant 500 calques.')
      out.innerHTML=`<strong>Autoriser les couches polygonales à simuler</strong>
      ${layers.map((l,i)=>`<label class="geo-row"><input type="checkbox" value="${i}">
        ${esc(l.name)} · ${esc(l.type)+' · SRS '+esc(String(l.srs))}</label>`).join('')}
        <p class="geo-note"></p>`
      const update=()=>{
        const allowed=Array.from(out.querySelectorAll('input:checked'),input=>layers[Number(input.value)].name)
        const selected=permittedLayers(layers,allowed)
        out.querySelector('p').textContent='Simulation · '+(selected.map(l=>l.name).join(', ')||'Aucune couche autorisée')
      }
      out.onchange=update
      update()
    }else throw Error('Format sans simulation. Vous pouvez enregistrer son empreinte.')
  }

  function render(ctx) {
    const {root,lot,esc,writable}=ctx
    const all=registry(ctx.records)
    const local=all.filter(e=>e.lotIds.includes(lot.id))
    const orphans=all.filter(e=>!e.lotIds.length)
    const others=all.filter(e=>e.lotIds.length&&!e.lotIds.includes(lot.id))
    const programs=new Map(ctx.developments?.map(d=>[d.id,d.name])||[])
    const option=l=>`<option value="${l.id}">${esc([programs.get(l.developmentId),l.phaseCode].filter(Boolean).join(" · "))} · ${esc(String(l.blockCode||'—'))} / ${esc(String(l.number))} · n° ${l.id}</option>`
    const record=e=>`<details class="geo-card" data-entry="${e.id}">
      <summary>n° ${e.id} · ${esc(e.label)} · ${e.files.length} pièce(s)</summary>
      <p>${esc(e.actor)} · ${esc(e.at)} · ${e.lotIds.length?'Lots n° '+e.lotIds.join(', '):'En attente de rapprochement'}</p>
      ${e.files.map(f=>`<p>${esc(f.name)} · ${f.size} octets<br><code>${f.sha256}</code></p>`).join('')}
      <div class="geo-row"><button type="button" data-action="export">Manifeste JSON</button>
      <button type="button" data-action="check">Comparer à la sélection locale</button>
      ${writable&&!e.lotIds.includes(lot.id)?'<button type="button" data-action="link">Rattacher au lot courant</button>':''}</div>
      <p data-result aria-live="polite"></p>
      ${e.ocr.map(o=>`<p>À relire · ${esc(o.reference)} · ${esc(o.name)}, page ${o.page}, zone ${o.zone.join(' / ')} %</p>`).join('')}
      ${writable&&e.lotIds.includes(lot.id)?`<details><summary>Consigner une référence OCR</summary>
        <div class="geo-grid"><label>Pièce<select data-name>${e.files.map(f=>`<option>${esc(f.name)}</option>`).join('')}</select></label>
        <label>Page<input type="number" min="1" value="1" data-page></label>
        <label>Référence extraite<input data-reference maxlength="160"></label>
        <label>Zone en % depuis le coin haut gauche<br>X Y largeur hauteur<input data-zone placeholder="10 5 30 8"></label></div>
        <p>Pour lire automatiquement une zone, resélectionnez l’original PNG ou JPEG en haut de page. Pour les autres formats, transcrivez le résultat du lecteur et précisez sa page.</p>
        <button type="button" data-action="read">Lire la zone sur l’image</button>
        <div data-crop aria-live="polite"></div>
        <button type="button" data-action="ocr">Enregistrer pour relecture</button></details>`:''}
      </details>`
    root.innerHTML=`<section class="geo-files">
      <div class="geo-card"><h3>Pièces locales</h3>
      <p class="geo-note">Les originaux restent sur cet appareil. Conservez-les séparément. Le registre privé conserve les noms, tailles et empreintes SHA-256. Aucune transmission des fichiers ni création de lot.</p>
      <label>Sélection pour le manifeste, la simulation ou le contrôle · 100 pièces maximum, 128 Mio par pièce
        <input type="file" multiple data-files></label>
      <details><summary>Vérifier un dossier exporté</summary>
      <label>Manifeste JSON de confiance, séparé des pièces ci-dessus<input type="file" accept=".json" data-packet></label>
      <button type="button" data-action="verify">Contrôler les empreintes</button>
      <p data-result aria-live="polite"></p></details>
      <details><summary>Simuler une source cartographique</summary>
      <p>Shapefile en ZIP ou décompressé avec ses annexes, GeoPackage, CSV, KML ou DXF texte. Conversion DXF uniquement après qualification du tracé. DWG natif non pris en charge. Aucun visa automatique.</p>
      <label>Colonnes CSV dans l’ordre rang, nom de borne, X, Y
        <input data-fields value="rang;borne;x;y"></label>
      <button type="button" data-action="simulate">Simuler localement</button>
      <div data-preview aria-live="polite"></div></details>
      <details><summary>Préparer une copie expurgée · PDF, PNG ou JPEG</summary>
        <p>Une pièce, 20 Mio maximum. Pour un PDF de 12 pages maximum, les annotations et formulaires sont écartés. Attention, du texte couvert par une simple annotation peut réapparaître. Masquez-le sur l’aperçu. La sortie conserve seulement les pixels affichés. Examinez le rendu avant toute diffusion.</p>
        <p>Affichez les pages puis touchez deux coins par masque. Vous pouvez aussi indiquer une zone commune ou la faire précéder du numéro de page.</p>
        <label>Une zone par ligne en % depuis le coin haut gauche · X Y largeur hauteur
          <textarea data-masks maxlength="6000" placeholder="10 5 40 12 ou 2 10 5 40 12"></textarea></label>
        <button type="button" data-action="mask">Afficher les pages et appliquer les masques</button>
        <div data-raster></div></details>
      ${writable?`<div class="geo-grid">
        <label>Référence du dossier<input maxlength="160" data-label placeholder="Plan signé · version 2"></label>
        <label>Autres lots concernés en plus du lot courant<select multiple data-targets>${ctx.lots.filter(l=>l.id!==lot.id).map(option).join('')}</select></label></div>
        <div class="geo-row"><button class="primary" type="button" data-action="register">Enregistrer sur le lot courant</button>
        <button type="button" data-action="orphan">Classer sans lot dans la file privée</button></div>`:''}</div>
      <h3>Sur ce lot · ${local.length}</h3>${local.map(record).join('')}
      <h3>File privée sans lot · ${orphans.length}</h3>${orphans.map(record).join('')}
      <details><summary>Autres dossiers à rattacher · ${others.length}</summary>${others.map(record).join('')}</details>
      </section>`
    const box=root.querySelector('.geo-files')
    const q=s=>box.querySelector(s)
    const picker=q('[data-files]')
    const masks=q('[data-masks]')
    masks.oninput=()=>q('[data-raster]').replaceChildren()
    picker.onchange=()=>{
      masks.oninput()
      q('[data-preview]').replaceChildren()
      box.querySelectorAll('[data-result]').forEach(p=>p.textContent='')
    }
    const packet=q('[data-packet]')
    packet.onchange=()=>q('[data-result]').textContent=''
    box.oninput=e=>{
      const entry=e.target.closest('[data-entry]')
      if(entry && e.target.matches('[data-name],[data-page],[data-zone]')){
        const output=entry.querySelector('[data-crop]')
        if(output.childNodes.length)entry.querySelector('[data-reference]').value=''
        output.replaceChildren()
      }
    }
    let busy=false
    box.onclick=async event=>{
      const button=event.target.closest('button[data-action]')
      if(!button||busy)return
      const action=button.dataset.action
      const files=[...picker.files]
      const parent=button.closest('[data-entry]')
      const source=Number(parent?.dataset.entry)
      const original=all.find(e=>e.id===source)
      const preview=q('[data-preview]')
      busy=true
      q('[data-raster]').inert=true
      packet.disabled=picker.disabled=button.disabled=masks.disabled=true
      try {
        if(action==='simulate'){
          preview.onchange=null
          return await simulate(files,preview,q('[data-fields]').value,ctx)
        }
        if(action==='mask'){
          masks.oninput()
          check(files.length===1,'Choisissez une seule image ou un seul PDF.')
          const pages=await flattenedPages(files[0],masks.value)
          maskEditor(q('[data-raster]'),masks,pages,typeof canExport!=='function'||canExport())
          return
        }
        if(action==='png'||action==='pdf'){
          check(typeof canExport!=='function'||canExport(),'Export interdit pour ce compte.')
          const pages=[...q('[data-raster]').querySelectorAll('canvas')]
          check(!pages.some(c=>c.dataset.pending),'Terminez chaque masque en plaçant son second coin.')
          check(q('[data-ready]')?.checked&&maskPlan(masks.value,pages.length).some(p=>p.length),'Ajoutez au moins un masque puis confirmez la vérification de toutes les pages.')
          if(action==='pdf')download(await imagePdf(pages),'copie-expurgee.pdf')
          else{
            check(pages.length===1,'Utilisez le PDF pour conserver toutes les pages.')
            const png=await new Promise(resolve=>pages[0].toBlob(resolve,'image/png'))
            check(png,'Échec de création du PNG.')
            download(png,'copie-expurgee.png')
          }
          return
        }
        if(action==='export'){
          const data={version:1,source,files:original.files}
          download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),'manifeste-'+source+'.json')
          return
        }
        if(action==='check'||action==='verify'){
          const p=(parent||box).querySelector('[data-result]')
          p.textContent=''
          const diff=action==='verify'?await checkFolder(packet.files[0],files):compare(original.files,files.length?await manifest(files,true):[])
          p.textContent=diff.length?diff.map(r=>r.status+' · '+r.name).join(' / '):'Toutes les empreintes correspondent au manifeste.'
          return
        }
        check(writable,'Accès en lecture seule.')
        if(action==='read'){
          const get=k=>parent.querySelector('[data-'+k+']')
          const output=get('crop')
          const entry=original.files.find(f=>f.name===get('name').value)
          const zone=get('zone').value
          const previous=get('reference').value
          check(Number(get('page').value)===1,'Une image correspond à la page 1.')
          output.textContent='Lecture locale…'
          try{
            const {text,crop}=await readZone(files.find(f=>f.name===entry.name),entry,zoneText(zone))
            check(entry.name===get('name').value && zone===get('zone').value && previous===get('reference').value && Number(get('page').value)===1,'Saisie modifiée. Recommencez la lecture.')
            get('reference').value=text
            output.replaceChildren(crop,'Relisez la référence avant de l’enregistrer.')
          }catch(err){output.replaceChildren();throw err}
          return
        }
        let payload
        if(action==='link')payload={action,source,lotIds:[lot.id]}
        else if(action==='ocr'){
          const value=key=>parent.querySelector('[data-'+key+']').value
          payload={action,source,name:value('name'),page:Number(value('page')),zone:zoneText(value('zone')),reference:value('reference')}
        }else{
          const label=string(q('[data-label]').value)
          const lotIds=action==='orphan'?[]:[lot.id,...Array.from(q('[data-targets]').selectedOptions,o=>Number(o.value))]
          payload={action:'register',label,lotIds,files:await manifest(files)}
        }
        check(root.contains(box)&&box.isConnected,'Lot modifié. Recommencez depuis la fiche choisie.')
        await ctx.save(validate(payload,ctx))
      }catch(err){ctx.notify(err.message)}
      finally{busy=false;q('[data-raster]').inert=false;packet.disabled=picker.disabled=button.disabled=masks.disabled=false}
    }
  }
  globalThis.geofiles={render,validate,registry,manifest,compare,geoPackage,permittedLayers,shapefile,boundaries,kml,dxf,dxfSource,convertDxf,wgs84,redact,maskPlan,flattenedPages,imagePdf,checkFolder,readZone}
})()
