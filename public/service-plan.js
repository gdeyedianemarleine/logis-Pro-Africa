// Fourchettes commerciales de l’agence. Le tarif final est fixé par la plateforme.
;(()=>{
  const plans=Object.freeze({
    rental:{title:'Gestion locative',min:150000,max:250000,features:'Logements, baux, loyers et reversements'},
    land:{title:'Gestion foncière',min:150000,max:350000,features:'Terrains, lotissements, réservations et ventes'},
    both:{title:'Locatif et foncier',min:250000,max:500000,features:'Les deux tableaux de bord et un fichier clients commun'}
  })
  const find=key=>typeof key==='string'&&Object.hasOwn(plans,key)?plans[key]:null
  const range=k=>find(k).min.toLocaleString('fr-FR')+' à '+find(k).max.toLocaleString('fr-FR')+' FCFA'
  globalThis.servicePlans={plans,find,range}
  if(typeof window==='undefined')return
  window.chooseAgencyService=()=>new Promise(resolve=>{
    const box=document.createElement('dialog')
    box.style.cssText='width:min(94vw,540px);max-height:92dvh;border:0;border-radius:18px;background:var(--panel,#fff);color:inherit;padding:22px;overflow:auto'
    box.innerHTML='<form class="stack"><h2>Quel service souhaitez-vous installer ?</h2><p>Ce choix s’applique à toute votre agence. La plateforme confirme le tarif avant activation.</p>'+
      Object.entries(plans).map(([k,p])=>'<label style="display:flex;gap:12px;align-items:center;padding:14px;border:1px solid #94a3b8;border-radius:12px;cursor:pointer"><input type="radio" required name="service" style="width:20px;height:20px;flex:none" value="'+k+'"><span><strong>'+p.title+'</strong><br>'+p.features+'<br><b>'+range(k)+'</b></span></label>').join('')+
      '<p role="alert"></p><button class="btn primary">Configurer mon espace</button><button class="btn" type="button">Se déconnecter</button></form>'
    document.body.append(box)
    box.oncancel=e=>e.preventDefault()
    box.querySelector('[type=button]').onclick=()=>signOut()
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
