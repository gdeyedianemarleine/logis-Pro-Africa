import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { existsSync,readFileSync } from 'node:fs'
import {createServer} from 'node:http'
import { createRequire } from 'node:module'
import './public/cases-core.js'
import './public/document-packet.js'
import './public/lot-import.js'
import './public/geo-files.js'
import "./public/geo-map.js"
const geo=globalThis.geofiles
const ctx={lot:{id:2},lots:[{id:2},{id:3}],records:[]}
const registration={action:'register',label:'Plan 007',lotIds:[2],files:[{name:'plan.pdf',size:2,sha256:'a'.repeat(64)}]}
const original={kind:'files',id:4,data:registration}

test('GEO041 · projection manquante, inconnue ou déclarée',async()=>{
  const bytes=new ArrayBuffer(100),h=new DataView(bytes)
  h.setUint32(0,9994)
  h.setUint32(24,50)
  h.setUint32(28,1000,true)
  const dbf=new Uint8Array(33)
  dbf[8]=33
  const files=[new File([bytes],'test.shp'),new File([bytes],'TEST.SHX'),new File([dbf],'test.dbf')]
  for(const prj of ['', 'EPSG:12345','PROJCS["Unknown",GEOGCS["WGS",AUTHORITY["EPSG","4326"]],UNIT["metre",1]]']){
    const input=prj?[...files,new File([prj],'test.prj')]:files
    assert.equal((await geo.shapefile(input)).status,'En attente de qualification')
  }
  assert.equal((await geo.shapefile([...files,new File(['EPSG:32630'],'test.prj')])).epsg,32630)
  await assert.rejects(geo.shapefile(files.slice(0,2)),/dbf/)
  const {zipSync}=createRequire(import.meta.url)('./public/fflate.min.js')
  const raw={'plan/test.shp':new Uint8Array(bytes),'plan/test.shx':new Uint8Array(bytes),'plan/test.dbf':dbf}
  const zip=zipSync(raw)
  const shape=packet=>geo.shapefile([new File([packet],'dossier.zip')])
  assert.equal((await shape(zip)).status,'En attente de qualification')
  raw['plan/test.prj']=new TextEncoder().encode('EPSG:32629')
  assert.equal((await shape(zipSync(raw,{level:0}))).epsg,32629)
  await assert.rejects(shape(zipSync({...raw,'../autre.shp':dbf})))
  await assert.rejects(shape(zip.slice(0,-1)))
  const corrupt=zipSync(raw,{level:0})
  corrupt[48]^=8
  await assert.rejects(shape(corrupt),/altérée/)
})

test('GEO042 · lecture SQLite des couches et sélection explicite',()=>{
  const db=new DatabaseSync(':memory:')
  db.exec("PRAGMA application_id=0x47504B47;CREATE TABLE gpkg_contents(table_name TEXT PRIMARY KEY,data_type TEXT);CREATE TABLE gpkg_geometry_columns(table_name TEXT,column_name TEXT,geometry_type_name TEXT,srs_id INTEGER)")
  for(const [name,type] of [['lots','POLYGON'],['quartiers','MULTIPOLYGON'],['arbres','POINT']]){
    db.exec('CREATE TABLE '+name+'(geom BLOB)')
    db.prepare('INSERT INTO gpkg_contents VALUES(?,?)').run(name,'features')
    db.prepare('INSERT INTO gpkg_geometry_columns VALUES(?,?,?,?)').run(name,'geom',type,32630)
  }
  const bytes=db.serialize()
  db.close()
  const layers=geo.geoPackage(new Uint8Array(bytes).buffer)
  assert.deepEqual(layers.map(l=>l.name),['lots','quartiers'])
  assert.deepEqual(geo.permittedLayers(layers,[]),[])
  assert.deepEqual(geo.permittedLayers(layers,['lots','arbres']),[{name:'lots',type:'POLYGON',srs:32630}])
  assert.throws(()=>geo.geoPackage(new ArrayBuffer(512)))
})

