// Lecture de fichiers SIG et DAO dans leur projection d’origine · GeoJSON, KML, KMZ, Shapefile et DXF, texte ou binaire. Ni écran, ni réseau.
;(()=>{
  const fail=m=>{throw Error(m)}
  const CRS={4326:['WGS 84, longitude et latitude'],32630:['WGS 84, UTM 30 Nord',30,'wgs84'],32629:['WGS 84, UTM 29 Nord',29,'wgs84'],2041:['Abidjan 1987, UTM 30 Nord',30,'abidjan87'],2043:['Abidjan 1987, UTM 29 Nord',29,'abidjan87'],2040:['Locodjo 1965, UTM 30 Nord',30,'locodjo65'],2042:['Locodjo 1965, UTM 29 Nord',29,'locodjo65']}
  function convert(epsg){
    const c=CRS[epsg];if(!c)fail('Choisissez la projection du fichier.')
    if(!c[1])return p=>p
    const old=landCore.datums[c[2]].ellipsoid
    return ([x,y])=>{if(!(x>1e5&&x<9e5&&y>4e5&&y<13e5))fail('Coordonnées incompatibles avec « '+c[0]+' ». Vérifiez la projection et l’ordre X, Y.');return landCore.toWgs84(...landCore.fromUtm(x,y,c[1],old),c[2])}
  }
  // Projection déclarée par le fichier .prj. Inconnue : la personne choisit, rien n’est supposé.
  function projection(wkt){
    const t=String(wkt||''),code=/(?:AUTHORITY|ID)\s*\[\s*"EPSG"\s*,\s*"?(\d+)"?\s*\]\s*\]\s*$/i.exec(t)?.[1];if(CRS[code])return +code
    const zone=/UTM[ _]*zone[ _]*(29|30)[ _]*N/i.exec(t)?.[1],datum=/abidjan/i.test(t)?'abidjan87':/locodjo/i.test(t)?'locodjo65':/WGS[ _]*(?:19)?84/i.test(t)?'wgs84':null
    if(zone&&datum&&/^PROJ/i.test(t.trim()))return +Object.keys(CRS).find(k=>CRS[k][1]===+zone&&CRS[k][2]===datum)
    return /^GEOG/i.test(t.trim())&&datum==='wgs84'?4326:null
  }
  const utf=b=>new TextDecoder('utf-8').decode(b)
  function unzip(bytes,want){
    let total=0;try{return fflate.unzipSync(bytes,{filter:f=>{if(!want.test(f.name)||/(^|\/)(__MACOSX|\._)/.test(f.name))return false;total+=f.originalSize;if(total>64<<20)throw Error('Archive trop volumineuse une fois ouverte : 64 Mo au maximum.');return true}})}
    catch(e){if(/volumineuse/.test(e.message))throw e;fail('Archive ZIP illisible.')}
  }
  // Attributs dBase · seule la colonne qui nomme l’élément est utile au registre.
  function names(dbf,cpg){
    if(!dbf||dbf.length<33)return []
    const v=new DataView(dbf.buffer,dbf.byteOffset,dbf.length),n=v.getUint32(4,true),head=v.getUint16(8,true),width=v.getUint16(10,true),fields=[];let at=1
    for(let o=32;o+32<=head&&dbf[o]!==13;o+=32){fields.push({name:utf(dbf.subarray(o,o+11)).replace(/\0.*$/s,'').toUpperCase(),at,size:dbf[o+16],type:String.fromCharCode(dbf[o+11])});at+=dbf[o+16]}
    const f=['NOM','NAME','DESIGNATIO','DESIGNATION','LIBELLE','LOT','NUM_LOT','NUMERO','ID'].map(k=>fields.find(x=>x.name===k)).find(Boolean)||fields.find(x=>x.type==='C');if(!f||!width)return []
    let d;try{d=new TextDecoder(/utf-?8/i.test(cpg||'')?'utf-8':'windows-1252')}catch{d=new TextDecoder()}
    return Array.from({length:Math.min(n,Math.floor((dbf.length-head)/width))},(_,i)=>{const o=head+i*width+f.at;return d.decode(dbf.subarray(o,o+f.size)).replace(/\0/g,'').trim()})
  }
  const turn=r=>r.reduce((n,p,i)=>{const q=r[(i+1)%r.length];return n+(p[0]-r[0][0])*(q[1]-r[0][1])-(q[0]-r[0][0])*(p[1]-r[0][1])},0)
  function shp(bytes,labels=[]){
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length),bad='Fichier .shp illisible ou incomplet.';if(bytes.length<100||v.getInt32(0)!==9994)fail(bad)
    const items=[];let holes=0,index=0
    for(let o=100;o+12<=bytes.length;index++){
      const size=v.getInt32(o+4)*2,end=o+8+size;if(size<4||end>bytes.length)fail(bad)
      const type=v.getInt32(o+8,true)%10,name=(labels[index]||'Élément '+(index+1)).slice(0,200),pt=p=>[v.getFloat64(p,true),v.getFloat64(p+8,true)],p=o+12
      try{
        if(type===1)items.push({name,form:'Point',pts:[pt(p)]})
        else if(type===8){const n=v.getInt32(p+32,true);for(let i=0;i<n;i++)items.push({name:name+' ('+(i+1)+')',form:'Point',pts:[pt(p+36+16*i)]})}
        else if(type===3||type===5){
          const parts=v.getInt32(p+32,true),n=v.getInt32(p+36,true),start=p+40+4*parts;if(parts<1||parts>1e5||start+16*n>end)fail(bad)
          const lines=Array.from({length:parts},(_,i)=>{const a=v.getInt32(p+40+4*i,true),b=i+1<parts?v.getInt32(p+44+4*i,true):n;return Array.from({length:b-a},(_,k)=>pt(start+16*(a+k)))}).filter(l=>l.length>1)
          // Sens horaire : contour extérieur. Sens inverse : vide intérieur, compté mais non enregistré.
          const outer=type===3?lines:lines.filter(l=>turn(l)<=0),kept=outer.length?outer:lines;holes+=lines.length-kept.length
          const at=items.length;kept.forEach((l,i)=>items.push({name:name+(kept.length>1?' ('+(i+1)+')':''),form:type===3?'Ligne':'Surface',pts:l,...(kept.length>1?{set:String(index)}:{})}))
          // Un vide appartient à la partie qui le contient.
          if(type===5)for(const h of lines.filter(l=>!kept.includes(l))){const x=items.slice(at).find(x=>landGeo.inside(h[0],x.pts))||items[at];x.holes=(x.holes||0)+1}
        }else if(type!==0)fail('Géométrie Shapefile non prise en charge.')
      }catch(e){if(e instanceof RangeError)fail(bad);throw e}
      o=end
    }
    return {items,holes}
  }
  // DXF · polylignes, lignes et points. Les blocs et les courbes sont comptés, jamais devinés.
  function dxf(text){
    if(/^AutoCAD Binary DXF/.test(text))fail('DXF binaire abîmé par une conversion en texte. Chargez le fichier d’origine.')
    const l=text.split(/\r?\n/),items=[];let on=false,poly=null,skipped=0,arcs=0;const counts=new Map()
    if(!/^\s*EOF\s*$/m.test(text)||!/ENTITIES/.test(text))fail('Fichier DXF incomplet. Enregistrez-le en DXF texte.')
    const add=(layer,form,pts)=>{const n=(counts.get(layer)||0)+1;counts.set(layer,n);items.push({name:(layer+' '+n).slice(0,200),form,pts})}
    const close=()=>{if(poly&&poly.pts.length>1)add(poly.layer,poly.closed?'Surface':'Ligne',poly.pts);poly=null}
    for(let i=0;i+1<l.length;){
      if(l[i].trim()!=='0'){i+=2;continue}
      const type=l[i+1].trim(),f=[];i+=2;while(i+1<l.length&&l[i].trim()!=='0'){f.push([+l[i],l[i+1].trim()]);i+=2}
      const g=c=>f.find(x=>x[0]===c)?.[1],num=c=>Number(g(c))
      if(type==='SECTION'){on=g(2)==='ENTITIES';continue}if(type==='ENDSEC'){close();on=false;continue}
      if(!on)continue
      const layer=g(8)||'0'
      if(type==='VERTEX'){if(poly){poly.pts.push([num(10),num(20)]);if(num(42))arcs++}continue}
      if(type==='SEQEND'){close();continue}
      close()
      if(type==='POLYLINE')poly={layer,closed:!!(num(70)&1),pts:[]}
      else if(type==='LWPOLYLINE'){const xs=f.filter(x=>x[0]===10),ys=f.filter(x=>x[0]===20);if(f.some(x=>x[0]===42&&Number(x[1])))arcs++;if(xs.length>1&&xs.length===ys.length)add(layer,num(70)&1?'Surface':'Ligne',xs.map((x,k)=>[Number(x[1]),Number(ys[k][1])]));else skipped++}
      else if(type==='LINE')add(layer,'Ligne',[[num(10),num(20)],[num(11),num(21)]])
      else if(type==='POINT')add(layer,'Point',[[num(10),num(20)]])
      else skipped++
    }
    // Une polyligne revenue à son départ est une surface.
    for(const x of items)if(x.form==='Ligne'&&x.pts.length>3&&Math.hypot(x.pts[0][0]-x.pts.at(-1)[0],x.pts[0][1]-x.pts.at(-1)[1])<.005)x.form='Surface'
    return {items,holes:0,skipped,arcs}
  }
  // files : [{name, bytes}]. epsg choisi par la personne, utilisé seulement si le fichier ne dit rien.
  function read(files,epsg=null){
    const main=files.find(f=>/\.(shp|zip|kmz|kml|geojson|json|dxf)$/i.test(f.name));if(!main)fail('Format attendu : GeoJSON, KML, KMZ, Shapefile ou DXF. Un DWG s’enregistre d’abord en DXF.')
    const ext=main.name.split('.').pop().toLowerCase();let got,own=null
    if(ext==='kmz'){const z=unzip(main.bytes,/\.kml$/i),k=Object.keys(z).sort((a,b)=>a.split('/').length-b.split('/').length)[0];if(!k)fail('Aucun fichier KML dans cette archive KMZ.');return {...landGeo.kml(utf(z[k])),epsg:4326,declared:true}}
    if(ext==='kml')return {...landGeo.kml(utf(main.bytes)),epsg:4326,declared:true}
    if(ext==='geojson'||ext==='json'){
      const text=utf(main.bytes);let name='';try{name=String(JSON.parse(text)?.crs?.properties?.name||'')}catch{}
      own=!name||/CRS84$/i.test(name)?4326:+(/(\d{4,5})$/.exec(name)?.[1]||0);if(!CRS[own])fail('Projection « '+name.slice(0,60)+' » non prise en charge. Exportez le fichier en WGS 84.')
      return {...landGeo.geojson(text,own===4326?undefined:convert(own)),epsg:own,declared:!!name}
    }
    if(ext==='dxf')got=dxf(globalThis.dxfBinary?dxfBinary.text(main.bytes):utf(main.bytes))
    else{
      const set=ext==='zip'?Object.entries(unzip(main.bytes,/\.(shp|dbf|prj|cpg)$/i)).map(([name,bytes])=>({name,bytes})):files,list=set.filter(f=>/\.shp$/i.test(f.name))
      if(list.length!==1)fail(list.length?'Une seule couche Shapefile par import.':'Aucun fichier .shp dans cette archive.')
      const base=list[0].name.slice(0,-4).toLowerCase(),part=e=>set.find(f=>f.name.toLowerCase()===base+'.'+e)?.bytes
      if(ext==='shp'&&!part('dbf')&&files.length===1)fail('Choisissez ensemble les fichiers .shp, .dbf et .prj, ou une archive ZIP.')
      got=shp(list[0].bytes,names(part('dbf'),part('cpg')&&utf(part('cpg'))));own=part('prj')?projection(utf(part('prj'))):null
    }
    const code=own||epsg;if(!code)return {need:true,count:got.items.length,skipped:got.skipped||0,arcs:got.arcs||0}
    return {...landGeo.collect(got.items.map(x=>({...x,props:{}})),got.holes,convert(code)),epsg:code,declared:!!own,skipped:got.skipped||0,arcs:got.arcs||0}
  }
  globalThis.landFiles=Object.freeze({CRS,read,projection,convert})
})()
