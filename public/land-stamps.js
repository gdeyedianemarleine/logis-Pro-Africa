// Horodatage par une autorité choisie par la direction (RFC 3161) · écran « Preuves de date » du service foncier.
;(()=>{
  const {none,tag}=landPilot.kit,fresh=()=>({owner:null,file:null,label:'',proof:{},check:null,form:null,busy:''})
  let m=fresh()
  const utc=s=>new Date(s).toLocaleString('fr-FR',{dateStyle:'long',timeStyle:'medium',timeZone:'UTC'})+' (UTC)'
  const hex=async f=>{if(!globalThis.crypto?.subtle)throw Error('Ouvrez l’application en HTTPS pour calculer une empreinte.');return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('')}
  const give=(data,name,type)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
  const pick=(k,text,more='')=>`<label class="btn lx-file">${text}<input type="file" data-tsfile="${k}" ${more}></label>`
  // « Inconnu » n’est jamais présenté comme valide.
  function status(r){
    if(!r)return tag('','Révocation non contrôlée')
    const [kind,text]=r.etat==='valide'?['ok','Certificat non révoqué']:r.etat==='revoque'?[r.jetonConserve?'warn':'danger',r.jetonConserve?'Certificat révoqué après ce jeton':'Certificat révoqué']:['warn','Révocation inconnue']
    const why=r.etat==='revoque'?r.certificats.filter(c=>c.etat==='revoque').map(c=>`${c.nom}, le ${fmtDate(c.depuis.slice(0,10))}, motif : ${c.motif}`).join(' ; ')+(r.jetonConserve?'. Un jeton antérieur reste valable avec ce motif (RFC 3161).':''):r.etat==='valide'?[...new Set(r.certificats.map(c=>c.source))].join(', '):r.detail||r.certificats.filter(c=>c.etat==='inconnu').map(c=>c.nom+' : '+c.detail).join(' ')
    return `${tag(kind,text)} ${esc(why)} · contrôle du ${esc(utc(r.controle))}`
  }
  function view(k){
    if(m.owner!==sessionUser)m={...fresh(),owner:sessionUser}
    const {tsa,stamps}=k.data(),w=k.write(),f=m.form||{url:tsa?.url||'',roots:'',auto:tsa?tsa.auto:true},off=m.busy?'disabled':''
    return `<section class="ls-panel" data-tsa><header><h2>Horodatage certifié</h2><small>${tsa?esc(tsa.host):'Non configuré'}</small></header><p>Une autorité d’horodatage signe la date et l’empreinte d’un document, selon la norme RFC 3161. Notre serveur contrôle la signature, le certificat et l’heure avant de garder le jeton. Seule l’empreinte sort du cabinet.</p>
      ${w&&k.lead()?`<details ${m.form||!tsa?'open':''}><summary>Régler l’autorité</summary><form class="ls-fields" data-tsaset><label class="wide">Adresse HTTPS du service, donnée par l’autorité<input name="url" type="url" maxlength="400" value="${esc(f.url)}" placeholder="https://"></label><label class="wide">Certificats racines au format PEM, si l’autorité n’est pas déjà reconnue<textarea name="roots" rows="3" class="lx-small">${esc(f.roots)}</textarea></label><label class="wide lx-check"><input type="checkbox" name="auto" ${f.auto?'checked':''}> Dater automatiquement chaque vérification terminée, chaque document vérifiable et, une fois par jour, le journal</label><p class="ls-note wide">${tsa?.roots.length?'Racine du cabinet : '+tsa.roots.map(r=>esc(r.name)).join(', ')+'. ':''}Un essai réel est fait avant l’enregistrement. La valeur juridique dépend de l’autorité choisie et de la loi applicable. La révocation du certificat est demandée à l’autorité (OCSP ou CRL) ; sans réponse, l’état affiché est « inconnu ». Laissez l’adresse vide pour arrêter.</p><p class="g-error wide" role="alert"></p><button class="btn primary wide" ${off}>${m.busy==='set'?'Essai en cours…':'Tester et enregistrer'}</button></form></details>`:''}
      ${w&&tsa?`<form class="ls-fields" data-tsafile><div class="wide ls-exports">${pick('doc','Choisir le fichier à dater')}</div><p class="wide lx-small" role="status">${m.file?esc(m.file.name)+'<br>Empreinte : '+m.file.digest:'Aucun fichier choisi.'}</p><label class="wide">Nom du document<input name="label" maxlength="150" value="${esc(m.label)}"></label><p class="g-error wide" role="alert"></p><button class="btn primary wide" ${off}>${m.busy==='file'?'Demande en cours…':'Demander l’horodatage'}</button></form>`:''}</section>
      <section class="ls-panel"><header><h2>Jetons obtenus</h2><small>${stamps.length}</small></header>${stamps.map(s=>`<div class="ld-row"><span>${esc(s.label)}</span><small>${esc(utc(s.time))}<br>${esc(s.authority)} · racine ${esc(s.root)} · n° ${esc(s.serial.slice(0,20))}<br>Demandé par ${esc(s.author)}<br>${status(s.revocation)}</small><span><button type="button" class="btn" data-tsaget="${s.id}">Télécharger la preuve</button><button type="button" class="btn" data-tsacheck="${s.id}" ${off}>Contrôler</button></span></div>`).join('')||none('Aucun jeton d’horodatage.')}<p class="ls-note">Pour une vérification ou un document, la preuve comprend le contenu daté (.json) et le jeton (.tst). Un tiers peut refaire le contrôle avec OpenSSL : <code>openssl ts -verify -token_in -in preuve.tst -data contenu.json -CAfile racine.pem</code></p></section>
      <section class="ls-panel"><header><h2>Contrôler un jeton reçu</h2></header><form class="ls-fields" data-tsainspect><div class="wide ls-exports">${pick('token','Choisir le jeton','accept=".tst,.tsr"')}${pick('original','Choisir le document')}</div><p class="wide lx-small" role="status">${esc([m.proof.name,m.proof.original].filter(Boolean).join(' · ')||'Aucun fichier choisi.')}</p><p class="g-error wide" role="alert"></p><button class="btn primary wide" ${off}>Contrôler</button></form>${m.check?`<div class="ld-row" data-tsaverdict><span>${tag(m.check.ok?'ok':'danger',m.check.ok?'Jeton valable':'Jeton refusé')}</span><small>${m.check.ok?`Ce fichier existait le ${esc(utc(m.check.time))}<br>${esc(m.check.authority)} · racine ${esc(m.check.root)}<br>${status(m.check.revocation)}`:m.check.error?esc(m.check.error):status(m.check.revocation)}</small></div>`:''}</section>`
  }
  async function work(k,name,form,fn){
    if(m.busy)return;const mine=m;m.busy=name;k.draw();let bad='';try{await fn()}catch(e){bad=e.message}
    if(mine!==m)return;m.busy='';if(page!=='foncier-acces')return;k.draw();if(bad){const at=document.querySelector(form+' .g-error');at?at.textContent=bad:toast(bad,'error')}
  }
  const reload=async k=>Object.assign(k.data(),await api('open'))
  const actions=k=>({
    tsaget:async id=>{try{const p=await k.post({action:'tsa-give',id:+id}),out=(d,n,t)=>{give(d,n,t);landGrid.trace(n,d)};out(Uint8Array.from(atob(p.token),c=>c.charCodeAt(0)),p.name,'application/timestamp-token');if(p.json)out(p.json,p.jsonName,'application/json')}catch(e){toast(e.message,'error')}},
    tsacheck:id=>work(k,'check','[data-none]',async()=>{const v=await k.post({action:'tsa-check',id:+id});await reload(k);toast(!v.ok?'Certificat révoqué : ce jeton ne vaut plus preuve':v.revocation.etat==='inconnu'?'Jeton correct, révocation inconnue':'Jeton valable · '+utc(v.time),v.ok?undefined:'error')})})
  function ready(root,k){
    const err=(f,t)=>{f.querySelector('.g-error').textContent=t}
    root.querySelectorAll('[data-tsfile]').forEach(i=>i.onchange=async()=>{
      const f=i.files[0],form=i.form;if(!f)return
      try{
        if(i.dataset.tsfile==='doc'){m.file={name:f.name,digest:await hex(f)};m.label||=f.name.slice(0,150)}
        if(i.dataset.tsfile==='original')m.proof={...m.proof,original:f.name,digest:await hex(f)}
        if(i.dataset.tsfile==='token'){if(f.size>200000)throw Error('Jeton trop volumineux.');m.proof={...m.proof,name:f.name,token:btoa(Array.from(new Uint8Array(await f.arrayBuffer()),c=>String.fromCharCode(c)).join(''))}}
        m.check=null;k.draw()
      }catch(e){err(form,e.message)}
    })
    const s=root.querySelector('[data-tsaset]')
    if(s){s.oninput=()=>{const e=s.elements;m.form={url:e.url.value,roots:e.roots.value,auto:e.auto.checked}}
      s.onsubmit=e=>{e.preventDefault();s.oninput();const f=m.form;work(k,'set','[data-tsaset]',async()=>{await k.post({action:'tsa-set',url:f.url.trim(),roots:f.roots||(f.url.trim()===k.data().tsa?.url?undefined:''),auto:f.auto});m.form=null;await reload(k);toast(f.url.trim()?'Autorité contrôlée et enregistrée':'Horodatage arrêté')})}}
    const d=root.querySelector('[data-tsafile]')
    if(d){d.oninput=()=>{m.label=d.elements.label.value};d.onsubmit=e=>{e.preventDefault();if(!m.file)return err(d,'Choisissez d’abord le fichier.');if(!m.label.trim())return err(d,'Donnez un nom au document.');work(k,'file','[data-tsafile]',async()=>{await k.post({action:'tsa-file',digest:m.file.digest,label:m.label});m.file=null;m.label='';await reload(k);toast('Document daté')})}}
    const v=root.querySelector('[data-tsainspect]')
    if(v)v.onsubmit=e=>{e.preventDefault();if(!m.proof.token||!m.proof.digest)return err(v,'Choisissez le jeton et le document.');work(k,'inspect','[data-tsainspect]',async()=>{try{m.check=await k.post({action:'tsa-inspect',token:m.proof.token,digest:m.proof.digest})}catch(e){m.check={ok:false,error:e.message}}})}
  }
  globalThis.landStamps={view,actions,ready,reset(){m=fresh()}}
})()
