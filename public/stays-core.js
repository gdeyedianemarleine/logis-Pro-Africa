// Locations meublées et revenus des propriétaires · calcul pur, commun au serveur et à l’écran.
;(()=>{
  const DAY=86400000,plus=(d,n)=>new Date(Date.parse(d)+n*DAY).toISOString().slice(0,10)
  const nights=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/DAY)
  const live=s=>s.status!=='Annulée'
  // Le tarif de saison passe avant le tarif de base du bien.
  const rateFor=(rates,propertyId,date)=>{const mine=rates.filter(r=>r.propertyId===propertyId);return mine.find(r=>r.rateStart&&r.rateStart<=date&&date<=r.rateEnd)||mine.find(r=>!r.rateStart)||null}
  function quote(rates,{propertyId,arrival,departure,cleaning=0,discount=0}){
    const lines=[],missing=[],n=nights(arrival,departure);let min=1
    for(let i=0;i<n;i++){
      const date=plus(arrival,i),r=rateFor(rates,propertyId,date);if(!r){missing.push(date);continue}
      min=i?min:r.minNights||1
      const last=lines.at(-1);last&&last.label===r.label&&last.nightly===r.nightly?last.nights++:lines.push({label:r.label,nightly:r.nightly,nights:1})
    }
    const rent=lines.reduce((s,l)=>s+l.nights*l.nightly,0);return {nights:n,lines,missing,min,rent,total:rent+cleaning-discount}
  }
  // Le jour de départ est libre pour une nouvelle arrivée. Un bail occupe ses deux dates limites.
  function clash(stays,leases,c){
    const other=stays.find(s=>s.id!==c.id&&s.propertyId===c.propertyId&&live(s)&&s.arrival<c.departure&&c.arrival<s.departure)
    if(other)return {kind:'stay',row:other}
    const lease=leases.find(l=>l.propertyId===c.propertyId&&l.start<c.departure&&l.end>=c.arrival);return lease?{kind:'lease',row:lease}:null
  }
  const paid=s=>(s.upfrontPaid||0)+(s.balancePaid||0)-(s.refund||0),due=s=>live(s)?s.total-paid(s):0
  const BASES=['Loyers encaissés','Loyers encaissés moins dépenses','Loyers encaissés moins dépenses et commission','Recettes meublées encaissées']
  // État préparatoire : écritures encaissées dans l’année, puis règles saisies par l’agence. Aucun taux n’est fourni.
  function ownerYear(state,{ownerId,year,today}){
    const report=globalThis.logisBilan.compute(state,{period:String(year),today,ownerId}),inYear=d=>d?.startsWith(year+'-')
    const mine=new Set(state.properties.filter(p=>p.ownerId===ownerId).map(p=>p.id)),stays=[]
    for(const s of state.stays||[])if(mine.has(s.propertyId)){
      const sum=(inYear(s.upfrontDate)?s.upfrontPaid||0:0)+(inYear(s.balanceDate)?s.balancePaid||0:0)-(inYear(s.refundDate)?s.refund||0:0)
      if(sum)stays.push({id:s.id,reference:s.reference,property:state.properties.find(p=>p.id===s.propertyId)?.name||'',arrival:s.arrival,departure:s.departure,amount:sum})
    }
    const t=report.total,cash=t.cash,expenses=t.expenses,commission=t.commission,furnished=stays.reduce((n,s)=>n+s.amount,0)
    const bases=[cash,Math.max(0,cash-expenses),Math.max(0,cash-expenses-commission),furnished]
    const rules=(state.taxRules||[]).filter(r=>r.taxYear===Number(year)).map(r=>{
      const base=bases[BASES.indexOf(r.base)]??0,net=Math.round(base*(1-(r.taxCut||0)/100)),part=Math.max(0,Math.min(net,r.taxTo??Infinity)-(r.taxFrom||0))
      return {rule:r,base,net,part,amount:Math.round(part*r.taxRate/100),sourced:!!(r.legalRef&&r.checkedOn)}
    })
    const rows=report.rows.filter(r=>r.cash),properties=[...rows.reduce((m,r)=>{const x=m.get(r.property)||{property:r.property,cash:0,commission:0};x.cash+=r.cash;x.commission+=r.commission;return m.set(r.property,x)},new Map()).values()]
    const expenseRows=(state.expenses||[]).filter(e=>e.imputer==='Propriétaire'&&e.stage!=='draft'&&e.stage!=='review'&&e.status!=='Brouillon'&&inYear(e.date)&&(e.ownerId??state.properties.find(p=>p.id===e.propertyId)?.ownerId)===ownerId)
    return {year,ownerId,cash,expenses,commission,noMandate:t.noMandate,furnished,net:cash-expenses-commission,properties,stays,expenseRows,rules,total:rules.reduce((n,r)=>n+r.amount,0),unsourced:rules.filter(r=>!r.sourced).length}
  }
  globalThis.stayCore={plus,nights,live,rateFor,quote,clash,paid,due,BASES,ownerYear}
})()
