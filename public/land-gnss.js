// Récepteur GNSS · lecture directe NMEA, fichier NMEA et post-traitement RINEX. Les mesures restent sur l’appareil jusqu’à l’enregistrement au carnet.
;(()=>{
  const {mount,none,register,tag,can,create}=landPilot.kit,G=gnssCore
  const nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{minimumFractionDigits:0,maximumFractionDigits:d}),fix=(v,d)=>v==null||!Number.isFinite(v)?'—':v.toLocaleString('fr-FR',{minimumFractionDigits:d,maximumFractionDigits:d})
  const cm=v=>v==null||!Number.isFinite(v)?'—':v<1?fix(v*100,1)+' cm':fix(v,2)+' m'
  const num=v=>String(v??'').trim()===''?NaN:Number(String(v).replace(/[\s\u00a0\u202f]/g,'').replace(',','.'))
  const TABS=[['recepteur','Récepteur connecté'],['fichier','Fichier NMEA'],['rinex','Post-traitement']]
  const KEY='logis_gnss',kept=(()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch{return {}}})()
  const fresh=()=>({tab:'recepteur',ntrip:{user:'',password:'',list:null,busy:false,error:''},form:{hote:'',porthote:'2101',montage:'',tls:false,nom:'P1',code:'',leve:'',antenne:'2,000',hauteur:'mer',epoques:'10',debit:'115200',statut:'Fix',hrms:'0,03',vrms:'0,05',pdop:'4',sats:'5',age:'10',gst:true,...kept},
    file:null,windows:'',rx:{mobile:null,base:null,nav:[],mode:'static',elevation:'15',systems:['G','E'],format:'llh',origine:'saisie',a:'',b:'',c:'',antenne:'',antenneBase:'',geoide:'',nom:'P1',source:'',windows:''},out:null})
  let m=fresh(),owner=null,link=null,shot=null,job=null,fixes=null,tape=null
  const options=(list,on)=>list.map(([v,n])=>`<option value="${esc(v)}" ${String(v)===String(on??'')?'selected':''}>${esc(n)}</option>`).join('')
  const facts=list=>`<dl class="ls-facts">${list.map(([a,b,c=''])=>`<div class="${c}"><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`
  const shown=tab=>page==='foncier-gnss'&&m.tab===tab,part=k=>document.querySelector('.gn [data-'+k+']')
  function limits(){
    const f=m.form,out={statut:f.statut,hrms:num(f.hrms),vrms:num(f.vrms),pdop:num(f.pdop),sats:num(f.sats),age:num(f.age),gst:!!f.gst}
    for(const [k,n] of [['hrms','précision en plan'],['vrms','précision en altitude'],['pdop','PDOP'],['sats','satellites'],['age','âge de la correction']])if(!(out[k]>0))throw Error('Seuil à corriger · '+n+'.')
    return out
  }

  // --- Liaison avec le récepteur ------------------------------------------------------------------
  // Services Bluetooth basse consommation qui transportent un flux série.
  const UART=[['6e400001-b5a3-f393-e0a9-e50e24dcca9e','6e400003-b5a3-f393-e0a9-e50e24dcca9e','6e400002-b5a3-f393-e0a9-e50e24dcca9e'],[0xffe0,0xffe1],['49535343-fe7d-4ae5-8fa9-9fafd205e455','49535343-1e4d-4bd9-ba61-23c647249616','49535343-8841-43f4-a8d4-ecbe34729bb3'],['2456e1b9-26e2-8f83-e744-f34f01e9d701','2456e1b9-26e2-8f83-e744-f34f01e9d703']]
  const SPP='00001101-0000-1000-8000-00805f9b34fb'
  const support=()=>({secure:globalThis.isSecureContext!==false,serial:!!navigator.serial,ble:!!navigator.bluetooth})
  const latin=new TextDecoder('windows-1252'),wait=ms=>new Promise(ok=>setTimeout(ok,ms))
  function begin(kind,name){
    const l={kind,name,state:'ouverture',user:sessionUser,bytes:0,last:0,cuts:0,epoch:null,at:0,track:[]}
    l.read=G.reader(e=>epoch(l,e))
    l.push=bytes=>{if(link!==l)return;l.bytes+=bytes.byteLength;keepRaw(bytes);l.last=Date.now();clearTimeout(l.idle);l.read.feed(latin.decode(bytes));l.idle=setTimeout(()=>l.read.flush(),500)}
    // Une déconnexion de l’utilisateur ferme la liaison, même depuis un autre écran.
    l.timer=setInterval(()=>{if(l.user!==sessionUser)return close();signal()},1000)
    l.set=s=>{if(link!==l)return;const lost=l.state==='reçu'&&s==='reprise';l.state=s;if(lost){l.cuts++;l.epoch=null;l.read=G.reader(e=>epoch(l,e));if(shot&&!shot.done){shot=null;toast('Liaison coupée : la mesure en cours est abandonnée. Reprenez-la après le retour du signal.','error')}}controls();signal()}
    return link=l
  }
  async function close(){
    const l=link;if(!l)return
    cutFixes();link=null;clearInterval(l.timer);clearTimeout(l.idle);if(shot&&!shot.done)shot=null
    controls();signal()
    try{await l.stop?.()}catch{}
  }
  const same=(a,b)=>{const x=a.getInfo(),y=b.getInfo();return x.usbVendorId===y.usbVendorId&&x.usbProductId===y.usbProductId&&x.bluetoothServiceClassId===y.bluetoothServiceClassId}
  async function serial(){
    const baud=Number(m.form.debit)
    let port;try{port=await navigator.serial.requestPort({allowedBluetoothServiceClassIds:[SPP]})}catch(e){if(e.name==='NotFoundError')return;throw Error('Accès au port refusé par le navigateur.')}
    await close()
    const info=port.getInfo?.()||{},l=begin('serial',info.bluetoothServiceClassId?'Bluetooth série':'Port série USB')
    let input
    l.stop=async()=>{await input?.cancel().catch(()=>{});await port.close().catch(()=>{})}
    controls()
    for(let tries=0;link===l;){
      try{
        await port.open({baudRate:baud,bufferSize:16384});if(link!==l){await port.close().catch(()=>{});return}
        l.send=async bytes=>{if(!port.writable)throw Error('Port fermé');const w=port.writable.getWriter();try{await w.write(bytes)}finally{w.releaseLock()}}
        l.set('attente');tries=0
        // Une erreur de parité laisse le port lisible ; un débranchement rend « readable » nul.
        while(port.readable&&link===l){
          input=port.readable.getReader()
          try{for(;;){const {value,done}=await input.read();if(done)break;if(value)l.push(value)}}catch{}finally{input.releaseLock()}
          if(link===l)await wait(50)
        }
      }catch(e){if(!tries&&!l.cuts&&!l.bytes){await close();throw Error('Ouverture impossible. Fermez l’autre logiciel qui utilise ce port, puis réessayez.')}}
      if(link!==l)return
      tries++;l.set('reprise');await port.close().catch(()=>{});await wait(2500)
      const again=(await navigator.serial.getPorts().catch(()=>[])).find(p=>p===port)||(await navigator.serial.getPorts().catch(()=>[])).find(p=>same(p,port));if(again)port=again
    }
  }
  async function bluetooth(){
    let device;try{device=await navigator.bluetooth.requestDevice({acceptAllDevices:true,optionalServices:UART.map(x=>x[0])})}catch(e){if(e.name==='NotFoundError')return;throw Error('Bluetooth indisponible ou refusé. Activez-le sur l’appareil et autorisez-le dans le navigateur.')}
    await close()
    const l=begin('ble',device.name||'Récepteur Bluetooth');let gone
    device.ongattserverdisconnected=()=>gone?.();l.stop=()=>device.gatt.disconnect();controls()
    const hear=e=>l.push(new Uint8Array(e.target.value.buffer,e.target.value.byteOffset,e.target.value.byteLength))
    for(let first=true;link===l;first=false){
      try{
        const off=new Promise(ok=>{gone=ok}),server=await device.gatt.connect();let flow,out
        for(const [s,c,w] of UART){try{const service=await server.getPrimaryService(s);flow=await service.getCharacteristic(c);out=w?await service.getCharacteristic(w).catch(()=>null):flow;break}catch{}}
        if(!flow){const e=Error('Ce récepteur n’offre pas de service série Bluetooth reconnu. Associez-le à l’ordinateur puis utilisez « Port série ».');e.final=true;throw e}
        if(link!==l)return device.gatt.disconnect()
        flow.addEventListener('characteristicvaluechanged',hear);await flow.startNotifications()
        // Paquets de 20 octets : la plus petite taille garantie par la norme Bluetooth.
        l.send=!out||out.properties&&!out.properties.write&&!out.properties.writeWithoutResponse?null:async bytes=>{const quick=out.properties?.writeWithoutResponse;for(let i=0;i<bytes.length;i+=20){const part=bytes.slice(i,i+20);await(quick?out.writeValueWithoutResponse(part):out.writeValueWithResponse(part))}}
        l.set('attente')
        await off;flow.removeEventListener('characteristicvaluechanged',hear)
      }catch(e){if(e.final||first){await close();throw e.final?e:Error('Connexion Bluetooth impossible. Rapprochez-vous du récepteur et réessayez.')}}
      if(link!==l)return
      l.set('reprise');await wait(2500)
    }
  }

  // --- Corrections par Internet (NTRIP) -------------------------------------------------------------
  // Le serveur relaie la station, l’appareil contrôle chaque trame puis l’écrit dans le récepteur.
  const server=()=>String(globalThis.LOGIS_API_BASE||localStorage.getItem('logis_api_base')||'').replace(/\/+$/,'')
  const target=()=>({host:m.form.hote.trim(),port:Number(m.form.porthote),tls:!!m.form.tls,user:m.ntrip.user.trim(),password:m.ntrip.password})
  async function ask(data,signal){
    let r;try{r=await fetch(server()+'/api/land-ntrip',{method:'POST',credentials:'include',signal,headers:{'Content-Type':'application/json','X-User-Id':sessionUser.id},body:JSON.stringify(data)})}catch(e){throw e.name==='AbortError'?e:Object.assign(Error('Connexion au serveur interrompue.'),{again:true})}
    if(!r.ok){const d=await r.json().catch(()=>({}));throw Object.assign(Error(d.error||'Erreur serveur ('+r.status+')'),{again:r.status>=500||r.status===429})}
    return r
  }
  function cutFixes(){const f=fixes;if(!f)return;fixes=null;f.stop.abort();ntripBox()}
  const spot=()=>{const p=now(),e=link?.epoch;return p&&e?e:null}
  const apart=(a,b)=>{const d=G.gap({h:0,...a},{h:0,...b});return Math.hypot(d.e,d.n)}
  async function stations(){
    const n=m.ntrip;if(n.busy)return;n.busy=true;n.error='';n.list=null;ntripBox()
    try{const d=await(await ask(target())).json();n.list=d.stations;if(!n.list?.length)throw Error('Cette station ne publie aucun point de montage.')}catch(e){n.error=e.message}
    n.busy=false;ntripBox()
  }
  async function startFixes(){
    const n=m.ntrip
    if(!m.form.montage.trim()){n.error='Indiquez le point de montage ou choisissez-le dans la liste.';return ntripBox()}
    if(!link?.send){n.error='Connectez d’abord le récepteur. Une liaison Bluetooth qui ne fait que lire ne peut pas recevoir de corrections.';return ntripBox()}
    cutFixes();n.error=''
    const f=fixes={stop:new AbortController(),user:sessionUser,link,mount:m.form.montage.trim(),state:'ouverture',cuts:0,sent:0,last:0,read:G.rtcm(),from:null}
    const conf={...target(),mount:f.mount},live=()=>fixes===f&&link===f.link&&sessionUser===f.user
    ntripBox()
    for(let wait_=1000;live();){
      try{
        const at=spot();f.from=at?{lat:at.lat,lon:at.lon}:null
        const one=new AbortController(),off=()=>one.abort();f.stop.signal.addEventListener('abort',off,{once:true});f.renew=off
        const r=await ask({...conf,...(at?{gga:G.gga(at)}:{})},one.signal)
        if(/json/.test(r.headers.get('content-type')||'')){const d=await r.json();n.list=d.stations||null;throw Error('Point de montage « '+f.mount+' » absent de la station. Choisissez-le dans la liste.')}
        const body=r.body.getReader()
        try{for(;;){
          const {value,done}=await body.read();if(done||!live())break
          f.read.feed(value)
          if(f.read.stats.frames&&f.state!=='reçu'){f.state='reçu';wait_=1000}
          if(!link.send)throw Object.assign(Error('Récepteur momentanément déconnecté.'),{again:true})
          await link.send(value).catch(()=>{throw Object.assign(Error('Le récepteur refuse l’écriture.'),{again:true})})
          f.sent+=value.length;f.last=Date.now()
        }}finally{body.cancel().catch(()=>{});f.stop.signal.removeEventListener('abort',off)}
      }catch(e){
        if(!live())break
        // Une première liaison manquée s’explique à l’écran ; une liaison perdue en route est reprise.
        if(e.name!=='AbortError'&&!(e.again&&f.sent)){n.error=e.message;fixes=null;ntripBox();return}
      }
      if(!live())break
      f.state='reprise';f.cuts++;ntripBox();await wait(wait_);wait_=Math.min(wait_*2,20000)
    }
    if(fixes===f)cutFixes()
  }
  function ntripState(){
    const box=part('ntripstate'),f=fixes,n=m.ntrip;if(!box)return
    if(!f){box.innerHTML=n.error?`<p class="ls-warn" role="alert">${icon('alert',16)} ${esc(n.error)}</p>`:'';return}
    const s=f.read.stats,at=spot(),far=s.base&&at?apart(at,s.base):null,quiet=f.last?Math.round((Date.now()-f.last)/1000):0
    // Une station virtuelle calcule pour la position envoyée : au-delà de cinq kilomètres, la demande est refaite.
    if(f.from&&at&&f.state==='reçu'&&apart(at,f.from)>5000){f.from=null;f.renew?.()}
    const [tone,text]=f.state==='reçu'?quiet>10?['warn','Silence depuis '+quiet+' s']:['ok','Corrections reçues']:f.state==='reprise'?['warn','Reprise de la liaison…']:['info','Connexion à la station…']
    box.innerHTML=`<p class="gn-state">${tag(tone,text)} <b>${esc(f.mount)}</b> <small>${nf(f.sent/1024,1)} Ko envoyés au récepteur${f.cuts?' · '+accord(f.cuts,'reprise(s)'):''}</small></p>
      ${s.frames||s.bad?facts([['Messages RTCM',Object.keys(s.types).map(Number).sort((a,b)=>a-b).join(', ')||'—'],['Trames contrôlées',nf(s.frames)+(s.bad?' · '+nf(s.bad)+' abîmée(s)':'')],['Base',s.base?'n° '+s.station+' · '+s.base.lat.toFixed(6)+', '+s.base.lon.toFixed(6):'Position non reçue'],['Distance à la base',far===null?'—':nf(far/1000,1)+' km']]):f.sent>2000?`<p class="ls-warn">${icon('alert',16)} Données reçues, mais aucune trame RTCM 3 reconnue. Vérifiez le format du point de montage.</p>`:''}
      ${far>30000?`<p class="ls-warn">${icon('alert',16)} Base à plus de 30 km : la solution fixe devient lente et fragile. Contrôlez sur un point connu.</p>`:''}`
  }
  function ntripBox(){
    const box=part('ntrip');if(!box)return
    const n=m.ntrip,at=spot(),list=n.list&&n.list.map(x=>({...x,d:at&&x.lat!==null&&x.lon!==null?apart(at,x):null})).sort((a,b)=>(a.d??1e12)-(b.d??1e12)||a.mount.localeCompare(b.mount))
    box.innerHTML=`<div class="ls-exports">${fixes?'<button type="button" class="btn" data-ntripstop>Arrêter les corrections</button>':`<button type="button" class="btn primary" data-ntripgo ${link?.send?'':'disabled'}>Recevoir les corrections</button><button type="button" class="btn" data-ntriplist ${n.busy?'disabled':''}>${n.busy?'Lecture de la liste…':'Voir les points de montage'}</button>`}</div>${!fixes&&!link?.send?'<p class="ls-note">Connectez le récepteur pour lui envoyer des corrections.</p>':''}<div class="gn-fixes" data-ntripstate></div>
      ${list?.length&&!fixes?`<div class="ld-scroll gn-table" tabindex="0" role="region" aria-label="Points de montage"><table class="ld-table"><thead><tr><th>Point à choisir</th><th>Lieu</th><th>Distance</th><th>Format</th></tr></thead><tbody>${list.slice(0,60).map(x=>`<tr><th><button type="button" class="btn" data-ntrippick="${esc(x.mount)}">${esc(x.mount)}</button></th><td>${esc([x.city,x.country].filter(Boolean).join(' · '))}</td><td>${x.d===null?'—':nf(x.d/1000)+' km'}</td><td>${esc(x.format)}${x.auth?' · compte requis':''}${x.fee?' · payant':''}</td></tr>`).join('')}</tbody></table></div>${list.length>60?`<p class="ls-note">60 points affichés sur ${nf(list.length)}${at?', les plus proches d’abord':''}. Saisissez le nom d’un autre point ci-dessus.</p>`:''}`:''}`
    ntripState()
  }

  // --- Enregistrement brut ------------------------------------------------------------------------------
  // Octets du récepteur, tels que reçus : NMEA et, si le récepteur les envoie, observations RAWX, RTCM ou autre.
  const TAPE=200*1048576
  function keepRaw(bytes){
    if(!tape||tape.end)return
    if(tape.size+bytes.byteLength>TAPE){tape.end=Date.now();tapeBox();toast('Enregistrement arrêté à 200 Mo. Téléchargez-le.','error');return}
    tape.parts.push(bytes.slice());tape.size+=bytes.byteLength
    // UBX : 0xB5 0x62, classe 0x02, message 0x15 (RAWX) · seul indice d’observations utilisables en post-traitement.
    if(!tape.rawx)for(let i=0;i+3<bytes.length;i++)if(bytes[i]===0xb5&&bytes[i+1]===0x62&&bytes[i+2]===2&&bytes[i+3]===0x15){tape.rawx=true;break}
    if(tape.parts.length>2000)tape.parts=[new Blob(tape.parts)]
  }
  const tapeStart=()=>{tape={parts:[],size:0,start:Date.now(),end:0,rawx:false};tapeBox()},tapeStop=()=>{if(tape)tape.end=Date.now();tapeBox()}
  function tapeSave(){
    const a=document.createElement('a'),stamp=new Date(tape.start).toISOString().slice(0,19).replace(/[-:]/g,'').replace('T','-');a.href=URL.createObjectURL(new Blob(tape.parts,{type:'application/octet-stream'}));a.download='gnss-'+stamp+(tape.rawx?'.ubx':'.nmea');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);tape.saved=true;tapeBox()
  }
  function tapeBox(){
    const box=part('tape');if(!box)return
    const t=tape,on=t&&!t.end
    box.innerHTML=`<div class="ls-exports">${on?'<button type="button" class="btn" data-tapestop>Arrêter l’enregistrement</button>':`<button type="button" class="btn ${t?'':'primary'}" data-tapego ${link&&(!t||t.saved||!t.size)?'':'disabled'}>Enregistrer les données brutes</button>`}${t?.end&&t.size?`<button type="button" class="btn primary" data-tapesave>Télécharger le fichier</button>${t.saved?'':'<button type="button" class="btn" data-tapedrop>Abandonner</button>'}`:''}</div>
      ${t?`<p class="gn-state" role="status"><span data-tapesize></span></p>`:''}`
    tapeSize()
  }
  function tapeSize(){const s=document.querySelector('.gn [data-tapesize]'),t=tape;if(s&&t)s.textContent=(t.end?'Terminé · ':'En cours · ')+nf(t.size/1024)+' Ko · '+Math.round(((t.end||Date.now())-t.start)/1000)+' s'+(t.rawx?' · observations RAWX présentes':t.size>3000?' · aucune observation RAWX vue':'')+(t.saved?' · téléchargé':'')}

  const connect=fn=>fn().catch(e=>toast(e.message,'error'))

  // --- Époques et mesure ----------------------------------------------------------------------------
  function epoch(l,e){
    if(link!==l)return
    l.epoch=e;l.at=Date.now();if(l.state!=='reçu')l.set('reçu')
    if(shot&&!shot.done){
      const why=G.refuse(e,shot.limits)
      if(why.length){shot.refused++;shot.why=why}
      else{shot.list.push(e);if(shot.list.length>=shot.need){shot.done=true;shot.p=G.average(shot.list);shot.bad=G.refuse(shot.p,shot.limits);if(shot.p.spread>shot.limits.hrms)shot.bad.push('Dispersion de '+cm(shot.p.spread)+' : la canne a bougé');controls();navigator.vibrate?.(80)}}
    }
    signal();dispatchEvent(new Event('logis-gnss'))
  }
  // Dernière position fraîche du récepteur, pour les autres écrans.
  function now(){const l=link,e=l?.epoch;return l?.state==='reçu'&&e&&G.QUALITY[e.quality]?.[2]&&Date.now()-l.at<5000?{at:[e.lon,e.lat],accuracy:Number.isFinite(e.hrms)?e.hrms:null,quality:G.QUALITY[e.quality][0],name:l.name}:null}
  function measure(){
    try{
      if(!link||link.state!=='reçu')throw Error('Aucune position reçue.')
      const need=Number(m.form.epoques);if(!Number.isInteger(need)||need<1||need>3600)throw Error('Nombre d’époques de 1 à 3 600.')
      shot={need,list:[],refused:0,why:null,limits:limits()};controls();signal()
    }catch(e){toast(e.message,'error')}
  }
  const survey=()=>landGrid.ctx().rows('leves').find(l=>l.id===Number(m.form.leve))
  function record(points,{antenna,height,origin,shown:mast}){
    const s=survey(),rows=points.map(p=>landSheets.clean('points',G.cells(p,{name:p.name,code:m.form.code,leve:s?.id,system:s?.systeme,antenna,height,origin,shown:mast})))
    const names=new Set(landGrid.ctx().rows('points').filter(p=>(p.leve||null)===(s?.id||null)).map(p=>landSheets.plain(p.nom)))
    for(const r of rows){const k=landSheets.plain(r.nom);if(names.has(k))throw Error('Le point '+r.nom+' existe déjà dans ce levé. Changez son nom.');names.add(k)}
    landGrid.add('points',rows);return rows
  }
  function keep(){
    try{
      const name=m.form.nom.trim(),[row]=record([{...shot.p,name}],{antenna:num(m.form.antenne),height:m.form.hauteur,origin:'GNSS direct'})
      toast('Point '+row.nom+' enregistré au carnet'+(navigator.onLine===false?' sur l’appareil, envoi au retour du réseau':''));shot=null;m.form.nom=G.next(name)
      const input=document.querySelector('.gn [name=nom]');if(input)input.value=m.form.nom
      controls()
    }catch(e){toast(e.message,'error')}
  }
  const STATES={ouverture:['info','Ouverture…'],attente:['warn','Connecté, en attente de trames'],reçu:['ok','Connecté'],reprise:['danger','Liaison coupée, nouvelle tentative…']}
  function signal(){
    if(!shown('recepteur'))return
    ntripState();tapeSize()
    const box=part('signal'),l=link;if(!box)return
    if(!l){box.innerHTML='';return}
    const e=l.epoch,q=e&&G.QUALITY[e.quality],old=l.last?Math.round((Date.now()-l.last)/1000):0,s=l.read.stats,[tone,text]=STATES[l.state]
    let hint=''
    if(l.state==='attente'&&l.bytes>400&&!s.epochs)hint=s.bad+s.unsigned>3?'Trames reçues mais somme de contrôle absente ou fausse. Vérifiez la vitesse du port.':s.lines?'Le récepteur parle, mais n’envoie pas la phrase GGA. Activez GGA, GST, RMC et GSA.':'Données illisibles. Changez la vitesse du port ou activez la sortie NMEA 0183.'
    else if(l.state==='reçu'&&old>4)hint='Aucune donnée depuis '+old+' s.'
    let why=[];try{if(e)why=G.refuse(e,limits())}catch(x){why=[x.message]}
    if(e&&q[2]&&e.digits<6)why.push('Le récepteur arrondit la position à '+cm(1852*10**-e.digits)+'. Activez les trames haute précision.')
    let grid='';if(e&&q[2])try{const g=G.project(e.lon,e.lat,survey()?.systeme);grid=fix(g.x,3)+' ; '+fix(g.y,3)+' · '+g.system}catch(x){grid=x.message}
    box.innerHTML=`<p class="gn-state">${tag(tone,text)} <b>${esc(l.name)}</b> <small>${nf(s.lines)} phrases · ${nf(s.bad+s.unsigned)} rejetées${l.cuts?' · '+accord(l.cuts,'coupure(s)'):''}</small></p>
      ${hint?`<p class="ls-warn">${icon('alert',16)} ${esc(hint)}</p>`:''}
      ${e?`<div class="gn-now ${q[1]}"><strong>${esc(q[0])}</strong><span>${cm(e.hrms)}<small>en plan</small></span><span>${cm(e.vrms)}<small>en altitude</small></span></div>
        ${q[2]?facts([['Latitude, longitude',e.lat.toFixed(8)+', '+e.lon.toFixed(8)],['X ; Y',esc(grid)],['Altitude',fix(e.alt,3)+' m'],['Satellites',e.sats??'—'],['PDOP',fix(e.pdop,1)],['Âge de la correction',e.age==null?'—':fix(e.age,0)+' s'],['Heure UTC',e.time.slice(0,2)+':'+e.time.slice(2,4)+':'+e.time.slice(4,6)]]):''}
        ${why.length?`<ul class="gn-why">${why.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`:'<p class="gn-good">Le signal respecte vos seuils.</p>'}`:''}`
    const p=part('progress');if(p&&shot&&!shot.done){p.querySelector('progress').value=shot.list.length;p.querySelector('span').textContent=shot.list.length+' époque(s) sur '+shot.need+(shot.refused?' · '+shot.refused+' refusée(s) : '+shot.why[0]:'')}
  }
  // Les boutons ne sont redessinés qu’à un changement d’état : un toucher n’est jamais perdu entre deux trames.
  function controls(){
    if(!shown('recepteur'))return
    const a=part('link'),b=part('shot'),live=link?.state==='reçu',c=support();if(!a||!b)return
    a.innerHTML=link?'<button type="button" class="btn" data-close>Déconnecter</button>':`${c.serial?'<button type="button" class="btn primary" data-serial>Choisir un port série</button>':''}${c.ble?'<button type="button" class="btn" data-ble>Chercher en Bluetooth</button>':''}`
    ntripBox();tapeBox()
    if(!can('points','write')){b.innerHTML='<p class="ls-note">Votre compte ne peut pas écrire au carnet de points.</p>';return}
    if(!shot){b.innerHTML=`<button type="button" class="btn primary" data-measure ${live?'':'disabled'}>Mesurer le point</button>`;return}
    if(!shot.done){b.innerHTML=`<div data-progress><progress max="${shot.need}" value="${shot.list.length}" aria-label="Époques retenues"></progress><span></span></div><button type="button" class="btn" data-abort>Arrêter la mesure</button>`;return}
    const p=shot.p;let grid='';try{const g=G.project(p.lon,p.lat,survey()?.systeme);grid=fix(g.x,3)+' ; '+fix(g.y,3)}catch(e){grid=e.message}
    b.innerHTML=`<div class="gn-result" role="status"><h3>Mesure terminée ${tag(shot.bad.length?'danger':'ok',shot.bad.length?'Refusée':G.QUALITY[p.quality][0])}</h3>${facts([['X ; Y',esc(grid)],['Précision en plan',cm(p.hrms)],['Précision en altitude',cm(p.vrms)],['Dispersion',cm(p.spread)],['Époques',p.n+(shot.refused?' · '+shot.refused+' refusées':'')]])}
      ${shot.bad.length?`<ul class="gn-why">${shot.bad.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`:''}</div><div class="ls-exports">${shot.bad.length?'':'<button type="button" class="btn primary" data-keep>Enregistrer au carnet</button>'}<button type="button" class="btn" data-measure>Recommencer</button><button type="button" class="btn" data-abort>Abandonner</button></div>`
  }
  const leves=()=>options([['','Sans levé'],...landGrid.ctx().rows('leves').filter(l=>l.id>0).slice().reverse().map(l=>[l.id,l.chantier+(l.systeme?' · '+l.systeme:'')])],m.form.leve)
  const thresholds=()=>{const f=m.form;return `<details class="ls-panel"><summary>Seuils de refus</summary><div class="ls-fields"><label>Solution exigée<select name="statut">${options([['Fix','Fixe RTK'],['Float','Flottante ou fixe'],['Autonome','Toutes']],f.statut)}</select></label>${[['hrms','Précision en plan (m)'],['vrms','Précision en altitude (m)'],['pdop','PDOP maximum'],['sats','Satellites minimum'],['age','Âge de la correction (s)']].map(([k,n])=>`<label>${n}<input name="${k}" inputmode="decimal" value="${esc(f[k])}"></label>`).join('')}<label class="wide lx-check"><input type="checkbox" name="gst" ${f.gst?'checked':''}> Refuser une époque sans précision annoncée (phrase GST)</label></div><p class="ls-note">Au carnet, un point reste marqué « Rejeté » au-delà de 3 cm en plan, 5 cm en altitude, PDOP 4, ou si la solution n’est pas fixe.</p></details>`}
  function recepteur(){
    const c=support(),f=m.form
    return `<section class="ls-panel"><header><h2>Liaison</h2></header>${!c.secure?`<p class="ls-warn">${icon('alert',16)} Ouvrez l’application en HTTPS pour utiliser un récepteur.</p>`:!c.serial&&!c.ble?`<p class="ls-warn">${icon('alert',16)} Ce navigateur ne peut pas lire un récepteur. Utilisez Chrome ou Edge à jour sur ordinateur, ou Chrome sur Android. Safari, Firefox et l’iPhone ne le permettent pas. L’onglet « Fichier NMEA » fonctionne partout.</p>`:`<div class="ls-fields">${c.serial?`<label>Vitesse du port série<select name="debit">${options([4800,9600,19200,38400,57600,115200,230400,460800,921600].map(v=>[v,nf(v)+' bauds']),f.debit)}</select></label>`:''}</div>${!c.serial?'<p class="ls-note">Port série indisponible ici : seuls les récepteurs Bluetooth basse consommation sont lisibles.</p>':!c.ble?'<p class="ls-note">Bluetooth basse consommation indisponible ici. Un récepteur associé à l’ordinateur apparaît parmi les ports série.</p>':''}`}<div class="ls-exports" data-link></div><div data-signal></div></section>
      <section class="ls-panel"><header><h2>Point à mesurer</h2></header><div class="ls-fields"><label>Nom du point<input name="nom" maxlength="100" value="${esc(f.nom)}"></label><label>Code<input name="code" maxlength="60" value="${esc(f.code)}" placeholder="BD, CL, AR…"></label><label>Levé<select name="leve">${leves()}</select></label><label>Hauteur d’antenne (m)<input name="antenne" inputmode="decimal" value="${esc(f.antenne)}"></label><label>Époques à moyenner<input name="epoques" inputmode="numeric" value="${esc(f.epoques)}"></label><label>Altitude enregistrée<select name="hauteur">${options([['mer','Du récepteur, au-dessus du géoïde'],['ellipsoide','Au-dessus de l’ellipsoïde']],f.hauteur)}</select></label></div><div class="gn-shot" data-shot></div></section>
      ${can('points','write')?`<section class="ls-panel"><header><h2>Corrections RTK par Internet</h2><small>NTRIP</small></header><div class="ls-fields"><label>Adresse de la station<input name="hote" maxlength="253" autocapitalize="off" spellcheck="false" value="${esc(f.hote)}" placeholder="Adresse donnée par le réseau"></label><label>Port<input name="porthote" inputmode="numeric" value="${esc(f.porthote)}"></label><label>Point de montage<input name="montage" maxlength="100" autocapitalize="off" spellcheck="false" value="${esc(f.montage)}"></label><label>Identifiant<input name="user" data-ntripkey maxlength="200" autocomplete="off" autocapitalize="off" value="${esc(m.ntrip.user)}"></label><label>Mot de passe<input name="password" data-ntripkey type="password" maxlength="200" autocomplete="off" value="${esc(m.ntrip.password)}"></label><label class="wide lx-check"><input type="checkbox" name="tls" ${f.tls?'checked':''}> Connexion sécurisée (TLS), si la station la propose</label></div><div data-ntrip></div>
      <p class="ls-note">Demandez l’adresse et le compte à l’exploitant du réseau de stations. La précision dépend de la distance à la base et de ses coordonnées. L’identifiant et le mot de passe ne sont gardés ni sur l’appareil ni sur le serveur. Sans TLS, ils passent en clair entre le serveur et la station. Votre position est envoyée à la station si le récepteur en a une. Hébergé sur Vercel, le relais se coupe toutes les 30 secondes puis reprend : un serveur permanent convient mieux.</p></section>`:''}
      <section class="ls-panel"><header><h2>Données brutes</h2></header><div data-tape></div><p class="ls-note">Le fichier garde tout ce que le récepteur envoie, 200 Mo au maximum, en mémoire jusqu’au téléchargement : fermer la page le perd. Pour un post-traitement, activez les messages RAWX et SFRBX sur le récepteur, puis convertissez le fichier en RINEX avec RTKCONV.</p></section>
      ${thresholds()}<p class="ls-note">La hauteur d’antenne va du sol au centre de phase. Récepteurs lus : sortie NMEA 0183 par port série, Bluetooth série ou services Bluetooth Nordic UART, HM-10, Microchip et u-blox. Aucun matériel n’a encore été essayé par l’éditeur : comparez vos premiers points à un repère connu.</p>`
  }

  // --- Résultats communs aux fichiers ------------------------------------------------------------------
  function results(){
    const o=m.out;if(!o||o.tab!==m.tab)return ''
    const good=o.points.filter(p=>p.good)
    return `<section class="ls-panel" data-results><header><h2>Résultat</h2><small>${esc(o.title)}</small></header>${o.head||''}<div class="ld-scroll gn-table" tabindex="0" role="region" aria-label="Points calculés"><table class="ld-table"><thead><tr><th>Point</th><th>Solution</th><th>X (m)</th><th>Y (m)</th><th>Z (m)</th><th>Plan</th><th>Altitude</th><th>Remarque</th></tr></thead><tbody>${o.points.map(p=>p.missing?`<tr><th>${esc(p.name)}</th><td colspan="7">Aucune époque dans cet intervalle</td></tr>`:`<tr><th>${esc(p.name)}</th><td>${tag(G.QUALITY[p.quality][1],p.label)}</td><td>${p.g?fix(p.g.x,3):'—'}</td><td>${p.g?fix(p.g.y,3):'—'}</td><td>${fix(p.z,3)}</td><td>${cm(p.hrms)}</td><td>${cm(p.vrms)}</td><td>${esc(p.remark||'')}</td></tr>`).join('')}</tbody></table></div>
      ${o.points.some(p=>p.g)?`<p class="ls-note">Coordonnées ${esc(o.points.find(p=>p.g).g.system)}. ${esc(o.foot||'')}</p>`:''}<div class="ls-exports">${good.length&&can('points','write')?`<button type="button" class="btn primary" data-store>Enregistrer ${accord(good.length,'point(s)')} au carnet</button>`:''}${o.pos?'<button type="button" class="btn" data-pos>Télécharger la trajectoire (.pos)</button>':''}</div></section>`
  }
  const grid=p=>{try{return G.project(p.lon,p.lat,survey()?.systeme)}catch(e){if(!p.remark?.includes(e.message))p.remark=[p.remark,e.message].filter(Boolean).join(' · ');return null}}
  function store(){
    const o=m.out
    try{const rows=record(o.points.filter(p=>p.good),o.as);o.points.forEach(p=>{if(p.good){p.good=false;p.remark='Enregistré au carnet'}});render();toast(accord(rows.length,'point(s) enregistré(s) au carnet'))}catch(e){toast(e.message,'error')}
  }

  // --- Fichier NMEA --------------------------------------------------------------------------------------
  async function pickNmea(file){
    try{
      if(file.size>60*1048576)throw Error('Fichier de 60 Mo au maximum.')
      const r=G.readNmea(latin.decode(await file.arrayBuffer()));if(!r.epochs.length)throw Error('Aucune phrase GGA valide dans ce fichier.')
      m.file={name:file.name,...r};m.out=null
    }catch(e){toast(e.message,'error')}
    if(shown('fichier'))render()
  }
  const seconds=t=>+t.slice(0,2)*3600+ +t.slice(2,4)*60+ +t.slice(4),clock=t=>t?t.slice(0,2)+':'+t.slice(2,4)+':'+t.slice(4,6):'—'
  function computeNmea(){
    try{
      const l=limits(),all=m.file.epochs,list=m.windows.trim()?G.occupations(m.windows):[{name:m.form.nom.trim()||'P1',from:0,to:86400}],antenna=num(m.form.antenne)
      const points=list.map(w=>{
        const hit=all.filter(e=>e.time&&seconds(e.time)>=w.from-.01&&seconds(e.time)<=w.to+.99),ok=hit.filter(e=>!G.refuse(e,l).length)
        if(!hit.length)return {name:w.name,missing:true}
        const valid=hit.filter(e=>G.QUALITY[e.quality][2]);if(!valid.length)return {name:w.name,missing:true}
        const p={...G.average(ok.length?ok:valid),name:w.name},bad=ok.length?G.refuse(p,l):G.refuse(valid[0],l)
        if(ok.length&&p.spread>l.hrms)bad.push('Dispersion de '+cm(p.spread)+' : le récepteur a bougé ou la mesure est instable')
        p.label=G.QUALITY[p.quality][0];p.remark=bad.length?'Refusé · '+bad[0]:p.n+' époque(s) sur '+hit.length;p.g=grid(p);p.good=!bad.length&&!!p.g
        p.z=p.alt===null?null:p.alt+(m.form.hauteur==='ellipsoide'?p.sep||0:0)-(antenna||0);return p
      })
      m.out={tab:'fichier',title:m.file.name,points,as:{antenna,height:m.form.hauteur,origin:'NMEA '+m.file.name.slice(0,60)}};render()
    }catch(e){toast(e.message,'error')}
  }
  function fichier(){
    const f=m.form,r=m.file,count=r&&Object.entries(r.epochs.reduce((o,e)=>(o[e.quality]=(o[e.quality]||0)+1,o),{}))
    return `<section class="ls-panel"><header><h2>Fichier du récepteur</h2></header><div class="ls-exports"><label class="btn primary lx-file">Choisir un fichier NMEA<input type="file" data-nmea accept=".nmea,.txt,.log,.ubx,.gps"></label></div>
      ${r?`${facts([['Fichier',esc(r.name)],['Époques',nf(r.epochs.length)],['Heures UTC',clock(r.epochs[0].time)+' à '+clock(r.epochs.at(-1).time)],['Phrases rejetées',nf(r.stats.bad+r.stats.unsigned)],['Phrase GST',r.stats.types.GST?'Présente':'Absente']])}<p class="gn-mix">${count.map(([q,n])=>tag(G.QUALITY[q]?.[1]||'danger',(G.QUALITY[q]||G.QUALITY[0])[0]+' · '+nf(n))).join(' ')}</p>
      <div class="ls-fields"><label>Nom du point<input name="nom" maxlength="100" value="${esc(f.nom)}"></label><label>Code<input name="code" maxlength="60" value="${esc(f.code)}"></label><label>Levé<select name="leve">${leves()}</select></label><label>Hauteur d’antenne (m)<input name="antenne" inputmode="decimal" value="${esc(f.antenne)}"></label><label>Altitude enregistrée<select name="hauteur">${options([['mer','Du récepteur, au-dessus du géoïde'],['ellipsoide','Au-dessus de l’ellipsoïde']],f.hauteur)}</select></label><label class="wide">Plusieurs points : nom ; début ; fin (heure UTC)<textarea name="windows" rows="3" placeholder="B1 ; 08:15:00 ; 08:15:30">${esc(m.windows)}</textarea></label></div><div class="ls-exports"><button type="button" class="btn primary" data-average>Calculer les points</button></div>`:'<p class="ls-note">Fichier texte enregistré par le récepteur, 60 Mo au maximum. Il reste sur cet appareil.</p>'}</section>${r?thresholds():''}${results()}`
  }

  // --- Post-traitement RINEX --------------------------------------------------------------------------------
  const LIMIT=150*1048576
  async function unpack(file){
    if(file.size>LIMIT)throw Error('Fichier trop lourd : 150 Mo au maximum.')
    let bytes=new Uint8Array(await file.arrayBuffer())
    if(bytes[0]===0x1f&&bytes[1]===0x8b){
      const size=new DataView(bytes.buffer).getUint32(bytes.length-4,true);if(size>LIMIT)throw Error('Fichier trop lourd une fois décompressé.')
      try{bytes=fflate.gunzipSync(bytes)}catch{throw Error('Archive GZIP illisible.')}
    }else if(bytes[0]===0x1f&&bytes[1]===0x9d)throw Error('Compression .Z non prise en charge. Décompressez le fichier.')
    else if(bytes[0]===0x50&&bytes[1]===0x4b)throw Error('Sortez d’abord les fichiers de l’archive ZIP.')
    return {name:file.name,bytes,info:G.rinex(latin.decode(bytes.subarray(0,60000)))}
  }
  async function pickRinex(role,files){
    const r=m.rx
    try{
      const list=[];for(const f of files){const x=await unpack(f);if((x.info.type==='nav')!==(role==='nav'))throw Error(f.name+' · '+(role==='nav'?'fichier de navigation attendu.':'fichier d’observation attendu.'));list.push(x)}
      if(role==='nav')r.nav=[...r.nav,...list].slice(-6);else r[role]=list[0]
      if(role==='mobile'){r.antenne=String(list[0].info.delta[0]).replace('.',',');if(list[0].info.marker)r.nom=list[0].info.marker}
      if(role==='base')r.antenneBase=String(list[0].info.delta[0]).replace('.',',')
      m.out=null
    }catch(e){toast(e.message,'error')}
    if(shown('rinex'))render()
  }
  function basePoint(){
    const r=m.rx
    if(r.origine==='entete'){if(!r.base?.info.xyz)throw Error('L’entête de la base ne donne pas de position.');return G.geodetic(r.base.info.xyz)}
    if(r.format==='xyz'){const v=[r.a,r.b,r.c].map(num);if(!v.every(Number.isFinite)||Math.abs(Math.hypot(...v)-6371000)>40000)throw Error('Coordonnées géocentriques de la base à corriger.');return G.geodetic(v)}
    const h=num(r.c);if(!r.a||!r.b||!Number.isFinite(h))throw Error('Indiquez la latitude, la longitude et la hauteur de la base.')
    return {lat:landCore.parseAngle(r.a),lon:landCore.parseAngle(r.b),h}
  }
  function stop(){if(!job)return;job.worker.terminate();clearInterval(job.timer);job=null}
  function run(){
    const r=m.rx
    try{
      if(!r.mobile||!r.base||!r.nav.length)throw Error('Ajoutez les fichiers du mobile, de la base et la navigation.')
      if([r.mobile,r.base,...r.nav].reduce((n,x)=>n+x.bytes.length,0)>LIMIT)throw Error('150 Mo au maximum pour l’ensemble des fichiers. Découpez la session.')
      const base=basePoint(),geoid=String(r.geoide).trim()?num(r.geoide):0,windows=r.mode==='kinematic'?G.occupations(r.windows):[];if(!Number.isFinite(geoid)||Math.abs(geoid)>110)throw Error('Ondulation du géoïde à corriger.')
      const own=r.mobile.info.xyz,far=own?(d=>Math.hypot(d.e,d.n,d.u))(G.gap(G.geodetic(own),base)):null
      if(far>300000)throw Error('La base est à '+nf(far/1000)+' km du mobile. Vérifiez ses coordonnées.')
      if(r.mode!=='dgps'&&!r.mobile.info.phase)throw Error('Le mobile n’a pas enregistré la phase. Choisissez « Différentiel de code ».')
      const conf={mode:r.mode,elevation:num(r.elevation),systems:r.systems,base,antenna:num(r.antenne),baseAntenna:num(r.antenneBase)}
      const runs=r.mode==='static'?['forward','backward'].map(direction=>G.config({...conf,direction})):[G.config({...conf,direction:r.mode==='kinematic'?'combined':'forward'})]
      const worker=new Worker('/gnss-worker.js'),began=Date.now(),user=sessionUser,mine=job={worker,began}
      const end=fn=>{if(job!==mine)return;stop();try{fn()}catch(e){toast(e.message,'error')}if(shown('rinex'))render()}
      mine.timer=setInterval(()=>{if(user!==sessionUser)return stop();const s=document.querySelector('.gn [data-run]');if(s)s.textContent='Calcul en cours · '+Math.round((Date.now()-began)/1000)+' s'},500)
      worker.onerror=()=>end(()=>{throw Error('Calcul interrompu. Le module RTKLIB n’a pas pu être chargé.')})
      worker.onmessage=({data})=>{if(data.error)end(()=>{throw Error(data.error)});else if(data.result)end(()=>finish(data.result,{base,geoid,windows,rx:{...r}}))}
      worker.postMessage({files:[r.mobile,r.base,...r.nav].map(x=>x.bytes),runs});m.out=null;render()
    }catch(e){toast(e.message,'error')}
  }
  function finish(texts,{base,geoid,windows,rx}){
    const track=G.positions(texts[0]);if(!track.length)throw Error('Aucune position calculée. Vérifiez que la base, le mobile et la navigation couvrent la même période.')
    const count=track.reduce((o,p)=>(o[p.q]=(o[p.q]||0)+1,o),{}),last=track.at(-1),line=G.gap(last,base),length=Math.hypot(line.e,line.n,line.u)
    let points
    if(rx.mode==='kinematic')points=windows.map(w=>G.occupy(track,w))
    else if(rx.mode==='static')points=[{...G.staticPoint(track,G.positions(texts[1])),name:rx.nom.trim()||'P1'}]
    else points=[{...G.average(track.map(p=>({lat:p.lat,lon:p.lon,alt:p.h,sep:0,quality:2,hrms:Math.hypot(p.sn,p.se),vrms:p.su,sats:p.ns}))),name:rx.nom.trim()||'P1',when:last.day+' '+last.clock.slice(0,8)+' GPST'}]
    points=points.map(p=>{
      if(p.missing)return p
      p.alt-=geoid;p.z=p.alt;p.label={Fix:'Fixe',Float:'Flottant',Autonome:rx.mode==='dgps'||p.q===4?'Différentiel de code':'Autonome'}[p.statut];p.extra='base '+(rx.source||(rx.origine==='entete'?'entête RINEX':'saisie'))
      p.remark=p.doubt||(rx.mode==='static'?'Aller et retour : '+cm(p.gap)+' en plan, '+cm(p.gapZ)+' en altitude · ratio '+nf(p.ratio,1):p.n+' époque(s), dispersion '+cm(p.spread)+(p.dropped?' · '+p.dropped+' moins bonnes écartées':''));p.g=grid(p);p.good=!!p.g;return p
    })
    m.out={tab:'rinex',title:G.MODES[rx.mode]+' · RTKLIB 2.4.3 b34',points,pos:texts[0],as:{antenna:0,shown:num(rx.antenne),height:geoid?'altitude, géoïde '+fix(geoid,3)+' m saisi':'h ellipsoïde',origin:'RTKLIB '+G.MODES[rx.mode].toLowerCase()},
      foot:(geoid?'Altitude = hauteur ellipsoïdale moins '+fix(geoid,3)+' m, valeur saisie par vous.':'Z est la hauteur au-dessus de l’ellipsoïde, pas l’altitude.')+' Les précisions sont relatives à la base ; ses propres erreurs s’y ajoutent.',
      head:`${facts([['Ligne de base',nf(length/1000,3)+' km'],['Époques',nf(track.length)],['Position finale',last.lat.toFixed(9)+', '+last.lon.toFixed(9)],['Hauteur ellipsoïdale',fix(last.h,3)+' m']])}<p class="gn-mix">${Object.entries(count).map(([q,n])=>tag({1:'ok',2:'warn'}[q]||'info',G.RTK[q][0]+' · '+nf(n/track.length*100,1)+' %')).join(' ')}</p>${length>20000?`<p class="ls-warn">${icon('alert',16)} Base à plus de 20 km : la résolution des ambiguïtés devient fragile. Contrôlez sur un point connu.</p>`:''}${rx.origine==='entete'?`<p class="ls-warn">${icon('alert',16)} La base vient de l’entête RINEX : sa position peut être fausse de plusieurs mètres, et le point avec elle.</p>`:''}`}
  }
  function rinex(){
    const r=m.rx,box=(role,title,multiple)=>{const x=role==='nav'?r.nav:r[role]&&[r[role]];return `<div class="gn-file"><b>${title}</b>${x?.length?x.map(f=>`<span>${esc(f.name)}<small>RINEX ${f.info.version}${f.info.start?' · '+esc(f.info.start)+' GPS':''}${f.info.receiver?' · '+esc(f.info.receiver):''}${f.info.type==='obs'?f.info.dual?' · bifréquence':f.info.phase?' · monofréquence':' · code seul':''}</small></span>`).join(''):'<small>Aucun fichier</small>'}<label class="btn lx-file">${x?.length&&!multiple?'Remplacer':'Ajouter'}<input type="file" data-rinex="${role}" aria-label="${title}" ${multiple?'multiple':''}></label></div>`}
    const field=(k,n,more='inputmode="decimal"')=>`<label>${n}<input name="${k}" data-rx value="${esc(r[k])}" ${more}></label>`
    return `<section class="ls-panel"><header><h2>Fichiers RINEX 2 ou 3</h2></header><div class="gn-files">${box('mobile','Mobile (observations)')}${box('base','Base ou station permanente (observations)')}${box('nav','Navigation',true)}</div><p class="ls-note">Fichiers texte ou .gz, 150 Mo au total. Le calcul se fait sur cet appareil, rien n’est envoyé.</p></section>
      <section class="ls-panel"><header><h2>Base</h2></header><div class="ls-fields"><label>Position de la base<select name="origine" data-rx>${options([['saisie','Coordonnées connues'],['entete','Position approchée de l’entête']],r.origine)}</select></label>${r.origine==='saisie'?`<label>Format<select name="format" data-rx>${options([['llh','Latitude, longitude, hauteur'],['xyz','X, Y, Z géocentriques']],r.format)}</select></label>${r.format==='llh'?field('a','Latitude','placeholder="5.3599 ou 5° 21′ 35″ N"')+field('b','Longitude','placeholder="-3.9512 ou 3° 57′ 4″ O"')+field('c','Hauteur ellipsoïdale (m)'):field('a','X (m)')+field('b','Y (m)')+field('c','Z (m)')}${field('source','Source des coordonnées','maxlength="60" placeholder="Fiche de la station…"')}`:''}${field('antenneBase','Hauteur d’antenne de la base (m)')}</div></section>
      <section class="ls-panel"><header><h2>Mobile et calcul</h2></header><div class="ls-fields"><label>Méthode<select name="mode" data-rx>${options(Object.entries(G.MODES),r.mode)}</select></label>${field('antenne','Hauteur d’antenne du mobile (m)')}${field('elevation','Élévation minimale (°)')}${field('geoide','Ondulation du géoïde (m), facultatif')}${r.mode==='kinematic'?'':field('nom','Nom du point','maxlength="100"')}<label>Code<input name="code" maxlength="60" value="${esc(m.form.code)}"></label><label>Levé<select name="leve">${leves()}</select></label>
      ${r.mode==='kinematic'?`<label class="wide">Points occupés : nom ; début ; fin (heure GPS)<textarea name="windows" data-rx rows="4" placeholder="B1 ; 08:15:00 ; 08:15:30">${esc(r.windows)}</textarea></label>`:''}</div><fieldset class="gn-sys"><legend>Constellations</legend>${[['G','GPS'],['E','Galileo'],['C','BeiDou'],['R','GLONASS, sans résolution d’ambiguïtés']].map(([k,n])=>`<label><input type="checkbox" data-sys="${k}" ${r.systems.includes(k)?'checked':''}> ${n}</label>`).join('')}</fieldset>
      <div class="ls-exports">${job?'<button type="button" class="btn" data-cancel>Arrêter le calcul</button>':'<button type="button" class="btn primary" data-compute>Lancer le calcul</button>'}</div><p role="status" data-run>${job?'Calcul en cours…':''}</p></section>${results()}
      <p class="ls-note">Calcul par RTKLIB 2.4.3 b34 (T. Takasu, licence BSD), éphémérides diffusées, sans calibration d’antenne. « Fixe » n’est affiché que si les ambiguïtés sont résolues avec un ratio d’au moins 3 et, en statique, si l’aller et le retour concordent à 3 cm. Une solution fixe peut rester fausse sous un arbre ou près d’un mur : contrôlez sur un point connu. Le différentiel de code donne une précision de quelques décimètres à plusieurs mètres.</p>`
  }

  // --- Page ------------------------------------------------------------------------------------------------------
  function render(){
    if(owner!==sessionUser){if(owner){close();stop();shot=null;tape=null;m=fresh()}owner=sessionUser}
    const root=mount(`<div class="ls-tabs" role="tablist" aria-label="Récepteur GNSS">${TABS.map(([k,n])=>`<button type="button" role="tab" data-tab="${k}" aria-selected="${k===m.tab}">${n}</button>`).join('')}</div><div class="gn">${{recepteur,fichier,rinex}[m.tab]()}</div><div class="lpi-bar">${register('points','Carnet de points')}${can('leves','write')?'<button type="button" class="btn" data-survey>Créer un levé</button>':''}</div>`,{
      tab:k=>{m.tab=k;render()},serial:()=>connect(serial),ble:()=>connect(bluetooth),close,measure,ntripgo:()=>{startFixes()},ntripstop:cutFixes,ntriplist:()=>{stations()},ntrippick:v=>{m.form.montage=v;m.ntrip.list=null;render()},tapego:tapeStart,tapestop:tapeStop,tapesave:tapeSave,tapedrop:()=>{tape=null;tapeBox()},abort:()=>{shot=null;controls()},keep,average:computeNmea,store,compute:run,cancel:()=>{stop();render()},
      survey:()=>create('leves',{methode:m.tab==='rinex'?'GNSS statique':'GNSS RTK',date:today(),etat:'Sur le terrain'}),pos:()=>landGrid.download('trajectoire-'+today()+'.pos',m.out.pos,'text/plain')})
    root.oninput=root.onchange=e=>{
      const t=e.target,n=t.name
      if(t.type==='file'){if(e.type!=='change'||!t.files.length)return;return t.dataset.nmea!==undefined?pickNmea(t.files[0]):pickRinex(t.dataset.rinex,[...t.files])}
      if(t.dataset.ntripkey!==undefined){m.ntrip[n]=t.value;return}
      if(t.dataset.sys){if(e.type==='change')m.rx.systems=[...root.querySelectorAll('[data-sys]:checked')].map(x=>x.dataset.sys);return}
      if(t.dataset.rx!==undefined){m.rx[n]=t.value;if(e.type==='change'&&['origine','format','mode'].includes(n)){m.out=null;render()}return}
      if(n==='windows'){m.windows=t.value;return}
      if(!n)return
      m.form[n]=t.type==='checkbox'?t.checked:t.value
      if(e.type==='change'){const {nom,leve,code,...rest}=m.form;try{localStorage.setItem(KEY,JSON.stringify(rest))}catch{}if(n==='leve'){controls();signal();if(m.out){for(const p of m.out.points)if(!p.missing&&p.g!==undefined){const g=grid(p);p.good=p.good&&!!g;p.g=g}render()}}}
    }
    controls();signal()
  }
  landPilot.add({'foncier-gnss':render})
  globalThis.landGnss={now,tab(k){m.tab=k;go('foncier-gnss')},close,reset(){close();stop();shot=null;tape=null;m=fresh();owner=null}}
})()
