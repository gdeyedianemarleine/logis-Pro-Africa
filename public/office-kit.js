// Outils communs aux écrans Messagerie, Assistant et Locations meublées.
;(()=>{
  const post=(path,body)=>api(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  const fields=form=>[...form.elements].filter(f=>f.name&&f.type!=='file')
  // L’écran peut être redessiné à tout moment : chaque frappe est gardée en mémoire et remise en place.
  function keep(root,memory){
    for(const form of root.querySelectorAll('form[data-keep]')){
      const box=memory[form.dataset.keep]||={}
      for(const f of fields(form)){
        const key=f.type==='checkbox'||f.type==='radio'?f.name+'='+f.value:f.name
        if(Object.hasOwn(box,key))typeof box[key]==='boolean'?f.checked=box[key]:f.value=box[key]
      }
      const note=e=>{const f=e.target;if(!f.name||f.type==='file')return;if(f.type==='radio')for(const r of form.elements[f.name])box[r.name+'='+r.value]=r.checked;else box[f.type==='checkbox'?f.name+'='+f.value:f.name]=f.type==='checkbox'?f.checked:f.value}
      form.addEventListener('input',note);form.addEventListener('change',note)
    }
  }
  // Envoi d’un formulaire : bouton bloqué, erreur affichée sur place, saisie conservée en cas d’échec.
  function submit(form,go,memory){
    form.onsubmit=async e=>{
      e.preventDefault()
      const b=e.submitter||form.querySelector('.primary'),error=form.querySelector('[role=alert]')
      if(b.disabled)return
      b.disabled=true;error.textContent=''
      try{await go(form.elements,form,b);if(memory)delete memory[form.dataset.keep]}catch(err){error.textContent=err.message}finally{b.disabled=false}
    }
  }
  function ask(title,html,label,go,width=580){
    const root=modal(title,`<form class="ls-fields">${html}<p class="g-error wide" role="alert"></p><button class="btn primary wide">${label}</button></form>`,width),form=root.querySelector('form')
    submit(form,go);return form
  }
  const checked=(form,name)=>[...form.querySelectorAll(`[name="${name}"]:checked`)].map(i=>i.value)
  function download(name,text,type='text/csv;charset=utf-8'){
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff',text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
  }
  const cell=v=>{const s=String(v??'');return '"'+(typeof v==='string'&&/^[=+\-@\t\r]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'}
  const csv=rows=>rows.map(r=>r.map(cell).join(';')).join('\r\n')
  const when=s=>s?new Date(s).toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'}):''
  const tabs=(list,active,label)=>`<div class="ls-tabs" role="tablist" aria-label="${label}">${list.map(([k,n])=>`<button type="button" role="tab" data-tab="${k}" aria-selected="${k===active}">${n}</button>`).join('')}</div>`
  globalThis.officeKit={post,keep,submit,ask,checked,download,csv,when,tabs}
})()
