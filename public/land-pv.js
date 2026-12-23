// Procès-verbaux et signatures · rédaction guidée, convocations, signature tactile liée au contenu, impression.
;(()=>{
  const acts=landActs,{partiesOf,partiesText,PRESENCE,pvText,signText,clean,plain}=landSheets,{mount,none,register,tag,can,person,label,follow}=landPilot.kit
  const fresh=()=>({open:null,hint:null,edit:null,model:'',find:'',focus:null})
  let m=fresh(),owner=null
  const LINKS=[['parcelle','Parcelle','parcelles'],['dossier','Dossier','dossiers'],['rural','Dossier rural','ruraux'],['mission','Mission','missions'],['enquete','Enquête publique','enquetes']]
  const clock=()=>new Date().toTimeString().slice(0,5)
  const sha=async text=>{if(!globalThis.crypto?.subtle)throw Error('L’empreinte demande une connexion HTTPS.');return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))].map(n=>n.toString(16).padStart(2,'0')).join('')}
  const options=(list,on,empty='—')=>`<option value="">${empty}</option>`+list.map(([v,n])=>`<option value="${esc(v)}" ${String(v)===String(on??'')?'selected':''}>${esc(n)}</option>`).join('')
  const lotName=l=>[state.developments.find(d=>d.id===l.developmentId)?.name,'lot '+(l.number??l.name??l.id)].filter(Boolean).join(' · ')
  const tone={Brouillon:'mute','À signer':'warn',Clos:'ok',Annulé:'danger'}
  const same=(a,b)=>plain(a.nom)===plain(b.nom)&&plain(a.qualite)===plain(b.qualite)
  const signed=(ctx,pv)=>ctx.index('signatures','proces').get(pv.id)||[]

  function render(){
    if(owner!==sessionUser?.id){m=fresh();owner=sessionUser?.id}
    if(!can('proces'))return mount(none('Ces procès-verbaux ne sont pas accessibles à votre rôle.'))
    if(m.edit)return editor()
    const ctx=landGrid.ctx()
    if(m.open!==null){
      m.open=landGrid.resolve(m.open)
      let pv=ctx.rows('proces').find(p=>p.id===m.open)
      // Le numéro provisoire a été remplacé par celui du serveur.
      if(!pv&&m.open<0)pv=ctx.rows('proces').filter(p=>p.titre===m.hint?.titre&&p.date===m.hint?.date).at(-1)
      if(pv){m.open=pv.id;return pv.etat==='Brouillon'||!pv.etat?start(pv):view(ctx,pv)}
      m.open=null
    }
    list(ctx)
  }
  function list(ctx){
    const q=plain(m.find),rows=ctx.rows('proces').filter(p=>(!m.model||p.modele===m.model)&&(!q||plain([p.titre,p.lieu,p.terrain,p.parties].join(' ')).includes(q))).slice().reverse(),write=can('proces','write')
    const root=mount(`${write?`<section class="ls-panel"><header><h2>Rédiger un procès-verbal</h2></header><div class="pv-models">${Object.entries(acts.titles).map(([k])=>`<button type="button" class="btn" data-start="${esc(k)}">${icon('sign',16)} ${esc(k)}</button>`).join('')}</div></section>`:''}
      <div class="lpi-bar"><label>Rechercher<input type="search" data-find value="${esc(m.find)}" placeholder="Nom, lieu, terrain"></label><label>Modèle<select data-model>${options(Object.keys(acts.models).map(k=>[k,k]),m.model,'Tous')}</select></label>${register('proces','Registre')}${register('signatures','Signatures')}</div>
      <div data-list></div>
      <p class="ls-note">Le tracé au doigt ou au stylet est daté et lié au texte par une empreinte SHA-256. C’est une signature interne : elle n’est pas une signature électronique qualifiée. Aucune empreinte biométrique n’est relevée. Si un service exige l’original, faites signer l’exemplaire imprimé.</p>`,
    {start:k=>start(null,k),view:id=>{m.open=+id;render()}})
    const show=()=>{root.querySelector('[data-list]').innerHTML=rows.length?`<div class="lpi-list">${rows.slice(0,60).map(p=>{const people=partiesOf(p.parties),n=signed(ctx,p).length;return `<article class="ls-panel"><div><h2>${esc(p.titre)}</h2><p>${esc(p.modele)} · ${fmtDate(p.date)}</p><small>${esc([p.lieu,p.terrain].filter(Boolean).join(' · '))}</small></div><div>${tag(tone[p.etat]||'mute',p.etat||'Brouillon')}<small>${n} sur ${accord(people.filter(x=>['Présent','Représenté'].includes(x.presence)).length,'présent(s)')}</small></div><button type="button" class="btn" data-view="${p.id}">${p.etat==='À signer'?'Faire signer':'Ouvrir'}</button></article>`}).join('')}</div>`:none(m.find||m.model?'Aucun procès-verbal ne correspond.':'Aucun procès-verbal. Choisissez un modèle pour commencer.')}
    show()
    root.querySelector('[data-find]').oninput=e=>{m.find=e.target.value;clearTimeout(m.wait);m.wait=setTimeout(()=>{if(page==='foncier-pv'&&!m.edit&&m.open===null){render();const f=document.querySelector('[data-find]');f?.focus();f?.setSelectionRange(m.find.length,m.find.length)}},250)}
    root.querySelector('[data-model]').onchange=e=>{m.model=e.target.value;render()}
  }

  // --- Rédaction ---------------------------------------------------------------------------------------
  function start(pv,model=pv?.modele,preset={}){
    const who=acts.models[model].who
    m.edit=pv?{id:pv.id,modele:model,titre:pv.titre||'',date:pv.date||today(),heure:pv.heure||'',lieu:pv.lieu||'',terrain:pv.terrain||'',values:acts.readContent(model,pv.contenu),people:partiesOf(pv.parties),links:Object.fromEntries([...LINKS.map(l=>l[0]),'lot'].map(k=>[k,pv[k]||''])),remplace:pv.remplace||null}
      :{id:null,modele:model,titre:'',date:today(),heure:clock(),lieu:'',terrain:'',values:{},people:who.slice(0,2).map(qualite=>({nom:'',qualite,presence:'Convoqué'})),links:{},remplace:null,...preset}
    m.open=null;render()
    if(!pv)scrollTo(0,0)
  }
  function editor(){
    const d=m.edit,ctx=landGrid.ctx(),fields=acts.fields(d.modele),who=acts.models[d.modele].who
    const input=f=>{const v=d.values[f.label]||'',at=`data-v="${esc(f.label)}"`,name=esc(f.label)+(f.required?' *':'')
      return `<label class="${f.type==='long'?'wide':''}">${name}${f.type==='long'?`<textarea ${at} rows="3">${esc(v)}</textarea>`:f.type==='pick'?`<select ${at}>${options(f.options.map(o=>[o,o]),v)}</select>`:`<input ${at} type="${f.type==='date'?'date':'text'}" value="${esc(v)}">`}${f.hint?`<small>${esc(f.hint)}</small>`:''}</label>`}
    const links=LINKS.filter(([,,s])=>can(s)&&ctx.rows(s).length)
    const root=mount(`<div class="lpi-bar"><button type="button" class="btn" data-back>${icon('arrow',16)} Revenir à la liste</button><strong>${esc(acts.titles[d.modele])}</strong></div>
      <section class="ls-panel"><header><h2>Réunion</h2></header><div class="ls-fields"><label class="wide">Intitulé *<input data-f="titre" maxlength="200" value="${esc(d.titre)}"></label><label>Date *<input type="date" data-f="date" value="${esc(d.date)}"></label><label>Heure<input type="time" data-f="heure" value="${esc(d.heure)}"></label><label class="wide">Lieu<input data-f="lieu" maxlength="200" value="${esc(d.lieu)}"></label>
        ${links.map(([k,n,s])=>`<label>${n}<select data-l="${k}">${options(ctx.rows(s).slice().reverse().map(r=>[r.id,label(s,r)]),d.links[k])}</select></label>`).join('')}${d.modele==='Remise du lot'&&state.lots?.length?`<label>Lot<select data-l="lot">${options(state.lots.map(l=>[l.id,lotName(l)]),d.links.lot)}</select></label>`:''}
        <label class="wide">Terrain décrit dans le procès-verbal<input data-f="terrain" maxlength="240" value="${esc(d.terrain)}"></label></div>
        <div class="ls-exports"><button type="button" class="btn" data-fill>Reprendre les données des registres</button></div><p class="ls-note">Seuls les champs vides sont remplis. Relisez-les.</p></section>
      <section class="ls-panel"><header><h2>Personnes</h2><small>${d.people.length}</small></header><div class="pv-people">${d.people.map((p,i)=>`<fieldset><legend>Personne ${i+1}</legend><div class="ls-fields">
        <label>Nom et prénoms *<input data-p="${i}.nom" maxlength="120" value="${esc(p.nom)}"></label><label>Qualité *<input data-p="${i}.qualite" list="pv-who" maxlength="80" value="${esc(p.qualite)}"></label><label>Présence<select data-p="${i}.presence">${PRESENCE.map(o=>`<option ${o===(p.presence||'Convoqué')?'selected':''}>${o}</option>`).join('')}</select></label>
        ${p.presence==='Représenté'?`<label>Représentée par *<input data-p="${i}.represente" maxlength="120" value="${esc(p.represente||'')}"></label>`:''}<label>Convoquée le<input type="date" data-p="${i}.convoque" value="${esc(p.convoque||'')}"></label><label>Moyen<input data-p="${i}.moyen" list="pv-how" maxlength="60" value="${esc(p.moyen||'')}"></label><label>Observation<input data-p="${i}.observation" maxlength="200" value="${esc(p.observation||'')}"></label></div>
        <button type="button" class="btn" data-drop="${i}">Retirer cette personne</button></fieldset>`).join('')}</div><datalist id="pv-who">${who.map(w=>`<option value="${esc(w)}">`).join('')}</datalist><datalist id="pv-how"><option value="Lettre remise"><option value="Courriel"><option value="Téléphone"><option value="Message"><option value="Affichage"><option value="Crieur public"></datalist>
        <div class="ls-exports"><button type="button" class="btn" data-more>${icon('plus',16)} Ajouter une personne</button><button type="button" class="btn" data-call>${icon('print',16)} Imprimer les convocations</button></div></section>
      <section class="ls-panel"><header><h2>Constatations</h2></header><div class="ls-fields">${fields.map(input).join('')}</div></section>
      <p class="g-error" role="alert"></p><div class="g-actions pv-act">${d.id?'<button type="button" class="btn" data-remove>Supprimer le brouillon</button>':''}<button type="button" class="btn" data-keep>Enregistrer le brouillon</button><button type="button" class="btn primary" data-seal>Mettre à la signature</button></div>
      <p class="ls-note">La mise à la signature verrouille le texte. Pour le corriger ensuite, annulez puis créez une nouvelle version.</p>`,{
      back(){m.edit=null;render()},more(){d.people.push({nom:'',qualite:'',presence:'Convoqué'});render()},drop(i){d.people.splice(+i,1);render()},
      fill(){const got=acts.prefill(ctx,d.modele,{parcelle:+d.links.parcelle,rural:+d.links.rural,dossier:+d.links.dossier});let n=0
        for(const [k,v] of Object.entries(got.values))if(!d.values[k]){d.values[k]=v;n++}
        if(!d.terrain&&got.terrain){d.terrain=got.terrain.slice(0,240);n++}
        for(const p of got.people)if(!d.people.some(x=>same(x,p))){const free=d.people.findIndex(x=>!x.nom.trim()&&(!x.qualite||plain(x.qualite)===plain(p.qualite)));if(free>=0)d.people[free]=p;else d.people.push(p);n++}
        toast(n?accord(n,'champ(s) repris')+'. Relisez avant de faire signer.':'Aucune donnée à reprendre. Choisissez une fiche.');render()},
      call:()=>summons(d),keep:()=>store(false),seal:()=>store(true),
      remove(){const box=modal('Supprimer ce brouillon ?','<p>Le texte saisi sera perdu.</p><div class="g-actions"><button type="button" class="btn" data-no>Garder</button><button type="button" class="btn primary" data-yes>Supprimer</button></div>',420);box.querySelector('[data-no]').onclick=closeModal;box.querySelector('[data-yes]').onclick=async()=>{closeModal();const id=d.id;try{m.edit=null;landGrid.remove('proces',id)}catch(e){toast(e.message,'error')}follow()}}
    })
    if(d.error)root.querySelector('.g-error').textContent=d.error
    root.oninput=e=>{
      const t=e.target,x=t.dataset;d.error=''
      if(x.f)d[x.f]=t.value;else if(x.v)d.values[x.v]=t.value;else if(x.l)d.links[x.l]=t.value
      else if(x.p){const [i,k]=x.p.split('.');d.people[i][k]=t.value;if(k==='presence')render()}
      m.focus={key:Object.entries(x)[0],at:Date.now()}
    }
    // Un écran redessiné pendant la frappe rend le curseur au même champ.
    if(m.focus&&Date.now()-m.focus.at<2500&&document.activeElement===document.body){const [k,v]=m.focus.key,t=[...root.querySelectorAll('[data-'+k+']')].find(n=>n.dataset[k]===v);t?.focus({preventScroll:true});try{t?.setSelectionRange(t.value.length,t.value.length)}catch{}}
  }
  function cellsOf(d){
    const people=d.people.filter(p=>p.nom.trim()),raw={modele:d.modele,titre:d.titre.trim(),date:d.date,heure:d.heure,lieu:d.lieu.trim(),terrain:d.terrain.trim(),parties:partiesText(people),contenu:acts.writeContent(d.modele,d.values),remplace:d.remplace,...Object.fromEntries(Object.entries(d.links).map(([k,v])=>[k,v?+v:null]))}
    return {people,cells:clean('proces',Object.fromEntries(Object.entries(raw).filter(([,v])=>v!==''&&v!==null&&v!==undefined)))}
  }
  async function store(seal){
    const d=m.edit
    try{
      if(!d.titre.trim())throw Error('Donnez un intitulé.')
      if(!d.date)throw Error('Indiquez la date.')
      const {people,cells}=cellsOf(d)
      if(seal){
        const left=acts.gaps(d.modele,d.values);if(left.length)throw Error('À remplir : '+left.join(', ')+'.')
        if(!people.some(p=>['Présent','Représenté'].includes(p.presence)))throw Error('Indiquez au moins une personne présente ou représentée.')
        if(people.some(p=>!p.qualite.trim()))throw Error('Indiquez la qualité de chaque personne.')
        const alone=people.find(p=>p.presence==='Représenté'&&!p.represente?.trim());if(alone)throw Error('Indiquez qui représente '+alone.nom+'.')
        if(new Set(people.map(p=>plain(p.nom)+'/'+plain(p.qualite))).size<people.length)throw Error('Deux personnes portent le même nom et la même qualité.')
        cells.empreinte=await sha(pvText(cells));cells.etat='À signer'
      }else cells.etat='Brouillon'
      if(m.edit!==d)return
      if(d.id){const all=Object.fromEntries(['titre','date','heure','lieu','terrain','parties','contenu','remplace','lot',...LINKS.map(l=>l[0])].map(k=>[k,null]));landGrid.set('proces',d.id,{...all,...cells});m.open=d.id}
      else{landGrid.add('proces',[cells]);m.open=landGrid.ctx().rows('proces').at(-1).id}
      m.hint={titre:cells.titre,date:cells.date};m.edit=null
      if(!seal)m.open=null
      toast(seal?'Texte verrouillé. Faites signer chaque personne.':'Brouillon enregistré');follow();scrollTo(0,0)
    }catch(e){d.error=e.message;const out=document.querySelector('.lpi .g-error');if(out)out.textContent=e.message;toast(e.message,'error')}
  }

  // --- Convocations ------------------------------------------------------------------------------------
  const head=()=>{const a=state.agency[0];return `<header><strong>${esc(a.name)}</strong><br><small>${esc([a.address,a.phone].filter(Boolean).join(' · '))}</small></header>`}
  function summons(d){
    const people=d.people.filter(p=>p.nom.trim())
    if(!people.length||!d.date||!d.lieu.trim())return toast('Indiquez la date, le lieu et au moins une personne.','error')
    printSheet('Convocations · '+(d.titre||d.modele),people.map((p,i)=>`<section style="${i?'break-before:page':''}">${head()}<p style="text-align:right">Le ${fmtDate(today())}</p><p><strong>${esc(p.nom)}</strong><br>${esc(p.qualite)}</p><h1>Convocation</h1><p><strong>Objet : ${esc(d.titre||d.modele)}</strong></p><p>Madame, Monsieur,</p><p>Vous êtes convoqué(e) à la réunion suivante, en qualité de ${esc(p.qualite||'personne intéressée')} :</p><p>Date : <strong>${fmtDate(d.date)}${d.heure?' à '+esc(d.heure):''}</strong><br>Lieu : <strong>${esc(d.lieu)}</strong>${d.terrain?`<br>Terrain : ${esc(d.terrain)}`:''}</p><p>Munissez-vous d’une pièce d’identité et des documents utiles. En cas d’empêchement, vous pouvez vous faire représenter par une personne munie d’une procuration.</p><p style="margin-top:30px">Signature du convoquant :</p><p style="margin-top:50px;border-top:1px dashed #667;padding-top:10px">Reçu le ____ / ____ / ________ &nbsp; Nom et signature :</p></section>`).join(''))
  }

  // --- Signature et suivi ----------------------------------------------------------------------------------
  const body=pv=>{const v=acts.readContent(pv.modele,pv.contenu);return `<dl class="pv-text">${acts.fields(pv.modele).filter(f=>v[f.label]).map(f=>`<div><dt>${esc(f.label)}</dt><dd>${esc(f.type==='date'?fmtDate(v[f.label]):v[f.label])}</dd></div>`).join('')}</dl>`}
  async function verify(ctx,pv){
    const content=await sha(pvText(pv))===pv.empreinte,list=[]
    for(const s of signed(ctx,pv))list.push({s,ok:content&&s.empreinte===pv.empreinte&&await sha(signText(s))===s.sceau})
    return {content,list}
  }
  function view(ctx,pv){
    const people=partiesOf(pv.parties),done=signed(ctx,pv),write=can('signatures','write')&&can('proces','write'),open=pv.etat==='À signer',find=p=>done.find(s=>same(s,p))
    const left=people.filter(p=>['Présent','Représenté'].includes(p.presence)&&!find(p)),next=ctx.rows('proces').find(p=>p.remplace===pv.id),old=ctx.rows('proces').find(p=>p.id===pv.remplace)
    const root=mount(`<div class="lpi-bar"><button type="button" class="btn" data-back>${icon('arrow',16)} Revenir à la liste</button>${tag(tone[pv.etat],pv.etat)}<span data-check role="status">${tag('mute','Contrôle de l’empreinte…')}</span></div>
      <section class="ls-panel"><header><h2>${esc(pv.titre)}</h2></header><p>${esc(acts.titles[pv.modele])} · ${fmtDate(pv.date)}${pv.heure?' à '+esc(pv.heure):''}${pv.lieu?' · '+esc(pv.lieu):''}</p>${pv.terrain?`<p>${esc(pv.terrain)}</p>`:''}${pv.motif?`<p class="ls-warn">Annulé : ${esc(pv.motif)}</p>`:''}
        ${old?`<p>Remplace <button type="button" class="ph-link" data-other="${old.id}">${esc(old.titre)}</button>.</p>`:''}${next?`<p>Remplacé par <button type="button" class="ph-link" data-other="${next.id}">${esc(next.titre)}</button>.</p>`:''}${body(pv)}</section>
      <section class="ls-panel"><header><h2>Signatures</h2><small>${left.length?accord(left.length,'signature(s) à recueillir'):'Toutes recueillies'}</small></header><div class="pv-signs">${people.map((p,i)=>{const s=find(p);return `<article><div><strong>${esc(p.nom)}</strong><small>${esc([p.qualite,p.presence||'Convoqué',p.represente&&'par '+p.represente,p.convoque&&'convoqué(e) le '+fmtDate(p.convoque),p.observation].filter(Boolean).join(' · '))}</small></div>${s?s.action==='Refus de signer'?`<p>${tag('danger','Refus de signer')} ${esc(s.motif)} · ${fmtDate(s.date)} à ${esc(s.heure)}</p>`:`<div class="pv-ink">${acts.drawing(s.trace)}<small>Signé le ${fmtDate(s.date)} à ${esc(s.heure)}</small></div>`:open&&write&&p.presence!=='Absent'?`<button type="button" class="btn primary" data-sign="${i}">${icon('sign',16)} Faire signer</button>`:tag('mute',p.presence==='Absent'?'Absent':'Sans signature')}</article>`}).join('')}</div></section>
      <div class="ls-exports"><button type="button" class="btn" data-print>${icon('print',16)} Imprimer</button>${open&&write&&!left.length&&done.length?'<button type="button" class="btn primary" data-close>Clore le procès-verbal</button>':''}${open&&write?'<button type="button" class="btn" data-cancel>Annuler ce procès-verbal</button>':''}${write&&['Annulé','Clos'].includes(pv.etat)&&!next?'<button type="button" class="btn" data-again>Créer une nouvelle version</button>':''}</div>
      <p class="ls-note">Signature interne liée au texte, non qualifiée. Empreinte SHA-256 du contenu : <code>${esc(pv.empreinte||'')}</code>. L’heure est celle de l’appareil ; l’heure de réception est inscrite au journal du serveur.</p>`,{
      back(){m.open=null;render()},other(id){m.open=+id;render()},sign:i=>pad(pv,people[+i]),print:()=>printPv(pv),
      close(){landGrid.set('proces',pv.id,{etat:'Clos'});toast('Procès-verbal clos');follow()},cancel:()=>cancel(pv),
      again(){start(pv);Object.assign(m.edit,{id:null,remplace:pv.id,people:partiesOf(pv.parties)});render()}
    })
    verify(ctx,pv).then(v=>{const out=root.querySelector('[data-check]');if(out)out.innerHTML=v.content&&v.list.every(x=>x.ok)?tag('ok','Texte et signatures intacts'):tag('danger','Texte ou signature modifié')}).catch(e=>{const out=root.querySelector('[data-check]');if(out)out.innerHTML=tag('warn',e.message)})
  }
  function cancel(pv){
    const box=modal('Annuler ce procès-verbal',`<form class="ls-fields"><label class="wide">Motif *<input data-why required maxlength="200"></label><p class="ls-note wide">Le texte et les signatures restent conservés.</p><div class="g-actions wide"><button class="btn primary">Annuler le procès-verbal</button></div></form>`,480)
    box.querySelector('form').onsubmit=e=>{e.preventDefault();const why=box.querySelector('[data-why]').value.trim();if(!why)return;landGrid.set('proces',pv.id,{etat:'Annulé',motif:why});closeModal();toast('Procès-verbal annulé');follow()}
  }
  function pad(pv,p){
    const signer=p.presence==='Représenté'&&p.represente?p.represente+', pour '+p.nom:p.nom
    const box=modal('Signature · '+p.nom,`<form class="pv-pad"><p><strong>${esc(signer)}</strong> · ${esc(p.qualite)}</p><details><summary>Relire le procès-verbal</summary>${body(pv)}</details>
      <label class="lx-check"><input type="checkbox" data-read> Le texte a été lu ou expliqué à cette personne</label>
      <canvas width="1000" height="334" tabindex="0" aria-label="Zone de signature, à tracer au doigt, au stylet ou à la souris"></canvas><div class="ls-exports"><button type="button" class="btn" data-clear>Effacer</button></div>
      <details data-no><summary>La personne refuse de signer</summary><label>Motif du refus<input data-why maxlength="200"></label><div class="ls-exports"><button type="button" class="btn" data-refuse>Noter le refus</button></div></details>
      <p class="ls-note">Signature interne, non qualifiée. Seul le dessin est gardé, sans mesure de vitesse ni de pression.</p><p class="g-error" role="alert"></p><div class="g-actions"><button class="btn primary">Valider la signature</button></div></form>`,680)
    const form=box.querySelector('form'),cv=form.querySelector('canvas'),x=cv.getContext('2d'),error=form.querySelector('.g-error'),strokes=[];let now=null,busy=false
    const draw=()=>{x.clearRect(0,0,1000,334);x.strokeStyle='#9aa9b5';x.lineWidth=2;x.beginPath();x.moveTo(60,270);x.lineTo(940,270);x.stroke();x.strokeStyle='#12263f';x.lineWidth=6;x.lineCap=x.lineJoin='round';for(const s of strokes){x.beginPath();s.forEach((q,i)=>i?x.lineTo(...q):x.moveTo(...q));if(s.length<2)x.lineTo(s[0][0]+1,s[0][1]);x.stroke()}}
    const at=e=>{const r=cv.getBoundingClientRect();return [(e.clientX-r.left)/r.width*1000,(e.clientY-r.top)/r.height*334]}
    cv.onpointerdown=e=>{if(now)return;e.preventDefault();cv.setPointerCapture(e.pointerId);now=[at(e)];strokes.push(now);draw()}
    cv.onpointermove=e=>{if(!now)return;for(const q of e.getCoalescedEvents?.()||[e])now.push(at(q));draw()}
    cv.onpointerup=cv.onpointercancel=()=>{now=null}
    form.querySelector('[data-read]').onchange=()=>{error.textContent=''};form.querySelector('[data-clear]').onclick=()=>{strokes.length=0;draw()};draw()
    const save=async more=>{
      if(busy)return;busy=true;error.textContent=''
      try{
        if(!form.querySelector('[data-read]').checked)throw Error('Confirmez que le texte a été lu ou expliqué.')
        const row=landGrid.ctx().rows('proces').find(q=>q.id===landGrid.resolve(pv.id))
        if(!row||row.etat!=='À signer'||await sha(pvText(row))!==row.empreinte)throw Error('Ce procès-verbal n’est plus ouvert à la signature.')
        const cells={proces:row.id,nom:p.nom,qualite:p.qualite,date:today(),heure:clock(),empreinte:row.empreinte,...more};cells.sceau=await sha(signText(cells))
        landGrid.add('signatures',[clean('signatures',cells)]);closeModal();toast(more.trace?'Signature recueillie':'Refus noté');follow()
      }catch(e){error.textContent=e.message}finally{busy=false}
    }
    form.onsubmit=e=>{e.preventDefault();if(acts.inked(strokes)<120){error.textContent='Tracez la signature dans le cadre.';return}let trace;try{trace=acts.pack(strokes)}catch(err){error.textContent=err.message;return}save({action:'Signé',trace})}
    form.querySelector('[data-refuse]').onclick=()=>{const motif=form.querySelector('[data-why]').value.trim();if(!motif){error.textContent='Indiquez le motif du refus.';return}save({action:'Refus de signer',motif})}
  }
  async function printPv(pv){
    const ctx=landGrid.ctx(),people=partiesOf(pv.parties),values=acts.readContent(pv.modele,pv.contenu);let v
    try{v=await verify(ctx,pv)}catch(e){return toast(e.message,'error')}
    const cell='border:1px solid #9aa9b5;padding:6px;vertical-align:top'
    printSheet(pv.titre,`${head()}<h1>${esc(acts.titles[pv.modele])}</h1><h2>${esc(pv.titre)}</h2>${pv.etat==='Annulé'?`<p><strong>ANNULÉ : ${esc(pv.motif)}</strong></p>`:pv.etat==='À signer'?'<p><strong>Signatures en cours</strong></p>':''}
      <p>Le ${fmtDate(pv.date)}${pv.heure?' à '+esc(pv.heure):''}${pv.lieu?', à '+esc(pv.lieu):''}, il a été dressé le présent document${pv.terrain?' concernant le terrain suivant : <strong>'+esc(pv.terrain)+'</strong>':''}.</p>
      ${acts.fields(pv.modele).filter(f=>values[f.label]).map(f=>`<h3>${esc(f.label)}</h3><p style="white-space:pre-line">${esc(f.type==='date'?fmtDate(values[f.label]):values[f.label])}</p>`).join('')}
      <h2>Personnes et signatures</h2><table><thead><tr><th>Nom et qualité</th><th>Convocation et présence</th><th>Signature</th></tr></thead><tbody>${people.map(p=>{const hit=v.list.find(q=>same(q.s,p)),s=hit?.s;return `<tr style="break-inside:avoid"><td style="${cell}"><strong>${esc(p.nom)}</strong><br>${esc(p.qualite)}</td><td style="${cell}">${esc([p.convoque&&'Convoqué(e) le '+fmtDate(p.convoque),p.moyen,p.presence,p.represente&&'par '+p.represente,p.observation].filter(Boolean).join(', '))}</td><td style="${cell};min-width:60mm;height:22mm">${s?s.action==='Refus de signer'?'Refus de signer : '+esc(s.motif):acts.drawing(s.trace):''}${s?`<br><small>${fmtDate(s.date)} à ${esc(s.heure)}${hit.ok?'':' · EMPREINTE INCORRECTE'}</small>`:''}</td></tr>`}).join('')}</tbody></table>
      <p style="font-size:8pt">${v.content?'Contenu conforme à son empreinte':'CONTENU DIFFÉRENT DE SON EMPREINTE'} SHA-256 : ${esc(pv.empreinte||'')}<br>Signatures tracées sur écran et liées à ce contenu. Elles ne sont pas des signatures électroniques qualifiées.</p>`)
  }
  // --- Photos réduites partagées dans l’agence -------------------------------------------------------------
  // Le redessin retire les données cachées du fichier (position, appareil).
  async function shrink(file){
    if(!/^image\//.test(file.type))throw Error('Choisissez une image.')
    const img=new Image(),url=URL.createObjectURL(file)
    try{
      img.src=url;try{await img.decode()}catch{throw Error('Image illisible.')}
      for(const [side,q] of [[1280,.72],[1100,.6],[900,.5],[700,.45]]){
        const k=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k))
        const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height)
        const text=c.toDataURL('image/jpeg',q).split(',')[1];if(text.length<=780000)return text
      }
      throw Error('Photo trop lourde.')
    }finally{URL.revokeObjectURL(url)}
  }
  async function send(file){
    if(!navigator.onLine)throw Error('Connexion nécessaire pour joindre une photo.')
    return (await api('land-photos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:await shrink(file)})})).sha
  }
  const picture=(sha,alt)=>/^[a-f0-9]{64}$/.test(sha||'')?`<a class="pv-photo" href="/api/land-photos/${sha}" target="_blank" rel="noopener"><img src="/api/land-photos/${sha}" alt="${esc(alt||'Photo jointe')}" loading="lazy"></a>`:''
  // La ligne qui cite la photo peut arriver au serveur juste après l’affichage : on redemande l’image quelques fois.
  document.addEventListener('error',e=>{const i=e.target;if(!i.matches?.('.pv-photo img'))return;const n=+(i.dataset.tries||0)+1;if(n>4){i.replaceWith(Object.assign(document.createElement('small'),{textContent:'Photo non disponible'}));return}i.dataset.tries=n;setTimeout(()=>{if(i.isConnected)i.src=i.src.split('?')[0]+'?essai='+n},500*n)},true)
  landPilot.add({'foncier-pv':render})
  // Ouvre un modèle prérempli depuis un autre écran.
  globalThis.landPv={photo:{send,picture},start(model,links={},more={}){go('foncier-pv');start(null,model,{links,...more})},open(id){m.edit=null;m.open=id;go('foncier-pv')},reset(){m=fresh()},busy:()=>!!m.edit}
})()
