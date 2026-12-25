// Fourchettes commerciales de l’agence. Le tarif final est fixé par la plateforme.
;(()=>{
  const plans=Object.freeze({
    rental:{title:'Gestion locative',min:150000,max:250000,features:'Logements, baux, loyers et reversements'},
    land:{title:'Gestion foncière',min:150000,max:350000,features:'Terrains, lotissements, réservations et ventes'}
  })
  // Ancienne formule, conservée pour les contrats déjà signés jusqu’au choix d’un domaine.
  const former=Object.freeze({both:{title:'Locatif et foncier · ancienne formule',min:250000,max:500000,features:'Domaine unique à choisir'}})
  const known={...plans,...former}
  const find=key=>typeof key==='string'&&Object.hasOwn(known,key)?known[key]:null
  const open=key=>typeof key==='string'&&Object.hasOwn(plans,key)
  // Données et routes propres à un seul domaine. Clients, biens, mandats, visites, prospects et dépenses restent communs.
  const only={
    rental:['leases','payments','inspections','quotes','deposits','settlements','returns','reconciliations','payouts','tickets','cashboxes','recoveries','rentals','stays','stayRates','taxRules','buildings','unitPlaces','rentRevisions','meters','meterReadings','insurances','claims','procedures','procedureSteps','procedurePapers'],
    land:['lots','developments','landRows','land-rows','land-drafts','geo560','geo-vault','stock-at']
  }
  const foreign=(service,kind)=>service==='rental'?only.land.includes(kind):service==='land'&&only.rental.includes(kind)
  const range=k=>find(k).min.toLocaleString('fr-FR')+' à '+find(k).max.toLocaleString('fr-FR')+' FCFA'
  globalThis.servicePlans={plans,find,range,open,only,foreign}
  if(typeof window==='undefined')return
  window.chooseAgencyService=()=>new Promise(resolve=>{
    const box=document.createElement('dialog')
    box.style.cssText='width:min(94vw,540px);max-height:92dvh;border:0;border-radius:18px;background:var(--panel,#fff);color:inherit;padding:22px;overflow:auto'
    box.innerHTML='<form class="stack"><h2>Quel est le domaine de votre agence ?</h2><p>'+(state?.service==='both'?'Une agence travaille désormais dans un seul domaine. Les données de l’autre domaine sont conservées, mais ne seront plus affichées. La plateforme peut modifier ce choix.':'Votre agence n’aura que les fonctions de ce domaine. La plateforme confirme le tarif avant activation.')+'</p>'+
      Object.entries(plans).map(([k,p])=>'<label style="display:flex;gap:12px;align-items:center;padding:14px;border:1px solid #94a3b8;border-radius:12px;cursor:pointer"><input type="radio" required name="service" style="width:20px;height:20px;flex:none" value="'+k+'"><span><strong>'+p.title+'</strong><br>'+p.features+'<br><b>'+range(k)+'</b></span></label>').join('')+
      '<p role="alert"></p><button class="btn primary">Configurer mon espace</button>'+(state?.service==='both'?'<button class="btn" type="button" data-later>Choisir plus tard</button>':'')+'<button class="btn" type="button" data-out>Se déconnecter</button></form>'
    document.body.append(box)
    box.oncancel=e=>e.preventDefault()
    box.querySelector('[data-out]').onclick=()=>signOut()
    const later=box.querySelector('[data-later]')
    if(later)later.onclick=()=>{box.close();box.remove();resolve()}
    box.querySelector('form').onsubmit=async e=>{
      e.preventDefault()
      const submit=box.querySelector('.primary')
      submit.disabled=true
      try{
        const service=new FormData(e.target).get('service')
        await api('agency-service',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({service})})
        await reloadService()
      }catch(err){
        if(err.status===409){location.reload();return}
        box.querySelector('[role=alert]').textContent=err.message
        submit.disabled=false
      }
    }
    async function reloadService(){
      state=await api('state?photos=0')
      cacheCurrentState()
      render()
      box.close()
      box.remove()
      resolve()
    }
    box.showModal()
  })
})()
