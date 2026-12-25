// Confort de lecture · texte agrandi et contraste renforcé, réglés sur cet appareil et pour lui seul.
// Les tailles de texte des feuilles de style sont multipliées ; les marges et les colonnes ne bougent pas, donc un écran de 390 px garde sa mise en page.
;(()=>{
  const root=document.documentElement,FACTOR=1.2,KEYS={texte:'logis_texte',contraste:'logis_contraste'}
  const load=k=>{try{return localStorage.getItem(KEYS[k])==='1'}catch{return false}},kept=new Map(),own=new Set()
  const grow=v=>{
    const n=/^([\d.]+)(px|rem|pt)$/.exec(v)
    // Un très grand titre grandit moins : il est déjà lisible et doit tenir sur un téléphone.
    if(n){const size=+n[1]*({rem:16,pt:4/3}[n[2]]||1),k=size>=26?1.08:size>=20?1.12:FACTOR;return +(n[1]*k).toFixed(3)+n[2]}
    return /^(clamp|calc|min|max)\(/.test(v)?`calc((${v})*1.08)`:null
  }
  const screenOnly=media=>!/\bprint\b/.test(media||'')
  function rules(list,into){
    for(const r of list){
      if(r.cssRules?.length&&screenOnly(r.media?.mediaText))rules(r.cssRules,into)
      if(!r.style||/^(html|:root)$/.test(r.selectorText||''))continue
      for(const prop of ['font-size','line-height']){const v=r.style.getPropertyValue(prop),next=v&&(prop==='font-size'||/px$/.test(v))?grow(v):null;if(next)into.push([r.style,prop,v,next,r.style.getPropertyPriority(prop)])}
    }
  }
  function sheets(){
    for(const s of document.styleSheets){
      if(kept.has(s)||!screenOnly(s.media.mediaText))continue
      const all=[];try{rules(s.cssRules,all)}catch{continue}
      for(const [style,prop,,next,rank] of all)style.setProperty(prop,next,rank)
      kept.set(s,all)
    }
  }
  function inline(node){
    if(node.nodeType!==1)return
    for(const el of [node,...node.querySelectorAll('[style*="font-size"]')]){const v=el.style?.fontSize;if(!v||own.has(el))continue;const next=grow(v);if(next){el.style.fontSize=next;own.add(el);el.dataset.taille=v}}
  }
  const watch=new MutationObserver(list=>{let css=false;for(const m of list)for(const n of m.addedNodes){if(n.nodeName==='STYLE'||n.nodeName==='LINK'){css=true;n.addEventListener?.('load',sheets,{once:true})}else inline(n)}if(css)sheets();if(own.size>4000)for(const el of own)if(!el.isConnected)own.delete(el)})
  function text(on){
    root.toggleAttribute('data-texte',on)
    if(on){sheets();inline(root);watch.observe(root,{childList:true,subtree:true});return}
    watch.disconnect()
    for(const all of kept.values())for(const [style,prop,v,,rank] of all)style.setProperty(prop,v,rank)
    for(const el of own){el.style.fontSize=el.dataset.taille;delete el.dataset.taille}
    kept.clear();own.clear()
  }
  function set(key,on){
    try{localStorage.setItem(KEYS[key],on?'1':'')}catch{}
    key==='texte'?text(on):root.toggleAttribute('data-contraste',on)
  }
  const box=(key,name,help)=>`<label class="aff-row"><input type="checkbox" ${load(key)?'checked':''} onchange="affichage.set('${key}',this.checked)"><span><strong>${name}</strong><small>${help}</small></span></label>`
  const panel=()=>`<fieldset class="aff"><legend>Lecture sur cet appareil</legend>${box('texte','Texte agrandi','Tous les écrans, 20 % plus grand.')}${box('contraste','Contraste renforcé','Textes et traits plus marqués, en clair comme en sombre.')}</fieldset>`
  root.toggleAttribute('data-contraste',load('contraste'))
  if(load('texte')){text(true);addEventListener('load',()=>root.hasAttribute('data-texte')&&sheets())}
  globalThis.affichage=Object.freeze({set,panel,grow,on:load})
})()
