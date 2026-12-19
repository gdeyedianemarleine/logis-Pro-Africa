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
    let item=null
    for(let i=0;i+1<lines.length;i+=2){
      const tag=lines[i].trim(),value=lines[i+1].trim()
      if(tag==='0'){
        if(item?.closed&&item.layer&&item.vertices>=3)out.push(item)
        item=value==='LWPOLYLINE'?{layer:'',closed:false,vertices:0}:null
      }else if(item){
        if(tag==='8')item.layer=value
        if(tag==='70')item.closed=Boolean(Number(value)&1)
        if(tag==='10')item.vertices++
      }
    }
    return out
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
    const keys=new Set(rows.filter(r=>r.caseType==='documentPacket').flatMap(r=>(r.details.pages||'').split(' ').map(k=>Number(k.slice(0,-1)))))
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
    panel.innerHTML='<summary>Contrôler un plan ou un dossier exporté</summary><div class="stack"><small>Lecture locale sans création de lots. Bornes CSV (borne, rang, x, y, crs), composants Shapefile décompressés, KML, DXF texte, GeoPackage ou manifeste JSON et images. 16 Mo maximum.</small><label>Fichiers à examiner<input type="file" multiple></label><pre style="white-space:pre-wrap;max-height:280px;overflow:auto" role="status"></pre><button type="button" class="btn" hidden>Télécharger le contrôle JSON</button></div>'
    box.prepend(panel)
    const field=panel.querySelector('input'),status=panel.querySelector('pre'),btn=panel.querySelector('button')
    let run=0
    field.onchange=async()=>{
      const key=++run,files=Array.from(field.files),names=files.map(f=>lower(f.name))
      btn.hidden=true;status.textContent=''
      if(!files.length)return
      try{
        check(files.filter(f=>/\.(?:prj|json)$/i.test(f.name)).length<=1&&files.length<=16&&new Set(names).size===files.length&&files.reduce((a,f)=>a+f.size,0)<=16*1024*1024,'Fichiers trop volumineux, trop nombreux ou homonymes.')
        const find=ext=>files.find(f=>lower(f.name).endsWith('.'+ext))
        const first=files[0]
        let result
        if(find('json'))result=await verify(JSON.parse(await find('json').text()),files)
        else if(find('shp'))result=shape(names,await find('prj')?.text()||'')
        else if(files.length!==1)throw Error('Chargez un seul plan à la fois.')
        else if(find('csv'))result=survey(logisLotImport.csv(await first.text()))
        else if(find('gpkg'))result={couchesAdmissibles:layers(new Uint8Array(await first.arrayBuffer()),new Set(['lots','parcelles','bornes','ilots']))}
        else if(find('dxf'))result={polylignesFerméesÀQualifier:dxf(await first.text())}
        else if(find('kml'))result=kml(await first.text())
        else throw Error('Format non pris en charge.')
        if(run!==key)return
        const json=JSON.stringify(result,null,2)
        status.textContent=json
        btn.hidden=!canExport()
        btn.onclick=()=>canExport()&&save(new Blob([json],{type:'application/json'}),'controle-sig.json')
      }catch(e){if(run===key)status.textContent=e.message}
    }
  }
  globalThis.geoFiles={mount,verify,save,shape,layers,dxf,survey,kml,orphans}
})()
