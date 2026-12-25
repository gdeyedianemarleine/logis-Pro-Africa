// Atelier du géomètre · écrans des calculs de public/surveyor-core.js et plan coté à l’échelle.
;(()=>{
  const core=landCore,s=surveyCore,{table,facts,warnText,zoneField,area,number,grid,lonlat}=landAtelier.kit,{extend,send}=landAtelier
  const nf=(v,d=3)=>v==null||!Number.isFinite(v)?'':Number(v).toLocaleString('fr-FR',{minimumFractionDigits:d>2?d:0,maximumFractionDigits:d})
  const fcfa=v=>nf(v,0)+' FCFA'
  const fixed=(v,d=2)=>Number(v).toLocaleString('fr-FR',{minimumFractionDigits:d,maximumFractionDigits:d})
  const cell=v=>v==null?'':String(Math.round(v*1e4)/1e4).replace('.',',')
  const opt=t=>t===undefined||String(t).trim()===''?null:number(t)
  const input=(v,k,label,more='inputmode="decimal"')=>`<label>${label}<input name="${k}" value="${esc(v[k]??'')}" ${more}></label>`
  const select=(v,k,label,list)=>`<label>${label}<select name="${k}">${list.map(([x,n])=>`<option value="${x}" ${String(v[k])===String(x)?'selected':''}>${n}</option>`).join('')}</select></label>`
  const note=t=>`<p class="ls-note">${t}</p>`
  const lines=points=>points.map(p=>[p.name,cell(p.x),cell(p.y),cell(p.z),p.code||''].join(' ; ')).join('\n')
  const readable=text=>core.readPoints(text)
  const spot=t=>{const c=grid(t);return c.map(r=>({name:r[0],x:number(r[1]),y:number(r[2])}))}
  const pointTable=points=>table(['Point','X (m)','Y (m)','Z (m)','Code'],points.slice(0,300).map(p=>[esc(p.name),nf(p.x),nf(p.y),nf(p.z),esc(p.code||'')]))+(points.length>300?note('300 premiers points sur '+nf(points.length,0)+'. L’export contient tout.'):'')
  const csvPoints=points=>[['Point','X','Y','Z','Code'],...points.map(p=>[p.name,p.x,p.y,p.z??'',p.code||''])]
  const projection=v=>select(v,'proj','Distances',[['utm','Réduites à la projection UTM'],['sol','Conservées au sol']])
  const reduction=(v,x,h)=>v.proj==='utm'&&x>100000&&x<900000?s.scale(x,h):1

  // Dessin à l’écran, en coordonnées du terrain.
  function scene({lines:ls=[],spots=[],height=400,label='Dessin des points'}){
    const W=640,H=height,all=[...ls.flatMap(l=>l.points),...spots.map(p=>[p.x,p.y])];if(!all.length)return ''
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const [x,y] of all){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}
    const w=x1-x0,h=y1-y0,k=Math.min((W-90)/(w||1),(H-90)/(h||1)),at=([x,y])=>[((W-w*k)/2+(x-x0)*k).toFixed(1),((H+h*k)/2-(y-y0)*k).toFixed(1)]
    const unit=10**Math.floor(Math.log10(150/k)),bar=[5,2,1].map(n=>n*unit).find(n=>n*k<=150)
    return `<svg class="ls-sketch sv" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${ls.map(l=>`<path class="${l.cls||''}" d="M${l.points.map(p=>at(p).join(' ')).join('L')}${l.closed?'Z':''}"/>`).join('')}${ls.filter(l=>l.text).map(l=>{const [x,y]=at(l.points[Math.floor(l.points.length/2)]);return `<text x="${x}" y="${y}">${esc(l.text)}</text>`}).join('')}
      ${spots.map(p=>{const [x,y]=at([p.x,p.y]);return `<circle class="${p.cls||''}" cx="${x}" cy="${y}" r="${spots.length>200?1.6:4}"/>${spots.length<=60&&p.name?`<text x="${+x+7}" y="${+y-5}">${esc(p.name)}</text>`:''}`}).join('')}
      <path class="sv-scale" d="M20 ${H-20}v6h${(bar*k).toFixed(1)}v-6M${W-28} 52V16M${W-35} 27l7-12 7 12"/><text x="${20+bar*k/2}" y="${H-24}" text-anchor="middle">${nf(bar,2)} m</text><text x="${W-28}" y="68" text-anchor="middle">N</text></svg>`
  }
  // Courbe altitude · distance, avec exagération verticale annoncée.
  function graph(series,{height=260,label='Profil',fill}={}){
    const W=640,H=height,all=series.flatMap(q=>q.points);if(all.length<2)return ''
    const x0=Math.min(...all.map(p=>p.at)),x1=Math.max(...all.map(p=>p.at)),z0=Math.min(...all.map(p=>p.z)),z1=Math.max(...all.map(p=>p.z)),L=58,k=(W-L-16)/(x1-x0||1),kz=(H-52)/((z1-z0)||1),at=p=>[(L+(p.at-x0)*k).toFixed(1),(H-32-(p.z-z0)*kz).toFixed(1)]
    return `<svg class="ls-sketch sv" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${[0,.5,1].map(f=>{const y=(H-32-f*(H-52)).toFixed(1);return `<path class="sv-grid" d="M${L} ${y}H${W-16}"/><text x="${L-6}" y="${+y+4}" text-anchor="end">${nf(z0+f*(z1-z0),2)}</text>`}).join('')}
      ${series.map(q=>`<path class="${q.cls}" d="M${q.points.map(p=>at(p).join(' ')).join('L')}"/>`).join('')}<text x="${L}" y="${H-10}">${nf(x0,1)} m</text><text x="${W-16}" y="${H-10}" text-anchor="end">${nf(x1,1)} m</text><text x="${W/2}" y="${H-10}" text-anchor="middle">${kz/k>1.05?'Hauteurs × '+nf(kz/k,1):''}</text></svg>`
  }
  const onward=['carnet','mnt','dessin']
  // Actions communes aux résultats qui donnent des points.
  const deliver=(points,more={})=>({
    carnet:()=>savePoints(points),mnt:()=>send('mnt',{points:lines(points)}),dessin:()=>send('dessin',{details:lines(points)}),
    dxf:n=>{const d=s.draw(points);landGrid.download(n+'.dxf',planDxf.export({lines:d.lines.map(l=>({layer:l.layer,closed:l.closed,points:l.points.map(p=>[p.x,p.y,p.z])})),spots:points.map(p=>({...p,layer:/^B[DF]/i.test(p.code||'')?'BORNES':'POINTS'}))}),'application/dxf')},
    xml:n=>landGrid.download(n+'.xml',s.exportXml(points,null,today()),'application/xml'),...more})
  function savePoints(points){
    if(points.length>1000)return toast('Le carnet reçoit 1 000 points à la fois. Réduisez le levé ou exportez-le en LandXML.','error')
    const list=landGrid.ctx().rows('leves'),box=modal('Enregistrer au carnet',`<form class="ls-fields"><p class="wide">${accord(points.length,'point(s)')} à ajouter au carnet.</p><label class="wide">Levé<select name="leve"><option value="">Sans levé</option>${list.map(l=>`<option value="${l.id}">${esc(l.chantier)}</option>`).join('')}</select></label><div class="g-actions wide"><button class="btn primary">Enregistrer les points</button></div></form>`,480)
    box.querySelector('form').onsubmit=e=>{
      e.preventDefault()
      const leve=+e.target.elements.leve.value||null
      try{const rows=points.map(p=>landSheets.clean('points',{nom:String(p.name).slice(0,240),x:Math.round(p.x*1e4)/1e4,y:Math.round(p.y*1e4)/1e4,...(p.z==null?{}:{z:Math.round(p.z*1e4)/1e4}),...(p.code?{code:String(p.code).slice(0,100)}:{}),...(leve?{leve}:{})}));landGrid.add('points',rows);closeModal();toast(accord(rows.length,'point(s) ajouté(s) au carnet'))}
      catch(err){toast(err.message,'error')}
    }
  }
  async function readFile(file){
    if(/\.(la[sz]|obj)$/i.test(file.name)){const r=await planCloud.open(file,{classes:'auto',ground:true});return {format:r.format,shots:[],stations:[],points:r.points,text:r.format+' · '+nf(r.points.length,0)+' points retenus sur '+nf(r.total,0)+'. Réglez les filtres dans Relief, Nuage de points.'}}
    if(file.size>60*1024*1024)throw Error('Fichier de 60 Mo au maximum.')
        const text=dxfBinary.text(new Uint8Array(await file.arrayBuffer()))
    const r=s.parse(file.name,text);return {...r,text:r.format+' · '+accord(r.points.length,'point(s)')+(r.shots.length?' · '+accord(r.shots.length,'mesure(s)'):'')}
  }
  const loader=(field,more)=>async(file,v)=>{
    const r=await readFile(file)
    if(r.shots.length&&more)more(r,v)
    else if(!r.points.length)throw Error('Ce fichier contient des mesures. Chargez-le dans l’outil Station.')
    if(r.points.length>5000)throw Error('5 000 points maximum dans un outil.')
    if(r.points.length&&!(r.shots.length&&more))v[field]=lines(r.points)
    return r.text
  }

  // --- Terrain ---------------------------------------------------------------------
  extend('terrain','carnet',['Carnet et fichiers','file'],{shape:['clean'],points:'points',heavy:true,load:loader('points',(r,v)=>{
    v.points=lines([...r.stations,...r.points]);const st=r.stations[0],to=landAtelier.values('station')
    to.shots=r.shots.filter(q=>!st||!q.from||q.from===st.name).map(q=>[q.name,cell(q.hz),cell(q.v),cell(q.d),cell(q.hp),q.code].join(' ; ')).join('\n')
    if(st)Object.assign(to,{name:st.name,x:cell(st.x),y:cell(st.y),z:cell(st.z),hi:cell(st.hi)});to.refs=''
  }),
    form:v=>`${select(v,'clean','Nettoyage du nuage',[['','Aucun'],['sol','Garder les points bas'] ])}${v.clean?input(v,'cell','Maille (m)'):''}${area(v,'Points · Nom ; X ; Y ; Z ; Code','points',12)}${note('Leica GSI, Sokkia SDR, Carlson RW5, Trimble JobXML, LandXML, DXF, LAS, CSV, TXT et Excel. Les mesures d’angle et de distance sont envoyées vers l’outil Station.')}`,
    run(v){
      const all=readable(v.points),points=v.clean?s.ground(all,v.cell?number(v.cell):2):all,d=s.draw(points),names=new Map(),z=points.map(p=>p.z).filter(n=>n!=null)
      for(const p of points)names.set(p.name.toUpperCase(),(names.get(p.name.toUpperCase())||0)+1)
      const twice=[...names].filter(n=>n[1]>1).map(n=>n[0])
      return {html:warnText([...(twice.length?['Noms en double : '+twice.slice(0,6).join(', ')]:[]),...(d.unknown.length?['Codes non reconnus : '+d.unknown.slice(0,6).join(', ')]:[])])+scene({lines:d.lines.map(l=>({points:l.points.map(p=>[p.x,p.y]),closed:l.closed,cls:'sv-'+l.kind})),spots:points})+
        facts([['Points',nf(points.length,0)],...(all.length!==points.length?[['Points retirés',nf(all.length-points.length,0)]]:[]),['Lignes codées',d.lines.length],['Altitudes',z.length?nf(z.reduce((a,b)=>Math.min(a,b)),2)+' à '+nf(z.reduce((a,b)=>Math.max(a,b)),2)+' m':'Aucune']])+pointTable(points)+
        `<details class="sv-help"><summary>Codes de dessin</summary><p>${Object.entries(s.codes).map(([k,c])=>`<b>${k}</b> ${esc(c[0])}`).join(' · ')}</p><p>CL1 relie les points codés CL1 dans l’ordre. Ajoutez F pour arrêter la ligne, C pour la fermer.</p></details>`,
        exports:[...onward,'dxf','xml','csv'],csv:csvPoints(points),does:deliver(points)}
    }},{clean:'',cell:'2',points:'B1 ; 395844,12 ; 593671,40 ; 12,40 ; BD\nB2 ; 395869,12 ; 593671,40 ; 12,85 ; BD\nB3 ; 395869,12 ; 593651,40 ; 13,30 ; BD\nB4 ; 395844,12 ; 593651,40 ; 12,95 ; BD\n5 ; 395847 ; 593668 ; 12,50 ; BT\n6 ; 395857 ; 593668 ; 12,55 ; BT\n7 ; 395857 ; 593660 ; 12,70 ; BT\n8 ; 395847 ; 593660 ; 12,66 ; BT\n9 ; 395840 ; 593648 ; 12,90 ; CL1\n10 ; 395858 ; 593648,5 ; 13,10 ; CL1\n11 ; 395873 ; 593648 ; 13,42 ; CL1\n12 ; 395864 ; 593665 ; 12,80 ; AR'})

  extend('terrain','station',['Station et rayonnement','pin'],{field:'shots',load:async(file,v)=>{
    const r=await readFile(file);if(!r.shots.length)throw Error('Aucune mesure d’angle et de distance dans ce fichier.')
    const st=r.stations[0];if(st)Object.assign(v,{name:st.name,x:cell(st.x),y:cell(st.y),z:cell(st.z),hi:cell(st.hi)});else if(r.hi)v.hi=cell(r.hi)
    const mine=r.shots.filter(q=>!st||!q.from||q.from===st.name);v.refs='';v.shots=mine.map(q=>[q.name,cell(q.hz),cell(q.v),cell(q.d),cell(q.hp),q.code].join(' ; ')).join('\n')
    return r.text+(mine.length<r.shots.length?' · première station seulement':'')+'. Ajoutez les références d’orientation.'
  },form:v=>`${input(v,'name','Station','maxlength="40"')}${input(v,'x','X')}${input(v,'y','Y')}${input(v,'z','Z')}${input(v,'hi','Hauteur de l’instrument (m)')}${projection(v)}${area(v,'Références connues · Nom ; X ; Y ; Hz lu (gr)','refs',3)}${area(v,'Points visés · Nom ; Hz ; V ; Distance inclinée ; Hauteur du prisme ; Code ; Droite ; Avant','shots',9)}`,
    run(v){
      const at=[number(v.x),number(v.y)],z=opt(v.z),refs=grid(v.refs).map(r=>({name:r[0],at:[number(r[1]),number(r[2])],hz:number(r[3])})),o=s.orient(at,refs),k=reduction(v,at[0],z||0)
      const points=s.radiate({at,z,zero:o.zero,hi:opt(v.hi)||0,k},grid(v.shots).map(r=>({name:r[0],hz:number(r[1]),v:number(r[2]),d:number(r[3]),hp:opt(r[4])||0,code:r[5]||'',right:opt(r[6])||0,front:opt(r[7])||0})))
      return {html:scene({lines:points.map(p=>({points:[at,[p.x,p.y]],cls:'sv-thin'})),spots:[{name:v.name,x:at[0],y:at[1],cls:'known'},...points]})+facts([['G0 de station',nf(o.zero,4)+' gr'],['Références',o.refs.length],['Écart maximal',nf(Math.max(...o.refs.map(r=>r.shift))*100,1)+' cm'],['Coefficient',k===1?'1':nf(k,7)]])+
        (refs.length<2?note('Une seule référence : l’orientation n’est pas contrôlée.'):table(['Référence','Distance (m)','Écart (mgr)','Écart (cm)'],o.refs.map(r=>[esc(r.name),nf(r.length,2),nf(r.gap*1000,1),nf(r.shift*100,1)])))+pointTable(points)+note('Dénivelée corrigée de la courbure terrestre et de la réfraction (k = 0,13).'),
        exports:[...onward,'dxf','xml','csv'],csv:csvPoints(points),does:deliver(points)}
    }},{name:'S1',x:'395830',y:'593640',z:'12,50',hi:'1,55',proj:'utm',refs:'R1 ; 395900 ; 593700 ; 54,8910\nR2 ; 395780 ; 593690 ; 350,0010',shots:'B1 ; 26,9 ; 100,2 ; 34,42 ; 1,50 ; BD\nB2 ; 56,99 ; 99,6 ; 50,18 ; 1,50 ; BD\nB3 ; 82,03 ; 99,1 ; 40,76 ; 1,50 ; BD\nA1 ; 70,5 ; 99,5 ; 28,30 ; 1,60 ; AR ; 0,20 ; 0,30'})

  extend('terrain','nivellement',['Nivellement','sort'],{
    form:v=>`${input(v,'start','Altitude de départ (m)')}${input(v,'end','Altitude d’arrivée (m)','inputmode="decimal" placeholder="Vide si fermé"')}${input(v,'tol','Tolérance (mm par √km)')}${area(v,'Lectures en mètres · Point ; Arrière ; Intermédiaire ; Avant ; Distance de la portée')}`,
    run(v){
      const r=s.levelling(grid(v.points).map(c=>({name:c[0],back:opt(c[1]),mid:opt(c[2]),fore:opt(c[3]),length:opt(c[4])})),number(v.start),opt(v.end)),limit=r.length?number(v.tol)*Math.sqrt(r.length/1000):null,bad=limit!==null&&r.gap!==null&&Math.abs(r.gap)*1000>limit
      return {html:(r.gap===null?warnText(['Cheminement ouvert : aucun contrôle de fermeture']):'')+facts([['Écart de fermeture',r.gap===null?'Non contrôlé':nf(r.gap*1000,1)+' mm',bad?'bad':''],['Tolérance',limit===null?'Distances absentes':nf(limit,1)+' mm'],['Portées',r.turns],['Longueur',r.length?nf(r.length,1)+' m':'']])+
        table(['Point','Z brut (m)','Correction (mm)','Z compensé (m)','Nature'],r.points.map(p=>[esc(p.name),nf(p.raw,4),nf((p.z-p.raw)*1000,1),nf(p.z,4),p.mid?'Intermédiaire':'Cheminement']))+note('Écart réparti selon '+(r.weighted?'les distances':'le nombre de portées')+'.'),exports:['csv'],csv:[['Point','Z brut','Z compensé'],...r.points.map(p=>[p.name,p.raw,p.z])]}
    }},{start:'12,450',end:'',tol:'12',points:'R1 ; 1,524 ; ; ; \nP1 ; 1,611 ; ; 1,208 ; 82\na ; ; 1,355 ; ; \nP2 ; 1,342 ; ; 1,480 ; 76\nR1 ; ; ; 1,785 ; 90'})

  extend('terrain','piquetage',['Implantation des points','check'],{points:'points',load:loader('points'),
    form:v=>`${input(v,'x','X station')}${input(v,'y','Y station')}${input(v,'z','Z de l’axe optique')}${input(v,'rx','X référence')}${input(v,'ry','Y référence')}${input(v,'rh','Hz affiché sur la référence (gr)')}${projection(v)}${area(v,'Points à implanter · Nom ; X ; Y ; Z')}`,
    run(v){
      const at=[number(v.x),number(v.y)],z=opt(v.z),zero=s.orient(at,[{at:[number(v.rx),number(v.ry)],hz:number(v.rh)}]).zero,points=readable(v.points),k=reduction(v,at[0],z||0),rows=s.stakeout(at,z,zero,points).map(r=>({...r,d:r.d/k}))
      return {html:scene({lines:points.map(p=>({points:[at,[p.x,p.y]],cls:'sv-thin'})),spots:[{name:'Station',x:at[0],y:at[1],cls:'known'},...points]})+table(['Point','Hz (gr)','Distance au sol (m)','Dénivelée (m)'],rows.map(r=>[esc(r.name),nf(r.hz,4),nf(r.d),nf(r.dz)]))+note('Contrôlez une seconde référence avant d’implanter, puis relevez les points posés avec Contrôle d’implantation.'),
        exports:['csv'],csv:[['Point','X','Y','Z','Hz (gr)','Distance','Dénivelée'],...rows.map((r,i)=>[r.name,points[i].x,points[i].y,points[i].z??'',r.hz,r.d,r.dz??''])]}
    }},{x:'395830',y:'593640',z:'14,05',rx:'395900',ry:'593700',rh:'0',proj:'utm',points:'B1 ; 395844,12 ; 593671,40\nB2 ; 395869,12 ; 593671,40\nB3 ; 395869,12 ; 593651,40\nB4 ; 395844,12 ; 593651,40'})

  // --- Calculs -----------------------------------------------------------------------
  extend('calcul','reseau',['Station libre et réseau','network'],{field:'obs',
    form:v=>`${input(v,'sh','Précision des angles (mgr)')}${input(v,'sd','Précision des distances (mm)')}${input(v,'ppm','Part proportionnelle (mm/km)')}${projection(v)}${area(v,'Points connus · Nom ; X ; Y','known',5)}${area(v,'Mesures · Station ; Point visé ; Hz (gr) ; Distance ; V (gr, si distance inclinée)','obs',10)}`,
    run(v){
      const known=spot(v.known),k=reduction(v,known[0]?.x),obs=grid(v.obs).map(c=>{const d=opt(c[3]),z=opt(c[4]);return {from:c[0],to:c[1],hz:opt(c[2]),d:d===null?null:(z===null?d:s.reduce({v:z,d}).h)*k}})
      const r=s.network(known,obs,{hz:number(v.sh)/1000,d:number(v.sd)/1000,ppm:number(v.ppm)}),all=new Map([...known,...r.points].map(p=>[p.name.toUpperCase(),[p.x,p.y]])),bad=r.residuals.filter(e=>e.score>3).sort((a,b)=>b.score-a.score),points=r.points.map(p=>({...p,z:null,code:'PT'}))
      return {html:warnText(bad.length?['Mesure la plus douteuse : '+bad[0].from+' → '+bad[0].to+' ('+(bad[0].kind==='d'?'distance':'direction')+')']:[])+scene({lines:obs.map(o=>({points:[all.get(o.from.toUpperCase()),all.get(o.to.toUpperCase())],cls:'sv-thin'})),spots:[...known.map(p=>({...p,cls:'known'})),...r.points]})+
        facts([['Mesures en plus',r.free],['Écart type global',r.s0===null?'Non contrôlé':nf(r.s0,2),r.s0>2?'bad':''],['Coefficient',k===1?'1':nf(k,7)]])+table(['Point','X (m)','Y (m)','σ X (mm)','σ Y (mm)','Ellipse (mm)','Axe (gr)'],r.points.map(p=>[esc(p.name),nf(p.x),nf(p.y),nf(p.sx*1000,1),nf(p.sy*1000,1),nf(p.major*1000,1)+' × '+nf(p.minor*1000,1),nf(p.axis,0)]))+
        table(['Visée','Mesure','Résidu','Contrôle','Note'],r.residuals.map(e=>[esc(e.from+' → '+e.to),e.kind==='d'?'Distance':'Direction',e.kind==='d'?nf(e.gap*1000,1)+' mm':nf(e.gap*1000,2)+' mgr',nf(e.control*100,0)+' %',e.score===null?'Non contrôlée':e.score>3?'<span class="tb-tag danger">Douteuse</span>':'<span class="tb-tag ok">Correcte</span>']))+
        note('Compensation par les moindres carrés. Un écart type proche de 1 confirme les précisions annoncées. Convient à la station libre, au relèvement et à la polygonale.'),exports:['carnet','dessin','csv'],does:deliver(points),csv:[['Point','X','Y','Sigma X','Sigma Y'],...r.points.map(p=>[p.name,p.x,p.y,p.sx,p.sy])]}
    }},{sh:'1',sd:'3',ppm:'2',proj:'sol',known:'A ; 395120 ; 593080\nB ; 394900 ; 593150\nC ; 395060 ; 592880',obs:'S ; A ; 50,5670 ; 144,224\nS ; B ; 350,5663 ; 180,277\nS ; C ; 158,4835 ; 134,165\nS ; P ; 67,5162 ; 63,244\nP ; S ; 69,5170 ; 63,247\nP ; A ; 239,9998 ; 84,853'})

  const modes={gisement:['Deux gisements','Gisement (gr)'],distance:['Deux distances','Distance (m)'],droites:['Deux droites A-B et C-D',''],alignement:['Points rapportés à la droite A-B',''],relevement:['Relèvement sur trois points','Hz lu (gr)']}
  extend('calcul','intersection',['Intersections et alignement','route'],{shape:['mode'],
    form:v=>`${select(v,'mode','Méthode',Object.entries(modes).map(([k,m])=>[k,m[0]]))}${area(v,'Points · Nom ; X ; Y'+(modes[v.mode][1]?' ; '+modes[v.mode][1]:''))}`,
    run(v){
      const rows=grid(v.points).map(c=>({name:c[0],x:number(c[1]),y:number(c[2]),at:[number(c[1]),number(c[2])],m:c[3]})),need={gisement:2,distance:2,droites:4,alignement:3,relevement:3}[v.mode]
      if(rows.length<need)throw Error(need+' points sont nécessaires pour cette méthode.')
      const [a,b,c,d]=rows
      if(v.mode==='alignement'){
        const list=rows.slice(2).map(p=>({...p,...s.project(a.at,b.at,p.at)}))
        return {html:scene({lines:[{points:[a.at,b.at]},...list.map(p=>({points:[p.at,p.foot],cls:'sv-thin'}))],spots:rows})+table(['Point','Abscisse (m)','Écart (m)','Côté','X du pied','Y du pied'],list.map(p=>[esc(p.name),nf(p.along),nf(Math.abs(p.side)),Math.abs(p.side)<.0005?'Aligné':p.side>0?'À droite':'À gauche',nf(p.foot[0]),nf(p.foot[1])])),exports:['csv'],csv:[['Point','Abscisse','Ordonnée','X pied','Y pied'],...list.map(p=>[p.name,p.along,p.side,...p.foot])]}
      }
      const got=v.mode==='gisement'?[s.byBearings(a.at,number(a.m),b.at,number(b.m))]:v.mode==='distance'?s.byDistances(a.at,number(a.m),b.at,number(b.m)):v.mode==='droites'?[s.lines(a.at,b.at,c.at,d.at)]:[s.resect(a.at,b.at,c.at,number(a.m),number(b.m),number(c.m))]
      const points=got.map((p,i)=>({name:got.length>1?'P'+(i+1):'P',x:p[0],y:p[1],z:null,code:'PT'}))
      return {html:scene({lines:v.mode==='droites'?[{points:[a.at,b.at]},{points:[c.at,d.at]}]:points.flatMap(p=>rows.slice(0,need).map(r=>({points:[r.at,[p.x,p.y]],cls:'sv-thin'}))),spots:[...rows.slice(0,need).map(p=>({...p,cls:'known'})),...points]})+pointTable(points)+(got.length>1?note('Deux positions répondent aux distances. P1 est à gauche de A vers B, P2 à droite.'):note('Résultat sans mesure de contrôle. Ajoutez une visée et utilisez Station libre et réseau pour le vérifier.')),exports:['carnet','dessin','csv'],csv:csvPoints(points),does:deliver(points)}
    }},{mode:'distance',points:'A ; 395000 ; 593000 ; 50\nB ; 395060 ; 593000 ; 40'})

  extend('calcul','calage',['Calage de système','map'],{
    form:v=>`${select(v,'rigid','Mise à l’échelle',[['','Calculée'],['1','Bloquée à 1']])}${area(v,'Points communs · Nom ; X départ ; Y départ ; X arrivée ; Y arrivée','common',5)}${area(v,'Points à transformer · Nom ; X ; Y ; Z ; Code')}`,
    run(v){
      const common=grid(v.common).map(c=>({name:c[0],n:c.slice(1,5).map(number)})),r=s.helmert(common.map(c=>c.n.slice(0,2)),common.map(c=>c.n.slice(2)),!!v.rigid),points=grid(v.points).map(c=>{const [x,y]=r.apply([number(c[1]),number(c[2])]);return {name:c[0],x,y,z:opt(c[3]),code:c[4]||''}})
      return {html:facts([['Échelle',nf(r.k,7)],['Rotation',nf(r.rotation,4)+' gr'],['Écart type',r.sigma===null?'Non contrôlé':nf(r.sigma*100,1)+' cm']])+table(['Point commun','Écart X (cm)','Écart Y (cm)'],common.map((c,i)=>[esc(c.name),nf(r.gaps[i][0]*100,1),nf(r.gaps[i][1]*100,1)]))+pointTable(points)+note('Transformation de Helmert à deux dimensions. Prenez au moins trois points communs répartis autour du chantier.'),exports:[...onward,'dxf','xml','csv'],csv:csvPoints(points),does:deliver(points)}
    }},{rigid:'',common:'R1 ; 1000 ; 1000 ; 395000 ; 593000\nR2 ; 1100 ; 1000 ; 395099,96 ; 593000,02\nR3 ; 1100 ; 1080 ; 395099,95 ; 593079,98',points:'1 ; 1020 ; 1010 ; 12,4 ; BD\n2 ; 1050 ; 1040 ; 12,9 ; BD'})

  extend('calcul','courbe',['Raccordement circulaire','route'],{
    form:v=>`${input(v,'r','Rayon (m)')}${input(v,'step','Pas des points (m)')}${area(v,'Trois points · départ, sommet, arrivée · Nom ; X ; Y','points',4)}`,
    run(v){
      const p=spot(v.points);if(p.length!==3)throw Error('Saisissez trois points : départ, sommet et arrivée.')
      const a=p.map(q=>[q.x,q.y]),r=s.curve(...a,number(v.r),number(v.step)),points=r.points.map(q=>({...q,z:null,code:'RT'}))
      return {html:scene({lines:[{points:a,cls:'sv-thin'},{points:points.map(q=>[q.x,q.y])}],spots:[...p.map(q=>({...q,cls:'known'})),points[0],points.at(-1)]})+facts([['Tangente',nf(r.T)+' m'],['Développement',nf(r.L)+' m'],['Angle',nf(Math.abs(r.turn),4)+' gr · '+(r.turn>0?'droite':'gauche')],['Flèche',nf(r.sagitta)+' m'],['Corde',nf(r.chord)+' m'],['Bissectrice',nf(r.bisector)+' m']])+table(['Point','Abscisse (m)','X (m)','Y (m)'],points.map(q=>[q.name,nf(q.at),nf(q.x),nf(q.y)])),exports:['carnet','dessin','dxf','csv'],csv:[['Point','Abscisse','X','Y'],...points.map(q=>[q.name,q.at,q.x,q.y])],does:deliver(points)}
    }},{r:'30',step:'5',points:'A ; 395800 ; 593600\nS ; 395860 ; 593640\nB ; 395930 ; 593610'})

  // --- Relief ------------------------------------------------------------------------------
  const hill=(()=>{const out=[];for(let i=0;i<6;i++)for(let j=0;j<5;j++)out.push(['T'+(out.length+1),395800+i*12,593600+j*12,(12+2.4*Math.exp(-((i-2.4)**2+(j-2.2)**2)/4)+i*.18).toFixed(2),''].map(c=>String(c).replace('.',',')).join(' ; '));return out.join('\n')})()
  const model=(text,breaks,longest)=>{const p=readable(text),z=p.filter(q=>q.z!==null);return s.triangulate(z,breaks?s.draw(z.filter(q=>q.code)).lines.map(l=>l.closed?[...l.points,l.points[0]]:l.points):[],null,longest||0)}
  const shell=m=>m.tri.map(t=>({points:t.map(i=>[m.pts[i].x,m.pts[i].y]),closed:true,cls:'sv-tin'}))
  extend('relief','mnt',['Modèle et courbes de niveau','layers'],{points:'points',heavy:true,load:loader('points'),
    form:v=>`${input(v,'step','Équidistance (m)')}${input(v,'major','Courbe maîtresse toutes les')}${input(v,'longest','Côté maximal d’un triangle (m)','inputmode="decimal" placeholder="Sans limite"')}${select(v,'breaks','Lignes de rupture',[['1','Selon les lignes codées'],['','Aucune']])}${area(v,'Points · Nom ; X ; Y ; Z ; Code','points',12)}`,
    run(v){
      const m=model(v.points,v.breaks,opt(v.longest)),a=s.surface(m),level=s.contours(m,number(v.step),Math.max(1,Math.round(number(v.major))))
      return {html:warnText(m.missed?[accord(m.missed,'ligne(s) de rupture non respectée(s)')]:[])+scene({height:460,label:'Courbes de niveau',lines:[...(m.tri.length<1500?shell(m):[]),...level.map(l=>({points:l.line,cls:l.major?'sv-major':'sv-minor',text:l.major?nf(l.z,2):''}))],spots:m.pts.length<=60?m.pts.map(p=>({x:p.x,y:p.y,name:''})):[]})+
        facts([['Surface horizontale',nf(a.flat,2)+' m²'],['Surface réelle en pente',nf(a.real,2)+' m²'],['Altitudes',nf(a.low,2)+' à '+nf(a.high,2)+' m'],['Pente moyenne',nf(a.mean,1)+' %'],['Pente maximale',nf(a.steep,1)+' %'],['Triangles',nf(m.tri.length,0)]])+note('Triangulation de Delaunay. Codez les talus et bords de route pour les imposer comme lignes de rupture.'),
        exports:['dxf','xml','csv'],csv:[['Courbe','Altitude','X','Y'],...level.flatMap((l,i)=>l.line.map(p=>[i+1,l.z,...p]))],does:{dxf:n=>landGrid.download(n+'.dxf',planDxf.export({lines:[...shell(m).map((l,i)=>({...l,layer:'TRIANGLES',points:m.tri[i].map(k=>[m.pts[k].x,m.pts[k].y,m.pts[k].z])})),...level.map(l=>({layer:l.major?'COURBES_MAITRESSES':'COURBES',points:l.line.map(p=>[...p,l.z])}))],spots:m.pts.map(p=>({...p,layer:'POINTS'}))}),'application/dxf'),xml:n=>landGrid.download(n+'.xml',s.exportXml(m.pts,m,today()),'application/xml')}}
    }},{step:'0,25',major:'4',longest:'',breaks:'1',points:hill})

  const steep=[[2,'Moins de 2 %','sv-s1'],[5,'2 à 5 %','sv-s2'],[15,'5 à 15 %','sv-s3'],[Infinity,'Plus de 15 %','sv-s4']]
  extend('relief','eaux',['Pentes et eaux de pluie','layers'],{shape:['view'],points:'points',heavy:true,load:loader('points'),
    form:v=>`${select(v,'view','Afficher',[['eaux','Écoulement et creux'],['pentes','Pentes']])}${input(v,'rain','Pluie de l’épisode (mm)')}${input(v,'runoff','Part qui ruisselle (0 à 1)')}${input(v,'longest','Côté maximal d’un triangle (m)','inputmode="decimal" placeholder="Sans limite"')}${area(v,'Points · Nom ; X ; Y ; Z ; Code','points',12)}`,
    run(v){
      const m=model(v.points,true,opt(v.longest)),a=s.surface(m),t=s.slopes(m),d=s.drain(m,{rain:number(v.rain),runoff:number(v.runoff)}),share=d.ponded/d.area*100,part=steep.map(([max,n,cls],i)=>[n,t.filter(x=>x.slope<max&&(!i||x.slope>=steep[i-1][0])).reduce((k,x)=>k+x.flat,0),cls])
      const key=list=>`<div class="ls-legend">${list.map(([n,c])=>`<span><i class="${c}"></i>${n}</span>`).join('')}</div>`
      const tin=m.tri.map((q,i)=>({points:q.map(k=>[m.pts[k].x,m.pts[k].y]),closed:true,cls:v.view==='pentes'?steep.find(x=>t[i].slope<x[0])[2]:'sv-tin'})),wet=[]
      if(v.view!=='pentes')for(let k=0;k<d.wet.length;k++)if(d.wet[k]>.01){const i=k%d.w,j=(k-i)/d.w,x=d.x0+i*d.cell,y=d.y0+j*d.cell;wet.push({points:[[x,y],[x+d.cell,y],[x+d.cell,y+d.cell],[x,y+d.cell]],closed:true,cls:d.wet[k]>.1?'sv-deep':'sv-wet'})}
      const verdict=!d.pools.length?'Aucun creux : l’eau quitte le terrain.':share>=10?'Terrain à étudier : l’eau peut stagner sur '+nf(share,0)+' % de la surface.':share>0?'Creux localisés sur '+nf(share,1)+' % de la surface.':'Creux de faible profondeur, moins de 10 cm.'
      return {html:(share>=10?warnText([verdict]):`<p class="ls-note"><strong>${verdict}</strong></p>`)+scene({height:460,label:v.view==='pentes'?'Pentes du terrain':'Écoulement des eaux',lines:[...tin,...wet,...(v.view==='pentes'?[]:d.flows.map(f=>({points:f.line,cls:f.share>.2?'sv-river':'sv-stream'})))],spots:v.view==='pentes'?[]:d.pools.slice(0,5).map((p,i)=>({x:p.at[0],y:p.at[1],name:'C'+(i+1)}))})+
        (v.view==='pentes'?key(steep.map(x=>[x[1],x[2]])):key([['Écoulement','sv-river'],['Eau, moins de 10 cm','sv-wet'],['Eau, plus de 10 cm','sv-deep']]))+
        facts([['Pente moyenne',nf(a.mean,1)+' %'],...part.map(([n,f])=>['Pente · '+n.toLowerCase(),nf(f/a.flat*100,0)+' %']),['Eau ruisselée',nf(d.volume,1)+' m³'],['Bassin versant de la sortie principale',nf(d.exits[0].area,0)+' m²'],['Maille',nf(d.cell,2)+' m']])+
        (d.pools.length?table(['Creux','X (m)','Y (m)','Profondeur d’eau (m)','Eau retenue (m³)','Bassin versant (m²)','Débordement'],d.pools.slice(0,20).map((p,i)=>['C'+(i+1),nf(p.at[0],1),nf(p.at[1],1),nf(p.depth,2),nf(p.water,1),nf(p.catchment,0),p.full?'Oui':'Non'])):'')+
        note('Estimation à partir du seul terrain levé : ni l’eau venue des terrains voisins, ni la nappe, ni les caniveaux et buses ne sont comptés. Elle oriente la visite, elle ne remplace pas une étude hydraulique.'),
        exports:['dxf','csv'],csv:[['Creux','X','Y','Profondeur m','Eau m3','Bassin versant m2','Débordement'],...d.pools.map((p,i)=>['C'+(i+1),...p.at,p.depth,p.water,p.catchment,p.full?'Oui':'Non'])],does:{dxf:n=>landGrid.download(n+'.dxf',planDxf.export({lines:d.flows.map(f=>({layer:'ECOULEMENT',points:f.line})),spots:d.pools.map((p,i)=>({name:'C'+(i+1),x:p.at[0],y:p.at[1],z:p.level-p.depth,layer:'CREUX'}))}),'application/dxf')}}
    }},{view:'eaux',rain:'80',runoff:'0,6',longest:'',points:(()=>{const out=[];for(let i=0;i<9;i++)for(let j=0;j<7;j++)out.push(['T'+(out.length+1),395800+i*10,593600+j*10,(14-i*.12-.9*Math.exp(-((i-5)**2+(j-3)**2)/3)).toFixed(2),''].map(c=>String(c).replace('.',',')).join(' ; '));return out.join('\n')})()})

  extend('relief','volumes',['Volumes entre surfaces','building'],{shape:['mode'],points:'points',heavy:true,load:loader('points'),
    form:v=>`${select(v,'mode','Comparer le terrain avec',[['plan','Une plateforme horizontale'],['equilibre','La plateforme équilibrée'],['leve','Un second levé']])}${v.mode==='plan'?input(v,'level','Altitude de la plateforme (m)'):''}${input(v,'swell','Coefficient de foisonnement')}${area(v,'Terrain · Nom ; X ; Y ; Z')}${v.mode==='leve'?area(v,'Second levé · Nom ; X ; Y ; Z','second'):''}`,
    run(v){
      const m=model(v.points),f=number(v.swell||'1');if(!(f>=1&&f<=2))throw Error('Foisonnement attendu entre 1 et 2.')
      const level=v.mode==='equilibre'?s.balance(m):v.mode==='plan'?number(v.level):null,r=v.mode==='leve'?s.between(m,model(v.second)):{...s.toPlane(m,level),common:s.surface(m).flat},left=r.cut-r.fill
      return {html:facts([...(level===null?[]:[['Plateforme',nf(level)+' m']]),['Déblais',nf(r.cut,1)+' m³'],['Remblais',nf(r.fill,1)+' m³'],[left>=0?'Excédent en place':'Apport nécessaire',nf(Math.abs(left),1)+' m³'],['Déblais foisonnés à transporter',nf(r.cut*f,1)+' m³'],['Surface comparée',nf(r.common,1)+' m²']])+scene({lines:shell(m),spots:[]})+note((v.mode==='leve'?'Volume entre les deux triangulations, sur leur partie commune seulement.':'Volume calculé triangle par triangle, sans talus en bordure.')+' Le foisonnement ne change que le volume à transporter.'),
        exports:['csv'],csv:[['Mesure','Valeur'],['Déblais m3',r.cut],['Remblais m3',r.fill],['Déblais foisonnés m3',r.cut*f],['Surface m2',r.common],...(level===null?[]:[['Plateforme m',level]])]}
    }},{mode:'equilibre',level:'13',swell:'1,25',points:hill,second:hill.split('\n').map((l,i)=>{const c=l.split(' ; ');c[3]=String((parseFloat(c[3].replace(',','.'))-(i%5>1?.4:0)).toFixed(2)).replace('.',',');return c.join(' ; ')}).join('\n')})

  extend('relief','profil',['Profils et voirie','sort'],{points:'points',heavy:true,load:loader('points'),
    form:v=>`${input(v,'step','Pas entre profils (m)')}${input(v,'half','Demi-plateforme (m)')}${input(v,'reach','Demi-largeur étudiée (m)')}${input(v,'cut','Talus de déblai (base pour 1)')}${input(v,'fill','Talus de remblai (base pour 1)')}${area(v,'Axe · Nom ; X ; Y','axis',3)}${area(v,'Projet en long · Distance ; Altitude','project',3)}${area(v,'Terrain · Nom ; X ; Y ; Z')}`,
    run(v){
      const m=model(v.points,true),axis=spot(v.axis).map(p=>[p.x,p.y]),project=grid(v.project).map(c=>({at:number(c[0]),z:number(c[1])}));if(axis.length<2)throw Error('L’axe demande au moins deux points.')
      if(project.some((p,i)=>i&&p.at<=project[i-1].at))throw Error('Classez le projet par distance croissante.')
      const r=s.road(m,axis,project,{step:number(v.step),half:number(v.half),reach:number(v.reach),cut:number(v.cut),fill:number(v.fill)}),good=r.rows.filter(x=>!x.missing)
      return {html:warnText([...(r.missing?[accord(r.missing,'profil(s) hors du terrain levé ou du projet')]:[]),...(r.open?['Un talus sort de la zone levée : volume incomplet']:[])])+graph([{points:r.long.points,cls:'sv-ground'},{points:project,cls:'sv-project'}],{label:'Profil en long'})+'<div class="ls-legend"><span><i class="sv-k-ground"></i>Terrain</span><span><i class="sv-k-project"></i>Projet</span></div>'+facts([['Longueur',nf(r.long.length,2)+' m'],['Déblais',nf(r.volumes.cut,1)+' m³'],['Remblais',nf(r.volumes.fill,1)+' m³']])+
        table(['Profil','Distance','Terrain','Projet','Écart','Déblai (m²)','Remblai (m²)'],r.rows.map((x,i)=>['P'+(i+1),nf(x.at,2),nf(x.z),nf(x.level),x.z===null||x.level===null?'':nf(x.level-x.z),x.missing?'Hors zone':nf(x.cut,2),x.missing?'':nf(x.fill,2)]))+
        (good.length?`<details class="sv-help"><summary>Profils en travers</summary><div class="sv-cross">${good.slice(0,24).map(x=>{const [a,b]=x.toe,h=number(v.half),z=o=>{const q=x.across,i=q.findIndex(p=>p.at>=o);return i<1?q[0].z:q[i-1].z+(q[i].z-q[i-1].z)*(o-q[i-1].at)/((q[i].at-q[i-1].at)||1)};return `<figure><figcaption>P${r.rows.indexOf(x)+1} · ${nf(x.at,1)} m</figcaption>${graph([{points:x.across,cls:'sv-ground'},{points:[{at:a,z:z(a)},{at:-h,z:x.level},{at:h,z:x.level},{at:b,z:z(b)}],cls:'sv-project'}],{height:200,label:'Profil en travers '+(r.rows.indexOf(x)+1)})}</figure>`}).join('')}</div></details>`:'')+note('Volumes par la moyenne des aires entre profils. Aucune couche de chaussée ni assainissement n’est dimensionné.'),
        exports:['dxf','csv'],csv:[['Profil','Distance','X','Y','Terrain','Projet','Déblai m2','Remblai m2'],...r.rows.map((x,i)=>['P'+(i+1),x.at,x.x,x.y,x.z??'',x.level??'',x.missing?'':x.cut,x.missing?'':x.fill])],
        does:{dxf:n=>landGrid.download(n+'.dxf',planDxf.export({lines:[{layer:'PROFIL',points:r.long.points.map(p=>[p.at,p.z*10])},{layer:'PROJET',points:project.map(p=>[p.at,p.z*10])}],texts:[{layer:'TEXTES',x:0,y:Math.max(...r.long.points.map(p=>p.z))*10+5,h:2,text:'Profil en long, hauteurs x 10'}]}),'application/dxf')}}
    }},{step:'10',half:'3',reach:'14',cut:'1',fill:'1,5',axis:'A ; 395805 ; 593624\nB ; 395855 ; 593624',project:'0 ; 12,8\n50 ; 13,6',points:hill})

  // --- Nuage de points -----------------------------------------------------------------------------------
  const cloud={owner:null,file:null,key:'',result:null,error:'',done:null,ticket:0}
  extend('relief','nuage',['Nuage de points','layers'],{heavy:true,accept:'.las,.laz,.obj',
    async load(file,v){if(!/\.(la[sz]|obj)$/i.test(file.name))throw Error('Choisissez un fichier LAS, LAZ ou OBJ.');Object.assign(cloud,{owner:sessionUser.id,file,key:'',result:null,error:'',view:null});v.file=file.name;return 'Lecture de '+file.name},
    form:v=>select(v,'classes','Points gardés',[['auto','Tous, sauf le bruit classé'],['sol','Sol classé'],['vegetation','Sans la végétation classée'],['batiment','Bâtiments classés']])+select(v,'last','Retours du laser',[['','Tous'],['1','Dernier retour seulement']])+select(v,'pick','Point gardé par maille',[['bas','Le plus bas'],['haut','Le plus haut']])+input(v,'cell','Maille (m)','inputmode="decimal" placeholder="Automatique"')+select(v,'noise','Points isolés en hauteur',[['1','Retirer'],['','Garder']])+select(v,'ground','Filtre de terrain',[['','Aucun'],['1','Garder le terrain calculé'],['2','Garder ce qui dépasse du terrain']])+input(v,'height','Hauteur minimale au-dessus du terrain (m)')+select(v,'up','Axe vertical d’un modèle OBJ',[['z','Z'],['y','Y']]),
    run(v){
      if(cloud.owner!==sessionUser?.id||!v.file)Object.assign(cloud,{file:null,result:null,error:'',key:''})
      if(!cloud.file)return {plots:[],exports:[],html:'<p class="ls-none">Chargez un nuage LAS ou LAZ, ou un modèle 3D OBJ. Le fichier est lu sur cet appareil et n’est pas envoyé.</p>'}
      const r=cloud.result;if(cloud.error&&cloud.key===signature(v))throw Error(cloud.error)
      if(!r||cloud.key!==signature(v))return {plots:[],exports:[],html:'<p class="ls-none" role="status">Lecture du nuage…</p>'}
      const zs=r.points.map(p=>p.z),low=Math.min(...zs),high=Math.max(...zs),tint=z=>'sv-z'+Math.min(5,Math.floor((z-low)/((high-low)||1)*6))
      return {plots:[],exports:[...onward,'dxf','xml','csv'],csv:csvPoints(r.points),does:deliver(r.points),html:warnText([...(r.cut?['Fichier incomplet : la fin du nuage manque.']:[]),...(r.format==='OBJ'?['Les coordonnées d’un modèle OBJ sont souvent locales. Calez-les avec Calage de système avant usage.',...faces(r.model)]:[]),...(r.size>(opt(v.cell)||Infinity)?['Maille élargie à '+nf(r.size,2)+' m pour ce fichier.']:[])])+
        (r.model?.pos?`<div class="pm" data-model><canvas tabindex="0" role="img" aria-label="Modèle 3D, ${nf(r.model.triangles,0)} triangles" aria-describedby="pmHelp"></canvas><div class="pt-bar" role="group" aria-label="Vue du modèle">${[['turn','Tourner'],['biais','De biais'],['dessus','De dessus'],['face','De face'],['cote','De côté'],['more','Agrandir'],['less','Réduire'],['tint','Couleur par altitude']].map(([k,n])=>`<button type="button" class="btn" data-view="${k}"${k==='tint'?` aria-pressed="${!!cloud.view?.tint}"`:''}>${n}</button>`).join('')}</div><p class="ls-note" id="pmHelp">Glissez pour tourner, écartez deux doigts ou utilisez la molette avec Ctrl pour agrandir. Au clavier : flèches, plus, moins et Début. Étendue : ${r.model.size.map(n=>nf(n,2)).join(' × ')} dans l’unité du fichier. Les textures ne sont pas affichées.</p></div>`:'')+
        scene({height:460,label:'Nuage vu de dessus, coloré par altitude',spots:r.points.map(p=>({x:p.x,y:p.y,cls:tint(p.z)}))})+`<div class="ls-legend"><span>${nf(low,2)} m</span>${[0,1,2,3,4,5].map(i=>`<i class="sv-z${i}"></i>`).join('')}<span>${nf(high,2)} m</span></div>`+
        facts([['Fichier',esc(cloud.file.name)],['Format',esc(r.format)],['Points lus',nf(r.total,0)],['Points gardés',nf(r.points.length,0)],['Maille',nf(r.size,2)+' m'],['Points isolés retirés',nf(r.noise,0)],['Hors terrain calculé',nf(r.above,0)]])+
        (r.format==='OBJ'?'':table(['Classe du fichier','Points','Part (%)'],r.classes.map(c=>[esc(c.name),nf(c.count,0),nf(c.count/r.total*100,1)])))+note('Les classes sont celles du fichier. Le filtre de terrain est un calcul géométrique : vérifiez-le sous les arbres, près des talus et des bâtiments. Au plus 4 500 points passent aux autres outils.')}
    },
    mount(out,v,{run}){
      const key=signature(v),host=out.querySelector('[data-model]');if(host&&cloud.result?.model?.pos)model3d(host,cloud.result.model)
      if(!cloud.file||cloud.key===key)return
      const ticket=++cloud.ticket;let options;try{options={classes:v.classes,last:!!v.last,pick:v.pick,cell:opt(v.cell)||0,noise:!!v.noise,ground:!!v.ground,height:v.ground==='2'?opt(v.height)||.5:0,up:v.up,model:true}}catch(e){cloud.key=key;cloud.error=e.message;return run()}
      planCloud.open(cloud.file,options,n=>{const p=ticket===cloud.ticket&&document.querySelector('[data-out] [role=status]');if(p&&page==='atelier-topo')p.textContent='Lecture du nuage… '+n+' %'}).then(r=>[r,''],e=>[null,e.message]).then(([result,error])=>{if(ticket!==cloud.ticket)return;Object.assign(cloud,{key,result,error});if(out.isConnected)run()})
    }
  },{file:'',classes:'auto',last:'',pick:'bas',cell:'',noise:'1',ground:'',height:'0,5',up:'z'})
  const faces=m=>!m?[]:m.over?['Modèle de '+nf(m.triangles,0)+' triangles : '+nf(m.max,0)+' au maximum à l’écran. Allégez-le pour voir ses faces. Les points restent lus.']:!m.triangles?['Ce modèle n’a aucune face lisible : seuls ses sommets sont affichés.']:m.bad?[accord(m.bad,'face(s) illisible(s)')+' non affichée(s).'.replace('(s)',m.bad>1?'s':'')]:[]
  // La vue choisie survit à un nouveau calcul du nuage.
  function model3d(host,m){
    const canvas=host.querySelector('canvas');let view
    try{view=planModel.show(canvas,m,cloud.view||{},x=>{cloud.view=x})}catch(e){host.innerHTML=warnText([e.message]);return}
    host.onclick=e=>{
      const b=e.target.closest('[data-view]'),k=b?.dataset.view;if(!k)return
      if(planModel.VIEWS[k])view.set(planModel.VIEWS[k]);else if(k==='turn')view.set({turn:view.view.turn+30});else if(k==='tint'){view.set({tint:!view.view.tint});b.setAttribute('aria-pressed',String(!!view.view.tint))}else view.set({zoom:view.view.zoom*(k==='more'?1.3:1/1.3)})
    }
  }
  const signature=v=>['classes','last','pick','cell','noise','ground','height','up'].map(k=>v[k]).join('|')

  // --- Plan coté --------------------------------------------------------------------------------
  const papers={A4:[210,297],A3:[297,420],A2:[420,594],A1:[594,841],A0:[841,1189]},scales=[100,200,250,500,1000,2000,2500,5000,10000]
  // Contours nommés · « # Lot 1 ; Cessible » ouvre un nouveau contour.
  function blocks(text){
    const out=[]
    for(const line of text.split('\n').map(l=>l.trim()).filter(Boolean)){
      if(line[0]==='#'){const [name,use]=line.slice(1).split(';').map(x=>x.trim());out.push({name:name||'Lot '+(out.length+1),use:use||'',rows:[]});continue}
      if(!out.length)out.push({name:'',use:'',rows:[]})
      out.at(-1).rows.push(line)
    }
    return out.map(b=>{const p=readable(b.rows.join('\n'));if(p.length<3)throw Error((b.name||'Le contour')+' demande au moins trois sommets.');return {...b,names:p.map(q=>q.name),ring:p.map(q=>[q.x,q.y])}})
  }
  const plotRows=()=>landGrid.ctx().rows('parcelles').filter(r=>landGeo.shape(r)?.closed),full=()=>Object.assign({},landGrid.ctx(),{contacts:state.contacts||[]}),linked=v=>v.plot?plotRows().find(r=>r.id===+v.plot):null
  const lotOf=row=>landGeo.match({developments:state.developments||[],lots:state.lots||[]},'parcelles',row)
  // Solde lié au plan. « connu » est faux quand le compte ne peut pas lire les finances : le filigrane reste alors en place.
  function balance(row){
    if(!row)return {known:true,total:0,list:[]}
    const known=['factures','ventes','dossiers'].every(k=>landSheets.right(k,sessionUser))
    return {known,...planCore.due(full(),row,lotOf(row))}
  }
  // Remplit le plan depuis une parcelle : contour, titre, demandeur, riverains et voies enregistrés.
  function fromPlot(v,roads){
    const row=linked(v);if(!row)return
    const pts=landGeo.shape(row).pts,owner=(state.contacts||[]).find(c=>c.id===row.proprietaire)?.name||''
    Object.assign(v,{zone:'30',nom:String(row.designation||'').slice(0,60),place:[row.commune,row.quartier,row.lotissement,row.ilot&&'îlot '+row.ilot,row.lot&&'lot '+row.lot].filter(Boolean).join(' · ').slice(0,80),owner:owner.slice(0,60),points:pts.map((p,i)=>`B${i+1} ; ${cell(p[0])} ; ${cell(p[1])}`).join('\n')})
    // Des détails levés ailleurs, l’exemple compris, ne suivent pas la parcelle choisie.
    try{if(v.details.trim()&&!readable(v.details).some(p=>core.distance([p.x,p.y],pts[0])<5000))v.details=''}catch{}
    return neighbours(v,row,roads)
  }
  function neighbours(v,row,roads){
    const sides=planCore.neighbours(full(),row,roads);v.near=sides.filter(x=>x.text).map(x=>`B${x.i+1} ; ${x.text.replace(/;/g,',')}`).join('\n');return sides
  }
  const plansOf=row=>row?landGrid.ctx().rows('plans').filter(p=>p.parcelle===row.id&&p.etat!=='Remplacé'):[]
  const NET={AP:'#1d4ed8',EU:'#7c4a1e',EP:'#0e7490',GZ:'#a16207',TC:'#15803d',EC:'#c2410c',EL:'#b91c1c'}
  const glyph=(kind,x,y)=>`<g transform="translate(${x} ${y})" class="g">${{borne:'<rect x="-1" y="-1" width="2" height="2" fill="#fff"/><circle r=".3" fill="#000"/>',fer:'<circle r="1" fill="#fff"/><circle r=".3" fill="#000"/>',arbre:'<circle r="1.6" fill="none"/><path d="M-.7 0H.7M0-.7V.7"/>',poteau:'<circle r=".7" fill="#000"/>',pylone:'<path d="M-1.4-1.4h2.8v2.8h-2.8zM-1.4-1.4l2.8 2.8M1.4-1.4l-2.8 2.8" fill="none"/>',regard:'<rect x="-1.1" y="-1.1" width="2.2" height="2.2" fill="none"/><path d="M-1.1-1.1l2.2 2.2"/>',puits:'<circle r="1.4" fill="none"/><circle r=".6" fill="none"/>',tombe:'<path d="M0-1.6V1.4M-.9-.7H.9" fill="none"/>',point:'<path d="M-.7-.7l1.4 1.4M.7-.7l-1.4 1.4"/>'}[kind]}</g>`
  function sheet(v){
    const row=linked(v),record=row&&plansOf(row).find(p=>p.id===+v.record),money=balance(row),draft=v.status==='projet'||!!record&&record.etat!=='Validé'
    const number=record?landGrid.ctx().get('plans','numero',record):v.ref+(v.version?' · '+v.version:'')
    const list=blocks(v.points),[main]=list,defects=list.flatMap(b=>core.defects(b.ring).map(d=>(b.name?b.name+' · ':'')+d)),extra=v.details.trim()?readable(v.details):[],drawn=s.draw(extra),every=[...list.flatMap(b=>b.ring),...extra.map(p=>[p.x,p.y])]
    const wide=v.turn==='paysage',[a,b]=papers[v.paper]||papers.A4,W=wide?b:a,H=wide?a:b,M=8,side=wide,strip=side?84:82,box=side?{x:M,y:M,w:W-2*M-strip,h:H-2*M}:{x:M,y:M,w:W-2*M,h:H-2*M-strip}
    const x0=Math.min(...every.map(p=>p[0])),x1=Math.max(...every.map(p=>p[0])),y0=Math.min(...every.map(p=>p[1])),y1=Math.max(...every.map(p=>p[1])),fits=n=>(x1-x0)*1000/n<=box.w-44&&(y1-y0)*1000/n<=box.h-40
    const scale=+v.scale||scales.find(fits)||scales.at(-1),ok=fits(scale),k=1000/scale,at=([x,y])=>[+(box.x+box.w/2+(x-(x0+x1)/2)*k).toFixed(3),+(box.y+box.h/2-(y-(y0+y1)/2)*k).toFixed(3)]
    const path=(r,z)=>'M'+r.map(p=>at(p).join(' ')).join('L')+(z?'Z':''),t=(x,y,size,text,more='')=>`<text x="${(+x).toFixed(2)}" y="${(+y).toFixed(2)}" font-size="${size}" ${more}>${esc(text)}</text>`,near=v.near.trim()?grid(v.near):[]
    const out=[]
    // Croisillons tous les 4 à 10 cm sur le papier.
    const e=10**Math.floor(Math.log10(40/k)),gap=[1,2,5,10].map(n=>n*e).find(n=>n*k>=40),left=(x0+x1)/2-box.w/2/k,right=left+box.w/k,low=(y0+y1)/2-box.h/2/k,high=low+box.h/k
    for(let x=Math.ceil(left/gap)*gap;x<=right;x+=gap){for(let y=Math.ceil(low/gap)*gap;y<=high;y+=gap){const [p,q]=at([x,y]);if(p>box.x+2&&p<box.x+box.w-2&&q>box.y+2&&q<box.y+box.h-2)out.push(`<path class="thin" d="M${p-2} ${q}h4M${p} ${q-2}v4"/>`)}const [p]=at([x,low]);if(p>box.x+16&&p<box.x+box.w-12)out.push(t(p,box.y+box.h-1.5,2,String(Math.round(x)),'text-anchor="middle"'))}
    for(let y=Math.ceil(low/gap)*gap;y<=high;y+=gap){const [,q]=at([left,y]);if(q>box.y+14&&q<box.y+box.h-10)out.push(t(box.x+2.6,q,2,String(Math.round(y)),`text-anchor="middle" transform="rotate(-90 ${box.x+2.6} ${q})"`))}
    let relief=[]
    if(opt(v.step)>0&&extra.filter(p=>p.z!==null).length>2){relief=s.contours(s.triangulate(extra.filter(p=>p.z!==null),drawn.lines.map(l=>l.points)),number(v.step));for(const l of relief){out.push(`<path class="${l.major?'major':'minor'}" d="${path(l.line)}"/>`);if(l.major){const [p,q]=at(l.line[Math.floor(l.line.length/2)]);out.push(t(p,q,1.8,nf(l.z,2),'class="brown"'))}}}
    for(const l of [...drawn.lines].sort((a,b)=>(b.kind==='PL')-(a.kind==='PL'))){
      out.push(`<path class="detail ${l.kind}" d="${path(l.points.map(p=>[p.x,p.y]),l.closed)}"/>`)
      if(l.kind==='PL'){const [p,q]=at(core.centroid(l.points.map(p=>[p.x,p.y])));out.push(t(p,q,2,l.label||l.id,'text-anchor="middle" class="crop"'),t(p,q+2.8,2,nf(core.area(l.points.map(p=>[p.x,p.y])),0)+' m²','text-anchor="middle" class="crop"'))}
      else if(NET[l.kind]){const i=Math.floor((l.points.length-1)/2),a=at([l.points[i].x,l.points[i].y]),b=at([l.points[i+1].x,l.points[i+1].y]);out.push(t(a[0]+(b[0]-a[0])*.3,a[1]+(b[1]-a[1])*.3+.7,2,l.id+(l.label?' '+l.label:''),`text-anchor="middle" style="fill:${NET[l.kind]}"`))}
    }
    // Un premier contour « Périmètre » entoure les lots : il donne la surface totale sans s’y ajouter.
    const uses={},outline=/^p[ée]rim[èe]tre$/i.test(main.use)&&list.length>1?main:null
    list.forEach((c,n)=>{
      const S=core.area(c.ring),mid=at(core.centroid(c.ring)),wide_=Math.sqrt(S)*k,z=Math.min(3,wide_/((c.name||v.nom).length*.52+1))
      if(c===outline)out.push(`<path class="limit" d="${path(c.ring,true)}"/>`)
      else uses[c.use||'Sans affectation']=(uses[c.use||'Sans affectation']||0)+S,out.push(`<path class="limit ${outline?'lot':''}" d="${path(c.ring,true)}"/>`,t(mid[0],mid[1],+z.toFixed(2),c.name||v.nom,'text-anchor="middle" font-weight="700"'),t(mid[0],mid[1]+z*1.2,+Math.min(2.5,z).toFixed(2),nf(S,0)+' m²','text-anchor="middle"'))
      core.pairs(c.ring).forEach(([p,q],i)=>{
        const u=at(p),w=at(q),len=Math.hypot(w[0]-u[0],w[1]-u[1]);if(len<8)return
        let g=Math.atan2(w[1]-u[1],w[0]-u[0])*180/Math.PI;if(g>90||g<=-90)g+=180
        const cx=(u[0]+w[0])/2,cy=(u[1]+w[1])/2,nx=-(w[1]-u[1])/len,ny=(w[0]-u[0])/len,s0=(mid[0]-cx)*nx+(mid[1]-cy)*ny>0?-1:1,put=(d,z,text,cls='')=>{const x=cx+nx*s0*d,y=cy+ny*s0*d;out.push(t(x,y,z,text,`text-anchor="middle" dominant-baseline="middle" ${cls} transform="rotate(${g.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)})"`))}
        put(2.4,2.1,fixed(core.distance(p,q)))
        const name=!n&&near.find(r=>r[0].toUpperCase()===c.names[i].toUpperCase())?.[1];if(name)put(7,2.6,name,'font-style="italic"')
      })
    })
    list.forEach((c,n)=>{const mid=at(core.centroid(c.ring));c.ring.forEach((p,i)=>{const [x,y]=at(p),l=Math.hypot(x-mid[0],y-mid[1])||1;out.push(glyph('borne',x,y));if(!n)out.push(t(x+(x-mid[0])/l*4.4,y+(y-mid[1])/l*4.4+.8,2.4,c.names[i],'text-anchor="middle" font-weight="700"'))})})
    for(const p of drawn.spots){const [x,y]=at([p.x,p.y]);out.push(glyph(p.symbol,x,y))}
    const zone=+v.zone,[lon,lat]=lonlat(core.centroid(main.ring),zone),turn=Math.atan(Math.tan((lon-(zone*6-183))*Math.PI/180)*Math.sin(lat*Math.PI/180))*200/Math.PI,total=outline?core.area(outline.ring):list.reduce((n,c)=>n+core.area(c.ring),0)
    if(outline){const rest=total-Object.values(uses).reduce((a,b)=>a+b,0);if(rest>.5)uses['Voirie et reste']=rest}
    // Colonne d’habillage
    const px=side?W-M-strip+2:M,py=side?M:H-M-strip+2,half=side?strip-2:(W-2*M)*.52,north=(()=>{try{const d=landWmm.declination(lon,lat,today(),0);return {...d,model:d.model.name||d.model,grid:d.value-turn*.9,text:nf(Math.abs(d.value),2).replace(/(,\d)$/,'$10')+'° '+(d.value<0?'Ouest':'Est')}}catch(e){return {fault:e.message}}})(),rows=core.pairs(main.ring).map(([p,q],i)=>[main.names[i],fixed(p[0]),fixed(p[1]),fixed(core.distance(p,q)),nf(core.bearing(p,q),3)]),room=Math.floor((side?H-2*M-118:strip-22)/3.4),shown=rows.slice(0,room),cols=[1,half*.17,half*.42,half*.68,half*.85],cx=side?px:px+half+3,cw=side?half:W-M-cx
    out.push(t(px+1,py+4,2.8,'Coordonnées des bornes','font-weight="700"'),...['Borne','X (m)','Y (m)','Dist.','Gis. (gr)'].map((h,i)=>t(px+cols[i],py+8.4,2,h,'font-weight="700"')),`<path class="thin" d="M${px} ${py+9.6}H${px+half}"/>`,...shown.flatMap((r,j)=>r.map((c,i)=>t(px+cols[i],py+12.8+j*3.4,2.05,c))),...(rows.length>shown.length?[t(px+1,py+13+shown.length*3.4,2,'Suite du tableau en page 2','font-style="italic"')]:[]))
    const cy=side?H-M-102:py,agency=state.agency[0],bar=[1,2,5,10,20,50,100,200,500].filter(n=>n*k<=cw*.5).at(-1)||1,info=[['Terrain',v.nom],['Situation',v.place],['Demandeur',v.owner],['Contenance',core.contenance(total)+' · '+nf(total,0)+' m²'],['Système','WGS 84 · UTM '+zone+' Nord'],['Convergence',nf(turn,3)+' gr'],['Nord magn.',north.fault?'':north.text+' · '+landGrid.text({type:'date'},today())+' · '+north.model],['Plan n°',number],['Date',landGrid.text({type:'date'},today())],['Dressé par',v.author],['Agrément',v.licence]]
    // Logo et couleur choisis pour les documents du cabinet.
    const brand=state.documentSettings,logo=/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(brand?.branding?.logoDataUrl||'')&&v.logo!=='non'?brand.branding.logoDataUrl:'',tint=/^#[0-9a-f]{6}$/i.test(brand?.documentTemplates?.receiptAccentColor||'')?brand.documentTemplates.receiptAccentColor:'#111111',hx=logo?cx+17+(cw-18)/2:cx+cw/2,tight=(text,z)=>{const room=logo?cw-19:cw-4;return text.length*z*.62>room?` textLength="${room}" lengthAdjust="spacingAndGlyphs"`:''}
    out.push(`<rect x="${cx}" y="${cy}" width="${cw}" height="${side?102:strip-2}" class="frame"/>`,...(logo?[`<image href="${logo}" x="${cx+1.2}" y="${cy+1.2}" width="15" height="9.2" preserveAspectRatio="xMidYMid meet"/>`]:[]),t(hx,cy+5,3.4,agency.name,'text-anchor="middle" font-weight="700"'+tight(agency.name,3.4)),t(hx,cy+9.4,2.8,v.title.toUpperCase(),'text-anchor="middle" font-weight="700"'+tight(v.title.toUpperCase(),2.8)),`<rect x="${cx}" y="${cy+11.1}" width="${cw}" height=".8" class="band" style="fill:${tint}"/>`,...info.flatMap(([n,x],i)=>[t(cx+2,cy+15.6+i*3.55,2.1,n),t(cx+21,cy+15.6+i*3.55,2.2,String(x||'').slice(0,Math.floor((cw-22)/1.15)),'font-weight="700"')]))
    const sy=cy+58,scaleBar=[0,1,2,3].map(i=>`<rect x="${cx+3+i*bar*k/4}" y="${sy+3}" width="${bar*k/4}" height="1.4" fill="${i%2?'#fff':'#000'}" class="thin"/>`).join('')
    out.push(t(cx+3,sy,3,'Échelle 1/'+nf(scale,0),'font-weight="700"'),scaleBar,t(cx+3,sy+7.2,2,'0'),t(cx+3+bar*k,sy+7.2,2,nf(bar,0)+' m','text-anchor="middle"'),`<path d="M${cx+cw-9} ${sy+9}V${sy-3}m-2.4 4.4l2.4-5 2.4 5z" class="limit"/>`,t(cx+cw-9,sy+12.6,2.6,'N','text-anchor="middle" font-weight="700"'),...(north.fault?[]:[`<g transform="rotate(${north.grid.toFixed(3)} ${cx+cw-19} ${sy+9})"><path class="thin" d="M${cx+cw-19} ${sy+9}V${sy-3}m0 0l1.7 4.4"/></g>`,t(cx+cw-19,sy+12.6,2.6,'NM','text-anchor="middle"')]),t(cx+3,sy+15,2,'Signature et cachet du géomètre-expert'))
    if(side&&list.some(c=>c.use)){out.push(t(px+1,cy-5-Object.keys(uses).length*3.2,2.4,'Bilan des surfaces','font-weight="700"'),...Object.entries(uses).map(([n,x],i)=>t(px+1,cy-2-(Object.keys(uses).length-1-i)*3.2,2.1,n+' · '+nf(x,0)+' m² · '+nf(x/total*100,1)+' %')))}
    const words=[draft&&'PROJET',money.total>0&&'NON SOLDÉ',!money.known&&'SOLDE NON CONTRÔLÉ'].filter(Boolean).join(' · '),mark=words?`<g class="mark" text-anchor="middle" font-weight="700" transform="rotate(-24 ${box.x+box.w/2} ${box.y+box.h/2})"><text x="${box.x+box.w/2}" y="${box.y+box.h/2-2}" font-size="${Math.min(box.w/9,box.w*1.25/words.length)}">${words}</text><text x="${box.x+box.w/2}" y="${box.y+box.h/2+box.w/15}" font-size="${box.w/17}">NON VALABLE POUR VENTE</text></g>`:''
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" class="sv-sheet" viewBox="0 0 ${W} ${H}" role="img" aria-label="Plan ${esc(v.nom)} à l’échelle 1/${scale}"><style>.sv-sheet{background:#fff;font-family:Arial,sans-serif}.sv-sheet text{fill:#111;paint-order:stroke;stroke:#fff;stroke-width:.5}.sv-sheet .mark text{fill:#b91c1c;fill-opacity:.14;stroke:none}.sv-sheet .brown{fill:#8a4b08}.sv-sheet path,.sv-sheet .g>*{stroke:#111;stroke-width:.2;fill:none}.sv-sheet .g [fill="#000"]{fill:#111}.sv-sheet .g [fill="#fff"]{fill:#fff}.sv-sheet .frame,.sv-sheet rect.thin{stroke:#111;stroke-width:.25}.sv-sheet .frame{fill:none}.sv-sheet path.limit{stroke:#b91c1c;stroke-width:.45}.sv-sheet path.lot{stroke-width:.25}.sv-sheet path.minor{stroke:#b9793a;stroke-width:.13}.sv-sheet path.major{stroke:#8a4b08;stroke-width:.3}.sv-sheet path.detail{stroke:#334155;stroke-width:.25}.sv-sheet path.BT{fill:#e2e8f0}.sv-sheet path.CL{stroke-dasharray:3 1}.sv-sheet path.HY{stroke:#1d4ed8}.sv-sheet path.PL{fill:#dcfce7;stroke:#3f7d3f;stroke-dasharray:1.2 .8}.sv-sheet .crop{fill:#14532d}.sv-sheet .band{stroke:none}${Object.entries(NET).map(([k,c])=>`.sv-sheet path.${k}{stroke:${c};stroke-width:.4${['EU','EP'].includes(k)?'':';stroke-dasharray:4 1 1 1'}}`).join('')}</style><clipPath id="svClip"><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}"/></clipPath>
      <rect class="frame" x="${M/2}" y="${M/2}" width="${W-M}" height="${H-M}"/><rect class="frame" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}"/>${out.join('')}${mark}</svg>`
    return {svg,W,H,box,scale,ok,list,drawn,relief,defects,rows,more:rows.length>shown.length,total,uses,extra,row,record,money,words,north,number,stock:s.inventory(drawn),near}
  }
  function stockTables(stock,make){
    const by=new Map();for(const c of stock.crops)by.set(c.label,(by.get(c.label)||0)+c.area)
    return (by.size?make(['Culture','Surface (m²)','Contenance'],[...by].map(([n,x])=>[esc(n),nf(x,0),core.contenance(x)])):'')+
      (stock.nets.length?make(['Réseau','Repère','Désignation','Longueur (m)','Regards','Z début','Z fin','Pente (%)'],stock.nets.map(n=>[esc(n.title),esc(n.id),esc(n.label||'—'),fixed(n.length),n.holes,nf(n.from),nf(n.to),n.slope==null?'':fixed(n.slope)])):'')
  }
  // Pages jointes à l’impression : nomenclature, puis signatures du bornage contradictoire.
  function annex(v,r){
    const paper=(h,b,cls='')=>`<table class="${cls}"><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr>${b.map(x=>`<tr>${x.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</table>`,stock=stockTables(r.stock,paper)
    const names=r.near.filter(n=>n[1]).map(n=>[esc(n[0]),esc(n[1]),'','','',''])
    return (stock?`<div class="next"><h2>${esc(v.nom)} · nomenclature</h2>${stock}</div>`:'')+(v.sign==='oui'?`<div class="next"><h2>${esc(v.nom)} · reconnaissance contradictoire des limites</h2><p>Plan n° ${esc(r.number||'………………')} · ${esc(v.place)}</p>${paper(['Côté','Riverain','Nom et qualité du signataire','Pièce présentée','Date','Signature ou empreinte'],[['','Propriétaire'+(v.owner?' : '+esc(v.owner):''),'','','',''],...(names.length?names:[['','','','','',''],['','','','','','']]),['','Géomètre'+(v.author?' : '+esc(v.author):''),'','','','']],'sign')}<h3>Réserves et observations</h3><div style="border:1px solid #111;height:40mm"></div><p><small>Texte à valider par le géomètre-expert avant usage.</small></p></div>`:'')
  }
  extend('plans','dessin',['Plan coté à l’échelle','file'],{points:'details',heavy:true,load:loader('details'),
    shape:['plot'],change:(k,v)=>{if(k!=='plot')return;v.record='';if(v.plot)fromPlot(v)},
    act:{
      near(v,{render}){const row=linked(v);if(!row)return toast('Choisissez d’abord une parcelle enregistrée.','error');const n=neighbours(v,row).filter(x=>x.text).length;render();toast(n?accord(n,'côté(s) renseigné(s)')+'. Vérifiez sur le terrain.':'Aucune parcelle ni voie voisine enregistrée.')},
      async roads(v,{render,button}){
        const row=linked(v);if(!row)return toast('Choisissez d’abord une parcelle enregistrée.','error')
        button.disabled=true
        try{const [x,y]=lonlat(landGeo.shape(row).at,30),r=await api('land-around?'+new URLSearchParams({lon:x.toFixed(6),lat:y.toFixed(6),radius:250})),roads=r.voies.proches.filter(w=>w.sorte==='road').map(w=>({nom:w.nom||'Voie sans nom',nature:w.classe,pts:w.pts.map(p=>core.toUtm(p[0],p[1],30))}));if(linked(v)!==row&&linked(v)?.id!==row.id)return
          const n=neighbours(v,row,roads).filter(x=>x.list.some(l=>l.open)).length;if(page==='atelier-topo'&&landAtelier.values('dessin')===v)render();toast(n?accord(n,'voie(s) trouvée(s)')+' · Overture Maps '+r.version+'. Vérifiez sur le terrain.':'Aucune voie ouverte le long de ce terrain.')}
        catch(e){toast(e.message,'error')}finally{button.disabled=false}
      }},
    form:v=>{const row=linked(v);return `<label class="wide">Parcelle enregistrée<select name="plot"><option value="">Aucune, saisie libre</option>${plotRows().slice(0,2000).map(r=>`<option value="${r.id}" ${r.id===+v.plot?'selected':''}>${esc(r.designation)}</option>`).join('')}</select></label>${row?`<label class="wide">Plan du registre<select name="record"><option value="">Sans plan enregistré</option>${plansOf(row).map(p=>`<option value="${p.id}" ${p.id===+v.record?'selected':''}>${esc(p.titre+' · '+landGrid.ctx().get('plans','numero',p))}</option>`).join('')}</select></label><div class="ls-exports wide"><button type="button" class="btn" data-do="near">Proposer les riverains</button><button type="button" class="btn" data-do="roads">Chercher les voies ouvertes</button></div>`:''}${input(v,'title','Titre du plan','maxlength="50"')}${input(v,'nom','Terrain','maxlength="60"')}${input(v,'place','Commune, lotissement, îlot, lot','maxlength="80"')}${input(v,'owner','Demandeur','maxlength="60"')}${select(v,'paper','Format',Object.keys(papers).map(k=>[k,k]))}${select(v,'turn','Orientation',[['portrait','Portrait'],['paysage','Paysage']])}${select(v,'scale','Échelle',[['','Automatique'],...scales.map(n=>[n,'1/'+nf(n,0)])])}${select(v,'status','Statut',[['projet','Projet, avec filigrane'],['final','Version à signer']])}${zoneField(v)}${state.documentSettings?.branding?.logoDataUrl?select(v,'logo','Logo du cabinet',[['oui','Afficher'],['non','Masquer']]):''}${select(v,'sign','Page des signatures',[['non','Non'],['oui','Ajouter, bornage contradictoire']])}${input(v,'step','Équidistance des courbes (m)','inputmode="decimal" placeholder="Sans courbe"')}${input(v,'ref','Numéro du plan','maxlength="40"')}${input(v,'version','Version','maxlength="10"')}${input(v,'author','Dressé par','maxlength="60"')}${input(v,'licence','N° d’agrément OGE-CI','maxlength="40"')}
      ${area(v,'Bornes dans l’ordre · Nom ; X ; Y. Une ligne « # Lot 2 ; Cessible » ouvre un autre contour.','points',7)}${area(v,'Riverains · Borne de départ du côté ; Nom ou voie','near',4)}${area(v,'Détails levés · Nom ; X ; Y ; Z ; Code. Exemples : PL1:Cacao pour une culture, EU1:PVC 200 pour un réseau.','details',5)}`},
    run(v){
      const r=sheet(v),pages=annex(v,r)
      return {html:warnText([...r.defects,...(r.north.fault?['Nord magnétique non affiché. '+r.north.fault]:[]),...(r.money.total>0?['Reste dû : '+fcfa(r.money.total)+' ('+r.money.list.map(x=>x.name).slice(0,4).join(', ')+'). Le filigrane « NON SOLDÉ » reste jusqu’au paiement.']:[]),...(r.money.known?[]:['Votre compte ne voit pas les factures. Le filigrane reste en place.']),...r.stock.nets.filter(n=>n.rise).map(n=>n.id+' · contre-pente sur un réseau d’écoulement.'),...(r.ok?[]:['Le terrain dépasse la feuille à cette échelle. Choisissez une échelle plus petite ou un papier plus grand.']),...(r.drawn.unknown.length?['Codes non reconnus : '+r.drawn.unknown.slice(0,6).join(', ')]:[])])+`<div class="sv-paper">${r.svg}</div>`+facts([['Échelle','1/'+nf(r.scale,0)],['Format',v.paper+' '+v.turn],['Contenance',core.contenance(r.total)],['Contours',r.list.length]])+
        (r.list.some(c=>c.use)?table(['Affectation','Surface (m²)','Part (%)'],Object.entries(r.uses).map(([n,x])=>[esc(n),nf(x,2),nf(x/r.total*100,1)])):'')+stockTables(r.stock,(h,b)=>table(h,b))+(r.north.fault?'':note(`Nord magnétique : ${r.north.text}, variation ${nf(r.north.drift,2)}° par an, précision du modèle ±${nf(r.north.error,1)}°. Modèle ${esc(r.north.model)}, valable jusqu’au 31/12/2029.`))+(r.row?'':note('Sans parcelle enregistrée, le solde du client n’est pas contrôlé.'))+note('À l’impression, choisissez « Taille réelle » ou 100 % et le format indiqué. Le plan n’a de valeur officielle qu’après vérification et signature d’un géomètre-expert agréé.'),
        exports:r.ok?['sheet','pdf','dxf','kml','geojson','csv']:['dxf','csv'],plots:r.list.map(c=>({name:c.name||v.nom||'Terrain',ring:c.ring})),csv:[['Contour','Borne','X','Y','Distance','Gisement'],...r.list.flatMap(c=>core.pairs(c.ring).map(([p,q],i)=>[c.name||v.nom,c.names[i],...p,core.distance(p,q),core.bearing(p,q)]))],
        does:{sheet:()=>printSheet(v.title+' · '+v.nom,`<style>@page{size:${r.W}mm ${r.H}mm;margin:0}body>small:first-child{position:absolute;left:12mm;top:9mm;z-index:2}.sv-sheet{display:block;width:${r.W}mm;height:${r.H-.5}mm}.next{break-before:page;page:annexe;padding:14mm}@page annexe{size:A4 portrait;margin:0}.next td{height:7mm}.next .sign td{height:20mm;vertical-align:top}</style>${r.svg}${r.more?`<div class="next"><h2>${esc(v.nom)} · coordonnées des bornes</h2><table><tr>${['Borne','X (m)','Y (m)','Distance (m)','Gisement (gr)'].map(h=>`<th>${h}</th>`).join('')}</tr>${r.rows.map(x=>`<tr>${x.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>`:''}${pages}`,{qr:v.status==='final',kind:'Plan coté',at:`left:${r.box.x+3}mm;top:${r.box.y+r.box.h-23}mm`}),
          pdf:async n=>{try{landGrid.download(n+'.pdf',await planPdf.make(document.querySelector('[data-out] .sv-sheet'),r.W,r.H,v.title+' · '+v.nom),'application/pdf');if(r.more||pages)toast('Le PDF contient la feuille du plan. Imprimez aussi le plan pour les pages annexes.')}catch(e){toast(e.message,'error')}},
          dxf:n=>landGrid.download(n+'.dxf',planDxf.export({lines:[...r.list.map(c=>({layer:'PARCELLES',closed:true,points:c.ring})),...r.drawn.lines.map(l=>({layer:l.layer,closed:l.closed,points:l.points.map(p=>[p.x,p.y,p.z])})),...r.relief.map(l=>({layer:l.major?'COURBES_MAITRESSES':'COURBES',points:l.line.map(p=>[...p,l.z])}))],spots:[...r.list.flatMap(c=>c.ring.map((p,i)=>({layer:'BORNES',name:c.names[i],x:p[0],y:p[1]}))),...r.drawn.spots.map(p=>({...p,layer:'POINTS'}))],texts:[...r.list.map(c=>{const [x,y]=core.centroid(c.ring);return {layer:'TEXTES',x,y,h:1.2,align:'middle',text:(c.name||v.nom)+' · '+core.area(c.ring).toFixed(0)+' m²'}}),...(r.words?[{layer:'FILIGRANE',x:Math.min(...r.list[0].ring.map(p=>p[0])),y:Math.max(...r.list[0].ring.map(p=>p[1]))+3,h:2,text:r.words+' · NON VALABLE POUR VENTE'}]:[])]}),'application/dxf')}}
    }},{plot:'',record:'',logo:'oui',sign:'non',title:'Plan de bornage',nom:'Parcelle Akouédo 12',place:'Cocody · Les Rosiers · îlot 14 · lot 112',owner:'',paper:'A4',turn:'paysage',scale:'',status:'projet',zone:'30',step:'',ref:'',version:'V1',author:'',licence:'',points:'B1 ; 395844,12 ; 593671,40\nB2 ; 395869,12 ; 593671,40\nB3 ; 395869,12 ; 593651,40\nB4 ; 395844,12 ; 593651,40',near:'B1 ; Lot 111\nB2 ; Rue de 12 m\nB3 ; Lot 113\nB4 ; Lot 126',details:'5 ; 395847 ; 593668 ; 12,50 ; BT\n6 ; 395857 ; 593668 ; 12,55 ; BT\n7 ; 395857 ; 593660 ; 12,70 ; BT\n8 ; 395847 ; 593660 ; 12,66 ; BT\n9 ; 395864 ; 593665 ; 12,80 ; AR'})
  landAtelier.plan=(points,name)=>send('dessin',{plot:'',record:'',nom:name||'Terrain',points,details:''})
  landAtelier.kit2={nf,fixed,cell,opt,input,select,note,scene,sheet,blocks,readFile,papers,linked,plotRows,full,balance,lotOf,plansOf,fromPlot}
})()
