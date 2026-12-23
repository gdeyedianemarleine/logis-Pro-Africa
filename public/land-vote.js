// Vote en ligne d’une assemblée (214) · préparation, suivi, clôture et résultat.
;(()=>{
  const {tag}=landPilot.kit,{post,ask,when,download,csv}=officeKit,nf=n=>Number(n).toLocaleString('fr-FR')
  const send=body=>post('votes-en-ligne',body),url=(site,t)=>(site||location.origin)+'/vote.html#'+t
  async function show(meeting){
    let v;try{v=await api('votes-en-ligne')}catch(e){return toast(e.message,'error')}
    const list=v.scrutins.filter(b=>b.meeting===meeting)
    const root=modal('Vote en ligne',`<div class="stack">${list.map(b=>{
      const done=b.tickets.filter(t=>t.voted).length,all=done===b.tickets.length
      return `<section class="ls-panel"><header><h2>Vote du ${fmtDate(b.created.slice(0,10))}</h2>${tag(b.state==='clos'?'ok':b.state==='ouvert'?'info':'mute',b.state==='ouvert'&&b.ended?'À clôturer':b.state[0].toUpperCase()+b.state.slice(1))}</header><p>${accord(done,'votant(s)')} sur ${b.tickets.length} · ${b.state==='ouvert'?'fin le '+when(b.closes):b.closed?'clos le '+when(b.closed):''}</p>${b.reason?`<p>${esc(b.reason)}</p>`:''}
        ${b.state==='clos'?`<div class="ls-scroll"><table><thead><tr><th>Résolution</th><th>Pour</th><th>Contre</th><th>Abstention</th></tr></thead><tbody>${b.questions.map((q,i)=>`<tr><td>${esc(q.resolution)}</td><td>${nf(b.result.totals[i].Pour)}</td><td>${nf(b.result.totals[i].Contre)}</td><td>${nf(b.result.totals[i].Abstention)}</td></tr>`).join('')}</tbody></table></div><p class="${b.sound?'':'ls-warn'}">${b.sound?'Décompte recalculé et exact.':'La suite des votes est altérée.'}</p>`:''}
        <details><summary>Voir les copropriétaires</summary>${b.tickets.map(t=>`<div class="ld-row"><b>${esc(t.name)}</b><small>Lot ${esc(t.lots)} · ${nf(t.weight)} tantièmes${t.choices?'<br>'+esc(t.choices.join(', ')):''}</small>${t.voted?tag('ok','A voté'):tag(t.blocked?'danger':'mute',t.blocked?'Bloqué':t.seen?'Lien ouvert':'En attente')}${b.state==='ouvert'&&!b.ended&&!t.voted?`<button type="button" class="btn" data-renew="${t.id}">Remplacer le lien</button>`:''}</div>`).join('')}</details>
        <div class="ls-exports">${b.state==='ouvert'?`${b.ended||all?`<button type="button" class="btn primary" data-close="${b.id}">Clôturer et établir le résultat</button>`:''}<button type="button" class="btn" data-stop="${b.id}">Annuler ce vote</button>`:''}${b.state==='clos'?`<button type="button" class="btn" data-print="${b.id}">Imprimer le résultat</button>`:''}</div></section>`}).join('')||'<p>Aucun vote en ligne pour cette assemblée.</p>'}<button type="button" class="btn primary" data-new>Ouvrir un vote</button></div>`,720)
    root.onclick=async e=>{
      const b=e.target.closest('button');if(!b)return;const d=b.dataset
      try{
        if('new' in d)return await prepare(meeting)
        if(d.renew){b.disabled=true;return links(meeting,await send({action:'renew',ticket:+d.renew}))}
        if(d.close){b.disabled=true;await send({action:'close',id:+d.close});toast('Résultat inscrit dans les résolutions');return show(meeting)}
        if(d.stop)return ask('Annuler ce vote ?','<label class="wide">Motif, visible par les copropriétaires<input name="reason" required minlength="5" maxlength="300"></label>','Annuler le vote',async f=>{await send({action:'cancel',id:+d.stop,reason:f.reason.value});show(meeting)})
        if(d.print)return paper(list.find(x=>x.id===+d.print))
      }catch(err){b.disabled=false;toast(err.message,'error')}
    }
  }
  async function prepare(meeting){
    const p=await send({action:'prepare',meeting}),free=p.questions.filter(q=>!q.done&&q.majorite)
    if(!free.length)return toast('Ajoutez d’abord une résolution avec sa majorité, sans résultat.','error')
    const end=new Date(Date.now()+7*864e5),local=new Date(end-end.getTimezoneOffset()*60000).toISOString().slice(0,16)
    ask('Ouvrir un vote en ligne',`<fieldset class="wide lx-picks"><legend>Résolutions soumises au vote</legend>${free.map(q=>`<label><input type="checkbox" name="q" value="${q.id}" checked> ${esc(q.resolution)}</label>`).join('')}</fieldset><label class="wide">Fin du vote<input type="datetime-local" name="closes" required value="${local}"></label>
      <div class="wide"><p><b>${accord(p.people.length,'copropriétaire(s)')}</b>, ${nf(p.total)} tantièmes sur ${nf(p.base)}</p>${p.aside.length?`<p class="ls-warn">Lots sans vote : ${p.aside.map(a=>esc(a.lot+' ('+a.why+')')).join(', ')}.</p>`:''}</div><label class="wide lx-picks"><span><input type="checkbox" name="accord" required> Le règlement et la loi permettent ce vote à distance.</span></label><p class="ls-note wide">Un lot en indivision vote par le contact inscrit sur le lot. Les résolutions ne changent plus pendant le vote.</p>`,'Ouvrir le vote',async f=>{
      const r=await send({action:'open',meeting,questions:[...f.closes.form.querySelectorAll('[name=q]:checked')].map(i=>+i.value),closes:new Date(f.closes.value).toISOString(),accord:f.accord.checked});links(meeting,r)
    })
  }
  function links(meeting,r){
    const root=modal('Liens de vote',`<div class="stack"><p>Envoyez à chacun son lien, puis son code par un autre moyen. Ils ne seront plus affichés.</p>${r.site?'':'<p class="ls-warn">L’adresse publique n’est pas réglée dans la Messagerie : ces liens ne fonctionnent que depuis ce poste.</p>'}<div class="ls-exports"><button type="button" class="btn primary" data-links>Télécharger les liens</button><button type="button" class="btn" data-codes>Télécharger les codes</button></div>${r.links.map((l,i)=>`<div class="ld-row"><b>${esc(l.name)}</b><small>${nf(l.weight)} tantièmes · code <strong data-code>${l.code}</strong></small><button type="button" class="btn" data-copy="${i}">Copier le lien</button></div>`).join('')}<button type="button" class="btn" data-back>Voir le suivi du vote</button></div>`,640)
    root.onclick=async e=>{
      const b=e.target.closest('button');if(!b)return;const d=b.dataset
      if(d.copy){const text=url(r.site,r.links[+d.copy].token);try{await navigator.clipboard.writeText(text);b.textContent='Copié'}catch{b.insertAdjacentHTML('afterend',`<textarea readonly rows="2">${esc(text)}</textarea>`)}}
      if('links' in d)download('liens-de-vote.csv',csv([['Copropriétaire','Tantièmes','Lien'],...r.links.map(l=>[l.name,l.weight,url(r.site,l.token)])]))
      if('codes' in d)download('codes-de-vote.csv',csv([['Copropriétaire','Code'],...r.links.map(l=>[l.name,l.code])]))
      if('back' in d)show(meeting)
    }
  }
  function paper(b){
    printSheet('Résultat du vote en ligne',`<h1>Résultat du vote en ligne</h1><h2>${esc(b.place)} · ${esc(b.title)}</h2><p>Ouvert le ${when(b.opens)}, clos le ${when(b.closed)}. ${accord(b.result.voters,'votant(s)')} sur ${b.result.electors}, ${nf(b.result.weight)} tantièmes sur ${nf(b.base)}.</p>${b.questions.map((q,i)=>`<h2>${esc(q.resolution)}</h2><p>${esc(q.majorite)}. Pour ${nf(b.result.totals[i].Pour)}, contre ${nf(b.result.totals[i].Contre)}, abstention ${nf(b.result.totals[i].Abstention)}.</p><p>Ont voté contre : ${esc(b.tickets.filter(t=>t.choices?.[i]==='Contre').map(t=>t.name+' ('+nf(t.weight)+')').join(', ')||'personne')}.<br>Se sont abstenus : ${esc(b.tickets.filter(t=>t.choices?.[i]==='Abstention').map(t=>t.name+' ('+nf(t.weight)+')').join(', ')||'personne')}.</p>`).join('')}<p>N’ont pas voté : ${esc(b.tickets.filter(t=>!t.voted).map(t=>t.name).join(', ')||'personne')}.</p><p><small>Empreinte finale : ${b.result.seal}</small></p>`)
  }
  window.landVoteOnline=show
})()
