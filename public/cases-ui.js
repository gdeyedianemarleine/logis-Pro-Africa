;(() => {
  const modules={
  "1": "Agence et habilitations",
  "2": "Fiche client unique",
  "3": "Propriétaires et ayants droit",
  "4": "Mandats et honoraires",
  "5": "Acquéreurs et financement",
  "6": "Candidats locataires et garants",
  "7": "Patrimoine bâti et unités",
  "8": "Identification des terrains",
  "9": "Foncier urbain et formalités",
  "10": "Foncier rural et droits coutumiers",
  "11": "Cartographie et bornage",
  "12": "Montage du lotissement",
  "13": "Îlots et stock de lots",
  "14": "Viabilisation et travaux",
  "15": "Prospection, annonces et visites",
  "16": "Options et réservations",
  "17": "Vente et suivi notarial",
  "18": "Vente à tempérament",
  "19": "Baux et occupation",
  "20": "Charges et interventions",
  "21": "Caisse et Mobile Money",
  "22": "Comptes mandants et pilotage financier",
  "23": "Litiges et recouvrement",
  "24": "Pièces, espaces clients et confidentialité",
  "25": "Reprise, synchronisation et tableaux de bord"
}
  const stages={draft:'En préparation',review:'Visa attendu',approved:'Visé',archived:'Archivé'}
  const links={agency:'Agence',contacts:'Client',lots:'Lot',leases:'Bail',properties:'Bien',developments:'Lotissement',payments:'Reçu',mandates:'Mandat'}
  const title=(r,k)=>r?'#'+r.id+' · '+(r.name||r.receipt||(k==='lots'?r.number+' · '+(r.blockCode||'')+' '+(state.developments.find(p=>p.id===r.developmentId)?.name||''):
    state.contacts.find(c=>c.id===(r.tenantId||r.ownerId))?.name||r.reference||links[k])):'Fiche indisponible'
  const option=(v,label,selected)=>`<option value="${esc(String(v))}" ${String(v)===String(selected)?'selected':''}>${esc(label)}</option>`
  const metrics=m=>Object.entries(m||{}).map(([k,v])=>`<div><small>${esc(k)}</small><strong>${esc(String(v??'—'))}</strong></div>`).join('')
  const sorted=()=>[...logisCases].sort((a,b)=>a.module-b.module)
  const choices=()=>Object.entries(modules).map(([k,name])=>`<optgroup label="${esc(name)}">${sorted().filter(d=>d.module===+k).map(d=>option(d.id,d.title)).join('')}</optgroup>`).join('')
  const field=([key,label,type,optional],value)=>`<label>${esc(label)}${optional?' (facultatif)':' *'}
    ${Array.isArray(type)?`<select name="${key}"><option value="">Choisir…</option>${type.map(v=>option(v,v,value)).join('')}</select>`:
    `<input name="${key}" type="${type==='decimal'?'number':type}" step="${type==='decimal'?'any':'1'}" maxlength="500" value="${esc(String(value??''))}">`}</label>`
  const transitions={draft:['draft','review','archived'],review:['draft','approved','archived'],approved:['archived'],archived:[]}
  const actions={draft:'Enregistrer le brouillon',review:'Soumettre au visa',approved:'Viser le dossier',archived:'Archiver'}
  function editor(def,row){
    const stage=row?.stage||'draft'
    const read=!!row && (stage!=='draft'||!canWrite('caseFiles'))
    const history=(row?.history||[]).slice().reverse()
    const node=modal(def.title,`<form class="case-form">
      <p>${esc(modules[def.module])} · Contrôle interne sans acte officiel ni mouvement de fonds.</p>
      <fieldset ${read?'disabled':''}>
      <label class="full">${esc(links[def.link]||'Dossier')} *<select name="linkedId" ${row?'disabled':''}>
        <option value="">Choisir la fiche existante…</option>${state[def.link].map(r=>option(r.id,title(r,def.link),row?.linkedId)).join('')}</select></label>
      ${def.fields.map(f=>field(f,row?.details[f[0]])).join('')}
      </fieldset>
      <fieldset ${read?'disabled':''}>
      ${[['evidence','Référence justificative','text'],['assignee','Responsable','text',true],['reviewSector','Secteur de validation','text',true],['nextDate','Prochaine échéance','date',true],['note','Observations','text',true]].map(f=>field(f,row?.[f[0]])).join('')}
      </fieldset>
      <small>* Obligatoire pour soumettre. Le visa exige un autre responsable.</small>
      <div data-preview aria-live="polite"></div>
      ${history.length?`<details><summary>Historique · ${history.length}</summary>${history.map(h=>`<p>${fmtDate(h.stamp.slice(0,10))} · ${esc(h.actor)} · ${stages[h.stage]}</p>`).join('')}</details>`:''}
      ${stage==='approved'?'<label>Décision et référence de clôture avant archivage<input name="closure" maxlength="500"></label>':''}
      ${row?.closure?'<p>Clôture · '+esc(row.closure)+'</p>':''}
      ${row&&canExport()?'<button type="button" class="btn" data-print>Imprimer la fiche de contrôle</button>':''}
      <p role="alert"></p>
      <div class="case-actions">${canWrite('caseFiles')?(row?transitions[stage]:['draft','review']).map(k=>`<button class="btn ${['review','approved'].includes(k)?'primary':''}" value="${k}" type="submit">${stage==='review'&&k==='draft'?'Renvoyer en préparation':actions[k]}</button>`).join(''):''}</div>
      </form>`,810)
    const form=node.querySelector('form')
    const get=(key,i)=>form.querySelectorAll('fieldset')[i].querySelector('[name="'+key+'"]').value
    const details=()=>Object.fromEntries(def.fields.map(([k])=>[k,get(k,0)]))
    function update(){
      const out=form.querySelector('[data-preview]')
      const record=state[def.link].find(r=>r.id===Number(get('linkedId',0)))
      if(!record)return out.textContent='Sélectionnez la fiche à contrôler.'
      try{
        const result=['approved','archived'].includes(stage)?{metrics:row.metrics,errors:[]}:
          caseTools.review(def,details(),{record,id:row?.id,state,nextDate:get('nextDate',1)||undefined,stage:stage==='review'?'approved':'review',today:today()})
        out.innerHTML=`<div class="case-stats">${metrics(result.metrics)}</div>`+
          (result.errors.length?'<ul>'+result.errors.map(e=>'<li>'+esc(e)+'</li>').join('')+'</ul>':'')
      }catch(e){out.textContent=e.message}
    }
    update()
    form.oninput=update
    if(def.id==='documentPacket')window.mountDocumentPacket(form,row,read)
    if(['originalVault','originalLoan','originalReturn'].includes(def.id))window.mountOriginalRegister(form,row,read)
    const print=form.querySelector('[data-print]')
    if(print)print.onclick=()=>{
      const page=window.open('','_blank')
      if(!page)return toast('Autorisez les fenêtres pour imprimer la fiche.','error')
      const doc=page.document
      const line=(tag,text)=>{
        const element=doc.createElement(tag)
        element.textContent=text
        doc.body.append(element)
      }
      doc.title=def.title
      doc.body.style.cssText='font:14px/1.45 system-ui;margin:28px;overflow-wrap:anywhere'
      line('h1',def.title)
      line('h2',state.agency[0].name+' · Dossier n° '+row.id)
      line('p',stages[stage]+' · Données déclarées. Aucun titre ni acte officiel.')
      line('p',title(state[def.link].find(r=>r.id===row.linkedId),def.link))
      line('h3','Pièce ou copie de référence')
      line('p',row.evidence||'Non fournie')
      line('h3','Constats déclarés')
      for(const [key,label] of def.fields)line('div',label+' · '+(row.details[key]??'Non renseigné'))
      line('h3','Résultats enregistrés')
      for(const [k,v] of Object.entries(row.metrics||{}))line('div',k+' · '+v)
      line('h3','Observations et réserves')
      line('p',row.note||'Non renseignées')
      line('p','Visa interne · '+(row.approvedBy||'Non visé'))
      page.print()
    }
    const key=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
    form.onsubmit=async event=>{
      event.preventDefault()
      const target=event.submitter?.value
      if(!target||form.dataset.busy)return
      const msg=form.querySelector('[role=alert]')
      if(!get('linkedId',0))return msg.textContent='Choisissez une fiche liée.'
      if(target==='archived'&&!confirm('Archiver définitivement ce contrôle ?'))return
      form.dataset.busy='1'
      try{
        const payload=read?(stage==='approved'?{closure:form.elements.closure.value}:{}):{linkedId:+get('linkedId',0),caseType:def.id,details:details(),
          evidence:get('evidence',1),assignee:get('assignee',1),reviewSector:get('reviewSector',1),nextDate:get('nextDate',1),note:get('note',1)}
        await save('caseFiles',{...payload,stage:target,expectedRevision:row?.revision},row?.id,row?null:key)
        closeModal()
        toast(stages[target])
      }catch(e){msg.textContent=e.message}
      finally{delete form.dataset.busy}
    }
  }
  window.newCaseFile=id=>{
    const def=caseTools.find(id)
    if(def&&state.caseFiles&&canWrite('caseFiles'))editor(def)
  }
  window.renderCaseFiles=()=>{
    const root=el('content'), rows=state.caseFiles
    if(!rows){root.textContent='Accès réservé à la direction sans restriction de dossier.';return}
    const sector=r=>String(r.reviewSector||r.details?.sector||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleUpperCase('fr')
    const sectors=[...new Set(rows.map(sector).filter(Boolean))].sort()
    const due=r=>r.nextDate&&r.nextDate<=today()&&['draft','review'].includes(r.stage)
    root.innerHTML=`<section class="panel stack case-center">
      <div class="case-stats"></div>
      ${canWrite('caseFiles')?`<div class="case-actions"><select aria-label="Contrôle à ouvrir" data-kind>${choices()}</select><button class="btn primary" data-new>Nouveau contrôle</button></div>`:''}
      <div class="case-actions"><input type="search" aria-label="Recherche de dossier" placeholder="Client, lot, référence, responsable…">
      <select data-sector aria-label="Secteur de validation"><option value="">Tous les secteurs</option>${sectors.map(v=>option(v,v)).join('')}</select>
      <select data-module aria-label="Module"><option value="">Tous les modules</option>${Object.entries(modules).map(([k,v])=>option(k,v)).join('')}</select>
      <select data-status aria-label="État"><option value="">Tous les états</option><option value="due">Échéances à traiter</option>${Object.entries(stages).map(([k,v])=>option(k,v)).join('')}</select></div>
      ${canExport()?'<button class="btn" data-stats>Exporter les totaux anonymes des 25 modules</button>':''}
      <div data-list></div></section>`
    const q=s=>root.querySelector(s)
    if(q('[data-stats]'))q('[data-stats]').onclick=()=>{
      const scope=q('[data-sector]').value
      const selected=rows.filter(r=>!scope||sector(r)===scope)
      const csv=[['Module',...Object.values(stages)],...Object.entries(modules).map(([id,label])=>[
        label,...Object.keys(stages).map(stage=>selected.filter(r=>caseTools.find(r.caseType)?.module===Number(id)&&r.stage===stage).length)
      ])].map(row=>row.join(';')).join('\r\n')
      const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}))
      const a=document.createElement('a')
      a.download='totaux-controles-'+today()+'.csv'
      a.href=url
      a.click()
      setTimeout(()=>URL.revokeObjectURL(url),1000)
    }
    if(q('[data-new]'))q('[data-new]').onclick=()=>editor(caseTools.find(q('[data-kind]').value))
    function draw(){
      const filter=q('[data-status]').value, mod=+q('[data-module]').value
      const search=q('input').value.trim().toLowerCase()
      const scope=q('[data-sector]').value
      const selected=rows.filter(r=>!scope||sector(r)===scope)
      q('.case-stats').innerHTML=metrics({'En préparation':selected.filter(r=>r.stage==='draft').length,'Visas attendus':selected.filter(r=>r.stage==='review').length,'Échéances à traiter':selected.filter(due).length,'Dossiers visés':selected.filter(r=>r.stage==='approved').length})
      const cards=[]
      for(const r of selected.reverse()){
        const d=caseTools.find(r.caseType)
        if(!d || (mod&&d.module!==mod) || (filter==='due'?!due(r):filter&&r.stage!==filter))continue
        const name=title(state[d.link].find(v=>v.id===r.linkedId),d.link)
        if(![name,d.title,r.evidence,r.assignee,r.reviewSector,...Object.values(r.details),'#'+r.id].join(' ').toLowerCase().includes(search))continue
        cards.push(`<button type="button" class="case-card" data-id="${r.id}"><span><small>${esc(modules[d.module])} · #${r.id}</small><strong>${esc(d.title)}</strong>${esc(name)}</span><span>${stages[r.stage]}<small>${esc(r.assignee||'')}${r.nextDate?' · '+fmtDate(r.nextDate):''}</small></span></button>`)
      }
      q('[data-list]').innerHTML=cards.join('')||'<p>Aucun dossier pour cette sélection.</p>'
    }
    q('[data-list]').onclick=e=>{
      const r=rows.find(x=>x.id===Number(e.target.closest('button')?.dataset.id))
      if(r)editor(caseTools.find(r.caseType),r)
    }
    q('input').oninput=draw
    q('[data-status]').onchange=draw
    q('[data-sector]').onchange=draw
    q('[data-module]').onchange=e=>{
      const first=sorted().find(d=>d.module===+e.target.value)
      if(first&&q('[data-kind]'))q('[data-kind]').value=first.id
      draw()
    }
    draw()
  }
})()
