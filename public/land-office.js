// Calculs du bureau foncier · copropriété, honoraires, partage, valeurs, équipes, synthèses et exports SIG. Aucun accès à l’écran.
;(()=>{
  const {sheets,plain,split,days,addDays,worked,threshold,metres,riskLabel}=landSheets
  const num=v=>typeof v==='number'&&Number.isFinite(v)?v:0
  const has=v=>v!==undefined&&v!==null&&v!==''
  const sum=(list,fn)=>list.reduce((n,x)=>n+num(fn(x)),0)
  const fail=m=>{throw Error(m)}
  const nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d})
  const median=list=>{const v=[...list].sort((a,b)=>a-b),n=v.length;return n?n%2?v[(n-1)/2]:(v[n/2-1]+v[n/2])/2:null}
  // Rang le plus proche : la valeur existe toujours dans la série.
  const rank=(list,p)=>{const v=[...list].sort((a,b)=>a-b);return v.length?v[Math.max(0,Math.ceil(p*v.length)-1)]:null}
  const between=(d,a,b)=>has(d)&&d>=a&&d<=b

  // --- Copropriété ---------------------------------------------------------------
  const lotsOf=(ctx,id)=>(ctx.index('coprolots','copro').get(id)||[]).slice().sort((a,b)=>String(a.numero).localeCompare(String(b.numero),'fr',{numeric:true}))
  // Un appel n’est juste que si tous les tantièmes sont répartis.
  function calls(ctx,id,amount,{nature='Charges courantes',objet,date,echeance}){
    const copro=ctx.rows('copros').find(c=>c.id===id)||fail('Copropriété introuvable.'),lots=lotsOf(ctx,id),base=num(copro.base)||10000,total=sum(lots,l=>l.tantiemes)
    if(!lots.length)fail('Ajoutez d’abord les lots de la copropriété.')
    if(total!==base)fail('Répartissez d’abord les tantièmes : '+nf(total)+' sur '+nf(base)+'.')
    if(!(amount>0))fail('Montant positif attendu.')
    if(!has(objet)||!date||!echeance)fail('Objet, date et échéance requis.')
    if(echeance<date)fail('L’échéance précède la date d’appel.')
    if(lots.some(l=>(ctx.index('appels','lot').get(l.id)||[]).some(a=>plain(a.objet)===plain(objet)&&a.nature===nature)))fail('Un appel « '+objet+' » existe déjà pour cette nature.')
    const parts=split(amount,lots.map(l=>num(l.tantiemes)))
    return lots.map((l,i)=>({objet,lot:l.id,nature,date,echeance,montant:parts[i]})).filter(a=>a.montant>0)
  }

  // --- Honoraires et devises --------------------------------------------------------
  function fee(t,{m2=0,lots=0,bornes=0,km=0,remise=0,tva=0}={}){
    const lines=[['Forfait',1,num(t.forfait)],['Surface (m²)',m2,num(t.m2)],['Surface (ha)',m2/10000,num(t.hectare)],['Lots',lots,num(t.lot)],['Bornes',bornes,num(t.borne)],['Déplacement (km)',km,num(t.km)]].filter(l=>l[1]&&l[2]).map(([n,q,u])=>[n,q,u,Math.round(q*u)])
    const raw=sum(lines,l=>l[3]),gross=Math.max(raw,num(t.minimum)),net=Math.round(gross*(1-remise/100)),tax=Math.round(net*tva/100)
    return {lines,raw,floor:gross>raw,gross,net,tax,total:net+tax}
  }
  // Parité fixe du franc CFA ouest-africain.
  const EURO=655.957
  const toEuro=v=>Math.round(v/EURO*100)/100

  // --- Valeurs --------------------------------------------------------------------
  function dcf({income,growth=0,rate,years,exit=0}){
    if(!(years>=1&&years<=50&&Number.isInteger(years)))fail('Durée de 1 à 50 ans attendue.')
    if(!(rate>-100))fail('Taux d’actualisation invalide.')
    const flows=[]
    let value=0
    for(let y=1;y<=years;y++){
      const flow=income*(1+growth/100)**(y-1)+(y===years?exit:0),now=flow/(1+rate/100)**y
      value+=now
      flows.push({year:y,flow:Math.round(flow),present:Math.round(now)})
    }
    return {flows,value:Math.round(value)}
  }
  // Vétusté linéaire, corrigée par l’entretien et plafonnée.
  const CARE={Bon:.8,Moyen:1,Mauvais:1.25}
  const wear=(age,life,care='Moyen',cap=80)=>life>0?Math.min(cap,Math.round(Math.max(0,age)/life*100*CARE[care]*10)/10):null

  // --- Partage et tirage au sort -----------------------------------------------------
  // Générateur reproductible : la même phrase, la même liste d’héritiers et de lots donnent le même résultat.
  function random(seed){
    let h=2166136261
    for(const c of seed){h^=c.codePointAt(0);h=Math.imul(h,16777619)}
    return ()=>{h=h+0x6D2B79F5|0;let t=Math.imul(h^h>>>15,1|h);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
  }
  function draw(heirs,lots,phrase){
    const names=heirs.map(h=>h.name),refs=lots.map(l=>l.name)
    if(names.length<2)fail('Au moins deux héritiers attendus.')
    if(new Set(names.map(plain)).size!==names.length)fail('Deux héritiers portent le même nom. Distinguez-les.')
    if(!refs.length||new Set(refs.map(plain)).size!==refs.length)fail('Indiquez des lots aux noms distincts.')
    if(heirs.some(h=>!(h.parts>0)))fail('Parts positives attendues.')
    if(String(phrase||'').trim().length<6)fail('Phrase de tirage de 6 caractères au moins.')
    const next=random([phrase.trim(),...names.map(plain).sort(),...refs.map(plain).sort()].join('|')),total=sum(lots,l=>l.value),shares=split(total,heirs.map(h=>h.parts))
    const pool=[...lots].sort((a,b)=>plain(a.name)<plain(b.name)?-1:1)
    for(let i=pool.length-1;i>0;i--){const j=Math.floor(next()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}
    // Chaque lot tiré va à l’héritier à qui il manque le plus. Les égalités se départagent au sort.
    const order=new Map(heirs.map(h=>[h.name,0]));for(const k of [...order.keys()].sort())order.set(k,next())
    const out=heirs.map((h,i)=>({...h,due:shares[i],got:0,lots:[]}))
    for(const lot of pool){
      const to=[...out].sort((a,b)=>(b.due-b.got)-(a.due-a.got)||(a.lots.length/a.parts-b.lots.length/b.parts)||order.get(a.name)-order.get(b.name))[0]
      to.lots.push(lot.name);to.got+=num(lot.value)
    }
    // Soulte positive : somme à recevoir des autres héritiers.
    return {total,order:pool.map(l=>l.name),heirs:out.map(h=>({...h,balance:h.due-h.got}))}
  }

  // --- Délais observés, retards et signaux -------------------------------------------------
  function delays(ctx,{procedure='',commune=''}={}){
    const done=ctx.rows('dossiers').filter(d=>d.depot&&d.obtenu&&d.obtenu>=d.depot&&(!procedure||d.procedure===procedure)),near=commune?done.filter(d=>plain(d.commune)===plain(commune)):done
    // Trop peu de dossiers dans la commune : toutes les communes servent de repère.
    const wide=near.length<3&&!!commune,list=(wide?done:near).map(d=>days(d.depot,d.obtenu))
    return {count:list.length,wide,median:list.length?Math.round(median(list)):null,safe:rank(list,.8),reliable:list.length>=5}
  }
  function bottlenecks(ctx,ym){
    const out=[],add=(tone,title,detail,sheet)=>out.push({tone,title,detail,sheet})
    const draft=ctx.rows('leves').filter(l=>['Validé','Au dessin'].includes(l.etat)).length,cap=threshold(ctx,'dessin')
    if(draft>=cap)add('warn','Levés en attente de dessin',nf(draft)+' levés pour un seuil de '+nf(cap),'leves')
    const open=ctx.rows('dossiers').filter(d=>!['Obtenu','Remis','Abandonné'].includes(d.etape)),late=open.filter(d=>ctx.get('dossiers','alerte',d)==='En retard').length,max=threshold(ctx,'retard')
    if(open.length&&late/open.length*100>max)add('danger','Dossiers en retard',nf(late/open.length*100)+' % des dossiers ouverts, seuil '+nf(max)+' %','dossiers')
    const floor=threshold(ctx,'caisse'),cash=sum(ctx.rows('reglements').filter(r=>r.date?.startsWith(ym)),r=>r.montant)
    if(floor>0&&cash<floor)add('warn','Encaissements du mois',nf(cash)+' FCFA pour un minimum de '+nf(floor)+' FCFA','reglements')
    const checked=ctx.rows('leves').filter(l=>l.etat==='À valider').length
    if(checked>=cap)add('warn','Levés à valider',nf(checked)+' levés attendent le chef de brigade','leves')
    return out
  }
  // Signaux à revoir par la direction. Un signal n’est pas une preuve.
  function signals(ctx){
    const out=[],add=(sheet,row,title,detail)=>out.push({sheet,id:row.id,name:String(row[sheets[sheet].name]??''),title,detail})
    const bills=ctx.rows('factures'),pays=ctx.rows('reglements'),cut=threshold(ctx,'remise')
    for(const p of pays)if(p.montant<0)add('reglements',p,'Règlement annulé',nf(-p.montant)+' FCFA · '+(p.motif||''))
    for(const f of bills)if(num(f.remise)>cut)add('factures',f,'Remise élevée',nf(f.remise,1)+' % pour un seuil de '+nf(cut,1)+' %')
    for(const [sheet,rows] of [['factures',bills],['reglements',pays]]){
      const seen=new Map()
      for(const r of rows){const k=plain(r.reference)+(sheet==='reglements'?'/'+(r.montant<0):'');if(!plain(r.reference))continue;if(seen.has(k))add(sheet,r,'Référence en double','Déjà utilisée à la ligne n° '+seen.get(k));else seen.set(k,r.id)}
    }
    for(const f of bills)if(f.type==='Facture'&&f.etat!=='Annulée'&&ctx.get('factures','reste',f)<0)add('factures',f,'Trop-perçu',nf(-ctx.get('factures','reste',f))+' FCFA au-delà du total')
    for(const e of ctx.rows('depenses'))if(['Validé','Remboursé'].includes(e.etat)&&!e.justificatif)add('depenses',e,'Frais sans justificatif',nf(num(e.montant))+' FCFA')
    const sold=new Map()
    for(const v of ctx.rows('ventes')){if(!v.lot||v.etat==='Désistement')continue;if(sold.has(v.lot))add('ventes',v,'Lot vendu deux fois','Autre vente à la ligne n° '+sold.get(v.lot));else sold.set(v.lot,v.id)}
    return out
  }

  // --- Équipe ----------------------------------------------------------------------
  function productivity(ctx,from,to){
    return ctx.rows('personnel').filter(p=>p.actif||ctx.index('missions','chef').has(p.id)).map(p=>{
      const mine=(sheet,key)=>(ctx.index(sheet,key).get(p.id)||[]),time=mine('temps','personne').filter(t=>between(t.date,from,to)),hours=sum(time,t=>t.heures),redo=sum(time.filter(t=>t.tache==='Retouche'),t=>t.heures)
      return {row:p,surveys:mine('leves','chef').filter(l=>between(l.date,from,to)&&l.etat!=='Prévu').length,plans:mine('plans','auteur').filter(x=>between(x.date,from,to)&&['Validé','Remplacé'].includes(x.etat)).length,
        files:mine('dossiers','agent').filter(d=>between(d.obtenu,from,to)).length,hours,billable:sum(time.filter(t=>t.facturable),t=>t.heures),redo:hours?Math.round(redo/hours*100):null}
    }).sort((a,b)=>b.surveys+b.plans+b.files-(a.surveys+a.plans+a.files)||String(a.row.nom).localeCompare(String(b.row.nom),'fr'))
  }
  // Variables d’un mois · les absences comptent les jours du mois couverts et validés.
  function payroll(ctx,ym){
    const from=ym+'-01',next=landSheets.addMonths(from,1),to=addDays(next,-1)
    return ctx.rows('personnel').filter(p=>p.actif).map(p=>{
      const presence=(ctx.index('pointages','personne').get(p.id)||[]).filter(x=>between(x.date,from,to)),off=new Set()
      for(const a of ctx.index('absences','personne').get(p.id)||[]){
        if(a.etat!=='Validée'||a.nature==='Formation'||!a.debut)continue
        for(let d=a.debut>from?a.debut:from,end=(a.fin||a.debut)<to?a.fin||a.debut:to;d<=end;d=addDays(d,1))off.add(d)
      }
      const lines=(ctx.index('variables','personne').get(p.id)||[]).filter(v=>v.mois?.startsWith(ym)&&['Validé','Transmis'].includes(v.etat)),of=(...n)=>sum(lines.filter(v=>n.includes(v.nature)),v=>ctx.get('variables','montant',v))
      return {row:p,days:new Set(presence.map(x=>x.date)).size,hours:Math.round(sum(presence,worked)*10)/10,off:off.size,bonus:of('Prime de mission','Prime de terrain'),extra:of('Heures supplémentaires'),daily:of('Journée de journalier'),held:of('Avance sur salaire','Retenue')}
    }).map(r=>({...r,net:r.bonus+r.extra+r.daily+r.held}))
  }
  function weekly(ctx,from,to,money=true){
    const on=(sheet,key,more=()=>true)=>ctx.rows(sheet).filter(r=>between(r[key],from,to)&&more(r)).length
    const out=[['Missions commencées',on('missions','debut',m=>['En cours','Terminée'].includes(m.etat))],['Levés réalisés',on('leves','date',l=>l.etat!=='Prévu')],['Plans validés',on('plans','date',p=>['Validé','Remplacé'].includes(p.etat))],['Dossiers ouverts',on('dossiers','ouverture')],['Dossiers déposés',on('dossiers','depot')],['Dossiers obtenus',on('dossiers','obtenu')],['Litiges signalés',on('oppositions','date')],['Réclamations reçues',on('reclamations','date')]]
    if(money)out.push(['Ventes signées',on('ventes','date',v=>v.etat!=='Désistement')],['Encaissements (FCFA)',sum(ctx.rows('reglements').filter(r=>between(r.date,from,to)),r=>r.montant)],['Frais engagés (FCFA)',sum(ctx.rows('depenses').filter(r=>between(r.date,from,to)&&r.etat!=='Refusé'),r=>r.montant)])
    return out
  }

  // --- Résumé d’un terrain ou d’un dossier ------------------------------------------------
  function digest(ctx,sheet,id,can=()=>true){
    const row=ctx.rows(sheet).find(r=>r.id===id)
    if(!row)return null
    const keys={parcelles:'parcelle',dossiers:'dossier'},events=[]
    const push=(key,r)=>{const def=sheets[key];for(const c of def.inputs)if(c.type==='date'&&has(r[c.key])&&!['Expire le','Échéance','À refaire le'].includes(c.label))events.push({date:r[c.key],sheet:key,id:r.id,title:String(r[def.name]).slice(0,120),what:c.label,state:def.stage&&r[def.stage]||''})}
    push(sheet,row)
    for(const [key,def] of Object.entries(sheets)){if(key===sheet||!can(key)||!def.inputs.some(c=>c.key===keys[sheet]&&c.ref===sheet))continue;for(const r of ctx.index(key,keys[sheet]).get(id)||[])push(key,r)}
    events.sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id)
    const disputes=(ctx.index('oppositions','parcelle').get(sheet==='parcelles'?id:row.parcelle)||[]),open=disputes.filter(o=>o.etat!=='Levée'),lines=[]
    if(sheet==='parcelles'){const r=ctx.risk(row);lines.push('Niveau « '+riskLabel(r)+' » ('+r.score+'/100)'+(r.flags.length?' : '+r.flags.slice(0,3).join(' ; '):'')+'.')}
    else {lines.push([row.procedure||'Procédure à préciser',row.etape?'étape « '+row.etape+' »':'étape à préciser',ctx.get('dossiers','alerte',row)==='En retard'?'délai dépassé':''].filter(Boolean).join(', ')+'.');const miss=ctx.get('dossiers','manquantes',row);if(miss)lines.push('Pièces à réunir : '+miss+'.')}
    lines.push(open.length?nf(open.length)+(open.length>1?' litiges ouverts':' litige ouvert')+' : '+open.map(o=>(o.nature||o.objet)+(o.date?' signalé le '+o.date.split('-').reverse().join('/'):'')).join(' ; ')+'.':disputes.length?'Tous les litiges connus sont levés.':'Aucun litige enregistré.')
    if(events.length)lines.push(nf(events.length)+(events.length>1?' faits datés':' fait daté')+', du '+events[0].date.split('-').reverse().join('/')+' au '+events.at(-1).date.split('-').reverse().join('/')+'.')
    return {row,lines,events}
  }

  // --- Recherche en phrases simples --------------------------------------------------------
  const AMOUNT={MILLION:1e6,MILLIONS:1e6,MILLIARD:1e9,MILLIARDS:1e9,MILLE:1e3}
  function ask(ctx,text){
    const q=' '+String(text||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/(\d)[\s\u00a0\u202f](?=\d{3}(?!\d))/g,'$1').replace(/(\d),(\d)/g,'$1.$2').replace(/M²/g,'M2').replace(/[^A-Z0-9.]+/g,' ')+' ',tests=[],read=[]
    const add=(label,fn)=>{read.push(label);tests.push(fn)}
    const area=r=>r.levee??r.surface
    for(const [re,name] of [[/ LITIGIEU(X|SE|SES) | LITIGES? /,'Litigieux'],[/ SECURISEE?S? /,'Sécurisé'],[/ RISQUE ELEVE | RISQUEE?S? /,'Risque élevé'],[/ A VERIFIER /,'À vérifier']])if(re.test(q))add(name,r=>riskLabel(ctx.risk(r))===name)
    if(/ SANS TITRE | SANS ACD /.test(q))/ SANS ACD /.test(q)?add('sans ACD',r=>r.titre!=='ACD'):add('sans titre',r=>!r.titre||r.titre==='Aucun')
    else for(const t of ['ACD','Titre foncier','CPF','Lettre d’attribution','Attestation villageoise','Certificat foncier'])if(q.includes(' '+plain(t)+' '))add(t,r=>r.titre===t)
    const N='(\\d+(?:\\.\\d+)?)',less='(?:MOINS DE|INFERIEURE?S? A|MAXIMUM|MAX|AU PLUS|JUSQU A|SOUS)',more='(?:PLUS DE|SUPERIEURE?S? A|MINIMUM|MIN|AU MOINS|A PARTIR DE)'
    const unit='(?: (MILLIONS?|MILLIARDS?|MILLE))?(?: DE)?(?: (M2|HA|HECTARES?|METRES CARRES|FCFA|XOF|F))?'
    const apply=(op,v,mult,u)=>{
      const value=Number(v)*(AMOUNT[mult]||1),land=!mult&&(!u||/^(M2|HA|HECT|METRES)/.test(u))
      if(land){const m=/^(HA|HECT)/.test(u||'')?value*10000:value;add((op==='>'?'plus de ':'moins de ')+nf(m)+' m²',r=>has(area(r))&&(op==='>'?area(r)>m:area(r)<m))}
      else add((op==='>'?'plus de ':'moins de ')+nf(value)+' FCFA',r=>has(r.prix)&&(op==='>'?r.prix>value:r.prix<value))
    }
    let rest=q
    rest=rest.replace(RegExp(' ENTRE '+N+' ET '+N+unit+' ','g'),(_,a,b,m,u)=>{apply('>',Number(a)-1e-9,m,u);apply('<',Number(b)+1e-9,m,u);return ' '})
    rest=rest.replace(RegExp(' '+more+' '+N+unit+' ','g'),(_,v,m,u)=>{apply('>',v,m,u);return ' '})
    rest=rest.replace(RegExp(' '+less+' '+N+unit+' ','g'),(_,v,m,u)=>{apply('<',v,m,u);return ' '})
    for(const key of ['commune','lotissement','quartier']){
      const names=[...new Set(ctx.rows('parcelles').map(r=>r[key]).filter(has))].filter(n=>plain(n)&&q.includes(' '+plain(n)+' ')).filter((n,i,all)=>all.findIndex(x=>plain(x)===plain(n))===i)
      if(names.length)add(names.join(' ou '),r=>names.some(n=>plain(n)===plain(r[key])))
    }
    for(const [key,name] of [['lot','lot'],['ilot','îlot']]){const m=RegExp(' '+plain(name)+' ([A-Z]?\\d+[A-Z]?) ').exec(q);if(m)add(name+' '+m[1],r=>has(r[key])&&plain(r[key])===plain(m[1]))}
    return {read,rows:tests.length?ctx.rows('parcelles').filter(r=>tests.every(t=>t(r))):[]}
  }

  // --- Textes de présentation ---------------------------------------------------------------
  // Seuls des faits enregistrés sont repris. L’absence de titre n’est jamais tue.
  function pitch({name,area,price,commune,quartier,titre,near=[],agency},lang='fr'){
    const n=(v,l)=>Number(v).toLocaleString(l,{maximumFractionDigits:0})
    if(lang==='en')return [name+(commune?' – '+[quartier,commune].filter(Boolean).join(', '):''),area?'Plot area: '+n(area,'en-GB')+' m².':'',price?'Asking price: XOF '+n(price,'en-GB')+' (about EUR '+n(price/EURO,'en-GB')+').':'Price on request.',near.length?'Nearby: '+near.map(x=>x.name+' ('+n(x.distance,'en-GB')+' m in a straight line)').join(', ')+'.':'',titre&&titre!=='Aucun'?'Title on file: '+titre+'. To be confirmed with the land registry before any payment.':'Title: not provided yet.',agency?'Contact: '+agency:''].filter(Boolean).join('\n')
    return [name+(commune?' – '+[quartier,commune].filter(Boolean).join(', '):''),area?'Terrain de '+n(area,'fr-FR')+' m².':'',price?'Prix demandé : '+n(price,'fr-FR')+' FCFA (environ '+n(price/EURO,'fr-FR')+' EUR).':'Prix sur demande.',near.length?'À proximité : '+near.map(x=>x.name+' ('+n(x.distance,'fr-FR')+' m à vol d’oiseau)').join(', ')+'.':'',titre&&titre!=='Aucun'?'Titre enregistré : '+titre+'. À confirmer auprès de la Conservation foncière avant tout versement.':'Titre : non communiqué à ce jour.',agency?'Contact : '+agency:''].filter(Boolean).join('\n')
  }

  // --- Export sans donnée personnelle ----------------------------------------------------------
  // Position arrondie au centième de degré, soit environ un kilomètre.
  function anonymous(ctx){
    const band=v=>!has(v)?'':v<300?'Moins de 300':v<500?'300 à 499':v<1000?'500 à 999':v<5000?'1 000 à 4 999':'5 000 et plus'
    return [['N°','Commune','Surface (m²)','Titre','Contrôle','Risque','Prix au m² arrondi','Latitude approchée','Longitude approchée'],
      ...ctx.rows('parcelles').map((r,i)=>{const m2=ctx.get('parcelles','prixm2',r);return [i+1,r.commune||'',band(r.levee??r.surface),r.titre||'',r.controle||'',riskLabel(ctx.risk(r)),m2?Math.round(m2/1000)*1000:'',has(r.lat)?Math.round(r.lat*100)/100:'',has(r.lon)?Math.round(r.lon*100)/100:'']})]
  }

  // --- Shapefile (polygones) et KMZ -------------------------------------------------------------
  // Anneaux en coordonnées projetées, dans le sens horaire exigé par le format.
  function shapefile(plots,zone=30){
    const list=plots.filter(p=>p.ring?.length>2)
    if(!list.length)fail('Aucun contour à exporter.')
    const rings=list.map(p=>{const r=p.ring.map(q=>[q[0],q[1]]),a=r.reduce((n,q,i)=>{const w=r[(i+1)%r.length];return n+q[0]*w[1]-w[0]*q[1]},0);if(a>0)r.reverse();return [...r,r[0]]})
    const box=pts=>[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))],all=box(rings.flat())
    const sizes=rings.map(r=>48+16*r.length),shp=new DataView(new ArrayBuffer(100+sizes.reduce((n,s)=>n+8+s,0))),shx=new DataView(new ArrayBuffer(100+8*rings.length))
    for(const v of [shp,shx]){v.setInt32(0,9994);v.setInt32(24,v.byteLength/2);v.setInt32(28,1000,true);v.setInt32(32,5,true);all.forEach((n,i)=>v.setFloat64(36+8*i,n,true))}
    let at=100
    rings.forEach((r,i)=>{
      shx.setInt32(100+8*i,at/2);shx.setInt32(104+8*i,sizes[i]/2)
      shp.setInt32(at,i+1);shp.setInt32(at+4,sizes[i]/2);at+=8
      shp.setInt32(at,5,true);box(r).forEach((n,k)=>shp.setFloat64(at+4+8*k,n,true));shp.setInt32(at+36,1,true);shp.setInt32(at+40,r.length,true);shp.setInt32(at+44,0,true)
      r.forEach((p,k)=>{shp.setFloat64(at+48+16*k,p[0],true);shp.setFloat64(at+56+16*k,p[1],true)});at+=sizes[i]
    })
    // Table dBase · textes en UTF-8, déclarés par le fichier .cpg.
    const enc=new TextEncoder(),fields=[['NOM',80,'C'],['COMMUNE',40,'C'],['TITRE',40,'C'],['SURFACE',14,'N']],width=1+fields.reduce((n,f)=>n+f[1],0),head=32+32*fields.length+1,dbf=new Uint8Array(head+width*list.length+1).fill(32),dv=new DataView(dbf.buffer)
    dbf.fill(0,0,head);dbf[0]=3;const d=new Date();dbf[1]=d.getFullYear()-1900;dbf[2]=d.getMonth()+1;dbf[3]=d.getDate();dv.setUint32(4,list.length,true);dv.setUint16(8,head,true);dv.setUint16(10,width,true)
    fields.forEach(([n,w,t],i)=>{dbf.set(enc.encode(n),32+32*i);dbf[43+32*i]=t.charCodeAt(0);dbf[48+32*i]=w;if(t==='N')dbf[49+32*i]=2})
    dbf[head-1]=13
    list.forEach((p,i)=>{let pos=head+width*i+1;for(const [n,w,t] of fields){let b=t==='N'?enc.encode((has(p[n.toLowerCase()])?Number(p[n.toLowerCase()]).toFixed(2):'').padStart(w).slice(-w)):enc.encode(String(p[n.toLowerCase()]??''));if(b.length>w){let cut=w;while((b[cut]&192)===128)cut--;b=b.slice(0,cut)}dbf.set(b,pos);pos+=w}})
    dbf[dbf.length-1]=26
    const prj='PROJCS["WGS_1984_UTM_Zone_'+zone+'N",GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",0.0],PARAMETER["Central_Meridian",'+(zone*6-183)+'.0],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0.0],UNIT["Meter",1.0]]'
    return {'terrains.shp':new Uint8Array(shp.buffer),'terrains.shx':new Uint8Array(shx.buffer),'terrains.dbf':dbf,'terrains.prj':enc.encode(prj),'terrains.cpg':enc.encode('UTF-8')}
  }

  // --- Équipements ------------------------------------------------------------------------------
  const SLOTS=['chef','operateur','portemire','chauffeur','renfort']
  const gear=(ctx,id)=>{const list=(ctx.index('mouvements','materiel').get(id)||[]).filter(m=>m.date&&m.nature!=='Inventaire').sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id);return list.at(-1)||null}
  const inventory=(ctx,since)=>ctx.rows('materiel').filter(m=>!['Perdu'].includes(m.etat)).map(m=>({row:m,seen:(ctx.index('mouvements','materiel').get(m.id)||[]).filter(x=>x.nature==='Inventaire'&&x.date>=since).sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id).at(-1)||null}))
  // Compétence citée, disponibilité ces jours-là, puis charge la plus faible.
  const crewOf=m=>[...new Set(SLOTS.map(k=>m[k]).filter(Boolean))]
  // Missions touchées par une absence validée, avec les remplaçants libres les plus adaptés.
  function gaps(ctx,today){
    const out=[]
    for(const m of ctx.rows('missions'))if(m.debut&&(m.fin||m.debut)>=today&&!['Annulée','Terminée'].includes(m.etat))for(const slot of SLOTS){
      const off=m[slot]&&(ctx.index('absences','personne').get(m[slot])||[]).find(a=>a.etat==='Validée'&&a.debut&&a.debut<=(m.fin||m.debut)&&(a.fin||a.debut)>=m.debut);if(!off)continue
      const gone=ctx.rows('personnel').find(p=>p.id===m[slot]),plot=ctx.rows('parcelles').find(p=>p.id===m.parcelle)
      const list=crew(ctx,{debut:m.debut,fin:m.fin,skill:gone?.competences||'',plot}).filter(r=>r.free&&!r.expired&&!crewOf(m).includes(r.row.id)).sort((a,b)=>(b.row.id===off.remplacant)-(a.row.id===off.remplacant)||(b.row.fonction===gone?.fonction)-(a.row.fonction===gone?.fonction))
      out.push({mission:m,slot,gone,off,list:list.slice(0,3)})
    }
    return out
  }
  // Organigramme : chaque personne active sous son responsable ; une boucle est coupée et signalée.
  function chart(ctx){
    const people=ctx.rows('personnel').filter(p=>p.actif),ids=new Set(people.map(p=>p.id)),out=[],seen=new Set()
    const walk=(p,depth)=>{if(seen.has(p.id))return;seen.add(p.id);out.push({row:p,depth});for(const c of people.filter(x=>x.responsable===p.id&&x.id!==p.id))walk(c,depth+1)}
    for(const p of people.filter(p=>!p.responsable||p.responsable===p.id||!ids.has(p.responsable)))walk(p,0)
    const loops=people.filter(p=>!seen.has(p.id));for(const p of loops)walk(p,0)
    return {rows:out,loops}
  }
  // Remboursement d’un prêt en mensualités entières ; la dernière porte l’arrondi.
  function repay(loan,months,first){
    if(!Number.isInteger(months)||months<1||months>60)throw Error('Durée de 1 à 60 mois.')
    const total=loan.unitaire||0,part=Math.floor(total/months);if(part<1)throw Error('Montant du prêt trop faible pour cette durée.')
    return Array.from({length:months},(_,i)=>({objet:('Remboursement '+(i+1)+' sur '+months+' · '+loan.objet).slice(0,200),personne:loan.personne,nature:'Retenue',mois:landSheets.addMonths(first+'-01',i),unitaire:i===months-1?total-part*(months-1):part,pret:loan.id,etat:'À valider'}))
  }
  function crew(ctx,{debut,fin,skill='',plot=null}){
    const end=fin&&fin>=debut?fin:debut,words=plain(skill).split(' ').filter(w=>w.length>2)
    return ctx.rows('personnel').filter(p=>p.actif).map(p=>{
      const busy=ctx.rows('missions').some(m=>crewOf(m).includes(p.id)&&m.debut&&!['Annulée','Terminée'].includes(m.etat)&&m.debut<=end&&(m.fin||m.debut)>=debut)
      const away=(ctx.index('absences','personne').get(p.id)||[]).some(a=>a.etat==='Validée'&&a.debut&&a.debut<=end&&(a.fin||a.debut)>=debut),text=plain(p.competences)
      return {row:p,free:!busy&&!away,why:away?'Absence':busy?'Déjà en mission':'',fit:words.filter(w=>text.includes(w)).length,load:ctx.get('personnel','missions',p),km:[plot?.lat,plot?.lon,p.lat,p.lon].every(Number.isFinite)?Math.round(metres([p.lat,p.lon],[plot.lat,plot.lon])/100)/10:null,expired:!!p.habilitation&&p.habilitation<end}
    }).sort((a,b)=>b.free-a.free||a.expired-b.expired||b.fit-a.fit||(a.km??1e9)-(b.km??1e9)||a.load-b.load||String(a.row.nom).localeCompare(String(b.row.nom),'fr'))
  }

  globalThis.landOffice=Object.freeze({lotsOf,calls,fee,EURO,toEuro,dcf,wear,draw,delays,bottlenecks,signals,productivity,payroll,weekly,digest,ask,pitch,anonymous,shapefile,gear,inventory,crew,crewOf,gaps,chart,repay,metres,median,rank})
})()
