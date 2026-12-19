;(() => {
  const definitions = globalThis.logisCases = []
  function parse(def, input, strict) {
    const data={}, missing=[]
    for (const [key,label,type,optional] of def.fields) {
      const raw=input[key]
      const v=typeof raw==='string'?raw.trim():raw
      if(v==null || v===''){
        if(!optional)missing.push(label+' requis')
        continue
      }
      const bad=()=>{throw new Error(label+' invalide')}
      if(type==='number'||type==='decimal'){
        if(typeof v!=='number'&&typeof v!=='string')bad()
        const n=Number(v)
        if(!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER||(type==='number'&&!Number.isSafeInteger(n)))bad()
        data[key]=n
      }else{
        if(typeof v!=='string'||v.length>500)bad()
        if(Array.isArray(type)&&!type.includes(v))bad()
        if(type==='date'&&(!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))bad()
        data[key]=v
      }
    }
    if(strict&&missing.length)throw new Error(missing.join(' · '))
    return {data,missing}
  }
  function review(def,input,ctx){
    const {data,missing}=parse(def,input,false)
    if(missing.length)return {errors:missing,metrics:{}}
    return def.evaluate(data,ctx)
  }
  globalThis.caseTools={parse,review,find:id=>definitions.find(x=>x.id===id)}
})()
