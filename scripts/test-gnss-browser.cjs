// Récepteur GNSS, post-traitement RTKLIB et visite 360° · parcours à deux largeurs.
// Le port série et le Bluetooth sont des doublures d’essai : aucun récepteur réel n’est branché ici.
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {chromium}=require('playwright')
const {createServer}=require('node:http')
const {once}=require('node:events')
// Station d’essai locale · trame 1005 publiée en exemple dans la norme RTCM 10403.
const FRAME=Buffer.from('D300133ED7D30202980EDEEF34B4BD62AC0941986F33360B98','hex')
async function caster(){
  const seen=[],open=new Set(),server=require('node:net').createServer(s=>{open.add(s);let text='',done=false;s.on('error',()=>{});s.on('close',()=>open.delete(s));s.on('data',c=>{text+=c;if(done||!text.includes('\r\n\r\n'))return;done=true;seen.push(text)
    if(!text.startsWith('GET /ABJ1 '))return s.end('SOURCETABLE 200 OK\r\n\r\nSTR;ABJ1;Abidjan;RTCM 3.2;1005(10);2;GPS;Essai;CIV;5.36;356.05;1;0;T;none;B;N;9600;\r\nSTR;LOIN;Ailleurs;RTCM 3.2;;2;GPS;Essai;CIV;9.4;-5.6;0;0;T;none;N;N;9600;\r\nENDSOURCETABLE\r\n')
    if(!text.includes(Buffer.from('geo:mot-de-passe').toString('base64')))return s.end('HTTP/1.0 401 Unauthorized\r\n\r\n')
    s.write('ICY 200 OK\r\n\r\n');const beat=setInterval(()=>s.write(FRAME),100);s.on('close',()=>clearInterval(beat))})})
  server.listen(0,'127.0.0.1');await once(server,'listening');return {port:server.address().port,seen,open,cut(){for(const s of open)s.destroy()},close(){this.cut();server.close()}}
}
const fixture=n=>join(__dirname,'../fixtures/gnss',n)
const real=readFileSync(fixture('f9p-autonome.nmea'),'latin1').split('\n').filter(l=>l.startsWith('$')).slice(0,70).join('\r\n')+'\r\n'

function doubles(){
  const enc=new TextEncoder()
  class Port extends EventTarget{
    constructor(){super();this.opens=0;this.readable=null}
    getInfo(){return {usbVendorId:0x1546,usbProductId:0x01a9}}
    async open(o){if(this.absent)throw new DOMException('absent','NetworkError');this.baud=o.baudRate;this.opens++;this.wrote=[];this.writable=new WritableStream({write:c=>{this.wrote.push(...c)}});this.readable=new ReadableStream({start:c=>{this.c=c}})}
    async close(){this.readable=null}
    send(t){this.c.enqueue(enc.encode(t))}
    cut(){this.absent=true;const c=this.c;this.readable=null;c.error(new DOMException('perdu','NetworkError'))}
  }
  const port=globalThis.fakePort=new Port()
  Object.defineProperty(navigator,'serial',{configurable:true,value:{requestPort:async o=>{port.asked=o;return port},getPorts:async()=>port.absent?[]:[port]}})
  const flow=new EventTarget();const inlet={properties:{writeWithoutResponse:true},writeValueWithoutResponse:async b=>{(globalThis.fakeBle.wrote??=[]).push([...b])}};flow.startNotifications=async()=>{globalThis.fakeBle.on=true}
  const device=new EventTarget();device.name='Récepteur BLE'
  device.gatt={connect:async()=>({getPrimaryService:async s=>{if(!String(s).startsWith('6e400001'))throw Error();return {getCharacteristic:async c=>c.startsWith('6e400002')?inlet:flow}}}),disconnect(){device.ongattserverdisconnected?.()}}
  globalThis.fakeBle={send(t){for(let i=0;i<t.length;i+=20){flow.value=new DataView(enc.encode(t.slice(i,i+20)).buffer);flow.dispatchEvent(new Event('characteristicvaluechanged'))}}}
  Object.defineProperty(navigator,'bluetooth',{configurable:true,value:{requestDevice:async()=>device}})
}

