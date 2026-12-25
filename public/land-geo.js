// Contrôles cadastraux et géométrie · calculs locaux en UTM 30 Nord, sans accès à l’écran ni au réseau.
;(()=>{
  const {plain,days,addMonths,right}=landSheets
  const has=v=>v!==undefined&&v!==null&&v!==''
  const many=(n,words)=>nf(n)+' '+words.replace(/\(s\)/g,n>1?'s':'')
  const nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d})
  const fail=m=>{throw Error(m)}

  // --- Géométrie ----------------------------------------------------------------
  const bbox=pts=>pts.reduce((b,[x,y])=>[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x),Math.max(b[3],y)],[Infinity,Infinity,-Infinity,-Infinity])
  const near=(a,b,d=0)=>a[0]-d<=b[2]&&b[0]-d<=a[2]&&a[1]-d<=b[3]&&b[1]-d<=a[3]
  const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
  const signed=r=>r.reduce((n,p,i)=>n+cross(r[0],p,r[(i+1)%r.length]),0)/2
  // Découpe par un triangle, côté gauche de chaque arête.
  function clip(ring,tri){
    let out=ring
    for(let i=0;i<3&&out.length;i++){
      const a=tri[i],b=tri[(i+1)%3],next=[]
      out.forEach((p,j)=>{
        const q=out[(j+1)%out.length],u=cross(a,b,p),v=cross(a,b,q)
        if(u>=0)next.push(p)
        if(u>0&&v<0||u<0&&v>0){const t=u/(u-v);next.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])])}
      })
      out=next
    }
    return out.length>2?signed(out):0
  }
  // Surface commune exacte, contours concaves compris · somme signée sur un éventail de triangles.
  function overlap(a,b){
    if(!near(bbox(a),bbox(b)))return 0
    const o=b[0],move=r=>r.map(p=>[p[0]-o[0],p[1]-o[1]]),s=move(a),t=move(b)
    let total=0
    for(let i=1;i<t.length-1;i++){
      const tri=[t[0],t[i],t[i+1]],w=signed(tri)
      if(w)total+=Math.sign(w)*clip(s,w>0?tri:[tri[0],tri[2],tri[1]])
    }
    return Math.abs(total)
  }
  function inside(p,ring){
    let hit=false
    ring.forEach((a,i)=>{const b=ring[(i+1)%ring.length];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<a[0]+(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1]))hit=!hit})
    return hit
  }
  const edges=s=>s.pts.length<2?[[s.pts[0],s.pts[0]]]:s.pts.slice(0,s.closed?undefined:-1).map((p,i)=>[p,s.pts[(i+1)%s.pts.length]])
  function toEdge(p,[a,b]){
    const x=b[0]-a[0],y=b[1]-a[1],l=x*x+y*y,t=l?Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*y)/l)):0
    return Math.hypot(p[0]-a[0]-t*x,p[1]-a[1]-t*y)
  }
  const meet=([a,b],[c,d])=>cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0
  // Plus courte distance entre deux formes · point, ligne ou surface.
  function gap(a,b){
    if(a.closed&&inside(b.pts[0],a.pts)||b.closed&&inside(a.pts[0],b.pts))return 0
    let best=Infinity
    const u=edges(a),v=edges(b)
    for(const e of u)for(const f of v){
      if(meet(e,f))return 0
      best=Math.min(best,toEdge(e[0],f),toEdge(e[1],f),toEdge(f[0],e),toEdge(f[1],e))
    }
    return best
  }
  // Douglas-Peucker, pour ramener un tracé trop détaillé à la taille d’une cellule.
  function simplify(pts,tolerance){
    const keep=new Set([0,pts.length-1]),stack=[[0,pts.length-1]]
    while(stack.length){
      const [i,j]=stack.pop();let worst=tolerance,at=-1
      for(let k=i+1;k<j;k++){const d=toEdge(pts[k],[pts[i],pts[j]]);if(d>worst){worst=d;at=k}}
      if(at>0){keep.add(at);stack.push([i,at],[at,j])}
    }
    return pts.filter((_,i)=>keep.has(i))
  }
  const cache=new Map()
  // Forme d’une ligne de registre. Un contour est dans le fuseau de sa longitude, 30 par défaut.
  function shape(row){
    const key=[row.contour,row.lat,row.lon,row.forme].join('|')
    if(cache.has(key))return cache.get(key)
    let out=null
    try{
      const zone=Number.isFinite(row.lon)?landCore.zoneOf(row.lon):30
      let pts=has(row.contour)?landCore.readPoints(row.contour).map(p=>[p.x,p.y]):[]
      if(pts.length>1&&pts[0][0]===pts.at(-1)[0]&&pts[0][1]===pts.at(-1)[1])pts.pop()
      const closed=row.forme!=='Ligne'&&pts.length>2,surface=closed?Math.abs(signed(pts)):0
      if(zone!==30)pts=pts.map(p=>{const [lon,lat]=landCore.fromUtm(p[0],p[1],zone);return landCore.toUtm(lon,lat,30)})
      const at=Number.isFinite(row.lat)&&Number.isFinite(row.lon)?landCore.toUtm(row.lon,row.lat,30):null
      if(closed||pts.length>1&&row.forme==='Ligne')out={pts,closed,at:at||(closed?landCore.centroid(pts):pts[Math.floor(pts.length/2)]),marked:!!at,surface,box:bbox(pts)}
      else if(at)out={pts:[at],closed:false,at,marked:true,box:bbox([at])}
    }catch{}
    if(cache.size>20000)cache.clear()
    cache.set(key,out)
    return out
  }
  // L’ouest du pays sort de la grille du fuseau 30 : inversion numérique au-delà de sa limite.
  function lonlat([x,y]){
    if(x>=100000&&x<=900000)return landCore.fromUtm(x,y,30)
    let lon=-3+(x-500000)/110000,lat=y/110600
    for(let i=0;i<25;i++){const [u,v]=landCore.toUtm(lon,lat,30);lon+=(x-u)/110900/Math.cos(lat*Math.PI/180);lat+=(y-v)/110600;if(Math.hypot(x-u,y-v)<1e-4)break}
    return [lon,lat]
  }
  const contour=(pts,zone=30)=>pts.map(([lon,lat])=>landCore.toUtm(lon,lat,zone).map(n=>n.toFixed(2)).join(' ')).join('\n')

  // --- Superpositions ------------------------------------------------------------
  const HOLDS=['Titre mère','Lotissement approuvé']
  const memo=new WeakMap()
  function spatial(ctx){
    if(memo.has(ctx))return memo.get(ctx)
    const out=new Map(),add=(id,x)=>out.set(id,[...out.get(id)||[],x])
    const plots=ctx.rows('parcelles').map(row=>({row,s:shape(row)})).filter(x=>x.s).sort((a,b)=>a.s.box[0]-b.s.box[0])
    const zones=ctx.rows('zones').map(row=>({row,s:shape(row)})).filter(x=>x.s)
    const area=s=>Math.abs(signed(s.pts))
    plots.forEach((a,i)=>{
      if(a.s.closed)for(let j=i+1;j<plots.length&&plots[j].s.box[0]<=a.s.box[2];j++){
        const b=plots[j]
        // Une parcelle issue d’un morcellement recouvre normalement sa parcelle mère.
        if(!b.s.closed||a.row.mere===b.row.id||b.row.mere===a.row.id)continue
        const common=overlap(a.s.pts,b.s.pts)
        // Un mètre carré ou un demi pour cent · marge de levé, pas un empiètement.
        if(common>Math.max(1,Math.min(area(a.s),area(b.s))*.005)){
          add(a.row.id,{tone:'danger',title:'Chevauche une autre parcelle',detail:b.row.designation+' · '+nf(common,1)+' m² en commun',sheet:'parcelles',id:b.row.id})
          add(b.row.id,{tone:'danger',title:'Chevauche une autre parcelle',detail:a.row.designation+' · '+nf(common,1)+' m² en commun',sheet:'parcelles',id:a.row.id})
        }
      }
      for(const z of zones){
        // Une limite de sous-préfecture situe le terrain, elle n’interdit rien.
        if(z.row.nature==='Limite administrative')continue
        // Recul propre à la zone, sinon règle saisie pour ce type de voie, de réseau ou d’eau.
        const kind=z.row.voie||{'Ligne haute tension':'Ligne haute tension','Canalisation':'Canalisation','Cours d’eau':'Cours d’eau','Piste rurale':'Piste rurale'}[z.row.nature],norm=!z.row.recul&&kind?globalThis.landChecks?.rule(ctx,kind,a.row.commune):null
        const setback=z.row.recul||norm?.distance||0
        if(!near(a.s.box,z.s.box,setback))continue
        const link={sheet:'zones',id:z.row.id},name=z.row.nature+' · '+z.row.nom
        if(HOLDS.includes(z.row.nature)){
          if(!a.s.closed||!z.s.closed)continue
          const common=overlap(a.s.pts,z.s.pts),out=area(a.s)-common
          if(common>1)add(a.row.id,out>Math.max(1,area(a.s)*.005)?{tone:'danger',title:'Dépasse la limite',detail:name+' · '+nf(out,1)+' m² en dehors',...link}:{tone:'ok',title:'Contenue dans la limite',detail:name,...link})
          continue
        }
        const common=a.s.closed&&z.s.closed?overlap(a.s.pts,z.s.pts):0,d=gap(a.s,z.s)
        if(common>1)add(a.row.id,{tone:'danger',title:'Empiète sur une zone',detail:name+' · '+nf(common,1)+' m²',...link})
        else if(d===0&&!(a.s.closed&&z.s.closed))add(a.row.id,{tone:'danger',title:'Située dans une zone',detail:name,...link})
        else if(setback&&d<setback){
          // Un recul compté depuis l’axe ne se juge pas depuis le bord d’une emprise : la mesure revient au terrain.
          const unsure=norm?.depuis==='Axe'&&z.s.closed
          add(a.row.id,{tone:unsure?'warn':'danger',title:unsure?'Recul à mesurer depuis l’axe':'Recul insuffisant',detail:name+' · '+nf(d,1)+' m pour '+(norm?globalThis.landChecks.cited(norm):nf(setback,1)+' m demandés'),...link})
        }
      }
    })
    memo.set(ctx,out)
    return out
  }
  // Repère le plus proche de chaque nature, à vol d’oiseau.
  function nearby(ctx,s,limit=20000){
    const best=new Map()
    for(const sheet of ['reperes','zones'])for(const row of ctx.rows(sheet)){
      const t=shape(row)
      if(!t||!row.nature||HOLDS.includes(row.nature)||!near(s.box,t.box,limit))continue
      const d=gap(s,t)
      if(d<=limit&&!(best.get(row.nature)?.d<=d))best.set(row.nature,{sheet,row,d})
    }
    return [...best.values()].sort((a,b)=>a.d-b.d)
  }

  // --- Plateformes et services ------------------------------------------------------
  // Aucune interface ouverte aux logiciels tiers n’est publiée : la consultation se fait sur le portail ou au guichet.
  const platforms=[
    ['SIGFU',['parcelles','lots'],'Statut de la parcelle ou de la demande d’ACD','https://sigfu.gouv.ci',r=>r.section||r.idufci||r.numero],
    ['IDUFCI',['parcelles','lots'],'Identifiant unique de la parcelle','https://idufci.construction.gouv.ci',r=>r.section||r.idufci],
    ['Conservation foncière',['parcelles','lots','developments'],'Titre foncier, propriétaire inscrit, hypothèques et oppositions','https://econsultation.dgi.gouv.ci',r=>r.numero||r.cadastralRef||r.reference],
    ['GUFH',['parcelles'],'Authenticité de l’ACD ou de la lettre d’attribution','',r=>r.numero],
    ['Mairie ou service de l’urbanisme',['parcelles','lots','developments'],'Arrêté d’approbation et plan du lotissement affiché','',r=>r.lotissement||r.sourceRef||r.reference],
    ['Journal officiel',['developments'],'Publication de l’arrêté d’approbation','',r=>r.sourceRef||r.reference],
    ['AFOR',['parcelles'],'Certificat foncier rural','',r=>r.numero,r=>r.titre==='Certificat foncier'||r.titre==='Attestation villageoise'],
    ['OGE-CI',['parcelles','developments'],'Inscription du géomètre-expert signataire','',()=>'']
  ].map(([name,kinds,ask,url,ref,when])=>({name,kinds,ask,url,ref,when}))
  const field={parcelles:'parcelle',lots:'lot',developments:'lotissement'}
  // L’adresse saisie par l’agence dans « Services externes » remplace celle proposée.
  function services(ctx,kind,row){
    const seen=ctx.index('verifications',field[kind]).get(row.id)||[],own=new Map(ctx.rows('connecteurs').map(c=>[plain(c.service),c]))
    return platforms.filter(p=>p.kinds.includes(kind)&&(!p.when||p.when(row))).map(p=>{
      const c=own.get(plain(p.name)),url=/^https:\/\/[^\s]+$/i.test(c?.portail||'')?c.portail:p.url
      const list=seen.filter(v=>plain(v.plateforme)===plain(p.name)).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id),last=list[0]
      return {...p,url,reference:String(p.ref(row)||''),last,count:list.length,state:last?ctx.get('verifications','suivi',last):'À faire'}
    })
  }

  // L’approbation d’un lotissement se prouve par une consultation consignée, jamais par défaut.
  const approval=(ctx,d)=>d?(ctx.index('verifications','lotissement').get(d.id)||[]).find(v=>v.resultat==='Conforme'&&['Mairie ou service de l’urbanisme','Journal officiel'].includes(v.plateforme)):null
  function approved(ctx,d){
    const v=approval(ctx,d)
    return v?['ok','Vérifiée · '+v.plateforme+(v.recherche?' · '+v.recherche:''),{sheet:'verifications',id:v.id}]:['warn',(d?.sourceRef?'Pièce source '+d.sourceRef+' · ':'')+'Arrêté à vérifier auprès de l’urbanisme ou au Journal officiel',{}]
  }

  // --- Contrôles -------------------------------------------------------------------
  const lotKey=(name,block,number)=>[name,block,number].map(plain).join('/')
  const country=(lon,lat)=>lat>=4&&lat<=10.8&&lon>=-8.7&&lon<=-2.4
  function match(data,kind,row){
    if(kind==='parcelles'){
      if(!has(row.lotissement)||!has(row.lot))return null
      const names=new Map(data.developments.map(d=>[d.id,d.name])),key=lotKey(row.lotissement,row.ilot,row.lot)
      return data.lots.find(l=>lotKey(names.get(l.developmentId),l.blockCode,l.number)===key)||null
    }
    const name=data.developments.find(d=>d.id===row.developmentId)?.name,key=lotKey(name,row.blockCode,row.number)
    return data.ctx.rows('parcelles').find(p=>has(p.lot)&&lotKey(p.lotissement,p.ilot,p.lot)===key)||null
  }
  function check(data,kind,row){
    const {ctx,lots,developments,today=ctx.today}=data,out=[],add=(tone,title,detail='',link={})=>out.push({tone,title,detail,...link})
    const gapOf=(a,b,what)=>{const p=Math.abs(a-b)/b*100;add(p>5?'danger':p>2?'warn':'ok',what,nf(a,1)+' m² pour '+nf(b,1)+' m² · écart de '+nf(p,1)+' %')}
    if(kind==='parcelles'){
      const s=shape(row),flags=ctx.risk(row).flags,twin=match(data,kind,row)
      const missing=[['commune','commune'],['lotissement','lotissement'],['ilot','îlot'],['lot','lot']].filter(([k])=>!has(row[k])).map(x=>x[1])
      add(missing.length?'warn':'ok','Identité de la parcelle',missing.length?'À renseigner · '+missing.join(', '):[row.commune,row.lotissement,'îlot '+row.ilot,'lot '+row.lot].join(' · '))
      const doubles=flags.filter(f=>/déjà enregistrés|en double|Homonymie/.test(f))
      add(doubles.length?doubles.some(f=>!/Homonymie/.test(f))?'danger':'warn':'ok','Doublons et homonymes',doubles.join(' · ')||'Aucun dans vos registres')
      const none=!has(row.titre)||row.titre==='Aucun'
      add(none||row.controle==='Non conforme'?'danger':row.controle==='Conforme'&&has(row.numero)?'ok':'warn','Titre',none?'Aucun titre renseigné':[row.titre,row.numero||'numéro manquant',row.controle||'à contrôler'].join(' · '))
      add(row.approuve==='Oui'?'ok':row.approuve==='Non'?'danger':'warn','Approbation du lotissement',row.approuve==='Oui'?'Déclarée approuvée':row.approuve==='Non'?'Non approuvé ou suspendu':'À vérifier')
      const kin=has(row.ensemble)?ctx.index('parcelles','ensemble').get(row.ensemble)||[row]:[row],whole=kin.reduce((n,r)=>n+(r.levee||r.surface||0),0)
      if(kin.length>1)add('ok','Contour en plusieurs parties',many(kin.length,'partie(s)')+' · '+nf(whole,1)+' m² au total')
      if(row.surface&&row.levee)gapOf(row.levee,row.surface,'Surface levée et déclarée')
      else add('warn','Surface levée et déclarée','Une des deux surfaces manque')
      if(s?.closed&&(row.levee||row.surface))gapOf(s.surface,row.levee||row.surface,'Surface du contour')
      if(!s)add('warn','Position','Coordonnées ou contour à renseigner')
      else{
        const [lon,lat]=lonlat(s.at)
        const off=s.closed&&s.marked?gap({pts:[s.at],closed:false},s):0
        add(!country(lon,lat)||off>20?'danger':'ok','Position',!country(lon,lat)?'En dehors de la Côte d’Ivoire':off>20?'Le point GPS est à '+nf(off)+' m du contour':lat.toFixed(6)+', '+lon.toFixed(6)+(s.closed?'':' · contour à relever'))
        // Comparaison avec les limites ouvertes, quand elles sont chargées. Jamais bloquante.
        const place=country(lon,lat)?globalThis.landRef?.check(row.commune,lon,lat):null
        if(place)add(place.tone,place.title,place.detail)
      }
      const found=spatial(ctx).get(row.id)||[],zones=ctx.rows('zones').length
      out.push(...found)
      if(!zones)add('off','Zones protégées et servitudes','Aucune zone enregistrée. Importez vos couches pour lancer ce contrôle.')
      else if(!s)add('off','Zones protégées et servitudes','Impossible sans position')
      else if(!found.some(f=>f.sheet==='zones'&&f.tone!=='ok'))add('ok','Zones protégées et servitudes','Aucun empiètement parmi '+many(zones,'zone(s) enregistrée(s)'))
      if(row.zone&&row.zone!=='Aucune')add('danger','Contrainte déclarée',row.zone)
      const open=(ctx.index('oppositions','parcelle').get(row.id)||[]).filter(o=>o.etat!=='Levée')
      add(row.litige==='Oui'||open.length?'danger':row.litige==='Non'?'ok':'warn','Litiges et oppositions',open.length?open.map(o=>o.objet).join(' · '):row.litige==='Oui'?'Litige signalé':row.litige==='Non'?'Aucun signalé':'À vérifier',open.length?{sheet:'oppositions',id:open[0].id}:{})
      if(twin){
        if(whole)gapOf(whole,twin.area,'Surface dans le stock de lots')
        const other=twin.status==='Vendu'&&twin.clientId&&row.proprietaire&&twin.clientId!==row.proprietaire
        add(other?'danger':'ok','Lot du stock',other?'Vendu à un autre client que le propriétaire indiqué':'Statut · '+twin.status,{lot:twin.id})
      }
    }
    if(kind==='lots'){
      const project=developments.find(d=>d.id===row.developmentId),plot=match(data,kind,row)
      const same=lots.filter(l=>l.id!==row.id&&l.status!=='Inactif'&&l.developmentId===row.developmentId&&plain(l.blockCode)===plain(row.blockCode)&&plain(l.number)===plain(row.number))
      add(same.length?'danger':'ok','Numéro unique',same.length?'Même îlot et même numéro dans le lotissement':'Îlot et numéro sans doublon')
      const codes=['idufci','cadastralRef'].filter(k=>has(row[k])),twice=codes.some(k=>lots.some(l=>l.id!==row.id&&plain(l[k])===plain(row[k])))
      add(twice?'danger':codes.length?'ok':'warn','Référence cadastrale',twice?'Déjà portée par un autre lot':codes.map(k=>row[k]).join(' · ')||'IDUFCI ou référence à renseigner')
      const blocks=data.blocks?.(row)||[]
      add(blocks.length?'warn':'ok','Conditions de vente',blocks.join(' · ')||'Contrôles internes levés')
      if(row.freeze)add('danger','Lot gelé',row.freeze)
      {const [tone,text,link]=approved(ctx,project);add(tone,'Approbation du lotissement',text,link)}
      if(plot){
        const size=(has(plot.ensemble)?data.ctx.index('parcelles','ensemble').get(plot.ensemble)||[plot]:[plot]).reduce((n,r)=>n+(r.levee||r.surface||0),0);if(size)gapOf(row.area,size,'Surface dans le registre des parcelles')
        const bad=check(data,'parcelles',plot).filter(x=>x.tone==='danger')
        add(bad.length?'danger':'ok','Parcelle correspondante',bad.length?bad.map(b=>b.title).join(' · '):plot.designation,{sheet:'parcelles',id:plot.id})
      }else add('off','Position et zones','Aucune parcelle avec ce lotissement, cet îlot et ce lot')
    }
    if(kind==='developments'){
      const list=lots.filter(l=>l.developmentId===row.id&&l.status!=='Inactif'),sum=list.reduce((n,l)=>n+(l.area||0),0)+(row.roadArea||0)+(row.facilityArea||0)
      {const [tone,text,link]=approved(ctx,row);add(tone,'Arrêté d’approbation',text,link)}
      add(row.visa&&row.planVersion?'ok':'warn','Plan de référence',row.planVersion?'Version '+row.planVersion+(row.visa?'':' · visa interne manquant'):'Version du plan manquante')
      add(!list.length?'warn':row.area&&sum>row.area*1.001?'danger':'ok','Bilan des surfaces',!list.length?'Aucun lot enregistré':nf(sum)+' m² affectés sur '+nf(row.area||0)+' m²')
      const seen=new Map();for(const l of list){const k=lotKey('',l.blockCode,l.number);seen.set(k,[...seen.get(k)||[],l])}
      const twice=[...seen.values()].filter(x=>x.length>1)
      add(twice.length?'danger':'ok','Numérotation des lots',twice.length?twice.slice(0,5).map(x=>'Lot '+[x[0].blockCode,x[0].number].filter(Boolean).join(' · ')+' en '+x.length+' exemplaires').join(' · '):many(list.length,'lot(s) sans doublon'))
      const bare=list.filter(l=>!l.idufci&&!l.cadastralRef).length
      add(bare?'warn':'ok','Références cadastrales',bare?many(bare,'lot(s) sans IDUFCI ni référence'):'Tous les lots sont référencés')
      const sold=list.filter(l=>l.status==='Vendu').length
      if(sold&&!approval(ctx,row))add('warn','Ventes sans approbation vérifiée',many(sold,'lot(s) vendu(s)'))
      const part=globalThis.landChecks?0:list.filter(l=>l.usageType==='Compensation').length
      if(part)add('ok','Compensation villageoise',many(part,'lot(s) affecté(s)'))
      const homonyms=developments.filter(d=>d.id!==row.id&&plain(d.name)===plain(row.name))
      if(homonyms.length)add('warn','Homonymie',homonyms.map(d=>d.name+' · '+(d.city||'commune non précisée')).join(' · '))
    }
    globalThis.landChecks?.extra(data,kind,row,add,kind==='parcelles'?match(data,kind,row):null)
    for(const p of services(ctx,kind,row))if(p.last?.resultat==='Discordance'||p.last?.resultat==='Introuvable')add('danger',p.name,p.last.resultat+' le '+p.last.date.split('-').reverse().join('/'),{sheet:'verifications',id:p.last.id})
    return out.sort((a,b)=>rank[a.tone]-rank[b.tone])
  }
  const rank={danger:0,warn:1,off:2,ok:3}
  const level=list=>list.some(x=>x.tone==='danger')?'danger':list.some(x=>x.tone==='warn')?'warn':'ok'

  // --- Lecture de fichiers géographiques ----------------------------------------------
  function geojson(text,convert){
    let json;try{json=JSON.parse(text)}catch{fail('Fichier GeoJSON illisible.')}
    const items=[];let holes=0,rank=0
    const put=(g,name,p,part='')=>{
      if(!g)return
      const c=g.coordinates,label=name+part
      if(g.type==='Point')items.push({name:label,form:'Point',pts:[c],props:p})
      else if(g.type==='LineString')items.push({name:label,form:'Ligne',pts:c,props:p})
      else if(g.type==='Polygon'){const n=Math.max(0,c.length-1);holes+=n;items.push({name:label,form:'Surface',pts:c[0],props:p,...(n?{holes:n}:{})})}
      else if(/^Multi(Point|LineString|Polygon)$/.test(g.type))c.forEach((x,i)=>put({type:g.type.slice(5),coordinates:x},name,p,c.length>1?' ('+(i+1)+')':''))
      else if(g.type==='GeometryCollection')(g.geometries||[]).forEach((x,i)=>put(x,name,p,' ('+(i+1)+')'))
      else fail('Géométrie non prise en charge · '+String(g.type).slice(0,30))
    }
    const list=json?.type==='FeatureCollection'&&Array.isArray(json.features)?json.features:json?.type==='Feature'?[json]:[{geometry:json,properties:{}}]
    list.forEach((f,i)=>{const p=f?.properties||{};rank=items.length;put(f?.geometry,String(p.nom||p.name||p.NOM||p.NAME||p.designation||p.libelle||'Élément '+(i+1)).slice(0,200),p);link(items.slice(rank),i)})
    return finish(items,holes,convert)
  }
  // Les surfaces ou les lignes d’un même objet gardent un numéro commun : l’import les relie.
  const link=(list,n)=>{for(const form of ['Surface','Ligne']){const own=list.filter(x=>x.form===form);if(own.length>1)for(const x of own)x.set=n+form[0]}}
  // Lecture par motifs : le XML n’est jamais monté dans la page.
  function kml(text){
    if(/<!DOCTYPE|<!ENTITY/i.test(text)||!/<(?:[\w.-]+:)?kml\b/i.test(text))fail('Fichier KML invalide.')
    const plainText=s=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]*>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,'&').trim()
    const items=[];let holes=0,n=0
    for(const [,body] of text.matchAll(/<(?:[\w.-]+:)?Placemark\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?Placemark>/gi)){
      n++
      const name=(plainText(/<(?:[\w.-]+:)?name\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?name>/i.exec(body)?.[1]||'')||'Élément '+n).slice(0,200)
      holes+=(body.match(/<(?:[\w.-]+:)?innerBoundaryIs\b/gi)||[]).length
      const from=items.length,parts=[...body.matchAll(/<(?:[\w.-]+:)?(Point|LineString|Polygon)\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?\1>/gi)]
      parts.forEach(([,type,whole],i)=>{
        const inner=whole.replace(/<((?:[\w.-]+:)?innerBoundaryIs)\b[\s\S]*?<\/\1>/gi,''),empty=(whole.match(/<(?:[\w.-]+:)?innerBoundaryIs\b/gi)||[]).length
        const pts=(/<(?:[\w.-]+:)?coordinates\b[^>]*>([\s\S]*?)<\//i.exec(inner)?.[1]||'').trim().split(/\s+/).filter(Boolean).map(c=>c.split(',').map(Number))
        items.push({name:name+(parts.length>1?' ('+(i+1)+')':''),form:/point/i.test(type)?'Point':/line/i.test(type)?'Ligne':'Surface',pts,props:{},...(empty?{holes:empty}:{})})
      })
      link(items.slice(from),n)
    }
    return finish(items,holes)
  }
  // convert : passage de la projection du fichier vers la longitude et la latitude WGS 84.
  function finish(items,holes,convert=p=>p){
    if(!items.length)fail('Aucun élément géographique dans ce fichier.')
    if(items.length>5000)fail('5 000 éléments au maximum par fichier.')
    let reduced=0
    const rows=items.map(x=>{
      if(!Array.isArray(x.pts)||!x.pts.length||x.pts.length>200000)fail(x.name+' · tracé vide ou trop long.')
      let pts=x.pts.map(c=>{
        const [lon,lat]=Array.isArray(c)?convert(c):[]
        if(!Number.isFinite(lon)||!Number.isFinite(lat)||Math.abs(lon)>180||Math.abs(lat)>90)fail(x.name+' · longitude et latitude WGS 84 attendues, en degrés.')
        if(!country(lon,lat))fail(x.name+' · en dehors de la Côte d’Ivoire. Vérifiez l’ordre longitude, latitude.')
        return landCore.toUtm(lon,lat,30)
      })
      if(x.form==='Point')return {...x,at:convert(x.pts[0]),contour:''}
      if(pts.length>1&&Math.hypot(pts[0][0]-pts.at(-1)[0],pts[0][1]-pts.at(-1)[1])<.01&&x.form==='Surface')pts.pop()
      if(pts.length<(x.form==='Surface'?3:2))fail(x.name+' · pas assez de sommets.')
      const text=()=>pts.map(p=>p[0].toFixed(2)+' '+p[1].toFixed(2)).join('\n'),before=pts.length,all=pts
      for(let t=.25;text().length>8000;t*=2){if(t>70)fail(x.name+' · tracé trop détaillé. Simplifiez-le avant l’import.');pts=simplify(all,t)}
      if(pts.length<before)reduced++
      const c=x.form==='Surface'?landCore.centroid(pts):pts[Math.floor(pts.length/2)]
      // Une parcelle garde le fuseau de sa longitude ; une zone reste en fuseau 30.
      const at=lonlat(c),zone=landCore.zoneOf(at[0]),own=zone===30?pts:pts.map(p=>landCore.toUtm(...lonlat(p),zone))
      return {...x,at,contour:text(),own:own.map(p=>p[0].toFixed(2)+' '+p[1].toFixed(2)).join('\n'),area:x.form==='Surface'?Math.abs(signed(own)):0}
    })
    return {rows,holes,reduced}
  }
  globalThis.landGeo=Object.freeze({overlap,gap,inside,simplify,shape,contour,lonlat,spatial,nearby,services,match,check,level,geojson,kml,collect:finish,country,bbox,near,area:r=>Math.abs(signed(r)),platforms,HOLDS,right,days,addMonths})
})()
