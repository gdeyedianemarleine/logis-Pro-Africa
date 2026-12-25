// Page publique ouverte par le QR d’un document. Aucun nom de client, aucun montant.
;(()=>{
  const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),date=d=>new Date(d.length>10?d:d+'T12:00:00').toLocaleDateString('fr-FR')
  let print=null,turn=0
  const raw=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
  // Contrôle fait dans ce navigateur : la signature lue sur le papier doit couvrir les données affichées.
  async function genuine(d,sig){
    try{const k=await crypto.subtle.importKey('spki',raw(d.cle),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);return await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},k,raw(sig),new TextEncoder().encode(d.message))}catch{return null}
  }
  async function check(code){
    const mine=++turn,box=$('result');$('compare').hidden=true;$('match').textContent='';print=null
    const sig=/~([A-Za-z0-9_-]{86})$/.exec(code)?.[1];code=code.replace(/~.*$/,'').toLowerCase()
    if(!/^\d{1,15}\.[a-f0-9]{32}$/.test(code)){box.innerHTML=code?'<p class="verdict bad">Code incomplet</p><p>Scannez de nouveau le QR ou recopiez tous les caractères.</p>':'<h1>Ce document vient-il bien de l’agence ?</h1><p>Scannez le QR imprimé sur le document, ou saisissez son code.</p>';return}
    box.innerHTML='<p>Vérification…</p>'
    try{
      const r=await fetch('/api/verify-document/'+code,{credentials:'omit',cache:'no-store'}),d=await r.json()
      if(mine!==turn)return
      if(r.status===404){box.innerHTML='<p class="verdict bad">Document inconnu</p><p>Aucun document ne correspond à ce code. Contactez l’agence avant tout paiement.</p>';return}
      if(!r.ok)throw Error(d.error)
      const gone=d.etat==='Révoqué',ok=sig?d.cle?await genuine(d,sig):false:null
      if(mine!==turn)return
      if(ok===false||d.signature==='invalide'){box.innerHTML='<p class="verdict bad">Données modifiées</p><p>La signature de ce QR ne correspond pas aux données enregistrées. Contactez l’agence avant tout paiement.</p>';return}
      // Seules les données signées sont montrées.
      if(ok){const m=JSON.parse(d.message);if(m[0]!==code)throw Error('Code incohérent.');Object.assign(d,JSON.parse(m[2]))}
      box.innerHTML=`<p class="verdict ${gone?'bad':'ok'}">${gone?'Document révoqué':'Émis par '+esc(d.cabinet)}</p>${gone?`<p>Motif : ${esc(d.motif)}</p>`:''}${d.evolution?'<p class="warn"><strong>Le dossier a été modifié depuis l’émission.</strong> Demandez à l’agence s’il existe une version plus récente.</p>':''}
        <dl>${[['Document',d.document],['Référence',d.reference],['Nature',d.nature],['Commune',d.commune],['Superficie',d.superficie&&Number(d.superficie).toLocaleString('fr-FR')+' m²'],['Montant',d.montant&&Number(d.montant).toLocaleString('fr-FR')+' FCFA'],['Mode',d.mode],['Période',d.periode],['Date du document',d.date&&date(d.date)],['Auteur',d.auteur],['QR créé le',date(d.emis)],['Daté par',d.horodatage&&d.horodatage.autorite+', le '+new Date(d.horodatage.date).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'medium',timeZone:'UTC'})+' (UTC)']].filter(x=>x[1]).map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${ok?'<p class="ok">Signature numérique du cabinet vérifiée par votre navigateur.</p>':''}${/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(d.apercu||'')?`<figure><img src="${d.apercu}" alt="Aperçu du document choisi par le cabinet" style="max-width:100%"><figcaption class="soft">Aperçu publié par le cabinet, pour comparaison.</figcaption></figure>`:''}
        <p class="soft">Comparez ces lignes avec le papier : un vrai QR peut être recopié sur un faux document. Cette page confirme l’émission par l’agence, pas la validité d’un titre auprès de l’administration ni la signature des parties.</p>`
      print=d.empreinte;$('compare').hidden=!print
    }catch(e){if(mine===turn)box.innerHTML=`<p class="verdict warn">Vérification impossible</p><p>${esc(e.message&&!/fetch/i.test(e.message)?e.message:'Connexion interrompue. Réessayez.')}</p>`}
  }
  $('file').onchange=async e=>{
    const f=e.target.files[0],out=$('match');if(!f||!print)return
    if(f.size>100*1024*1024){out.className='warn';out.textContent='Fichier trop lourd pour être comparé ici.';return}
    const sum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await f.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('')
    out.className=sum===print?'ok':'bad';out.textContent=sum===print?'Fichier identique à celui enregistré par l’agence.':'Fichier différent de celui enregistré par l’agence.'
  }
  $('manual').onsubmit=e=>{e.preventDefault();check(e.target.elements.code.value.replace(/\s/g,''))}
  const start=()=>check(location.hash.slice(1));addEventListener('hashchange',start);start()
})()