async function run(width){
  const {application}=await import('../server.mjs')
  const app=await application(':memory:')
  const http=createServer((req,res)=>app.respond(req,res).catch(e=>res.writeHead(e.status||500,{'Content-Type':'application/json'}).end(JSON.stringify({error:e.message}))))
  const station=await caster();process.env.LOGIS_PRIVATE_HOSTS='127.0.0.1:'+station.port
  let browser
  try{
    http.listen(0,'127.0.0.1');await once(http,'listening')
    const base='http://127.0.0.1:'+http.address().port
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
    const errors=[],open=async init=>{
      const context=await browser.newContext({viewport:{width,height:850},serviceWorkers:'block',acceptDownloads:true,locale:'fr-FR'}),page=await context.newPage()
      await page.addInitScript(init);page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/ERR_|Failed to load/.test(m.text()))errors.push(m.text())})
      await page.goto(base);await page.click('#demoLand');await page.waitForSelector('[data-pilot]');return page
    }
    const look=async(page,name)=>{
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' déborde à '+width)
      const small=await page.evaluate(()=>[...document.querySelectorAll('.gn button,.gn label.btn,.gn select,.pv button,.pv label.btn')].filter(x=>x.offsetParent&&x.getBoundingClientRect().height<41.5).map(x=>x.outerHTML.slice(0,80)));assert.deepEqual(small,[],name)
      if(process.env.SHOTS)await page.screenshot({animations:'disabled',path:process.env.SHOTS+'/g'+width+'-'+name+'.png',fullPage:true})
    }
    const saved=page=>page.waitForFunction(()=>!landGrid.pending()),rows=(page,s)=>page.evaluate(k=>landGrid.ctx().rows(k),s)

    // 1 · Navigateur sans Web Serial ni Web Bluetooth.
    const plain=await open(()=>{for(const k of ['serial','bluetooth'])Object.defineProperty(navigator,k,{configurable:true,value:undefined})})
    await plain.evaluate(()=>landGnss.tab('recepteur'));await plain.getByText('Ce navigateur ne peut pas lire un récepteur').waitFor();assert.equal(await plain.locator('[data-serial],[data-ble]').count(),0);await look(plain,'incompatible');await plain.close()

    // 2 · Port série : vraies trames autonomes refusées, puis trames fixes construites pour l’essai.
    const page=await open(doubles);await page.evaluate(()=>landGnss.tab('recepteur'))
    await page.selectOption('[name=debit]','38400');await page.click('[data-serial]');await page.getByText('Connecté, en attente de trames').waitFor()
    assert.deepEqual(await page.evaluate(()=>[fakePort.baud,fakePort.asked.allowedBluetoothServiceClassIds[0]]),[38400,'00001101-0000-1000-8000-00805f9b34fb'])
    await page.evaluate(t=>fakePort.send(t),real);await page.locator('.gn-now strong',{hasText:'Autonome'}).waitFor();await page.locator('.gn-why',{hasText:'solution fixe RTK exigée'}).waitFor();await page.locator('dd',{hasText:'hors des fuseaux'}).or(page.getByText('Position hors des fuseaux')).first().waitFor();await look(page,'autonome')
    const send=(from,n,q=4,h='0.008',via='fakePort')=>page.evaluate(([from,n,q,h,via])=>{for(let i=0;i<n;i++){const t='1010'+String(from+i).padStart(2,'0')+'.00',s=b=>'$'+b+'*'+gnssCore.checksum(b)+'\r\n';globalThis[via].send(s(`GNRMC,${t},A,0521.5960000,N,00357.0720000,W,0.0,,231226,,,R`)+s(`GNGGA,${t},0521.59600${i%3}0,N,00357.0720000,W,${q},14,0.70,12.34${i%3},M,25.100,M,1.0,0001`)+s('GNGSA,A,3,01,02,03,04,05,,,,,,,,1.20,0.70,1.00')+s(`GNGST,${t},,,,,${h},${h},0.015`))}},[from,n,q,h,via])
    await send(0,2);await page.locator('.gn-now strong',{hasText:'Fixe RTK'}).waitFor();await page.getByText('Le signal respecte vos seuils.').waitFor()
    // Corrections par Internet : liste, mauvais mot de passe, flux écrit dans le récepteur, coupure, arrêt.
    await page.fill('[name=hote]','127.0.0.1');await page.fill('[name=porthote]',String(station.port));await page.click('[data-ntriplist]');await page.locator('[data-ntrippick="LOIN"]').waitFor();assert.equal(await page.locator('[data-ntrippick]').first().getAttribute('data-ntrippick'),'ABJ1','le plus proche d’abord');await look(page,'points-montage')
    await page.click('[data-ntrippick="ABJ1"]');assert.equal(await page.inputValue('[name=montage]'),'ABJ1');await page.fill('.gn [name=user]','geo');await page.fill('.gn [name=password]','faux');await page.click('[data-ntripgo]');await page.locator('[data-ntripstate]',{hasText:'refuse l’identifiant'}).waitFor()
    await page.fill('.gn [name=password]','mot-de-passe');await page.click('[data-ntripgo]');await page.getByText('Corrections reçues').waitFor();await page.locator('[data-ntripstate]',{hasText:'n° 2003'}).waitFor();await page.locator('[data-ntripstate]',{hasText:'plus de 30 km'}).waitFor()
    assert.equal(Buffer.from(await page.evaluate(()=>fakePort.wrote.slice(0,25))).toString('hex'),FRAME.toString('hex'));assert.match(station.seen.at(-1),/Authorization: Basic/);assert.ok(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes('mot-de-passe'))
    await look(page,'corrections');station.cut();await page.locator('[data-ntripstate]',{hasText:'1 reprise'}).waitFor();await page.getByText('Corrections reçues').waitFor();await page.click('[data-ntripstop]');await page.locator('[data-ntripgo]').waitFor();for(let i=0;i<100&&station.open.size;i++)await page.waitForTimeout(20);assert.equal(station.open.size,0)
    // Enregistrement brut : les octets reçus, tels quels.
    await page.click('[data-tapego]');await page.evaluate(()=>fakePort.c.enqueue(new Uint8Array([0xb5,0x62,2,0x15,0,1,255])));await send(2,1);await page.locator('[data-tapesize]',{hasText:'RAWX présentes'}).waitFor();await page.click('[data-tapestop]');const [raw]=await Promise.all([page.waitForEvent('download'),page.click('[data-tapesave]')]);assert.match(raw.suggestedFilename(),/^gnss-\d{8}-\d{6}\.ubx$/);const bytes=readFileSync(await raw.path());assert.equal(bytes.subarray(0,7).toString('hex'),'b56202150001ff');assert.match(bytes.toString('latin1'),/GNGGA,101002\.00/);await look(page,'brut')
    await page.fill('[name=nom]','GN-009');await page.fill('[name=code]','BD');await page.fill('[name=epoques]','5')
    await page.click('[data-measure]');await send(3,2);await send(5,2,5);await page.locator('[data-progress]',{hasText:'refusée'}).waitFor();await look(page,'mesure')
    // Un rafraîchissement ne perd ni la liaison, ni la mesure, ni la saisie.
    await page.evaluate(()=>refreshView());assert.equal(await page.inputValue('[name=nom]'),'GN-009');await send(8,4);await page.getByText('Mesure terminée').waitFor();await look(page,'resultat')
    await page.click('[data-keep]');await saved(page);let p=(await rows(page,'points')).at(-1)
    assert.equal(p.nom,'GN-009');assert.equal(p.statut,'Fix');assert.ok(Math.abs(p.z-10.341)<.002);assert.match(p.note,/GNSS direct · 2026-12-23 10:10:\d\d UTC · 5 époques/);assert.equal(await page.inputValue('[name=nom]'),'GN-010')

    // 3 · Coupure pendant une mesure : abandon, reprise seule, puis enregistrement hors ligne.
    await page.click('[data-measure]');await send(20,2);await page.evaluate(()=>fakePort.cut());await page.getByText('Liaison coupée, nouvelle tentative').waitFor();await page.waitForFunction(()=>document.querySelector('[data-measure]')?.disabled)
    await page.evaluate(()=>{fakePort.absent=false});await page.getByText('Connecté, en attente de trames').waitFor();await send(24,1);await page.locator('[data-measure]:not([disabled])').waitFor();await page.getByText('1 coupure').waitFor()
    await page.context().setOffline(true);await page.click('[data-measure]');await send(25,6);await page.click('[data-keep]');assert.ok(await page.evaluate(()=>landGrid.pending())>0)
    await page.context().setOffline(false);await page.evaluate(()=>dispatchEvent(new Event('online')));await saved(page);await page.waitForFunction(()=>landGrid.ctx().rows('points').some(p=>p.nom==='GN-010'&&p.id>0))
    await page.click('[data-close]');await page.locator('[data-ble]').waitFor()

    // 4 · Bluetooth basse consommation, par paquets de 20 octets.
    await page.click('[data-ble]');await page.waitForFunction(()=>globalThis.fakeBle.on);await send(40,2,5,'0.200','fakeBle');await page.locator('.gn-now strong',{hasText:'Flottant RTK'}).waitFor();await page.click('[data-ntripgo]');await page.waitForFunction(()=>globalThis.fakeBle.wrote?.length>3);assert.deepEqual(await page.evaluate(()=>[fakeBle.wrote[0].length,fakeBle.wrote[1].length]),[20,5]);await page.click('[data-close]')

    // 5 · Fichier NMEA réel : tout est refusé avec les seuils stricts.
    await page.evaluate(()=>landGnss.tab('fichier'));await page.setInputFiles('[data-nmea]',fixture('f9p-autonome.nmea'));await page.getByText('Autonome · 29').waitFor();await page.click('[data-average]');await page.locator('[data-results]',{hasText:'Refusé'}).waitFor();assert.equal(await page.locator('[data-store]').count(),0);await look(page,'fichier')

    // 6 · RINEX réel, RTKLIB dans le navigateur, statique puis cinématique.
    await page.evaluate(()=>landGnss.tab('rinex'));await page.click('[data-compute]');await page.getByText('Ajoutez les fichiers du mobile').first().waitFor()
    await page.setInputFiles('[data-rinex=mobile]',fixture('07590920.05o.gz'));await page.setInputFiles('[data-rinex=base]',fixture('30400920.05o.gz'));await page.setInputFiles('[data-rinex=nav]',fixture('30400920.05n.gz'));await page.getByText('30400920.05n.gz').waitFor()
    await page.locator('[data-sys=E]').uncheck();await page.selectOption('[name=format]','xyz');for(const [k,v] of [['a','-3978241.958'],['b','3382840.234'],['c','3649900.853'],['source','makefile RTKLIB']])await page.fill(`.gn [name=${k}]`,v)
    await page.click('[data-compute]');await page.locator('[data-results]').waitFor();assert.match(await page.locator('[data-results]').innerText(),/35\.16086596\d, 139\.61384301\d/);assert.equal(await page.locator('[data-results] tbody .lp-tone').innerText(),'Fixe');assert.match(await page.locator('[data-results]').innerText(),/Fixe · 100 %/);await look(page,'rinex')
    const [pos]=await Promise.all([page.waitForEvent('download'),page.click('[data-pos]')]);assert.match(readFileSync(await pos.path(),'utf8'),/RTKLIB ver\.2\.4\.3/)
    await page.selectOption('[name=mode]','kinematic');await page.fill('[name=windows]','A ; 00:10:00 ; 00:15:00\nB ; 22:00:00 ; 22:01:00');await page.click('[data-compute]');await page.getByText('Aucune époque dans cet intervalle').waitFor();await look(page,'ppk')

    // 7 · Visite 360° : photo réelle, navigation, point d’intérêt, image absente et mauvais fichier.
    await page.evaluate(()=>go('foncier-visites'));await page.selectOption('[data-bien]',{index:1});await page.fill('[name=titre]','Depuis le chemin');await page.fill('[name=cap]','90')
    await page.setInputFiles('[data-add]',{name:'carre.png',mimeType:'image/png',buffer:Buffer.from(await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=1200;return c.toDataURL().split(',')[1]}),'base64')});await page.getByText('Image équirectangulaire attendue').first().waitFor()
    assert.equal(await page.inputValue('[name=titre]'),'Depuis le chemin');await page.setInputFiles('[data-add]',fixture('panorama.jpg'));await page.locator('[data-info]',{hasText:'Cap 90°'}).waitFor();await saved(page)
    const canvas=page.locator('.pv-stage canvas'),view=()=>page.evaluate(()=>landPano.view()),shot=async()=>(await canvas.screenshot()).length;assert.ok(await shot()>60000,'image visible')
    await canvas.focus();await page.keyboard.press('ArrowRight');assert.ok((await view()).yaw>5);const box=await canvas.boundingBox();await page.mouse.move(box.x+200,box.y+120);await page.mouse.down();await page.mouse.move(box.x+100,box.y+120,{steps:4});await page.mouse.up();assert.ok((await view()).yaw>15)
    await page.keyboard.press('+');assert.ok((await view()).fov<75);await page.fill('[name=label]','Mur du fond');await page.click('[data-point] button');await page.locator('.pv-pin',{hasText:'Mur du fond'}).waitFor();await saved(page)
    const pin=await page.locator('.pv-pin').boundingBox(),now=await canvas.boundingBox();assert.ok(Math.abs(pin.x+pin.width/2-now.x-now.width/2)<3&&Math.abs(pin.y+pin.height-now.y-now.height/2)<3,'point au centre')
    // Un rafraîchissement sans changement garde la même image ouverte.
    await page.evaluate(()=>{document.querySelector('.pv-stage canvas').same=true;document.activeElement.blur();refreshView()});assert.equal(await page.evaluate(()=>document.querySelector('.pv-stage canvas').same),true)
    // Gyroscope : quart de tour vers l’est.
    await page.click('[data-gyro]');await page.locator('[data-gyro][aria-pressed=true]').waitFor();const before=(await view()).yaw;await page.evaluate(()=>{for(const alpha of [0,270])dispatchEvent(new DeviceOrientationEvent('deviceorientation',{alpha,beta:90,gamma:0}))});const after=(await view()).yaw;assert.ok(Math.abs(((after-before)%360+360)%360-90)<.01,before+' '+after);await page.click('[data-gyro]')
    await page.locator('.lpi-lots [data-look]').click();await page.waitForTimeout(150);await look(page,'visite')
    assert.equal(await page.getByText('interrompu par l’appareil').count(),0)
    const row=(await rows(page,'panoramas')).at(-1);assert.match(row.points,/^\d+\.\d ; -?\d+\.\d ; Mur du fond$/)
    assert.ok(row.parcelle);await page.evaluate(()=>go('foncier-carte'));const plot=page.locator(`[data-plot="${row.parcelle}"]`);await plot.focus();await plot.press('Enter');await page.click('[data-tour]');await page.locator('.pv-pin',{hasText:'Mur du fond'}).waitFor({state:'attached'})
    await page.evaluate(()=>new Promise(ok=>{const r=indexedDB.deleteDatabase('logis_visites');r.onsuccess=r.onerror=ok}));await page.reload();await page.waitForSelector('.pv');await page.getByText('Cette image n’est pas sur cet appareil.').waitFor()
    await page.setInputFiles('[data-restore]',{name:'autre.jpg',mimeType:'image/jpeg',buffer:Buffer.from('faux')});await page.getByText('Ce n’est pas le fichier d’origine').first().waitFor();await page.setInputFiles('[data-restore]',fixture('panorama.jpg'));await page.locator('.pv-pin',{hasText:'Mur du fond'}).waitFor({state:'attached'})
    assert.deepEqual(errors,[])
  }finally{await browser?.close();station.close();http.closeAllConnections();http.close();app.close()}
}
const only=Number(process.env.WIDTH)||0
;(async()=>{for(const w of [1366,390].filter(w=>!only||w===only))await run(w)})().then(()=>console.log('GNSS, post-traitement et visite 360° : ok')).catch(e=>{console.error(e);process.exit(1)})