test('GEO043 · ordre numérique et affectation des colonnes de bornes',()=>{
  const rows=geo.boundaries('id;ordre;nord;est\nB10;10;3;5,2\nB2;2;1;2\nB1;01;2;9',['ordre','id','est','nord'])
  assert.deepEqual(rows.map(r=>r.label),['B1','B2','B10'])
  assert.equal(rows[2].x,5.2)
  assert.throws(()=>geo.boundaries('rang;borne;x;y\n1;B1;3;1\n01;B2;2;4'),/répété/)
  assert.throws(()=>geo.boundaries('rang;borne;x;y\n1;=A1;3;1'))
})

test('GEO044 · liens KML neutralisés et entités refusées',()=>{
  const kml='<kml><NetworkLink><Link><href>https://secret.invalid/</href></Link></NetworkLink><Point/><Polygon/></kml>'
  const result=geo.kml(kml)
  assert.deepEqual(result,{networkLinks:1,href:1,points:1,polygons:1,isolated:true})
  assert.throws(()=>geo.kml('<!DOCTYPE kml>'+kml),/entités/)
})

test('GEO045 · seules les polylignes fermées sont candidates en DXF',()=>{
  const lines=['0','SECTION','2','ENTITIES']
  for(const type of ['TEXT','DIMENSION','MTEXT','LWPOLYLINE'])lines.push('0',type,'8','plan','70','1','90','4')
  lines.push('0','LWPOLYLINE','8','plan','70','0','90','3','0','ENDSEC','0','EOF')
  assert.deepEqual(geo.dxf(lines.join('\n')),[{name:'plan',candidates:1,excluded:4}])
})

test('GEO046 · une référence OCR renvoie à sa pièce, sa page et sa zone',()=>{
  const linked={...ctx,records:[original]}
  const ref={action:'ocr',source:4,name:'plan.pdf',page:2,reference:'007',zone:[6,7,30,10]}
  assert.deepEqual(geo.registry([original,{id:5,kind:'files',data:geo.validate(ref,linked)}])[0].ocr,[ref])
  for(const invalid of [{source:1},{name:'autre.pdf'},{page:0},{zone:[85,0,16,2]}])assert.throws(()=>geo.validate({...ref,...invalid},linked))
})

test('GEO047 · un manifeste pour deux lots sans copie des octets',()=>{
  const data=geo.validate({...registration,lotIds:[2,3],raw:'octets'},ctx)
  assert.equal(data.raw,undefined)
  const records=[{...original,data}]
  assert.deepEqual(geo.registry(records)[0].lotIds,[2,3])
  assert.throws(()=>geo.validate(registration,{...ctx,records}),/déjà/)
  assert.throws(()=>geo.validate({...registration,lotIds:[2,999]},ctx),/agence/)
})

test('GEO048 · rapprochement privé sans mutation de la déclaration initiale',()=>{
  const data=geo.validate({...registration,lotIds:[]},ctx)
  const records=[{...original,data}]
  assert.deepEqual(geo.registry(records).filter(e=>!e.lotIds.length).map(e=>e.id),[4])
  const link=geo.validate({action:'link',source:4,lotIds:[2]},{...ctx,records})
  records.push({kind:'files',id:5,data:link})
  assert.deepEqual(geo.registry(records)[0].lotIds,[2])
  assert.deepEqual(data.lotIds,[])
  assert.throws(()=>geo.validate(link,{...ctx,records}),/déjà/)
})

const executablePath=process.env.CHROMIUM_PATH||'/usr/bin/chromium'
let chromium
try{chromium=createRequire(import.meta.url)('playwright').chromium}catch{}
const skip=!chromium||!existsSync(executablePath)

