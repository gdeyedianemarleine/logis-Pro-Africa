// Registres du tableur foncier. Une seule définition pour l’écran, le serveur et les exports.
// Colonne · clé[*]|Libellé|type[:options] — l’astérisque marque un champ obligatoire.
;(()=>{
  const COMMUNES='Abobo,Adjamé,Anyama,Attécoubé,Bingerville,Cocody,Koumassi,Marcory,Plateau,Port-Bouët,Songon,Treichville,Yopougon,Grand-Bassam,Assinie,Jacqueville,Dabou,Yamoussoukro,Bouaké,San-Pédro,Korhogo,Daloa,Gagnoa,Man'
  const TITRES='ACD,Titre foncier,CPF,Lettre d’attribution,ACP,Attestation villageoise,Certificat foncier,Aucun'
  const OUI='Oui,Non,À vérifier'
  const CANAUX='Bouche-à-oreille,Notaire,Apporteur,Réseaux sociaux,Site web,Affichage,Radio,Salon'
  const ACTIVITES='Urbain,Foncier rural,VRD,Expertise,Lotissement,Gestion locative'
  const num=v=>typeof v==='number'&&Number.isFinite(v)?v:0
  const has=v=>v!==undefined&&v!==null&&v!==''
  const day=86400000
  const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/day)
  const addDays=(d,n)=>new Date(Date.parse(d)+n*day).toISOString().slice(0,10)
  function addMonths(d,n){
    const [y,m,j]=d.split('-').map(Number),t=new Date(Date.UTC(y,m-1+n,1)),last=new Date(Date.UTC(t.getUTCFullYear(),t.getUTCMonth()+1,0)).getUTCDate()
    t.setUTCDate(Math.min(j,last))
    return t.toISOString().slice(0,10)
  }
  const plain=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim().replace(/\b0+(?=\d)/g,'')
  const lotKey=r=>has(r.lot)&&has(r.lotissement)?[r.commune,r.lotissement,r.ilot,r.lot].map(plain).join('/'):null
  const sumBy=(ctx,sheet,key,id,field)=>ctx.index(sheet,key).get(id)?.reduce((n,r)=>n+num(r[field]),0)||0
  const countBy=(ctx,sheet,key,id)=>ctx.index(sheet,key).get(id)?.length||0

  // Indice interne d’aide à la revue. Il n’est ni un titre, ni un avis du Cadastre.
  function risk(r,ctx){
    const flags=[]
    const add=(points,text)=>flags.push([points,text])
    // Les parties d’un même contour multiple portent la même référence, sans être des doublons. Sans contour, rien ne prouve qu’elles sont distinctes.
    const others=list=>!!list?.some(x=>x.id!==r.id&&!(has(r.ensemble)&&x.ensemble===r.ensemble&&has(r.contour)&&has(x.contour)))
    const key=lotKey(r)
    // La colonne se saisit aussi à la main : le lien ne fait jamais taire le contrôle, il le ramène à une vérification.
    if(has(r.ensemble)&&[key&&ctx.index('parcelles',lotKey).get(key),has(r.section)&&ctx.index('parcelles',x=>has(x.section)?plain(x.section):null).get(plain(r.section))].some(l=>l&&l.some(x=>x.id!==r.id&&x.ensemble===r.ensemble)))add(12,'Lot déclaré en plusieurs parties, à vérifier sur le plan')
    if(key&&others(ctx.index('parcelles',lotKey).get(key)))add(45,'Même lot et îlot déjà enregistrés dans ce lotissement')
    if(has(r.section)&&others(ctx.index('parcelles',x=>has(x.section)?plain(x.section):null).get(plain(r.section))))add(35,'Identifiant cadastral en double')
    if(has(r.lotissement)&&ctx.homonyms().has(plain(r.lotissement)))add(12,'Homonymie de lotissement entre plusieurs communes')
    const t=r.titre
    if(!has(t)||t==='Aucun')add(30,'Aucun titre renseigné')
    else if(t==='Attestation villageoise')add(20,'Attestation villageoise seule')
    else if(['Lettre d’attribution','ACP'].includes(t))add(12,'Titre provisoire à régulariser')
    if(has(t)&&t!=='Aucun'&&!has(r.numero))add(12,'Numéro du titre manquant')
    if(r.controle!=='Conforme')add(r.controle==='Non conforme'?45:15,r.controle==='Non conforme'?'Contrôle du titre non conforme':'Titre non contrôlé auprès du service compétent')
    if(r.approuve==='Non')add(30,'Lotissement non approuvé ou suspendu')
    else if(r.approuve!=='Oui')add(8,'Approbation du lotissement à vérifier')
    if(r.zone&&r.zone!=='Aucune')add(40,'Contrainte · '+r.zone)
    if(r.litige==='Oui')add(50,'Litige, saisie, hypothèque ou opposition signalé')
    if(has(r.surface)&&has(r.levee)&&r.surface){
      const gap=Math.abs(r.levee-r.surface)/r.surface*100
      if(gap>threshold(ctx,'ecart2'))add(20,'Écart de superficie de '+gap.toFixed(1)+' %')
      else if(gap>threshold(ctx,'ecart1'))add(8,'Écart de superficie de '+gap.toFixed(1)+' %')
    }else add(6,'Superficie levée à renseigner')
    if(has(r.piece)&&days(r.piece,ctx.today)>threshold(ctx,'certificat'))add(5,'Certificat de localisation de plus de '+threshold(ctx,'certificat')+' jours')
    const flagged=has(r.numero)&&ctx.index('signalements',x=>x.etat!=='Écarté'&&has(x.numero)?plain(x.numero):null).get(plain(r.numero))
    if(flagged?.length)add(flagged.some(x=>x.etat==='Confirmé')?60:35,'Numéro présent dans la liste interne des documents signalés')
    const open=ctx.index('oppositions','parcelle').get(r.id)?.filter(o=>o.etat!=='Levée')
    if(open?.length)add(50,open.length>1?open.length+' oppositions ouvertes':'Une opposition ouverte')
    // « Litigieux » suppose un conflit signalé, jamais une simple absence de renseignement.
    const dispute=r.litige==='Oui'||!!open?.length||flags.some(f=>/déjà enregistrés|en double/.test(f[1]))
    return {dispute,score:Math.min(100,flags.reduce((n,f)=>n+f[0],0)),flags:flags.sort((a,b)=>b[0]-a[0]).map(f=>f[1])}
  }
  const riskLabel=x=>x.score>=50?x.dispute?'Litigieux':'Risque élevé':x.score>=20?'À vérifier':'Sécurisé'
  const late=(due,done,ctx)=>due&&!done&&due<ctx.today
  const expiry=(d,ctx,n=30)=>!has(d)?'':d<ctx.today?'Expiré':days(ctx.today,d)<=n?'À renouveler':'Valide'

  function schedule(r){
    const rest=Math.max(0,num(r.prix)-num(r.apport)),n=Math.max(0,Math.trunc(num(r.mois)))
    if(!n||!r.date)return []
    const base=Math.floor(rest/n)
    return Array.from({length:n},(_,i)=>({date:addMonths(r.date,i+1),amount:i===n-1?rest-base*(n-1):base}))
  }
  const saleDue=(r,ctx)=>r.date&&r.date<=ctx.today?num(r.apport)+schedule(r).filter(e=>e.date<=ctx.today).reduce((n,e)=>n+e.amount,0)+(num(r.mois)?0:Math.max(0,num(r.prix)-num(r.apport))):0
  const FINISHED=['Obtenu','Remis','Abandonné']
  const ruralEnd=r=>r.publicite?addMonths(r.publicite,3):''
  // Net HT, TVA, AIRSI et total d’une pièce. L’AIRSI n’entre dans le total que si l’agence a saisi son taux et sa base.
  function amounts(r){
    const net=Math.round(num(r.ht)*(1-num(r.remise)/100)),tva=Math.round(net*num(r.tva)/100),airsi=Math.round((r.airsibase==='Montant HT'?net:net+tva)*num(r.airsi)/100)
    return {net,remise:num(r.ht)-net,tva,airsi,debours:num(r.debours),total:net+tva+airsi+num(r.debours)}
  }
  const ttc=r=>amounts(r).total
  // Avoirs émis et reliés à cette facture : ils diminuent ce que le client doit.
  const credited=(r,c)=>(c.index('factures','origine').get(r.id)||[]).filter(x=>x.type==='Avoir'&&!['Brouillon','Annulée'].includes(x.etat||'Brouillon')).reduce((n,x)=>n+ttc(x),0)
  // Option de réservation · fin à l’heure saisie, sinon à la fin du jour. Heure d’Abidjan, identique au temps universel.
  const optionEnd=r=>r.expiration?r.expiration+'T'+(/^\d{1,2}[:hH]\d{2}$/.test(r.heure||'')?r.heure.replace(/h/i,':').padStart(5,'0'):'23:59')+':59Z':''
  const optionPaid=(r,paid)=>paid>0&&paid>=num(r.acompte)
  function optionState(r,c,now){
    if(r.etat!=='Option')return ''
    if(optionPaid(r,sumBy(c,'reglements','vente',r.id,'montant')))return 'Acompte reçu'
    const end=optionEnd(r);if(!end)return 'Sans date'
    const at=now||(c.today+'T00:00:00Z');return end<at?'Expirée':days(c.today,r.expiration)<=2?'Expire bientôt':'En cours'
  }
  const activeSale=(s,c)=>s.etat!=='Désistement'&&optionState(s,c)!=='Expirée'

  // Listes internes, à adapter aux exigences du service saisi.
  const needed={
    ACD:['CNI','Lettre d’attribution|Attestation villageoise','Certificat de localisation'],'Titre foncier':['CNI','ACD'],CPF:['CNI','ACD|Titre foncier'],Mutation:['CNI','ACD|Titre foncier','Quitus fiscal'],
    Régularisation:['CNI','Attestation villageoise|Lettre d’attribution'],'Permis de construire':['ACD|Titre foncier','Certificat de localisation'],Morcellement:['ACD|Titre foncier'],Fusion:['ACD|Titre foncier'],'État foncier':['Titre foncier']
  }
  // La liste saisie par l’agence pour une procédure remplace la liste interne.
  function required(r,ctx){
    const own=(ctx.index('exigences','procedure').get(r.procedure)||[]).filter(e=>e.obligatoire!=='Facultative'&&(!e.commune||plain(e.commune)===plain(r.commune)))
    return own.length?[...new Set(own.map(e=>e.piece.split(/\s+ou\s+/).join('|')))]:needed[r.procedure]||[]
  }
  function missing(r,ctx){
    const have=new Set((ctx.index('pieces','dossier').get(r.id)||[]).filter(p=>p.controle!=='Rejetée'&&!(p.expiration&&p.expiration<ctx.today)).map(p=>p.nature))
    return required(r,ctx).filter(n=>!n.split('|').some(x=>have.has(x)||x==='CNI'&&(have.has('Passeport')||have.has('Attestation d’identité'))))
  }

  const groups={
    parcellaire:['Parcellaire','lots'],topo:['Topographie','pin'],dossiers:['Dossiers fonciers','file'],rural:['Foncier rural','map'],
    commercial:['Aménagement & ventes','building'],copropriete:['Copropriété & contrats','building'],finances:['Facturation','wallet'],expertise:['Expertise','pie'],moyens:['Équipes & matériel','tools'],suivi:['Relation & services','users']
  }
  // Parts entières proportionnelles aux poids · le reliquat va aux plus forts restes, le total est exact.
  function split(total,weights){
    const sum=weights.reduce((n,w)=>n+Math.max(0,num(w)),0),units=Math.round(num(total))
    if(!sum||units<=0)return weights.map(()=>0)
    const raw=weights.map(w=>units*Math.max(0,num(w))/sum),out=raw.map(Math.floor)
    let left=units-out.reduce((n,v)=>n+v,0)
    for(const i of raw.map((v,i)=>[v-out[i],i]).sort((a,b)=>b[0]-a[0]||a[1]-b[1]).map(x=>x[1])){if(left<=0)break;out[i]++;left--}
    return out
  }
  const base=(r,c)=>{const co=c.rows('copros').find(x=>x.id===r.copro);return num(co?.base)||10000}
  const proposals=new WeakMap()
  function proposed(r,c){
    if(!r.copro)return null
    if(!proposals.has(c))proposals.set(c,new Map())
    const memo=proposals.get(c)
    if(!memo.has(r.copro)){const list=c.index('coprolots','copro').get(r.copro)||[],got=split(base(r,c),list.map(l=>num(l.surface)*(has(l.coefficient)?num(l.coefficient):1)));memo.set(r.copro,new Map(list.map((l,i)=>[l.id,got[i]])))}
    return memo.get(r.copro).get(r.id)||null
  }
  // Personnes affectées à une mission, chacune une seule fois.
  // Amortissement linéaire, jours d’emploi réels (missions et levés, un jour compté une fois) et frais d’entretien hors garantie.
  const gearNet=(r,c)=>r.valeur&&r.achat&&r.duree?Math.round(r.valeur*Math.max(0,1-Math.max(0,days(r.achat,c.today))/365.25/r.duree)):r.valeur??null
  function gearUse(r,c){
    const seen=new Set(),add=(from,to)=>{for(let d=from,n=0;d<=to&&d<=c.today&&n<400;d=addDays(d,1),n++)seen.add(d)}
    for(const m of c.index('missions','materiel').get(r.id)||[])if(m.debut&&['En cours','Terminée'].includes(m.etat))add(m.debut,m.fin||m.debut)
    for(const l of c.index('leves','materiel').get(r.id)||[])if(l.date&&l.etat!=='Prévu')add(l.date,l.date)
    const entretien=(c.index('entretiens','materiel').get(r.id)||[]).filter(x=>!x.garantie).reduce((n,x)=>n+num(x.cout),0),amorti=r.valeur&&r.achat&&r.duree?r.valeur-gearNet(r,c):null
    return {jours:seen.size,entretien,amorti,cout:amorti===null?null:amorti+entretien}
  }
  // Fin estimée au rythme constaté. Sous 10 % d’avancement, le rythme ne dit rien : aucune date n’est donnée.
  const paceEnd=r=>r.etat!=='Réceptionné'&&r.debut&&r.constat>r.debut&&num(r.avancement)>=10?addDays(r.debut,Math.round(days(r.debut,r.constat)/Math.min(100,r.avancement)*100)):''
  const crewOf=m=>[...new Set(['chef','operateur','portemire','chauffeur','renfort'].map(k=>m[k]).filter(Boolean))]
  const shareTotal=(r,c)=>sumBy(c,'coprolots','copro',r.id,'tantiemes')
  const clock=v=>{const m=/^(\d{1,2})\s*[:hH]\s*(\d{2})$/.exec(String(v??'').trim());return m&&+m[1]<24&&+m[2]<60?+m[1]*60+ +m[2]:null}
  const mark=r=>{if(has(r.photo)&&!/^[a-f0-9]{64}$/.test(r.photo))fail('Empreinte de photo invalide.')}
  const times=(...keys)=>r=>{for(const k of keys)if(has(r[k])&&clock(r[k])===null)fail('Heure attendue sous la forme 08:30.')}
  // Mots significatifs d’un nom, sans ordre ni civilité.
  const CIVIL=['M','MR','MME','MLLE','MONSIEUR','MADAME','MADEMOISELLE','EPOUSE','EPSE','VEUVE','VVE','NEE','ET','DE','LE','LA']
  const nameWords=v=>[...new Set(plain(v).split(' ').filter(w=>w&&!CIVIL.includes(w)))]
  function sameName(a,b){
    const x=nameWords(a),y=nameWords(b)
    if(!x.length||!y.length)return ''
    const hit=x.filter(w=>y.includes(w)).length
    return hit===x.length&&hit===y.length?'Concordant':hit===Math.min(x.length,y.length)?'À vérifier':'Discordance'
  }
  const IDENTITY=['CNI','Passeport','Attestation d’identité'],RIGHTS=['Attestation villageoise','Lettre d’attribution','ACD','Titre foncier','CPF','Certificat foncier','Certificat de localisation','Mandat','Procuration']
  function holder(r,c){
    if(!has(r.titulaire))return ''
    const mine=IDENTITY.includes(r.nature),want=mine?RIGHTS:RIGHTS.includes(r.nature)?IDENTITY:null
    if(!want)return ''
    const near=c.rows('pieces').filter(p=>p.id!==r.id&&has(p.titulaire)&&want.includes(p.nature)&&(r.dossier&&p.dossier===r.dossier||r.client&&p.client===r.client||r.parcelle&&p.parcelle===r.parcelle))
    const found=near.map(p=>sameName(r.titulaire,p.titulaire))
    return !found.length?'Non comparé':found.includes('Discordance')?'Discordance':found.includes('À vérifier')?'À vérifier':'Concordant'
  }
  const SEUILS={ecart1:['Écart de superficie à vérifier (%)',2],ecart2:['Écart de superficie critique (%)',5],certificat:['Validité d’un certificat de localisation (jours)',90],dessin:['Levés en attente de dessin',5],retard:['Dossiers en retard (%)',15],caisse:['Encaissements minimums du mois (FCFA)',0],remise:['Remise anormale sur devis (%)',20]}
  const threshold=(c,key)=>{const [label,standard]=SEUILS[key],hit=c.rows('seuils').filter(x=>x.seuil===label&&has(x.valeur)).at(-1);return hit?hit.valeur:standard}
  // Valeur actuelle d’une redevance annuelle constante, versée en fin d’année.
  const annuity=(amount,rate,years)=>rate?amount*(1-(1+rate/100)**-years)/(rate/100):amount*years
  // Distance à vol d’oiseau en mètres entre deux points [latitude, longitude].
  function metres([a,b],[c,d]){
    const k=Math.PI/180,h=Math.sin((c-a)*k/2)**2+Math.cos(a*k)*Math.cos(c*k)*Math.sin((d-b)*k/2)**2
    return 12742000*Math.asin(Math.sqrt(h))
  }
  const RETURNS=['Retour'],FUNDER=['nom','niveau','unite','depart','cible','realise','atteint','debut','fin','preuve','note','programme','libre']
  function gearState(r,c){
    const moves=(c.index('mouvements','materiel').get(r.materiel)||[]).filter(m=>m.nature!=='Inventaire')
    const last=moves.filter(m=>m.date).sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id).at(-1)
    if(r.nature==='Inventaire')return r.manquants?'Incomplet':'Présent'
    if(last?.id!==r.id)return r.manquants?'Incomplet':'Clos'
    if(RETURNS.includes(r.nature))return r.manquants?'Incomplet':'Rendu'
    return r.retour&&r.retour<c.today?'En retard':r.nature==='Transfert'?'Transféré':'Sorti'
  }

  const CHECKS=[['bornes','Bornes photographiées'],['points','Points contrôlés'],['voisins','Riverains vus'],['proces','PV signé'],['materiel','Matériel compté'],['croquis','Croquis fait'],['site','Site laissé propre']]
  const worked=r=>{const a=clock(r.arrivee),b=clock(r.depart);return a===null||b===null?null:Math.round(Math.max(0,b-a-num(r.pause))/6)/10}
  // Écart entre une position relevée et le terrain de la mission.
  const fromSite=(r,c,lat,lon)=>{const m=r.mission&&c.rows('missions').find(x=>x.id===r.mission),p=m?.parcelle&&c.rows('parcelles').find(x=>x.id===m.parcelle);return p&&has(p.lat)&&has(p.lon)&&has(lat)&&has(lon)?Math.round(metres([p.lat,p.lon],[lat,lon])):null}
  // Dernier compteur relevé avant un trajet, dans l’ordre des dates puis des saisies. « before » absent : le tout dernier.
  function lastReading(list,before){
    const at=(a,b)=>a.date.localeCompare(b.date)||(a.id??Infinity)-(b.id??Infinity),past=list.filter(x=>!before||x.id!==before.id&&at(x,before)<0).sort(at),t=past.at(-1)
    return t?{km:t.retour??t.depart,date:t.date,open:!has(t.retour),trip:t}:null
  }
  // Kilométrage d’un véhicule : le carnet de bord, ou la fiche si elle porte un chiffre plus élevé sans remplacement de compteur.
  function odometer(r,c){const list=c.index('trajets','vehicule').get(r.id)||[],l=lastReading(list);return !l?r.km??null:list.some(x=>x.motif)||!has(r.km)?l.km:Math.max(l.km,r.km)}
  const promo=(r,c)=>(c.index('ventes','campagne').get(r.id)||[]).filter(v=>v.etat!=='Désistement')
  const defs=[
    {key:'parcelles',group:'parcellaire',title:'Parcelles & vérification',one:'une parcelle',hint:'Contrôle des lots, îlots et titres. L’indice de risque aide à la revue, il ne certifie aucun droit.',
      cols:['designation*|Désignation|text','indice|Risque|calc:score','niveau|Niveau|calc:tag','commune|Commune|pick+:'+COMMUNES,'quartier|Quartier|text','lotissement|Lotissement|text','ilot|Îlot|text','lot|Lot|text','section|Section / IDUFCI|text',
        'proprietaire|Propriétaire|ref:contacts','titre|Nature du titre|pick:'+TITRES,'numero|N° du titre|text',
        'controle|Contrôle du titre|pick:À faire,Demandé,Conforme,Non conforme','surface|Surface déclarée (m²)|num','levee|Surface levée (m²)|num','ecart|Écart|calc:pct',
        'approuve|Lotissement approuvé|pick:'+OUI,'mere|Parcelle mère|ref:parcelles','zone|Contrainte|pick:Aucune,Bas-fond ou marécage,Talus instable,Domaine maritime ou lagunaire,Réserve administrative,Forêt classée ou parc,Emprise de voie,Ligne haute tension',
        'facade|Façade|pick:Nord,Nord-est,Est,Sud-est,Sud,Sud-ouest,Ouest,Nord-ouest','litige|Litige|pick:Non,Oui,À vérifier','piece|Date du certificat|date','prix|Valeur (FCFA)|money','prixm2|Prix au m²|calc:money','lat|Latitude|coord','lon|Longitude|coord','contour|Contour UTM (X Y par ligne)|long','ensemble|Contour en plusieurs parties|text','reference|Réf. dossier|text','agence|Agence|text','note|Observations|long'],
      group1:'niveau',geo:true,report:'diligence',
      calc:{indice:(r,c)=>c.risk(r).score,niveau:(r,c)=>riskLabel(c.risk(r)),ecart:r=>has(r.surface)&&has(r.levee)&&r.surface?(r.levee-r.surface)/r.surface*100:null,
        prixm2:r=>r.prix&&(r.levee||r.surface)?Math.round(r.prix/(r.levee||r.surface)):null}},
    {key:'plans',group:'parcellaire',title:'Plans & versions',one:'un plan',hint:'Le serveur attribue le numéro à la validation. Un plan validé est verrouillé : créez une nouvelle version pour le corriger.',
      cols:['titre*|Intitulé du plan|text','parcelle|Parcelle|ref:parcelles','nature|Nature|pick:Extrait topographique,Plan de situation,Plan de bornage,Plan de morcellement,Plan de lotissement,Plan de récolement,État des lieux,Dossier technique',
        'version|Version|num','remplace|Nouvelle version de|ref:plans','numero|N° d’émission|calc:text','echelle|Échelle|pick:1/200,1/500,1/1000,1/2000,1/5000','date|Date|date','auteur|Auteur|ref:personnel','etat|État|pick:Brouillon,À relire,Validé,Remplacé','empreinte|Empreinte du fichier (SHA-256)|text','emplacement|Emplacement du fichier|text','note|Observations|long'],
      stage:'etat',locked:r=>['Validé','Remplacé'].includes(r.etat),unlock:{etat:['Remplacé']},
      calc:{numero:(r,c)=>r.emission?r.emission:!['Validé','Remplacé'].includes(r.etat)?'Attribué à la validation':'PLAN-'+(r.date||c.today).slice(0,4)+'-'+String(r.id).padStart(5,'0')+'-V'+(r.version||1)}},
    {key:'pieces',group:'parcellaire',title:'Pièces & validités',one:'une pièce',hint:'Inventaire des documents reçus et de leur durée de validité.',
      cols:['nom*|Pièce|text','nature|Nature|pick:CNI,Passeport,Attestation d’identité,Attestation villageoise,Lettre d’attribution,ACD,Titre foncier,CPF,Certificat foncier,Certificat de localisation,Quitus fiscal,Avis d’imposition,Procuration,Mandat,Autre','parcelle|Parcelle|ref:parcelles','dossier|Dossier|ref:dossiers','client|Client|ref:contacts',
        'numero|Numéro|text','titulaire|Titulaire inscrit sur la pièce|text','concordance|Nom du titulaire|calc:tag','emission|Émise le|date','expiration|Expire le|date','validite|Validité|calc:tag','original|Original vu|bool','controle|Authenticité|pick:À contrôler,Demandée,Confirmée,Rejetée','note|Observations|long'],
      calc:{validite:(r,c)=>expiry(r.expiration,c),concordance:holder}},
    {key:'signalements',group:'parcellaire',title:'Documents signalés',one:'un signalement',hint:'Liste interne des numéros de documents et de lots douteux. Une parcelle qui porte un numéro signalé voit son risque relevé. N’indiquez aucun nom de personne.',
      cols:['numero*|Numéro du document ou du lot|text','nature|Nature|pick:Faux document,Numéro en double,Lot vendu deux fois,Titre annulé,Tampon ou signature suspect','lotissement|Lotissement|text','commune|Commune|pick+:'+COMMUNES,'source|Source|text','date|Signalé le|date','etat|État|pick:À vérifier,Confirmé,Écarté','touchees|Parcelles concernées|calc:num','note|Éléments constatés|long'],
      stage:'etat',calc:{touchees:(r,c)=>c.index('parcelles',x=>has(x.numero)?plain(x.numero):null).get(plain(r.numero))?.length||0}},

    {key:'verifications',group:'parcellaire',title:'Vérifications officielles',one:'une vérification',hint:'Résultat de chaque consultation faite sur un portail ou à un guichet. Un résultat consigné ne se modifie plus.',
      cols:['objet*|Objet|text','plateforme*|Plateforme ou service|pick+:SIGFU,IDUFCI,Conservation foncière,GUFH,Mairie ou service de l’urbanisme,Journal officiel,AFOR,OGE-CI','parcelle|Parcelle|ref:parcelles','lot|Lot|ref:lots','lotissement|Lotissement|ref:developments',
        'recherche|Référence recherchée|text','date*|Consultée le|date','resultat|Résultat|pick:En attente,Conforme,Discordance,Introuvable','valable|À refaire le|date','suivi|Suivi|calc:tag','preuve|N° du reçu ou de l’extrait|text','note|Constat|long'],
      stage:'resultat',locked:r=>!!r.resultat&&r.resultat!=='En attente',
      validate:r=>{if(!r.parcelle&&!r.lot&&!r.lotissement)fail('Choisissez une parcelle, un lot ou un lotissement.')},
      calc:{suivi:(r,c)=>!r.resultat||r.resultat==='En attente'?'En attente':r.resultat!=='Conforme'?r.resultat:(r.valable||addMonths(r.date,6))<=c.today?'À refaire':'Conforme'}},
    {key:'zones',group:'parcellaire',title:'Zones & servitudes',one:'une zone',hint:'Emprises à respecter et limites de référence. Elles servent aux contrôles automatiques et à la carte. Contour en UTM 30 Nord.',
      cols:['nom*|Nom|text','nature*|Nature|pick:Domaine maritime ou lagunaire,Réserve administrative,Forêt classée ou parc,Bas-fond ou marécage,Talus instable,Emprise de voie,Ligne haute tension,Canalisation,Cours d’eau,Piste rurale,Site sacré ou cimetière,Zone de pâturage,Limite administrative,Titre mère,Lotissement approuvé,Autre servitude','forme|Forme|pick:Surface,Ligne','voie|Type de voie|pick:Autoroute,Route nationale ou voie express,Route principale,Route secondaire,Route de desserte,Rue,Piste rurale','recul|Recul à respecter (m)|num',
        'source|Source|text','date|Date de la source|date','contour|Contour UTM (X Y par ligne)|long','ensemble|Contour en plusieurs parties|text','note|Observations|long'],group1:'nature'},
    {key:'reculs',group:'parcellaire',title:'Reculs réglementaires',one:'une règle de recul',hint:'Distances appliquées par les contrôles. Aucune valeur n’est proposée : reprenez celles du texte ou de la décision qui s’applique, avec sa référence.',
      cols:['element*|Élément|pick:Mer,Lagune,Cours d’eau,Plan d’eau,Zone humide,Autoroute,Route nationale ou voie express,Route principale,Route secondaire,Route de desserte,Rue,Piste rurale,Ligne haute tension,Canalisation','distance*|Distance (m)|num','depuis|Mesurée depuis|pick:Axe,Bord','reference*|Texte ou décision|text','date|Date du texte|date','commune|Seulement à|pick+:'+COMMUNES,'note|Observations|long'],group1:'element'},
    {key:'surveillances',group:'parcellaire',title:'Surveillances satellite',one:'une surveillance',hint:'Parcelles comparées à intervalle régulier sur les images Sentinel-2. Le signal vient d’indices, sans intelligence artificielle, et se vérifie sur place.',
      cols:['parcelle*|Parcelle|ref:parcelles','frequence*|Fréquence|pick:Chaque semaine,Chaque mois','seuil*|Alerter à partir de (m²)|num','depuis|Comparer à l’année|num','active|Active|bool','passage|Dernier passage|date','bilan|Dernier résultat|long','image|Dernière image lue|text','note|Observations|long'],group1:'frequence',
      validate(r){if(!(r.seuil>=100))fail('Seuil d’alerte de 100 m² au moins : un pixel couvre 100 m².');if(has(r.depuis)&&!(Number.isInteger(r.depuis)&&r.depuis>=2017))fail('Année de comparaison à partir de 2017.')}},
    {key:'constats',group:'parcellaire',title:'Changements repérés',one:'un changement',hint:'Écarts relevés entre deux images satellite. Une clôture, une borne ou une petite maison ne se voit pas à 10 m par pixel.',
      cols:['parcelle*|Parcelle|ref:parcelles','date|Relevé le|date','avant|Image avant|date','apres|Image après|date','surface|Surface changée (m²)|num','nature|Nature du signal|text','images|Images comparées|text','etat|Suite|pick:À vérifier,Confirmé sur place,Sans suite','note|Observations|long'],stage:'etat'},
    {key:'reperes',group:'parcellaire',title:'Repères & équipements',one:'un repère',hint:'Écoles, hôpitaux, routes et réseaux proches, pour mesurer les distances et filtrer la carte.',
      cols:['nom*|Nom|text','nature*|Nature|pick+:École,Hôpital,Pharmacie,Marché,Route bitumée,Arrêt de bus,Réseau électrique,Point d’eau,Lagune,Mairie','commune|Commune|pick+:'+COMMUNES,'lat*|Latitude|coord','lon*|Longitude|coord','source|Source|text','note|Observations|text'],group1:'nature'},

    {key:'leves',group:'topo',title:'Campagnes de levé',one:'un levé',hint:'Chaque levé est relu par le chef de brigade avant le dessin.',
      cols:['chantier*|Chantier|text','parcelle|Parcelle|ref:parcelles','dossier|Dossier|ref:dossiers','date|Date|date','methode|Méthode|pick:GNSS RTK,GNSS statique,Station totale,Drone,LiDAR,Nivellement,Ruban','systeme|Système|pick:WGS 84 / UTM 30N,WGS 84 / UTM 29N,Abidjan 1987 / UTM 30N,Abidjan 1987 / UTM 29N,Local',
        'chef|Chef de brigade|ref:personnel','materiel|Instrument|ref:materiel','points|Points levés|calc:num','hors|Hors tolérance|calc:num','etat|État|pick:Prévu,Sur le terrain,À valider,Validé,Au dessin,Livré','note|Observations|long'],
      stage:'etat',calc:{points:(r,c)=>countBy(c,'points','leve',r.id),hors:(r,c)=>(c.index('points','leve').get(r.id)||[]).filter(p=>pointState(p)==='Rejeté').length}},
    {key:'points',group:'topo',title:'Carnet de points',one:'un point',hint:'Collez un carnet depuis Excel ou importez un CSV. Tolérance 3 cm en plan, 5 cm en altitude, PDOP 4.',
      cols:['nom*|Point|text','leve|Levé|ref:leves','code|Code|pick+:BD,CL,AR,PV,BT,RT,PT','x|X · Est (m)|coord','y|Y · Nord (m)|coord','z|Z (m)|coord','statut|Solution|pick:Fix,Float,Autonome','hrms|HRMS (m)|coord','vrms|VRMS (m)|coord','pdop|PDOP|num','qualite|Qualité|calc:tag','borne|Borne|pick:Posée,Retrouvée,À remplacer,Détruite','note|Observations|text'],
      calc:{qualite:r=>pointState(r)}},

    {key:'dossiers',group:'dossiers',title:'Dossiers urbains',one:'un dossier',hint:'ACD, titres, mutations, permis et lotissements. Le délai est comparé à l’objectif fixé par l’agence.',
      cols:['objet*|Objet|text','procedure|Procédure|pick:ACD,Titre foncier,CPF,Mutation,Lettre d’attribution,ACP,Permis de construire,Certificat de conformité,Permis de démolir,Certificat d’urbanisme,Approbation de lotissement,Morcellement,Fusion,Régularisation,Mainlevée,État foncier',
        'client|Client|ref:contacts','parcelle|Parcelle|ref:parcelles','commune|Commune|pick+:'+COMMUNES,'etape|Étape|pick:Constitution,Levé,Dessin,Déposé,En instruction,Complément demandé,Signature,Obtenu,Remis,Abandonné','service|Service saisi|pick:GUFH,MCLU,Cadastre,Conservation foncière,Mairie,Notaire,Autre',
        'recepisse|N° de récépissé|text','ouverture|Ouvert le|date','depot|Déposé le|date','objectif|Objectif (jours)|num','echeance|Échéance|calc:date','alerte|Délai|calc:tag','obtenu|Obtenu le|date','duree|Durée (jours)|calc:num','frais|Frais et taxes (FCFA)|money','agent|Suivi par|ref:personnel','rejet|Motif de rejet|text','mandat|Procuration reçue|bool','pieces|Pièces|calc:num','manquantes|Pièces à réunir|calc:text','parent|Dossier parent|ref:dossiers','programme|Lotissement|ref:developments','enfants|Dossiers enfants|calc:num','detail|Frais détaillés|calc:money','agence|Agence|text','note|Observations|long'],
      validate:r=>{if(r.id&&r.parent===r.id)fail('Un dossier ne peut pas être son propre parent.')},
      guard:(r,x)=>{if(!r.parent)return;const all=new Map(x.rows('dossiers').map(d=>[d.id,d]));for(let at=r.parent,n=0;at;at=all.get(at)?.parent){if(at===r.id||++n>20)fail('Ce rattachement forme une boucle entre dossiers.')}},
      stage:'etape',calc:{enfants:(r,c)=>countBy(c,'dossiers','parent',r.id),detail:(r,c)=>sumBy(c,'fraisdossier','dossier',r.id,'montant')||null,manquantes:(r,c)=>FINISHED.includes(r.etape)?'':missing(r,c).map(n=>n.replace('|',' ou ')).join(', '),echeance:r=>r.depot&&r.objectif?addDays(r.depot,r.objectif):'',
        alerte:(r,c)=>FINISHED.includes(r.etape)?'Terminé':!r.depot||!r.objectif?'':late(addDays(r.depot,r.objectif),r.obtenu,c)?'En retard':days(c.today,addDays(r.depot,r.objectif))<=15?'Proche':'Dans les temps',
        duree:(r,c)=>r.depot?days(r.depot,r.obtenu||c.today):null,pieces:(r,c)=>countBy(c,'pieces','dossier',r.id)}},
    {key:'oppositions',group:'dossiers',title:'Litiges & oppositions',one:'un litige',hint:'Une opposition ouverte relève l’indice de risque de la parcelle.',
      cols:['objet*|Objet|text','parcelle|Parcelle|ref:parcelles','rural|Dossier rural|ref:ruraux','nature|Nature|pick:Opposition coutumière,Double vente,Saisie conservatoire,Hypothèque,Limites,Succession,Autre','auteur|Opposant|text','date|Signalé le|date','juridiction|Juridiction ou autorité|text','exposition|Exposition (FCFA)|money','etat|État|pick:Ouverte,Médiation,Tribunal,Levée','levee|Levée le|date','preuve|Justificatif de levée|text','note|Observations|long'],stage:'etat'},
    {key:'courriers',group:'dossiers',title:'Courriers & démarches',one:'un courrier',hint:'Courriers, relances et consultations effectuées auprès des services.',
      cols:['objet*|Objet|text','sens|Sens|pick:Départ,Arrivée,Consultation','dossier|Dossier|ref:dossiers','destinataire|Service ou destinataire|text','date|Date|date','reponse|Réponse attendue le|date','recu|Réponse reçue le|date','suivi|Suivi|calc:tag','reference|Référence|text','resultat|Résultat|long'],
      calc:{suivi:(r,c)=>r.recu?'Répondu':late(r.reponse,r.recu,c)?'À relancer':r.reponse?'En attente':''}},

    {key:'ruraux',group:'rural',title:'Certificats fonciers',one:'un certificat',hint:'Suivi selon la loi n° 98-750. La publicité dure trois mois, à confirmer avec l’AFOR et la sous-préfecture.',
      cols:['reference*|Référence|text','village|Village|pick+','sousprefecture|Sous-préfecture|pick+','type|Type|pick:Individuel,Collectif,Immatriculation,Bail emphytéotique,Délimitation de territoire','demandeur|Demandeur|ref:contacts','femme|Femme bénéficiaire|bool','surface|Surface (ha)|num','etape|Étape|pick:Demande,Enquête,Constat,Publicité,Validation CGFR,Signature,Délivré,Immatriculation,Rejeté',
        'operateur|Opérateur agréé|text','ota|Fiche de l’opérateur|ref:operateurs','agrement|Agrément|calc:tag','enquete|Enquête ouverte le|date','publicite|Publicité débutée le|date','fin|Fin de publicité|calc:date','reste|Jours restants|calc:num','oppositions|Oppositions ouvertes|calc:num','delivre|Délivré le|date','numero|N° de certificat|text','blocs|Blocs|calc:num','couvert|Surface des blocs (ha)|calc:num','controle|Reste à faire|calc:text','note|Observations|long'],
      stage:'etape',calc:{agrement:(r,c)=>{const o=c.rows('operateurs').find(x=>x.id===r.ota);return o?agreed(o,r.enquete||c.today):''},blocs:(r,c)=>countBy(c,'blocs','rural',r.id)||null,couvert:(r,c)=>{const n=sumBy(c,'blocs','rural',r.id,'surface');return n?Math.round(n*100)/100:null},controle:(r,c)=>ruralGaps(r,c).join(', '),fin:ruralEnd,reste:(r,c)=>r.publicite?Math.max(0,days(c.today,ruralEnd(r))):null,oppositions:(r,c)=>(c.index('oppositions','rural').get(r.id)||[]).filter(o=>o.etat!=='Levée').length}},
    {key:'ayants',group:'rural',title:'Ayants droit & comités',one:'une personne',hint:'Membres de famille, mandataires, comités villageois et autorités.',
      cols:['nom*|Nom complet|text','qualite|Qualité|pick:Ayant droit,Mandataire de famille,Héritier,Chef de village,Notable,Membre CVGFR,Président CGFR,Sous-préfet,Témoin,Riverain','rural|Dossier rural|ref:ruraux','village|Village|pick+','telephone|Téléphone|text','sexe|Sexe|pick:F,M','parts|Parts|num','present|Présent au constat|bool','signature|PV signé le|date','note|Observations|text']},
    {key:'cultures',group:'rural',title:'Cultures & indemnités',one:'une culture',hint:'Indemnité indicative · surface × barème retenu × taux d’état. Saisissez le barème officiel applicable.',
      cols:['culture*|Culture|pick+:Cacao,Hévéa,Palmier à huile,Anacarde,Café,Teck,Coco,Banane plantain,Manioc','rural|Dossier rural|ref:ruraux','parcelle|Parcelle|ref:parcelles','exploitant|Exploitant|text','surface|Surface (ha)|num','plantation|Année de plantation|num','age|Âge (ans)|calc:num','bareme|Barème (FCFA/ha)|money','etat|Taux d’état (%)|num','indemnite|Indemnité indicative|calc:money','note|Observations|text'],
      calc:{age:(r,c)=>r.plantation?Math.max(0,Number(c.today.slice(0,4))-r.plantation):null,indemnite:r=>r.surface&&r.bareme?Math.round(r.surface*r.bareme*(has(r.etat)?r.etat:100)/100):null}},
    {key:'agraires',group:'rural',title:'Contrats agraires',one:'un contrat',hint:'Baux ruraux, métayage et planter-partager.',
      cols:['objet*|Objet|text','type|Type|pick:Bail rural,Métayage,Planter-partager,Bail emphytéotique','proprietaire|Propriétaire|ref:contacts','exploitant|Exploitant|text','surface|Surface (ha)|num','debut|Début|date','fin|Fin|date','statut|Validité|calc:tag','redevance|Redevance annuelle|money','partage|Part du propriétaire (%)|num','note|Clauses|long'],calc:{statut:(r,c)=>expiry(r.fin,c,90)}},

    {key:'ventes',group:'commercial',title:'Ventes échelonnées',one:'une vente',hint:'Échéancier mensuel calculé. L’encaissé provient du registre Règlements.',
      cols:['reference*|Référence|text','client|Acquéreur|ref:contacts','lot|Lot|ref:lots','date|Date|date','prix|Prix (FCFA)|money','apport|Apport (FCFA)|money','mois|Mensualités|num','mensualite|Mensualité|calc:money','encaisse|Encaissé|calc:money','solde|Solde|calc:money','exigible|En retard|calc:money','paiement|Paiement|calc:tag','campagne|Campagne de remise|ref:campagnes','public|Prix public (FCFA)|money','etat|Contrat|pick:Option,Réservation,Promesse,Vente définitive,Désistement','expiration|Option jusqu’au|date','heure|Heure limite|text','acompte|Acompte attendu (FCFA)|money','option|Option|calc:tag','vendeur|Vendu par|ref:personnel','canal|Canal|pick+:'+CANAUX,'apporteur|Apporteur|text','taux|Commission (%)|num','commission|Commission|calc:money','clos|Désistement le|date','motif|Motif du désistement|text','note|Observations|long'],
      validate:times('heure'),
      // Un lot ne peut pas porter deux ventes en cours, ni être vendu pendant une réserve du promoteur.
      guard(r,{old,rows}){
        if(!r.lot||r.etat==='Désistement'||old&&old.lot===r.lot&&(old.etat==='Désistement')===(r.etat==='Désistement'))return
        const c=context(['ventes','reglements'].flatMap(k=>rows(k).map(({id,...cells})=>({id,sheet:k,cells}))),new Date().toISOString().slice(0,10)),other=c.rows('ventes').find(x=>x.id!==r.id&&x.lot===r.lot&&activeSale(x,c))
        if(other)fail('Ce lot porte déjà la vente '+other.reference+' ('+(other.etat||'en cours')+').')
        if(rows('reserves').some(x=>x.lot===r.lot&&x.etat!=='Libérée'))fail('Ce lot est en réserve foncière. Libérez-le avant de le vendre.')
      },
      stage:'etat',report:'echeancier',calc:{option:(r,c)=>optionState(r,c),mensualite:r=>schedule(r)[0]?.amount??null,encaisse:(r,c)=>sumBy(c,'reglements','vente',r.id,'montant'),solde:(r,c)=>num(r.prix)-sumBy(c,'reglements','vente',r.id,'montant'),
        exigible:(r,c)=>r.etat==='Désistement'?0:Math.max(0,saleDue(r,c)-sumBy(c,'reglements','vente',r.id,'montant')),
        paiement:(r,c)=>{const p=sumBy(c,'reglements','vente',r.id,'montant');return r.etat==='Désistement'?'Annulé':r.prix&&p>=r.prix?'Soldé':saleDue(r,c)>p?'En retard':'À jour'},commission:r=>r.prix&&r.taux?Math.round(r.prix*r.taux/100):null}},
    {key:'attentes',group:'commercial',title:'Demandes de terrain',one:'une demande',hint:'Liste d’attente par commune, surface et budget. L’écran Demandes et lots libres la rapproche des lots vendables.',
      cols:['demandeur*|Demandeur|text','client|Client|ref:contacts','telephone|Téléphone|text','courriel|Courriel|text','commune|Commune|pick+:'+COMMUNES,'surface|Surface minimale (m²)|num','budget|Budget maximal (FCFA)|money','date|Demande du|date','etat|Suivi|pick:En attente,Lot proposé,Visite prévue,Satisfaite,Abandonnée','agent|Suivi par|ref:personnel','lot|Lot proposé|ref:lots','origine|Origine|pick+:'+CANAUX,'apporteur|Apporteur|text','accord|Accord pour être rappelé|date','lat|Latitude|coord','lon|Longitude|coord','note|Observations|long'],stage:'etat',dates:['date']},
    {key:'travaux',group:'commercial',title:'Travaux VRD',one:'un poste',hint:'Budget, engagé et avancement par poste de viabilisation.',
      cols:['poste*|Poste|pick+:Décapage,Ouverture de voies,Reprofilage,Assainissement,Adduction d’eau,Électrification,Bornage,Clôture','programme|Lotissement|ref:developments','entreprise|Entreprise|text','budget|Budget (FCFA)|money','engage|Engagé (FCFA)|money','ecart|Reste au budget|calc:money','avancement|Avancement (%)|num','debut|Commencé le|date','constat|Avancement constaté le|date','fin|Fin prévue|date','estimee|Fin estimée|calc:date','derive|Retard estimé (jours)|calc:num','etat|État|pick:À lancer,En cours,Réceptionné,Suspendu','alerte|Alerte|calc:tag','note|Observations|text'],
      validate:r=>{if(r.debut&&r.constat&&r.constat<r.debut)fail('L’avancement est constaté avant le début des travaux.')},
      stage:'etat',calc:{ecart:r=>num(r.budget)-num(r.engage),alerte:(r,c)=>r.budget&&num(r.engage)>r.budget?'Budget dépassé':r.etat!=='Réceptionné'&&r.fin&&r.fin<c.today?'En retard':r.fin&&paceEnd(r)>r.fin?'Retard probable':r.budget&&r.etat==='En cours'&&num(r.avancement)>=10&&num(r.engage)/num(r.avancement)*100>r.budget*1.1?'Budget sous tension':'',
        estimee:r=>paceEnd(r)||null,derive:r=>{const end=r.fin&&paceEnd(r);return end?Math.max(0,days(r.fin,end)):null}}},
    {key:'operations',group:'commercial',title:'Bilan d’opération',one:'une opération',hint:'Coût de revient au m² cessible et marge prévisionnelle.',
      cols:['nom*|Opération|text','programme|Lotissement|ref:developments','terrain|Acquisition|money','topo|Topographie|money','taxes|Taxes|money','vrd|Travaux VRD|money','commercial|Frais commerciaux|money','cessible|Surface cessible (m²)|num','village|Part du village (%)|num','prix|Prix de vente au m²|money','cout|Coût total|calc:money','revient|Revient au m²|calc:money','recettes|Recettes de l’aménageur|calc:money','marge|Marge|calc:money','taux|Marge (%)|calc:pct'],
      calc:(()=>{const cost=r=>['terrain','topo','taxes','vrd','commercial'].reduce((n,k)=>n+num(r[k]),0),own=r=>num(r.cessible)*(1-num(r.village)/100),income=r=>Math.round(own(r)*num(r.prix))
        return {cout:cost,revient:r=>own(r)?Math.round(cost(r)/own(r)):null,recettes:income,marge:r=>income(r)-cost(r),taux:r=>income(r)?(income(r)-cost(r))/income(r)*100:null}})()},
    {key:'marches',group:'commercial',title:'Appels d’offres',one:'un appel d’offres',hint:'Marchés publics et privés, pièces et cautions.',
      cols:['objet*|Objet|text','maitre|Maître d’ouvrage|text','limite|Date limite|date','delai|Échéance|calc:tag','montant|Montant (FCFA)|money','caution|Caution (FCFA)|money','etat|État|pick:Repéré,En préparation,Déposé,Gagné,Perdu','motif|Motif de perte|text','note|Pièces à réunir|long'],stage:'etat',calc:{delai:(r,c)=>['Déposé','Gagné','Perdu'].includes(r.etat)?'':expiry(r.limite,c,10)}},

    {key:'groupements',group:'commercial',title:'Groupements d’acquéreurs',one:'un groupement',hint:'Mutuelles, coopératives et entreprises qui achètent plusieurs lots pour leurs membres.',
      cols:['nom*|Groupement|text','type|Type|pick:Mutuelle,Coopérative,Entreprise,Association,Famille','responsable|Responsable|ref:contacts','programme|Lotissement|ref:developments','lots|Lots souhaités|num','cotisation|Cotisation par membre (FCFA)|money','membres|Membres|calc:num','promis|Total attendu|calc:money','verse|Total versé|calc:money','reste|Reste à verser|calc:money','etat|État|pick:En constitution,Engagé,Soldé,Dissous','note|Conditions|long'],
      stage:'etat',calc:{membres:(r,c)=>countBy(c,'adherents','groupement',r.id),promis:(r,c)=>countBy(c,'adherents','groupement',r.id)*num(r.cotisation),verse:(r,c)=>sumBy(c,'adherents','groupement',r.id,'verse'),reste:(r,c)=>countBy(c,'adherents','groupement',r.id)*num(r.cotisation)-sumBy(c,'adherents','groupement',r.id,'verse')}},
    {key:'adherents',group:'commercial',title:'Membres des groupements',one:'un membre',hint:'Cumul versé par membre et lot attribué.',
      cols:['nom*|Membre|text','groupement*|Groupement|ref:groupements','client|Fiche client|ref:contacts','telephone|Téléphone|text','verse|Versé (FCFA)|money','reste|Reste|calc:money','lot|Lot attribué|ref:lots','note|Observations|text'],calc:{reste:(r,c)=>num(c.rows('groupements').find(g=>g.id===r.groupement)?.cotisation)-num(r.verse)}},

    {key:'copros',group:'copropriete',title:'Copropriétés',one:'une copropriété',hint:'Un immeuble, sa base de tantièmes et son budget. Le règlement de copropriété doit être établi par un notaire.',
      cols:['nom*|Copropriété|text','programme|Lotissement|ref:developments','parcelle|Parcelle|ref:parcelles','commune|Commune|pick+:'+COMMUNES,'syndic|Syndic|text','mandat|Mandat jusqu’au|date','validite|Mandat|calc:tag','base|Base de tantièmes|num','lots|Lots|calc:num','retenus|Tantièmes retenus|calc:num','controle|Répartition|calc:tag','budget|Budget annuel (FCFA)|money','fonds|Fonds de travaux (% du budget)|num','annuel|Appel annuel total|calc:money','solde|Reste à recouvrer|calc:money','note|Observations|long'],
      validate:r=>{if(has(r.base)&&(!Number.isInteger(r.base)||r.base<100||r.base>1000000))fail('Base de tantièmes attendue entre 100 et 1 000 000.')},
      calc:{validite:(r,c)=>expiry(r.mandat,c,90),lots:(r,c)=>countBy(c,'coprolots','copro',r.id),retenus:shareTotal,controle:(r,c)=>{const n=shareTotal(r,c),b=num(r.base)||10000;return !n?'À compléter':n===b?'Complète':n>b?'Dépassée':'À compléter'},
        annuel:r=>r.budget?Math.round(r.budget*(1+num(r.fonds)/100)):null,solde:(r,c)=>(c.index('coprolots','copro').get(r.id)||[]).reduce((n,l)=>n+(c.index('appels','lot').get(l.id)||[]).reduce((m,a)=>m+num(a.montant)-num(a.regle),0),0)}},
    {key:'coprolots',group:'copropriete',title:'État de division',one:'un lot de copropriété',hint:'Lots privatifs et tantièmes. La proposition pondère la surface par le coefficient ; le géomètre-expert retient la valeur définitive.',
      cols:['numero*|Lot n°|text','copro*|Copropriété|ref:copros','batiment|Bâtiment|text','etage|Étage|text','nature|Nature|pick:Appartement,Commerce,Bureau,Cave,Parking,Jardin privatif,Local technique','description|Description|text','surface|Surface privative (m²)|num','coefficient|Coefficient|num','propose|Tantièmes proposés|calc:num','tantiemes|Tantièmes retenus|num','quote|Quote-part (%)|calc:pct','proprietaire|Copropriétaire|ref:contacts','voix|Droit de vote suspendu|bool','note|Observations|text'],
      group1:'nature',validate:r=>{if(has(r.tantiemes)&&!Number.isInteger(r.tantiemes))fail('Tantièmes entiers attendus.')},
      calc:{propose:proposed,quote:(r,c)=>has(r.tantiemes)?r.tantiemes/base(r,c)*100:null}},
    {key:'appels',group:'copropriete',title:'Appels de fonds',one:'un appel',hint:'Appels par lot selon les tantièmes retenus. L’écran Copropriétés les prépare en une fois.',finance:true,
      cols:['objet*|Objet|text','lot*|Lot de copropriété|ref:coprolots','nature|Nature|pick:Charges courantes,Fonds de travaux,Travaux votés,Régularisation','date|Appelé le|date','echeance|Échéance|date','montant*|Montant (FCFA)|money','regle|Réglé (FCFA)|money','reste|Reste|calc:money','suivi|Suivi|calc:tag','note|Observations|text'],
      validate:r=>{if(num(r.regle)>num(r.montant))fail('Le montant réglé dépasse l’appel.')},
      calc:{reste:r=>num(r.montant)-num(r.regle),suivi:(r,c)=>num(r.montant)<=num(r.regle)?'Soldé':r.echeance&&r.echeance<c.today?'En retard':'À échoir'}},
    {key:'assemblees',group:'copropriete',title:'Assemblées générales',one:'une assemblée',hint:'Convocation, présence et procès-verbal. Fixez le délai et le quorum prévus par votre règlement.',
      cols:['objet*|Assemblée|text','copro*|Copropriété|ref:copros','type|Type|pick:Ordinaire,Extraordinaire','date|Date|date','heure|Heure|text','lieu|Lieu|text','convocation|Convoquée le|date','delai|Délai requis (jours)|num','respect|Convocation|calc:tag','presents|Tantièmes présents ou représentés|num','quorum|Quorum requis (%)|num','atteint|Quorum|calc:tag','resolutions|Résolutions|calc:num','etat|État|pick:À convoquer,Convoquée,Tenue,PV signé,Annulée','note|Ordre du jour|long'],
      stage:'etat',locked:r=>r.etat==='PV signé',validate:times('heure'),calc:{respect:(r,c)=>!r.date?'':!r.convocation?'À envoyer':has(r.delai)&&days(r.convocation,r.date)<r.delai?'Délai trop court':'Conforme',atteint:(r,c)=>has(r.presents)&&has(r.quorum)?r.presents/base(r,c)*100>=r.quorum?'Atteint':'Non atteint':'',resolutions:(r,c)=>countBy(c,'votes','assemblee',r.id)}},
    {key:'votes',group:'copropriete',title:'Résolutions & votes',one:'une résolution',hint:'Voix en tantièmes. Le résultat applique la majorité choisie, à vérifier dans votre règlement.',
      cols:['resolution*|Résolution|text','assemblee*|Assemblée|ref:assemblees','majorite|Majorité|pick:Simple des voix exprimées,Absolue de tous les tantièmes,Deux tiers de tous les tantièmes,Unanimité','pour|Pour|num','contre|Contre|num','abstention|Abstention|num','resultat|Résultat|calc:tag','note|Texte adopté|long'],
      validate:r=>{for(const k of ['pour','contre','abstention'])if(has(r[k])&&!Number.isInteger(r[k]))fail('Voix entières attendues.')},
      calc:{resultat:(r,c)=>{if(!has(r.pour)&&!has(r.contre)||!r.majorite)return '';const a=c.rows('assemblees').find(x=>x.id===r.assemblee),b=a?base(a,c):10000
        if(num(r.pour)+num(r.contre)+num(r.abstention)>b)return 'Voix à corriger'
        return (r.majorite.startsWith('Simple')?num(r.pour)>num(r.contre):r.majorite.startsWith('Absolue')?num(r.pour)*2>b:r.majorite.startsWith('Deux')?num(r.pour)*3>=2*b:num(r.pour)===b)?'Adoptée':'Rejetée'}}},
    {key:'contrats',group:'copropriete',title:'Assurances & contrats',one:'un contrat',hint:'Assurances d’immeuble, prestataires et entretien. L’alerte tient compte du préavis.',
      cols:['objet*|Objet|text','nature|Nature|pick:Multirisque immeuble,Loyers impayés,Responsabilité professionnelle,Gardiennage,Nettoyage,Ascenseur,Groupe électrogène,Piscine,Espaces verts,Entretien,Autre','copro|Copropriété|ref:copros','prestataire|Assureur ou prestataire|text','numero|N° de police ou de contrat|text','debut|Début|date','fin|Fin|date','preavis|Préavis (jours)|num','echeance|Décider avant le|calc:date','suivi|Suivi|calc:tag','montant|Coût annuel (FCFA)|money','reconduction|Tacite reconduction|bool','note|Garanties et obligations|long'],
      calc:{echeance:r=>r.fin?addDays(r.fin,-num(r.preavis)):'',suivi:(r,c)=>!r.fin?'':r.fin<c.today?r.reconduction?'Reconduit':'Expiré':days(c.today,addDays(r.fin,-num(r.preavis)))<=30?'À renouveler':'Valide'}},

    {key:'factures',group:'finances',title:'Devis & factures',one:'une pièce',hint:'Honoraires et débours séparés. Ce registre ne transmet pas de facture normalisée à la DGI.',finance:true,
      cols:['reference*|Référence|text','type|Type|pick:Devis,Facture,Avoir','client|Client|ref:contacts','dossier|Dossier|ref:dossiers','prestation|Prestation|pick+:Bornage,Morcellement,Dossier technique,ACD,Lotissement,Expertise,VRD,Foncier rural','date|Date|date','echeance|Échéance|date','ht|Honoraires HT|money','remise|Remise (%)|num','tva|TVA (%)|num','airsi|AIRSI (%)|num','airsibase|Base de l’AIRSI|pick:Montant TTC,Montant HT','debours|Débours (FCFA)|money','total|Total TTC|calc:money','encaisse|Encaissé|calc:money','reste|Reste dû|calc:money','age|Ancienneté|calc:tag','etat|État|pick:Brouillon,Envoyé,Accepté,Refusé,Émise,Annulée','fne|N° de facture normalisée (FNE)|text','vendeur|Suivi commercial|ref:personnel','canal|Canal|pick+:'+CANAUX,'origine|Facture d’origine|ref:factures','arrete|Pénalités arrêtées au|date','note|Observations|text'],
      validate:r=>{if(num(r.airsi)&&!r.airsibase)fail('Choisissez la base de l’AIRSI avec votre expert-comptable.');if(r.origine&&r.origine===r.id)fail('Une pièce ne peut pas être sa propre origine.')},
      stage:'etat',report:'facture',calc:{total:r=>r.type==='Avoir'?-ttc(r):ttc(r),encaisse:(r,c)=>sumBy(c,'reglements','facture',r.id,'montant'),reste:(r,c)=>r.type==='Facture'&&r.etat!=='Annulée'?ttc(r)-sumBy(c,'reglements','facture',r.id,'montant')-credited(r,c):0,
        age:(r,c)=>{if(r.type!=='Facture'||r.etat==='Annulée')return '';const left=ttc(r)-sumBy(c,'reglements','facture',r.id,'montant')-credited(r,c);if(left<=0)return 'Soldée';if(!r.echeance||r.echeance>=c.today)return 'À échoir';const n=days(r.echeance,c.today);return n<=30?'1 à 30 j':n<=60?'31 à 60 j':n<=90?'61 à 90 j':'Plus de 90 j'}}},
    {key:'reglements',group:'finances',title:'Règlements',one:'un règlement',hint:'Un règlement est définitif. Pour l’annuler, saisissez un montant négatif avec un motif.',finance:true,final:true,
      cols:['reference*|N° de reçu ou référence|text','date*|Date|date','facture|Facture|ref:factures','vente|Vente de lot|ref:ventes','client|Client|ref:contacts','montant*|Montant (FCFA)|money','mode*|Mode|pick:Espèces,Virement,Chèque,Mobile Money (constaté),Paiement en ligne (Paystack)','motif|Motif d’annulation|text'],
      validate:r=>{if(!r.montant)fail('Montant non nul requis.');if(!r.facture===!r.vente)fail('Rattachez le règlement à une facture ou à une vente.');if(r.montant<0&&!r.motif)fail('Motif requis pour une annulation.')}},
    {key:'depenses',group:'finances',title:'Frais & débours',one:'des frais',hint:'Frais de mission et avances payées pour le compte des clients.',finance:true,
      cols:['objet*|Objet|text','nature|Nature|pick:Débours client,Carburant,Péage,Hébergement,Per diem,Main-d’œuvre,Location,Sous-traitance,Fournitures,Salaires et charges,Loyer et charges,Impôts et taxes,Publicité,Assurance,Banque,Télécommunications,Acquisition foncière,Autre','dossier|Dossier|ref:dossiers','mission|Mission|ref:missions','programme|Lotissement|ref:developments','activite|Activité|pick:'+ACTIVITES,'canal|Canal d’acquisition|pick+:'+CANAUX,'date|Date|date','montant|Montant (FCFA)|money','taxe|TVA récupérable (FCFA)|money','commande|Commande réglée|ref:commandes','compte|Compte débité|ref:comptes','paye|Payé le|date','agent|Payé par|ref:personnel','justificatif|Justificatif reçu|bool','etat|État|pick:À valider,Validé,Refusé,Remboursé','photo|Photo du reçu (empreinte)|text','note|Observations|text'],hide:['photo'],stage:'etat',
      validate:r=>{mark(r);if(num(r.taxe)>Math.abs(num(r.montant)))fail('La TVA récupérable dépasse le montant.')}},

    {key:'grilles',group:'commercial',title:'Prix des lots',one:'une règle de prix',hint:'Prix au m² et majorations par lotissement. Une ligne avec un îlot passe avant la ligne générale du lotissement.',
      cols:['nom*|Règle|text','lotissement*|Lotissement|ref:developments','ilot|Îlot, vide pour tous|text','base*|Prix au m² (FCFA)|money','angle|Lot d’angle (%)|num','voie|Bordure de grande voie (%)|num','arrondi|Arrondi (FCFA)|money','actif|Actif|bool','note|Observations|text'],
      validate:r=>{for(const k of ['angle','voie'])if(has(r[k])&&(r[k]<-90||r[k]>300))fail('Majoration attendue entre -90 et 300 %.')}},
    {key:'campagnes',group:'commercial',title:'Campagnes de remise',one:'une campagne',hint:'Remises limitées dans le temps. Le serveur contrôle les dates, le paiement, le plafond et le prix de chaque vente rattachée.',
      cols:['nom*|Campagne|text','lotissement|Lotissement, vide pour tous|ref:developments','debut*|Début|date','fin*|Fin|date','remise*|Remise (%)|num','condition|Condition|pick:Paiement comptant,Tous les paiements','plafond|Nombre de lots au maximum|num','suivi|Suivi|calc:tag','ventes|Ventes rattachées|calc:num','accordee|Remises accordées|calc:money','note|Conditions|long'],
      validate:r=>{if(r.fin<r.debut)fail('La fin précède le début de la campagne.');if(!(r.remise>0&&r.remise<=90))fail('Remise attendue entre 0 et 90 %.')},
      calc:{suivi:(r,c)=>r.debut>c.today?'À venir':r.fin<c.today?'Terminée':r.plafond&&promo(r,c).length>=r.plafond?'Complète':'En cours',ventes:(r,c)=>promo(r,c).length,accordee:(r,c)=>promo(r,c).reduce((n,v)=>n+Math.max(0,num(v.public)-num(v.prix)),0)}},
    {key:'tarifs',group:'finances',title:'Grille tarifaire',one:'un tarif',hint:'Vos prix HT. Le simulateur d’honoraires additionne le forfait et les quantités, sans descendre sous le minimum.',
      cols:['prestation*|Prestation|text','zone|Zone|pick:Toutes,Abidjan,Intérieur,Rural','forfait|Forfait (FCFA)|money','m2|Par m² (FCFA)|num','hectare|Par hectare (FCFA)|money','lot|Par lot (FCFA)|money','borne|Par borne (FCFA)|money','km|Par km (FCFA)|money','minimum|Minimum (FCFA)|money','tranches|Barème par tranches de valeur (jusqu’à ; %)|long','autorite|Tribunal, banque ou cabinet|text','source|Référence du barème|text','actif|Actif|bool','note|Conditions|text']},
    {key:'garanties',group:'finances',title:'Retenues de garantie',one:'une retenue',hint:'Retenues sur marchés publics ou travaux, libérables après le délai de garantie.',finance:true,
      cols:['objet*|Marché ou travaux|text','marche|Appel d’offres|ref:marches','client|Client|ref:contacts','montant|Montant des travaux (FCFA)|money','taux|Retenue (%)|num','retenue|Retenue|calc:money','reception|Réception provisoire|date','mois|Garantie (mois)|num','liberation|Libérable le|calc:date','recu|Libérée le|date','suivi|Suivi|calc:tag','note|Réserves|long'],
      calc:{retenue:r=>r.montant&&r.taux?Math.round(r.montant*r.taux/100):null,liberation:r=>r.reception&&has(r.mois)?addMonths(r.reception,Math.trunc(r.mois)):'',suivi:(r,c)=>r.recu?'Libérée':!r.reception||!has(r.mois)?'En cours':addMonths(r.reception,Math.trunc(r.mois))<=c.today?'À réclamer':'En garantie'}},
    {key:'objectifs',group:'finances',title:'Objectifs annuels',one:'un objectif',hint:'Un objectif par année, pour l’agence ou pour un lotissement. Le réalisé vient des registres.',finance:true,
      cols:['nom*|Objectif|text','annee*|Année|num','lotissement|Lotissement|ref:developments','periode|Mois (1 à 12)|num','vendeur|Vendeur|ref:personnel','encaissement|Encaissements visés (FCFA)|money','ventes|Ventes visées (FCFA)|money','lots|Lots à vendre|num','dossiers|Dossiers à obtenir|num','note|Observations|text'],
      validate:r=>{if(!Number.isInteger(r.annee)||r.annee<2000||r.annee>2100)fail('Année attendue, par exemple 2026.');if(!r.encaissement&&!r.lots&&!r.dossiers&&!r.ventes)fail('Indiquez au moins un objectif chiffré.');if(has(r.periode)&&(!Number.isInteger(r.periode)||r.periode<1||r.periode>12))fail('Mois de 1 à 12.');if((r.periode||r.vendeur)&&(r.encaissement||r.dossiers))fail('Par mois ou par vendeur, fixez des lots ou un montant de ventes.');if(r.lotissement&&r.dossiers)fail('Les dossiers à obtenir se fixent pour toute l’agence.')}},
    {key:'comparables',group:'expertise',title:'Transactions comparables',one:'une transaction',hint:'Références de prix observées par l’agence. Notez toujours la source.',
      cols:['reference*|Référence|text','commune|Commune|pick+:'+COMMUNES,'quartier|Quartier|text','type|Type|pick:Terrain nu,Villa,Appartement,Immeuble,Commerce,Terrain agricole','titre|Titre|pick:'+TITRES,'surface|Surface (m²)|num','prix|Prix (FCFA)|money','prixm2|Prix au m²|calc:money','date|Date|date','source|Source|text','note|Observations|text'],calc:{prixm2:r=>r.prix&&r.surface?Math.round(r.prix/r.surface):null}},
    {key:'expertises',group:'expertise',title:'Évaluations',one:'une évaluation',hint:'La comparaison utilise le prix médian de la commune et du type choisis. Le rapport doit être signé par l’expert compétent.',
      cols:['objet*|Objet|text','parcelle|Parcelle|ref:parcelles','client|Demandeur|ref:contacts','commune|Commune|pick+:'+COMMUNES,'type|Type|pick:Terrain nu,Villa,Appartement,Immeuble,Commerce,Terrain agricole','surface|Surface (m²)|num','references|Comparables|calc:num','median|Prix médian au m²|calc:money','ajustement|Ajustement (%)|num','cstanding|Coefficient standing (%)|num','cvetuste|Coefficient vétusté (%)|num','cemplacement|Coefficient emplacement (%)|num','cvue|Coefficient vue (%)|num','ctitre|Coefficient titre (%)|num','titre|Titre du bien|pick:'+TITRES,'effet|Effet du titre appliqué (%)|calc:num','coefficient|Coefficient global|calc:num','comparaison|Par comparaison|calc:money','loyer|Loyer annuel net|money','taux|Taux de capitalisation (%)|num','capitalisation|Par capitalisation|calc:money','bati|Surface bâtie (m²)|num','construction|Coût neuf au m²|money','vetuste|Vétusté (%)|num','remplacement|Bâti déprécié|calc:money','equipements|Aménagements dépréciés|calc:money','terrain|Valeur du terrain nu (FCFA)|money','cout|Par le coût|calc:money','retenue|Valeur retenue par l’expert (FCFA)|money','marche|Valeur de marché|calc:money','assurable|Valeur assurable|calc:money','decote|Décote vente forcée (%)|num','liquidation|Valeur de liquidation|calc:money','conteste|Contre-expertise de|ref:expertises','divergence|Écart avec ce rapport|calc:pct','auteur|Rapport établi par|ref:personnel','relecteur|Relu par|ref:personnel','agrement|N° d’agrément du relecteur|text','relule|Relu le|date','avis|Avis du relecteur|long','portefeuille|Portefeuille|ref:portefeuilles','date|Date de valeur|date','etat|État|pick:Brouillon,En relecture,Validée','gel|Valeurs enregistrées|calc:tag','remplace|Remplace le rapport|ref:expertises','note|Hypothèses|long'],
      validate:r=>{if(r.relecteur&&r.relecteur===r.auteur)fail('La relecture revient à une autre personne que l’auteur.');if(r.etat==='Validée'&&r.relecteur&&(!r.relule||!r.agrement))fail('Indiquez la date de relecture et le n° d’agrément du relecteur.')},
      locked:r=>r.etat==='Validée'&&(!!r.instantane||!!r.relecteur),sealed:r=>!!r.instantane,unlock:{etat:['En relecture']},free:['portefeuille'],
      stage:'etat',report:'expertise',calc:(()=>{
        const peers=(r,c)=>c.index('comparables',x=>x.prix&&x.surface?plain(x.commune)+'/'+x.type:null).get(plain(r.commune)+'/'+r.type)||[]
        const mid=(r,c)=>{const v=peers(r,c).map(x=>x.prix/x.surface).sort((a,b)=>a-b),n=v.length;return n?Math.round(n%2?v[(n-1)/2]:(v[n/2-1]+v[n/2])/2):null}
        const value=(r,c)=>{const m=mid(r,c);return m&&r.surface?Math.round(m*r.surface*(1+num(r.ajustement)/100)*factor(r,c)):null}
        const fitted=(r,c,k)=>(c.index('amenagements','expertise').get(r.id)||[]).reduce((n,a)=>n+num(c.get('amenagements',k,a)),0)
        const built=r=>r.bati&&r.construction?Math.round(r.bati*r.construction*(1-num(r.vetuste)/100)):null,income=r=>r.loyer&&r.taux?Math.round(r.loyer/r.taux*100):null
        const cost=(r,c)=>{const b=built(r),f=fitted(r,c,'valeur');return b===null&&!f?null:num(r.terrain)+num(b)+f},market=(r,c)=>r.instantane?r.instantane.valeurs.marche:r.retenue||value(r,c)||income(r)||cost(r,c)||null
        // Une évaluation validée rend les valeurs enregistrées ce jour-là, jamais un nouveau calcul.
        const kept=o=>({...Object.fromEntries(Object.entries(o).map(([k,fn])=>[k,(r,c)=>r.instantane?r.instantane.valeurs[k]??null:fn(r,c)])),gel:(r,c)=>r.etat!=='Validée'?'':!r.instantane?'Non figées':valuationDrift(r,c).length?'Figées, sources modifiées':'Figées'})
        return kept({references:(r,c)=>peers(r,c).length,median:mid,comparaison:value,capitalisation:r=>r.loyer&&r.taux?Math.round(r.loyer/r.taux*100):null,
          remplacement:r=>r.bati&&r.construction?Math.round(r.bati*r.construction*(1-num(r.vetuste)/100)):null,effet:titleEffect,coefficient:(r,c)=>Math.round((1+num(r.ajustement)/100)*factor(r,c)*1e4)/1e4,equipements:(r,c)=>fitted(r,c,'valeur')||null,cout:cost,marche:market,assurable:(r,c)=>{const n=num(r.bati)*num(r.construction)+fitted(r,c,'neuf');return n?Math.round(n):null},
          liquidation:(r,c)=>{const v=market(r,c);return v&&has(r.decote)?Math.round(v*(1-r.decote/100)):null},
          divergence:(r,c)=>{const first=r.conteste&&r.conteste!==r.id&&c.rows('expertises').find(x=>x.id===r.conteste),a=first&&market(first,c),b=market(r,c);return a&&b?(b-a)/a*100:null}})})()},
    {key:'droits',group:'expertise',title:'Usufruit & emphytéose',one:'une évaluation de droit',hint:'Valeur indicative d’un droit démembré ou d’un bail de longue durée. Saisissez le barème fiscal ou le taux applicable.',
      cols:['objet*|Objet|text','parcelle|Parcelle|ref:parcelles','client|Demandeur|ref:contacts','droit*|Droit évalué|pick:Usufruit,Nue-propriété,Droit du preneur emphytéotique,Droit du bailleur emphytéotique','pleine|Valeur en pleine propriété (FCFA)|money','bareme|Part de l’usufruit au barème (%)|num','redevance|Redevance annuelle (FCFA)|money','loyer|Valeur locative annuelle (FCFA)|money','annees|Années restantes|num','taux|Taux d’actualisation (%)|num','valeur|Valeur du droit|calc:money','etat|État|pick:Brouillon,En relecture,Validée','note|Hypothèses|long'],
      stage:'etat',calc:{valeur:r=>{
        if(r.droit==='Usufruit'||r.droit==='Nue-propriété')return r.pleine&&has(r.bareme)?Math.round(r.pleine*(r.droit==='Usufruit'?r.bareme:100-r.bareme)/100):null
        if(!r.annees||!has(r.taux))return null
        if(r.droit==='Droit du preneur emphytéotique')return has(r.loyer)&&has(r.redevance)?Math.round(Math.max(0,annuity(r.loyer-r.redevance,r.taux,r.annees))):null
        return r.pleine&&has(r.redevance)?Math.round(annuity(r.redevance,r.taux,r.annees)+r.pleine*(1+r.taux/100)**-r.annees):null}}},

    {key:'missions',group:'moyens',title:'Missions terrain',one:'une mission',hint:'Planning des brigades. Un chevauchement de personne, de véhicule ou d’instrument est signalé.',
      cols:['objet*|Objet|text','dossier|Dossier|ref:dossiers','parcelle|Parcelle|ref:parcelles','debut|Début|date','fin|Fin|date','chef|Chef de brigade|ref:personnel','operateur|Opérateur|ref:personnel','portemire|Porte-mire|ref:personnel','chauffeur|Chauffeur|ref:personnel','renfort|Renfort|ref:personnel','equipe|Autres personnes|text','materiel|Instrument|ref:materiel','vehicule|Véhicule|ref:vehicules','budget|Budget (FCFA)|money','depense|Dépensé|calc:money','conflit|Planning|calc:tag','etat|État|pick:Planifiée,En cours,Terminée,Annulée','incident|Incident|pick:Aucun,Opposition d’un tiers,Terrain inaccessible,Borne détruite,Sécurité','note|Consignes|long'],
      stage:'etat',dates:['debut','fin'],report:'mission',calc:{depense:(r,c)=>sumBy(c,'depenses','mission',r.id,'montant'),
        conflit:(r,c)=>{if(!r.debut||['Annulée','Terminée'].includes(r.etat))return '';const hit=c.rows('missions').find(o=>o.id!==r.id&&o.debut&&!['Annulée','Terminée'].includes(o.etat)&&o.debut<=(r.fin||r.debut)&&(o.fin||o.debut)>=r.debut&&(['materiel','vehicule'].some(k=>r[k]&&r[k]===o[k])||crewOf(r).some(p=>crewOf(o).includes(p))))
          const away=crewOf(r).flatMap(p=>c.index('absences','personne').get(p)||[]).some(a=>a.etat==='Validée'&&a.debut&&a.debut<=(r.fin||r.debut)&&(a.fin||a.debut)>=r.debut)
          return hit||away?'Conflit':num(r.budget)&&sumBy(c,'depenses','mission',r.id,'montant')>r.budget?'Budget dépassé':'Libre'}}},
    {key:'materiel',group:'moyens',title:'Parc topographique',one:'un appareil',hint:'Étalonnages, garanties, affectations et amortissement linéaire.',
      cols:['nom*|Appareil|text','type|Type|pick:GNSS RTK,Station totale,Niveau,Drone,Théodolite,Tablette,Licence logicielle,Autre','marque|Marque et modèle|text','serie|N° de série|text','etat|État|pick:En stock,Sur le terrain,En maintenance,En panne,Prêté,Perdu','etalonnage|Prochain étalonnage|date','controle|Étalonnage|calc:tag','certificat|N° du certificat d’étalonnage|text','laboratoire|Laboratoire|text','assurance|Assurance jusqu’au|date','couverture|Assurance|calc:tag','achat|Acheté le|date','valeur|Valeur (FCFA)|money','duree|Amortissement (ans)|num','net|Valeur nette|calc:money','emploi|Jours d’emploi|calc:num','coutjour|Coût par jour d’emploi|calc:money','tarif|Valeur d’un jour d’emploi (FCFA)|money','resultat|Résultat|calc:money','agence|Agence|text','note|Observations|text'],
      stage:'etat',calc:{controle:(r,c)=>expiry(r.etalonnage,c),couverture:(r,c)=>expiry(r.assurance,c),net:gearNet,emploi:(r,c)=>gearUse(r,c).jours,coutjour:(r,c)=>{const g=gearUse(r,c);return g.jours&&g.cout!==null?Math.round(g.cout/g.jours):null},resultat:(r,c)=>{const g=gearUse(r,c);return has(r.tarif)&&g.cout!==null?Math.round(g.jours*r.tarif-g.cout):null}}},
    {key:'vehicules',group:'moyens',title:'Véhicules',one:'un véhicule',hint:'Assurance, visite technique, vidange et kilométrage.',
      cols:['immatriculation*|Immatriculation|text','modele|Modèle|text','km|Kilométrage|num','compteur|Dernier compteur relevé|calc:num','vidange|Prochaine vidange (km)|num','entretien|Entretien|calc:tag','assurance|Assurance jusqu’au|date','couverture|Assurance|calc:tag','visite|Visite technique|date','technique|Visite|calc:tag','etat|État|pick:Disponible,En mission,En réparation,Hors service','note|Observations|text'],
      stage:'etat',calc:{compteur:odometer,entretien:(r,c)=>{const km=odometer(r,c);return r.vidange&&km?km>=r.vidange?'À faire':r.vidange-km<=500?'Proche':'À jour':''},couverture:(r,c)=>expiry(r.assurance,c),technique:(r,c)=>expiry(r.visite,c)}},
    {key:'trajets',team:true,group:'moyens',title:'Carnet de bord',one:'un trajet',hint:'Compteur au départ et au retour de chaque mission. Un compteur qui recule est refusé, sauf motif écrit.',
      cols:['objet*|Trajet|text','vehicule*|Véhicule|ref:vehicules','mission|Mission|ref:missions','conducteur|Conducteur|ref:personnel','date*|Date|date','depart*|Compteur au départ (km)|num','retour|Compteur au retour (km)|num','parcouru|Parcouru (km)|calc:num','estime|Distance estimée (km)|num','ecart|Écart avec l’estimation (km)|calc:num','carburant|Carburant (litres)|num','cout|Coût du carburant (FCFA)|money','suivi|Compteur|calc:tag','motif|Motif si le compteur recule|text'],
      validate:r=>{if(has(r.retour)&&r.retour<r.depart)fail('Le compteur recule : '+r.retour.toLocaleString('fr-FR')+' km au retour pour '+r.depart.toLocaleString('fr-FR')+' km au départ.')},
      guard(r,{rows,old}){
        if(old&&['vehicule','date','depart','retour'].every(k=>(old[k]??null)===(r[k]??null)))return
        const list=rows('trajets').filter(x=>x.vehicule===r.vehicule&&x.id!==r.id),last=lastReading(list,r),card=rows('vehicules').find(x=>x.id===r.vehicule),km=v=>v.toLocaleString('fr-FR')+' km'
        if(!has(r.retour)&&list.some(x=>!has(x.retour)))fail('Ce véhicule a déjà un trajet sans compteur de retour. Terminez-le d’abord.')
        if(r.motif)return
        if(last&&r.depart<last.km)fail('Le compteur recule : '+km(last.km)+' relevés le '+last.date.split('-').reverse().join('/')+'. Vérifiez le chiffre, ou écrivez le motif, par exemple un compteur remplacé.')
        if(!last&&!list.length&&has(card?.km)&&r.depart<card.km)fail('Le compteur recule : la fiche du véhicule porte '+km(card.km)+'. Vérifiez le chiffre, ou écrivez le motif.')
        const next=list.filter(x=>!x.motif&&(x.date>r.date||x.date===r.date&&r.id&&x.id>r.id)).sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id)[0]
        if(next&&(r.retour??r.depart)>next.depart)fail('Ce chiffre dépasse le compteur du trajet suivant : '+km(next.depart)+' le '+next.date.split('-').reverse().join('/')+'.')
      },
      calc:{parcouru:r=>has(r.retour)?r.retour-r.depart:null,ecart:(r)=>has(r.retour)&&has(r.estime)?Math.round((r.retour-r.depart-r.estime)*10)/10:null,suivi:(r,c)=>{const l=lastReading(c.index('trajets','vehicule').get(r.vehicule)||[],r);return l&&r.depart<l.km?'Compteur en recul':!has(r.retour)?'En cours':l&&r.depart>l.km?'Kilomètres non notés':'Cohérent'}}},
    {key:'stock',group:'moyens',title:'Bornes & consommables',one:'un article',hint:'Alerte dès que le stock atteint le seuil.',
      cols:['article*|Article|pick+:Borne ciment,Fer à béton,Peinture,Piquet bois,Ruban,EPI','quantite|En stock|num','seuil|Seuil|num','alerte|Niveau|calc:tag','cout|Coût unitaire|money','valeur|Valeur du stock|calc:money','fournisseur|Fournisseur|text','agence|Agence|text'],calc:{alerte:r=>has(r.quantite)&&has(r.seuil)?r.quantite<=r.seuil?'À commander':'Suffisant':'',valeur:r=>r.cout?Math.round(num(r.quantite)*r.cout):null}},
    {key:'personnel',group:'moyens',title:'Équipe',one:'une personne',hint:'Compétences et habilitations. Ce registre ne contient pas de données de paie.',
      cols:['nom*|Nom complet|text','fonction|Fonction|pick:Géomètre-expert,Chef de brigade,Opérateur,Porte-mire,Dessinateur,Chauffeur,Chargé d’affaires,Coursier,Stagiaire,Journalier','telephone|Téléphone|text','competences|Compétences|text','habilitation|Habilitation jusqu’au|date','validite|Habilitation|calc:tag','missions|Missions actives|calc:num','agence|Agence|text','responsable|Responsable|ref:personnel','compte|Identifiant de connexion|text','lat|Latitude du point de départ|coord','lon|Longitude du point de départ|coord','actif|Actif|bool'],
      calc:{validite:(r,c)=>expiry(r.habilitation,c),missions:(r,c)=>c.rows('missions').filter(m=>crewOf(m).includes(r.id)).filter(m=>['Planifiée','En cours'].includes(m.etat)).length}},
    {key:'stages',group:'moyens',title:'Stages',one:'un stage',hint:'Convention, encadreur et note de stage. Accès limité à la direction. N’indiquez rien sur la santé ni la vie privée.',readers:['manager','superadmin'],
      cols:['sujet*|Sujet du stage|text','personne*|Stagiaire|ref:personnel','ecole*|École ou institut|text','formation|Formation et niveau|text','encadreur|Encadreur|ref:personnel','convention|N° de la convention|text','signee|Convention signée le|date','debut*|Début|date','fin*|Fin prévue|date','missions|Missions suivies|calc:num','note20|Note sur 20|num','appreciation|Appréciation professionnelle|long','rapport|Rapport remis le|date','attestation|Attestation remise le|date','suivi|Suivi|calc:tag'],
      validate:r=>{if(r.fin<r.debut)fail('La fin du stage précède son début.');if(num(r.note20)>20)fail('Note de 0 à 20.');if(r.encadreur&&r.encadreur===r.personne)fail('Choisissez un encadreur différent du stagiaire.')},
      calc:{missions:(r,c)=>c.rows('missions').filter(m=>m.etat!=='Annulée'&&m.debut&&m.debut<=r.fin&&(m.fin||m.debut)>=r.debut&&crewOf(m).includes(r.personne)).length,
        suivi:(r,c)=>!has(r.convention)||!r.signee?'Convention manquante':r.debut>c.today?'À venir':r.fin>=c.today?'En cours':!has(r.note20)?'À évaluer':!r.attestation?'Attestation à remettre':'Terminé'}},
    {key:'entretiens',group:'moyens',title:'Entretiens & pannes',one:'une intervention',hint:'Réparations, étalonnages et coûts par appareil ou véhicule.',
      cols:['objet*|Objet|text','materiel|Appareil|ref:materiel','vehicule|Véhicule|ref:vehicules','nature|Nature|pick:Panne,Réparation,Étalonnage,Vidange,Perte ou casse,Vol','date|Date|date','retour|Remis en service le|date','jours|Immobilisation (jours)|calc:num','cout|Coût (FCFA)|money','garantie|Sous garantie|bool','prestataire|Prestataire|text','etat|État|pick:Signalé,En réparation,Terminé','note|Observations|text'],
      stage:'etat',calc:{jours:(r,c)=>r.date?Math.max(0,days(r.date,r.retour||c.today)):null}},
    {key:'commandes',group:'moyens',title:'Commandes & sous-traitants',one:'une commande',hint:'Achats, prestations externes et respect des délais.',
      cols:['objet*|Objet|text','fournisseur|Fournisseur ou sous-traitant|text','dossier|Dossier|ref:dossiers','date|Date|date','livraison|Livraison prévue|date','recu|Reçu le|date','delai|Délai|calc:tag','montant|Montant (FCFA)|money','taxe|TVA récupérable (FCFA)|money','programme|Lotissement|ref:developments','activite|Activité|pick:'+ACTIVITES,'echeance|À payer avant|date','paye|Payée le|date','compte|Compte débité|ref:comptes','note10|Qualité sur 10|num','etat|État|pick:À valider,Commandée,Reçue,Payée,Annulée','note|Observations|text'],
      stage:'etat',calc:{delai:(r,c)=>r.etat==='Annulée'?'':late(r.livraison,r.recu,c)?'En retard':r.recu?'Terminé':r.livraison?'Dans les temps':''}},
    {key:'absences',group:'moyens',title:'Absences & formations',one:'une absence',hint:'Indisponibilités prises en compte dans le planning des missions. N’indiquez aucun motif médical.',
      cols:['objet*|Libellé|text','personne|Personne|ref:personnel','nature|Nature|pick:Congé,Absence,Formation,Repos','debut|Début|date','fin|Fin|date','remplacant|Remplaçant|ref:personnel','etat|État|pick:Demandée,Validée,Refusée'],stage:'etat'},
    {key:'temps',group:'moyens',title:'Feuilles de temps',one:'une saisie',hint:'Temps passé par dossier.',
      cols:['tache*|Tâche|pick+:Levé,Calcul,Dessin,Démarches,Réunion,Retouche,Déplacement','personne|Personne|ref:personnel','dossier|Dossier|ref:dossiers','date|Date|date','heures|Heures|num','facturable|Facturable|bool','activite|Activité hors dossier|pick:'+ACTIVITES,'note|Observations|text']},

    {key:'controles',team:true,group:'moyens',title:'Contrôles avant départ',one:'un contrôle',hint:'Liste à cocher avant de quitter le terrain. L’écran Journée terrain la présente mission par mission.',
      cols:['objet*|Contrôle|text','mission*|Mission|ref:missions','date|Date|date',...CHECKS.map(([k,l])=>k+'|'+l+'|bool'),'faits|Points vérifiés|calc:num','resultat|Résultat|calc:tag','note|Points restants|long'],
      calc:{faits:r=>CHECKS.filter(([k])=>r[k]).length,resultat:r=>CHECKS.every(([k])=>r[k])?'Complet':'À compléter'}},
    {key:'pointages',team:true,group:'moyens',title:'Présence & pointage',one:'un pointage',hint:'Arrivée et départ, au bureau ou sur site. La position n’est enregistrée que si la personne l’accepte.',
      cols:['objet*|Libellé|text','personne*|Personne|ref:personnel','date*|Date|date','lieu|Lieu|pick:Bureau,Terrain,Télétravail','mission|Mission|ref:missions','arrivee|Arrivée|text','depart|Départ|text','pause|Pause (minutes)|num','heures|Heures|calc:num','lat|Latitude|coord','lon|Longitude|coord','precision|Précision GPS (m)|num','distance|Distance du site (m)|calc:num','latfin|Latitude au départ|coord','lonfin|Longitude au départ|coord','precisionfin|Précision GPS au départ (m)|num','distancefin|Distance du site au départ (m)|calc:num','note|Observations|text'],
      dates:['date'],validate:r=>{times('arrivee','depart')(r);if(has(r.arrivee)&&has(r.depart)&&clock(r.depart)<clock(r.arrivee))fail('Le départ précède l’arrivée. Saisissez deux pointages si la mission passe minuit.')},
      calc:{heures:r=>worked(r),distance:(r,c)=>fromSite(r,c,r.lat,r.lon),distancefin:(r,c)=>fromSite(r,c,r.latfin,r.lonfin)}},
    {key:'mouvements',group:'moyens',title:'Sorties & inventaires',one:'un mouvement',hint:'Sortie, retour, transfert, location et inventaire des appareils, avec leurs accessoires.',
      cols:['objet*|Libellé|text','materiel*|Appareil|ref:materiel','nature*|Mouvement|pick:Sortie,Retour,Transfert,Location,Inventaire','date*|Date|date','personne|Remis à ou par|ref:personnel','destination|Destination ou agence|text','retour|Retour prévu le|date','accessoires|Accessoires vérifiés|text','manquants|Accessoires manquants|text','etat|État constaté|pick:Bon,Usé,Endommagé','situation|Situation|calc:tag','cout|Coût ou loyer par jour (FCFA)|money','jours|Jours|num','total|Total|calc:money','note|Observations|text'],
      calc:{situation:gearState,total:r=>r.cout&&r.jours?Math.round(r.cout*r.jours):null}},
    {key:'vols',team:true,group:'moyens',title:'Carnet de vol drone',one:'un vol',hint:'Vols, batteries et autorisations. Vérifiez les règles de l’ANAC avant chaque vol.',
      cols:['objet*|Vol|text','materiel|Drone|ref:materiel','mission|Mission|ref:missions','pilote|Pilote|ref:personnel','date|Date|date','minutes|Durée (min)|num','batterie|Batterie|text','cycles|Cycles de la batterie|calc:num','cumul|Temps total du drone (h)|calc:num','autorisation|N° d’autorisation|text','expiration|Autorisée jusqu’au|date','validite|Autorisation|calc:tag','hauteur|Hauteur maximale (m)|num','incident|Incident|text','note|Observations|text'],
      calc:{cycles:(r,c)=>has(r.batterie)?c.index('vols',x=>has(x.batterie)?plain(x.batterie):null).get(plain(r.batterie))?.length||null:null,cumul:(r,c)=>r.materiel?Math.round(sumBy(c,'vols','materiel',r.materiel,'minutes')/6)/10:null,
        validite:(r,c)=>!has(r.autorisation)?'Absente':!r.expiration?'À vérifier':r.date&&r.expiration<r.date?'Expiré':'Valide'}},
    {key:'variables',group:'moyens',title:'Primes & avances',one:'une variable',hint:'Éléments à transmettre au logiciel de paie. Accès limité à la direction et à la comptabilité.',readers:['manager','superadmin','comptable'],
      cols:['objet*|Libellé|text','personne*|Personne|ref:personnel','nature*|Nature|pick:Prime de mission,Prime de terrain,Heures supplémentaires,Journée de journalier,Avance sur salaire,Retenue,Prêt au salarié','mois*|Mois de paie|date','quantite|Quantité|num','unitaire|Montant unitaire (FCFA)|money','montant|Montant|calc:money','pret|Prêt remboursé|ref:variables','restant|Prêt restant dû|calc:money','mission|Mission|ref:missions','etat|État|pick:À valider,Validé,Transmis,Refusé','note|Observations|text'],
      stage:'etat',validate:r=>{if(has(r.pret)&&r.nature!=='Retenue')fail('Seule une retenue rembourse un prêt.')},
      calc:{restant:(r,c)=>r.nature==='Prêt au salarié'&&has(r.unitaire)?Math.max(0,r.unitaire-(c.index('variables','pret').get(r.id)||[]).filter(x=>['Validé','Transmis'].includes(x.etat)).reduce((n,x)=>n+num(x.unitaire)*(has(x.quantite)?x.quantite:1),0)):null,montant:r=>has(r.unitaire)?Math.round((has(r.quantite)?r.quantite:1)*r.unitaire)*(['Avance sur salaire','Retenue'].includes(r.nature)?-1:1):null}},
    {key:'journaliers',group:'moyens',title:'Tarifs des journaliers',one:'un tarif',hint:'Prix d’une journée convenu par personne ou par fonction, avec sa date d’effet. La feuille de paie applique le tarif du jour travaillé.',finance:true,readers:['manager','superadmin','comptable'],
      cols:['libelle*|Tarif|text','personne|Personne|ref:personnel','fonction|Ou toute une fonction|pick:Journalier,Porte-mire,Chauffeur,Opérateur,Coursier','jour*|Prix d’une journée (FCFA)|money','duree*|Durée normale d’une journée (heures)|num','partielle*|Journée plus courte|pick:Payée entière,Au prorata des heures,Non payée','heuresup|Prix d’une heure supplémentaire (FCFA)|money','prime|Prime par journée de terrain (FCFA)|money','depuis*|Applicable depuis le|date','fin|Jusqu’au|date','source*|Accord ou texte de référence|text'],
      validate:r=>{if(!r.personne===!r.fonction)fail('Choisissez une personne ou une fonction, pas les deux.');if(!(r.jour>0))fail('Prix de la journée positif requis.');if(!(r.duree>0&&r.duree<=24))fail('Durée normale de 24 heures au plus.');if(r.fin&&r.fin<r.depuis)fail('La fin précède la date d’effet.')}},
    {key:'cotisations',group:'moyens',title:'Taux de cotisation',one:'un taux',hint:'Taux confirmés par votre expert-comptable, avec leur source et leur date d’effet. L’application n’en propose aucun.',finance:true,readers:['manager','superadmin','comptable'],
      cols:['nom*|Cotisation|text','salarie|Part du salarié (%)|num','employeur|Part de l’employeur (%)|num','plafond|Base maximale par jour payé (FCFA)|money','depuis*|Applicable depuis le|date','fin|Jusqu’au|date','source*|Texte ou avis, avec sa date|text'],
      validate:r=>{if(!has(r.salarie)&&!has(r.employeur))fail('Saisissez au moins une part.');if(r.fin&&r.fin<r.depuis)fail('La fin précède la date d’effet.')}},
    {key:'evaluations',group:'moyens',title:'Entretiens d’évaluation',one:'un entretien',hint:'Notes professionnelles sur 10. Accès limité à la direction. N’indiquez rien sur la santé ni la vie privée.',readers:['manager','superadmin'],
      cols:['objet*|Entretien|text','personne*|Personne|ref:personnel','date|Date|date','qualite10|Qualité du travail sur 10|num','delais10|Respect des délais sur 10|num','equipe10|Travail en équipe sur 10|num','moyenne|Moyenne|calc:num','objectifs|Objectifs fixés|long','formation|Formation souhaitée|text','prochain|Prochain entretien|date','etat|État|pick:Prévu,Réalisé,Partagé'],
      stage:'etat',calc:{moyenne:r=>{const v=[r.qualite10,r.delais10,r.equipe10].filter(has);return v.length?Math.round(v.reduce((a,b)=>a+b,0)/v.length*10)/10:null}}},

    {key:'echanges',group:'suivi',title:'Échanges partenaires',one:'un échange',hint:'Demandes et messages reçus par les portails. Votre réponse s’affiche sur le portail du partenaire.',
      cols:['objet*|Objet|text','partenaire|Partenaire|text','profil|Profil|pick+:Notaire,Banque,Diaspora,Client,Promoteur','acces|N° d’accès|num','type|Type|pick:Demande,Message,Message du cabinet,Accord,Rendez-vous','nature|Nature|text','parcelle|Parcelle|ref:parcelles','dossier|Dossier|ref:dossiers','texte|Message|long','date|Date|date','etat|État|pick:Nouveau,En cours,Traité,Refusé','reponse|Réponse visible par le partenaire|long'],stage:'etat'},
    {key:'creneaux',group:'suivi',title:'Créneaux de rendez-vous',one:'un créneau',hint:'Les créneaux libres à venir sont proposés sur les portails. Une réservation remplit le nom du partenaire.',
      cols:['libelle*|Libellé|text','date*|Date|date','heure*|Heure|text','duree|Durée (min)|num','lieu|Lieu|pick:Au cabinet,Sur le terrain,À distance','agent|Reçu par|ref:personnel','etat|État|pick:Libre,Réservé,Fermé','partenaire|Réservé par|text','acces|N° d’accès|num','motif|Objet du rendez-vous|text'],stage:'etat',validate:times('heure')},
    {key:'questions',group:'suivi',title:'Questions fréquentes',one:'une question',hint:'Réponses de votre cabinet. Celles qui sont publiées s’affichent sur votre page publique.',
      cols:['question*|Question|text','reponse*|Réponse|long','rang|Rang|num','publiee|Publiée|bool'],writers:['manager','superadmin','foncier']},
    {key:'messages',team:true,hide:['photo'],group:'suivi',title:'Messages des dossiers',one:'un message',hint:'Échanges entre le terrain et le bureau. Un message envoyé ne se modifie plus.',final:true,
      cols:['texte*|Message|long','mission|Mission|ref:missions','dossier|Dossier|ref:dossiers','parcelle|Parcelle|ref:parcelles','date*|Date|date','heure|Heure|text','photo|Photo jointe (empreinte)|text'],
      validate:r=>{times('heure')(r);mark(r);if(!r.mission&&!r.dossier&&!r.parcelle)fail('Rattachez le message à une mission, un dossier ou une parcelle.')}},
    {key:'alertes',team:true,group:'suivi',title:'Alertes de sécurité',one:'une alerte',hint:'Signal envoyé au cabinet par une équipe en difficulté. Il n’appelle pas les secours.',
      cols:['objet*|Alerte|text','mission|Mission|ref:missions','date*|Date|date','heure|Heure|text','lat|Latitude|coord','lon|Longitude|coord','precision|Précision GPS (m)|num','etat|État|pick:Ouverte,Prise en charge,Terminée','suite|Suite donnée|long'],stage:'etat',validate:times('heure')},
    {key:'preuves',team:true,hide:['photo'],group:'topo',title:'Registre des preuves',one:'une preuve',hint:'Photos, vidéos et témoignages. Le fichier reste sur l’appareil : le registre garde son nom, sa position et son empreinte.',
      cols:['objet*|Légende|text','nature|Nature|pick:Photo,Vidéo,Témoignage audio','mission|Mission|ref:missions','parcelle|Parcelle|ref:parcelles','borne|Borne|text','date*|Date|date','heure|Heure|text','lat|Latitude|coord','lon|Longitude|coord','precision|Précision GPS (m)|num','personne|Personne filmée ou entendue|text','accord|Accord recueilli|bool','fichier|Nom du fichier|text','empreinte|Empreinte SHA-256|text','expertise|Évaluation|ref:expertises','photo|Photo partagée (empreinte)|text','note|Observations|long'],
      validate:r=>{times('heure')(r);mark(r);if(r.nature==='Témoignage audio'&&(!r.personne||!r.accord))fail('Indiquez la personne entendue et confirmez son accord.')}},
    {key:'panoramas',team:true,group:'topo',title:'Vues 360°',one:'une vue 360°',hint:'Photos panoramiques des parcelles et des lots. L’image reste sur l’appareil : le registre garde son nom, son empreinte et les points d’intérêt.',
      cols:['titre*|Titre|text','parcelle|Parcelle|ref:parcelles','lot|Lot|ref:lots','date*|Date|date','cap|Cap du centre (°)|num','points|Points d’intérêt (cap ; site ; nom)|long','fichier|Nom du fichier|text','empreinte|Empreinte SHA-256|text','note|Observations|long'],
      validate:r=>{if(!r.parcelle&&!r.lot)fail('Rattachez la vue à une parcelle ou à un lot.');if(num(r.cap)>360)fail('Cap de 0 à 360°.')}},
    {key:'annonces',group:'suivi',title:'Notes & procédures',one:'une note',hint:'Notes de service, circulaires et procédures internes, visibles par toute l’équipe foncière.',
      cols:['titre*|Titre|text','nature|Nature|pick:Note de service,Circulaire,Procédure,Guide de terrain','date|Publiée le|date','fin|Affichée jusqu’au|date','visible|Affichage|calc:tag','texte|Texte|long','source|Source|text'],calc:{visible:(r,c)=>r.date&&r.date>c.today?'À venir':r.fin&&r.fin<c.today?'Terminé':'Affichée'}},
    {key:'seuils',group:'suivi',title:'Seuils d’alerte',one:'un seuil',hint:'Remplacez les seuils standards de l’application. La dernière valeur saisie s’applique.',writers:['manager','superadmin'],
      cols:['seuil*|Seuil|pick:'+Object.values(SEUILS).map(x=>x[0]).join(','),'valeur*|Valeur|num','standard|Valeur standard|calc:num','note|Motif|text'],calc:{standard:r=>Object.values(SEUILS).find(x=>x[0]===r.seuil)?.[1]??null}},
    {key:'reclamations',group:'suivi',title:'Réclamations & satisfaction',one:'une réclamation',hint:'Suivi des réclamations et note après livraison.',
      cols:['objet*|Objet|text','client|Client|ref:contacts','dossier|Dossier|ref:dossiers','motif|Motif|pick+:Délai,Information du client,Erreur de mesure,Erreur de document,Prix ou facture,Accueil,Litige avec un tiers','date|Reçue le|date','limite|À traiter avant|date','delai|Délai|calc:tag','etat|État|pick:Ouverte,En cours,Résolue','resolue|Résolue le|date','note10|Note sur 10|num','nps10|Recommandation sur 10|num','avis|Avis du client|long','resolution|Résolution|long'],stage:'etat',calc:{delai:(r,c)=>r.etat==='Résolue'?'Terminé':late(r.limite,false,c)?'En retard':r.limite?'Dans les temps':''}},
    {key:'connecteurs',group:'suivi',title:'Services externes',one:'un service',hint:'État des conventions avec les administrations. Aucune connexion automatique n’est active.',
      cols:['service*|Service|pick+:SIGFU,GUFH,Cadastre DGI,Conservation foncière,AFOR,OGE-CI,ONECI,CEPICI,CIE,SODECI,AGEROUTE,SODEFOR','usage|Usage attendu|text','convention|Convention|pick:À demander,Demandée,Signée,Refusée,Sans objet','contact|Interlocuteur|text','portail|Adresse du portail|text','verification|Dernière consultation|date','etat|Disponibilité|pick:Non testé,Disponible,Indisponible','note|Observations|text'],stage:'convention'}
  ]
  // --- Actes signés, procédures, rural et expertise ---------------------------------------------------
  // Une personne par ligne : nom ; qualité ; présence ; convoquée le ; moyen ; représentée par ; observation.
  const PRESENCE=['Convoqué','Présent','Représenté','Absent'],PARTY=['nom','qualite','presence','convoque','moyen','represente','observation']
  const partiesOf=text=>String(text||'').split('\n').filter(l=>l.trim()).map(l=>{const v=l.split(';').map(x=>x.trim());return Object.fromEntries(PARTY.map((k,i)=>[k,v[i]||'']))})
  const partiesText=list=>list.filter(p=>String(p.nom||'').trim()).map(p=>PARTY.map(k=>String(p[k]||'').replace(/[;\n\r]+/g,',').trim()).join(' ; ').replace(/( ; )+$/,'').trim()).join('\n')
  // Contenu signé : toute modification change l’empreinte. Les fiches liées sont reprises en toutes lettres dans « Terrain décrit ».
  const SEALED=['modele','titre','date','heure','lieu','terrain','parties','contenu']
  const pvText=r=>JSON.stringify(SEALED.map(k=>[k,String(r[k]??'').replace(/\r\n?/g,'\n').trim()]))
  const signText=r=>JSON.stringify(['empreinte','nom','qualite','action','motif','date','heure','trace'].map(k=>[k,String(r[k]??'').trim()]))
  const strokesOk=t=>typeof t==='string'&&/^\d{1,3},\d{1,3}(?:[ ;]\d{1,3},\d{1,3})+$/.test(t)
  const who=(n,q)=>plain(n)+'/'+plain(q)
  const agreed=(o,date)=>!has(o.agrement)?'N° manquant':o.delivre&&o.delivre>date?'Non encore agréé':!o.expire?'Durée à vérifier':o.expire<date?'Expiré':o.verifie?'Valide':'À vérifier'
  // Points encore ouverts d’un dossier rural. L’ordre suit les étapes du registre ; la conformité relève de l’AFOR.
  function ruralGaps(r,c){
    if(['Délivré','Immatriculation','Rejeté'].includes(r.etape))return []
    const pv=(c.index('proces','rural').get(r.id)||[]).filter(p=>p.etat==='Clos').map(p=>p.modele),out=[]
    if(!has(r.demandeur))out.push('demandeur')
    if(!has(r.operateur)&&!has(r.ota))out.push('opérateur technique')
    if(!has(r.enquete))out.push('ouverture de l’enquête')
    else for(const [m,n] of [['Ouverture d’enquête','PV d’ouverture signé'],['Constat d’existence continue et paisible','constat signé'],['Clôture d’enquête','PV de clôture signé']])if(!pv.includes(m))out.push(n)
    if(!has(r.publicite))out.push('publicité');else if(ruralEnd(r)>c.today)out.push('fin de la publicité')
    if((c.index('oppositions','rural').get(r.id)||[]).some(o=>o.etat!=='Levée'))out.push('oppositions à lever')
    return out
  }
  // --- Instantané d’une évaluation validée · calculé par le serveur, relu par tous les écrans ------------------
  const FROZEN=['references','median','effet','coefficient','comparaison','capitalisation','remplacement','equipements','cout','marche','assurable','liquidation','divergence']
  const pickOf=(row,keys)=>Object.fromEntries(keys.map(k=>[k,row[k]??null]))
  function valuationSources(r,c){
    const plot=c.rows('parcelles').find(p=>p.id===r.parcelle),titre=r.titre||plot?.titre||null,byId=(a,b)=>a.id-b.id
    return {
      saisie:Object.fromEntries(sheets.expertises.inputs.filter(k=>k.key!=='portefeuille'&&has(r[k.key])).map(k=>[k.key,r[k.key]])),
      comparables:c.rows('comparables').filter(x=>x.prix&&x.surface&&plain(x.commune)===plain(r.commune)&&x.type===r.type).map(x=>pickOf(x,['id','reference','quartier','date','surface','prix'])).sort(byId),
      decotes:c.rows('decotes').filter(d=>d.titre===titre).map(d=>pickOf(d,['id','titre','decote','justification','date'])).sort(byId),
      amenagements:(c.index('amenagements','expertise').get(r.id)||[]).map(a=>({...pickOf(a,['id','designation','quantite','unitaire','vetuste','source']),neuf:c.get('amenagements','neuf',a),valeur:c.get('amenagements','valeur',a)})).sort(byId),
      parcelle:plot?pickOf(plot,['id','designation','titre','numero','surface','levee','commune']):null
    }
  }
  function valuationSnapshot(r,c,now){
    const live={...r};delete live.instantane
    const plot=c.rows('parcelles').find(p=>p.id===r.parcelle),risk=plot&&c.risk(plot)
    return {version:1,date:now,valeurs:Object.fromEntries(FROZEN.map(k=>[k,c.get('expertises',k,live)??null])),coefficients:{...Object.fromEntries(COEFS.map(([k])=>[k,k==='ctitre'?titleEffect(live,c):r[k]??null])),ajustement:r.ajustement??null,decote:r.decote??null},...valuationSources(live,c),controle:risk?{niveau:riskLabel(risk),points:risk.flags}:null}
  }
  const snapshotText=s=>{const {empreinte,...rest}=s;return JSON.stringify(rest)}
  const SOURCES=[['saisie','fiche'],['comparables','comparables'],['decotes','grille des décotes'],['amenagements','aménagements'],['parcelle','parcelle']]
  function valuationDrift(r,c){
    if(!r.instantane)return []
    const now=valuationSources(r,c),out=SOURCES.filter(([k])=>JSON.stringify(now[k])!==JSON.stringify(r.instantane[k])).map(x=>x[1])
    const first=r.conteste&&c.rows('expertises').find(x=>x.id===r.conteste)
    if(first){const a=c.get('expertises','marche',first),b=r.instantane.valeurs.marche,gap=a&&b?(b-a)/a*100:null;if(gap!==(r.instantane.valeurs.divergence??null))out.push('rapport contesté')}
    return out
  }
  const COEFS=[['cstanding','Standing'],['cvetuste','Vétusté'],['cemplacement','Emplacement'],['cvue','Vue'],['ctitre','Titre']]
  // Sans valeur saisie par l’expert, la décote de la grille de l’agence s’applique au titre du bien.
  function titleEffect(r,c){
    if(has(r.ctitre))return r.ctitre
    const t=r.titre||c.rows('parcelles').find(p=>p.id===r.parcelle)?.titre,hit=t&&c.rows('decotes').filter(d=>d.titre===t).at(-1)
    return hit?-num(hit.decote):null
  }
  const factor=(r,c)=>COEFS.reduce((n,[k])=>n*(1+num(k==='ctitre'?titleEffect(r,c):r[k])/100),1)
  const floors=r=>has(r.plancher)?r.plancher:has(r.emprise)&&has(r.niveaux)?r.emprise*(r.niveaux+1):null
  function ruleGaps(r,c){
    const u=c.rows('regles').find(x=>x.id===r.regle),out=[]
    if(!u)return null
    const land=num(r.surface),over=(v,max,text)=>{if(has(v)&&has(max)&&v>max+1e-9)out.push(text+' : '+v.toLocaleString('fr-FR',{maximumFractionDigits:2})+' pour '+max.toLocaleString('fr-FR',{maximumFractionDigits:2})+' au plus')}
    over(r.niveaux,u.niveaux,'étages');over(r.hauteur,u.hauteur,'hauteur (m)')
    if(land&&has(r.emprise))over(r.emprise/land*100,u.emprise,'emprise (%)')
    if(land&&has(floors(r)))over(floors(r)/land,u.cos,'coefficient d’occupation')
    for(const [k,n] of [['voie','recul sur voie (m)'],['limites','recul latéral (m)']])if(has(r[k])&&has(u[k])&&r[k]<u[k])out.push(n+' : '+r[k]+' pour '+u[k]+' au moins')
    if(u.valable&&u.valable<c.today)out.push('certificat d’urbanisme expiré')
    return out
  }
  const PROCEDURES=defs.find(d=>d.key==='dossiers').cols.find(c=>c.startsWith('procedure|')).split('pick:')[1]
  const SERVICES='GUFH,MCLU,Cadastre,Conservation foncière,Mairie,Notaire,Sous-préfecture,Autre'
  const project=(()=>{
    const sold=r=>has(floors(r))?floors(r)*(has(r.rendement)?r.rendement:100)/100:null,income=r=>has(sold(r))&&r.prix?Math.round(sold(r)*r.prix):null
    const work=r=>has(floors(r))&&r.construction?Math.round(floors(r)*r.construction*(1+num(r.honoraires)/100+num(r.financiers)/100)+num(r.vrd)):null
    const cost=r=>work(r)===null?null:work(r)+num(r.foncier)+Math.round(num(income(r))*num(r.commerciaux)/100)
    return {plancherr:floors,vendable:r=>has(sold(r))?Math.round(sold(r)*10)/10:null,recettes:income,cout:cost,marge:r=>income(r)!==null&&cost(r)!==null?income(r)-cost(r):null,taux:r=>income(r)&&cost(r)!==null?(income(r)-cost(r))/income(r)*100:null,
      residuel:r=>income(r)!==null&&work(r)!==null?Math.round(income(r)*(1-num(r.commerciaux)/100-num(r.visee)/100)-work(r)):null,conformite:(r,c)=>{const g=ruleGaps(r,c);return g===null?'Règles à saisir':g.length?'Non conforme':'Conforme'},motifs:(r,c)=>(ruleGaps(r,c)||[]).join(' ; ')}
  })()
  const scale=(r,c)=>c.rows('baremes').find(b=>b.id===r.bareme)
  defs.push(
    {key:'proces',team:true,group:'dossiers',title:'Procès-verbaux',one:'un procès-verbal',hint:'Rédigez et faites signer depuis l’écran Procès-verbaux et signatures. Dès la mise à la signature, le contenu est verrouillé par son empreinte.',
      cols:['titre*|Intitulé|text','modele*|Modèle|pick:Bornage contradictoire,Commission de bornage,Palabre villageoise,Ouverture d’enquête,Clôture d’enquête,Constat d’existence continue et paisible,Fiche socio-foncière,Remise du lot,Constat de mise en valeur','date*|Date|date','heure|Heure|text','lieu|Lieu|text','terrain|Terrain décrit|text','parcelle|Parcelle|ref:parcelles','dossier|Dossier|ref:dossiers','rural|Dossier rural|ref:ruraux','lot|Lot|ref:lots','mission|Mission|ref:missions','enquete|Enquête publique|ref:enquetes',
        'parties|Personnes (nom ; qualité ; présence)|long','contenu|Contenu|long','etat|État|pick:Brouillon,À signer,Clos,Annulé','signataires|Signatures|calc:num','motif|Motif d’annulation|text','remplace|Remplace le PV|ref:proces','empreinte|Empreinte du contenu (SHA-256)|text'],
      stage:'etat',locked:r=>!!r.etat&&r.etat!=='Brouillon',steps:{etat:{'À signer':['Clos','Annulé']},motif:true},
      validate:r=>{times('heure')(r);if(partiesOf(r.parties).some(p=>!PRESENCE.includes(p.presence||'Convoqué')))fail('Présence attendue : '+PRESENCE.join(', ')+'.');if(r.etat==='Annulé'&&!has(r.motif))fail('Indiquez le motif d’annulation.')},
      guard:(r,x)=>{
        if(!r.etat||r.etat==='Brouillon'){if(has(r.empreinte))fail('Un brouillon n’a pas d’empreinte.');return}
        if(x.sha(pvText(r))!==r.empreinte)fail('Le contenu ne correspond plus à son empreinte. Rouvrez le procès-verbal.')
        const list=partiesOf(r.parties);if(!list.length)fail('Ajoutez au moins une personne.')
        if(new Set(list.map(p=>who(p.nom,p.qualite))).size!==list.length)fail('Deux personnes portent le même nom et la même qualité.')
        if(r.etat==='Clos'){const done=new Set(x.rows('signatures').filter(s=>s.proces===r.id).map(s=>who(s.nom,s.qualite))),left=list.filter(p=>['Présent','Représenté'].includes(p.presence)&&!done.has(who(p.nom,p.qualite)));if(!done.size||left.length)fail(left.length?'Signature ou refus à recueillir : '+left.map(p=>p.nom).join(', ')+'.':'Aucune signature recueillie.')}
      },
      calc:{signataires:(r,c)=>(c.index('signatures','proces').get(r.id)||[]).filter(s=>s.action!=='Refus de signer').length}},
    {key:'signatures',team:true,hide:['trace'],final:true,group:'dossiers',title:'Signatures recueillies',one:'une signature',hint:'Tracés faits à l’écran, datés et liés au contenu par empreinte. Ce ne sont pas des signatures électroniques qualifiées. Ce registre est définitif.',
      cols:['nom*|Signataire|text','proces*|Procès-verbal|ref:proces','qualite|Qualité|text','action|Action|pick:Signé,Refus de signer','motif|Motif du refus|text','date*|Date|date','heure*|Heure|text','trace|Tracé (données)|long','empreinte*|Empreinte du contenu signé|text','sceau*|Empreinte de la signature|text'],
      validate:r=>{times('heure')(r);if(r.action==='Refus de signer'?!has(r.motif):!strokesOk(r.trace))fail(r.action==='Refus de signer'?'Indiquez le motif du refus.':'Tracé de signature absent ou illisible.')},
      guard:(r,x)=>{
        const pv=x.rows('proces').find(p=>p.id===r.proces);if(!pv||pv.etat!=='À signer')fail('Ce procès-verbal n’est pas ouvert à la signature.')
        if(x.sha(pvText(pv))!==r.empreinte||pv.empreinte!==r.empreinte)fail('Le contenu signé n’est plus celui du procès-verbal.')
        if(x.sha(signText(r))!==r.sceau)fail('Empreinte de la signature incorrecte.')
        if(!partiesOf(pv.parties).some(p=>who(p.nom,p.qualite)===who(r.nom,r.qualite)))fail('Cette personne ne figure pas au procès-verbal.')
        if(x.rows('signatures').some(s=>s.proces===r.proces&&who(s.nom,s.qualite)===who(r.nom,r.qualite)))fail('Cette personne a déjà signé ou refusé.')
      }},
    {key:'enquetes',group:'dossiers',title:'Enquêtes publiques',one:'une enquête',hint:'De l’ouverture à la décision. Les durées et la procédure sont celles de la décision d’ouverture : saisissez-les.',
      cols:['objet*|Objet|text','dossier|Dossier|ref:dossiers','programme|Lotissement|ref:developments','decision|Décision d’ouverture (n° et date)|text','autorite|Autorité|text','commissaire|Commissaire-enquêteur|text','ouverture|Ouverte le|date','cloture|Close le|date','lieu|Lieu et horaires de consultation|text','affichage|Affichage constaté le|date','publication|Publication (journal, date)|text','observations|Observations|calc:num','defavorables|Défavorables|calc:num','attente|Sans réponse|calc:num','suivi|Situation|calc:tag','avis|Avis du commissaire|pick:Favorable,Favorable avec réserves,Défavorable','remis|Rapport remis le|date','reserves|Réserves à lever|long','levees|Réserves levées le|date','acte|Arrêté pris|ref:actes','note|Observations|long'],
      validate:r=>{if(r.ouverture&&r.cloture&&r.cloture<r.ouverture)fail('La clôture précède l’ouverture.')},
      calc:{observations:(r,c)=>countBy(c,'observations','enquete',r.id),defavorables:(r,c)=>(c.index('observations','enquete').get(r.id)||[]).filter(o=>o.sens==='Défavorable').length,attente:(r,c)=>(c.index('observations','enquete').get(r.id)||[]).filter(o=>!has(o.reponse)&&o.sens!=='Favorable').length,
        suivi:(r,c)=>r.acte?'Arrêté pris':r.avis?has(r.reserves)&&!r.levees?'Réserves à lever':'Avis rendu':!r.ouverture?'À ouvrir':r.ouverture>c.today?'Annoncée':!r.cloture||r.cloture>=c.today?'En cours':'Rapport attendu'}},
    {key:'observations',group:'dossiers',title:'Registre d’enquête',one:'une observation',hint:'Observations du public pendant l’enquête et réponse apportée.',
      cols:['objet*|Observation|text','enquete*|Enquête|ref:enquetes','date*|Date|date','auteur|Auteur (facultatif)|text','mode|Reçue par|pick:Registre,Courrier,Entretien,Courriel','sens|Sens|pick:Favorable,Défavorable,Réserve,Question','texte|Texte|long','reponse|Réponse apportée|long']},
    {key:'actes',group:'dossiers',title:'Actes & Journal officiel',one:'un acte',hint:'Arrêtés et actes administratifs, puis leur publication. Vérifiez la référence dans le numéro publié.',
      cols:['reference*|Référence de l’acte|text','nature|Nature|pick+:Arrêté d’approbation de lotissement,Arrêté de concession définitive,Arrêté de concession provisoire,Certificat de propriété foncière,Certificat foncier,Permis de construire,Mainlevée','autorite|Autorité signataire|text','dossier|Dossier|ref:dossiers','parcelle|Parcelle|ref:parcelles','programme|Lotissement|ref:developments','date|Signé le|date','expire|Valable jusqu’au|date','transmis|Transmis pour publication le|date','numerojo|Journal officiel n°|text','datejo|Publié le|date','pagejo|Page|text','suivi|Publication|calc:tag','obligations|Obligations ouvertes|calc:num','note|Observations|long'],
      validate:r=>{if(r.datejo&&!has(r.numerojo))fail('Indiquez le numéro du Journal officiel.');if(r.datejo&&r.date&&r.datejo<r.date)fail('La publication précède la signature.')},
      calc:{suivi:(r,c)=>r.datejo?'Publié':r.transmis?'Transmis':r.date?'À publier':'À signer',obligations:(r,c)=>(c.index('obligations','acte').get(r.id)||[]).filter(o=>!o.constat).length}},
    {key:'obligations',group:'dossiers',title:'Mises en valeur exigées',one:'une obligation',hint:'Obligations portées par l’arrêté de concession provisoire. Recopiez l’exigence et le délai écrits dans l’acte.',
      cols:['objet*|Exigence|text','acte|Acte|ref:actes','dossier|Dossier|ref:dossiers','echeance|À réaliser avant le|date','avancement|Avancement (%)|num','cout|Budget (FCFA)|money','constat|Constatée le|date','proces|PV de constat|ref:proces','suivi|Suivi|calc:tag','note|Observations|long'],
      calc:{suivi:(r,c)=>r.constat?'Constatée':!r.echeance?'Délai à saisir':r.echeance<c.today?'En retard':days(c.today,r.echeance)<=60?'Proche':'Dans les temps'}},
    {key:'fraisdossier',group:'dossiers',title:'Frais par nature',one:'un frais',hint:'Détail des frais et taxes d’un dossier. Recopiez le montant de l’avis ou de l’ordre de recette.',
      cols:['objet*|Libellé|text','dossier*|Dossier|ref:dossiers','nature*|Nature|pick:Frais d’instruction,Prix de cession du terrain,Droits d’enregistrement,Timbre,Publicité foncière,Frais de bornage,Frais de publication,Autre','montant*|Montant (FCFA)|money','source|Avis ou ordre de recette n°|text','echeance|À payer avant le|date','paye|Payé le|date','quittance|N° de quittance|text','payeur|Payé par|pick:Client,Cabinet pour le client','suivi|Suivi|calc:tag','note|Observations|text'],
      validate:r=>{if(r.montant<0)fail('Montant positif attendu.')},calc:{suivi:(r,c)=>r.paye?has(r.quittance)?'Payé':'Quittance manquante':r.echeance&&r.echeance<c.today?'En retard':'À payer'}},
    {key:'exigences',group:'dossiers',title:'Pièces exigées',one:'une pièce exigée',hint:'Votre liste par procédure remplace la liste interne. Écrivez « ACD ou Titre foncier » si l’une des deux suffit. Citez la source.',
      cols:['piece*|Pièce|pick+:CNI,Passeport,Attestation villageoise,Lettre d’attribution,ACD,Titre foncier,CPF,Certificat foncier,Certificat de localisation,Quitus fiscal,Avis d’imposition,Procuration,ACD ou Titre foncier','procedure*|Procédure|pick:'+PROCEDURES,'obligatoire|Caractère|pick:Obligatoire,Facultative','commune|Seulement à|pick+:'+COMMUNES,'source|Source (texte, avis du service)|text','date|Vérifiée le|date','note|Précisions|text'],group1:'procedure'},
    {key:'passages',group:'dossiers',title:'Passages par bureau',one:'un passage',hint:'Entrée et sortie du dossier dans chaque bureau, pour mesurer les délais réels.',
      cols:['bureau*|Bureau|pick+:'+SERVICES,'dossier*|Dossier|ref:dossiers','entree*|Entré le|date','sortie|Sorti le|date','resultat|Résultat|pick:Favorable,Complément demandé,Rejet','jours|Jours|calc:num','agent|Suivi par|ref:personnel','note|Observations|text'],
      validate:r=>{if(r.sortie&&r.sortie<r.entree)fail('La sortie précède l’entrée.')},calc:{jours:(r,c)=>r.entree?days(r.entree,r.sortie||c.today):null}},
    {key:'courses',team:true,group:'dossiers',title:'Déplacements des coursiers',one:'un déplacement',hint:'Une démarche par ligne. La position n’est relevée que si la personne l’accepte, au moment de l’arrivée.',
      cols:['objet*|Démarche|text','agent*|Coursier|ref:personnel','dossier|Dossier|ref:dossiers','bureau|Bureau ou lieu|pick+:'+SERVICES,'date*|Date|date','depart|Départ|text','arrivee|Arrivée|text','fin|Fin|text','lat|Latitude|coord','lon|Longitude|coord','precision|Précision GPS (m)|num','etat|État|pick:Prévu,En route,Sur place,Terminé,Annulé','resultat|Résultat|text','frais|Frais (FCFA)|money','note|Observations|text'],stage:'etat',dates:['date'],validate:times('depart','arrivee','fin')},
    {key:'modeles',group:'dossiers',title:'Modèles de courriers',one:'un modèle',hint:'Vos modèles remplacent ceux de l’application. Mots remplacés : {client}, {dossier}, {procedure}, {service}, {recepisse}, {depot}, {parcelle}, {titre}, {commune}, {pieces}, {agence}, {telephone}, {date}.',
      cols:['titre*|Modèle|text','usage*|Usage|pick:Relance du service,Demande d’état foncier,Demande d’audience,Transmission de pièces,Convocation,Demande de complément au client,Contrat de réservation,Promesse de vente,Attestation de vente,Autre','objet|Objet du courrier|text','texte*|Texte|long','actif|Actif|bool'],group1:'usage'},
    {key:'archives',hide:['photo'],group:'dossiers',title:'Archives à conserver',one:'une archive',hint:'Une archive et la fiche qu’elle cite ne peuvent pas être supprimées avant l’échéance. Fixez la durée avec votre conseil. Gardez aussi une sauvegarde hors de l’application.',
      cols:['piece*|Pièce conservée|text','client|Client|ref:contacts','dossier|Dossier|ref:dossiers','expertise|Évaluation|ref:expertises','proces|Procès-verbal|ref:proces','acte|Acte|ref:actes','debut*|Point de départ|date','annees*|Durée (ans)|num','echeance|À conserver jusqu’au|calc:date','suivi|Suivi|calc:tag','support|Support|pick:Papier,Numérique,Papier et numérique','emplacement|Emplacement|text','empreinte|Empreinte du fichier (SHA-256)|text','photo|Photo du document (empreinte)|text','verifie|Lisibilité vérifiée le|date','note|Observations|text'],
      validate:r=>{mark(r);if(!Number.isInteger(r.annees)||r.annees<1||r.annees>100)fail('Durée entière de 1 à 100 ans attendue.')},keep:(r,today)=>addMonths(r.debut,r.annees*12)>today&&'À conserver jusqu’au '+addMonths(r.debut,r.annees*12).split('-').reverse().join('/')+'.',
      guard:(r,x)=>{const o=x.old;if(o&&addMonths(r.debut,r.annees*12)<addMonths(o.debut,o.annees*12))fail('La durée de conservation ne peut pas être raccourcie.')
        if(o)for(const k of ['dossier','expertise','proces','acte'])if(has(o[k])&&o[k]!==r[k])fail('La fiche conservée ne peut pas être détachée.')},
      calc:{echeance:r=>r.debut&&r.annees?addMonths(r.debut,r.annees*12):'',suivi:(r,c)=>!r.debut||!r.annees?'':addMonths(r.debut,r.annees*12)<=c.today?'Durée écoulée':!r.verifie||days(r.verifie,c.today)>730?'Lisibilité à vérifier':'Conservée'}},

    {key:'operateurs',group:'rural',title:'Opérateurs agréés',one:'un opérateur',hint:'Agrément des opérateurs techniques. Vérifiez le numéro et la durée auprès de l’AFOR, puis notez la date de vérification.',
      cols:['nom*|Opérateur|text','agrement|N° d’agrément|text','delivre|Délivré le|date','expire|Valable jusqu’au|date','verifie|Vérifié le|date','preuve|Source de la vérification|text','controle|Agrément|calc:tag','zone|Zone d’intervention|text','responsable|Responsable|text','telephone|Téléphone|text','dossiers|Dossiers confiés|calc:num','incidents|Incidents ou réserves|long'],
      calc:{controle:(r,c)=>agreed(r,c.today),dossiers:(r,c)=>countBy(c,'ruraux','ota',r.id)}},
    {key:'blocs',group:'rural',title:'Blocs agro-industriels',one:'un bloc',hint:'Découpage d’un grand périmètre en blocs et parcelles de culture.',
      cols:['nom*|Bloc|text','rural*|Périmètre|ref:ruraux','parent|Bloc principal|ref:blocs','culture|Culture|pick+:Cacao,Hévéa,Palmier à huile,Anacarde,Café,Teck,Coco,Banane,Ananas,Canne à sucre','surface*|Surface (ha)|num','dessinee|Surface du contour (ha)|calc:num','plantee|Surface plantée (ha)|num','taux|Part plantée|calc:pct','plantation|Année de plantation|num','exploitant|Exploitant ou planteur|text','etat|État|pick:À délimiter,Délimité,Planté,En production,En jachère,Contesté','contour|Contour UTM (X Y par ligne)|long','note|Observations|text'],stage:'etat',
      validate:r=>{if(num(r.plantee)>num(r.surface))fail('La surface plantée dépasse celle du bloc.')},guard:(r,x)=>{if(!r.parent)return;const all=new Map(x.rows('blocs').map(b=>[b.id,b]));for(let at=r.parent,n=0;at;at=all.get(at)?.parent)if(at===r.id||++n>20)fail('Ce rattachement forme une boucle entre blocs.')},calc:{taux:r=>r.surface&&has(r.plantee)?r.plantee/r.surface*100:null,dessinee:r=>{try{const p=has(r.contour)?landCore.readPoints(r.contour).map(q=>[q.x,q.y]):[];return p.length>2?Math.round(landCore.area(p))/1e4:null}catch{return null}}}},
    {key:'cessions',group:'rural',title:'Cessions villageoises',one:'une cession',hint:'Quittance, attestation et signatures requises. Une attestation villageoise ne vaut pas titre.',
      cols:['reference*|Référence|text','village|Village|pick+','cedant|Cédant|text','acquereur|Acquéreur|ref:contacts','parcelle|Parcelle|ref:parcelles','rural|Dossier rural|ref:ruraux','date|Date|date','montant|Montant (FCFA)|money','quittance|N° de quittance|text','quittancele|Quittance du|date','attestation|N° d’attestation|text','chef|Chef du village|text','chefle|Signée par le chef le|date','comite|Représentant du comité foncier|text','comitele|Signée par le comité le|date','proces|PV de palabre|ref:proces','manque|Reste à obtenir|calc:text','suivi|Suivi|calc:tag','note|Observations|long'],
      calc:(()=>{const left=r=>[!has(r.quittance)&&'quittance',!has(r.attestation)&&'attestation',!(has(r.chef)&&r.chefle)&&'signature du chef',!(has(r.comite)&&r.comitele)&&'signature du comité'].filter(Boolean);return {manque:r=>left(r).join(', '),suivi:r=>left(r).length?'À compléter':'Complète'}})()},
    {key:'baremes',group:'rural',title:'Barèmes d’indemnité',one:'un barème',hint:'Montants recopiés d’un texte ou d’une décision. Aucun barème n’est fourni par l’application.',
      cols:['libelle*|Libellé|text','nature*|Nature|pick:Sol,Bâti,Cultures,Perte de revenus,Déménagement,Redevance annuelle,Autre','unite*|Unité|pick:m²,hectare,pied,forfait,mois,année','montant*|Montant (FCFA)|money','source*|Texte ou décision|text','date|Date du texte|date','actif|Applicable|bool']},
    {key:'indemnites',group:'rural',title:'Indemnités & redevances',one:'une ligne',hint:'Quantité × montant unitaire × taux d’état. Le montant vient du barème choisi ou de l’avis de l’expert.',
      cols:['objet*|Libellé|text','operation|Opération|pick+','beneficiaire|Bénéficiaire ou redevable|text','nature*|Nature|pick:Sol,Bâti,Cultures,Perte de revenus,Déménagement,Préjudice moral,Redevance annuelle,Autre','parcelle|Parcelle|ref:parcelles','rural|Dossier rural|ref:ruraux','bareme|Barème|ref:baremes','quantite|Quantité|num','unitaire|Montant unitaire (FCFA)|money','etat|Taux d’état (%)|num','total|Total|calc:money','justification|Justification du montant|text','controle|Contrôle|calc:tag','accord|Accord de la personne le|date','paye|Payé le|date','note|Observations|text'],group1:'operation',
      calc:{total:(r,c)=>{const u=has(r.unitaire)?r.unitaire:scale(r,c)?.montant;return has(u)?Math.round((has(r.quantite)?r.quantite:1)*u*(has(r.etat)?r.etat:100)/100):null},controle:(r,c)=>{const b=scale(r,c);return b&&b.nature!==r.nature?'Barème d’une autre nature':!b&&!has(r.justification)?'Source à préciser':has(r.unitaire)&&b&&r.unitaire!==b.montant&&!has(r.justification)?'Écart à justifier':'Documenté'}}},
    {key:'formats',group:'rural',title:'Formats des bailleurs',one:'un format',hint:'Colonnes demandées par le cahier des charges d’un programme : « clé ; En-tête » par ligne. L’écran Procédures les propose à l’export.',
      cols:['nom*|Programme et livrable|text','registre*|Registre exporté|pick:ruraux,ayants,cultures,agraires,blocs,cessions,indemnites,parcelles,oppositions,operateurs,beneficiaires','colonnes*|Colonnes (clé ; En-tête)|long','separateur|Séparateur|pick:Point-virgule,Virgule,Tabulation','dates|Dates|pick:JJ/MM/AAAA,AAAA-MM-JJ','source|Référence du cahier des charges|text']},

    {key:'regles',group:'expertise',title:'Règles d’urbanisme',one:'une fiche de règles',hint:'Recopiez les règles du certificat d’urbanisme. Les scénarios d’aménagement sont contrôlés avec ces valeurs.',
      cols:['reference*|Certificat d’urbanisme n°|text','parcelle|Parcelle|ref:parcelles','dossier|Dossier|ref:dossiers','delivre|Délivré le|date','valable|Valable jusqu’au|date','validite|Validité|calc:tag','zone|Zone|text','usages|Usages autorisés|text','niveaux|Étages autorisés, R +|num','hauteur|Hauteur maximale (m)|num','emprise|Emprise au sol maximale (%)|num','cos|Coefficient d’occupation du sol|num','voie|Recul sur voie (m)|num','limites|Recul latéral (m)|num','servitudes|Servitudes citées|long','source*|Service et document lus|text'],calc:{validite:(r,c)=>expiry(r.valable,c,60)}},
    {key:'scenarios',group:'expertise',title:'Scénarios d’aménagement',one:'un scénario',hint:'Bilan promoteur prévisionnel. La valeur du terrain admissible est ce qui reste après les coûts et la marge visée.',
      cols:['nom*|Scénario|text','parcelle|Parcelle|ref:parcelles','regle|Règles d’urbanisme|ref:regles','surface|Surface du terrain (m²)|num','niveaux|Étages, R +|num','hauteur|Hauteur (m)|num','emprise|Emprise au sol (m²)|num','plancher|Surface de plancher imposée (m²)|num','plancherr|Surface de plancher (m²)|calc:num','voie|Recul sur voie (m)|num','limites|Recul latéral (m)|num','conformite|Règles|calc:tag','motifs|Points non conformes|calc:text','rendement|Part vendable (%)|num','vendable|Surface vendable (m²)|calc:num','construction|Coût de construction au m²|money','honoraires|Honoraires techniques (%)|num','financiers|Frais financiers (%)|num','vrd|VRD et raccordements|money','commerciaux|Frais de vente (%)|num','prix|Prix de vente au m²|money','foncier|Prix du terrain envisagé|money','visee|Marge visée (%)|num','recettes|Recettes|calc:money','cout|Coût total|calc:money','marge|Marge|calc:money','taux|Marge (%)|calc:pct','residuel|Valeur du terrain admissible|calc:money','note|Hypothèses|long'],calc:project},
    {key:'amenagements',group:'expertise',title:'Aménagements & équipements',one:'un aménagement',hint:'Piscine, forage, clôture et autres équipements, ajoutés à la valeur par le coût et à la valeur assurable.',
      cols:['designation*|Équipement|pick+:Piscine,Forage,Groupe électrogène,Clôture,Climatisation,Panneaux solaires,Ascenseur,Portail,Aménagement paysager,Cuisine équipée','expertise*|Évaluation|ref:expertises','quantite|Quantité|num','unitaire|Coût neuf unitaire (FCFA)|money','vetuste|Vétusté (%)|num','neuf|Valeur à neuf|calc:money','valeur|Valeur dépréciée|calc:money','source|Source du coût|text'],
      calc:{neuf:r=>r.unitaire?Math.round((has(r.quantite)?r.quantite:1)*r.unitaire):null,valeur:r=>r.unitaire?Math.round((has(r.quantite)?r.quantite:1)*r.unitaire*(1-num(r.vetuste)/100)):null}},
    {key:'decotes',group:'expertise',title:'Effet du titre sur la valeur',one:'une décote',hint:'Grille du cabinet, appliquée automatiquement quand l’expert ne saisit pas de coefficient. Justifiez chaque taux par vos observations.',
      cols:['titre*|Titre|pick:'+TITRES,'decote*|Décote (%)|num','justification*|Justification|text','date|Révisée le|date']},
    {key:'portefeuilles',group:'expertise',title:'Portefeuilles à auditer',one:'un portefeuille',hint:'Audit de plusieurs biens pour une banque, un assureur ou un fonds.',
      cols:['nom*|Portefeuille|text','commanditaire|Commanditaire|ref:contacts','objet|Objet|pick:Garantie bancaire,Assurance,Fonds d’investissement,Succession,Autre','date|Date de valeur|date','biens|Biens|calc:num','marche|Valeur de marché|calc:money','forcee|Vente forcée|calc:money','assurable|Valeur assurable|calc:money','valides|Rapports validés|calc:num','etat|État|pick:En cours,Remis','note|Observations|long'],stage:'etat',
      calc:(()=>{const list=(r,c)=>c.index('expertises','portefeuille').get(r.id)||[],sum=k=>(r,c)=>list(r,c).reduce((n,e)=>n+num(c.get('expertises',k,e)),0);return {biens:(r,c)=>list(r,c).length,marche:sum('marche'),forcee:sum('liquidation'),assurable:sum('assurable'),valides:(r,c)=>list(r,c).filter(e=>e.etat==='Validée').length}})()}
  )
  // --- Ventes, finances, relation client et pilotage ---------------------------------------------------
  const POSTES='Clients,Avances de clients,Honoraires,Ventes de lots,Débours refacturés,TVA collectée,TVA récupérable,AIRSI,Banque,Mobile Money,Caisse,Fournisseurs,Frais de mission,Salaires et charges,Loyer et charges,Impôts et taxes,Publicité,Assurance,Frais bancaires,Télécommunications,Achats et sous-traitance,Travaux,Retenues de garantie,Commissions,Débours avancés,Acquisition foncière,Autres charges'
  const TARGETS={reglement:['reglements',r=>num(r.montant)],depense:['depenses',r=>-num(r.montant)],commande:['commandes',r=>-num(r.montant)],decompte:['decomptes',(r,rows)=>-billNet(r,rows)],commission:['commissions',r=>-num(r.montant)]}
  // Attachements saisis : leur total fait foi ; sinon le montant brut du décompte.
  const billGross=(r,list)=>{const a=list.filter(x=>x.decompte===r.id);return a.length?a.reduce((n,x)=>n+Math.round(num(x.quantite)*num(x.prix)),0):num(r.brut)}
  const billNet=(r,rows)=>{const g=billGross(r,rows('attachements'));return g-Math.round(g*num(r.retenue)/100)-num(r.avance)}
  const linked=(c,r)=>sumBy(c,'rapprochements','releve',r.id,'montant')
  defs.push(
    {key:'decomptes',group:'commercial',title:'Décomptes d’entrepreneurs',one:'un décompte',hint:'Situation de travaux par poste. Le net déduit la retenue de garantie et l’avance remboursée.',finance:true,
      cols:['objet*|N° du décompte|text','travaux|Poste de travaux|ref:travaux','programme|Lotissement|ref:developments','entreprise*|Entreprise|text','date*|Date|date','brut|Travaux de la période (FCFA)|money','attache|Montant retenu|calc:money','retenue|Retenue de garantie (%)|num','avance|Avance remboursée (FCFA)|money','net|Net à payer|calc:money','cumul|Cumul du poste|calc:money','controle|Contrôle|calc:tag','etat|État|pick:Reçu,Validé,Payé,Refusé','paye|Payé le|date','compte|Compte débité|ref:comptes','note|Observations|text'],
      stage:'etat',validate:r=>{if(r.etat==='Payé'&&!r.paye)fail('Indiquez la date de paiement.')},
      calc:(()=>{const gross=(r,c)=>billGross(r,c.index('attachements','decompte').get(r.id)||[]),cumul=(r,c)=>r.travaux?(c.index('decomptes','travaux').get(r.travaux)||[]).filter(x=>x.etat!=='Refusé'&&(x.date<r.date||x.date===r.date&&x.id<=r.id)).reduce((n,x)=>n+gross(x,c),0):gross(r,c)
        return {attache:gross,net:(r,c)=>billNet(r,k=>c.index(k,'decompte').get(r.id)||[]),cumul,controle:(r,c)=>{const t=c.rows('travaux').find(x=>x.id===r.travaux),limit=num(t?.engage)||num(t?.budget);return !gross(r,c)?'À chiffrer':limit&&cumul(r,c)>limit?'Marché dépassé':has(r.brut)&&(c.index('attachements','decompte').get(r.id)||[]).length&&gross(r,c)!==r.brut?'Écart avec les attachements':'Conforme'}}})()},
    {key:'attachements',group:'commercial',title:'Attachements de travaux',one:'un attachement',hint:'Quantités constatées sur le chantier. Leur total fait foi pour le décompte choisi.',
      cols:['designation*|Ouvrage constaté|text','travaux|Poste de travaux|ref:travaux','decompte|Décompte|ref:decomptes','date|Constaté le|date','unite|Unité|pick+:m,m²,m³,unité,forfait','quantite*|Quantité|num','prix|Prix unitaire (FCFA)|money','total|Montant|calc:money','agent|Constaté par|ref:personnel','plan|Plan d’exécution|ref:plans','note|Observations|text'],calc:{total:r=>has(r.prix)?Math.round(num(r.quantite)*r.prix):null}},
    {key:'transferts',group:'commercial',title:'Transferts de lots',one:'un transfert',hint:'Cession d’une vente en cours à un autre acquéreur. L’assistant de l’écran Force de vente change l’acquéreur dans la même opération.',final:true,
      cols:['acte*|Référence de l’acte|text','vente*|Vente|ref:ventes','ancien|Acquéreur précédent|ref:contacts','nouveau*|Nouvel acquéreur|ref:contacts','date*|Date|date','encaisse|Versé à cette date (FCFA)|money','frais|Frais de transfert (FCFA)|money','motif|Motif|text','suivi|Suivi|calc:tag'],
      validate:r=>{if(r.ancien&&r.ancien===r.nouveau)fail('Le nouvel acquéreur doit être différent.')},
      guard(r,{rows}){const v=rows('ventes').find(x=>x.id===r.vente);if(v&&(v.client||null)!==(r.ancien||null))fail('L’acquéreur de cette vente a changé. Recommencez le transfert.');if(v?.etat==='Désistement')fail('Cette vente est annulée.')},
      calc:{suivi:(r,c)=>{const last=(c.index('transferts','vente').get(r.vente)||[]).at(-1),v=c.rows('ventes').find(x=>x.id===r.vente);return last?.id!==r.id?'Suivi d’un autre transfert':v?.client===r.nouveau?'Appliqué':'Acquéreur à mettre à jour'}}},
    {key:'commissions',group:'commercial',title:'Commissions versées',one:'un versement',hint:'Versements aux apporteurs et aux vendeurs. La commission due vient du taux saisi sur la vente.',finance:true,
      cols:['beneficiaire*|Bénéficiaire|text','vente*|Vente|ref:ventes','date*|Versée le|date','montant*|Montant (FCFA)|money','mode|Mode|pick:Espèces,Virement,Chèque,Mobile Money (constaté)','reference|Référence|text','note|Observations|text'],
      validate:r=>{if(!(r.montant>0))fail('Montant positif requis.')},
      guard(r,{rows}){const v=rows('ventes').find(x=>x.id===r.vente),due=v?.prix&&v.taux?Math.round(v.prix*v.taux/100):0,paid=rows('commissions').filter(x=>x.vente===r.vente&&x.id!==r.id).reduce((n,x)=>n+num(x.montant),0);if(paid+r.montant>due)fail('Le total versé dépasserait la commission due : '+due.toLocaleString('fr-FR')+' FCFA.')}},
    {key:'reserves',group:'commercial',title:'Réserves foncières',one:'une réserve',hint:'Lots que le promoteur garde hors de la vente. Un lot réservé ne peut pas recevoir de vente.',
      cols:['objet*|Réserve|text','programme|Lotissement|ref:developments','lot|Lot|ref:lots','surface|Surface (m²)|num','valeur|Valeur estimée (FCFA)|money','motif|Raison|pick+:Hausse de prix attendue,Équipement futur,Part du propriétaire,Extension,Garantie','depuis|Réservé le|date','revoir|À réexaminer le|date','suivi|Suivi|calc:tag','etat|État|pick:Conservée,Libérée','note|Décision|text'],stage:'etat',
      guard(r,{rows,old}){if(r.lot&&r.etat!=='Libérée'&&old?.lot!==r.lot){if(rows('reserves').some(x=>x.id!==r.id&&x.lot===r.lot&&x.etat!=='Libérée'))fail('Ce lot est déjà en réserve.');const v=rows('ventes').find(x=>x.lot===r.lot&&!['Désistement','Option'].includes(x.etat));if(v)fail('Ce lot porte déjà la vente '+v.reference+'.')}},
      calc:{suivi:(r,c)=>r.etat==='Libérée'?'Libérée':r.revoir&&r.revoir<=c.today?'À réexaminer':'Conservée'}},

    {key:'comptes',group:'finances',title:'Comptes de trésorerie',one:'un compte',hint:'Banques, Mobile Money et caisse. Le solde part du solde relevé à une date.',finance:true,
      cols:['nom*|Compte|text','type*|Type|pick:Banque,Mobile Money,Caisse','numero|Derniers caractères du numéro|text','depuis|Solde relevé le|date','initial|Solde relevé (FCFA)|money','lignes|Lignes importées|calc:num','attente|À rapprocher|calc:num','actif|Actif|bool'],
      calc:{lignes:(r,c)=>countBy(c,'releves','compte',r.id),attente:(r,c)=>(c.index('releves','compte').get(r.id)||[]).filter(x=>c.get('releves','etat',x)!=='Rapprochée'&&c.get('releves','etat',x)!=='Classée').length}},
    {key:'releves',group:'finances',title:'Lignes de relevé',one:'une ligne de relevé',hint:'Lignes importées d’un relevé bancaire ou Mobile Money. L’écran Trésorerie propose les rapprochements.',finance:true,hide:['empreinte'],
      cols:['libelle*|Libellé|text','compte*|Compte|ref:comptes','date*|Date|date','montant*|Montant (FCFA)|money','reference|Référence|text','rapproche|Déjà rapproché|calc:money','etat|État|calc:tag','classe|Classée sans pièce (motif)|text','fichier|Fichier importé|text','empreinte*|Empreinte de la ligne|text'],
      validate:r=>{if(!r.montant)fail('Montant non nul requis.')},
      guard(r,{old,rows}){
        if(old&&['compte','date','montant','empreinte'].some(k=>old[k]!==r[k]))fail('Une ligne importée ne se modifie pas.')
        if(!old&&rows('releves').some(x=>x.compte===r.compte&&x.empreinte===r.empreinte))fail('Cette ligne de relevé est déjà enregistrée.')
        if(r.classe&&rows('rapprochements').some(x=>x.releve===r.id))fail('Cette ligne est déjà rapprochée.')
      },
      calc:{rapproche:(r,c)=>linked(c,r),etat:(r,c)=>r.classe?'Classée':linked(c,r)===r.montant?'Rapprochée':linked(c,r)?'En partie':'À rapprocher'}},
    {key:'rapprochements',group:'finances',title:'Rapprochements',one:'un rapprochement',hint:'Lien confirmé par une personne entre une ligne de relevé et une pièce. Pour corriger, la direction supprime le lien et le refait.',finance:true,
      cols:['objet*|Rapprochement|text','releve*|Ligne de relevé|ref:releves','reglement|Règlement|ref:reglements','depense|Dépense|ref:depenses','commande|Commande|ref:commandes','decompte|Décompte|ref:decomptes','commission|Commission|ref:commissions','montant*|Montant (FCFA)|money','date|Confirmé le|date'],
      validate:r=>{if(Object.keys(TARGETS).filter(k=>r[k]).length!==1)fail('Choisissez une seule pièce.')},
      guard(r,{old,rows}){
        if(old)fail('Un rapprochement ne se modifie pas. Supprimez-le puis refaites-le.')
        const line=rows('releves').find(x=>x.id===r.releve),key=Object.keys(TARGETS).find(k=>r[k]),[sheet,amount]=TARGETS[key],piece=rows(sheet).find(x=>x.id===r[key]),all=rows('rapprochements').filter(x=>x.id!==r.id)
        const fits=(total,used)=>Math.sign(total)===Math.sign(r.montant)&&Math.abs(used+r.montant)<=Math.abs(total),sum=(k,v)=>all.filter(x=>x[k]===v).reduce((n,x)=>n+num(x.montant),0)
        if(!line||line.classe)fail('Cette ligne de relevé est classée.')
        if(!fits(line.montant,sum('releve',r.releve)))fail('Le montant dépasse ce qui reste sur la ligne de relevé.')
        if(!piece||!fits(amount(piece,rows),sum(key,r[key])))fail('Cette pièce est déjà rapprochée ou son montant ne correspond pas.')
      }},
    {key:'penalites',group:'finances',title:'Conditions de pénalité',one:'une condition',hint:'Recopiez la clause de votre contrat. L’application ne propose aucun taux.',finance:true,
      cols:['nom*|Condition|text','taux*|Taux (%)|num','rythme*|Calcul|pick:Par an au nombre de jours,Par mois commencé','franchise|Délai de grâce (jours)|num','plafond|Plafond (% du montant dû)|num','depuis|Pièces émises depuis le|date','source*|Clause ou texte|text','actif|Active|bool']},
    {key:'taux',group:'finances',title:'Taux fiscaux',one:'un taux',hint:'Taux retenus par votre expert-comptable, avec leur référence. Aucun taux n’est fourni par l’application.',finance:true,
      cols:['taxe*|Taxe|pick:TVA,AIRSI','taux*|Taux (%)|num','base|Base de l’AIRSI|pick:Montant TTC,Montant HT','depuis*|Applicable depuis le|date','fin|Jusqu’au|date','source*|Référence du texte|text'],validate:r=>{if(r.taxe==='AIRSI'&&!r.base)fail('Indiquez la base de l’AIRSI.')}},
    {key:'postes',group:'finances',title:'Comptes comptables',one:'un poste',hint:'Numéros de votre plan SYSCOHADA, fournis par votre expert-comptable. Un poste sans numéro bloque l’export du journal.',finance:true,
      cols:['poste*|Poste|pick:'+POSTES,'numero*|N° de compte|text','intitule|Intitulé|text'],guard(r,{rows}){if(rows('postes').some(x=>x.id!==r.id&&x.poste===r.poste))fail('Ce poste a déjà un compte.')},validate:r=>{if(!/^\d{2,12}$/.test(String(r.numero)))fail('N° de compte · de 2 à 12 chiffres.')}},
    {key:'mentions',group:'finances',title:'Mentions des factures',one:'une mention',hint:'Mentions exigées, relevées dans le texte applicable à votre cabinet. Chaque facture est contrôlée avant son envoi.',finance:true,
      cols:['mention*|Mention|text','controle*|Vérifiée par|pick:Texte imprimé,Référence,Date,Échéance,Client,Adresse du client,Prestation,Honoraires HT,Taux de TVA,Taux d’AIRSI,N° FNE,Nom du cabinet,Adresse du cabinet,Téléphone du cabinet','texte|Texte à imprimer|long','source*|Référence du texte|text','actif|Active|bool'],validate:r=>{if(r.controle==='Texte imprimé'&&!r.texte)fail('Saisissez le texte à imprimer.')}},
    {key:'devises',group:'finances',title:'Cours des devises',one:'un cours',hint:'Cours relevés par l’agence avec leur date et leur source. La conversion reste indicative.',finance:true,
      cols:['devise*|Devise|pick+:EUR,USD,GBP,CAD,CHF,CNY,GHS,NGN','date*|Date du cours|date','cours*|FCFA pour 1 unité|num','source*|Source|text'],validate:r=>{if(!(r.cours>0))fail('Cours positif requis.');if(r.devise==='EUR'&&Math.abs(r.cours-655.957)>.0005)fail('Parité fixe de l’euro : 655,957 FCFA.')}},
    {key:'couts',group:'finances',title:'Coûts horaires',one:'un coût',hint:'Coût complet d’une heure par personne. Il sert à la marge des dossiers et reste réservé à la direction et au comptable.',readers:['manager','superadmin','comptable'],
      cols:['objet*|Libellé|text','personne*|Personne|ref:personnel','cout*|Coût d’une heure (FCFA)|money','depuis*|Depuis le|date']},

    {key:'rapports',common:true,group:'suivi',title:'Rapports enregistrés',one:'un rapport',hint:'Modèles créés dans l’écran Rapports. Un rapport n’affiche que les registres ouverts à son lecteur.',hide:['modele'],
      cols:['nom*|Rapport|text','source*|Registre|text','modele*|Modèle|long','note|Observations|text']},
    {key:'veilles',group:'suivi',title:'Alertes sur mesures',one:'une alerte',hint:'Un avis part quand une mesure franchit votre limite. L’écran Rapports en propose la liste.',writers:['manager','superadmin'],readers:['manager','superadmin','comptable'],
      cols:['nom*|Alerte|text','mesure*|Mesure|text','sens*|Alerter si la mesure est|pick:En dessous de,Au-dessus de','limite*|Valeur limite|num','canal|Avis|pick:À l’écran,Notification,Courriel,Notification et courriel','courriel|Adresse de l’équipe|text','actif|Active|bool'],
      validate:r=>{if(/ourriel/.test(r.canal||'')&&!/^[^@\s,;]+@[^@\s,;]+\.[^@\s,;]+$/.test(r.courriel||''))fail('Indiquez l’adresse de courriel qui reçoit l’avis.')}},
    {key:'cadres',common:true,group:'suivi',title:'Cadres de résultats',one:'un cadre',hint:'Rubriques demandées par un bailleur, recopiées depuis son document. L’écran Rapports, onglet Bailleurs de fonds, les règle et les exporte.',hide:['rubriques'],
      cols:['nom*|Cadre|text','bailleur*|Bailleur|text','source*|Document du bailleur, avec sa date|text','niveaux|Niveaux de résultat, séparés par une virgule|text','rubriques*|Rubriques|long','note|Observations|text'],
      validate:r=>{let list;try{list=JSON.parse(r.rubriques)}catch{};if(!Array.isArray(list)||!list.length||list.length>40||list.some(x=>!x||typeof x.titre!=='string'||!x.titre.trim()||x.titre.length>120||!FUNDER.includes(x.champ)||x.champ==='libre'&&!/^[a-z0-9]{1,12}$/.test(x.cle||'')))fail('Rubriques · de 1 à 40, chacune avec un titre et un contenu.');if(new Set(list.filter(x=>x.champ==='libre').map(x=>x.cle)).size!==list.filter(x=>x.champ==='libre').length)fail('Deux rubriques libres portent la même clé.')}},
    {key:'indicateurs',common:true,group:'suivi',title:'Indicateurs des programmes',one:'un indicateur',hint:'Cadre de suivi d’un bailleur : valeur de départ, cible et réalisé. Une mesure de l’application remplit le réalisé.',
      cols:['nom*|Indicateur|text','projet*|Programme et bailleur|text','cadre|Cadre du bailleur|ref:cadres','niveau|Niveau de résultat|text','rang|Ordre|num','unite|Unité|text','mesure|Mesure de l’application|text','depart|Valeur de départ|num','cible*|Cible|num','constate|Réalisé saisi|num','debut|Du|date','fin|Au|date','preuve|Source de vérification|text','libres|Rubriques propres au bailleur|long','note|Commentaire|text'],hide:['libres'],
      validate:r=>{if(!r.libres)return;let v;try{v=JSON.parse(r.libres)}catch{};if(!v||typeof v!=='object'||Array.isArray(v)||Object.values(v).some(x=>typeof x!=='string'||x.length>500))fail('Rubriques propres au bailleur · contenu invalide.')}},
    {key:'segments',common:true,group:'suivi',title:'Segments de clients',one:'un segment',hint:'Sélections enregistrées dans l’écran Relation client. La liste se recalcule à chaque ouverture.',hide:['criteres'],
      cols:['nom*|Segment|text','criteres*|Critères|long','note|Usage|text']},
    {key:'telephones',common:true,group:'suivi',title:'Journal des appels',one:'un appel',hint:'Appels reçus et passés, avec leur compte rendu. L’application n’enregistre pas les conversations.',
      cols:['objet*|Objet de l’appel|text','sens*|Sens|pick:Reçu,Passé','client|Client|ref:contacts','demande|Demande de terrain|ref:attentes','dossier|Dossier|ref:dossiers','numero|Numéro|text','date*|Date|date','heure|Heure|text','duree|Durée (min)|num','issue|Issue|pick:Joint,Sans réponse,Message laissé,À rappeler','rappel|Rappeler le|date','suivi|Rappel|calc:tag','agent|Suivi par|ref:personnel','note|Compte rendu|long'],validate:times('heure'),
      calc:{suivi:(r,c)=>!r.rappel?'':(r.client||r.demande)&&c.rows('telephones').some(x=>x.id!==r.id&&x.sens==='Passé'&&x.date>=r.date&&x.id>r.id&&(r.client?x.client===r.client:x.demande===r.demande))?'Fait':r.rappel<c.today?'En retard':r.rappel===c.today?'Aujourd’hui':'Prévu'}},
    {key:'familles',common:true,group:'suivi',title:'Familles et indivisions',one:'une famille',hint:'Relie plusieurs clients à un patrimoine commun. Les droits de chacun relèvent du notaire.',
      cols:['nom*|Famille ou indivision|text','type|Type|pick:Famille,Indivision,Succession','referent|Représentant|ref:contacts','acte|Acte ou mandat|text','personnes|Membres|calc:num','parts|Quotes-parts (%)|calc:num','note|Observations|long'],calc:{personnes:(r,c)=>countBy(c,'membres','famille',r.id),parts:(r,c)=>Math.round(sumBy(c,'membres','famille',r.id,'quote')*100)/100}},
    {key:'membres',common:true,group:'suivi',title:'Membres des familles',one:'un membre',hint:'Un client par ligne, avec son lien et sa quote-part.',
      cols:['lien*|Lien ou qualité|pick+:Conjoint,Enfant,Parent,Frère ou sœur,Héritier,Indivisaire,Mandataire','famille*|Famille|ref:familles','client*|Client|ref:contacts','quote|Quote-part (%)|num','note|Observations|text'],
      guard(r,{rows}){const same=rows('membres').filter(x=>x.famille===r.famille&&x.id!==r.id);if(same.some(x=>x.client===r.client))fail('Ce client est déjà membre de cette famille.');if(same.reduce((n,x)=>n+num(x.quote),num(r.quote))>100.005)fail('Les quotes-parts dépassent 100 %.')}}
  )
  function pointState(r){
    if(!['hrms','vrms','pdop','statut'].some(k=>has(r[k])))return 'Non qualifié'
    return (r.statut&&r.statut!=='Fix')||num(r.hrms)>.03||num(r.vrms)>.05||num(r.pdop)>4?'Rejeté':'Conforme'
  }
  const fail=m=>{throw Object.assign(Error(m),{status:422})}
  const sheets={}
  for(const def of defs){
    const columns=def.cols.map(spec=>{
      const [name,label,...rest]=spec.split('|'),[type,options]=[rest.join('|').split(':')[0],rest.join('|').split(':').slice(1).join(':')]
      const col={key:name.replace('*',''),label,type:type.replace('+',''),required:name.endsWith('*')}
      if(type.endsWith('+'))col.open=true
      if(col.type==='pick')col.options=options.split(',').filter(Boolean)
      if(col.type==='ref')col.ref=options
      if(col.type==='calc'){col.calc=true;col.format=options;col.type=options==='date'?'date':['tag','text'].includes(options)?'text':'num'}
      return Object.freeze(col)
    })
    const {cols,...rest}=def
    sheets[def.key]=Object.freeze({calc:{},...rest,columns,inputs:columns.filter(c=>!c.calc),name:columns[0].key})
  }

  function value(col,v){
    if(v===null||v===undefined||typeof v==='string'&&!v.trim())return null
    const bad=m=>fail(col.label+' · '+m)
    if(['num','money','coord'].includes(col.type)){
      const n=typeof v==='number'?v:typeof v==='string'?(v.trim().startsWith('=')?landCore.formula(v):Number(v.replace(/FCFA|XOF|m²|%/gi,'').replace(/[\s\u00a0\u202f]/g,'').replace(',','.'))):NaN
      if(!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER)bad('nombre attendu.')
      if(col.type==='money'&&!Number.isInteger(Math.round(n)))bad('montant invalide.')
      if(/ sur 10$/.test(col.label)&&n>10)bad('note de 0 à 10.')
      if(n<0&&!(col.type==='coord'||['ajustement','montant','initial','limite','cstanding','cvetuste','cemplacement','cvue','ctitre'].includes(col.key)))bad('valeur positive attendue.')
      if(/%/.test(col.label)&&n>100)bad('pourcentage de 0 à 100.')
      if(/%/.test(col.label)&&n<=-100)bad('baisse de moins de 100 %.')
      if(/^lat/.test(col.key)&&Math.abs(n)>90||/^lon/.test(col.key)&&Math.abs(n)>180)bad('coordonnée invalide.')
      if(col.key==='mois'&&(!Number.isInteger(n)||n>240))bad('de 0 à 240 mensualités.')
      if(col.key==='objectif'&&(!Number.isInteger(n)||n>3650))bad('nombre entier de jours, 3 650 au maximum.')
      return col.type==='money'?Math.round(n):n
    }
    if(col.type==='bool'){
      if(typeof v==='boolean')return v||null
      const t=plain(v)
      if(['OUI','VRAI','TRUE','1','X'].includes(t))return true
      if(['NON','FAUX','FALSE','0'].includes(t))return null
      bad('Oui ou Non attendu.')
    }
    if(col.type==='ref'){
      const n=Number(v)
      if(!Number.isSafeInteger(n)||n<1)bad('choisissez une fiche dans la liste.')
      return n
    }
    if(typeof v!=='string'&&typeof v!=='number')bad('texte attendu.')
    let s=String(v).trim()
    if(col.type==='date'){
      const fr=/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s)
      if(fr)s=fr[3]+'-'+fr[2].padStart(2,'0')+'-'+fr[1].padStart(2,'0')
      const d=new Date(s+'T00:00:00Z')
      if(!/^\d{4}-\d\d-\d\d$/.test(s)||Number.isNaN(+d)||d.toISOString().slice(0,10)!==s||s<'1900'||s>'2200')bad('date invalide, attendu JJ/MM/AAAA.')
      return s
    }
    if(col.type==='pick'){
      const hit=col.options.find(o=>plain(o)===plain(s))
      if(hit)return hit
      if(!col.open)bad('choix inconnu « '+s.slice(0,40)+' ».')
    }
    if(s.length>(col.type==='long'?8000:240))bad('texte trop long.')
    return s
  }
  // Nettoie les seules cellules transmises. null efface une cellule.
  function clean(sheet,cells){
    const def=Object.hasOwn(sheets,sheet)?sheets[sheet]:fail('Registre inconnu.')
    if(!cells||typeof cells!=='object'||Array.isArray(cells))fail('Cellules invalides.')
    const out={}
    for(const key of Object.keys(cells)){
      const col=def.inputs.find(c=>c.key===key)||fail('Colonne inconnue ou calculée · '+String(key).slice(0,40))
      out[key]=value(col,cells[key])
    }
    return out
  }
  function complete(sheet,row){
    const def=sheets[sheet],missing=def.inputs.filter(c=>c.required&&!has(row[c.key]))
    if(missing.length)fail('À compléter · '+missing.map(c=>c.label).join(', '))
    def.validate?.(row)
  }
  // Droits par registre. Le contrôle serveur utilise la même règle que l’écran.
  function right(sheet,user,perm='read'){
    const def=Object.hasOwn(sheets,sheet)&&sheets[sheet]
    if(!def||!user)return false
    const denied=user.restrictions||[]
    if(def.readers&&!def.readers.includes(user.role))return false
    if(perm!=='read'&&def.writers&&!def.writers.includes(user.role))return false
    if(perm!=='read'){
      if(['readOnly','lots'].some(k=>denied.includes(k))||perm==='del'&&denied.includes('delete'))return false
      if(def.finance&&denied.includes('payments'))return false
    }
    const role=user.role
    if(['manager','superadmin'].includes(role))return !(perm==='del'&&def.final)
    if(perm==='read')return def.finance?['comptable','caisse','foncier','agent','viewer'].includes(role):true
    if(perm==='del')return role==='foncier'&&!def.finance&&!def.final
    if(def.finance||def.readers)return role==='comptable'||role==='caisse'&&sheet==='reglements'
    if(['agent','foncier'].includes(role)||def.common&&role==='comptable'||def.team&&['juriste','inspecteur'].includes(role))return true
    if(role==='juriste')return ['parcellaire','dossiers','rural'].includes(def.group)
    return role==='inspecteur'&&(def.group==='topo'||sheet==='missions')
  }
  // Succursale d’une fiche : sa colonne, puis la personne qui la suit, puis la fiche dont elle dépend, puis celle de son auteur.
  const EVERYWHERE='Toutes',sameBranch=(a,b)=>plain(a).trim().toLowerCase()===plain(b).trim().toLowerCase()
  const FOLLOWS=['vendeur','agent','personne','chef'],BELONGS=['vente','dossier','mission','travaux','parcelle']
  const first=(keys,list)=>[...list.filter(c=>keys.includes(c.key)).sort((a,b)=>keys.indexOf(a.key)-keys.indexOf(b.key)),...list.filter(c=>!keys.includes(c.key))]
  function branchOf(record,get,seen=new Set()){
    if(!record||seen.has(record.id)||seen.size>12||!Object.hasOwn(sheets,record.sheet))return ''
    seen.add(record.id)
    const {cells}=record,known=v=>{const s=String(v??'').trim();return s&&!sameBranch(s,EVERYWHERE)?s:''}
    if(cells.agence)return known(cells.agence)
    if(record.sheet==='personnel')return known(record.branch)
    const refs=sheets[record.sheet].inputs.filter(c=>c.type==='ref'&&cells[c.key]&&Object.hasOwn(sheets,c.ref))
    for(const c of first(FOLLOWS,refs.filter(c=>c.ref==='personnel'))){const at=known(get(cells[c.key])?.cells?.agence);if(at)return at}
    for(const c of first(BELONGS,refs.filter(c=>c.ref!=='personnel'))){const at=branchOf(get(cells[c.key]),get,seen);if(at)return at}
    return known(record.branch)
  }
  // Contexte de calcul · index construits une seule fois par lecture.
  function context(records,today){
    const store=new Map(),indexes=new Map(),risks=new Map()
    for(const r of records){
      if(!store.has(r.sheet))store.set(r.sheet,[])
      store.get(r.sheet).push({...r.cells,id:r.id})
    }
    let names
    const ctx={today,rows:s=>store.get(s)||[],
      index(sheet,key){
        let entry=indexes.get(sheet)
        if(!entry)indexes.set(sheet,entry=new Map())
        const slot=String(key)
        if(!entry.has(slot)){
          const map=new Map(),pick=typeof key==='function'?key:r=>r[key]
          for(const r of ctx.rows(sheet)){const k=pick(r);if(k===null||k===undefined)continue;if(map.has(k))map.get(k).push(r);else map.set(k,[r])}
          entry.set(slot,map)
        }
        return entry.get(slot)
      },
      homonyms(){
        if(names)return names
        const seen=new Map()
        for(const r of ctx.rows('parcelles'))if(has(r.lotissement)&&has(r.commune)){const k=plain(r.lotissement);if(!seen.has(k))seen.set(k,new Set());seen.get(k).add(plain(r.commune))}
        return names=new Set([...seen].filter(([,s])=>s.size>1).map(([k])=>k))
      },
      risk(r){if(!risks.has(r.id))risks.set(r.id,risk(r,ctx));return risks.get(r.id)},
      get:(sheet,col,row)=>{const def=sheets[sheet],c=def.columns.find(x=>x.key===col);return c?.calc?def.calc[col](row,ctx):row[col]}
    }
    return ctx
  }
  globalThis.landSheets=Object.freeze({odometer,lastReading,funder:FUNDER,branchOf,sameBranch,EVERYWHERE,gearUse,amounts,optionEnd,optionPaid,optionState,activeSale,valuationSnapshot,valuationDrift,snapshotText,required,partiesOf,partiesText,PRESENCE,pvText,signText,strokesOk,agreed,ruralGaps,ruleGaps,floors,criteria:COEFS,sheets,groups,clean,complete,right,context,schedule,saleDue,missing,split,sameName,metres,threshold,thresholds:SEUILS,checks:CHECKS,clock,worked,annuity,risk,riskLabel,plain,lotKey,addMonths,addDays,days,value})
})()
