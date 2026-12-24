// Actes et procédures · modèles de procès-verbaux, courriers, délais, partages, honoraires et rapports. Aucun accès à l’écran.
;(()=>{
  const {plain,days,addDays,sheets,partiesOf,criteria,riskLabel}=landSheets
  const num=v=>typeof v==='number'&&Number.isFinite(v)?v:0,has=v=>v!==undefined&&v!==null&&v!==''
  const fail=m=>{throw Error(m)}
  const nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d})
  const date=d=>d?d.split('-').reverse().join('/'):''
  const median=list=>{const v=[...list].sort((a,b)=>a-b),n=v.length;return n?n%2?v[(n-1)/2]:(v[n/2-1]+v[n/2])/2:null}

  // --- Modèles de procès-verbaux · libellé|type|aide, étoile pour un champ obligatoire --------------------
  const YES='Oui,Non,À vérifier'
  const MODELS={
    'Bornage contradictoire':{who:['Propriétaire','Riverain','Témoin','Géomètre-expert','Autorité villageoise','Représentant de l’administration'],ask:['Demandeur du bornage*','Titre et pièces examinés*|long','Limite nord et riverain*','Limite est et riverain*','Limite sud et riverain*','Limite ouest et riverain*','Bornes posées ou retrouvées*|long|Une borne par ligne : numéro ; X ; Y ; nature ; état','Méthode et instrument','Surface mesurée (m²)','Écart avec le titre','Observations des parties|long','Résultat*|pick:Limites reconnues par toutes les parties,Limites reconnues avec réserves,Désaccord sur une limite','Réserves et suites|long']},
    'Commission de bornage':{who:['Président de la commission','Membre','Géomètre-expert','Propriétaire','Riverain','Représentant de l’administration'],ask:['Demande ou décision à l’origine*','Périmètre examiné*|long','Points examinés|long','Observations des membres|long','Résultat*|pick:Limites reconnues,Limites reconnues avec réserves,Limites contestées,Réunion reportée','Réserves|long','Suites décidées|long','Prochaine réunion|date']},
    'Palabre villageoise':{who:['Chef de village','Chef de terre','Notable','Représentant de famille','Représentante des femmes','Témoin','Demandeur'],ask:['Village*','Sous-préfecture','Objet de la palabre*|long','Déroulement|long','Déclarations des notables*|long','Droits reconnus et bénéficiaires*|long','Décision*|pick:Accord,Accord avec réserves,Pas d’accord,Palabre reportée','Oppositions exprimées|long','Contreparties convenues|long']},
    'Ouverture d’enquête':{who:['Commissaire-enquêteur','Autorité','Demandeur','Représentant du comité','Témoin'],ask:['Décision d’ouverture*','Objet de l’enquête*|long','Dossier mis à disposition*|long','Registre ouvert, nombre de pages','Lieu et horaires de consultation*','Affichage et annonces faits*|long','Clôture prévue le|date']},
    'Clôture d’enquête':{who:['Commissaire-enquêteur','Autorité','Demandeur','Représentant du comité','Témoin'],ask:['Décision d’ouverture*','Période réelle de l’enquête*','Nombre d’observations reçues*','Oppositions reçues*|long','Réponses apportées|long','État du registre*|pick:Clos et paraphé,Clos avec réserves','Avis ou conclusion|long']},
    'Constat d’existence continue et paisible':{who:['Demandeur','Commissaire-enquêteur','Opérateur technique','Riverain','Chef de village','Témoin'],ask:['Personne ou groupe qui exerce les droits*','Origine des droits*|pick:Première occupation,Héritage,Don,Achat,Autre','Depuis quand*','Preuves vues sur place*|long|Cultures, limites, habitations, tombes, plantations…','Mise en valeur constatée*|long','Exercice continu*|pick:'+YES,'Exercice paisible*|pick:'+YES,'Interruption ou contestation connue|long','Droits d’autres personnes|long','Déclarations des riverains*|long','Conclusion du constat*|pick:Droits constatés,Droits constatés en partie,Droits non constatés']},
    'Fiche socio-foncière':{who:['Personne interrogée','Enquêteur','Témoin'],ask:['Village et campement*','Mode d’accès à la terre*|pick:Première occupation,Héritage,Don,Achat,Location,Métayage,Prêt,Planter-partager','Type de droits*|pick:Propriété coutumière individuelle,Propriété coutumière familiale,Droit d’usage,Contrat agraire','Surface déclarée (ha)','Cultures et usages*|long','Personnes qui exploitent|long','Droits des femmes|long','Droits des jeunes et des migrants|long','Infrastructures et accès|long','Conflits connus|long','Documents présentés|long','Attentes de la personne|long']},
    'Remise du lot':{who:['Acquéreur','Représentant du vendeur','Géomètre-expert','Témoin'],ask:['Lot et lotissement*','Acte ou contrat*','Bornes montrées sur place*|long','Surface montrée (m²)','Accès et réseaux constatés|long','Clés ou accès remis','Documents remis*|long','État du terrain*|pick:Libre et conforme,Libre avec réserves,Occupé','Réserves de l’acquéreur|long']},
    'Constat de mise en valeur':{who:['Concessionnaire','Représentant de l’administration','Géomètre-expert','Témoin'],ask:['Acte et obligation contrôlés*|long','Travaux constatés*|long','Avancement constaté (%)','Obligation remplie*|pick:Oui,En partie,Non','Réserves et délai demandé|long']}
  }
  const fields=model=>(MODELS[model]||fail('Modèle inconnu.')).ask.map(spec=>{const [label,type='text',hint='']=spec.split('|'),[kind,options]=[type.split(':')[0],type.split(':')[1]];return {label:label.replace('*',''),required:label.endsWith('*'),type:kind,options:options?options.split(','):null,hint}})
  // Texte lisible dans le registre : « Libellé : valeur », les lignes suivantes d’une valeur sont décalées.
  const writeContent=(model,values)=>fields(model).filter(f=>has(String(values[f.label]??'').trim())).map(f=>f.label+' : '+(f.type==='date'?date(values[f.label])||values[f.label]:String(values[f.label])).trim().replace(/\r\n?/g,'\n').split('\n').join('\n  ')).join('\n')
  function readContent(model,text){
    const out={},known=new Map(fields(model).map(f=>[f.label,f]));let key=null
    for(const line of String(text||'').split('\n')){
      const at=line.indexOf(' : '),label=at>0?line.slice(0,at):''
      if(!line.startsWith('  ')&&known.has(label)){key=label;out[key]=line.slice(at+3)}else if(key)out[key]+='\n'+line.replace(/^ {2}/,'')
    }
    for(const f of known.values())if(f.type==='date'&&/^\d\d\/\d\d\/\d{4}$/.test(out[f.label]||''))out[f.label]=out[f.label].split('/').reverse().join('-')
    return out
  }
  const gaps=(model,values)=>fields(model).filter(f=>f.required&&!String(values[f.label]??'').trim()).map(f=>f.label)
  const REPORTS={'Bornage contradictoire':'Procès-verbal de bornage contradictoire','Commission de bornage':'Procès-verbal de la commission de bornage contradictoire','Palabre villageoise':'Procès-verbal de palabre','Ouverture d’enquête':'Procès-verbal d’ouverture d’enquête','Clôture d’enquête':'Procès-verbal de clôture d’enquête','Constat d’existence continue et paisible':'Constat d’existence continue et paisible de droits coutumiers','Fiche socio-foncière':'Fiche d’enquête socio-foncière','Remise du lot':'Procès-verbal de remise du lot','Constat de mise en valeur':'Constat de mise en valeur'}
  // Reprend ce que les registres savent déjà. Rien n’est déduit.
  function prefill(ctx,model,{parcelle,rural,dossier}={}){
    const p=ctx.rows('parcelles').find(x=>x.id===parcelle),r=ctx.rows('ruraux').find(x=>x.id===rural),d=ctx.rows('dossiers').find(x=>x.id===dossier),out={},know=new Set(fields(model).map(f=>f.label)),set=(k,v)=>{if(know.has(k)&&has(v))out[k]=typeof v==='number'?String(v).replace('.',','):String(v)}
    if(p){set('Titre et pièces examinés',[p.titre,p.numero].filter(Boolean).join(' n° '));set('Surface mesurée (m²)',p.levee);set('Surface montrée (m²)',p.levee??p.surface)
      if(p.contour)set('Bornes posées ou retrouvées',String(p.contour).trim())
      if(has(p.levee)&&p.surface)set('Écart avec le titre',nf(p.levee-p.surface,2)+' m² ('+nf((p.levee-p.surface)/p.surface*100,2)+' %)')}
    if(r){set('Village',r.village);set('Village et campement',r.village);set('Sous-préfecture',r.sousprefecture);set('Surface déclarée (ha)',r.surface)
      const crops=(ctx.index('cultures','rural').get(r.id)||[]).map(c=>[c.culture,c.surface&&nf(c.surface,2)+' ha',c.exploitant].filter(Boolean).join(', ')).join('\n');set('Cultures et usages',crops);set('Mise en valeur constatée',crops)
      if(model==='Clôture d’enquête'&&r.publicite)set('Période réelle de l’enquête','Du '+date(r.enquete||r.publicite)+' au '+date(ctx.today))
      const against=(ctx.index('oppositions','rural').get(r.id)||[]);if(against.length)for(const k of ['Oppositions reçues','Conflits connus','Interruption ou contestation connue'])set(k,against.map(o=>[o.objet,o.auteur,o.date&&date(o.date),o.etat].filter(Boolean).join(', ')).join('\n'))}
    if(d)set('Demande ou décision à l’origine',[d.procedure,d.objet,d.recepisse&&'récépissé '+d.recepisse].filter(Boolean).join(', '))
    const people=r?(ctx.index('ayants','rural').get(r.id)||[]).map(a=>({nom:a.nom,qualite:MODELS[model].who.find(q=>plain(q)===plain(a.qualite))||a.qualite||'',presence:'Convoqué'})):[]
    return {values:out,people,terrain:p?[p.designation,p.lot&&'lot '+p.lot,p.ilot&&'îlot '+p.ilot,p.lotissement,p.commune].filter(Boolean).join(', '):r?[r.reference,r.village,r.sousprefecture].filter(Boolean).join(', '):''}
  }

  // --- Tracé d’une signature ------------------------------------------------------------------------------
  // Points de 0 à 999 en largeur, 0 à 333 en hauteur. La finesse baisse jusqu’à tenir dans une cellule.
  function pack(strokes,max=7600){
    for(let gap=3;gap<400;gap*=1.3){
      const out=strokes.map(s=>{const keep=[];for(const [x,y] of s){const p=[Math.max(0,Math.min(999,Math.round(x))),Math.max(0,Math.min(333,Math.round(y)))],q=keep.at(-1);if(!q||Math.hypot(p[0]-q[0],p[1]-q[1])>=gap)keep.push(p)}return keep}).filter(s=>s.length).map(s=>s.map(p=>p.join(',')).join(' ')).join(';')
      if(out.length<=max)return out
    }
    fail('Tracé trop long. Effacez puis signez plus simplement.')
  }
  const unpack=text=>landSheets.strokesOk(text)?text.split(';').map(s=>s.split(' ').map(p=>p.split(',').map(Number))):[]
  const inked=strokes=>strokes.reduce((n,s)=>n+s.slice(1).reduce((m,p,i)=>m+Math.hypot(p[0]-s[i][0],p[1]-s[i][1]),0),0)
  const drawing=text=>`<svg viewBox="0 0 1000 334" role="img" aria-label="Signature" style="width:100%;max-width:62mm;height:auto">${unpack(text).map(s=>`<path d="M${s.map(p=>p.join(' ')).join('L')}${s.length<2?'l1 1':''}" fill="none" stroke="#12263f" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}</svg>`

  // --- Courriers ------------------------------------------------------------------------------------------
  const LETTERS=[
    {titre:'Relance du service',usage:'Relance du service',objet:'Suivi du dossier {recepisse}',texte:'Madame, Monsieur,\n\nLe dossier « {dossier} » ({procedure}) a été déposé auprès de vos services le {depot}, sous le récépissé {recepisse}, au nom de {client}.\n\nNous vous prions de bien vouloir nous indiquer son état d’avancement et, le cas échéant, les pièces ou corrections attendues.\n\nVeuillez agréer, Madame, Monsieur, l’expression de nos salutations distinguées.'},
    {titre:'Demande d’état foncier',usage:'Demande d’état foncier',objet:'Demande d’état foncier · {titre}',texte:'Madame, Monsieur le Conservateur,\n\nPour le compte de {client}, nous sollicitons la délivrance d’un état foncier portant sur le terrain suivant : {parcelle}, commune de {commune}, titre {titre}.\n\nNous vous prions de préciser les inscriptions, charges et oppositions éventuelles, et de nous indiquer les frais à régler.\n\nVeuillez agréer, Madame, Monsieur le Conservateur, l’expression de notre considération distinguée.'},
    {titre:'Demande d’audience',usage:'Demande d’audience',objet:'Demande d’audience · dossier {recepisse}',texte:'Madame, Monsieur,\n\nNous avons l’honneur de solliciter une audience au sujet du dossier « {dossier} » ({procedure}), déposé le {depot} sous le récépissé {recepisse}.\n\nCette rencontre nous permettrait de présenter la situation du terrain et de répondre à vos questions. Nous nous tenons à votre disposition aux date et heure de votre choix.\n\nVeuillez agréer, Madame, Monsieur, l’expression de notre haute considération.'},
    {titre:'Transmission de pièces',usage:'Transmission de pièces',objet:'Complément au dossier {recepisse}',texte:'Madame, Monsieur,\n\nEn complément du dossier « {dossier} », récépissé {recepisse}, nous vous transmettons les pièces suivantes :\n\n- \n\nNous vous remercions d’en accuser réception.\n\nVeuillez agréer, Madame, Monsieur, l’expression de nos salutations distinguées.'},
    {titre:'Pièces manquantes',usage:'Demande de complément au client',objet:'Pièces à fournir · {dossier}',texte:'{client},\n\nPour poursuivre votre dossier « {dossier} » ({procedure}), il nous manque les pièces suivantes : {pieces}.\n\nMerci de nous les remettre dès que possible. Notre équipe reste à votre disposition au {telephone}.\n\nCordialement,'},
    {titre:'Convocation',usage:'Convocation',objet:'Convocation · {parcelle}',texte:'Madame, Monsieur,\n\nVous êtes invité(e) à participer à la réunion contradictoire concernant le terrain suivant : {parcelle}, commune de {commune}.\n\nDate, heure et lieu : \n\nMunissez-vous d’une pièce d’identité et des documents relatifs à vos droits. Vous pouvez vous faire représenter par une personne munie d’une procuration.\n\nVeuillez agréer, Madame, Monsieur, l’expression de nos salutations distinguées.'}
  ]
  function letters(ctx){const own=ctx.rows('modeles').filter(m=>m.actif&&!['Contrat de réservation','Promesse de vente','Attestation de vente'].includes(m.usage));return [...own.map(m=>({...m,propre:true})),...LETTERS.filter(l=>!own.some(m=>m.usage===l.usage))]}
  // Un mot sans donnée reste visible entre crochets : le courrier ne part pas avec un blanc caché.
  function merge(text,values){const left=new Set(),out=String(text||'').replace(/\{([a-z]+)\}/g,(all,k)=>{if(!Object.hasOwn(values,k))return all;if(has(values[k]))return String(values[k]);left.add(k);return '['+k+' à compléter]'});return {text:out,left:[...left]}}

  // --- Délais et taux de réussite ----------------------------------------------------------------------------
  const WON=['Obtenu','Remis']
  function outcomes(ctx,{procedure='',key='commune'}={}){
    const out=new Map()
    for(const d of ctx.rows('dossiers')){
      if(!d.depot||procedure&&d.procedure!==procedure)continue
      const k=d[key]||'Non précisé';if(!out.has(k))out.set(k,{nom:k,deposes:0,obtenus:0,echecs:0,encours:0,durees:[]})
      const o=out.get(k);o.deposes++
      if(WON.includes(d.etape)){o.obtenus++;if(d.obtenu&&d.obtenu>=d.depot)o.durees.push(days(d.depot,d.obtenu))}else if(d.etape==='Abandonné')o.echecs++;else o.encours++
    }
    return [...out.values()].map(({durees,...o})=>{const end=o.obtenus+o.echecs;return {...o,mesures:durees.length,taux:end?o.obtenus/end*100:null,moyen:durees.length?Math.round(durees.reduce((a,b)=>a+b,0)/durees.length):null,median:durees.length?Math.round(median(durees)):null,fiable:end>=5}}).sort((a,b)=>b.deposes-a.deposes||a.nom.localeCompare(b.nom,'fr'))
  }
  function offices(ctx){
    const out=new Map()
    for(const p of ctx.rows('passages')){const k=p.bureau;if(!out.has(k))out.set(k,{nom:k,passages:0,ouverts:0,rejets:0,durees:[],attente:0});const o=out.get(k);o.passages++;if(p.sortie)o.durees.push(days(p.entree,p.sortie));else{o.ouverts++;o.attente=Math.max(o.attente,days(p.entree,ctx.today))}if(p.resultat==='Rejet')o.rejets++}
    return [...out.values()].map(({durees,...o})=>({...o,mesures:durees.length,moyen:durees.length?Math.round(durees.reduce((a,b)=>a+b,0)/durees.length):null,median:durees.length?Math.round(median(durees)):null})).sort((a,b)=>(b.moyen??-1)-(a.moyen??-1)||a.nom.localeCompare(b.nom,'fr'))
  }

  // --- Familles de dossiers ------------------------------------------------------------------------------------
  function family(ctx,id){
    const kids=ctx.index('dossiers','parent'),seen=new Set(),out=[]
    const walk=(d,level)=>{if(!d||seen.has(d.id))return;seen.add(d.id);out.push({row:d,level});for(const k of kids.get(d.id)||[])walk(k,level+1)}
    walk(ctx.rows('dossiers').find(d=>d.id===id),0)
    const all=out.map(x=>x.row),sum=fn=>all.reduce((n,d)=>n+fn(d),0)
    return {list:out,total:all.length,done:all.filter(d=>WON.includes(d.etape)).length,late:all.filter(d=>ctx.get('dossiers','alerte',d)==='En retard').length,frais:sum(d=>ctx.get('dossiers','detail',d)||num(d.frais)),paye:sum(d=>(ctx.index('fraisdossier','dossier').get(d.id)||[]).reduce((n,f)=>n+(f.paye?num(f.montant):0),0)),missing:all.filter(d=>ctx.get('dossiers','manquantes',d)).length}
  }
  const roots=ctx=>{const ids=new Set(ctx.rows('dossiers').map(d=>d.id));return ctx.rows('dossiers').filter(d=>!d.parent||!ids.has(d.parent))}

  // --- Partage : parts saisies en fractions exactes -------------------------------------------------------------
  const gcd=(a,b)=>b?gcd(b,a%b):a
  function shares(text,total=0){
    const list=String(text||'').split('\n').filter(l=>l.trim()).map((l,i)=>{
      const at=l.lastIndexOf(';'),nom=l.slice(0,at).trim(),v=l.slice(at+1).trim().replace(',','.'),f=/^(\d{1,6})\s*\/\s*(\d{1,6})$/.exec(v),p=/^(\d{1,3})(?:\.(\d{1,4}))?\s*%$/.exec(v)
      if(at<1||!nom||!f&&!p)fail('Ligne '+(i+1)+' : écrivez « Nom ; 1/4 » ou « Nom ; 25 % ».')
      const d=f?+f[2]:100*10**(p[2]?.length||0),n=f?+f[1]:+(p[1]+(p[2]||''));if(!d||!n)fail('Ligne '+(i+1)+' : part positive attendue.')
      return {nom,n:BigInt(n),d:BigInt(d)}
    })
    if(!list.length)fail('Ajoutez au moins une personne.')
    let N=0n,D=1n;for(const s of list){N=N*s.d+s.n*D;D*=s.d;const g=gcd(N,D)||1n;N/=g;D/=g}
    const exact=N===D,money=landSheets.split(num(total),list.map(s=>Number(s.n)/Number(s.d)))
    return {exact,total:N+'/'+D,over:N>D,list:list.map((s,i)=>({nom:s.nom,part:s.n+'/'+s.d,pour:Number(s.n)/Number(s.d)*100,montant:exact&&total?money[i]:null}))}
  }

  // --- Honoraires par tranches -------------------------------------------------------------------------------------
  // « 10000000 ; 1,5 » puis « au-delà ; 0,5 ». Chaque taux porte sur la seule part de valeur comprise dans la tranche.
  function brackets(text,value){
    const rows=String(text||'').split('\n').filter(l=>l.trim()).map((l,i)=>{const [a,b]=l.split(';').map(x=>x?.trim().replace(/\s|\u00a0|\u202f/g,'').replace(',','.')),top=/^au/i.test(a)?Infinity:Number(a),rate=Number(String(b).replace('%',''));if(!(top>0)||!(rate>=0&&rate<=100))fail('Barème, ligne '+(i+1)+' : « montant ; taux » attendu.');return {top,rate}})
    if(!rows.length)fail('Aucune tranche saisie dans ce tarif.')
    if(rows.some((r,i)=>i&&r.top<=rows[i-1].top))fail('Les tranches doivent être croissantes.')
    if(rows.at(-1).top<value)fail('La dernière tranche ne couvre pas cette valeur. Ajoutez « au-delà ; taux ».')
    let low=0;const lines=[];for(const r of rows){if(value<=low)break;const base=Math.min(value,r.top)-low;lines.push({de:low,a:Math.min(value,r.top),base,taux:r.rate,montant:Math.round(base*r.rate/100)});low=r.top}
    return {lines,total:lines.reduce((n,l)=>n+l.montant,0)}
  }

  // --- Expertise : comparaison, tendance et réserves --------------------------------------------------------------------
  const VALUES=[['median','Prix médian au m²'],['coefficient','Coefficient global'],['comparaison','Par comparaison'],['capitalisation','Par capitalisation'],['cout','Par le coût'],['marche','Valeur de marché'],['liquidation','Vente forcée'],['assurable','Valeur assurable']]
  function sideBySide(ctx,ids){
    const list=ids.map(id=>ctx.rows('expertises').find(e=>e.id===id)).filter(Boolean),first=list[0],get=(k,e)=>ctx.get('expertises',k,e)
    const facts=[['objet','Objet'],['date','Date de valeur'],['commune','Commune'],['type','Type'],['titre','Titre'],['surface','Surface (m²)'],['references','Comparables'],['ajustement','Ajustement (%)'],...criteria.map(([k,n])=>[k,'Coefficient '+n.toLowerCase()+' (%)']),['effet','Effet du titre appliqué (%)'],['bati','Surface bâtie (m²)'],['construction','Coût neuf au m²'],['vetuste','Vétusté (%)'],['loyer','Loyer annuel net'],['taux','Capitalisation (%)'],['decote','Décote vente forcée (%)'],['note','Hypothèses']]
    const line=(k,label,value)=>{const cells=list.map(e=>get(k,e)??null);return {key:k,label,cells,value,differs:cells.some(c=>String(c??'')!==String(cells[0]??'')),gaps:value?cells.map((c,i)=>i&&num(cells[0])&&num(c)?(c-cells[0])/cells[0]*100:null):null}}
    return {list,first,rows:[...facts.map(f=>line(...f,false)),...VALUES.map(f=>line(...f,true))].filter(r=>r.cells.some(has))}
  }
  // Prix médian au m² par année · une année sans transaction reste vide, elle n’est pas estimée.
  function trend(ctx,{commune='',quartier='',type=''}={}){
    const rows=ctx.rows('comparables').filter(c=>c.date&&c.prix&&c.surface&&(!commune||plain(c.commune)===plain(commune))&&(!quartier||plain(c.quartier)===plain(quartier))&&(!type||c.type===type)),by=new Map()
    for(const r of rows){const y=+r.date.slice(0,4);if(!by.has(y))by.set(y,[]);by.get(y).push(r.prix/r.surface)}
    const years=[...by.keys()].sort(),list=years.length?Array.from({length:years.at(-1)-years[0]+1},(_,i)=>years[0]+i).map(y=>({annee:y,nombre:by.get(y)?.length||0,prix:by.has(y)?Math.round(median(by.get(y))):null})):[]
    const known=list.filter(x=>x.prix),a=known[0],b=known.at(-1);return {list,count:rows.length,reliable:known.length>1&&known.every(x=>x.nombre>=3),growth:known.length>1?((b.prix/a.prix)**(1/(b.annee-a.annee))-1)*100:null}
  }
  function reserves(ctx,e){
    const s=e.instantane,out=[],plot=s?s.parcelle:ctx.rows('parcelles').find(p=>p.id===e.parcelle),get=k=>ctx.get('expertises',k,e)
    if(!plot)out.push('Aucune parcelle rattachée : titre, contour et risques non vérifiés.');else{const r=s?null:ctx.risk(plot),level=s?s.controle?.niveau:riskLabel(r);if(level!=='Sécurisé')out.push('Niveau « '+level+' » : '+(s?s.controle?.points||[]:r.flags).slice(0,4).join(' ; ')+'.')}
    if(get('references')<3)out.push(get('references')?'Seulement '+get('references')+' transaction(s) comparable(s).':'Aucune transaction comparable.')
    if(!has(e.decote))out.push('Décote de vente forcée non saisie.')
    if(!e.relecteur||!e.relule)out.push('Relecture par un expert agréé non consignée.')
    const v=['comparaison','capitalisation','cout'].map(get).filter(Boolean);if(v.length>1&&Math.max(...v)>Math.min(...v)*1.25)out.push('Les méthodes diffèrent de plus de 25 % : expliquez la valeur retenue.')
    return out
  }

  // --- Export au format d’un bailleur ----------------------------------------------------------------------------------------
  function exportRows(ctx,format,name=()=>''){
    const def=sheets[format.registre]||fail('Registre inconnu.'),cols=String(format.colonnes).split('\n').filter(l=>l.trim()).map((l,i)=>{const [k,h]=l.split(';').map(x=>x.trim()),key=k.toLowerCase();if(key==='id')return {key,head:h||'id'};const c=def.columns.find(c=>c.key===key||plain(c.label)===plain(k));if(!c)fail('Colonne inconnue, ligne '+(i+1)+' : « '+k+' ».');return {key:c.key,col:c,head:h||c.label}})
    const cell=(c,r)=>{if(c.key==='id')return r.id;const v=ctx.get(format.registre,c.key,r);if(!has(v))return '';return c.col.type==='date'&&format.dates!=='AAAA-MM-JJ'?date(v):c.col.type==='bool'?'Oui':c.col.type==='ref'?name(c.col.ref,v):v}
    return [cols.map(c=>c.head),...ctx.rows(format.registre).map(r=>cols.map(c=>cell(c,r)))]
  }

  // --- Lecture d’un QR ou d’un texte de PDF ------------------------------------------------------------------------------------
  // Décrit ce qui est lu. Rien ici ne prouve l’authenticité d’un document.
  function describe(text){
    const t=String(text||'').trim(),out={brut:t.slice(0,4000),nature:'Texte',champs:[]};let url
    try{if(/^https?:\/\//i.test(t))url=new URL(t)}catch{}
    if(url){out.nature='Adresse web';out.hote=url.hostname;out.champs=[['Site',url.hostname],['Connexion',url.protocol==='https:'?'Chiffrée (HTTPS)':'Non chiffrée'],['Chemin',url.pathname],...[...url.searchParams].slice(0,12)];out.official=/\.gouv\.ci$/i.test(url.hostname)}
    else if(/^[[{]/.test(t))try{const j=JSON.parse(t);out.nature='Données JSON';out.champs=Object.entries(j).slice(0,30).map(([k,v])=>[k,typeof v==='object'?JSON.stringify(v).slice(0,200):String(v)])}catch{}
    else if(/^<\?xml|^<[a-z]/i.test(t))out.nature='Données XML'
    else{const pairs=t.split(/[\n|;]/).map(l=>/^\s*([^:=]{2,40})\s*[:=]\s*(.+)$/.exec(l)).filter(Boolean);if(pairs.length)out.champs=pairs.slice(0,30).map(m=>[m[1].trim(),m[2].trim()])}
    return out
  }
  const LOOK=[['N° du titre ou de l’acte',/(?<!\p{L})(?:TITRE\s+FONCIER|T\.?F\.?|ACD|ARR[ÊE]T[ÉE])\s*(?:N[°ºO.]*\s*)?:?\s*([A-Z0-9][\w/.-]*\d[\w/.-]*)/iu],['Section',/(?<!\p{L})SECTION\s*:?\s*([A-Z]{1,3}\d{0,4})\b/iu],['Parcelle',/(?<!\p{L})PARCELLE\s*(?:N[°ºO.]*)?\s*:?\s*(\d{1,6})\b/iu],['Îlot',/(?<!\p{L})[IÎ]LOT\s*(?:N[°ºO.]*)?\s*:?\s*(\d{1,5}\w?)\b/iu],['Lot',/(?<!\p{L})LOT\s*(?:N[°ºO.]*)?\s*:?\s*(\d{1,6}\w?)\b/iu],['Superficie',/(?<!\p{L})(?:SUPERFICIE|SURFACE|CONTENANCE)\s*:?\s*([\d\s.,]+(?:M2|M²|HA|A|CA)[\d\sACAH]*)/iu],['Date',/\b(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})\b/]]
  const spot=text=>LOOK.map(([k,re])=>[k,re.exec(text)?.[1]?.trim()]).filter(x=>x[1])
  globalThis.landActs=Object.freeze({models:MODELS,titles:REPORTS,fields,writeContent,readContent,gaps,prefill,pack,unpack,inked,drawing,letters,merge,standard:LETTERS,outcomes,offices,family,roots,shares,brackets,sideBySide,trend,reserves,exportRows,describe,spot,values:VALUES,addDays,partiesOf})
})()