test('GEO049 · Chromium relit une copie opaque expurgée sans données annexes',{skip},async t=>{
  const browser=await chromium.launch({executablePath})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:360,height:740}})
  await page.setContent('<main class="geo560"></main>')
  await page.addScriptTag({path:'public/geo-files.js'})
  await page.addStyleTag({path:'public/geo-files.css'})
  const result=await page.evaluate(async()=>{
    geofiles.render({root:document.querySelector('main'),esc:String,lot:{id:2},lots:[],records:[],writable:false})
    const a=document.createElement('canvas')
    a.width=500
    a.height=200
    const c=a.getContext('2d')
    c.fillStyle='red'
    c.fillRect(0,0,a.width,a.height)
    c.fillStyle='white'
    c.fillText('secret',10,30)
    const png=await new Promise(r=>a.toBlob(r))
    const src=new File([png,'TEXTE_CACHE_1042'],'source.png',{type:'image/png'})
    const out=await geofiles.redact(src,[[0,0,50,100]])
    const copy=await new Promise(r=>out.toBlob(r))
    const read=await createImageBitmap(copy)
    c.drawImage(read,0,0)
    const covered=c.getImageData(0,0,250,200).data
    return {clean:covered.every((v,i)=>v===(i%4===3?255:0)),visible:c.getImageData(490,3,1,1).data[0],
      hidden:(await copy.text()).includes('TEXTE_CACHE_1042'),register:!!document.querySelector('[data-action=register]')}
  })
  assert.deepEqual(result,{clean:true,visible:255,hidden:false,register:false})
})

test('GEO050 · manifeste SHA-256 et signalement exhaustif des différences',async()=>{
  const files=[new File(['A'],'a'),new File(['B'],'b'),new File(['C'],'c')]
  const expected=await geo.manifest(files)
  assert.deepEqual(geo.compare(expected,expected),[])
  const actual=await geo.manifest([files[0],new File(['D'],'b'),new File(['X'],'x')])
  assert.deepEqual(geo.compare(expected,actual),[{name:'b',status:'Modifiée'},{name:'c',status:'Absente'},{name:'x',status:'Supplémentaire'}])
  assert.equal(geo.compare(expected,[]).length,3)
  const exported=new File([JSON.stringify({version:1,files:expected})],'manifeste.json')
  assert.deepEqual(await geo.checkFolder(exported,files),[])
  assert.deepEqual(await geo.checkFolder(exported,[new File([],'a'),...files.slice(1)]),[{name:'a',status:'Modifiée'}])
  assert.deepEqual(await geo.checkFolder(exported,[files[0]]),[{name:'b',status:'Absente'},{name:'c',status:'Absente'}])
  await assert.rejects(geo.checkFolder(new File(['{}'],'vide.json'),files),/Version/)
  await assert.rejects(geo.manifest([files[0],files[0]]),/même nom/)
})

test('Lecture OCR locale d’une zone vérifiée et isolation réseau du KML dans Chromium',{skip},async t=>{
  const server=createServer(({url},res)=>{
    if(url==='/'){
      res.setHeader('Content-Type','text/html')
      return res.end('<main class="geo560"></main>')
    }
    if(!/^\/ocr\/[\w-]+\.(?:min\.js|wasm\.js|traineddata)$/.test(url)){
      res.writeHead(404)
      return res.end()
    }
    res.setHeader('Content-Type',url.endsWith('.js')?'text/javascript':'application/octet-stream')
    res.end(readFileSync(new URL('./public'+url,import.meta.url)))
  })
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  t.after(()=>server.close())
  const browser=await chromium.launch({executablePath})
  t.after(()=>browser.close())
  const page=await browser.newPage()
  const remote=[]
  await page.route('https://**',route=>{remote.push(route.request().url());return route.abort()})
  await page.goto('http://127.0.0.1:'+server.address().port+'/')
  for(const path of ['ocr/tesseract.min.js','scan-engine.js','geo-files.js'])await page.addScriptTag({path:'public/'+path})
  const result=await page.evaluate(async()=>{
    const root=document.querySelector('main')
    const a=document.createElement('canvas')
    a.width=900
    a.height=300
    const c=a.getContext('2d')
    c.fillStyle='white'
    c.fillRect(0,0,a.width,a.height)
    c.font='bold 68px sans-serif'
    c.fillStyle='black'
    c.fillText('PARCELLE 12345',35,95)
    c.fillText('AUTRE 99999',35,250)
    const file=new File([await new Promise(r=>a.toBlob(r))],'source.png')
    const [entry]=await geofiles.manifest([file])
    const {text}=await geofiles.readZone(file,entry,[0,0,100,50])
    let refused=false
    try{await geofiles.readZone(new File(['autre'],'source.png'),entry,[0,0,100,50])}catch{refused=true}
    geofiles.render({root,esc:String,lot:{id:2},lots:[],records:[],writable:false})
    return {text,refused}
  })
  assert.match(result.text,/12345/)
  assert.doesNotMatch(result.text,/99999/)
  assert.equal(result.refused,true)
  await page.setInputFiles('[data-files]',{name:'test.kml',mimeType:'text/xml',buffer:Buffer.from('<kml><NetworkLink><href>https://example.invalid/test</href><img src="https://example.invalid/x"></NetworkLink></kml>')})
  await page.locator('[data-action=simulate]').evaluate(b=>b.click())
  await page.waitForFunction(()=>document.querySelector('[data-preview]').textContent.includes('NetworkLink 1'),null,{timeout:3000})
  assert.deepEqual(remote,[])
})

