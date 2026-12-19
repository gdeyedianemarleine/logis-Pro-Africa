;(() => {
  let token=location.hash.slice(1),generation=0,timer
  const form=document.querySelector('form'),panel=document.querySelector('section'),heading=document.querySelector('h1')
  history.replaceState(null,'',location.pathname)
  function clear(){
    generation++
    clearTimeout(timer)
    heading.textContent='Relevé privé'
    panel.replaceChildren()
    form.reset()
    form.hidden=false
    form.querySelector('button').disabled=false
  }
  window.addEventListener('pagehide',clear)
  window.addEventListener('hashchange',()=>{
    clear()
    token=location.hash.slice(1)
    history.replaceState(null,'',location.pathname)
  })
  function add(root,tag,text){
    const el=document.createElement(tag)
    if(text)el.textContent=text
    root.append(el)
    return el
  }
  const amount=str=>Number(String(str).replace(/\s|FCFA/g,''))
  function render({label,lines,expires},refresh){
    heading.textContent=label
    panel.replaceChildren()
    const months=[...new Set(lines.map(r=>r[0]).filter(k=>/^\d{4}-\d{2}$/.test(k)))]
    const filter=months.length?add(panel,'select'):null
    if(filter){
      filter.setAttribute('aria-label','Période du relevé')
      for(const month of ['',...months])add(filter,'option',month||'Toutes les périodes').value=month
    }
    const results=add(panel,'div')
    function draw(){
      results.replaceChildren()
      const period=filter?.value
      const rows=period?lines.filter(r=>r[0]===period):lines
      const line=([key,...values])=>{
        const row=add(results,'p')
        add(row,'span',key)
        if(values.length>1)add(row,'span',values[0])
        add(row,'strong',values.at(-1))
      }
      rows.forEach(line)
      if(period){
        const total=rows.reduce((sum,r)=>sum+amount(r.at(-1)),0)
        line(['Total de la période',total.toLocaleString('fr-FR')+' FCFA'])
      }
      const amounts=new Map(rows)
      const due=amount(amounts.get('Prix convenu')),paid=amount(amounts.get('Imputations visées'))
      if(due>0&&Number.isSafeInteger(paid)){
        const progress=add(results,'progress')
        progress.max=due
        progress.value=paid
        progress.setAttribute('aria-label','Part du prix couverte par les imputations visées')
        add(results,'small',Math.floor(paid/due*100)+' % du prix imputé. Le relevé ne vaut pas titre de propriété.')
      }
    }
    draw()
    if(filter)filter.onchange=draw
    add(panel,'small','Copie arrêtée à la création du lien. Accès jusqu’au '+new Date(expires).toLocaleString('fr-FR')+'. Fermeture automatique après cinq minutes au maximum.')
    const actions=add(panel,'div')
    actions.className='actions'
    const print=add(actions,'button','Imprimer / PDF')
    print.onclick=async()=>{
      const previous=generation
      print.disabled=true
      try{
        const latest=await refresh()
        if(previous===generation&&latest.expires===expires)window.print()
      }catch{
        if(previous===generation){clear();panel.textContent='Accès interrompu. Vérifiez le lien auprès de votre agence.'}
      }finally{print.disabled=false}
    }
    add(actions,'button','Fermer').onclick=clear
    timer=setTimeout(clear,Math.max(0,Math.min(expires-Date.now(),300000)))
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    const code=form.querySelector('input').value
    clear()
    const request=generation
    form.querySelector('button').disabled=true
    const refresh=async()=>{
      const res=await fetch('/api/shared-report',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,code})})
      if(!res.ok)throw Error('Code incorrect, lien révoqué ou expiré.')
      const data=await res.json()
      if(data.expires<=Date.now())throw Error('Accès expiré.')
      return data
    }
    try{
      const data=await refresh()
      if(request!==generation)return
      form.hidden=true
      render(data,refresh)
    }catch(err){
      if(request===generation){clear();panel.textContent=err.message}
    }
  }
})()
