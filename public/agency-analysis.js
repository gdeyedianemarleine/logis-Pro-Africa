// Agrégats calculés en mémoire sur le seul état déjà autorisé de l’agence.
;(()=>{
  const closed=p=>p.stage==='Converti'||p.stage==='Perdu'
  const usable=p=>p.source&&p.desiredType
  // Bayes naïf avec lissage de Laplace. Pas de classement nominatif.
  function opportunities(rows){
    const history=rows.filter(p=>closed(p)&&usable(p))
    const groups=new Map()
    const keys=['source','desiredType']
    const seen=keys.map(()=>new Set())
    const classes=['Converti','Perdu'].map(stage=>{
      const counts=keys.map(()=>new Map())
      const cases=history.filter(p=>p.stage===stage)
      for(const p of cases)keys.forEach((key,i)=>{
        const value=p[key]
        counts[i].set(value,(counts[i].get(value)||0)+1)
        seen[i].add(value)
      })
      return {counts,n:cases.length}
    })
    const trained=history.length>=20&&classes.every(c=>c.n>=5)
    let unknown=0
    for(const p of rows){
      if(closed(p))continue
      if(!usable(p)){unknown++;continue}
      const id=JSON.stringify([p.source,p.desiredType])
      if(groups.has(id)){groups.get(id).active++;continue}
      const features=keys.map((key,i)=>classes.reduce((n,c)=>n+(c.counts[i].get(p[key])||0),0))
      let score=null
      if(trained&&features.every(n=>n>=3)){
        const [a,b]=classes.map(({counts,n})=>keys.reduce((weight,k,i)=>
          weight*((counts[i].get(p[k])||0)+1)/(n+seen[i].size),n/history.length))
        score=Math.round(100*a/(a+b))
      }
      groups.set(id,{source:p.source,type:p.desiredType,active:1,score})
    }
    return {trained,unknown,used:history.length,converted:classes[0].n,
      groups:[...groups.values()].sort((a,b)=>(b.score??-1)-(a.score??-1)||b.active-a.active)}
  }

  function forecast({leases=[],payments=[]},date){
    const base=date.slice(0,7)
    const monthAt=i=>{
      const d=new Date(base+'-01T00:00:00Z')
      d.setUTCMonth(d.getUTCMonth()+i)
      return d.toISOString().slice(0,7)
    }
    const received=new Map()
    for(const p of payments){
      if(p.rejectedAt||!p.date||p.date>date||p.date.slice(0,7)>p.month)continue
      const key=p.leaseId+'/'+p.month
      received.set(key,(received.get(key)||0)+p.amount)
    }
    function term(month){
      let due=0,paid=0
      for(const l of leases){
        if(l.start.slice(0,7)>month||l.end.slice(0,7)<month)continue
        due+=l.rent
        paid+=Math.min(l.rent,received.get(l.id+'/'+month)||0)
      }
      return {month,due,paid,remaining:due-paid}
    }
    const history=Array.from({length:12},(_,i)=>term(monthAt(i-12))).filter(t=>t.due>0)
    const sum=key=>history.reduce((n,t)=>n+t[key],0)
    const ratio=history.length>=3?sum('paid')/sum('due'):null
    const months=[1,2,3].map(i=>{
      const t=term(monthAt(i))
      return {...t,expected:ratio===null?null:Math.max(0,Math.round(t.due*ratio)-t.paid)}
    })
    return {months,ratio,count:history.length}
  }
  globalThis.agencyAnalysis=Object.freeze({opportunities,forecast})
})()
