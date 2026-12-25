// Chiffres de l’agence · résultat, trésorerie, marges, pénalités, journal, fiscalité, ventes et rapports libres.
// Calculs purs, identiques à l’écran et sur le serveur. Chaque montant vient des registres et porte sa formule.
;(()=>{
  const {sheets,amounts,schedule,addDays,addMonths,days,plain,optionState,activeSale}=landSheets
  const num=v=>typeof v==='number'&&Number.isFinite(v)?v:0,sum=(list,fn=x=>x)=>list.reduce((n,x)=>n+num(fn(x)),0)
  const within=(d,from,to)=>!!d&&(!from||d>=from)&&(!to||d<=to)
  const share=(a,b)=>b?a/b*100:null
  const middle=(list,q=.5)=>{if(!list.length)return null;const a=[...list].sort((x,y)=>x-y),i=(a.length-1)*q,l=Math.floor(i);return a[l]+(a[Math.ceil(i)]-a[l])*(i-l)}
  const SIGNED=['Réservation','Promesse','Vente définitive'],signed=s=>SIGNED.includes(s.etat)
  const issued=f=>['Facture','Avoir'].includes(f.type||'Facture')&&f.etat==='Émise'
  const sign=f=>f.type==='Avoir'?-1:1
  const spent=d=>['Validé','Remboursé'].includes(d.etat)&&num(d.montant)
  const bought=c=>['Reçue','Payée'].includes(c.etat)&&num(c.montant)
  const billed=d=>['Validé','Payé'].includes(d.etat)
  const paidOn={depenses:d=>d.paye||d.date,commandes:c=>c.etat==='Payée'?c.paye||c.recu||c.date:null,decomptes:d=>d.etat==='Payé'?d.paye:null,commissions:c=>c.date}
  const costOf=x=>num(x.montant)-num(x.taxe)
  const commission=s=>s.prix&&s.taux?Math.round(s.prix*s.taux/100):0
  const receiver=(s,ctx)=>s.apporteur||ctx.rows('personnel').find(p=>p.id===s.vendeur)?.nom||'À préciser'
  const ordersPaid=ctx=>new Set(ctx.rows('depenses').filter(d=>spent(d)&&d.commande).map(d=>d.commande))
  const rowOf=(ctx,sheet,id)=>id?ctx.index(sheet,'id').get(id)?.[0]:undefined
  const caseOf=(ctx,x)=>x.dossier||rowOf(ctx,'missions',x.mission)?.dossier||null

  // --- Résultat, trésorerie, créances et dettes -----------------------------------------------------------------
  function result({ctx,rental=[]},from,to){
    const lines=[],put=(group,name,value,formula)=>lines.push({group,name,value:Math.round(value),formula}),inside=d=>within(d,from,to)
    const bills=ctx.rows('factures').filter(f=>issued(f)&&inside(f.date)),sales=ctx.rows('ventes').filter(s=>s.etat==='Vente définitive'&&inside(s.date))
    put('Produits','Honoraires facturés',sum(bills,f=>sign(f)*amounts(f).net),'Factures émises HT après remise, moins les avoirs. Les débours et les taxes sont exclus.')
    put('Produits','Ventes de lots définitives',sum(sales,s=>s.prix),'Prix des ventes à l’état « Vente définitive », à leur date.')
    if(rental.length)put('Produits','Commissions de gestion locative',sum(rental.filter(x=>inside(x.date)),x=>x.montant),'Loyers encaissés × taux du mandat enregistré au paiement.')
    const direct=d=>d.dossier||d.mission||d.programme||d.nature==='Acquisition foncière'
    const costs=ctx.rows('depenses').filter(d=>spent(d)&&inside(d.date)&&d.nature!=='Débours client'&&!d.commande)
    put('Coûts directs','Frais rattachés à un dossier ou un lotissement',sum(costs.filter(direct),costOf),'Frais validés hors TVA récupérable, liés à un dossier, une mission ou un lotissement.')
    put('Coûts directs','Achats et sous-traitance',sum(ctx.rows('commandes').filter(c=>bought(c)&&inside(c.recu||c.date)),costOf),'Commandes reçues ou payées, hors TVA récupérable.')
    put('Coûts directs','Travaux des entrepreneurs',sum(ctx.rows('decomptes').filter(d=>billed(d)&&inside(d.date)),d=>ctx.get('decomptes','attache',d)),'Décomptes validés ou payés, avant retenue de garantie.')
    put('Coûts directs','Commissions sur ventes définitives',sum(sales,commission),'Prix × taux de commission des ventes définitives de la période.')
    const general=new Map();for(const d of costs.filter(d=>!direct(d))){const k=d.nature||'Autre';general.set(k,(general.get(k)||0)+costOf(d))}
    for(const [k,v] of [...general].sort((a,b)=>b[1]-a[1]))put('Charges générales',k,v,'Frais validés de cette nature, sans dossier ni lotissement.')
    const total=g=>sum(lines.filter(l=>l.group===g),l=>l.value),income=total('Produits'),directs=total('Coûts directs'),general_=total('Charges générales')
    const waiting=ctx.rows('depenses').filter(d=>(d.etat||'À valider')==='À valider'&&inside(d.date)&&d.nature!=='Débours client')
    return {lines,income,direct:directs,gross:income-directs,general:general_,net:income-directs-general_,rate:share(income-directs,income),waiting:{count:waiting.length,total:sum(waiting,d=>d.montant)}}
  }
  const months=(from,to)=>{const out=[];for(let d=from.slice(0,7)+'-01';d<=to&&out.length<60;d=addMonths(d,1))out.push(d.slice(0,7));return out}
  const monthly=(data,from,to)=>months(from,to).map(ym=>{const a=ym+'-01'<from?from:ym+'-01',end=addDays(addMonths(ym+'-01',1),-1),r=result(data,a,end>to?to:end);return {ym,income:r.income,costs:r.direct+r.general,net:r.net}})

  const BYMODE={Espèces:'Caisse','Mobile Money (constaté)':'Mobile Money'},till=mode=>BYMODE[mode]||'Banque'
  // Tous les mouvements d’argent, un par pièce. Une commande payée par une dépense ne compte qu’une fois.
  function moves(ctx){
    const type=x=>rowOf(ctx,'comptes',x.compte)?.type||'Non précisé',covered=ordersPaid(ctx),out=[]
    for(const r of ctx.rows('reglements'))out.push({date:r.date,montant:num(r.montant),type:till(r.mode),nature:r.vente?'Règlements de ventes':'Règlements de factures',sheet:'reglements',id:r.id})
    for(const d of ctx.rows('depenses'))if(spent(d))out.push({date:paidOn.depenses(d),montant:-d.montant,type:type(d),nature:'Frais et débours payés',sheet:'depenses',id:d.id})
    for(const c of ctx.rows('commandes'))if(bought(c)&&c.etat==='Payée'&&!covered.has(c.id))out.push({date:paidOn.commandes(c),montant:-c.montant,type:type(c),nature:'Commandes payées',sheet:'commandes',id:c.id})
    for(const d of ctx.rows('decomptes'))if(d.etat==='Payé')out.push({date:d.paye,montant:-ctx.get('decomptes','net',d),type:type(d),nature:'Décomptes payés',sheet:'decomptes',id:d.id})
    for(const c of ctx.rows('commissions'))out.push({date:c.date,montant:-c.montant,type:till(c.mode),nature:'Commissions versées',sheet:'commissions',id:c.id})
    return out
  }
  function cash({ctx},from,to){
    const accounts=ctx.rows('comptes').filter(a=>a.depuis&&a.initial!==undefined),types=['Banque','Mobile Money','Caisse','Non précisé'],all=moves(ctx),notes=[]
    const rows=types.map(type=>{
      const own=accounts.filter(a=>a.type===type),since=own.map(a=>a.depuis).sort().at(-1),opening=sum(own,a=>a.initial),mine=all.filter(m=>m.type===type&&m.date&&(!since||m.date>since))
      if(new Set(own.map(a=>a.depuis)).size>1)notes.push('Les comptes « '+type+' » ont des dates de relevé différentes. Relevez-les le même jour.')
      if(!own.length&&mine.length)notes.push(type==='Non précisé'?'Des paiements n’indiquent pas le compte débité.':'Aucun solde relevé pour « '+type+' » : seuls les mouvements sont comptés.')
      const at=d=>opening+sum(mine.filter(m=>m.date<=d),m=>m.montant),before=addDays(from,-1)
      return {type,since,opening,start:!since||before>=since?at(before):opening,entrees:sum(mine.filter(m=>within(m.date,from,to)&&m.montant>0),m=>m.montant),sorties:-sum(mine.filter(m=>within(m.date,from,to)&&m.montant<0),m=>m.montant),end:at(to),known:!!own.length,used:!!own.length||!!mine.length}
    }).filter(r=>r.used)
    const missing=all.filter(m=>!m.date).length;if(missing)notes.push(missing+' mouvement(s) sans date ne sont pas comptés.')
    return {rows,notes,start:sum(rows,r=>r.start),entrees:sum(rows,r=>r.entrees),sorties:sum(rows,r=>r.sorties),end:sum(rows,r=>r.end),known:rows.some(r=>r.known)}
  }
  const AGES=['À échoir','1 à 30 j','31 à 60 j','61 à 90 j','Plus de 90 j'],age=(due,today)=>{if(!due||due>=today)return AGES[0];const n=days(due,today);return n<=30?AGES[1]:n<=60?AGES[2]:n<=90?AGES[3]:AGES[4]}
  function receivables({ctx}){
    const out=[]
    for(const f of ctx.rows('factures'))if(f.type!=='Avoir'&&issued(f)){const rest=ctx.get('factures','reste',f);if(rest>0)out.push({sheet:'factures',id:f.id,nom:f.reference,client:f.client,due:f.echeance||null,montant:rest,age:age(f.echeance,ctx.today)})}
    for(const s of ctx.rows('ventes'))if(signed(s)){
      let paid=sum(ctx.index('reglements','vente').get(s.id)||[],r=>r.montant);const plan=schedule(s),steps=!s.date?[{date:null,amount:num(s.prix)}]:plan.length?[{date:s.date,amount:num(s.apport)},...plan]:[{date:s.date,amount:num(s.prix)}]
      for(const e of steps){const used=Math.min(Math.max(0,paid),e.amount);paid-=used;if(e.amount-used>0)out.push({sheet:'ventes',id:s.id,nom:s.reference,client:s.client,due:e.date,montant:e.amount-used,age:age(e.date,ctx.today)})}
    }
    return {rows:out,ages:AGES.map(a=>[a,sum(out.filter(x=>x.age===a),x=>x.montant)]),total:sum(out,x=>x.montant),late:sum(out.filter(x=>x.age!==AGES[0]),x=>x.montant)}
  }
  const commissionLeft=(ctx,s)=>Math.max(0,(signed(s)?commission(s):0)-sum(ctx.index('commissions','vente').get(s.id)||[],x=>x.montant))
  function payables({ctx}){
    const out=[],covered=ctx.index('depenses','commande'),add=(sheet,r,name,who,amount,due)=>{if(amount>0)out.push({sheet,id:r.id,nom:name,tiers:who||'À préciser',montant:amount,due:due||null,age:age(due,ctx.today)})}
    for(const c of ctx.rows('commandes'))if(c.etat==='Reçue')add('commandes',c,c.objet,c.fournisseur,num(c.montant)-sum((covered.get(c.id)||[]).filter(spent),d=>d.montant),c.echeance)
    for(const d of ctx.rows('decomptes'))if(billed(d)){if(d.etat==='Validé')add('decomptes',d,d.objet,d.entreprise,ctx.get('decomptes','net',d));add('decomptes',d,'Retenue de garantie · '+d.objet,d.entreprise,Math.round(ctx.get('decomptes','attache',d)*num(d.retenue)/100))}
    for(const s of ctx.rows('ventes'))add('ventes',s,'Commission · '+s.reference,receiver(s,ctx),commissionLeft(ctx,s))
    return {rows:out,ages:AGES.map(a=>[a,sum(out.filter(x=>x.age===a),x=>x.montant)]),total:sum(out,x=>x.montant),late:sum(out.filter(x=>x.age!==AGES[0]),x=>x.montant)}
  }

  // --- Marge par dossier, activité, commune, agence et personne --------------------------------------------------------
  function hourCost(ctx,person,date){return (ctx.index('couts','personne').get(person)||[]).filter(c=>!date||c.depuis<=date).sort((a,b)=>a.depuis.localeCompare(b.depuis)||a.id-b.id).at(-1)?.cout}
  function caseMargin(ctx,id,from,to){
    const inside=d=>!from&&!to||within(d,from,to),bills=(ctx.index('factures','dossier').get(id)||[]).filter(f=>issued(f)&&inside(f.date)),time=(ctx.index('temps','dossier').get(id)||[]).filter(t=>inside(t.date))
    const costs=ctx.index('depenses',caseKey(ctx)).get(id)?.filter(d=>spent(d)&&inside(d.date))||[],orders=(ctx.index('commandes','dossier').get(id)||[]).filter(c=>bought(c)&&inside(c.recu||c.date)),direct=costs.filter(d=>d.nature!=='Débours client'&&!d.commande)
    let hours=0,labour=0,unknown=0
    for(const t of time){hours+=num(t.heures);const c=hourCost(ctx,t.personne,t.date);c===undefined?unknown+=num(t.heures):labour+=num(t.heures)*c}
    const out={ca:sum(bills,f=>sign(f)*amounts(f).net),heures:hours,sansCout:unknown,temps:Math.round(labour),frais:sum(direct,costOf),soustraitance:sum(orders,costOf),debours:sum(costs.filter(d=>d.nature==='Débours client'),d=>d.montant),refactures:sum(bills,f=>sign(f)*num(f.debours))}
    out.couts=out.temps+out.frais+out.soustraitance;out.marge=out.ca-out.couts;out.taux=share(out.marge,out.ca)
    return out
  }
  const keys=new WeakMap(),caseKey=ctx=>{if(!keys.has(ctx))keys.set(ctx,Object.assign(d=>caseOf(ctx,d),{toString:()=>'dossier-ou-mission'}));return keys.get(ctx)}
  function cases({ctx},from,to){return ctx.rows('dossiers').map(d=>({row:d,...caseMargin(ctx,d.id,from,to)})).filter(m=>m.ca||m.couts||m.heures||m.debours)}
  const FAMILY={Bornage:'Urbain',Morcellement:'Urbain','Dossier technique':'Urbain',ACD:'Urbain',Lotissement:'Lotissement',Expertise:'Expertise',VRD:'VRD','Foncier rural':'Foncier rural'}
  const familyOf=(ctx,x)=>{
    if(x.activite)return x.activite
    if(x.prestation&&FAMILY[x.prestation])return FAMILY[x.prestation]
    const id=caseOf(ctx,x),bill=id&&(ctx.index('factures','dossier').get(id)||[]).find(f=>FAMILY[f.prestation]);if(bill)return FAMILY[bill.prestation]
    if(id){const p=rowOf(ctx,'dossiers',id)?.procedure;return p==='Approbation de lotissement'?'Lotissement':'Urbain'}
    return x.travaux?'VRD':x.programme?'Lotissement':'Non réparti'
  }
  function townOf(data,x){
    const {ctx}=data,project=id=>data.developments?.find(d=>d.id===id),file=rowOf(ctx,'dossiers',caseOf(ctx,x)),plot=rowOf(ctx,'parcelles',x.parcelle||file?.parcelle||rowOf(ctx,'missions',x.mission)?.parcelle)
    return file?.commune||plot?.commune||project(x.programme||file?.programme)?.city||(x.lot?project(data.lots?.find(l=>l.id===x.lot)?.developmentId)?.city:null)||'Non renseignée'
  }
  function agencyOf(ctx,x){const p=id=>rowOf(ctx,'personnel',id)?.agence,file=rowOf(ctx,'dossiers',caseOf(ctx,x));return x.agence||p(x.vendeur)||p(x.agent)||p(x.personne)||p(x.chef)||file?.agence||p(file?.agent)||'Non attribuée'}
  // Même calcul pour une activité, une commune ou une agence : chaque pièce va dans une seule ligne, le total est donc exact.
  function split(data,from,to,by){
    const {ctx,rental=[]}=data,map=new Map(),inside=d=>within(d,from,to),key={activite:x=>familyOf(ctx,x),commune:x=>townOf(data,x),agence:x=>agencyOf(ctx,x)}[by]
    const at=k=>{if(!map.has(k))map.set(k,{nom:k,ca:0,ventes:0,temps:0,heures:0,sansCout:0,frais:0,soustraitance:0,travaux:0,commissions:0});return map.get(k)}
    for(const f of ctx.rows('factures'))if(issued(f)&&inside(f.date))at(key(f)).ca+=sign(f)*amounts(f).net
    for(const s of ctx.rows('ventes'))if(s.etat==='Vente définitive'&&inside(s.date)){const r=at(by==='activite'?'Lotissement':key(s));r.ventes+=num(s.prix);r.commissions+=commission(s)}
    if(by==='activite')for(const x of rental)if(inside(x.date))at('Gestion locative').ca+=num(x.montant)
    for(const t of ctx.rows('temps'))if(inside(t.date)){const r=at(key(t)),c=hourCost(ctx,t.personne,t.date);r.heures+=num(t.heures);c===undefined?r.sansCout+=num(t.heures):r.temps+=num(t.heures)*c}
    for(const d of ctx.rows('depenses'))if(spent(d)&&inside(d.date)&&d.nature!=='Débours client'&&!d.commande)at(key(d)).frais+=costOf(d)
    for(const c of ctx.rows('commandes'))if(bought(c)&&inside(c.recu||c.date))at(key(c)).soustraitance+=costOf(c)
    for(const d of ctx.rows('decomptes'))if(billed(d)&&inside(d.date))at(by==='activite'?'VRD':key({programme:d.programme||rowOf(ctx,'travaux',d.travaux)?.programme})).travaux+=ctx.get('decomptes','attache',d)
    return [...map.values()].map(r=>{r.temps=Math.round(r.temps);const produits=r.ca+r.ventes,couts=r.temps+r.frais+r.soustraitance+r.travaux+r.commissions;return {...r,produits,couts,marge:produits-couts,taux:share(produits-couts,produits)}}).sort((a,b)=>b.produits-a.produits||a.nom.localeCompare(b.nom,'fr'))
  }
  function teams({ctx},from,to){
    const inside=d=>within(d,from,to)
    return ctx.rows('personnel').map(p=>{
      const time=(ctx.index('temps','personne').get(p.id)||[]).filter(t=>inside(t.date)),hours=f=>sum(time.filter(f),t=>t.heures),files=f=>new Set(time.filter(t=>t.dossier&&f(t)).map(t=>t.dossier)).size
      const field=t=>['Levé','Déplacement'].includes(t.tache),draw=t=>['Dessin','Calcul'].includes(t.tache),again=t=>t.tache==='Retouche',missions=ctx.rows('missions').filter(m=>m.chef===p.id&&m.etat==='Terminée'&&inside(m.fin||m.debut))
      const per=f=>files(f)?hours(t=>f(t)&&t.dossier)/files(f):null
      return {row:p,heures:hours(()=>true),dossiers:files(()=>true),leve:per(field),dessin:per(draw),retouche:share(hours(again),hours(()=>true)),missions:missions.length,duree:missions.length?sum(missions,m=>days(m.debut,m.fin||m.debut)+1)/missions.length:null,incidents:missions.filter(m=>m.incident&&m.incident!=='Aucun').length}
    }).filter(r=>r.heures||r.missions)
  }
  function agencies(data,from,to){
    const {ctx}=data,base=split(data,from,to,'agence'),names=new Set([...base.map(r=>r.nom),...ctx.rows('personnel').map(p=>p.agence).filter(Boolean)])
    return [...names].map(nom=>{
      const own=x=>agencyOf(ctx,x)===nom,files=ctx.rows('dossiers').filter(own),open=files.filter(d=>!['Obtenu','Remis','Abandonné'].includes(d.etape)),late=open.filter(d=>ctx.get('dossiers','alerte',d)==='En retard')
      const paid=ctx.rows('reglements').filter(r=>within(r.date,from,to)&&own(rowOf(ctx,'factures',r.facture)||rowOf(ctx,'ventes',r.vente)||{})),notes=ctx.rows('reclamations').filter(r=>within(r.date,from,to)&&r.note10!==undefined&&own(r))
      const b=base.find(r=>r.nom===nom)||{produits:0,couts:0,marge:0,taux:null}
      return {nom,equipe:ctx.rows('personnel').filter(p=>p.actif&&(p.agence||'Non attribuée')===nom).length,ouverts:open.length,retard:share(late.length,open.length),obtenus:files.filter(d=>within(d.obtenu,from,to)).length,encaisse:sum(paid,r=>r.montant),produits:b.produits,couts:b.couts,marge:b.marge,taux:b.taux,note:notes.length?sum(notes,r=>r.note10)/notes.length:null}
    }).sort((a,b)=>b.produits-a.produits||a.nom.localeCompare(b.nom,'fr'))
  }

  // --- Commerce : canaux, vendeurs, apporteurs, opérations et prix -----------------------------------------------------------
  // Un client est acquis à la date de sa première facture émise ou de sa première vente signée.
  function firsts(ctx){
    const map=new Map(),see=(x,sheet)=>{if(x.client&&x.date&&(!map.has(x.client)||x.date<map.get(x.client).date))map.set(x.client,{date:x.date,canal:x.canal||null,sheet,id:x.id})}
    for(const f of ctx.rows('factures'))if(issued(f)&&f.type!=='Avoir'&&!f.origine)see(f,'factures')
    for(const s of ctx.rows('ventes'))if(signed(s))see(s,'ventes')
    return map
  }
  function channels({ctx},from,to){
    const map=new Map(),at=k=>{k=k||'Non renseigné';if(!map.has(k))map.set(k,{canal:k,demandes:0,converties:0,clients:0,depense:0,produits:0});return map.get(k)}
    const first=firsts(ctx),asked=client=>(ctx.index('attentes','client').get(client)||[]).filter(a=>a.origine).sort((a,b)=>String(a.date).localeCompare(String(b.date)))[0]?.origine,canal=x=>x.canal||asked(x.client)
    for(const a of ctx.rows('attentes'))if(within(a.date,from,to)){const r=at(a.origine);r.demandes++;const f=first.get(a.client);if(a.etat==='Satisfaite'||f&&f.date>=a.date)r.converties++}
    for(const [client,f] of first)if(within(f.date,from,to))at(f.canal||asked(client)).clients++
    for(const d of ctx.rows('depenses'))if(spent(d)&&within(d.date,from,to)&&(d.canal||d.nature==='Publicité'))at(d.canal).depense+=costOf(d)
    for(const f of ctx.rows('factures'))if(issued(f)&&within(f.date,from,to))at(canal(f)).produits+=sign(f)*amounts(f).net
    for(const s of ctx.rows('ventes'))if(signed(s)&&within(s.date,from,to)){const r=at(canal(s));r.produits+=num(s.prix);if(s.apporteur)r.depense+=commission(s)}
    const rows=[...map.values()].map(r=>({...r,taux:share(r.converties,r.demandes),cout:r.clients&&r.depense?Math.round(r.depense/r.clients):null,retour:r.depense?r.produits/r.depense:null})).sort((a,b)=>b.produits-a.produits||b.demandes-a.demandes)
    const t={demandes:sum(rows,r=>r.demandes),converties:sum(rows,r=>r.converties),clients:sum(rows,r=>r.clients),depense:sum(rows,r=>r.depense),produits:sum(rows,r=>r.produits)}
    return {rows,...t,taux:share(t.converties,t.demandes),cout:t.clients&&t.depense?Math.round(t.depense/t.clients):null}
  }
  function quotes({ctx},from,to,who){
    const list=ctx.rows('factures').filter(f=>f.type==='Devis'&&!['Brouillon','Annulée'].includes(f.etat||'Brouillon')&&within(f.date,from,to)&&(who===undefined||(f.vendeur||null)===who)),won=list.filter(f=>f.etat==='Accepté')
    return {envoyes:list.length,acceptes:won.length,refuses:list.filter(f=>f.etat==='Refusé').length,taux:share(won.length,list.length),panier:won.length?Math.round(sum(won,f=>amounts(f).net)/won.length):null,montant:sum(won,f=>amounts(f).net)}
  }
  function sellers(data,from,to){
    const {ctx}=data,ids=new Set([...ctx.rows('ventes'),...ctx.rows('factures')].map(x=>x.vendeur||null)),out=[]
    for(const id of ids){
      const sales=ctx.rows('ventes').filter(s=>(s.vendeur||null)===id&&signed(s)&&within(s.date,from,to)),bills=ctx.rows('factures').filter(f=>(f.vendeur||null)===id&&issued(f)&&within(f.date,from,to)),q=quotes(data,from,to,id),ca=sum(bills,f=>sign(f)*amounts(f).net),amount=sum(sales,s=>s.prix)
      if(sales.length||bills.length||q.envoyes)out.push({id,nom:id?rowOf(ctx,'personnel',id)?.nom||'Fiche retirée':'Sans vendeur',lots:sales.length,ventes:amount,panier:sales.length?Math.round(amount/sales.length):null,honoraires:ca,total:ca+amount,devis:q})
    }
    return out.sort((a,b)=>b.total-a.total)
  }
  function targets(data,year){
    const {ctx,lots=[]}=data,place=new Map(lots.map(l=>[l.id,l.developmentId]))
    return ctx.rows('objectifs').filter(o=>o.annee===year&&(o.periode||o.vendeur)).map(goal=>{
      const from=year+'-'+String(goal.periode||1).padStart(2,'0')+'-01',to=goal.periode?addDays(addMonths(from,1),-1):year+'-12-31',list=ctx.rows('ventes').filter(s=>signed(s)&&within(s.date,from,to)&&(!goal.vendeur||s.vendeur===goal.vendeur)&&(!goal.lotissement||place.get(s.lot)===goal.lotissement))
      return {goal,from,to,lots:list.length,ventes:sum(list,s=>s.prix)}
    }).sort((a,b)=>a.from.localeCompare(b.from)||a.goal.id-b.goal.id)
  }
  function brokers({ctx},from,to){
    const map=new Map(),at=nom=>{const k=plain(nom);if(!map.has(k))map.set(k,{nom,prospects:0,ventes:0,montant:0,du:0,verse:0,rows:[]});return map.get(k)}
    for(const a of ctx.rows('attentes'))if(a.apporteur&&within(a.date,from,to))at(a.apporteur).prospects++
    for(const s of ctx.rows('ventes'))if(signed(s)&&(s.apporteur||s.taux)&&within(s.date,from,to)){
      const r=at(receiver(s,ctx)),paid=sum(ctx.index('commissions','vente').get(s.id)||[],x=>x.montant),due=commission(s);r.ventes++;r.montant+=num(s.prix);r.du+=due;r.verse+=paid;r.rows.push({row:s,du:due,verse:paid,reste:Math.max(0,due-paid)})
    }
    return [...map.values()].map(r=>({...r,reste:Math.max(0,r.du-r.verse)})).sort((a,b)=>b.reste-a.reste||b.montant-a.montant)
  }
  function operation(data,op){
    const {ctx,lots=[]}=data,own=lots.filter(l=>l.developmentId===op.programme),ids=new Set(own.map(l=>l.id)),mine=x=>x.programme===op.programme||(x.dossier&&rowOf(ctx,'dossiers',x.dossier)?.programme===op.programme)
    const sales=ctx.rows('ventes').filter(s=>ids.has(s.lot)&&signed(s)),costs=ctx.rows('depenses').filter(d=>spent(d)&&!d.commande&&mine(d)&&d.nature!=='Débours client'),orders=ctx.rows('commandes').filter(c=>bought(c)&&mine(c)),works=ctx.rows('decomptes').filter(d=>billed(d)&&(d.programme||rowOf(ctx,'travaux',d.travaux)?.programme)===op.programme)
    const real=[['Acquisition',sum(costs.filter(d=>d.nature==='Acquisition foncière'),costOf)],['Travaux',sum(works,d=>ctx.get('decomptes','attache',d))],['Achats et sous-traitance',sum(orders,costOf)],['Commissions et publicité',sum(sales,commission)+sum(costs.filter(d=>d.nature==='Publicité'),costOf)],['Taxes',sum(costs.filter(d=>d.nature==='Impôts et taxes'),costOf)],['Autres frais',sum(costs.filter(d=>!['Acquisition foncière','Publicité','Impôts et taxes'].includes(d.nature)),costOf)]]
    const spentAll=sum(real,r=>r[1]),income=sum(sales,s=>s.prix),plan={cout:ctx.get('operations','cout',op),recettes:ctx.get('operations','recettes',op),marge:ctx.get('operations','marge',op)}
    return {lots:own.length,vendus:sales.length,recettes:income,encaisse:sum(sales,s=>ctx.get('ventes','encaisse',s)),couts:real,depense:spentAll,marge:income-spentAll,taux:share(income-spentAll,income),plan,consomme:share(spentAll,plan.cout)}
  }
  // Médiane au m² des ventes de la même commune, sans correction cachée. Trois références au minimum.
  function price(data,{commune,quartier='',since=''}){
    const {ctx,lots=[],developments=[]}=data,town=plain(commune),area=plain(quartier),out=[]
    for(const c of ctx.rows('comparables'))if(c.type==='Terrain nu'&&c.prix&&c.surface&&plain(c.commune)===town&&(!area||plain(c.quartier)===area)&&(!since||c.date>=since))out.push({nom:c.reference,date:c.date,m2:c.prix/c.surface,source:c.source||'Registre Transactions comparables'})
    if(!area)for(const s of ctx.rows('ventes')){const l=lots.find(x=>x.id===s.lot),d=developments.find(x=>x.id===l?.developmentId);if(signed(s)&&s.prix&&l?.area&&plain(d?.city)===town&&(!since||s.date>=since))out.push({nom:s.reference,date:s.date,m2:s.prix/l.area,source:'Vente de l’agence · '+d.name})}
    const list=out.map(x=>x.m2),enough=list.length>=3
    return {refs:out.sort((a,b)=>String(b.date).localeCompare(String(a.date))),enough,median:enough?Math.round(middle(list)):null,low:enough?Math.round(middle(list,.25)):null,high:enough?Math.round(middle(list,.75)):null}
  }
  function satisfaction({ctx},from,to){
    const all=ctx.rows('reclamations').filter(r=>within(r.date,from,to)),notes=all.filter(r=>r.note10!==undefined),nps=all.filter(r=>r.nps10!==undefined),claims=all.filter(r=>r.motif||r.etat&&r.note10===undefined&&r.nps10===undefined),done=claims.filter(r=>r.resolue)
    const count=f=>nps.filter(f).length,up=count(r=>r.nps10>=9),down=count(r=>r.nps10<=6),reasons=new Map();for(const r of claims)reasons.set(r.motif||'Non précisé',(reasons.get(r.motif||'Non précisé')||0)+1)
    return {note:notes.length?sum(notes,r=>r.note10)/notes.length:null,notes:notes.length,nps:nps.length?Math.round((up-down)/nps.length*100):null,reponses:nps.length,promoteurs:up,passifs:nps.length-up-down,detracteurs:down,reclamations:claims.length,ouvertes:claims.filter(r=>r.etat!=='Résolue').length,retard:claims.filter(r=>ctx.get('reclamations','delai',r)==='En retard').length,delai:done.length?sum(done,r=>days(r.date,r.resolue))/done.length:null,motifs:[...reasons].sort((a,b)=>b[1]-a[1])}
  }

  // --- Pénalités ----------------------------------------------------------------------------------------------------------
  // Le reste dû évolue à chaque règlement : la pénalité se calcule période par période, après le délai de grâce.
  function penalty(ctx,f,rule,upto){
    if(f.type==='Devis'||f.type==='Avoir'||!issued(f)||!f.echeance||!rule||rule.depuis&&(!f.date||f.date<rule.depuis))return null
    const start=addDays(f.echeance,num(rule.franchise)),total=amounts(f).total,pays=[...(ctx.index('reglements','facture').get(f.id)||[]),...(ctx.index('factures','origine').get(f.id)||[]).filter(x=>x.type==='Avoir'&&x.date&&issued(x)).map(x=>({date:x.date,montant:amounts(x).total}))].sort((a,b)=>a.date.localeCompare(b.date)),left=d=>Math.max(0,total-sum(pays.filter(p=>p.date<=d),p=>p.montant)),steps=[]
    if(upto<=start||!left(start))return null
    if(rule.rythme==='Par mois commencé')for(let k=0,d=start;d<upto&&k<240;d=addMonths(start,++k)){const rest=left(d);if(rest)steps.push({du:addDays(d,1),au:addMonths(start,k+1)<upto?addMonths(start,k+1):upto,base:rest,montant:rest*rule.taux/100})}
    else{
      const cuts=[start,...new Set(pays.map(p=>p.date).filter(d=>d>start&&d<upto)),upto]
      for(let i=0;i<cuts.length-1;i++){const rest=left(cuts[i]),n=days(cuts[i],cuts[i+1]);if(rest)steps.push({du:addDays(cuts[i],1),au:cuts[i+1],jours:n,base:rest,montant:rest*rule.taux/100*n/365})}
    }
    const raw=Math.round(sum(steps,s=>s.montant)),cap=rule.plafond?Math.round(total*rule.plafond/100):null,due=cap===null?raw:Math.min(raw,cap)
    const billed_=sum(ctx.rows('factures').filter(x=>x.origine===f.id&&(x.type||'Facture')==='Facture'&&x.etat!=='Annulée'),x=>amounts(x).net)
    return {steps,raw,cap,total:due,deja:billed_,reste:Math.max(0,due-billed_),jours:days(f.echeance,upto)}
  }

  // --- Journal comptable et fiscalité ----------------------------------------------------------------------------------------
  const CHARGE={'Salaires et charges':'Salaires et charges','Loyer et charges':'Loyer et charges','Impôts et taxes':'Impôts et taxes',Publicité:'Publicité',Assurance:'Assurance',Banque:'Frais bancaires',Télécommunications:'Télécommunications','Sous-traitance':'Achats et sous-traitance','Débours client':'Débours avancés','Acquisition foncière':'Acquisition foncière',Autre:'Autres charges'}
  function journal({ctx},from,to){
    const plan=new Map(ctx.rows('postes').map(p=>[p.poste,p])),entries=[],inside=d=>within(d,from,to),covered=ordersPaid(ctx)
    // Montant positif au débit, négatif au crédit. Une écriture nulle n’est pas créée.
    const put=(code,date,piece,text,tiers,lines)=>{lines=lines.filter(l=>l[1]).map(([poste,v])=>({poste,compte:plan.get(poste)?.numero||'',intitule:plan.get(poste)?.intitule||poste,debit:v>0?v:0,credit:v<0?-v:0}));if(lines.length&&inside(date))entries.push({code,date,piece,libelle:text,tiers,lines})}
    const account=x=>{const t=rowOf(ctx,'comptes',x.compte)?.type;return t||null},names=new Map()
    for(const f of ctx.rows('factures'))if(issued(f)){const a=amounts(f),s=sign(f);put('VE',f.date,f.reference,(f.type||'Facture')+' '+(f.prestation||''),f.client,[['Clients',s*a.total],['Honoraires',-s*a.net],['TVA collectée',-s*a.tva],['AIRSI',-s*a.airsi],['Débours refacturés',-s*a.debours]])}
    for(const s of ctx.rows('ventes'))if(s.etat==='Vente définitive'){
      const before=sum((ctx.index('reglements','vente').get(s.id)||[]).filter(r=>r.date<s.date),r=>r.montant)
      put('VE',s.date,s.reference,'Vente de lot',s.client,[['Clients',num(s.prix)],['Ventes de lots',-num(s.prix)]]);put('OD',s.date,s.reference,'Imputation des avances',s.client,[['Avances de clients',before],['Clients',-before]])
    }
    for(const r of ctx.rows('reglements')){const s=rowOf(ctx,'ventes',r.vente),advance=s&&!(s.etat==='Vente définitive'&&r.date>=s.date);put({Banque:'BQ','Mobile Money':'MM',Caisse:'CA'}[till(r.mode)],r.date,r.reference,'Règlement '+(rowOf(ctx,'factures',r.facture)?.reference||s?.reference||''),r.client,[[till(r.mode),num(r.montant)],[advance?'Avances de clients':'Clients',-num(r.montant)]])}
    const pay=(date,piece,text,who,amount,x)=>{const t=account(x);if(t)put({Banque:'BQ','Mobile Money':'MM',Caisse:'CA'}[t],date,piece,text,who,[['Fournisseurs',amount],[t,-amount]]);else if(inside(date))names.set(piece,1)}
    for(const d of ctx.rows('depenses'))if(spent(d)){const p='DEP-'+d.id;if(!d.commande)put('AC',d.date,p,d.objet,null,[[CHARGE[d.nature]||'Frais de mission',costOf(d)],['TVA récupérable',num(d.taxe)],['Fournisseurs',-d.montant]]);pay(paidOn.depenses(d),p,'Paiement · '+d.objet,null,d.montant,d)}
    for(const c of ctx.rows('commandes'))if(bought(c)){const p='CDE-'+c.id;put('AC',c.recu||c.date,p,c.objet,c.fournisseur,[['Achats et sous-traitance',costOf(c)],['TVA récupérable',num(c.taxe)],['Fournisseurs',-c.montant]]);if(c.etat==='Payée'&&!covered.has(c.id))pay(paidOn.commandes(c),p,'Paiement · '+c.objet,c.fournisseur,c.montant,c)}
    for(const d of ctx.rows('decomptes'))if(billed(d)){const g=ctx.get('decomptes','attache',d),hold=Math.round(g*num(d.retenue)/100),p='DCP-'+d.id;put('AC',d.date,p,d.objet,d.entreprise,[['Travaux',g],['Retenues de garantie',-hold],['Fournisseurs',hold-g]]);if(d.etat==='Payé')pay(d.paye,p,'Paiement · '+d.objet,d.entreprise,ctx.get('decomptes','net',d),d)}
    for(const c of ctx.rows('commissions'))put({Banque:'BQ','Mobile Money':'MM',Caisse:'CA'}[till(c.mode)],c.date,'COM-'+c.id,'Commission versée',c.beneficiaire,[['Commissions',c.montant],[till(c.mode),-c.montant]])
    entries.sort((a,b)=>a.date.localeCompare(b.date)||a.code.localeCompare(b.code)||String(a.piece).localeCompare(String(b.piece)))
    entries.forEach((e,i)=>{e.no=i+1})
    const lines=entries.flatMap(e=>e.lines),undated=[...ctx.rows('factures').filter(f=>issued(f)&&!f.date),...ctx.rows('ventes').filter(s=>s.etat==='Vente définitive'&&!s.date),...ctx.rows('depenses').filter(d=>spent(d)&&!d.date)].length
    return {entries,debit:sum(lines,l=>l.debit),credit:sum(lines,l=>l.credit),wrong:entries.filter(e=>sum(e.lines,l=>l.debit)!==sum(e.lines,l=>l.credit)),missing:[...new Set(lines.filter(l=>!l.compte).map(l=>l.poste))],unpaid:names.size,undated}
  }
  // TVA selon la date des factures. L’expert-comptable choisit le régime, aux débits ou aux encaissements.
  function tax({ctx},from,to){
    const bills=ctx.rows('factures').filter(f=>issued(f)&&within(f.date,from,to)),rates=new Map(),air=new Map()
    for(const f of bills){const a=amounts(f),s=sign(f),k=num(f.tva);const r=rates.get(k)||{taux:k,base:0,taxe:0,pieces:0};r.base+=s*a.net;r.taxe+=s*a.tva;r.pieces++;rates.set(k,r);if(a.airsi){const key=f.airsi+'|'+f.airsibase,x=air.get(key)||{taux:f.airsi,sur:f.airsibase,base:0,taxe:0,pieces:0};x.base+=s*(f.airsibase==='Montant HT'?a.net:a.net+a.tva);x.taxe+=s*a.airsi;x.pieces++;air.set(key,x)}}
    const back=[...ctx.rows('depenses').filter(d=>spent(d)&&!d.commande&&within(d.date,from,to)),...ctx.rows('commandes').filter(c=>bought(c)&&within(c.recu||c.date,from,to))].filter(x=>num(x.taxe)),collected=sum([...rates.values()],r=>r.taxe),deductible=sum(back,x=>x.taxe)
    // Part de TVA contenue dans les règlements de la période, au prorata de chaque facture.
    const paid=Math.round(sum(ctx.rows('reglements').filter(r=>r.facture&&within(r.date,from,to)),r=>{const f=rowOf(ctx,'factures',r.facture),a=f&&amounts(f);return a?.total?r.montant*a.tva/a.total:0}))
    return {rates:[...rates.values()].sort((a,b)=>b.taux-a.taux),airsi:[...air.values()],collected,deductible,balance:collected-deductible,encaissee:paid,pieces:back.length,retenue:sum([...air.values()],x=>x.taxe)}
  }
  const rateAt=(ctx,taxe,date)=>ctx.rows('taux').filter(t=>t.taxe===taxe&&t.depuis<=date&&(!t.fin||t.fin>=date)).sort((a,b)=>a.depuis.localeCompare(b.depuis)||a.id-b.id).at(-1)||null
  const course=(ctx,devise,date)=>ctx.rows('devises').filter(d=>d.devise===devise&&d.date<=date).sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id).at(-1)||null
  function mentions(ctx,f,agency={},client={}){
    const field={Référence:f.reference,Date:f.date,Échéance:f.echeance,Client:f.client,'Adresse du client':client?.address,Prestation:f.prestation,'Honoraires HT':f.ht,'Taux de TVA':f.tva,'Taux d’AIRSI':f.airsi,'N° FNE':f.fne,'Nom du cabinet':agency.name,'Adresse du cabinet':agency.address,'Téléphone du cabinet':agency.phone}
    return ctx.rows('mentions').filter(m=>m.actif).map(m=>({row:m,ok:m.controle==='Texte imprimé'?!!m.texte:field[m.controle]!==undefined&&field[m.controle]!==null&&field[m.controle]!==''}))
  }

  // --- Mesures suivies : alertes, bailleurs et rapports ---------------------------------------------------------------------------
  const start=d=>d.slice(0,7)+'-01',year=d=>d.slice(0,4)+'-01-01'
  const live=c=>c.rows('dossiers').filter(d=>!['Obtenu','Remis','Abandonné'].includes(d.etape)),rural=(c,f,t)=>c.rows('ruraux').filter(r=>within(r.delivre,f,t))
  const MEASURES=[
    ['tresorerie','Trésorerie du jour','FCFA',1,(d,f,t)=>cash(d,start(t),t).end,'Soldes relevés + entrées − sorties enregistrées.'],
    ['creances','Créances clients','FCFA',1,d=>receivables(d).total,'Reste dû des factures émises et des ventes signées.'],
    ['echues','Créances échues','FCFA',1,d=>receivables(d).late,'Part des créances dont l’échéance est passée.'],
    ['dettes','Dettes fournisseurs','FCFA',1,d=>payables(d).total,'Commandes reçues, décomptes validés, retenues et commissions dues.'],
    ['encaisse','Encaissements','FCFA',1,(d,f,t)=>sum(d.ctx.rows('reglements').filter(r=>within(r.date,f,t)),r=>r.montant),'Règlements de la période, annulations déduites.'],
    ['honoraires','Honoraires facturés','FCFA',1,(d,f,t)=>result(d,f,t).lines[0].value,'Factures émises HT moins les avoirs.'],
    ['resultat','Résultat','FCFA',1,(d,f,t)=>result(d,f,t).net,'Produits − coûts directs − charges générales.'],
    ['margebrute','Taux de marge brute','%',1,(d,f,t)=>result(d,f,t).rate,'(Produits − coûts directs) ÷ produits.'],
    ['ventes','Montant des ventes signées','FCFA',1,(d,f,t)=>sum(d.ctx.rows('ventes').filter(s=>signed(s)&&within(s.date,f,t)),s=>s.prix),'Réservations, promesses et ventes définitives.'],
    ['lots','Lots vendus','lots',0,(d,f,t)=>d.ctx.rows('ventes').filter(s=>signed(s)&&within(s.date,f,t)).length,'Nombre de ventes signées.'],
    ['devis','Devis acceptés','%',1,(d,f,t)=>quotes(d,f,t).taux,'Devis acceptés ÷ devis envoyés dans la période.'],
    ['acquisition','Coût d’acquisition d’un client','FCFA',1,(d,f,t)=>channels(d,f,t).cout,'Dépenses commerciales ÷ nouveaux clients.'],
    ['ouverts','Dossiers en cours','dossiers',0,d=>live(d.ctx).length,'Dossiers ni obtenus, ni remis, ni abandonnés.'],
    ['retard','Dossiers en retard','%',0,d=>share(live(d.ctx).filter(x=>d.ctx.get('dossiers','alerte',x)==='En retard').length,live(d.ctx).length),'Dossiers en retard ÷ dossiers en cours.'],
    ['obtenus','Dossiers obtenus','dossiers',0,(d,f,t)=>d.ctx.rows('dossiers').filter(x=>within(x.obtenu,f,t)).length,'Dossiers avec une date d’obtention dans la période.'],
    ['conversion','Demandes converties','%',0,(d,f,t)=>channels(d,f,t).taux,'Demandes devenues ventes ou factures ÷ demandes reçues.'],
    ['note','Note de satisfaction','/ 10',0,(d,f,t)=>satisfaction(d,f,t).note,'Moyenne des notes reçues.'],
    ['nps','Recommandation (NPS)','points',0,(d,f,t)=>satisfaction(d,f,t).nps,'% de notes 9 et 10 − % de notes 0 à 6.'],
    ['reclamations','Réclamations ouvertes','réclamations',0,d=>satisfaction(d).ouvertes,'Réclamations non résolues.'],
    ['litiges','Oppositions ouvertes','oppositions',0,d=>d.ctx.rows('oppositions').filter(o=>o.etat!=='Levée').length,'Oppositions non levées.'],
    ['certificats','Certificats fonciers délivrés','certificats',0,(d,f,t)=>rural(d.ctx,f,t).length,'Certificats avec une date de délivrance dans la période.'],
    ['hectares','Surface certifiée','ha',0,(d,f,t)=>Math.round(sum(rural(d.ctx,f,t),r=>r.surface)*100)/100,'Somme des surfaces des certificats délivrés.'],
    ['femmes','Femmes bénéficiaires','%',0,(d,f,t)=>{const l=rural(d.ctx,f,t);return share(l.filter(r=>r.femme).length,l.length)},'Certificats au nom d’une femme ÷ certificats délivrés.'],
    ['villages','Villages couverts','villages',0,(d,f,t)=>new Set(rural(d.ctx,f,t).map(r=>plain(r.village)).filter(Boolean)).size,'Villages distincts des certificats délivrés.'],
    ['demandes','Demandes rurales en cours','demandes',0,d=>d.ctx.rows('ruraux').filter(r=>!['Délivré','Immatriculation','Rejeté'].includes(r.etape)).length,'Dossiers ruraux ni délivrés, ni rejetés.']
  ].map(([key,nom,unite,finance,fn,formule])=>Object.freeze({key,nom,unite,finance:!!finance,fn,formule}))
  const measure=(data,key,from=year(data.ctx.today),to=data.ctx.today)=>{const m=MEASURES.find(x=>x.key===key);if(!m)return null;const v=m.fn(data,from,to);return v===null||v===undefined||!Number.isFinite(v)?null:v}
  const crossed=(rule,value)=>value!==null&&(rule.sens==='En dessous de'?value<rule.limite:value>rule.limite)
  // Une alerte porte sur une mesure ci-dessus ou sur le total d’un rapport enregistré.
  function watch(data,rule,defs=sheets){
    const id=/^rapport:(\d+)$/.exec(rule.mesure||'')?.[1]
    if(!id){const m=MEASURES.find(x=>x.key===rule.mesure);return m?{nom:m.nom,unite:m.unite,formule:m.formule,value:measure(data,m.key)}:{nom:'Mesure inconnue',unite:'',formule:'',value:null}}
    const saved=rowOf(data.ctx,'rapports',+id);if(!saved)return {nom:'Rapport supprimé',unite:'',formule:'',value:null}
    try{const spec=JSON.parse(saved.modele),r=report(spec,{def:defs[spec.source],rows:data.ctx.rows(spec.source),ctx:data.ctx});return {nom:saved.nom,unite:'',formule:'Total de la première mesure du rapport.',value:r.total.values[0]??null}}catch{return {nom:saved.nom,unite:'',formule:'Rapport illisible.',value:null}}
  }

  // --- Constructeur de rapports --------------------------------------------------------------------------------------------------------
  const FN={nombre:'Nombre de lignes',somme:'Somme',moyenne:'Moyenne',mediane:'Médiane',min:'Minimum',max:'Maximum',distinct:'Valeurs différentes',part:'Part du total (%)'}
  const OPS={egal:'est',different:'n’est pas',contient:'contient',sup:'au moins',inf:'au plus',vide:'est vide',rempli:'est rempli',jours:'depuis moins de (jours)'}
  const numeric=c=>['num','money','coord'].includes(c.type)&&c.type!=='coord'
  function checkSpec(spec,def){
    const bad=m=>{throw Error(m)},col=k=>def.columns.find(c=>c.key===k)||bad('Champ absent de ce registre : '+k+'.'),list=(v,n)=>Array.isArray(v)&&v.length<=n?v:bad('Rapport trop chargé.')
    for(const m of list(spec.measures||[],6)){if(!Object.hasOwn(FN,m.fn))bad('Calcul inconnu.');if(m.fn!=='nombre'){const c=col(m.col);if(m.fn!=='distinct'&&m.fn!=='part'&&!numeric(c))bad(c.label+' n’est pas un nombre.')}}
    for(const g of list(spec.groups||[],2))col(g.col)
    for(const f of list(spec.filters||[],10)){col(f.col);if(!Object.hasOwn(OPS,f.op))bad('Filtre inconnu.')}
    for(const k of list(spec.columns||[],30))col(k)
  }
  const flat=v=>v===undefined||v===null||v===''?null:v
  function report(spec,{def,rows,ctx,text=(c,v)=>v===true?'Oui':String(v??'')}){
    if(!def)throw Error('Registre indisponible pour ce compte.');checkSpec(spec,def)
    const cols=new Map(def.columns.map(c=>[c.key,c])),get=(k,r)=>{const c=cols.get(k);return flat(c.calc?def.calc[k](r,ctx):r[k])},label=(k,v)=>v===null?'Non renseigné':text(cols.get(k),v)
    const test=r=>(spec.filters||[]).every(f=>{
      const c=cols.get(f.col),v=get(f.col,r),w=String(f.value??'').trim()
      if(f.op==='vide')return v===null;if(f.op==='rempli')return v!==null
      if(!w)return true
      if(f.op==='jours')return v!==null&&c.type==='date'&&v<=ctx.today&&v>=addDays(ctx.today,-Number(w))
      if(f.op==='sup'||f.op==='inf'){if(v===null)return false;if(c.type==='date')return f.op==='sup'?v>=w:v<=w;const n=Number(w.replace(/[\s\u00a0\u202f]/g,'').replace(',','.'));return Number.isFinite(n)&&(f.op==='sup'?v>=n:v<=n)}
      const a=plain(label(f.col,v)),b=plain(w);return f.op==='contient'?a.includes(b):f.op==='egal'?a===b:a!==b
    })
    const kept=rows.filter(test),measures=spec.measures?.length?spec.measures:[{fn:'nombre'}],groups=spec.groups||[]
    const calc=(m,list)=>{
      if(m.fn==='nombre')return list.length
      if(m.fn==='part')return kept.length?m.col&&numeric(cols.get(m.col))?share(sum(list,r=>get(m.col,r)),sum(kept,r=>get(m.col,r))):list.length/kept.length*100:null
      const all=list.map(r=>get(m.col,r)).filter(v=>v!==null);if(m.fn==='distinct')return new Set(all.map(String)).size
      const n=all.filter(v=>typeof v==='number');if(!n.length)return m.fn==='somme'?0:null
      return m.fn==='somme'?sum(n):m.fn==='moyenne'?sum(n)/n.length:m.fn==='mediane'?middle(n):m.fn==='min'?n.reduce((a,b)=>Math.min(a,b)):n.reduce((a,b)=>Math.max(a,b))
    }
    const part=(g,v)=>cols.get(g.col).type==='date'&&v?g.grain==='jour'?v:g.grain==='annee'?v.slice(0,4):g.grain==='trimestre'?v.slice(0,4)+' T'+Math.ceil(+v.slice(5,7)/3):v.slice(0,7):v
    const map=new Map();for(const r of kept){const raw=groups.map(g=>part(g,get(g.col,r))),k=JSON.stringify(raw);if(!map.has(k))map.set(k,{raw,list:[]});map.get(k).list.push(r)}
    const name=(g,v)=>{const c=cols.get(g.col);if(c.type!=='date'||!v)return label(g.col,v);if(/^\d{4}-\d\d-\d\d$/.test(v))return v.split('-').reverse().join('/');return /^\d{4}-\d\d$/.test(v)?v.split('-').reverse().join('/'):v}
    const lines=[...map.values()].map(({raw,list})=>({keys:raw.map((v,i)=>name(groups[i],v)),raw,count:list.length,values:measures.map(m=>calc(m,list))})),dated=groups.length&&cols.get(groups[0].col).type==='date'
    lines.sort((a,b)=>spec.sort==='nom'||dated&&spec.sort!=='valeur'?String(a.raw[0]??'').localeCompare(String(b.raw[0]??''),'fr',{numeric:true})||String(a.raw[1]??'').localeCompare(String(b.raw[1]??''),'fr'):num(b.values[0])-num(a.values[0])||a.keys.join().localeCompare(b.keys.join(),'fr'))
    const unit=m=>m.fn==='part'?'%':['nombre','distinct'].includes(m.fn)?'':cols.get(m.col).type==='money'||cols.get(m.col).format==='money'?'FCFA':'',title=m=>m.fn==='nombre'?'Nombre':m.fn==='somme'?cols.get(m.col).label:FN[m.fn].replace(' (%)','')+' · '+(m.col?cols.get(m.col).label:'lignes')
    const picked=(spec.columns?.length?spec.columns:def.columns.filter(c=>!c.key.startsWith('note')).slice(0,8).map(c=>c.key))
    return {heads:[...groups.map(g=>cols.get(g.col).label),...measures.map(title)],units:measures.map(unit),groups:groups.length,lines,total:{count:kept.length,values:measures.map(m=>calc(m,kept))},rows:kept.length,
      list:spec.mode==='liste'?{heads:picked.map(k=>cols.get(k).label),types:picked.map(k=>numeric(cols.get(k))?'n':'t'),rows:kept.map(r=>picked.map(k=>{const v=get(k,r);return v===null?'':numeric(cols.get(k))?v:text(cols.get(k),v)})),ids:kept.map(r=>r.id)}:null,
      formula:measures.map(m=>title(m)+' : '+FN[m.fn].toLowerCase()+(m.col?' de « '+cols.get(m.col).label+' »':'')).join(' ; ')+'. '+kept.length+' ligne(s) retenue(s) sur '+rows.length+'.'}
  }

  // --- Segments de clients -----------------------------------------------------------------------------------------------------------------
  function profiles(data){
    const {ctx,contacts=[],lots=[],developments=[]}=data,map=new Map(contacts.map(c=>[c.id,{contact:c,last:'',achats:0,verse:0,parcelles:0,lots:0,dossiers:0,ventes:0,factures:0,demandes:0,communes:new Set()}])),touch=(p,d)=>{if(d&&d<=ctx.today&&d>p.last)p.last=d}
    for(const def of Object.values(sheets))for(const c of def.inputs)if(c.ref==='contacts')for(const r of ctx.rows(def.key)){const p=map.get(r[c.key]);if(!p)continue;for(const k of def.inputs)if(k.type==='date')touch(p,r[k.key]);if(r.commune)p.communes.add(plain(r.commune));const slot={parcelles:'parcelles',dossiers:'dossiers',ventes:'ventes',factures:'factures',attentes:'demandes'}[def.key];if(slot)p[slot]++
      if(def.key==='ventes'&&signed(r))p.achats+=num(r.prix);if(def.key==='factures'&&issued(r))p.achats+=sign(r)*amounts(r).net}
    for(const r of ctx.rows('reglements')){const id=rowOf(ctx,'ventes',r.vente)?.client||rowOf(ctx,'factures',r.facture)?.client||r.client,p=map.get(id);if(p){p.verse+=num(r.montant);touch(p,r.date)}}
    for(const l of lots){const p=map.get(l.clientId);if(p){p.lots++;const city=developments.find(d=>d.id===l.developmentId)?.city;if(city)p.communes.add(plain(city))}}
    for(const d of developments){const p=map.get(d.ownerId);if(p)p.promoteur=true}
    return [...map.values()]
  }
  // Un numéro étranger se reconnaît à son indicatif, jamais au nom de la personne.
  const abroad=phone=>{const n=String(phone||'').replace(/[^\d+]/g,'');return /^(\+|00)/.test(n)&&!/^(\+|00)225/.test(n)}
  function segment(data,k={}){
    const old=k.inactif?addDays(data.ctx.today,-Number(k.inactif)):null,town=plain(k.commune)
    return profiles(data).filter(p=>!p.contact.anonymizedAt&&(!k.role||p.contact.role===k.role)&&(!k.lien||({proprietaire:p.parcelles+p.lots,acquereur:p.ventes,dossier:p.dossiers,facture:p.factures,demande:p.demandes,promoteur:p.promoteur?1:0}[k.lien]>0))&&(!k.etranger||abroad(p.contact.phone))&&(!num(+k.achats)||p.achats>=+k.achats)&&(!town||[...p.communes].some(c=>c.includes(town)))&&(!old||p.last&&p.last<old))
  }

  // --- Appareils et indemnités ------------------------------------------------------------------------------------------------------
  // Depuis l’achat. Sans prix, date d’achat ou durée d’amortissement, le coût reste inconnu : il n’est pas supposé nul.
  const gear=ctx=>ctx.rows('materiel').filter(r=>r.etat!=='Perdu').map(r=>{const {jours,amorti,entretien,cout}=landSheets.gearUse(r,ctx);return {row:r,jours,amorti,entretien,cout,parJour:ctx.get('materiel','coutjour',r),tarif:r.tarif??null,resultat:ctx.get('materiel','resultat',r)}})
  // Une redevance annuelle se paie chaque année : elle n’entre pas dans le total de l’indemnité.
  function compensation(ctx,operation=null){
    const rows=ctx.rows('indemnites').filter(r=>operation===null||(r.operation||'')===operation).map(r=>({row:r,nom:String(r.beneficiaire||'').trim()||'Bénéficiaire à préciser',nature:r.nature,montant:ctx.get('indemnites','total',r),controle:ctx.get('indemnites','controle',r)}))
    const once=rows.filter(r=>r.nature!=='Redevance annuelle'),total=list=>list.reduce((n,r)=>n+(r.montant||0),0),group=key=>{const map=new Map();for(const r of once){if(!map.has(r[key]))map.set(r[key],[]);map.get(r[key]).push(r)}return [...map]}
    const order=landSheets.sheets.indemnites.columns.find(c=>c.key==='nature').options,paid=list=>total(list.filter(r=>r.row.paye))
    return {rows,natures:group('nature').map(([nom,list])=>({nom,lignes:list.length,montant:total(list),paye:paid(list)})).sort((a,b)=>order.indexOf(a.nom)-order.indexOf(b.nom)),
      people:group('nom').map(([nom,list])=>({nom,...Object.fromEntries(['Sol','Bâti','Cultures','Préjudice moral'].map(k=>[k,total(list.filter(r=>r.nature===k))])),autres:total(list.filter(r=>!['Sol','Bâti','Cultures','Préjudice moral'].includes(r.nature))),montant:total(list),accord:list.every(r=>r.row.accord),paye:paid(list)})).sort((a,b)=>b.montant-a.montant),
      total:total(once),paid:paid(once),yearly:total(rows.filter(r=>r.nature==='Redevance annuelle')),unknown:rows.filter(r=>r.montant===null).length,weak:rows.filter(r=>r.controle!=='Documenté').length}
  }
  globalThis.landFigures=Object.freeze({gear,compensation,result,monthly,months,cash,moves,receivables,payables,AGES,caseMargin,cases,split,teams,agencies,channels,quotes,sellers,targets,brokers,commission,commissionLeft,receiver,operation,price,satisfaction,penalty,journal,tax,rateAt,course,mentions,MEASURES,measure,crossed,watch,FN,OPS,numeric,report,checkSpec,profiles,segment,abroad,signed,issued,middle,within,familyOf,townOf,agencyOf})
})()
