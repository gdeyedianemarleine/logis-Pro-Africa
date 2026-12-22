// Bilans locatifs mensuels et annuels. Calcul pur, à partir des écritures affichées.
// Deux lectures distinctes, jamais additionnées :
//  - par terme, le loyer d’un mois de bail et ce qui a été réglé pour ce mois ;
//  - par caisse, les reçus à leur date de paiement, base des commissions et du net.
;(()=>{
  const dayMs=86400000
  const {add,dueDate,rentOf}=globalThis.rentMonths
  const lastDay=month=>new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10)
  const periodMonths=(period)=>period.length===4?Array.from({length:12},(_,i)=>period+'-'+String(i+1).padStart(2,'0')):[period]
  const zero=()=>({planned:0,payable:0,received:0,settled:0,prepaid:0,unpaid:0,cash:0,commission:0,noMandate:0,expenses:0,net:0})
  const posted=e=>e.stage!=='draft'&&e.stage!=='review'&&e.status!=='Brouillon'
  // Le bailleur du terme suit l’historique des mutations du bien.
  function ownerOf(property,month,today){
    const next=property?.ownerHistory?.find(h=>month<h.effective.slice(0,7)||today<h.effective)
    return next?.from??property?.ownerId??0
  }
  function finish(t){
    t.net=t.cash-t.noMandate-t.commission-t.expenses
    t.rate=t.payable?t.settled/t.payable:null
    return t
  }
  function compute(state,{period,today,ownerId=0}){
    const months=periodMonths(period),inPeriod=new Set(months)
    const from=months[0]+'-01',to=lastDay(months.at(-1))
    const properties=new Map(state.properties.map(p=>[p.id,p]))
    const contacts=new Map(state.contacts.map(c=>[c.id,c]))
    const leases=new Map(state.leases.map(l=>[l.id,l]))
    const keep=id=>!ownerId||id===ownerId
    const owners=new Map(),rows=new Map()
    const series=months.map(month=>({month,planned:0,received:0,cash:0}))
    const at=new Map(series.map(s=>[s.month,s]))
    const total=zero()
    const owner=id=>{
      if(!owners.has(id))owners.set(id,{id,name:contacts.get(id)?.name||'Propriétaire à préciser',...zero(),leases:0,paidOut:0})
      return owners.get(id)
    }
    const line=(lease,id)=>{
      const key=lease.id+'/'+id
      if(!rows.has(key)){
        const property=properties.get(lease.propertyId)
        rows.set(key,{leaseId:lease.id,ownerId:id,owner:owner(id).name,property:property?.name||'—',city:property?.city||'',
          tenant:contacts.get(lease.tenantId)?.name||'—',start:lease.start,end:lease.end,rent:lease.rent,terms:[],...zero()})
        owner(id).leases++
      }
      return rows.get(key)
    }
    const put=(targets,values)=>{for(const t of targets)for(const k in values)t[k]+=values[k]}
    const paid=new Map()
    for(const p of state.payments)if(!p.rejectedAt){
      const key=p.leaseId+'/'+p.month
      paid.set(key,(paid.get(key)||0)+p.amount)
    }
    for(const lease of state.leases)for(const month of months){
      if(lease.start.slice(0,7)>month||lease.end.slice(0,7)<month)continue
      const id=ownerOf(properties.get(lease.propertyId),month,today)
      if(!keep(id))continue
      const planned=rentOf(state,lease,month),date=dueDate(lease,month)
      const received=Math.min(planned,paid.get(lease.id+'/'+month)||0)
      const due=date<=today
      const unpaid=date<today?planned-received:0
      const row=line(lease,id)
      put([row,owner(id),total],{planned,received,unpaid,payable:due?planned:0,settled:due?received:0,prepaid:due?0:received})
      row.terms.push({month,planned,received,unpaid,dueDate:date,
        status:received>=planned?'paid':unpaid?(received?'partial-late':'late'):received?'partial':'next'})
      put([at.get(month)],{planned,received})
    }
    const paymentOwner=new Map()
    let receipts=0
    for(const p of state.payments){
      const lease=leases.get(p.leaseId)||p.snapshot?.lease
      const id=p.snapshot?.owner?.id??ownerOf(properties.get(lease?.propertyId),p.month,today)
      paymentOwner.set(p.id,id)
      if(p.rejectedAt||!inPeriod.has(p.date.slice(0,7))||!keep(id)||!lease)continue
      const rate=p.snapshot?.mandate?.commission
      const known=Number.isFinite(rate)
      receipts++
      put([line(lease,id),owner(id),total],{cash:p.amount,commission:known?Math.round(p.amount*rate/100):0,noMandate:known?0:p.amount})
      at.get(p.date.slice(0,7)).cash+=p.amount
    }
    const agency={expenses:0}
    for(const e of state.expenses||[]){
      if(!posted(e)||!inPeriod.has(e.date.slice(0,7)))continue
      if(e.imputer==='Agence')agency.expenses+=e.amount
      if(e.imputer!=='Propriétaire')continue
      const id=e.ownerId??ownerOf(properties.get(e.propertyId),e.date.slice(0,7),today)
      if(keep(id))put([owner(id),total],{expenses:e.amount})
    }
    // Les reversements ne sont transmis qu’aux comptes habilités.
    let paidOut=null
    if(Array.isArray(state.payouts)){
      paidOut=0
      for(const r of state.payouts){
        const id=paymentOwner.get(r.paymentId)
        if(id===undefined||!inPeriod.has(r.date.slice(0,7))||!keep(id))continue
        paidOut+=r.amount
        owner(id).paidOut+=r.amount
      }
    }
    // Occupation en jours, arrêtée au jour courant pour une période entamée.
    const stop=to<today?to:today
    const units=state.properties.filter(p=>!p.mergedInto&&(!ownerId||p.ownerId===ownerId))
    const count=units.reduce((n,p)=>n+(p.unitCount||1),0)
    let occupied=0
    const span=from<=stop?(Date.parse(stop)-Date.parse(from))/dayMs+1:0
    const unitIds=new Set(units.map(p=>p.id))
    for(const l of state.leases){
      if(!unitIds.has(l.propertyId))continue
      const a=l.start>from?l.start:from,b=l.end<stop?l.end:stop
      if(a<=b)occupied+=(Date.parse(b)-Date.parse(a))/dayMs+1
    }
    const scoped=state.leases.filter(l=>keep(ownerOf(properties.get(l.propertyId),l.start.slice(0,7),today)))
    const ids=new Set(scoped.map(l=>l.id))
    const sum=(list,key='amount')=>(list||[]).reduce((n,r)=>n+(ids.has(r.leaseId)&&inPeriod.has(r.date.slice(0,7))?Number(r[key])||0:0),0)
    finish(total)
    const list=[...rows.values()].map(finish).sort((a,b)=>b.unpaid-a.unpaid||a.owner.localeCompare(b.owner,'fr')||a.property.localeCompare(b.property,'fr'))
    return {
      period,months,from,to,today,ownerId,total,paidOut,receipts,series,rows:list,
      owners:[...owners.values()].filter(o=>o.leases||o.expenses||o.paidOut).map(finish).sort((a,b)=>b.cash-a.cash||a.name.localeCompare(b.name,'fr')),
      agency:{...agency,income:total.commission,result:total.commission-agency.expenses},
      occupancy:{units:count,rate:count&&span?Math.min(1,occupied/(count*span)):null},
      leases:{started:scoped.filter(l=>l.start>=from&&l.start<=to).length,ended:scoped.filter(l=>l.end>=from&&l.end<=to).length,
        running:list.filter(r=>r.terms.length).length},
      deposits:{received:sum(state.deposits)}
    }
  }
  const step=(period,n)=>period.length===4?String(Number(period)+n).padStart(4,'0'):add(period,n)
  globalThis.logisBilan={compute,periodMonths,step}
})()
