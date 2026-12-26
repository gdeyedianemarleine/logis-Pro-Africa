// GNSS · lecture NMEA 0183, moyenne d’époques, entêtes RINEX et résultats RTKLIB. Aucun accès à l’écran ni au réseau.
;(()=>{
  const fail=m=>{throw Error(m)}
  const rad=Math.PI/180
  // Codes de qualité de la phrase GGA (NMEA 0183). 0, 6, 7 et 8 ne donnent aucune mesure.
  const QUALITY={0:['Aucune position','danger',null],1:['Autonome','warn','Autonome'],2:['Différentiel (DGNSS)','warn','Autonome'],3:['Service PPS','warn','Autonome'],4:['Fixe RTK','ok','Fix'],5:['Flottant RTK','warn','Float'],6:['Position estimée, sans mesure','danger',null],7:['Saisie manuelle','danger',null],8:['Simulateur','danger',null]}
  const RANK={Fix:3,Float:2,Autonome:1}
  const LIMITS={statut:'Fix',hrms:.03,vrms:.05,pdop:4,sats:5,age:10,gst:true}

  // --- NMEA 0183 --------------------------------------------------------------------------
  // Somme de contrôle · OU exclusif de tous les caractères entre $ et *.
  const checksum=body=>{let n=0;for(let i=0;i<body.length;i++)n^=body.charCodeAt(i);return n.toString(16).toUpperCase().padStart(2,'0')}
  function sentence(line){
    const m=/^\$([^$*]{5,250})\*([0-9A-Fa-f]{2})\s*$/.exec(line)
    if(!m)return {error:/^\$[^*]*$/.test(line)?'sans somme de contrôle':'illisible'}
    if(checksum(m[1])!==m[2].toUpperCase())return {error:'somme de contrôle fausse'}
    const f=m[1].split(','),id=f.shift()
    return {talker:id.slice(0,-3),type:id.slice(-3),f}
  }
  const number=s=>s!==undefined&&/^-?\d+(\.\d*)?$|^-?\.\d+$/.test(s)?Number(s):null
  function angle(v,side,digits){
    const m=new RegExp('^(\\d{'+digits+'})(\\d{2}(?:\\.\\d*)?)$').exec(v||'')
    if(!m||!/^[NSEW]$/.test(side||'')||(digits===2)!==/[NS]/.test(side))return null
    const x=Number(m[1])+Number(m[2])/60
    return Number(m[2])>=60||x>(digits===2?90:180)?null:/[SW]/.test(side)?-x:x
  }
  // Rassemble les phrases d’un même instant. Le flux peut être coupé n’importe où et mêlé à du binaire (RTCM, UBX).
  function reader(onEpoch){
    const stats={lines:0,bad:0,unsigned:0,epochs:0,types:{}}
    let rest='',cur=null
    function flush(){
      const e=cur;cur=null
      if(!e||e.quality===undefined)return
      if(e.void)e.quality=0
      stats.epochs++;onEpoch(e)
    }
    const at=time=>{if(cur&&cur.time&&cur.time!==time)flush();cur??={time};cur.time=time;return cur}
    function line(text){
      const s=sentence(text);stats.lines++
      if(s.error){s.error==='sans somme de contrôle'?stats.unsigned++:stats.bad++;return}
      const {type,f}=s;stats.types[type]=(stats.types[type]||0)+1
      if(['GGA','GST','RMC'].includes(type)&&!/^\d{6}(\.\d+)?$/.test(f[0])){if(type==='GGA'){flush();cur={time:'',quality:0};flush()}return}
      if(type==='GGA'){
        const e=at(f[0]);Object.assign(e,{lat:angle(f[1],f[2],2),lon:angle(f[3],f[4],3),quality:/^\d$/.test(f[5])?Number(f[5]):0,sats:number(f[6]),hdop:number(f[7]),alt:number(f[8]),sep:number(f[10]),age:number(f[12]),station:f[13]||'',digits:(f[1].split('.')[1]||'').length})
        if(e.lat===null||e.lon===null)e.quality=0
      }else if(type==='GST'){
        const [la,lo,h]=[f[5],f[6],f[7]].map(number)
        if(la!==null&&lo!==null)Object.assign(at(f[0]),{sn:la,se:lo,hrms:Math.hypot(la,lo),vrms:h})
      }else if(type==='RMC'){const e=at(f[0]);if(f[1]!=='A')e.void=true;if(/^\d{6}$/.test(f[8]))e.date='20'+f[8].slice(4)+'-'+f[8].slice(2,4)+'-'+f[8].slice(0,2)}
      else if(type==='GSA'&&cur){cur.mode=Number(f[1])||1;const p=number(f[14]);if(p!==null)cur.pdop=p}
    }
    return {stats,flush,
      feed(text){
        rest+=text
        const parts=rest.split(/[\r\n]+/);rest=parts.pop()
        if(rest.length>2000)rest=rest.slice(-300)
        for(const p of parts){const i=p.lastIndexOf('$');if(i>=0&&/^\$[A-Z]{5},/.test(p.slice(i)))line(p.slice(i))}
      },
      end(){if(rest){this.feed('\n')}flush()}}
  }
  function readNmea(text){const list=[],r=reader(e=>list.push(e));r.feed(text);r.end();return {epochs:list,stats:r.stats}}

  // Motifs de refus d’une époque. Une précision absente n’est jamais supposée bonne.
  function refuse(e,limits=LIMITS){
    const out=[],q=QUALITY[e.quality]||QUALITY[0],n=(v,d)=>v.toLocaleString('fr-FR',{maximumFractionDigits:d})
    if(!q[2])return [q[0]]
    if(RANK[q[2]]<RANK[limits.statut])out.push(q[0]+' : solution '+({Fix:'fixe RTK',Float:'flottante ou fixe',Autonome:'autonome'}[limits.statut])+' exigée')
    if(e.hrms==null){if(limits.gst)out.push('Précision absente : activez la phrase GST sur le récepteur')}
    else if(e.hrms>limits.hrms)out.push('Précision en plan de '+n(e.hrms,3)+' m pour '+n(limits.hrms,3)+' m admis')
    if(e.vrms!=null&&e.vrms>limits.vrms)out.push('Précision en altitude de '+n(e.vrms,3)+' m pour '+n(limits.vrms,3)+' m admis')
    else if(e.hrms!=null&&e.vrms==null&&limits.gst)out.push('Précision en altitude absente')
    if(e.pdop!=null&&e.pdop>limits.pdop)out.push('PDOP de '+n(e.pdop,1)+' pour '+n(limits.pdop,1)+' admis')
    if(e.mode<3)out.push('Position calculée sans altitude (2D)')
    if(e.sats!=null&&e.sats<limits.sats)out.push(e.sats+' satellites pour '+limits.sats+' exigés')
    if(e.age!=null&&RANK[q[2]]>1&&e.age>limits.age)out.push('Correction reçue il y a '+n(e.age,0)+' s')
    return out
  }
  const mean=list=>list.reduce((a,b)=>a+b,0)/list.length
  // La moyenne ne divise pas la précision par √N : les erreurs d’époques voisines sont liées.
  function average(list){
    if(!list.length)fail('Aucune époque retenue.')
    const lat=mean(list.map(e=>e.lat)),lon=mean(list.map(e=>e.lon)),has=k=>list.every(e=>Number.isFinite(e[k])),north=list.map(e=>(e.lat-lat)*110600),east=list.map(e=>(e.lon-lon)*111320*Math.cos(lat*rad))
    const alt=has('alt')?mean(list.map(e=>e.alt)):null,n=Math.max(1,list.length-1),spread=Math.sqrt(north.reduce((s,d,i)=>s+d*d+east[i]**2,0)/n),spreadZ=alt===null?null:Math.sqrt(list.reduce((s,e)=>s+(e.alt-alt)**2,0)/n)
    const worst=list.reduce((a,e)=>RANK[QUALITY[e.quality][2]]<RANK[QUALITY[a.quality][2]]?e:a),max=k=>{const v=list.map(e=>e[k]).filter(Number.isFinite);return v.length?Math.max(...v):null}
    return {n:list.length,lat,lon,alt,sep:has('sep')?mean(list.map(e=>e.sep)):null,quality:worst.quality,statut:QUALITY[worst.quality][2],spread,spreadZ,
      hrms:has('hrms')?Math.max(mean(list.map(e=>e.hrms)),spread):null,vrms:has('vrms')&&alt!==null?Math.max(mean(list.map(e=>e.vrms)),spreadZ):null,
      pdop:max('pdop'),age:max('age'),sats:Math.min(...list.map(e=>e.sats??99)),digits:Math.min(...list.map(e=>e.digits??9)),station:list.at(-1).station||'',date:list.at(-1).date||'',time:list.at(-1).time||''}
  }

  // --- Coordonnées du carnet ----------------------------------------------------------------
  // Le système vient du levé choisi ; sans levé, WGS 84 dans le fuseau de la longitude.
  function project(lon,lat,system){
    if(system==='Local')fail('Ce levé est en système local. Choisissez un levé en UTM.')
    const zone=Number(/UTM (\d\d)N/.exec(system||'')?.[1])||Math.floor((lon+180)/6)+1,old=/^Abidjan/.test(system||'')
    if(lat<0||zone<29||zone>31||Math.abs(lon-(zone*6-183))>6)fail('Position hors des fuseaux UTM 29 à 31 Nord. Le carnet ne peut pas la recevoir.')
    const [u,v]=old?landCore.fromWgs84(lon,lat,'abidjan87'):[lon,lat],[x,y]=landCore.toUtm(u,v,zone,old?'clarke':'wgs84')
    return {x,y,system:(old?'Abidjan 1987':'WGS 84')+' / UTM '+zone+'N'}
  }
  const round=v=>Math.round(v*1e4)/1e4
  // Cellules du registre « points ». L’altitude est celle du pied de la canne.
  function cells(p,{name,code,leve,system,antenna=0,height='mer',origin='',shown=antenna}={}){
    if(!String(name||'').trim())fail('Indiquez le nom du point.')
    if(!Number.isFinite(antenna)||antenna<0||antenna>10)fail('Hauteur d’antenne de 0 à 10 m.')
    if(!p.statut)fail('Aucune position valide.')
    const g=project(p.lon,p.lat,system),raw=p.alt===null?null:height==='ellipsoide'?(p.sep===null?fail('Le récepteur ne donne pas la séparation du géoïde.'):p.alt+p.sep):p.alt
    const f=(v,d)=>v.toLocaleString('fr-FR',{maximumFractionDigits:d}),note=[origin,p.when||[p.date,p.time&&p.time.slice(0,2)+':'+p.time.slice(2,4)+':'+p.time.slice(4,6)+' UTC'].filter(Boolean).join(' '),p.quality===2?'DGNSS':'',f(p.n,0)+' époque'+(p.n>1?'s':''),'antenne '+f(shown,3)+' m',raw===null?'':height==='ellipsoide'?'h ellipsoïde':height==='mer'?'altitude du récepteur':height,g.system,p.n>1?'dispersion '+f(p.spread*1000,0)+' mm':'',p.extra||''].filter(Boolean).join(' · ').slice(0,240)
    return Object.fromEntries(Object.entries({nom:String(name).trim().slice(0,240),code:code||null,leve:leve||null,x:round(g.x),y:round(g.y),z:raw===null?null:round(raw-antenna),statut:p.statut,hrms:p.hrms===null?null:round(p.hrms),vrms:p.vrms===null?null:round(p.vrms),pdop:p.pdop??null,note}).filter(([,v])=>v!==null&&v!==''))
  }
  // « P9 » devient « P10 », « B-007 » devient « B-008 ».
  const next=name=>/\d+$/.test(name||'')?name.replace(/\d+$/,n=>String(+n+1).padStart(n.length,'0')):name

  // --- RINEX ------------------------------------------------------------------------------------
  function rinex(text){
    const head=text.slice(0,60000).split(/\r?\n/),first=head[0]||'',label=l=>l.slice(60).trim()
    if(/COMPACT RINEX FORMAT|CRINEX/.test(first))fail('Fichier compressé Hatanaka (CRX). Décompressez-le d’abord avec l’outil RNXCMP du GSI.')
    if(!/RINEX VERSION \/ TYPE/.test(first))fail('Ce fichier n’est pas au format RINEX.')
    const version=Number(first.slice(0,9)),kind=first[20],end=head.findIndex(l=>/END OF HEADER/.test(l.slice(60)))
    if(!(version>=2&&version<4))fail('RINEX '+first.slice(0,9).trim()+' non pris en charge. Exportez en version 2 ou 3.')
    if(end<0)fail('Entête RINEX incomplète.')
    const get=name=>head.slice(0,end).find(l=>label(l)===name),nums=l=>l?l.slice(0,60).trim().split(/\s+/).map(Number):null
    const type=kind==='O'?'obs':'NGHJLCSE'.includes(kind)&&(version>=3?kind==='N':true)?'nav':null
    if(!type)fail('Type RINEX non pris en charge · '+kind)
    if(type==='nav')return {type,version}
    const xyz=nums(get('APPROX POSITION XYZ')),delta=nums(get('ANTENNA: DELTA H/E/N')),t=nums(get('TIME OF FIRST OBS')),v2=nums(get('# / TYPES OF OBSERV'))
    const codes=version<3?(get('# / TYPES OF OBSERV')||'').slice(6,60).trim().split(/\s+/):head.slice(0,end).filter(l=>label(l)==='SYS / # / OBS TYPES').flatMap(l=>l.slice(6,60).trim().split(/\s+/))
    return {type,version,marker:(get('MARKER NAME')||'').slice(0,60).trim(),antenna:(get('ANT # / TYPE')||'').slice(20,40).trim(),receiver:(get('REC # / TYPE / VERS')||'').slice(20,40).trim(),
      xyz:xyz?.length===3&&xyz.every(Number.isFinite)&&Math.hypot(...xyz)>6e6?xyz:null,delta:delta?.length===3&&delta.every(Number.isFinite)?delta:[0,0,0],start:t?`${t[0]}-${String(t[1]).padStart(2,'0')}-${String(t[2]).padStart(2,'0')} ${[t[3],t[4],Math.floor(t[5])].map(n=>String(n).padStart(2,'0')).join(':')}`:'',
      phase:codes.some(c=>/^L\d/.test(c)),dual:codes.some(c=>/^L[25]/.test(c)),count:v2?.[0]||codes.length}
  }
  function geodetic([x,y,z]){
    const a=6378137,e=.0066943799901413165,p=Math.hypot(x,y);let lat=Math.atan2(z,p*(1-e)),n=a
    for(let i=0;i<8;i++){n=a/Math.sqrt(1-e*Math.sin(lat)**2);lat=Math.atan2(z+e*n*Math.sin(lat),p)}
    return {lat:lat/rad,lon:Math.atan2(y,x)/rad,h:p/Math.cos(lat)-n}
  }
  function cartesian({lat,lon,h}){
    const a=6378137,e=.0066943799901413165,p=lat*rad,l=lon*rad,n=a/Math.sqrt(1-e*Math.sin(p)**2)
    return [(n+h)*Math.cos(p)*Math.cos(l),(n+h)*Math.cos(p)*Math.sin(l),(n*(1-e)+h)*Math.sin(p)]
  }
  // Options RTKLIB. Aucun texte libre n’y entre : seulement des nombres contrôlés et des choix fermés.
  const MODES={static:'Statique',kinematic:'Cinématique (PPK)',dgps:'Différentiel de code'}
  function config({mode='static',elevation=15,systems=['G','E'],base,antenna=0,baseAntenna=0,direction='forward'}){
    const range=(v,a,b,name)=>Number.isFinite(v)&&v>=a&&v<=b?v:fail(name+' de '+a+' à '+b+'.')
    if(!Object.hasOwn(MODES,mode))fail('Mode de calcul inconnu.')
    const bits=systems.reduce((n,s)=>n|({G:1,R:4,E:8,J:16,C:32}[s]||0),0);if(!bits)fail('Choisissez au moins une constellation.')
    if(!base)fail('Indiquez les coordonnées de la base.')
    return Object.entries({'pos1-posmode':mode,'pos1-frequency':'l1+l2','pos1-soltype':{forward:'forward',backward:'backward',combined:'combined'}[direction]||fail('Sens inconnu.'),'pos1-elmask':range(elevation,0,45,'Coupure d’élévation'),'pos1-dynamics':'off','pos1-ionoopt':'brdc','pos1-tropopt':'saas','pos1-sateph':'brdc','pos1-navsys':bits,
      'pos2-armode':mode==='dgps'?'off':'continuous','pos2-gloarmode':'off','pos2-bdsarmode':'on','pos2-arthres':3,'pos2-maxage':30,
      'out-solformat':'llh','out-outhead':'on','out-outopt':'on','out-timesys':'gpst','out-timeform':'hms','out-timendec':3,'out-degform':'deg','out-height':'ellipsoidal','out-solstatic':'all',
      'ant1-antdelu':range(antenna,0,10,'Hauteur d’antenne du mobile'),'ant2-antdelu':range(baseAntenna,0,10,'Hauteur d’antenne de la base'),
      'ant2-postype':'llh','ant2-pos1':range(base.lat,-90,90,'Latitude de la base'),'ant2-pos2':range(base.lon,-180,180,'Longitude de la base'),'ant2-pos3':range(base.h,-500,9000,'Hauteur de la base')}).map(([k,v])=>k+' ='+v).join('\n')+'\n'
  }
  const RTK={1:['Fixe',4],2:['Flottant',5],3:['SBAS',2],4:['Différentiel de code',2],5:['Autonome',1],6:['PPP',5]}
  function positions(text){
    const out=[]
    for(const l of text.split('\n')){
      if(!l||l[0]==='%')continue
      const c=l.trim().split(/\s+/);if(c.length<15)continue
      const [lat,lon,h,q,ns,sn,se,su]=c.slice(2,10).map(Number)
      if([lat,lon,h].every(Number.isFinite)&&RTK[q])out.push({day:c[0].replaceAll('/','-'),clock:c[1],lat,lon,h,q,ns,sn,se,su,ratio:Number(c[14])||0})
    }
    return out
  }
  const gap=(a,b)=>{const p=cartesian(a),q=cartesian(b),d=p.map((v,i)=>v-q[i]),f=b.lat*rad,l=b.lon*rad;return {e:-Math.sin(l)*d[0]+Math.cos(l)*d[1],n:-Math.sin(f)*Math.cos(l)*d[0]-Math.sin(f)*Math.sin(l)*d[1]+Math.cos(f)*d[2],u:Math.cos(f)*Math.cos(l)*d[0]+Math.cos(f)*Math.sin(l)*d[1]+Math.sin(f)*d[2]}}
  const point=(p,more)=>({n:1,lat:p.lat,lon:p.lon,alt:p.h,sep:0,quality:RTK[p.q][1],statut:QUALITY[RTK[p.q][1]][2],hrms:Math.hypot(p.sn,p.se),vrms:p.su,pdop:null,spread:0,when:p.day+' '+p.clock.slice(0,8)+' GPST',...more})
  // Statique · la solution finale de l’aller doit être retrouvée au retour, sinon elle n’est pas dite fixe.
  function staticPoint(ahead,back,tolerance=.03){
    if(!ahead.length)fail('RTKLIB n’a calculé aucune position. Vérifiez que base et mobile ont observé en même temps.')
    const p=ahead.at(-1),r=back.at(-1),d=r?gap(p,r):null,flat=d?Math.hypot(d.e,d.n):null,fixed=ahead.filter(x=>x.q===1).length/ahead.length
    const sure=p.q===1&&r?.q===1&&p.ratio>=3&&flat<=tolerance&&Math.abs(d.u)<=2*tolerance
    const out=point(p,{n:ahead.length,ratio:p.ratio,gap:flat,gapZ:d&&Math.abs(d.u),share:fixed})
    if(out.statut==='Fix'&&!sure){out.quality=5;out.statut='Float';out.doubt='Ambiguïtés annoncées résolues mais aller et retour ne concordent pas. Le point reste « flottant ».'}
    if(flat!==null){out.hrms=Math.max(out.hrms,flat/2);out.vrms=Math.max(out.vrms,Math.abs(d.u)/2)}
    out.spread=flat??0
    return out
  }
  // Cinématique · moyenne sur l’intervalle d’occupation noté au carnet, en temps GPS.
  function occupations(text){
    return String(text).split(/\n/).map(l=>l.trim()).filter(Boolean).map((l,i)=>{
      const c=l.split(/[;\t]/).map(s=>s.trim()),t=s=>/^\d{1,2}:\d{2}:\d{2}$/.test(s||'')?s.split(':').reduce((n,v)=>n*60+Number(v),0):fail('Ligne '+(i+1)+' · attendu Point ; 08:15:00 ; 08:15:30')
      const o={name:c[0]||fail('Ligne '+(i+1)+' · nom du point manquant.'),from:t(c[1]),to:t(c[2])};return o.to>=o.from?o:fail('Ligne '+(i+1)+' · la fin précède le début.')
    })
  }
  function occupy(list,{from,to,name}){
    const hit=list.filter(p=>{const t=p.clock.split(':').reduce((n,v)=>n*60+Number(v),0);return t>=from-.01&&t<=to+.01})
    if(!hit.length)return {name,missing:true}
    const best=Math.min(...hit.map(p=>p.q)),used=hit.filter(p=>p.q===best),a=average(used.map(p=>({lat:p.lat,lon:p.lon,alt:p.h,sep:0,quality:RTK[p.q][1],hrms:Math.hypot(p.sn,p.se),vrms:p.su,sats:p.ns})))
    return {...a,pdop:null,name,q:best,dropped:hit.length-used.length,when:used.at(-1).day+' '+used.at(-1).clock.slice(0,8)+' GPST'}
  }
  // --- Corrections RTCM 3 -------------------------------------------------------------------
  // Contrôle CRC-24Q de la norme RTCM 10403 : une trame abîmée est comptée, jamais présentée comme bonne.
  function crc24q(bytes,from,to){let c=0;for(let i=from;i<to;i++){c^=bytes[i]<<16;for(let k=0;k<8;k++){c<<=1;if(c&0x1000000)c^=0x1864cfb}}return c&0xffffff}
  function bits(b,at,n){let v=0;for(let i=at;i<at+n;i++)v=v*2+(b[i>>3]>>(7-(i&7))&1);return v}
  const signed=(b,at,n)=>{const v=bits(b,at,n);return v>=2**(n-1)?v-2**n:v}
  function rtcm(){
    const stats={frames:0,bad:0,bytes:0,types:{},base:null,station:null}
    let rest=new Uint8Array(0)
    return {stats,feed(chunk){
      stats.bytes+=chunk.length
      const b=new Uint8Array(rest.length+chunk.length);b.set(rest);b.set(chunk,rest.length)
      let i=0
      while(i<b.length){
        if(b[i]!==0xd3){i++;continue}
        if(i+3>b.length)break
        if(b[i+1]&0xfc){i++;continue}
        const size=(b[i+1]&3)<<8|b[i+2];if(i+size+6>b.length)break
        if(crc24q(b,i,i+3+size)!==(b[i+3+size]<<16|b[i+4+size]<<8|b[i+5+size])){stats.bad++;i++;continue}
        if(size>=2){
          const m=b.subarray(i+3,i+3+size),type=bits(m,0,12);stats.frames++;stats.types[type]=(stats.types[type]||0)+1
          // 1005 et 1006 : position du point de référence de l’antenne, au dixième de millimètre.
          if((type===1005||type===1006)&&size>=19){stats.station=bits(m,12,12);const xyz=[signed(m,34,38),signed(m,74,38),signed(m,114,38)].map(v=>v/1e4);if(Math.abs(Math.hypot(...xyz)-6371000)<40000)stats.base=geodetic(xyz)}
        }
        i+=size+6
      }
      rest=b.slice(i)
    }}
  }
  // Position de l’appareil au format GGA : les stations virtuelles en ont besoin pour calculer leurs corrections.
  function gga(e,when=new Date()){
    const two=n=>String(n).padStart(2,'0'),part=(v,d)=>{const a=Math.abs(v);let deg=Math.floor(a),min=((a-deg)*60).toFixed(5);if(Number(min)>=60){deg++;min='0.00000'}return String(deg).padStart(d,'0')+min.padStart(8,'0')}
    const body=`GPGGA,${two(when.getUTCHours())}${two(when.getUTCMinutes())}${two(when.getUTCSeconds())}.00,${part(e.lat,2)},${e.lat<0?'S':'N'},${part(e.lon,3)},${e.lon<0?'W':'E'},${e.quality||1},${two(Math.min(e.sats??8,99))},${(e.hdop??1).toFixed(1)},${(e.alt??0).toFixed(1)},M,${(e.sep??0).toFixed(1)},M,,`
    return '$'+body+'*'+checksum(body)
  }

  globalThis.gnssCore=Object.freeze({rtcm,gga,QUALITY,RANK,LIMITS,MODES,RTK,checksum,sentence,reader,readNmea,refuse,average,project,cells,next,rinex,geodetic,cartesian,config,positions,gap,point,staticPoint,occupations,occupy})
})()
