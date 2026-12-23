// Calculs des écrans Preuves de terrain et Direction · visée, prospects, tournée, zones d’activité et offres. Aucun accès à l’écran.
;(()=>{
  const {plain,days,addDays}=landSheets,office=landOffice
  const num=v=>typeof v==='number'&&Number.isFinite(v)?v:0,rad=Math.PI/180
  const fail=m=>{throw Error(m)}

  // --- Visée d’une borne -----------------------------------------------------------------------
  // Distance et azimut vrai sur la sphère : l’écart avec l’ellipsoïde reste sous la précision d’un téléphone.
  function toward(a,b){
    const p=a.lat*rad,q=b.lat*rad,d=(b.lon-a.lon)*rad,h=Math.sin((q-p)/2)**2+Math.cos(p)*Math.cos(q)*Math.sin(d/2)**2
    return {distance:2*6371008.8*Math.asin(Math.min(1,Math.sqrt(h))),bearing:(Math.atan2(Math.sin(d)*Math.cos(q),Math.cos(p)*Math.sin(q)-Math.sin(p)*Math.cos(q)*Math.cos(d))/rad+360)%360}
  }
  // Cap visé par l’appareil photo arrière, téléphone tenu à la main, d’après les trois angles du capteur.
  function heading(alpha,beta,gamma){
    const a=alpha*rad,b=beta*rad,g=gamma*rad,x=-Math.cos(a)*Math.sin(g)-Math.sin(a)*Math.sin(b)*Math.cos(g),y=-Math.sin(a)*Math.sin(g)+Math.cos(a)*Math.sin(b)*Math.cos(g)
    return Math.hypot(x,y)<1e-6?null:(Math.atan2(x,y)/rad+360)%360
  }
  // Place d’un repère sur l’image : −1 à gauche, 0 au centre, 1 à droite.
  function aim(me,target,cap,view=60){
    const t=toward(me,target),turn=((t.bearing-cap)%360+540)%360-180
    return {...t,turn,at:Math.tan(Math.max(-89,Math.min(89,turn))*rad)/Math.tan(view/2*rad),visible:Math.abs(turn)<=view/2}
  }

  // --- Prospects ----------------------------------------------------------------------------------
  const active=a=>!['Satisfaite','Abandonnée'].includes(a.etat)
  // Chaque demande va à la personne la moins chargée ; à charge égale, celle qui connaît la commune passe d’abord.
  function assign(ctx,ids){
    const people=ctx.rows('personnel').filter(p=>p.actif&&(ids?ids.includes(p.id):p.fonction==='Chargé d’affaires'))
    if(!people.length)fail('Aucun chargé d’affaires actif. Choisissez au moins une personne.')
    const all=ctx.rows('attentes').filter(active),load=new Map(people.map(p=>[p.id,all.filter(a=>a.agent===p.id).length]))
    return all.filter(a=>!a.agent).sort((a,b)=>String(a.date||'9999').localeCompare(String(b.date||'9999'))||a.id-b.id).map(a=>{
      const near=p=>!!a.commune&&plain([p.agence,p.competences].filter(Boolean).join(' ')).includes(plain(a.commune))
      const who=people.slice().sort((p,q)=>load.get(p.id)-load.get(q.id)||near(q)-near(p)||p.id-q.id)[0]
      load.set(who.id,load.get(who.id)+1)
      return {id:a.id,demandeur:a.demandeur,commune:a.commune||'',agent:who.id,nom:who.nom,proche:near(who)}
    })
  }
  // Ordre de visite : point le plus proche, puis échanges de tronçons tant que le trajet raccourcit.
  function tour(points,start=null){
    if(points.length>60)fail('60 visites au maximum.')
    const at=start||points[0],left=start?points.slice():points.slice(1),path=[at],d=(a,b)=>toward(a,b).distance
    while(left.length){let k=0;for(let i=1;i<left.length;i++)if(d(path.at(-1),left[i])<d(path.at(-1),left[k]))k=i;path.push(left.splice(k,1)[0])}
    for(let again=true,n=0;again&&n<40;n++){
      again=false
      for(let i=1;i<path.length-1;i++)for(let j=i+1;j<path.length;j++){
        const before=d(path[i-1],path[i])+(path[j+1]?d(path[j],path[j+1]):0),after=d(path[i-1],path[j])+(path[j+1]?d(path[i],path[j+1]):0)
        if(after<before-1e-6){path.splice(i,j-i+1,...path.slice(i,j+1).reverse());again=true}
      }
    }
    return {points:start?path.slice(1):path,length:path.slice(1).reduce((n,p,i)=>n+d(path[i],p),0)}
  }

  // --- Zones d’activité du cabinet ------------------------------------------------------------------
  // Même période de l’année précédente, pour comparer ce qui est comparable.
  function zones(ctx,today){
    const from=today.slice(0,4)+'-01-01',back=d=>{const y=+d.slice(0,4)-1,s=y+d.slice(4);return s.endsWith('-02-29')?y+'-02-28':s},old=[back(from),back(today)],out=new Map()
    const inside=(d,a,b)=>!!d&&d>=a&&d<=b,files=new Map(ctx.rows('dossiers').map(d=>[d.id,d]))
    const zone=c=>{const k=c||'Non précisée';if(!out.has(k))out.set(k,{commune:k,dossiers:0,avant:0,honoraires:0,honorairesAvant:0,demandes:0});return out.get(k)}
    for(const d of ctx.rows('dossiers')){if(inside(d.ouverture,from,today))zone(d.commune).dossiers++;if(inside(d.ouverture,...old))zone(d.commune).avant++}
    for(const f of ctx.rows('factures')){
      if(!['Facture','Avoir'].includes(f.type)||!f.etat||['Brouillon','Annulée'].includes(f.etat))continue
      const v=(f.type==='Avoir'?-1:1)*Math.round(num(f.ht)*(1-num(f.remise)/100)),z=files.get(f.dossier)?.commune
      if(inside(f.date,from,today))zone(z).honoraires+=v;if(inside(f.date,...old))zone(z).honorairesAvant+=v
    }
    for(const a of ctx.rows('attentes'))if(active(a))zone(a.commune).demandes++
    const list=[...out.values()],total=list.reduce((n,z)=>n+Math.max(0,z.honoraires),0)
    return {from,today,old,total,list:list.map(z=>({...z,part:total?Math.max(0,z.honoraires)/total*100:0,tendance:z.avant>=3?Math.round((z.dossiers/z.avant-1)*100):null,
      avis:z.avant>=3&&z.dossiers>=z.avant*1.2||!z.avant&&z.dossiers>=3?'En croissance':z.avant>=3&&z.dossiers<=z.avant*.8?'En recul':z.demandes>=3&&z.demandes>z.dossiers?'Demande à saisir':'Stable'})).sort((a,b)=>b.honoraires-a.honoraires||b.dossiers-a.dossiers||a.commune.localeCompare(b.commune,'fr'))}
  }

  // --- Offre pour un marché -------------------------------------------------------------------------
  const METHODS={
    'Foncier rural':['Prise de contact avec la sous-préfecture, le comité villageois et les populations','Enquête officielle et recensement des droits, en présence des intéressés','Levé des limites reconnues contradictoirement','Établissement des plans et des dossiers','Publicité, traitement des oppositions et remise des livrables'],
    Lotissement:['Reconnaissance du site et recherche des titres et servitudes','Levé topographique et état des lieux','Étude du plan et concertation avec le maître d’ouvrage','Implantation, bornage et contrôle','Dossier technique, plan définitif et plan de récolement'],
    Bornage:['Recherche des titres, plans et bornes existantes','Convocation des riverains','Levé et reconnaissance contradictoire des limites','Pose des bornes et contrôle des écarts','Procès-verbal, plan et fichier numérique'],
    Autre:['Réunion de démarrage et collecte des documents','Reconnaissance et préparation du terrain','Mesures et contrôles','Traitement, dessin et vérification interne','Remise des livrables et réunion de clôture']
  }
  function offer(ctx,{lines,team,gear,weeks,tva,prestation}){
    const tarifs=new Map(ctx.rows('tarifs').map(t=>[t.id,t]))
    const priced=lines.filter(l=>l.tarif).map(l=>{const t=tarifs.get(l.tarif);if(!t)fail('Tarif introuvable.');const r=office.fee(t,l);return {nom:t.prestation,detail:r.lines.map(x=>x[0]+' × '+num(x[1]).toLocaleString('fr-FR')).join(', ')+(r.floor?' · minimum appliqué':''),ht:r.net}})
    if(!priced.length)fail('Choisissez au moins une prestation de votre grille tarifaire.')
    if(!Number.isInteger(weeks)||weeks<1||weeks>260)fail('Durée attendue entre 1 et 260 semaines.')
    if(!(tva>=0&&tva<=100))fail('TVA attendue entre 0 et 100 %.')
    const steps=METHODS[prestation]||METHODS.Autre,base=Math.floor(weeks/steps.length),extra=weeks%steps.length;let at=1
    // Répartition égale : moins de semaines que d’étapes, plusieurs étapes partagent la même semaine.
    const planning=steps.map((s,i)=>{if(weeks<steps.length){const w=Math.floor(i*weeks/steps.length)+1;return {etape:s,debut:w,fin:w}}const n=base+(i<extra?1:0),r={etape:s,debut:at,fin:at+n-1};at+=n;return r})
    const ht=priced.reduce((n,l)=>n+l.ht,0),tax=Math.round(ht*tva/100),done=ctx.rows('dossiers').filter(d=>['Obtenu','Remis'].includes(d.etape)&&d.procedure)
    const refs=[...done.reduce((m,d)=>m.set(d.procedure,[...(m.get(d.procedure)||[]),d]),new Map())].map(([procedure,l])=>({procedure,nombre:l.length,communes:[...new Set(l.map(d=>d.commune).filter(Boolean))].slice(0,6)})).sort((a,b)=>b.nombre-a.nombre)
    return {priced,ht,tax,total:ht+tax,planning,refs,equipe:ctx.rows('personnel').filter(p=>team.includes(p.id)),moyens:ctx.rows('materiel').filter(m=>gear.includes(m.id))}
  }

  // --- Chiffres de la présentation --------------------------------------------------------------------
  function figures(ctx,today){
    const get=(s,k,r)=>ctx.get(s,k,r),year=today.slice(0,4),open=ctx.rows('dossiers').filter(d=>!['Obtenu','Remis','Abandonné'].includes(d.etape)),late=open.filter(d=>get('dossiers','alerte',d)==='En retard').length
    const won=ctx.rows('dossiers').filter(d=>d.obtenu?.startsWith(year)).length,cash=ctx.rows('reglements').filter(r=>r.date?.startsWith(year)).reduce((n,r)=>n+num(r.montant),0)
    const due=ctx.rows('factures').filter(f=>f.type==='Facture'&&!['Brouillon','Annulée'].includes(f.etat||'Brouillon')).reduce((n,f)=>n+Math.max(0,num(get('factures','reste',f))),0),notes=ctx.rows('reclamations').map(r=>r.note10).filter(Number.isFinite)
    const steps=['Constitution','Levé','Dessin','Déposé','En instruction','Complément demandé','Signature'].map(e=>[e,open.filter(d=>(d.etape||'Constitution')===e).length])
    return {open:open.length,late,rate:open.length?late/open.length*100:0,won,cash,due,note:notes.length?notes.reduce((a,b)=>a+b)/notes.length:null,notes:notes.length,steps,
      missions:ctx.rows('missions').filter(m=>m.debut&&m.debut<=addDays(today,7)&&(m.fin||m.debut)>=today&&['Planifiée','En cours',undefined].includes(m.etat)).length,litiges:ctx.rows('parcelles').filter(p=>p.litige==='Oui').length}
  }

  // --- Mentions gravées sur une photo --------------------------------------------------------------------
  function caption({cabinet='',objet='',borne='',at,position}){
    return [[cabinet,objet,borne&&'Borne '+borne].filter(Boolean).join(' · '),[at,position?position.lat.toFixed(6)+', '+position.lon.toFixed(6)+' · ±'+Math.round(position.precision)+' m':'Position non relevée'].join(' · ')]
  }
  globalThis.landStudio=Object.freeze({toward,heading,aim,assign,tour,zones,offer,figures,caption,methods:Object.keys(METHODS),days})
})()
