;(() => {
  let token=location.hash.slice(1)
  const form=document.querySelector('form'),panel=document.querySelector('section')
  history.replaceState(null,'',location.pathname)
  function clear(){
    panel.textContent=''
    form.reset()
    form.hidden=false
  }
  window.addEventListener('pagehide',clear)
  window.addEventListener('hashchange',()=>{
    clear()
    token=location.hash.slice(1)
    history.replaceState(null,'',location.pathname)
  })
  form.onsubmit=async e=>{
    e.preventDefault()
    const requested=token
    const code=form.querySelector('input').value
    clear()
    try{
      const res=await fetch('/api/shared-report',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,code})})
      if(!res.ok)throw Error('Code incorrect, lien révoqué ou expiré.')
      const data=await res.json()
      if(requested!==token)return
      form.hidden=true
      for(const line of [data.label,...data.lines.map(r=>r.join(' · '))]){
        const p=document.createElement('p')
        p.textContent=line
        panel.append(p)
      }
      setTimeout(clear,Math.max(0,Math.min(data.expires-Date.now(),300000)))
    }catch(err){panel.textContent=err.message}
  }
})()
