// Saisie des dates en jour / mois / année. Le champ d’origine garde la valeur ISO, la validation et le calendrier.
;(()=>{
  const proto=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')
  const two=n=>String(n).padStart(2,'0')
  const real=(y,m,d)=>{const t=new Date(Date.UTC(y,m-1,d));return y>=1000&&t.getUTCFullYear()===y&&t.getUTCMonth()===m-1&&t.getUTCDate()===d}
  // 26 → 2026 et 85 → 1985. Une échéance peut se situer jusqu’à vingt ans après cette année.
  const century=y=>{const now=new Date().getFullYear(),n=Math.floor(now/100)*100+y;return n>now+20?n-100:n}
  function parse(text){
    const v=text.trim()
    let m=v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
    if(m)return [m[3],m[2],m[1]]
    m=v.match(/^(\d{1,2})[\s/.-]+(\d{1,2})[\s/.-]+(\d{4}|\d{2})$/)||v.match(/^(\d{2})(\d{2})(\d{4})$/)
    return m&&[m[1],m[2],m[3].length===2?String(century(+m[3])):m[3]]
  }
  globalThis.logisDates={parse,real,century}
  const places=[['Jour','JJ',2],['Mois','MM',2],['Année','AAAA',4]]
  function upgrade(input){
    input.dataset.dmy=''
    const box=document.createElement('span')
    box.className='dmy'
    box.setAttribute('role','group')
    box.setAttribute('aria-label',(input.getAttribute('aria-label')||input.closest('label')?.firstChild?.textContent?.trim()||'Date')+' · jour, mois, année')
    const parts=places.map(([name,hint,size],i)=>{
      const f=document.createElement('input')
      Object.assign(f,{type:'text',inputMode:'numeric',autocomplete:'off',placeholder:hint,className:'dmy-'+'dma'[i]})
      f.setAttribute('aria-label',name)
      f.setAttribute('maxlength','10')
      // Hors du formulaire : seul le champ d’origine est transmis et contrôlé.
      f.setAttribute('form','')
      f.dataset.size=size
      if(i)box.append(Object.assign(document.createElement('i'),{textContent:'/'}))
      box.append(f)
      return f
    })
    input.before(box)
    box.append(input)
    const get=()=>proto.get.call(input)
    let own=''
    function show(){
      const [y,m,d]=get().split('-')
      ;[d,m,y].forEach((v,i)=>{parts[i].value=v||''})
      state()
    }
    function state(){
      const typed=parts.some(p=>p.value)
      const text=typed&&!get()?parts.every(p=>p.value)?'Cette date n’existe pas.':'Complétez le jour, le mois et l’année.':''
      // Un message posé par le formulaire (bail en conflit, par exemple) n’est jamais effacé ici.
      if(text||own&&(input.validationMessage===own||!input.willValidate))input.setCustomValidity(text)
      own=text
      box.classList.toggle('bad',typed&&!parts.includes(document.activeElement)&&(!!text||!input.validity.valid))
      for(const p of parts){p.disabled=input.disabled;p.readOnly=input.readOnly}
      box.classList.toggle('locked',input.disabled||input.readOnly)
    }
    Object.defineProperty(input,'value',{configurable:true,get,set(v){proto.set.call(input,v);show()}})
    function commit(){
      const [d,m,y]=parts.map(p=>Number(p.value)),before=get()
      const iso=parts[2].value.length===4&&real(y,m,d)?y+'-'+two(m)+'-'+two(d):''
      if(iso!==before){
        proto.set.call(input,iso)
        state()
        const name=input.getAttribute('name')||'',key=input.dataset.w||'',at=parts.indexOf(document.activeElement)
        for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}))
        // Un formulaire redessiné après la saisie garde la même case active.
        if(!input.isConnected&&at>=0)setTimeout(()=>{
          const twin=[...document.querySelectorAll('.dmy>input[type=date]')].find(x=>(name&&x.name===name)||(key&&x.dataset.w===key))
          if(twin){const f=twin.parentNode.querySelectorAll('input')[at];f.focus();f.select()}
        })
      }else state()
    }
    const step=(i,by)=>{const f=parts[i+by];if(f){f.focus();f.select()}}
    parts.forEach((f,i)=>{
      const size=+f.dataset.size
      f.addEventListener('focus',()=>f.select())
      f.addEventListener('input',e=>{
        e.stopPropagation()
        const all=parse(f.value)
        if(all){all.forEach((v,k)=>{parts[k].value=k<2?two(+v):v});parts[2].focus();return commit()}
        f.value=f.value.replace(/\D/g,'').slice(0,size)
        const n=+f.value,full=f.value.length===size||size===2&&f.value&&n>(i?1:3)
        if(!full)return state()
        if(size===2)f.value=two(n)
        if(i<2)step(i,1)
        commit()
      })
      f.addEventListener('change',e=>e.stopPropagation())
      f.addEventListener('blur',()=>{
        if(size===2&&f.value)f.value=two(+f.value)
        else if(f.value.length===2)f.value=String(century(+f.value))
        commit()
      })
      f.addEventListener('keydown',e=>{
        if(f.readOnly)return
        if(['/','-','.',' '].includes(e.key)){e.preventDefault();if(f.value)step(i,1)}
        else if(e.key==='Backspace'&&!f.value){e.preventDefault();step(i,-1)}
        else if(e.key==='ArrowLeft'&&f.selectionStart===0&&i){e.preventDefault();step(i,-1)}
        else if(e.key==='ArrowRight'&&f.selectionEnd===f.value.length&&i<2){e.preventDefault();step(i,1)}
        else if(e.key==='ArrowUp'||e.key==='ArrowDown'){
          e.preventDefault()
          const now=new Date(),base=[now.getDate(),now.getMonth()+1,now.getFullYear()][i],by=e.key==='ArrowUp'?1:-1
          let n=f.value?+f.value+by:base
          if(i<2){const top=i?12:31;n=n<1?top:n>top?1:n}
          f.value=i<2?two(n):String(n)
          f.select()
          commit()
        }else if(e.key==='Enter'&&input.form){e.preventDefault();commit();input.form.requestSubmit(input.form.querySelector('button.primary:not([type=button]),[type=submit]')||undefined)}
      })
    })
    for(const type of ['input','change'])input.addEventListener(type,()=>{if(!parts.includes(document.activeElement))show()})
    input.addEventListener('invalid',()=>box.classList.add('bad'))
    input.form?.addEventListener('reset',()=>setTimeout(show))
    new MutationObserver(state).observe(input,{attributes:true,attributeFilter:['disabled','readonly','min','max']})
    if(!input.getAttribute('aria-label'))input.title='Ouvrir le calendrier'
    show()
  }
  const scan=()=>{for(const input of document.querySelectorAll('input[type=date]:not([data-dmy])'))upgrade(input)}
  new MutationObserver(scan).observe(document.documentElement,{childList:true,subtree:true})
})()
