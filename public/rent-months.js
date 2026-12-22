// Règles communes aux écrans et aux tests. Aucune écriture, aucun accès au document.
// L’avance prévue au bail correspond aux loyers des premiers mois, réglés d’avance.
;(()=>{
  const add=(month,n)=>{
    const [y,m]=month.split('-').map(Number)
    const i=y*12+m-1+n
    return String(Math.floor(i/12)).padStart(4,'0')+'-'+String(i%12+1).padStart(2,'0')
  }
  const rentOf=(state,lease,month)=>state.rentTerms?.[lease.id+'/'+month]??lease.rent
  function dueDate(lease,month){
    const day=month+'-'+String(lease.dueDay||1).padStart(2,'0')
    return day<lease.start?lease.start:day>lease.end?lease.end:day
  }
  function months(lease,from=lease.start.slice(0,7),to=lease.end.slice(0,7)){
    const first=lease.start.slice(0,7),last=lease.end.slice(0,7),list=[]
    if(from<first)from=first
    if(to>last)to=last
    for(let m=from;m<=to;m=add(m,1))list.push(m)
    return list
  }
  // Mois couverts par l’avance contractuelle, le dernier pouvant être partiel.
  function advance(lease){
    const list=[]
    let rest=Number(lease.advance)||0
    if(!(lease.rent>0))return list
    for(const month of months(lease)){
      if(rest<=0)break
      const amount=Math.min(rest,lease.rent)
      list.push({month,amount})
      rest-=amount
    }
    return list
  }
  function paidByMonth(state,leaseId){
    const paid=new Map()
    for(const p of state.payments||[])if(p.leaseId===leaseId&&!p.rejectedAt)
      paid.set(p.month,(paid.get(p.month)||0)+p.amount)
    return paid
  }
  // Chaque mois du bail avec son solde. late · échu, due · mois en cours,
  // advance · premiers loyers payés d’avance, next · mois futur, paid · soldé.
  function schedule(state,lease,today){
    const paid=paidByMonth(state,lease.id)
    const prepaid=new Set(advance(lease).map(a=>a.month))
    return months(lease).map(month=>{
      const rent=rentOf(state,lease,month),received=paid.get(month)||0
      const balance=Math.max(0,rent-received),date=dueDate(lease,month)
      const kind=!balance?'paid':date<today?'late':prepaid.has(month)?'advance':month<=today.slice(0,7)?'due':'next'
      return {month,rent,paid:received,balance,dueDate:date,kind,advance:prepaid.has(month)}
    })
  }
  // Le versement solde les mois choisis dans l’ordre, du plus ancien au plus récent.
  function allocate(rows,amount){
    const list=[]
    for(const row of [...rows].sort((a,b)=>a.month.localeCompare(b.month))){
      if(amount<=0)break
      const applied=Math.min(amount,row.balance)
      if(applied>0)list.push({month:row.month,applied})
      amount-=applied
    }
    return list
  }
  // Un bien est libre lorsqu’aucun bail ne couvre la période demandée.
  function occupant(state,propertyId,start,end,exceptId){
    return (state.leases||[]).find(l=>l.propertyId===propertyId&&l.id!==exceptId&&
      l.start<=(end||'9999-12-31')&&l.end>=start)
  }
  function freeProperties(state,{start,end,exceptId,ownerId}={}){
    return (state.properties||[]).filter(p=>!p.mergedInto&&(!ownerId||p.ownerId===ownerId)&&
      !(p.unitCount>1)&&!occupant(state,p.id,start,end,exceptId)&&
      !(p.mergedFrom&&start<p.mergedAt)&&
      !(globalThis.logisLeaseConflicts?.({propertyId:p.id,start,end:end||'9999-12-31'},state.caseFiles).length))
  }
  // Un an moins un jour, borné au dernier jour du mois pour le 29 février.
  function yearEnd(start){
    const d=new Date(start+'T00:00:00Z')
    d.setUTCFullYear(d.getUTCFullYear()+1)
    d.setUTCDate(d.getUTCDate()-1)
    return d.toISOString().slice(0,10)
  }
  globalThis.rentMonths={add,months,advance,schedule,allocate,occupant,freeProperties,yearEnd,rentOf,dueDate}
})()
