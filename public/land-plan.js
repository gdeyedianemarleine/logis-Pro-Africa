// Calculs du pilotage foncier · planning, relances, demandes, objectifs et dossier client. Aucun accès à l’écran.
;(()=>{
  const {addDays,addMonths,days,schedule,sheets,plain}=landSheets
  const num=v=>typeof v==='number'&&Number.isFinite(v)?v:0
  const sum=(list,fn)=>list.reduce((n,x)=>n+fn(x),0)
  const until=m=>m.fin&&m.fin>=m.debut?m.fin:m.debut

  // --- Planning ----------------------------------------------------------------
  const missions=(ctx,from,to)=>ctx.rows('missions').filter(m=>m.debut&&m.etat!=='Annulée'&&m.debut<=to&&until(m)>=from).sort((a,b)=>a.debut.localeCompare(b.debut)||a.id-b.id)
  const absences=(ctx,from,to)=>ctx.rows('absences').filter(a=>a.debut&&a.etat==='Validée'&&a.debut<=to&&until(a)>=from)
  // Semaines entières, du lundi au dimanche, qui couvrent le mois.
  function month(ym){
    const first=ym+'-01',last=addDays(addMonths(first,1),-1),lead=(new Date(first+'T00:00:00Z').getUTCDay()+6)%7
    const start=addDays(first,-lead),n=Math.ceil((lead+days(first,last)+1)/7)*7
    return Array.from({length:n},(_,i)=>addDays(start,i))
  }
  // Jours distincts d’occupation, sans compter deux fois une journée partagée par deux missions.
  function usage(ctx,sheet,field,from,to){
    const total=days(from,to)+1
    return ctx.rows(sheet).map(row=>{
      const busy=new Set()
      let count=0
      for(const m of missions(ctx,from,to)){
        if(m[field]!==row.id)continue
        count++
        const end=until(m)<to?until(m):to
        for(let d=m.debut>from?m.debut:from;d<=end;d=addDays(d,1))busy.add(d)
      }
      return {row,count,days:busy.size,total,rate:total>0?Math.round(busy.size/total*100):0}
    }).sort((a,b)=>b.days-a.days||String(a.row[sheets[sheet].name]).localeCompare(String(b.row[sheets[sheet].name]),'fr'))
  }

  // --- Relances ----------------------------------------------------------------
  const levels=[['Rappel',8],['Relance',15],['Mise en demeure',30]]
  // Échéances non réglées, les versements soldant d’abord les plus anciennes.
  function open(sale,ctx){
    let paid=sum(ctx.index('reglements','vente').get(sale.id)||[],r=>num(r.montant))
    const plan=schedule(sale),list=[]
    if(!sale.date)return list
    if(!plan.length)list.push({date:sale.date,amount:Math.max(num(sale.prix),num(sale.apport))})
    else{if(num(sale.apport))list.push({date:sale.date,amount:num(sale.apport)});list.push(...plan)}
    return list.map(e=>{const used=Math.min(Math.max(0,paid),e.amount);paid-=used;return {date:e.date,amount:e.amount,rest:e.amount-used}}).filter(e=>e.rest>0)
  }
  function reminders(ctx){
    const letters=ctx.index('courriers',r=>r.sens==='Départ'&&r.reference?plain(r.reference):null)
    return ctx.rows('ventes').filter(s=>s.etat!=='Désistement').map(sale=>{
      const late=open(sale,ctx).filter(e=>e.date<ctx.today)
      if(!late.length)return null
      const since=late[0].date
      // Une nouvelle série commence après un retour à jour.
      const sent=(letters.get(plain(sale.reference))||[]).filter(l=>l.date&&l.date>=since&&levels.some(([n])=>String(l.objet).startsWith(n+' ·'))).sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id)
      const last=sent.at(-1),step=Math.min(sent.length,levels.length-1)
      const waiting=!!last?.reponse&&!last.recu&&last.reponse>=ctx.today
      return {sale,late,since,days:days(since,ctx.today),amount:sum(late,e=>e.rest),sent,last,waiting,step,level:levels[step][0],delay:levels[step][1]}
    }).filter(Boolean).sort((a,b)=>a.waiting-b.waiting||b.days-a.days||b.amount-a.amount)
  }

  // --- Demandes ----------------------------------------------------------------
  const waiting=r=>!['Satisfaite','Abandonnée'].includes(r.etat)
  // Les lots vendables passent devant ceux dont un contrôle reste à lever.
  function requests(ctx,lots,developments,blocks=()=>[]){
    const projects=new Map(developments.map(d=>[d.id,d])),offered=new Map(),held=new Map(lots.map(l=>[l.id,blocks(l)]))
    const list=ctx.rows('attentes').filter(waiting).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||a.id-b.id)
    for(const r of list)if(r.lot)offered.set(r.lot,[...offered.get(r.lot)||[],r])
    return list.map((row,i)=>({row,rank:i+1,lots:lots.filter(l=>{
      const city=plain(projects.get(l.developmentId)?.city),wanted=plain(row.commune)
      return (!wanted||(' '+city+' ').includes(' '+wanted+' '))&&(!row.surface||num(l.area)>=row.surface)&&(!row.budget||num(l.price)>0&&l.price<=row.budget)
    }).sort((a,b)=>!!held.get(a.id).length-!!held.get(b.id).length||num(a.price)-num(b.price)||a.id-b.id).map(lot=>({lot,blocks:held.get(lot.id),project:projects.get(lot.developmentId),others:(offered.get(lot.id)||[]).filter(r=>r.id!==row.id)}))})).map(r=>({...r,free:r.lots.filter(x=>!x.blocks.length).length}))
  }

  // --- Objectifs ---------------------------------------------------------------
  const signed=s=>['Réservation','Promesse','Vente définitive'].includes(s.etat)
  function collected(ctx,year){
    const out=Array(12).fill(0)
    for(const r of ctx.rows('reglements'))if(r.date?.slice(0,4)===String(year))out[+r.date.slice(5,7)-1]+=num(r.montant)
    return out
  }
  // Prévision · sommes contractuelles restant à échoir, sans les retards ni les ventes futures.
  function forecast(ctx,year){
    const out=Array(12).fill(0)
    const add=(date,n)=>{if(date>=ctx.today&&date.slice(0,4)===String(year))out[+date.slice(5,7)-1]+=n}
    for(const s of ctx.rows('ventes'))if(signed(s))for(const e of open(s,ctx))add(e.date,e.rest)
    for(const f of ctx.rows('factures')){const rest=ctx.get('factures','reste',f);if(rest>0&&f.etat!=='Brouillon'&&f.echeance)add(f.echeance,rest)}
    return out
  }
  function goals(ctx,year,lots){
    const place=new Map(lots.map(l=>[l.id,l.developmentId])),sales=new Map(ctx.rows('ventes').map(s=>[s.id,s]))
    const inYear=d=>d?.slice(0,4)===String(year)
    return ctx.rows('objectifs').filter(o=>o.annee===year&&!o.periode&&!o.vendeur).map(goal=>{
      const of=s=>!goal.lotissement||place.get(s?.lot)===goal.lotissement
      return {goal,
        cash:sum(ctx.rows('reglements').filter(r=>inYear(r.date)&&(!goal.lotissement||r.vente&&of(sales.get(r.vente)))),r=>num(r.montant)),
        sold:ctx.rows('ventes').filter(s=>signed(s)&&inYear(s.date)&&of(s)).length,
        files:goal.lotissement?null:ctx.rows('dossiers').filter(d=>inYear(d.obtenu)).length}
    })
  }

  // --- Dossier client ------------------------------------------------------------
  function client(ctx,id,readable=()=>true){
    const found=new Map(),take=(sheet,rows)=>{if(!readable(sheet))return;const map=found.get(sheet)||new Map();for(const r of rows)map.set(r.id,r);if(map.size)found.set(sheet,map)}
    for(const def of Object.values(sheets))for(const c of def.inputs)if(c.ref==='contacts')take(def.key,ctx.index(def.key,c.key).get(id)||[])
    // Puis tout ce qui dépend directement de ses parcelles, dossiers, ventes et factures.
    const roots=['parcelles','dossiers','ruraux','ventes','factures'].map(k=>[k,[...found.get(k)?.keys()||[]]])
    for(const [root,ids] of roots)for(const def of Object.values(sheets))for(const c of def.inputs)if(c.ref===root)for(const i of ids)take(def.key,ctx.index(def.key,c.key).get(i)||[])
    return Object.keys(sheets).filter(k=>found.has(k)).map(k=>[k,[...found.get(k).values()].sort((a,b)=>b.id-a.id)])
  }
  globalThis.landPlan=Object.freeze({missions,absences,month,usage,levels,open,reminders,waiting,requests,collected,forecast,goals,client,until})
})()