test('Registre SQLite · le lien multi-lots reste unique après relecture, une révision dépassée échoue',async t=>{
  await import('./public/land-rules.js')
  const {register}=await import('./geo-register.mjs')
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec('CREATE TABLE audit(action,kind,id,actor)')
  const lots=ctx.lots.map(l=>({...l,developmentId:4,number:String(l.id)}))
  const data={lots,developments:[{id:4,name:'Plan'}],mandates:[],caseFiles:[]}
  const service=register(db,kind=>data[kind])
  const user={id:2,name:'Direction',login:'gestion',role:'manager'}
  const input={lotId:2,kind:'files',data:{...registration,lotIds:[2,3]},revision:service.read(user).revision}
  service.append(input,user)
  assert.throws(()=>service.append(input,user),/modifié/)
  const records=service.read(user).records
  assert.equal(records.length,1)
  assert.deepEqual(geo.registry(records)[0].lotIds,[2,3])
  assert.equal(service.linked(3),true)
  assert.equal(db.prepare('SELECT count(*) n FROM audit').get().n,1)
})

function drawingDXF(unit=6){
  const e=389192.0394903797,n=585915.322082331
  const xy=[[e,n],[e+25,n],[e+25,n+20],[e,n+20]]
  const entity=(kind,name,flags=1,bulge=0)=>[0,kind,8,name,70,flags,90,4,...xy.flatMap(([x,y])=>[10,x,20,y,42,bulge])]
  return [0,'SECTION',2,'HEADER',9,'$INSUNITS',70,unit,0,'ENDSEC',
    0,'SECTION',2,'BLOCKS',...entity('LWPOLYLINE','Bloc'),0,'ENDSEC',
    0,'SECTION',2,'ENTITIES',...entity('DIMENSION','Limites'),...entity('TEXT','Texte'),
    ...entity('LWPOLYLINE','Limites'),...entity('LWPOLYLINE','Limites',0),...entity('LWPOLYLINE','Courbes',1,.1),
    0,'ENDSEC',0,'EOF'].join('\n')
}
test('GEO045 · qualification DXF et conversion UTM en WGS84 sur un lot existant',async t=>{
  const source=geo.dxfSource(drawingDXF())
  assert.deepEqual(source.items.filter(i=>i.points).map(i=>i.name),['Limites'])
  for(const [layer,id,crs] of [['Texte',1,'EPSG:32630'],['Courbes',2,'EPSG:32630'],['Limites',1,''],['Limites',1,'EPSG:4326']]){
    assert.throws(()=>geo.convertDxf(source,layer,id,crs))
  }
  assert.throws(()=>geo.convertDxf(geo.dxfSource(drawingDXF(2)),'Limites',1,'EPSG:32630'),/Unité/)
  const contour=geo.convertDxf(source,'Limites',1,'EPSG:32630')
  // Témoins indépendants établis avec PROJ, longitude puis latitude.
  assert.ok(Math.abs(contour[0][0]+4)<1e-8&&Math.abs(contour[0][1]-5.3)<1e-8)
  const [lon,lat]=geo.wgs84([720441.7015463903,884833.4739954319],'EPSG:32629')
  assert.ok(Math.abs(lon+7)<1e-8&&Math.abs(lat-8)<1e-8)
  assert.throws(()=>geo.wgs84([900000,10],'EPSG:32629'))
  const {register}=await import('./geo-register.mjs')
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec('CREATE TABLE audit(action,kind,id,actor)')
  const data={lots:[{id:2,developmentId:1,number:'007'}],developments:[{id:1}],mandates:[],caseFiles:[]}
  const store=register(db,k=>data[k]),user={id:1,name:'Direction',login:'direction',role:'manager'}
  store.append({lotId:2,kind:'map',data:{contour,provider:'DXF EPSG:32630',rights:'Interne'},revision:store.read(user).revision},user)
  const result=store.read(user)
  assert.equal(result.lots.length,1)
  assert.equal(result.records.length,1)
  assert.deepEqual(result.records[0].data.contour,contour)
})

