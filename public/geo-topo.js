// GEO031-040 · Mesures dans une grille plane choisie par le technicien.
// Les coordonnées d'origine sont conservées indépendamment du calcul en mètres.
;(()=>{
  const methods=['GNSS professionnel','Station totale','Téléphone']
  const systems=['LOCAL M','EPSG:32629','EPSG:32630','EPSG:32631']
  const units=['m','ft']
  const check=(ok,message)=>{if(!ok)throw Error(message)}
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
  const det=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
  const edges=ring=>ring.map((a,i)=>[a,ring[(i+1)%ring.length]])
  const area=ring=>Math.abs(edges(ring).reduce((s,[a,b])=>s+det(ring[0],a,b),0)/2)
  const surface=multi=>multi.reduce((sum,rings)=>sum+area(rings[0])-rings.slice(1).reduce((s,r)=>s+area(r),0),0)
  const hit=(a,b,c,d)=>[0,1].every(i=>Math.max(Math.min(a[i],b[i]),Math.min(c[i],d[i]))<=Math.min(Math.max(a[i],b[i]),Math.max(c[i],d[i])))&&
    det(a,b,c)*det(a,b,d)<=0&&det(c,d,a)*det(c,d,b)<=0
  const touches=(r,s)=>edges(r).some(([a,b])=>edges(s).some(([c,d])=>hit(a,b,c,d)))
  const inside=([x,y],ring)=>edges(ring).reduce((odd,[[a,b],[c,d]])=>
    (b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b)?!odd:odd,false)
  function polygon(ring,label){
    check(ring.length>=3,label+' · trois sommets au moins, sans répéter le départ.')
    const lines=edges(ring)
    for(const [i,[a,b]] of lines.entries()){
      const c=lines[(i+1)%lines.length][1]
      check(dist(a,b)>0,label+' · sommet répété. Conservez le retour brut dans le champ de fermeture.')
      check(det(a,b,c)!==0||(a[0]-b[0])*(c[0]-b[0])+(a[1]-b[1])*(c[1]-b[1])<=0,label+' · côtés superposés.')
      for(let j=i+2;j<lines.length;j++)if(i||j!==lines.length-1)
        check(!hit(a,b,...lines[j]),label+' · contour croisé ou sommet répété.')
    }
    check(area(ring)>0,label+' · surface nulle.')
    return ring
  }
  const decimal=(v,label)=>{
    check(typeof v==='number'||typeof v==='string'&&/^-?\d+(?:[.,]\d+)?$/.test(v),label+' · nombre attendu.')
    const n=Number(String(v).replace(',','.'))
    check(Number.isFinite(n)&&Math.abs(n)<=1e8,label+' · valeur hors limites.')
    return n
  }
  function rows(text,n,label,coded=false){
    if(!text)return []
    const codes=new Set()
    const lines=text.split(/[;\n]/).map(x=>x.trim()).filter(Boolean)
    check(lines.length>0&&lines.length<=150,label+' · 1 à 150 lignes.')
    return lines.map((line,i)=>{
      const parts=line.split(/\s+/),at=label+' · ligne '+(i+1)
      const code=coded?parts.shift():String(i+1)
      check(!coded||/^[a-z0-9_-]{1,24}$/i.test(code)&&!codes.has(code),at+' · code manquant, répété ou invalide.')
      codes.add(code)
      check(parts.length===n,at+' · '+n+' coordonnées attendues.')
      return {code,xy:parts.map(v=>decimal(v,at))}
    })
  }
  // Transformation affine des pixels vers le terrain. Seuls les appuis
  // participent à l'ajustement. Les témoins indépendants servent au contrôle.
  function calibration(d,scale){
    if(!d.supports&&!d.checks)return null
    const supports=rows(d.supports,4,'Appuis'),checks=rows(d.checks,4,'Témoins')
    check(supports.length>=3&&checks.length,'Calage · trois appuis non alignés et au moins un témoin indépendant.')
    const points=[...supports,...checks].map(({xy:[u,v,x,y]})=>[u,v,x*scale,y*scale])
    for(const first of [0,2]){
      const keys=points.map(p=>p.slice(first,first+2).join('/'))
      check(new Set(keys).size===keys.length,'Calage · utilisez des appuis et témoins distincts sur le plan et le terrain.')
    }
    const n=supports.length,fit=points.slice(0,n)
    const mean=[0,1,2,3].map(i=>fit.reduce((s,p)=>s+p[i],0)/n)
    const cov=(i,j)=>fit.reduce((s,p)=>s+(p[i]-mean[i])*(p[j]-mean[j]),0)
    const uu=cov(0,0),uv=cov(0,1),vv=cov(1,1),delta=uu*vv-uv*uv
    check(delta>1e-12*uu*vv,'Calage impossible · appuis alignés ou mal répartis.')
    const coeff=[2,3].map(i=>[(vv*cov(0,i)-uv*cov(1,i))/delta,(uu*cov(1,i)-uv*cov(0,i))/delta])
    check(Math.abs(det([0,0],...coeff))>0,'Calage impossible · coordonnées terrain alignées.')
    const project=([u,v])=>coeff.map(([a,b],i)=>mean[i+2]+a*(u-mean[0])+b*(v-mean[1]))
    const residuals=points.map((p,i)=>({kind:i<n?'Appui':'Témoin',index:i<n?i+1:i+1-n,pixel:p.slice(0,2),ground:p.slice(2),error:dist(project(p),p.slice(2))}))
    return {project,residuals}
  }
  const basis=({project,lot,records=[]})=>({
    developmentId:lot.developmentId,planVersion:project?.planVersion??null,planRevision:project?.planRevision??null,
    area:Number.isFinite(lot.area)&&lot.area>0?lot.area:null,number:lot.number??null,block:lot.blockCode??null,
    mapId:records.findLast(r=>r.kind==='map'&&r.lotId===lot.id)?.id??null
  })
  const textAreas=['outline','baseline','end','holes','constraints','roads','supports','checks']
  const keys=['method','source','technician','crs','frame','unit','convertFeet','date','accuracy','tolerance','distanceTolerance','near',...textAreas]
  function validate(input,ctx){
    check(input&&typeof input==='object'&&!Array.isArray(input)&&Object.keys(input).every(k=>keys.includes(k)),'Champs du contrôle topographique invalides.')
    const d={}
    for(const k of ['method','source','technician','crs','frame','unit','date',...textAreas]){
      const value=input[k]??''
      check(typeof value==='string'&&value.length<=(textAreas.includes(k)?6000:160),'Champ incorrect ou trop long · '+k)
      d[k]=value.trim()
    }
    check(d.source&&d.technician,'Indiquez le technicien et la référence du carnet de levé.')
    check(methods.includes(d.method),'Sélectionnez une méthode de levé.')
    check(systems.includes(d.crs)&&(d.crs!=='LOCAL M'||d.frame),'Choisissez un système métrique et nommez la grille locale.')
    check(units.includes(d.unit),'Unité de départ requise.')
    check(input.convertFeet===undefined||typeof input.convertFeet==='boolean','Confirmation de conversion incorrecte.')
    d.convertFeet=d.unit==='ft'&&input.convertFeet===true
    check(d.unit==='m'||d.convertFeet,'Confirmez la conversion du pied international en mètres avant le calcul.')
    check(/^\d{4}-\d\d-\d\d$/.test(d.date)&&Number.isFinite(Date.parse(d.date))&&
      new Date(d.date).toISOString().slice(0,10)===d.date&&d.date<=ctx.today,'Date du levé invalide ou future.')
    for(const [k,label] of [['accuracy','Précision'],['tolerance','Écart de surface'],['distanceTolerance','Tolérance linéaire'],['near','Seuil de proximité']]){
      d[k]=decimal(input[k],label)
      check(d[k]>=0&&(k!=='accuracy'||d[k]>0)&&(k!=='tolerance'||d[k]<=100),label+' hors limites.')
    }
    const scale=d.convertFeet?0.3048:1,metric=xy=>xy.map(v=>v*scale)
    const vertices=rows(d.outline,2,'Levé',true)
    const contour=polygon(vertices.map(p=>metric(p.xy)),'Levé')
    const groups=(text,label,line=false)=>{
      if(!text)return []
      const parts=text.split(/\s*\|\s*/)
      check(parts.length<=12,label+' · 12 tracés maximum.')
      return parts.map(part=>{
        const points=rows(part,2,label).map(p=>metric(p.xy))
        if(line)check(points.length>=2&&points.slice(1).every((p,i)=>dist(p,points[i])>0),'Voie · deux points distincts au minimum.')
        return line?points:polygon(points,label)
      })
    }
    const holes=groups(d.holes,'Trou'),constraints=groups(d.constraints,'Réserve'),roads=groups(d.roads,'Voie',true)
    for(const [i,r] of holes.entries()){
      check(inside(r[0],contour)&&!touches(contour,r),'Chaque trou doit rester strictement dans la limite extérieure.')
      for(const s of holes.slice(0,i))check(!touches(r,s)&&!inside(r[0],s)&&!inside(s[0],r),'Les trous se chevauchent ou se touchent.')
    }
    const gross=area(contour),net=gross-holes.reduce((s,r)=>s+area(r),0)
    const footprint=[contour,...holes]
    let reserved=0
    if(constraints.length){
      const clip=globalThis.polygonClipping
      check(clip,'Calcul des contraintes indisponible. Rechargez les outils du plan.')
      try{reserved=surface(clip.intersection(footprint,clip.union(...constraints.map(r=>[r]))))}
      catch{throw Error('Vérifiez la géométrie des emprises réservées.')}
    }
    const access=roads.some(line=>line.slice(1).some((p,i)=>edges(contour).some(([a,b])=>hit(a,b,line[i],p))))
    const fit=calibration(d,scale)
    const plan=rows(d.baseline,2,'Plan',true)
    const byCode=new Map(plan.map(p=>[p.code,fit?fit.project(p.xy):metric(p.xy)]))
    check(!plan.length&&!fit||plan.length===vertices.length&&vertices.every(v=>byCode.has(v.code)),
      'Faites correspondre les codes des bornes du plan à ceux du levé.')
    const reference=plan.length?polygon(vertices.map(v=>byCode.get(v.code)),'Plan'):[]
    const close=rows(d.end,2,'Retour mesuré')
    check(close.length<=1,'Un seul point de retour attendu.')
    const closure=close.length?dist(metric(close[0].xy),contour[0]):null
    const nearPairs=[]
    const segments=edges(contour).map(([p,q],i)=>{
      const j=(i+1)%contour.length
      for(let k=i+1;k<contour.length;k++){
        const gap=dist(p,contour[k])
        if(gap<d.near)nearPairs.push({a:vertices[i].code,b:vertices[k].code,gap})
      }
      const offset=plan.length?Math.max(dist(p,reference[i]),dist(q,reference[j])):null
      return {a:vertices[i].code,b:vertices[j].code,length:dist(p,q),offset}
    })
    const base=basis(ctx),delta=base.area===null?null:net-base.area
    const percent=delta===null?null:100*delta/base.area
    const residuals=fit?.residuals||[]
    const alerts=[]
    if(d.method==='Téléphone')alerts.push('Position indicative par téléphone. Obtenir un relevé professionnel.')
    if(d.accuracy>d.distanceTolerance)alerts.push('Précision insuffisante pour la tolérance déclarée.')
    if(percent===null)alerts.push('Surface de référence absente ou nulle. Vérifier la fiche du lot.')
    else if(Math.abs(percent)>d.tolerance+1e-9)alerts.push('Écart de superficie au-delà du seuil. Revoir les limites.')
    if(nearPairs.length)alerts.push('Sommets quasi confondus. Vérifier les bornes sans déplacement automatique.')
    if(closure===null)alerts.push('Consigner la mesure brute du retour au départ.')
    else if(closure>d.distanceTolerance)alerts.push('Erreur de fermeture excessive. Reprendre le cheminement.')
    if(!reference.length)alerts.push('Plan de référence manquant. Comparer les limites.')
    if(segments.some(s=>s.offset>d.distanceTolerance))alerts.push('Déplacement des limites supérieur à la tolérance.')
    if(residuals.some(p=>p.error>d.distanceTolerance))alerts.push('Résidus de calage hors tolérance. Contrôler le plan scanné.')
    if(!access)alerts.push('Desserte à vérifier. Aucune voie en contact avec le contour.')
    check([gross,net,reserved,...residuals.map(p=>p.error)].every(Number.isFinite),'Calcul hors limites. Vérifiez les coordonnées.')
    return {...d,base,report:{gross,net,reserved,usable:Math.max(0,net-reserved),delta,percent,access,closure,segments,
      nearCount:nearPairs.length,nearPairs:nearPairs.slice(0,100),residuals,alerts,footprint,reference,roads,constraints}}
  }
  function conflicts(ctx,data){
    const maps=new Map(),surveys=new Map(),ids=[]
    for(const r of ctx.records||[]){
      if(r.kind==='map')maps.set(r.lotId,r.data.contour)
      if(r.kind==='topo')surveys.set(r.lotId,r.data)
    }
    const projects=new Map((ctx.developments||[]).map(p=>[p.id,p]))
    const ref=maps.get(ctx.lot.id),clip=globalThis.polygonClipping
    const active=p=>p?.active!==false&&!p?.archivedAt&&!['Inactif','Archivé'].includes(p?.status)
    for(const other of ctx.lots||[]){
      if(other.id===ctx.lot.id||other.developmentId===ctx.lot.developmentId||!active(other)||!active(projects.get(other.developmentId)))continue
      const map=maps.get(other.id),survey=surveys.get(other.id)
      if(ref?.length&&map?.length&&globalThis.geomap?.overlap(ref,map)){ids.push(other.id);continue}
      if(!data?.report||!survey?.report||data.crs!==survey.crs||data.crs==='LOCAL M'&&data.frame!==survey.frame)continue
      const a=data.report.footprint,b=survey.report.footprint
      if([0,1].some(i=>{
        const x=a[0].map(p=>p[i]),y=b[0].map(p=>p[i])
        return Math.max(...x)<=Math.min(...y)||Math.max(...y)<=Math.min(...x)
      }))continue
      check(clip,'Comparaison des levés indisponible. Vérifier les limites.')
      if(surface(clip.intersection(a,b))>0)ids.push(other.id)
    }
    return ids
  }
  const current=ctx=>ctx.records.findLast(r=>r.kind==='topo'&&r.lotId===ctx.lot.id)
  function blockers(ctx,data=current(ctx)?.data){
    const issues=data?.report?[...data.report.alerts]:['Rapport topographique requis. Documenter les limites et les écarts.']
    if(data?.report&&Object.entries(basis(ctx)).some(([k,v])=>v!==data.base?.[k]))
      issues.push('Le plan, le lot ou la carte a changé. Reprendre le contrôle topographique.')
    try{
      const ids=conflicts(ctx,data)
      if(ids.length)issues.push('Chevauchement entre programmes · vérifier les lots n° '+ids.slice(0,10).join(', ')+(ids.length>10?'…':'')+'.')
    }catch{issues.push('Comparaison des programmes indisponible. Contrôler les plans.')}
    return issues
  }
  const fmt=n=>n==null?'Non calculé':n.toLocaleString('fr-FR',{maximumFractionDigits:4})
  const signed=n=>n==null?'Non calculé':(n>0?'+':'')+fmt(n)
  const fr=date=>date.split('-').reverse().join('/')
  function sketch(r){
    const [outer,...holes]=r.footprint
    const layers=[...r.footprint,r.reference,...r.constraints,...r.roads]
    const axis=i=>layers.flat().map(p=>p[i])
    const minX=Math.min(...axis(0)),maxX=Math.max(...axis(0)),minY=Math.min(...axis(1)),maxY=Math.max(...axis(1))
    const ratio=Math.min(450/(maxX-minX),240/(maxY-minY))
    const position=([x,y])=>[250+(x-(minX+maxX)/2)*ratio,140-(y-(minY+maxY)/2)*ratio]
    const shape=(ring,color,fill='none',open=false)=>ring.length?
      `<${open?'polyline':'polygon'} points="${ring.map(p=>position(p).join(',')).join(' ')}" fill="${fill}" stroke="${color}" stroke-width="2" />`:''
    return `<figure style="margin:0"><svg viewBox="0 0 500 280" role="img" aria-label="Comparaison des limites dans le repère du levé" style="display:block;width:100%;max-height:310px;background:#f6faf9">
      ${shape(outer,'#08765d','#bde5d8')}${holes.map(h=>shape(h,'#08765d','white')).join('')}
      ${r.constraints.map(h=>shape(h,'#ae5a00','#ec982142')).join('')}
      ${r.roads.map(h=>shape(h,'#545968','none',true)).join('')}
      <g stroke-dasharray="6 4">${shape(r.reference,'#1e55ae')}</g>
      ${outer.map((p,i)=>{const [x,y]=position(p);return `<text x="${x+2}" y="${y-4}" font-size="11">${r.segments[i].a}</text>`}).join('')}
    </svg><figcaption>Schéma indicatif · levé vert, trous blancs, plan bleu en pointillé, réserves orange et voies grises. Nord de grille en haut.</figcaption></figure>`
  }
  function output(ctx,data,subtitle){
    const esc=ctx.esc,r=data?.report,issues=blockers(ctx,data)
    const summary=`<h3>${esc(subtitle)}</h3>`+(issues.length?`<div class="geo-error"><b>Revue requise</b><ul>${issues.map(v=>'<li>'+esc(v)+'</li>').join('')}</ul></div>`:
      '<p class="geo-note">Aucune alerte sur les contrôles calculés. Un visa indépendant reste nécessaire.</p>')
    if(!r)return summary
    const pairs=[['Surface brute',fmt(r.gross)+' m²'],['Surface nette hors trous',fmt(r.net)+' m²'],['Emprise réservée',fmt(r.reserved)+' m²'],
      ['Surface utile',fmt(r.usable)+' m²'],['Écart à la fiche',r.delta===null?'Non calculé':signed(r.delta)+' m² · '+signed(r.percent)+' %'],
      ['Fermeture brute',r.closure===null?'Non mesurée':fmt(r.closure)+' m'],['Desserte',r.access?'Contact apparent':'À vérifier']]
    const table=(labels,lines)=>`<div style="overflow:auto"><table><thead><tr>${labels.map(l=>'<th>'+l+'</th>').join('')}</tr></thead><tbody>${lines.map(line=>'<tr>'+line.map(v=>'<td>'+esc(String(v))+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`
    return summary+`<p>${esc(data.technician)} · ${fr(data.date)} · ${esc(data.method)} · précision déclarée ${fmt(data.accuracy)} m · ${esc(data.source)}</p>
      <p>${esc(data.crs)} ${esc(data.frame)} · ${data.convertFeet?'Pieds convertis × 0,3048':'Source en mètres'} · référence ${data.base.area==null?'inconnue':fmt(data.base.area)+' m²'} · seuils ${fmt(data.tolerance)} % et ${fmt(data.distanceTolerance)} m.</p>
      <div class="geo-grid">${pairs.map(([label,value])=>'<div><small>'+label+'</small><br><strong>'+value+'</strong></div>').join('')}</div>
      ${sketch(r)}
      <details open><summary>Profil des écarts · décalage maximal des deux bornes</summary>
      ${table(['Segment','Longueur (m)','Décalage (m)'],r.segments.map(s=>[s.a+' → '+s.b,fmt(s.length),fmt(s.offset)]))}</details>
      ${r.nearCount?`<details open><summary>${r.nearCount} paires sous ${fmt(data.near)} m · 100 premières au maximum</summary>${table(['Bornes','Distance (m)'],r.nearPairs.map(p=>[p.a+' / '+p.b,fmt(p.gap)]))}</details>`:''}
      ${r.residuals.length?`<details open><summary>Calage affine · seuls les appuis entrent dans le calcul</summary>${table(['Point','Pixels','Terrain (m)','Résidu (m)'],r.residuals.map(p=>[p.kind+' '+p.index,p.pixel.map(fmt).join(' / '),p.ground.map(fmt).join(' / '),fmt(p.error)]))}</details>`:''}
      <p class="geo-note">Contrôle interne. Un contact apparent ne garantit ni l’accès physique ni un droit de passage. Ce rapport ne constitue pas un titre.</p>`
  }
  function readSurvey(csv){
    check(typeof csv==='string'&&csv.length<=32768,'CSV limité à 32 Kio.')
    const lines=csv.replace(/^\uFEFF/,'').trim().split(/\r?\n/)
    check(lines.shift().trim().toLowerCase()==='borne;x;y;unite'&&lines.length>0,'Entête attendue · borne;x;y;unite')
    let unit
    const outline=lines.map((line,i)=>{
      const parts=line.split(';').map(v=>v.trim())
      check(parts.length===4&&parts.every(Boolean)&&units.includes(parts[3]),'Ligne '+(i+2)+' · borne, x, y et unité m ou ft attendus.')
      check(!unit||unit===parts[3],'Ne mélangez pas les unités dans un levé.')
      unit=parts[3]
      return parts.slice(0,3).join(' ')
    }).join('\n')
    rows(outline,2,'Levé',true)
    check(outline.length<=6000,'Réduisez le levé à 6 000 caractères.')
    return {unit,outline}
  }
  function render(ctx){
    const {root,esc}=ctx
    const history=ctx.records.filter(e=>e.kind==='topo'&&e.lotId===ctx.lot.id).reverse()
    const saved=history[0]?.data||{date:ctx.today,unit:'m'}
    const input=(key,label,type='text')=>`<label>${label}<input name="${key}" type="${type}" ${type==='number'?'step="any" min="0"':''} maxlength="160" value="${esc(String(saved[key]??''))}"></label>`
    const choice=(key,label,choices)=>`<label>${label}<select name="${key}"><option value="">Choisir…</option>${choices.map(v=>'<option value="'+v+'" '+(saved[key]===v?'selected':'')+'>'+(v==='ft'?'Pied international':v)+'</option>').join('')}</select></label>`
    const text=(key,label,example)=>`<label>${label}<textarea name="${key}" spellcheck="false" maxlength="6000" rows="3" placeholder="${example}">${esc(saved[key]||'')}</textarea></label>`
    root.innerHTML=`<section class="geo-card">
      <h3>Contrôle topographique · lot ${esc(String(ctx.lot.number||ctx.lot.id))}</h3>
      ${history.length?`<label>Rapports conservés<select data-versions>${history.map((r,i)=>`<option value="${i}">N° ${r.id} · ${fr(r.data.date)} · ${esc(r.actor||'')}</option>`).join('')}</select></label>`:''}
      <div data-report aria-live="polite"></div></section>
      <details class="geo-card" ${history.length?'':'open'}><summary>${history.length?'Préparer une nouvelle version':'Saisir un levé'}</summary>
      <form>
      <p>Les bornes suivent l’ordre du carnet. Choisissez une grille métrique adaptée avec le technicien. Les coordonnées GPS en degrés ne sont pas admises ici.</p>
      <div class="geo-grid">${choice('method','Méthode de levé',methods)}${input('technician','Opérateur ou technicien')}${input('source','Référence du carnet ou du rapport')}${input('date','Date du levé','date')}
      ${choice('crs','Système de référence cible',systems)}${input('frame','Nom de la grille locale si applicable')}${choice('unit','Unité des coordonnées terrain',units)}</div>
      <label data-feet><input type="checkbox" name="convertFeet" ${saved.convertFeet?'checked':''}> Convertir chaque pied international en 0,3048 m</label>
      <p>Seuils internes à confirmer. Les distances suivantes sont toujours en mètres.</p>
      <div class="geo-grid">${input('accuracy','Précision déclarée (m)','number')}${input('tolerance','Écart maximal de surface (%)','number')}${input('distanceTolerance','Tolérance linéaire (m)','number')}${input('near','Seuil de proximité (m)','number')}</div>
      <p>Une borne par ligne ou par point-virgule. Indiquez le code, l’Est et le Nord, séparés par des espaces. Ne répétez pas la première borne.</p>
      <label>Importer les bornes · CSV UTF-8, colonnes borne;x;y;unite (m ou ft)<input type="file" accept=".csv,text/csv" data-csv></label>
      <div class="geo-grid">${text('outline','Levé terrain','A 0 0; B 20 0; C 20 25; D 0 25')}${text('baseline','Plan de référence · mêmes codes','A 0 0; B 20 0; C 20 25; D 0 25')}${input('end','Retour brut au départ · Est Nord')}</div>
      <p>Pour les tracés ci-dessous, indiquez Est et Nord sans code. Séparez les tracés par |.</p>
      <div class="geo-grid">${text('roads','Voies cartographiées','0 0; 20 0')}${text('holes','Trous à exclure','2 2; 6 2; 6 12; 2 12')}${text('constraints','Emprises réservées','0 0; 2 0; 2 5; 0 5')}</div>
      <details ${saved.supports?'open':''}><summary>Plan scanné · calage affine</summary>
        <p>Renseignez les bornes du plan en pixels au lieu de coordonnées terrain. Pour chaque point ci-dessous, indiquez pixel X, pixel Y, Est et Nord. Utilisez au moins trois appuis et un témoin indépendant.</p>
        <div class="geo-grid">${text('supports','Appuis','0 0 0 0; 100 0 20 0; 0 125 0 25')}${text('checks','Témoins','100 125 20 25')}</div>
      </details>
      <div data-preview aria-live="polite"></div><div class="geo-row"><button type="button" data-calculate>Calculer les écarts</button>
      ${ctx.writable?'<button type="button" class="primary" data-save disabled>Enregistrer cette version</button>':''}</div>
      </form></details>`
    const report=root.querySelector('[data-report]'),versions=root.querySelector('[data-versions]')
    function show(){
      const i=Number(versions?.value||0)
      const record=history[i]
      report.innerHTML=output(ctx,record?.data,i?'Historique · ancienne version':'Dernier contrôle enregistré')
      if(record){
        const details=document.createElement('details')
        details.innerHTML='<summary>Relevé brut conservé</summary>'+textAreas.filter(k=>record.data[k]).map((k,j)=>
          '<p>'+esc(root.querySelector('[name="'+k+'"]').parentNode.firstChild.textContent)+'</p><pre style="white-space:pre-wrap">'+esc(record.data[k])+'</pre>').join('')
        report.append(details)
      }
    }
    if(versions)versions.onchange=show
    show()
    const form=root.querySelector('form'),preview=form.querySelector('[data-preview]')
    const save=form.querySelector('[data-save]'),calc=form.querySelector('[data-calculate]')
    const toggle=()=>{form.querySelector('[data-feet]').style.display=form.elements.unit.value==='ft'?'':'none'}
    toggle()
    form.onsubmit=e=>e.preventDefault()
    let pending=null,busy=false
    form.oninput=()=>{pending=null;preview.replaceChildren();if(save)save.disabled=true;toggle()}
    form.querySelector('[data-csv]').onchange=async event=>{
      const file=event.target.files[0]
      if(!file)return
      try{
        check(file.size<=32768,'CSV limité à 32 Kio.')
        const raw=readSurvey(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()))
        if(!form.isConnected)return
        form.elements.outline.value=raw.outline
        form.elements.unit.value=raw.unit
        form.elements.convertFeet.checked=false
        form.oninput()
        preview.textContent='Bornes chargées en '+raw.unit+'. Vérifiez aussi les unités du plan, des voies, des réserves et du retour avant calcul.'
      }catch(e){preview.textContent=e.message}
      finally{event.target.value=''}
    }
    calc.onclick=()=>{
      try{
        const input=Object.fromEntries(new FormData(form))
        input.convertFeet=form.elements.convertFeet.checked
        preview.innerHTML=output(ctx,validate(input,ctx),'Simulation · non enregistrée')
        pending=input
        if(save)save.disabled=false
      }catch(e){preview.textContent=e.message;pending=null;if(save)save.disabled=true}
    }
    if(save)save.onclick=async()=>{
      if(!pending||busy)return
      busy=true
      save.disabled=calc.disabled=true
      try{await ctx.save(pending);pending=null}
      catch(e){ctx.notify(e.message)}
      finally{busy=false;calc.disabled=false;save.disabled=!pending}
    }
  }
  globalThis.geotopo={render,validate,blockers,conflicts,readSurvey}
})()
