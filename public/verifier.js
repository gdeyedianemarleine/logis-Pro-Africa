// Page publique ouverte par le QR d’un document. Aucun nom de client, aucun montant.
;(()=>{
  const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),date=d=>new Date(d.length>10?d:d+'T12:00:00').toLocaleDateString('fr-FR')
  let print=null,turn=0
  async function check(code){
    const mine=++turn,box=$('result');$('compare').hidden=true;$('match').textContent='';print=null
    if(!/^\d{1,15}\.[a-f0-9]{32}$/.test(code)){box.innerHTML=code?'<p class="verdict bad">Code incomplet</p><p>Scannez de nouveau le QR ou recopiez tous les caractères.</p>':'<h1>Ce document vient-il bien du cabinet ?</h1><p>Scannez le QR imprimé sur le document, ou saisissez son code.</p>';return}
    box.innerHTML='<p>Vérification…</p>'
    try{
      const r=await fetch('/api/verify-document/'+code,{credentials:'omit',cache:'no-store'}),d=await r.json()
      if(mine!==turn)return
      if(r.status===404){box.innerHTML='<p class="verdict bad">Document inconnu</p><p>Aucun document ne correspond à ce code. Contactez le cabinet avant tout paiement.</p>';return}
      if(!r.ok)throw Error(d.error)
      const gone=d.etat==='Révoqué'
      box.innerHTML=`<p class="verdict ${gone?'bad':'ok'}">${gone?'Document révoqué':'Émis par '+esc(d.cabinet)}</p>${gone?`<p>Motif : ${esc(d.motif)}</p>`:''}${d.evolution?'<p class="warn"><strong>Le dossier a été modifié depuis l’émission.</strong> Demandez au cabinet s’il existe une version plus récente.</p>':''}
        <dl>${[['Document',d.document],['Référence',d.reference],['Nature',d.nature],['Commune',d.commune],['Superficie',d.superficie&&Number(d.superficie).toLocaleString('fr-FR')+' m²'],['Montant',d.montant&&Number(d.montant).toLocaleString('fr-FR')+' FCFA'],['Mode',d.mode],['Date du document',d.date&&date(d.date)],['Auteur',d.auteur],['QR créé le',date(d.emis)]].filter(x=>x[1]).map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        <p class="soft">Comparez ces lignes avec le papier : un vrai QR peut être recopié sur un faux document. Cette page confirme l’émission par le cabinet, pas la validité d’un titre auprès de l’administration.</p>`
      print=d.empreinte;$('compare').hidden=!print
    }catch(e){if(mine===turn)box.innerHTML=`<p class="verdict warn">Vérification impossible</p><p>${esc(e.message&&!/fetch/i.test(e.message)?e.message:'Connexion interrompue. Réessayez.')}</p>`}
  }
  $('file').onchange=async e=>{
    const f=e.target.files[0],out=$('match');if(!f||!print)return
    if(f.size>100*1024*1024){out.className='warn';out.textContent='Fichier trop lourd pour être comparé ici.';return}
    const sum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('')
    out.className=sum===print?'ok':'bad';out.textContent=sum===print?'Fichier identique à celui enregistré par le cabinet.':'Fichier différent de celui enregistré par le cabinet.'
  }
  $('manual').onsubmit=e=>{e.preventDefault();check(e.target.elements.code.value.trim().toLowerCase().replace(/\s/g,''))}
  const start=()=>check(location.hash.slice(1));addEventListener('hashchange',start);start()
})()
