// Rapprochement en lecture seule. Seules les clés des dossiers attribuent un rôle.
;(() => {
  const text=value=>String(value??'').trim()
  const fold=value=>text(value).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('fr').replace(/[^\p{L}\p{N}]/gu,'')
  const nameKey=value=>text(value).split(/\s+/).map(fold).sort().join(' ')
  function phone(value){
    const raw=text(value)
    if(!/^\+?[\d().\s-]+$/.test(raw))return ''
    const digits=raw.replace(/\D/g,'')
    if(!digits)return ''
    if(raw.startsWith('+'))return '+'+digits
    if(digits.startsWith('00')&&digits.length>10)return '+'+digits.slice(2)
    if(/^225\d{10}$/.test(digits))return '+'+digits
    return digits.length===10?'+225'+digits:digits
  }

  function dossiers(data,day,showIdentity=true){
    const contacts=new Map()
    const numbers=new Map(),names=new Map()
    const group=(map,key,row)=>{
      if(!key)return
      if(!map.has(key))map.set(key,[])
      map.get(key).push(row)
    }
    for(const c of data.contacts||[]){
      const row={
        id:c.id,name:c.name,phone:phone(c.phone),email:text(c.email),address:text(c.address),
        birthDate:showIdentity?text(c.birthDate):'',birthPlace:showIdentity?text(c.birthPlace):'',expiry:showIdentity?text(c.idExpiry):'',
        expired:showIdentity&&!!c.idExpiry&&c.idExpiry<day,
        document:showIdentity&&c.idNumber?'••••'+(c.idNumber.length>4?c.idNumber.slice(-2):''):'',
        roles:new Set([c.role,...(Array.isArray(c.roles)?c.roles:[])].filter(Boolean)),
        refs:[c.reference,'C-'+c.id,'Client '+c.id].filter(Boolean),
        aliases:[c.name,c.firstName,c.lastName,c.birthName,c.usageName].map(fold).filter(Boolean),
        flags:[],timeline:[],journal:[]
      }
      contacts.set(c.id,row)
      if(row.phone.replace(/\D/g,'').length>=7)group(numbers,row.phone,row)
      group(names,nameKey(c.name),row)
    }
    for(const [groups,label] of [[numbers,'Téléphone partagé'],[names,'Homonyme']]){
      for(const list of groups.values())if(list.length>1)for(const row of list)row.flags.push(label)
    }
    const link=(id,role,refs,event)=>{
      const row=contacts.get(id)
      if(!row)return
      if(role)row.roles.add(role)
      row.refs.push(...refs.filter(Boolean))
      if(event?.date)row.timeline.push({...event,contactId:id})
    }
    const owners=new Map()
    for(const p of data.properties||[]){
      owners.set(p.id,p.ownerId)
      link(p.ownerId,'Propriétaire',[p.reference,'Bien '+p.id])
    }
    for(const d of data.developments||[])link(d.ownerId,'Propriétaire',[d.reference,'Lotissement '+d.id])
    for(const l of data.lots||[])link(l.clientId,l.status==='Vendu'?'Acheteur':l.status==='Réservé'?'Réservataire':null,[l.reference,'Lot '+l.number])
    for(const m of data.mandates||[])link(m.ownerId||owners.get(m.propertyId),'Mandant',[m.reference,'Mandat '+m.id],{date:m.start,label:'Mandat n° '+m.id})
    const tenants=new Map()
    for(const l of data.transactionOnly?[]:data.leases||[]){
      tenants.set(l.id,l.tenantId)
      link(l.tenantId,'Locataire',[l.reference,'Bail '+l.id],{date:l.start,label:'Début du bail n° '+l.id})
      link(owners.get(l.propertyId),'Bailleur',[l.reference,'Bail '+l.id])
    }
    for(const v of data.visits||[])link(v.clientId,null,[v.reference,'Visite '+v.id],{date:v.date,time:v.time,label:[v.type,v.status].filter(Boolean).join(' · ')})
    for(const p of data.transactionOnly?[]:data.payments||[])link(p.snapshot?.tenant?.id??tenants.get(p.leaseId),'Locataire',[p.receipt,p.reference],
      {date:p.date,paymentId:p.id,label:'Règlement · '+(p.receipt||p.id)})
    const decisions=globalThis.identityDecisions?.(data.caseFiles||[])||[]
    const visa=file=>{
      const entry=file.history?.find(e=>e.stage==='approved')
      return entry?' · '+entry.actor+' · '+entry.stamp.slice(0,10):''
    }
    for(const {union,split,active} of decisions){
      const event='Regroupement #'+union.id+' · Fiches #'+union.linkedId+' et #'+union.details.secondary+visa(union)+
        (active?' · Actif':split?' · Dissociation visée #'+split.id+visa(split):' · Archivé')
      for(const id of [union.linkedId,union.details.secondary])contacts.get(id)?.journal.push(event)
    }
    for(const {union:link,active} of decisions){
      if(!active)continue
      const primary=contacts.get(link.linkedId),secondary=contacts.get(link.details.secondary)
      if(!primary||!secondary||primary===secondary)continue
      primary.roles=new Set([...primary.roles,...secondary.roles])
      primary.refs.push(...secondary.refs)
      primary.aliases.push(...secondary.aliases)
      primary.flags.push('Fiche associée #'+secondary.id)
      primary.timeline.push(...secondary.timeline)
      primary.unionId=link.id
      primary.journal=[...new Set([...primary.journal,...secondary.journal])]
      primary.secondaryId=secondary.id
      primary.secondaryPhone=secondary.phone
      contacts.delete(secondary.id)
    }
    for(const row of contacts.values()){
      row.timeline.sort((a,b)=>(a.date+(a.time||'')).localeCompare(b.date+(b.time||'')))
      row.roles=[...row.roles]
      row.searchRefs=row.refs.map(fold)
    }
    return [...contacts.values()]
  }

  function search(rows,query){
    const raw=text(query),q=fold(raw)
    if(!raw)return rows
    if(!q)return []
    const number=phone(raw)
    const id=raw.match(/^(?:#|c-?|client\s*)0*(\d+)$/i)
    // Un mobile complet peut aussi figurer dans une référence libre d’un tiers.
    if(number?.startsWith('+')){
      const owners=rows.filter(row=>row.phone===number||row.secondaryPhone===number)
      if(owners.length)return owners
    }
    const exact=rows.filter(row=>row.searchRefs.includes(q))
    if(!id&&exact.length&&/\d/.test(q)&&!number)return exact
    const words=raw.split(/\s+/).map(fold).filter(Boolean)
    return rows.filter(row=>{
      if(id)return row.id===Number(id[1])||row.secondaryId===Number(id[1])
      if(number&&[row.phone,row.secondaryPhone].some(p=>p&&(number.startsWith('+')?p.startsWith(number):p.includes(number))))return true
      return words.every(w=>row.aliases.some(a=>a.includes(w)))||
        row.searchRefs.some(ref=>ref===q||q.length>=3&&ref.includes(q))
    })
  }
  function compare(a,b){
    return [
      ['name','Nom',nameKey],['birthDate','Naissance'],['birthPlace','Lieu de naissance',fold],
      ['phone','Téléphone'],['email','Courriel',v=>v.toLowerCase()],['address','Adresse',fold],
      ['document','Pièce masquée'],['expiry','Fin de validité'],['roles','Rôles',v=>[...v].sort().join(', ')]
    ].map(([key,label,normalize=text])=>{
      const values=[a[key],b[key]]
      const different=values.every(Boolean)&&normalize(values[0])!==normalize(values[1])
      return {key,label,different,values:values.map(v=>Array.isArray(v)?v.join(' · '):v)}
    })
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={phone,dossiers,search,compare}
  if(typeof window==='undefined')return

  function mount(root,initial){
    if(!document.getElementById('client-match-style')){
      const style=document.createElement('style')
      style.id='client-match-style'
      style.textContent=`
       .cm,.cm-results,.cm-compare{display:grid;gap:12px;min-width:0;overflow-wrap:anywhere}
       .cm{padding:16px}
       .cm :is(.btn,input,select){min-height:44px;white-space:normal}
       .cm :is(button,input,select,div){min-width:0}
       .cm-tools,.cm-line,.cm-row,.cm-actions{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
       .cm-tools input{flex:2 1 280px}
       .cm-tools select{flex:1 1 155px}
       .cm-line,.cm-row{justify-content:space-between}
       .cm-line{line-height:1.6}
       .cm-row{border-top:1px solid var(--line);padding-top:12px}
       .cm-info{flex:1 1 235px;display:grid;gap:5px}
       .cm-flag{font-size:12px;color:#92400e;background:#fef3c7;border-radius:8px;padding:3px 8px;justify-self:start}
       .cm [aria-pressed=true]{background:#064e3b;color:white}
       .cm-compare{gap:6px;padding:12px;background:var(--logis-surface-alt);border-radius:12px}
       .cm-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 12px;padding:8px;border-radius:8px}
       .cm-pair small{grid-column:1/-1}
       .cm-pair.diff{border-inline-start:4px solid #d97706;background:rgba(245,158,11,.11)}
       .cm summary{cursor:pointer;font-size:13px}
       .cm ol{font-size:13px;padding-left:18px}
       .cm li{margin-bottom:6px}
       @media(max-width:530px){.cm{padding:10px}.cm-actions{width:100%}.cm-actions button{flex:1}.cm-tools input{font-size:16px}}
      `
      document.head.appendChild(style)
    }
    const rows=dossiers(state,today(),allows('scanner'))
    const manage=state.caseFiles&&canWrite('caseFiles')&&allows('scanner')
    const roles=[...new Set(rows.flatMap(r=>r.roles))].sort()
    const selected=new Set()
    let limit=20
    root.innerHTML=`<section class="cm panel">
     <h2>Comparer des fiches clients</h2>
     <p>Un nom ou un téléphone partagé ne prouve pas l’identité. Sélectionnez deux fiches pour vérifier les écarts. La comparaison ne modifie aucune fiche.</p>
     ${manage?'<p>Choisissez la fiche de référence puis demandez un regroupement. Un autre responsable doit viser la décision dans Contrôles métier. Pour retrouver les deux dossiers, demandez la dissociation depuis le dossier regroupé. Les reçus conservent leur libellé initial.</p>':''}
     <div class="cm-tools">
      <input type="search" autocomplete="off" aria-label="Nom, téléphone ou référence" placeholder="Nom, téléphone, reçu, lot ou #identifiant">
      <select aria-label="Filtrer par rôle"><option value="">Tous les rôles</option>${roles.map(r=>`<option>${esc(r)}</option>`).join('')}</select>
      <button type="button" class="btn" aria-pressed="false" data-review>Similitudes</button>
     </div>
     <div data-comparison></div>
     <small role="status"></small>
     <div class="cm-results"></div>
    </section>`
    const section=root.querySelector('.cm')
    const find=k=>section.querySelector(k)
    const input=find('input'),role=find('select'),review=find('[data-review]')
    input.value=initial
    function draw(){
      const list=search(rows,input.value).filter(r=>(!role.value||r.roles.includes(role.value))&&(review.getAttribute('aria-pressed')==='false'||r.flags.length))
      const chosen=rows.filter(r=>selected.has(r.id))
      find('[data-comparison]').innerHTML=chosen.length?`<div class="cm-compare">
        <div class="cm-line"><strong>${chosen.length===1?'Sélectionnez une seconde fiche':'Comparaison des deux dossiers'}</strong><button type="button" class="btn" data-clear>Effacer la sélection</button></div>
        <div class="cm-pair">${chosen.map(r=>`<strong>#${r.id} · ${esc(r.name)}</strong>`).join('')}</div>
        ${chosen.length===2?compare(...chosen).map(field=>`<div class="cm-pair${field.different?' diff':''}">
          <small>${field.label}${field.different?' · Différence':''}</small>
          ${field.values.map(v=>`<span>${esc(v||'Non renseigné')}</span>`).join('')}</div>`).join(''):''}
        ${manage&&chosen.length===2&&!chosen.some(r=>r.unionId)?`<div class="cm-actions">${chosen.map(r=>`<button class="btn" data-union="${r.id}">Regrouper sous #${r.id} avec visa</button>`).join('')}</div>`:''}
      </div>`:''
      find('[role=status]').textContent=list.length?Math.min(limit,list.length)+' sur '+list.length+' fiches · '+selected.size+' / 2 sélectionnées':'Aucune fiche trouvée.'
      find('.cm-results').innerHTML=list.slice(0,limit).map(r=>`<article class="cm-row">
        <div class="cm-info">
          <strong>${esc(r.name)} · #${r.id}</strong>
          <span>${esc(r.roles.join(' · '))}</span>
          <small>${esc([r.phone,r.document].filter(Boolean).join(' · '))}</small>
          ${[...r.flags,...(r.expired?['Pièce expirée · À vérifier']:[])].map(f=>`<span class="cm-flag">${f}</span>`).join('')}
          ${r.journal.length?`<details><summary>Journal des rapprochements</summary><ul>${r.journal.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`:''}
          ${r.timeline.length?`<details><summary>Chronologie (${r.timeline.length})</summary><ol>${r.timeline.map(e=>`<li>${esc(e.date)} ${esc(e.time)} · ${esc(e.label)}${r.secondaryId?' · Fiche #'+e.contactId:''}
            ${e.paymentId?`<button type="button" class="btn" data-history-payment="${e.paymentId}">Voir le justificatif</button>`:''}</li>`).join('')}</ol></details>`:''}
        </div>
        <div class="cm-actions">
          <button type="button" class="btn" data-pick="${r.id}" aria-pressed="${selected.has(r.id)}" ${selected.size===2&&!selected.has(r.id)?'disabled':''}>${selected.has(r.id)?'Retirer':'Comparer'}</button>
          <button type="button" class="btn" data-client="${r.id}">Ouvrir</button>
          ${r.secondaryId?`<button type="button" class="btn" data-client="${r.secondaryId}">Fiche #${r.secondaryId}</button>`:''}
          ${manage&&r.unionId?`<button class="btn" data-split="${r.id}">Demander la dissociation</button>`:''}
        </div>
      </article>`).join('')+(limit<list.length?'<button type="button" class="btn" data-more>Afficher 20 de plus</button>':'')
    }
    input.oninput=role.onchange=()=>{limit=20;draw()}
    section.onclick=e=>{
      const button=e.target.closest('button')
      if(!button)return
      const {client,pick,review:flag,clear,more}=button.dataset
      const {union,split,historyPayment}=button.dataset
      if(historyPayment&&!state.transactionOnly)return showReceipt(Number(historyPayment))
      if(manage&&(union||split)){
        const id=Number(union||split)
        const row=rows.find(r=>r.id===id)
        const second=union?[...selected].find(x=>x!==id):row?.unionId
        if(!row||!second)return
        newCaseFile(union?'identityUnion':'identitySplit',{linkedId:id,details:{[union?'secondary':'unionId']:second}})
        return
      }
      if(client)return showRecord('contacts',Number(client))
      if(pick){
        const id=Number(pick)
        if(!selected.delete(id)&&selected.size<2)selected.add(id)
      }
      if(flag!==undefined){review.setAttribute('aria-pressed',String(review.getAttribute('aria-pressed')!=='true'));limit=20}
      if(clear!==undefined)selected.clear()
      if(more!==undefined)limit+=20
      draw()
      if(selected.size===2&&pick)find('[data-comparison]').scrollIntoView({block:'nearest'})
    }
    draw()
  }
  window.renderClientMatch=(query='')=>mount(el('content'),query)
  window.openClientMatch=(query='')=>mount(modal('Rapprochement clients','',880),query)
})()
