// Désinscription · un geste de la personne est toujours demandé, car certains logiciels ouvrent les liens tout seuls.
;(()=>{
  const main=document.getElementById('main'),token=location.hash.slice(1),show=(title,text,button)=>{
    main.innerHTML='<section><h1></h1><p role="status"></p></section>';main.querySelector('h1').textContent=title;main.querySelector('p').textContent=text
    if(button){const b=document.createElement('button');b.textContent=button;b.onclick=()=>{b.disabled=true;call(true)};main.firstElementChild.append(b)}
  }
  async function call(confirm=false){
    try{
      const r=await fetch('/api/unsubscribe',{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,confirm})}),d=await r.json().catch(()=>({}))
      if(!r.ok)return show('Lien indisponible',d.error||'Réessayez plus tard.')
      if(d.cabinet)document.getElementById('title').textContent=d.cabinet
      d.fait?show('C’est fait','Vous ne recevrez plus '+d.objet+'.'):show('Ne plus recevoir de messages','Vous ne recevrez plus '+d.objet+'. Vous pourrez changer d’avis auprès du cabinet.','Me désinscrire')
    }catch{show('Connexion interrompue','Vérifiez votre réseau.','Réessayer')}
  }
  call()
})()