test('GEO049 · deux pages PDF reconstruites sans texte, annotations ou métadonnées',{skip},async t=>{
  const requests=[]
  const server=createServer(({url},res)=>{
    requests.push(url)
    if(url==='/'){
      res.setHeader('Content-Type','text/html; charset=utf-8')
      return res.end('<main class="geo560"></main>')
    }
    if(!['/geo-files.js','/geo-pdf/pdf.min.mjs','/geo-pdf/pdf.worker.min.mjs'].includes(url)){
      res.writeHead(404)
      return res.end()
    }
    res.setHeader('Content-Type','text/javascript; charset=utf-8')
    res.end(readFileSync(new URL('./public'+url,import.meta.url)))
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const browser=await chromium.launch({executablePath})
  t.after(()=>browser.close())
  const raw=await browser.newPage()
  await raw.setContent('<title>CONFIDENTIEL</title><style>@page{size:300px 180px;margin:0}body{margin:0;background:red}div{break-before:page}</style><a href="https://example.org">SECRET</a><div>SECRET2</div>')
  const bytes=await raw.pdf({preferCSSPageSize:true,printBackground:true})
  const page=await browser.newPage({viewport:{width:360,height:820}})
  page.setDefaultTimeout(15000)
  await page.goto('http://127.0.0.1:'+server.address().port)
  await page.addScriptTag({url:'/geo-files.js'})
  await page.evaluate(()=>{
    window.alerts=[]
    geofiles.render({root:document.querySelector('main'),esc:String,lot:{id:2},lots:[],records:[],writable:false,notify:m=>alerts.push(m)})
  })
  await page.locator('[data-files]').setInputFiles({name:'test.pdf',mimeType:'application/pdf',buffer:bytes})
  await page.getByText(/Préparer une copie expurgée/).click()
  await page.fill('[data-masks]','1 0 0 50 100\n2 0 0 100 50')
  await page.click('[data-action=mask]')
  await page.waitForFunction(()=>window.alerts.length||document.querySelector('[data-ready]'))
  assert.deepEqual(await page.evaluate(()=>alerts),[])
  assert.equal(await page.locator('[data-raster] canvas').count(),2)
  await page.click('[data-action=pdf]')
  assert.equal(await page.evaluate(()=>alerts.length),1)
  await page.check('[data-ready]')
  const event=page.waitForEvent('download')
  await page.click('[data-action=pdf]')
  const download=await event
  const output=readFileSync(await download.path())
  assert.doesNotMatch(output.toString('latin1'),/CONFIDENTIEL|SECRET|example\.org|\/Font\b|\/Annots|\/OCProperties|\/Metadata|\/Info\b/)
  const verify=await page.evaluate(async source=>{
    const pdf=await import('/geo-pdf/pdf.min.mjs')
    const task=pdf.getDocument({data:Uint8Array.from(atob(source),s=>s.charCodeAt(0))})
    const doc=await task.promise
    const pages=[]
    for(let i=1;i<=doc.numPages;i++){
      const p=await doc.getPage(i)
      const canvas=document.createElement('canvas')
      const viewport=p.getViewport({scale:2})
      canvas.width=viewport.width;canvas.height=viewport.height
      const c=canvas.getContext('2d')
      await p.render({canvasContext:c,viewport}).promise
      pages.push({text:(await p.getTextContent()).items.length,notes:(await p.getAnnotations()).length,
        masked:[...c.getImageData(40,40,1,1).data],visible:[...c.getImageData(350,210,1,1).data]})
    }
    await task.destroy()
    return pages
  },output.toString('base64'))
  assert.equal(verify.length,2)
  for(const p of verify)assert.deepEqual(p,{text:0,notes:0,masked:[0,0,0,255],visible:[255,0,0,255]})
  assert.ok(requests.some(s=>s.endsWith('pdf.worker.min.mjs')))
  await page.fill('[data-masks]','2 5 5 5 5')
  assert.equal(await page.locator('[data-action=pdf]').count(),0)
})

test('GEO045 · parcours DXF du registre à la carte et aperçu PDF local sur téléphone',{skip,timeout:60000},async t=>{
  const {spawn}=await import('node:child_process')
  const {once}=await import('node:events')
  const server=spawn(process.execPath,['server.mjs'],{cwd:new URL('./',import.meta.url),
    env:{...process.env,NODE_ENV:'test',DB_PATH:':memory:',PORT:'0',HOST:'127.0.0.1'},stdio:['ignore','pipe','inherit']})
  t.after(()=>server.kill())
  const [line]=await once(server.stdout,'data',{signal:AbortSignal.timeout(20000)})
  const url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
  const browser=await chromium.launch({executablePath})
  t.after(()=>browser.close())
  const page=await browser.newPage({viewport:{width:360,height:800}})
  page.setDefaultTimeout(12000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto(url)
  await page.click('#demoAgency')
  await page.waitForSelector('.dash-hero')
  await page.evaluate(()=>go('lots'))
  await page.click('[data-action=geo560]')
  await page.locator('.geo560 [data-lot]').first().click()
  await page.click('.geo560 [data-tab=files]')
  await page.locator('[data-files]').setInputFiles({name:'preuve.dxf',mimeType:'application/dxf',buffer:Buffer.from(drawingDXF())})
  await page.getByText(/Simuler une source cartographique/).click()
  await page.click('[data-action=simulate]')
  assert.equal(await page.locator('[data-dxf-save]').count(),0)
  await page.selectOption('[data-dxf-layer]','0')
  await page.selectOption('[data-dxf-object]','1')
  await page.selectOption('[data-dxf-grid]','EPSG:32630')
  await page.fill('[data-dxf-rights]','Interne')
  await page.check('[data-dxf-check]')
  assert.ok(await page.evaluate(()=>['[data-dxf-result]','.geo-files','#dialog'].every(s=>document.querySelector(s).clientWidth>=document.querySelector(s).scrollWidth-1)))
  const request=page.waitForResponse(r=>r.url().endsWith('/api/geo560')&&r.request().method()==='POST')
  await page.click('[data-dxf-save]')
  const response=await request
  assert.equal(response.status(),200)
  assert.equal(response.request().postDataJSON().kind,'map')
  await page.locator('[data-dxf-save]').waitFor({state:'detached'})
  await page.click('.geo560 [data-tab=map]')
  const points=await page.inputValue('[data-map=draft]')
  assert.equal(points.split('\n').length,4)
  assert.match(points,/^-4 5\.3/)
  await page.click('.geo560 [data-tab=files]')
  const raw=await browser.newPage()
  await raw.setContent('<p>TEST</p>')
  const pdf=await raw.pdf()
  await page.locator('[data-files]').setInputFiles({name:'preuve.pdf',mimeType:'application/pdf',buffer:pdf})
  await page.getByText(/Préparer une copie expurgée/).click()
  await page.click('[data-action=mask]')
  const canvas=page.locator('[data-raster] canvas')
  await canvas.click({position:{x:4,y:4}})
  await canvas.click({position:{x:60,y:55}})
  assert.match(await page.inputValue('[data-masks]'),/^1 /)
  assert.deepEqual(errors,[])
})

// Import de lots et pièces du dossier, API geoFiles.
const intake=globalThis.geoFiles
test('GEO041 composant manquant, projection inconnue et projection déclarée',()=>{
 const names=['A.SHP','a.dbf','a.shx']
 assert.throws(()=>intake.shape(names.slice(1),''))
 assert.match(intake.shape(names,'').statut,/attente/)
 assert.match(intake.shape([...names,'a.prj'],'inconnu').statut,/attente/)
 assert.equal(intake.shape([...names,'a.prj'],'GEOGCS["WGS84",AUTHORITY["EPSG","4326"]]').projection,'EPSG:4326')
})
test('GEO042 GeoPackage · seules les couches explicitement admises sont proposées',async()=>{
 const {mkdtempSync,rmSync,readFileSync}=await import('node:fs')
 const {tmpdir}=await import('node:os')
 const {join}=await import('node:path')
 const folder=mkdtempSync(join(tmpdir(),'gpkg-'))
 try{
  const path=join(folder,'test.gpkg'),db=new DatabaseSync(path)
  db.exec("PRAGMA application_id=0x47504b47; CREATE TABLE gpkg_contents(table_name TEXT, data_type TEXT); INSERT INTO gpkg_contents VALUES ('lots','features'),('clients','features'),('bornes','tiles');")
  db.close()
  assert.deepEqual(intake.layers(readFileSync(path),new Set(['lots','bornes'])),['lots'])
 }finally{rmSync(folder,{recursive:true})}
})
test('GEO043 tri numérique par rang et rejet des doublons',()=>{
 const rows=logisLotImport.csv('borne;rang;x;y;crs\nB10;10;0;0;WGS84\nB2;2;2;5;WGS84\nB1;1;1;1;WGS84')
 assert.deepEqual(intake.survey(rows)[0].points.map(p=>p.borne),['B1','B2','B10'])
 assert.throws(()=>intake.survey([...rows,rows[1]]),/Doublon/)
})
test('GEO044 KML avec entité externe refusé avant lecture',()=>{
 assert.throws(()=>intake.kml('<!DOCTYPE kml SYSTEM "https://exemple.invalid">'),/interdites/)
})
test('GEO045 DXF exclut textes, cotes et polylignes ouvertes',()=>{
 const data=['TEXT','DIMENSION','LWPOLYLINE'].map(name=>'0\n'+name+'\n8\nL\n70\n1\n10\n1\n10\n2\n10\n3\n').join('')+'0\nLWPOLYLINE\n8\nL\n70\n0\n0\nEOF'
 assert.equal(intake.dxf(data).length,1)
})
test('GEO046 OCR · origine dans la page et rectangle dans les limites',()=>{
 assert.ok(logisPacket.validZone('1R:10:5:70:15',['1R']))
 assert.ok(!logisPacket.validZone('1V:10:5:70:15',['1R']))
 assert.ok(!logisPacket.validZone('1R:10:5:95:15',['1R']))
})
test('GEO047 un original, deux lots et refus d’un lien absent',()=>{
 const details={reference:'A',version:1,signed:'2025-03-01',pages:'1R',hashes:'a'.repeat(64),order:'Validé'}
 const run=planLots=>caseTools.review(caseTools.find('documentPacket'),{...details,planLots},{record:{id:6},state:{lots:[{id:1},{id:2}]},today:'2026-01-01'}).errors
 assert.deepEqual(run('1,2'),[])
 assert.ok(run('1,3').length)
})
test('GEO048 file de rapprochement des scans visibles',()=>{
 assert.deepEqual(intake.orphans([{id:1,hasImages:true},{id:2,hasImages:true}],[{caseType:'documentPacket',details:{pages:'2V'}}]),[1])
})
test('GEO050 distinction des originaux modifiés, absents et conformes',async()=>{
 const sha256=await logisPacket.digest('data:image/png;base64,YQ==')
 const files=[new File(['a'],'1R.png'),new File(['b'],'2R.png')]
 const report=await intake.verify({format:'LPA-1',pages:['1R.png','2R.png','3R.png'].map(name=>({name,sha256}))},files)
 assert.deepEqual(report.map(r=>r.état),['Conforme','Modifiée','Absente'])
})
