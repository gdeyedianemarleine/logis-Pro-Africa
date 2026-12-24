// Coffre du cabinet et contrôle des documents · onglet « Coffre » des accès externes, réservé à la direction.
;(()=>{
  const {none,tag}=landPilot.kit,fresh=()=>({owner:null,data:null,form:{kind:'acte'},busy:false});let m=fresh()
  const json={'Content-Type':'application/json'},send=body=>api('land-vault',{method:'POST',headers:json,body:JSON.stringify(body)})
  const weight=n=>n<1048576?Math.max(1,Math.round(n/1024))+' Ko':(n/1048576).toLocaleString('fr-FR',{maximumFractionDigits:1})+' Mo'
  let loading=false
  async function load(k){if(loading)return;loading=true;const user=sessionUser;try{const d=await api('land-vault');if(user===sessionUser)m.data=d}catch(e){if(user===sessionUser)m.data={error:e.message}}finally{loading=false}if(user===sessionUser&&page==='foncier-acces')k.draw()}
  function view(k){
    if(m.owner!==sessionUser)m={...fresh(),owner:sessionUser}
    const d=m.data;if(!d){load(k);return '<p class="ls-none" role="status">Chargement…</p>'}
    if(d.error)return none(esc(d.error))
    const f=m.form,off=m.busy?'disabled':'',end=r=>r.expires?r.days<0?tag('danger','Expiré'):r.days<=30?tag('warn',r.days===0?'Expire aujourd’hui':'Expire dans '+accord(r.days,'jour(s)')):'<small>jusqu’au '+fmtDate(r.expires)+'</small>':''
    return `${k.write()?`<section class="ls-panel"><header><h2>Ajouter au coffre</h2></header><form class="ls-fields" data-vaultadd><label class="wide">Type<select name="kind">${Object.entries(d.kinds).map(([v,n])=>`<option value="${v}" ${f.kind===v?'selected':''}>${esc(n)}</option>`).join('')}</select></label><label class="wide">Nom<input name="label" required maxlength="150" value="${esc(f.label||'')}"></label>${f.kind==='cle'?`<label class="wide">Valeur secrète<input name="secret" type="password" autocomplete="new-password" required maxlength="8000" value="${esc(f.secret||'')}"></label>`:`<label class="wide">Fichier, 2,9 Mo au maximum<input name="file" type="file" accept="${f.kind==='certificat'?'.pem,.crt,.cer,.der,.p12,.pfx':'.pdf,.jpg,.jpeg,.png,.p7m,.p7s,.asice,.xml'}"></label>`}<label>Expire le<input name="expires" type="date" value="${esc(f.expires||'')}"></label><label class="wide">Note<input name="note" maxlength="500" value="${esc(f.note||'')}"></label><p class="g-error wide" role="alert"></p><button class="btn primary wide" ${off}>${m.busy?'Chiffrement…':'Chiffrer et ranger'}</button></form></section>`:''}
      ${Object.entries(d.kinds).map(([v,n])=>{const rows=d.items.filter(r=>r.kind===v);return `<section class="ls-panel"><header><h2>${esc(n)}</h2><small>${rows.length}</small></header>${rows.map(r=>`<div class="ld-row"><span>${esc(r.label)}</span><small>${[r.name,weight(r.size),k.when(r.created),r.author].filter(Boolean).map(esc).join(' · ')}${r.subject?'<br>'+esc(r.subject):''}${r.issuer?'<br>Émis par '+esc(r.issuer):''}${r.note?'<br>'+esc(r.note):''}</small><span>${end(r)}<button type="button" class="btn" data-vaultopen="${r.id}">${v==='cle'?'Afficher':'Télécharger'}</button>${k.write()?`<button type="button" class="btn" data-vaultdrop="${r.id}">Supprimer</button>`:''}</span></div>`).join('')||none('Rien dans cette partie.')}</section>`}).join('')}
      <section class="ls-panel" data-watch><header><h2>Contrôle des documents</h2><small>${d.watch?d.watch.faults.length?accord(d.watch.faults.length,'anomalie(s)'):'Aucune altération trouvée':'Jamais lancé'}</small></header>${d.watch?`<p>${accord(d.watch.count,'élément(s) contrôlé(s)')} · ${k.when(d.watch.at)}${d.watch.skipped?' · '+accord(d.watch.skipped,'pièce(s) distante(s) non jointe(s)'):''}</p>${d.watch.faults.map(x=>`<div class="ld-row"><span>${esc(x.text)}</span>${tag('danger','Altéré')}</div>`).join('')}`:''}<div class="ls-exports"><button type="button" class="btn" data-watchnow ${off}>Contrôler maintenant</button></div><p class="ls-note">L’application recalcule les empreintes et les signatures des documents partagés, vérifiables, horodatés et rangés ici. Les pièces du stockage distant sont relues par petits lots. Sur un serveur permanent, le contrôle se fait chaque jour ; sinon, lancez-le ici.</p></section>
      <p class="ls-note">Contenu chiffré en AES-256-GCM avec la clé du serveur. Ce n’est pas un module matériel de sécurité (HSM), et l’hébergeur qui détient la clé pourrait techniquement lire le contenu. Chaque ouverture est inscrite au journal. La sauvegarde garde ces éléments chiffrés : sans la clé du serveur, ils sont perdus.</p>`
  }
  async function work(k,fn,done){if(m.busy)return;const mine=m;m.busy=true;let bad='';try{await fn()}catch(e){bad=e.message}if(mine!==m)return;m.busy=false;await load(k);if(bad){const at=document.querySelector('[data-vaultadd] .g-error');at?at.textContent=bad:toast(bad,'error')}else if(done)toast(done)}
  const actions=k=>({
    vaultopen:async id=>{try{const r=await send({action:'open',id:+id});if(r.secret!==undefined)return k.once('Valeur secrète',r.secret,'Fermez cette fenêtre après usage. L’ouverture est inscrite au journal.');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([Uint8Array.from(atob(r.file),c=>c.charCodeAt(0))],{type:r.mime}));a.download=r.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);landGrid.trace(r.name)}catch(e){toast(e.message,'error')}},
    vaultdrop:id=>k.confirm_('Supprimer cet élément ?','Son contenu chiffré est effacé de la base. Gardez une copie si vous en avez encore besoin.','Supprimer',async()=>{await api('land-vault/'+id,{method:'DELETE'});m.data=null;toast('Élément supprimé');setTimeout(()=>page==='foncier-acces'&&k.draw())}),
    watchnow:()=>work(k,()=>send({action:'watch'}),'Contrôle terminé')})
  function ready(root,k){
    const f=root.querySelector('[data-vaultadd]');if(!f)return
    const keep=()=>{const e=f.elements;m.form={kind:e.kind.value,label:e.label.value,note:e.note.value,expires:e.expires.value,secret:e.secret?.value||''}}
    f.oninput=keep;f.elements.kind.onchange=()=>{keep();k.draw()}
    f.onsubmit=async e=>{
      e.preventDefault();keep();const v=m.form,file=f.elements.file?.files[0]
      if(v.kind!=='cle'&&!file)return void(f.querySelector('.g-error').textContent='Choisissez un fichier.')
      if(file?.size>m.data.max)return void(f.querySelector('.g-error').textContent='Fichier trop lourd : 2,9 Mo au maximum.')
      f.querySelector('button').disabled=true
      const content=file&&await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result.split(',')[1]);r.onerror=()=>no(r.error);r.readAsDataURL(file)})
      work(k,async()=>{await send({action:'add',kind:v.kind,label:v.label,note:v.note,...(v.expires?{expires:v.expires}:{}),...(file?{name:file.name,file:content}:{secret:v.secret})});m.form={kind:v.kind}},'Élément chiffré et rangé')
    }
  }
  globalThis.landSafe={view,actions,ready,reset(){m=fresh()}}
})()
