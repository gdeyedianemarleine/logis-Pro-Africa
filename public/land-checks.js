// Contrôles complémentaires d’un terrain · eau, aires protégées, plan du lotissement, réserves, parcelle mère et compensations villageoises.
// Les données ouvertes sont incomplètes : leur silence n’est jamais présenté comme une conformité.
;(()=>{
  const plain=v=>landSheets.plain(v),nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d}),many=(n,w)=>nf(n)+' '+w.replace(/\(s\)/g,n>1?'s':'')
  const RESERVES=['Équipement collectif','Espace vert'],far=d=>d>=1000?nf(d/1000,1)+' km':nf(d)+' m'
  // Marge du tracé publié : arrondi, simplification et précision de la source.
  const WATER={Mer:['Mer',30],Lagune:['Lagune',30],'Cours d’eau':['Cours d’eau',15],Ruisseau:['Cours d’eau',25],'Canal ou fossé':['Cours d’eau',15],'Plan d’eau':['Plan d’eau',15],'Zone humide':['Zone humide',15]}
  const area=pts=>{let s=0;for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];s+=(a[0]-pts[0][0])*(b[1]-pts[0][1])-(b[0]-pts[0][0])*(a[1]-pts[0][1])}return Math.abs(s)/2}
  const utm=pts=>pts.map(p=>landCore.toUtm(p[0],p[1],30))

  // Règle de recul saisie par l’agence. Une règle propre à la commune passe devant ; à égalité, la dernière saisie.
  function rule(ctx,element,commune){
    const own=ctx.rows('reculs').filter(r=>r.element===element&&r.distance>=0&&r.reference&&(!r.commune||commune&&plain(r.commune)===plain(commune)))
    return own.filter(r=>r.commune).at(-1)||own.at(-1)||null
  }
  const cited=r=>nf(r.distance,1)+' m · '+r.reference+(r.date?' du '+r.date.split('-').reverse().join('/'):'')

  // Distance entre le terrain et un objet ouvert ; un terrain entier dans un vide intérieur est mesuré jusqu’à ce vide.
  function reach(s,x){
    const outer=utm(x.pts),d=landGeo.gap(s,{pts:outer,closed:x.forme==='Surface'})
    let common=d===0&&s.closed&&x.forme==='Surface'?landGeo.overlap(s.pts,outer):0
    if(d===0&&x.trous?.length){
      const holes=x.trous.map(utm);common-=s.closed?holes.reduce((n,h)=>n+landGeo.overlap(s.pts,h),0):0
      const p=s.closed?s.pts[0]:s.at,hole=holes.find(h=>landGeo.inside(p,h));if(hole&&(s.closed?common<1:true))return {d:landGeo.gap(s,{pts:hole,closed:false}),common:0}
    }
    return {d,common:Math.max(0,common)}
  }
  const memo=new Map()
  function around(s){
    const [lon,lat]=landGeo.lonlat(s.closed?landCore.centroid(s.pts):s.at),span=s.closed?Math.hypot(s.box[2]-s.box[0],s.box[3]-s.box[1]):0,key=s.pts.map(p=>p.map(n=>n.toFixed(1))).join('|')
    if(memo.has(key))return memo.get(key)
    const list=globalThis.landRef?.sense?.(lon,lat,3000+span);if(!list)return null
    const out=[]
    for(const x of list){
      const guard=x.nature==='Aire protégée'||x.nature==='Forêt ou bois'&&/for[eê]t\s+class/i.test(x.nom||'')
      if(!guard&&!WATER[x.nature])continue
      out.push({nature:guard?'Aire protégée ou forêt classée':x.nature,kind:guard?'Aire protégée ou forêt classée':WATER[x.nature][0],near:guard?40:WATER[x.nature][1],nom:x.nom,source:x.source,...reach(s,x)})
    }
    out.sort((a,b)=>a.d-b.d||b.common-a.common);if(memo.size>5000)memo.clear();memo.set(key,out)
    return out
  }

  function nature(ctx,row,s,add){
    if(!s||!globalThis.landRef?.sense)return
    const list=around(s),version=globalThis.landRef.release||'',src='Overture Maps '+version+', tracé communautaire'
    if(!list)return void add('off','Eau et aires protégées (données ouvertes)','Données non chargées sur cet appareil')
    const name=x=>x.nature+(x.nom?' · '+x.nom:''),touch=x=>x.d<=0
    const guard=list.find(x=>x.kind==='Aire protégée ou forêt classée'),ask='Demandez une confirmation à la SODEFOR ou à l’OIPR.'
    if(guard&&(touch(guard)||guard.d<=guard.near))add(touch(guard)&&(!s.closed||guard.common>1)?'danger':'warn','Aire protégée ou forêt classée',name(guard)+(touch(guard)?guard.common>1?' · '+nf(guard.common)+' m² en commun':' · terrain situé dedans':' · à '+far(guard.d)+', dans la marge du tracé ('+guard.near+' m)')+'. '+src+'. '+ask)
    else add('off','Aire protégée ou forêt classée',(guard?name(guard)+' à '+far(guard.d)+'. ':'Aucune à moins de 3 km dans les données ouvertes. ')+'Cette source ne contient qu’une partie des forêts classées. '+ask)
    for(const [title,kinds] of [['Mer et lagune',['Mer','Lagune']],['Cours d’eau et zones humides',['Cours d’eau','Plan d’eau','Zone humide']]]){
      const own=list.filter(x=>kinds.includes(x.kind))
      if(!own.length){add('off',title,'Rien à moins de 3 km dans les données ouvertes')
        continue}
      const hit=own.find(touch);if(hit){add('danger',title,name(hit)+(hit.common>1?' · '+nf(hit.common)+' m² en commun':' · terrain traversé ou situé dedans')+'. '+src+', à vérifier sur place.');continue}
      const short=own.map(x=>({x,r:rule(ctx,x.kind,row.commune)})).find(({x,r})=>r&&x.d<r.distance)
      if(short){add('danger',title,name(short.x)+' à '+far(short.x.d)+' pour '+cited(short.r)+'. '+src+', à mesurer sur place.',{sheet:'reculs',id:short.r.id});continue}
      const x=own[0],r=rule(ctx,x.kind,row.commune),close=x.d<=x.near
      add(close?'warn':r?'ok':'off',title,name(x)+' à '+far(x.d)+(close?', dans la marge du tracé. À mesurer sur place.':'')+(r?' · recul de '+cited(r):' · distance réglementaire à saisir dans « Reculs »')+'. '+src+'.')
    }
  }

  // Voies ouvertes : contrôlées seulement si « Environnement du terrain » les a lues pour ce contour.
  function ways(ctx,row,s,add){
    if(!s||!globalThis.landSetback)return
    const c=landSetback.read(ctx,row,s);if(!c)return void add('off','Recul sur les voies ouvertes','Voies non lues pour ce terrain. Lancez la recherche dans « Environnement du terrain ».')
    for(const x of c.list)if(x.tone!=='off')add(x.tone,x.title,x.detail+' '+c.source+'. '+c.limits,x.id?{sheet:x.sheet,id:x.id}:{})
    if(!c.list.some(x=>x.tone!=='off'))add('off','Recul sur les voies ouvertes','Aucune voie lue ne relève d’une règle saisie. '+c.source+'.')
  }

  // Lot et îlot recherchés dans le lotissement enregistré ou importé par l’agence.
  function plan(data,row,twin,add){
    if(!row.lotissement)return
    const found=data.developments.filter(d=>plain(d.name)===plain(row.lotissement)),d=found.length>1?found.find(x=>row.commune&&plain(x.city)===plain(row.commune)):found[0]
    if(!d)return void add('off','Îlot dans le lotissement',found.length>1?'Plusieurs lotissements portent ce nom. Renseignez la commune.':'Lotissement absent de vos registres. Importez son état des lots pour comparer.')
    const list=data.lots.filter(l=>l.developmentId===d.id&&l.status!=='Inactif'),code=v=>plain(v).replace(/^(ILOT|LOT)\s*/,''),ref=d.planVersion?' · plan version '+d.planVersion:''
    if(!list.length)return void add('off','Îlot dans le lotissement','Aucun lot enregistré pour '+d.name+'. Importez son état des lots.')
    const blocks=new Map();for(const l of list){const k=code(l.blockCode||'');blocks.set(k,[...blocks.get(k)||[],l])}
    if(!row.ilot&&![...blocks.keys()].every(k=>!k))return void add('warn','Îlot dans le lotissement','Îlot à renseigner pour le comparer à '+d.name)
    const own=blocks.get(code(row.ilot||''))
    if(!own)add('danger','Îlot dans le lotissement','L’îlot '+row.ilot+' n’existe pas dans '+d.name+ref+' · '+many(blocks.size,'îlot(s) enregistré(s)'))
    else if(row.lot&&!own.some(l=>code(l.number)===code(row.lot)))add('danger','Îlot dans le lotissement','Le lot '+row.lot+' n’existe pas dans l’îlot '+(row.ilot||'unique')+' de '+d.name+ref)
    else add('ok','Îlot dans le lotissement','Présent dans l’état des lots de '+d.name+ref+'. Le plan approuvé reste à consulter.')
    if(twin&&RESERVES.includes(twin.usageType))add('danger','Réserve du lotissement','Ce lot est réservé · '+twin.usageType,{lot:twin.id})
  }
  // Terrain dessiné sur une réserve du même stock.
  function reserves(data,row,s,add){
    if(!s?.closed)return
    for(const p of data.ctx.rows('parcelles')){
      if(p.id===row.id)continue;const lot=landGeo.match(data,'parcelles',p);if(!lot||!RESERVES.includes(lot.usageType))continue
      const o=landGeo.shape(p);if(!o?.closed||!landGeo.near(o.box,s.box))continue
      const n=landGeo.overlap(s.pts,o.pts);if(n>Math.max(1,Math.min(area(s.pts),area(o.pts))*.005))add('danger','Réserve du lotissement',lot.usageType+' · '+p.designation+' · '+nf(n,1)+' m² en commun',{sheet:'parcelles',id:p.id})
    }
  }
  function family(ctx,row,s,add){
    const size=r=>{const t=landGeo.shape(r);return t?.closed?area(t.pts):r.levee||r.surface||null},all=ctx.rows('parcelles')
    if(row.mere){
      const m=all.find(p=>p.id===row.mere),t=m&&landGeo.shape(m),link={sheet:'parcelles',id:row.mere};let loop=row.mere===row.id;for(let p=m,n=0;p?.mere&&n<50;n++){if(p.mere===row.id){loop=true;break}p=all.find(x=>x.id===p.mere)}
      if(loop)add('danger','Parcelle mère','Filiation en boucle : une parcelle ne peut pas descendre d’elle-même.',link)
      else if(!m)add('warn','Parcelle mère','Parcelle mère introuvable')
      else if(s?.closed&&t?.closed){const out=area(s.pts)-landGeo.overlap(s.pts,t.pts);add(out>Math.max(1,area(s.pts)*.005)?'danger':'ok',out>Math.max(1,area(s.pts)*.005)?'Dépasse la parcelle mère':'Contenue dans la parcelle mère',m.designation+(out>Math.max(1,area(s.pts)*.005)?' · '+nf(out,1)+' m² en dehors':''),link)}
      else{const a=size(row),b=size(m);add(a&&b&&a>b?'danger':'off',a&&b&&a>b?'Plus grande que la parcelle mère':'Parcelle mère',a&&b&&a>b?nf(a,1)+' m² pour '+nf(b,1)+' m²':m.designation+' · contours des deux parcelles nécessaires pour vérifier les limites',link)}
    }
    const kids=all.filter(p=>p.mere===row.id&&p.id!==row.id);if(!kids.length)return
    const own=size(row),sum=kids.reduce((n,p)=>n+(size(p)||0),0),lost=kids.filter(p=>!size(p)).length
    add(own&&sum>own*1.005+1?'danger':lost||!own?'warn':'ok','Morcellement',many(kids.length,'parcelle(s) issue(s)')+' · '+nf(sum,1)+' m² sur '+(own?nf(own,1)+' m²':'une surface non renseignée')+(lost?' · '+many(lost,'surface(s) manquante(s)'):''))
  }

  const sold=(ctx,id)=>ctx.rows('ventes').find(v=>v.lot===id&&v.etat!=='Désistement')
  function lot(data,row,add){
    if(row.usageType==='Compensation'){
      const v=sold(data.ctx,row.id);if(v)add('danger','Compensation villageoise','Lot en compensation engagé dans la vente '+v.reference,{sheet:'ventes',id:v.id})
      add(row.clientId?'ok':'warn','Attributaire de la compensation',row.clientId?'Attributaire enregistré':'Attributaire à renseigner, avec l’acte de cession coutumière')
    }
    if(RESERVES.includes(row.usageType)&&(['Vendu','Réservé'].includes(row.status)||sold(data.ctx,row.id)))add('danger','Réserve du lotissement',row.usageType+' engagé dans une vente ou une réservation')
  }
  function compensation(data,row,add){
    const list=data.lots.filter(l=>l.developmentId===row.id&&l.status!=='Inactif'),part=list.filter(l=>l.usageType==='Compensation'),ops=data.ctx.rows('operations').filter(o=>o.programme===row.id&&o.village>0),o=ops.at(-1)
    if(!part.length&&!o)return
    const base=list.filter(l=>['Commercialisable','Compensation'].includes(l.usageType||'Commercialisable')).reduce((n,l)=>n+(l.area||0),0),given=part.reduce((n,l)=>n+(l.area||0),0),share=base?given/base*100:0,link=o?{sheet:'operations',id:o.id}:{}
    add(!o?'warn':share+.5<o.village?'danger':share>o.village+2?'warn':'ok','Compensation villageoise',many(part.length,'lot(s)')+' · '+nf(given)+' m², soit '+nf(share,1)+' % de la surface cessible'+(o?' pour '+nf(o.village,1)+' % prévus':'. Saisissez la part du village dans « Bilan d’opération » pour comparer'),link)
    const none=part.filter(l=>!l.clientId);if(none.length)add('warn','Attributaires des compensations',many(none.length,'lot(s) sans attributaire enregistré')+' · '+none.slice(0,5).map(l=>[l.blockCode,l.number].filter(Boolean).join(' / ')).join(', '))
    const bad=part.map(l=>[l,sold(data.ctx,l.id)]).filter(x=>x[1]);if(bad.length)add('danger','Compensation mise en vente',bad.slice(0,5).map(([l,v])=>'Lot '+[l.blockCode,l.number].filter(Boolean).join(' / ')+' dans la vente '+v.reference).join(' · '))
  }
  function extra(data,kind,row,add,twin){
    if(kind==='parcelles'){const s=landGeo.shape(row);nature(data.ctx,row,s,add);ways(data.ctx,row,s,add);plan(data,row,twin,add);reserves(data,row,s,add);family(data.ctx,row,s,add)}
    if(kind==='lots')lot(data,row,add)
    if(kind==='developments')compensation(data,row,add)
  }
  globalThis.landChecks=Object.freeze({extra,rule,cited,around,area,clear:()=>memo.clear()})
})()
