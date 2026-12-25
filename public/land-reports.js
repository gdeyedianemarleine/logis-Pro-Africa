// Rapports et résultats · constructeur, résultat, rentabilité, équipes, satisfaction, agences, bailleurs et alertes.
// Le même tableau sert à l’écran, au CSV, à Excel, à PowerPoint et à l’impression.
;(()=>{
  const {mount,kpi,none,register,tag,can,create,follow}=landPilot.kit,F=landFigures,{addDays,addMonths}=landSheets
  const nf=(v,d=0)=>(+v||0).toLocaleString('fr-FR',{maximumFractionDigits:d}),fcfa=v=>nf(Math.round(v))+' FCFA',pct=v=>v===null||v===undefined?'—':nf(v,1)+' %'
  const short=n=>Math.abs(n)>=1e9?nf(n/1e9,1)+' Md':Math.abs(n)>=1e6?nf(n/1e6,1)+' M':nf(n)
  const opts=(list,on)=>list.map(([v,n])=>`<option value="${esc(v)}" ${String(v)===String(on??'')?'selected':''}>${esc(n)}</option>`).join('')
  const money=()=>can('factures')&&can('reglements')&&can('depenses')
  // Commissions locatives : loyers encaissés et mandat figé au paiement, si ce compte les voit.
  const rental=()=>typeof canFinance==='function'&&canFinance()?(state.payments||[]).map(p=>({date:p.date,montant:Math.round((p.amount||0)*(p.snapshot?.mandate?.commission||0)/100)})).filter(p=>p.montant):[]
  const data=()=>({ctx:landGrid.ctx(),lots:state.lots||[],developments:state.developments||[],contacts:state.contacts||[],rental:rental()})

  // --- Outils communs à Rapports, Trésorerie, Ventes et Relation client -------------------------------------------------------
  const show=(v,t)=>v===null||v===undefined||v===''?'—':t==='m'?nf(Math.round(v)):t==='p'?nf(v,1)+' %':t==='n'?nf(v,2):t==='d'?fmtDate(v):esc(String(v))
  // Tableau : {title,heads,types,rows,ids?,total?,formula?,note?,more?}. « ids » ouvre la fiche depuis la première colonne ; « more » ajoute des boutons.
  function table(t,limit=200){
    const cell=(v,i)=>`<td class="${t.types[i]!=='t'?'n':''}">${show(v,t.types[i])}</td>`,rows=t.rows.slice(0,limit)
    return `<section class="ls-panel rp-table"><header><h2>${esc(t.title)}</h2><small>${t.count??nf(t.rows.length)+' ligne'+(t.rows.length>1?'s':'')}</small></header>${t.lead||''}${t.rows.length?`<div class="ls-scroll" tabindex="0" role="region" aria-label="${esc(t.title)}"><table class="ld-table"><thead><tr>${t.heads.map((h,i)=>`<th${t.types[i]!=='t'?' class="n"':''} scope="col">${esc(h)}</th>`).join('')}${t.more?'<th><span class="rp-hide">Actions</span></th>':''}</tr></thead><tbody>${rows.map((r,i)=>`<tr>${r.map((v,j)=>j||!t.ids?.[i]?cell(v,j):`<td><button type="button" class="ph-link" data-edit="${t.ids[i]}">${show(v,t.types[0])}</button></td>`).join('')}${t.more?`<td>${t.more(i)}</td>`:''}</tr>`).join('')}</tbody>${t.total?`<tfoot><tr>${t.total.map((v,i)=>v===''||v===null?'<td></td>':cell(v,i)).join('')}${t.more?'<td></td>':''}</tr></tfoot>`:''}</table></div>${t.rows.length>limit?`<p class="ls-note">Les ${limit} premières lignes sont affichées. Les exports contiennent tout.</p>`:''}`:none(t.empty||'Aucune donnée sur cette période.')}${t.formula?`<p class="ls-note rp-formula"><b>Calcul.</b> ${esc(t.formula)}</p>`:''}</section>`
  }
  const bars=(list,unit=fcfa)=>{const top=Math.max(1,...list.map(x=>Math.abs(x[1])));return `<div class="rp-bars">${list.map(([n,v])=>`<div title="${esc(n)} · ${esc(unit(v))}"><span>${esc(n)}</span><i aria-hidden="true"><b class="${v<0?'neg':''}" style="width:${(Math.abs(v)/top*100).toFixed(1)}%"></b></i><strong>${unit(v)}</strong></div>`).join('')}</div>`}
  // Colonnes dans le temps : une ou deux séries, même échelle, détail au survol et au clavier.
  function columns(points,names,unit=fcfa){
    const top=Math.max(1,...points.flatMap(p=>p[1].map(v=>Math.max(0,v||0)))),h=v=>(Math.max(0,v||0)/top*100).toFixed(1),step=Math.ceil(points.length/12)
    return `${names.length>1?`<div class="lpi-key">${names.map((n,i)=>`<span><i class="${i?'old':'now'}"></i>${esc(n)}</span>`).join('')}</div>`:''}<div class="lpi-chart rp-cols" style="grid-template-columns:repeat(${points.length},minmax(0,1fr))">${points.map(([n,v],k)=>`<button type="button" class="${k<points.length/4?'first':k>=points.length*.75?'last':''}" aria-label="${esc(n)} · ${v.map((x,i)=>esc(names[i])+' : '+esc(x===null?'aucune donnée':unit(x))).join(', ')}"><span class="lpi-cols">${v.map((x,i)=>`<i class="${i?'old':'now'}" style="height:${h(x)}%"></i>`).join('')}</span><small>${k%step?'':esc(n)}</small><span class="lpi-tip" role="presentation"><b>${esc(n)}</b>${v.map((x,i)=>esc(names[i])+' · '+esc(x===null?'—':unit(x))).join('<br>')}</span></button>`).join('')}</div>`
  }
  let sheet=null
  // « out » décrit ce qui part en fichier : {title,subtitle,cards:[[valeur,nom]],bars:{title,list,unit},tables:[…]}.
  const exports=out=>{sheet=out;return canExport()?`<div class="ls-exports rp-out" role="group" aria-label="Exporter ce rapport"><button type="button" class="btn" data-out="xlsx">Excel</button><button type="button" class="btn" data-out="pptx">PowerPoint</button><button type="button" class="btn" data-out="csv">CSV</button><button type="button" class="btn" data-out="pdf">${icon('print',16)} Imprimer ou PDF</button></div>`:''}
  const plainCell=(v,t)=>v===null||v===undefined?'':t==='d'?fmtDate(v):t==='p'?Math.round(v*100)/100:t==='m'?Math.round(v):v
  function output(kind,o=sheet){
    if(!o||!canExport())return
    const name=(landSheets.plain(o.title).toLowerCase().replaceAll(' ','-')||'rapport')+'-'+today(),agency=state.agency[0],list=o.tables.filter(t=>t.rows.length)
    try{
      if(kind==='csv')csvOut(name+'.csv',officeKit.csv(list.flatMap((t,i)=>[...(i?[[]]:[]),...(list.length>1?[[t.title]]:[]),t.heads,...t.rows.map(r=>r.map((v,j)=>plainCell(v,t.types[j]))),...(t.total?[t.total.map((v,j)=>plainCell(v,t.types[j]))]:[])]).concat([[landGrid.who()]])))
      if(kind==='xlsx'){if(!list.length)throw Error('Aucune ligne à exporter.');save(name+'.xlsx',landXport.xlsx({title:o.title,author:agency.name,mark:landGrid.who(),sheets:list.map(t=>({name:t.title,title:o.title+' · '+t.title+(o.subtitle?' · '+o.subtitle:''),heads:t.heads,types:t.types,rows:t.total?[...t.rows,t.total]:t.rows,notes:[t.formula,'Établi le '+fmtDate(today())+' par '+sessionUser.name].filter(Boolean)}))}),landXport.XLSX)}
      if(kind==='pptx')save(name+'.pptx',landXport.pptx({title:o.title,subtitle:o.subtitle,agency:agency.name,date:fmtDate(today()),author:sessionUser.name,mark:landGrid.who(),slides:[...(o.cards?.length?[{title:'Chiffres clés',cards:o.cards}]:[]),...(o.bars?.list.length?[{title:o.bars.title,bars:o.bars.list.slice(0,10).map(([n,v])=>[n,v,(o.bars.unit||fcfa)(v)])}]:[]),...list.map(t=>({title:t.title,note:t.formula,table:{heads:t.heads.slice(0,8),right:t.types.map((x,i)=>x==='t'?-1:i).filter(i=>i>=0),rows:[...t.rows.slice(0,110),...(t.total?[t.total]:[])].map(r=>r.slice(0,8).map((v,j)=>v===null||v===undefined||v===''?'—':t.types[j]==='t'?String(v):t.types[j]==='d'?fmtDate(v):t.types[j]==='p'?pct(v):nf(v,t.types[j]==='n'?2:0)))}}))]}),landXport.PPTX)
      if(kind==='pdf'){
        const line='style="border-bottom:1px solid #dde5e2;padding:4px;text-align:left"',right='style="border-bottom:1px solid #dde5e2;padding:4px;text-align:right"'
        printSheet(o.title,`<header><strong>${esc(agency.name)}</strong><br><small>${esc([agency.address,agency.phone].filter(Boolean).join(' · '))}</small></header><h1>${esc(o.title)}</h1>${o.subtitle?`<p>${esc(o.subtitle)}</p>`:''}${o.cards?.length?`<p>${o.cards.map(([v,n])=>esc(n)+' : <strong>'+esc(v)+'</strong>').join('<br>')}</p>`:''}${list.map(t=>`<h2>${esc(t.title)}</h2><table style="width:100%;border-collapse:collapse"><thead><tr>${t.heads.map((h,i)=>`<th ${t.types[i]==='t'?line:right}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${[...t.rows.slice(0,1500),...(t.total?[t.total]:[])].map(r=>`<tr>${r.map((v,i)=>`<td ${t.types[i]==='t'?line:right}>${show(v,t.types[i])}</td>`).join('')}</tr>`).join('')}</tbody></table>${t.formula?`<p><small>${esc(t.formula)}</small></p>`:''}`).join('')}<p style="margin-top:24px">Établi le ${fmtDate(today())} par ${esc(sessionUser.name)}</p>`)
      }
    }catch(e){toast(e.message,'error')}
  }
  const csvOut=(name,text)=>{landGrid.trace(name,'\ufeff'+text);officeKit.download(name,text)}
  function save(name,bytes,type){landGrid.trace(name,bytes);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
  // Période commune aux écrans de gestion.
  const span={kind:'annee',from:'',to:''}
  function period(){
    const d=today(),y=d.slice(0,4),q=Math.floor((+d.slice(5,7)-1)/3)*3+1
    if(span.kind==='libre'&&span.from&&span.to&&span.from<=span.to)return [span.from,span.to]
    return {mois:[d.slice(0,8)+'01',addDays(addMonths(d.slice(0,8)+'01',1),-1)],trimestre:[y+'-'+String(q).padStart(2,'0')+'-01',addDays(addMonths(y+'-'+String(q).padStart(2,'0')+'-01',3),-1)],passe:[(y-1)+'-01-01',(y-1)+'-12-31']}[span.kind]||[y+'-01-01',y+'-12-31']
  }
  const said=([a,b])=>'Du '+fmtDate(a)+' au '+fmtDate(b)
  const periodBar=()=>{const [a,b]=period();return `<div class="lpi-bar rp-period"><label>Période<select data-span>${opts([['mois','Ce mois'],['trimestre','Ce trimestre'],['annee','Cette année'],['passe','L’an dernier'],['libre','Dates au choix']],span.kind)}</select></label>${span.kind==='libre'?`<label>Du<input type="date" data-from value="${a}"></label><label>Au<input type="date" data-to value="${b}"></label>`:`<p class="rp-said">${said([a,b])}</p>`}</div>`}
  function bindPeriod(root,again){
    const s=root.querySelector('[data-span]');if(!s)return
    s.onchange=()=>{const [a,b]=period();span.kind=s.value;if(s.value==='libre')Object.assign(span,{from:a,to:b});again();document.querySelector('[data-span]')?.focus()}
    for(const k of ['from','to']){const i=root.querySelector('[data-'+k+']');if(i)i.onchange=()=>{if(!i.value)return;const next={...span,[k]:i.value};if(next.from>next.to)return toast('La date de début suit la date de fin.','error');span[k]=i.value;again()}}
  }
  const tabs=(list,on,label)=>`<div class="ls-tabs" role="tablist" aria-label="${label}">${list.map(([k,n])=>`<button type="button" role="tab" data-tabs="${k}" aria-selected="${k===on}">${n}</button>`).join('')}</div>`
  // Écriture groupée : un seul envoi, tout ou rien. Le même identifiant est repris après une coupure, sans doublon.
  const waiting=new Map()
  async function commit(slot,ops){
    if(landGrid.pending())throw Error('Une saisie est encore en cours d’envoi. Réessayez dans un instant.')
    const body=JSON.stringify(ops),old=waiting.get(slot),key=old?.body===body?old.key:crypto.randomUUID();waiting.set(slot,{body,key});landGrid.own(key)
    const user=sessionUser,out=await api('land-rows',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify({ops})})
    waiting.delete(slot);if(user!==sessionUser)return out.rows
    const map=new Map(state.landRows.map(r=>[r.id,r]));for(const r of out.rows)r.deleted?map.delete(r.id):map.set(r.id,r)
    state.landRows=[...map.values()];landGrid.refreshed();window.cacheLogisState?.();return out.rows
  }
  const kit={nf,fcfa,pct,short,opts,money,data,table,bars,columns,exports,output,save,period,said,periodBar,bindPeriod,tabs,commit,show}

  // --- Écran Rapports ---------------------------------------------------------------------------------------------------------------
  const TABS=[['construire','Construire un rapport'],['resultat','Résultat et trésorerie'],['rentabilite','Rentabilité'],['equipes','Équipes'],['satisfaction','Satisfaction'],['agences','Agences'],['appareils','Appareils'],['indemnites','Indemnités'],['bailleurs','Bailleurs de fonds'],['alertes','Alertes']]
  const blank=()=>({source:can('factures')?'factures':'dossiers',mode:'groupes',measures:[{fn:'nombre'}],groups:[],filters:[],columns:[],sort:''})
  const first=()=>({tab:'construire',spec:blank(),zone:'groups',find:'',saved:null,by:'activite',project:''})
  let m=first(),owner=null
  const ZONES={measures:['Mesures','Ce que le rapport calcule',6],groups:['Regrouper par','Une ou deux rubriques',2],filters:['Filtres','Ce que le rapport retient',10],columns:['Colonnes','Ce que la liste affiche',30]}
  const sources=()=>landGrid.readable().filter(d=>!['rapports','segments'].includes(d.key)),source=()=>sources().find(d=>d.key===m.spec.source),rowsFrom=d=>d.native?(state[d.key]||[]).filter(r=>r.status!=='Inactif'):landGrid.ctx().rows(d.key)
  const fields=d=>d.columns.filter(c=>!(d.hide||[]).includes(c.key)&&!['contour','instantane'].includes(c.key))
  const col=(d,k)=>d.columns.find(c=>c.key===k),runReport=spec=>{const d=sources().find(x=>x.key===spec.source);return F.report(spec,{def:d,rows:d?rowsFrom(d):[],ctx:landGrid.ctx(),text:landGrid.text})}
  function add(zone,key){
    const d=source(),c=col(d,key),s=m.spec;if(!c)return
    if(s[zone].length>=ZONES[zone][2])return toast(ZONES[zone][0]+' : '+ZONES[zone][2]+' au maximum.','error')
    if(zone==='measures')s.measures=[...s.measures.filter(x=>x.fn!=='nombre'||s.measures.length>1),{fn:F.numeric(c)?'somme':'distinct',col:key}]
    else if(zone==='groups'){if(s.groups.some(g=>g.col===key))return toast('Ce champ est déjà choisi.');s.groups.push({col:key,...(c.type==='date'?{grain:'mois'}:{})})}
    else if(zone==='filters')s.filters.push({col:key,op:c.type==='date'||F.numeric(c)?'sup':'egal',value:''})
    else if(!s.columns.includes(key))s.columns.push(key)
    render();document.querySelector('[data-live]').textContent=c.label+' ajouté à '+ZONES[zone][0]
  }
  function zoneHtml(z){
    const d=source(),s=m.spec,item=(html,i,name)=>`<li>${html}<span class="rp-move">${s[z].length>1?`<button type="button" class="btn" data-shift="${z}:${i}:-1" ${i?'':'disabled'} aria-label="Monter ${esc(name)}">↑</button><button type="button" class="btn" data-shift="${z}:${i}:1" ${i<s[z].length-1?'':'disabled'} aria-label="Descendre ${esc(name)}">↓</button>`:''}<button type="button" class="btn" data-drop="${z}:${i}" aria-label="Retirer ${esc(name)}">Retirer</button></span></li>`
    const values=c=>c.options?.length?c.options:c.type==='bool'?['Oui']:c.type==='ref'||c.format==='tag'?[...new Set(rowsFrom(d).slice(0,3000).map(r=>landGrid.text(c,c.calc?d.calc[c.key](r,landGrid.ctx()):r[c.key])).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr')).slice(0,300):null
    const html={measures:(x,i)=>{const c=x.col&&col(d,x.col),name=c?.label||'Nombre de lignes';return item(`<label>${esc(name)}<select data-spec="measures:${i}:fn">${opts(Object.entries(F.FN).filter(([k])=>!c?['nombre','part'].includes(k):k!=='nombre'&&(F.numeric(c)||k==='distinct')),x.fn)}</select></label>`,i,name)},
      groups:(x,i)=>{const c=col(d,x.col);return item(c.type==='date'?`<label>${esc(c.label)}<select data-spec="groups:${i}:grain">${opts([['jour','Par jour'],['mois','Par mois'],['trimestre','Par trimestre'],['annee','Par année']],x.grain)}</select></label>`:`<b>${esc(c.label)}</b>`,i,c.label)},
      filters:(x,i)=>{const c=col(d,x.col),list=values(c),ops=Object.entries(F.OPS).filter(([k])=>['vide','rempli'].includes(k)||(c.type==='date'?['sup','inf','jours'].includes(k):F.numeric(c)?['sup','inf','egal'].includes(k):['egal','different','contient'].includes(k)));return item(`<label>${esc(c.label)}<select data-spec="filters:${i}:op">${opts(ops,x.op)}</select></label>${['vide','rempli'].includes(x.op)?'':`<label>Valeur${list&&['egal','different'].includes(x.op)?`<select data-spec="filters:${i}:value">${opts([['','Toutes'],...list.map(v=>[v,v])],x.value)}</select>`:`<input data-spec="filters:${i}:value" type="${c.type==='date'&&x.op!=='jours'?'date':'text'}" ${F.numeric(c)||x.op==='jours'?'inputmode="decimal"':''} maxlength="120" value="${esc(x.value)}">`}</label>`}`,i,c.label)},
      columns:(k,i)=>item(`<b>${esc(col(d,k).label)}</b>`,i,col(d,k).label)}[z]
    return `<section class="rp-zone" data-zone="${z}" aria-label="${ZONES[z][0]}"><h3>${ZONES[z][0]} <small>${ZONES[z][1]}</small></h3><ul>${s[z].map(html).join('')}</ul>${s[z].length?'':`<p>${z==='columns'?'Les premières colonnes du registre. Ajoutez un champ pour choisir.':'Déposez un champ ici, ou choisissez cette zone puis un champ.'}</p>`}</section>`
  }
  function build(){
    const d=source();if(!d){m.spec=blank();if(!source())return none('Aucun registre accessible.')}
    const s=m.spec,D=source(),zones=s.mode==='liste'?['columns','filters']:['measures','groups','filters'];if(!zones.includes(m.zone))m.zone=zones[0]
    const saved=landGrid.ctx().rows('rapports'),q=landSheets.plain(m.find),current=saved.find(r=>r.id===m.saved)
    return `<section class="ls-panel"><div class="lpi-bar"><label>Rapport enregistré<select data-open>${opts([['','Nouveau rapport'],...saved.map(r=>[r.id,r.nom])],m.saved)}</select></label><label>Registre<select data-source>${opts(sources().map(x=>[x.key,x.title]),s.source)}</select></label><label>Présentation<select data-mode>${opts([['groupes','Tableau calculé'],['liste','Liste des lignes']],s.mode)}</select></label>
      ${can('rapports','write')?`<button type="button" class="btn primary" data-save>${current?'Enregistrer les changements':'Enregistrer ce rapport'}</button>`:''}</div></section>
      <div class="rp-build"><section class="ls-panel rp-fields"><h2>Champs</h2><fieldset class="rp-pick"><legend>Ajouter à</legend>${zones.map(z=>`<label><input type="radio" name="zone" value="${z}" ${z===m.zone?'checked':''}> ${ZONES[z][0]}</label>`).join('')}</fieldset><label class="rp-find">Chercher un champ<input type="search" data-find value="${esc(m.find)}"></label>
      <div class="rp-chips">${fields(D).filter(c=>!q||landSheets.plain(c.label).includes(q)).map(c=>`<button type="button" draggable="true" data-field="${c.key}" title="${c.calc?'Champ calculé':'Champ saisi'}">${c.calc?'<em aria-hidden="true">ƒ</em> ':''}${esc(c.label)}</button>`).join('')||none('Aucun champ de ce nom.')}</div><p class="ls-note">Glissez un champ vers une zone. Au clavier ou au doigt : choisissez la zone, puis le champ.</p></section>
      <section class="ls-panel rp-zones">${zones.map(zoneHtml).join('')}${s.mode==='groupes'?`<label class="rp-sort">Classer par<select data-sort>${opts([['','Ordre conseillé'],['valeur','Plus grande valeur'],['nom','Nom']],s.sort)}</select></label>`:''}</section></div><p class="rp-hide" role="status" data-live></p><div class="rp-result" data-result>${results()}</div>`
  }
  const typeOf=u=>u==='FCFA'?'m':u==='%'?'p':'n'
  function results(){
    let r;try{r=runReport(m.spec)}catch(e){sheet=null;return `<section class="ls-panel"><p class="g-error" role="alert">${esc(e.message)}</p></section>`}
    const d=source(),name=landGrid.ctx().rows('rapports').find(x=>x.id===m.saved)?.nom||'Rapport · '+d.title,said_=m.spec.filters.filter(f=>f.value||['vide','rempli'].includes(f.op)).map(f=>col(d,f.col).label+' '+F.OPS[f.op]+' '+(f.value||'')).join(' ; ')
    if(r.list){const t={title:d.title,heads:r.list.heads,types:r.list.types,rows:r.list.rows,ids:d.native?null:r.list.ids.map(i=>d.key+':'+i),formula:r.formula};return exports({title:name,subtitle:said_,tables:[t]})+table(t)}
    const types=[...Array(r.groups).fill('t'),...r.units.map(typeOf)],rows=r.lines.map(l=>[...l.keys,...l.values]),t={title:name,heads:r.heads,types,rows:r.groups?rows:[r.total.values],total:r.groups&&r.lines.length>1?['Total',...Array(r.groups-1).fill(''),...r.total.values]:null,formula:r.formula},unit=v=>types[r.groups]==='m'?fcfa(v):types[r.groups]==='p'?pct(v):nf(v,2)
    const list=r.lines.filter(l=>l.values[0]!==null).map(l=>[l.keys.join(' · '),l.values[0]]),timed=r.groups===1&&col(d,m.spec.groups[0].col).type==='date'&&list.length>1&&list.length<=36&&list.every(x=>x[1]>=0)
    return exports({title:name,subtitle:said_,bars:r.groups?{title:r.heads[r.groups],list,unit}:null,cards:r.groups?null:r.heads.map((h,i)=>[r.total.values[i]===null?'—':types[i]==='m'?fcfa(r.total.values[i]):types[i]==='p'?pct(r.total.values[i]):nf(r.total.values[i],2),h]),tables:[t]})
      +(r.groups&&list.length>1?`<section class="ls-panel"><header><h2>${esc(r.heads[r.groups])}</h2><small>${list.length>12&&!timed?'Les 12 premiers sur '+list.length:''}</small></header>${timed?columns(list.map(([n,v])=>[n,[v]]),[r.heads[1]],unit):bars(list.slice(0,12),unit)}</section>`:'')+table(t)
  }
  function saveForm(){
    const c=landGrid.ctx().rows('rapports').find(r=>r.id===m.saved)
    officeKit.ask(c?'Enregistrer les changements':'Enregistrer ce rapport',`<label class="wide">Nom du rapport<input name="title" required maxlength="120" value="${esc(c?.nom||'')}"></label>${c?'<label class="ld-check wide"><input type="checkbox" name="copy"> Garder l’ancien et créer un nouveau rapport</label>':''}<p class="ls-note wide">Le modèle est partagé avec l’équipe. Chacun ne voit que les registres ouverts à son rôle.</p>`,'Enregistrer',async f=>{
      const cells={nom:f.title.value.trim(),source:m.spec.source,modele:JSON.stringify(m.spec)};F.checkSpec(m.spec,source())
      const [row]=await commit('rapport',[c&&!f.copy?.checked?{op:'set',id:c.id,cells}:{op:'add',sheet:'rapports',cells}]);m.saved=row.id;closeModal();toast('Rapport enregistré');render()
    })
  }

  // --- Résultat ---------------------------------------------------------------------------------------------------------------------
  function resultat(){
    if(!money())return none('Ces chiffres sont réservés aux comptes qui voient les finances.')
    const d=data(),[a,b]=period(),r=F.result(d,a,b),c=F.cash(d,a,b),q=F.receivables(d),p=F.payables(d),mon=F.monthly(d,a,b),names=new Map(d.contacts.map(x=>[x.id,x.name]))
    const who=(list,key)=>{const map=new Map();for(const x of list){const k=key(x)||'Non précisé';map.set(k,(map.get(k)||0)+x.montant)}return [...map].sort((x,y)=>y[1]-x[1])}
    const T1={title:'Compte de résultat simplifié',heads:['Rubrique','Poste','Montant (FCFA)','Calcul'],types:['t','t','m','t'],rows:[...r.lines.filter(l=>l.value||l.group!=='Charges générales').map(l=>[l.group,l.name,l.group==='Produits'?l.value:-l.value,l.formula]),['Marge brute','Produits − coûts directs',r.gross,'Marge brute ÷ produits : '+pct(r.rate)],['Résultat','Marge brute − charges générales',r.net,'Avant impôt et amortissement.']],count:said([a,b])}
    const T2={title:'Trésorerie',heads:['Compte','Au début','Entrées','Sorties','À la fin'],types:['t','m','m','m','m'],rows:c.rows.map(x=>[x.type+(x.since?' · solde relevé le '+fmtDate(x.since):' · sans solde relevé'),x.start,x.entrees,x.sorties,x.end]),total:['Total',c.start,c.entrees,c.sorties,c.end],formula:'Solde relevé + règlements reçus − frais, commandes, décomptes et commissions payés. '+c.notes.join(' '),empty:'Aucun mouvement. Ajoutez un compte et son solde relevé.'}
    const T3={title:'Créances et dettes par ancienneté',heads:['Ancienneté','Créances clients','Dettes fournisseurs'],types:['t','m','m'],rows:F.AGES.map((x,i)=>[x,q.ages[i][1],p.ages[i][1]]),total:['Total',q.total,p.total],formula:'Créances : reste dû des factures émises et des ventes signées. Dettes : commandes reçues non payées, décomptes validés, retenues de garantie et commissions dues.'}
    const T4={title:'Créances par client',heads:['Client','Reste dû'],types:['t','m'],rows:who(q.rows,x=>names.get(x.client))},T5={title:'Dettes par fournisseur',heads:['Fournisseur','Reste à payer'],types:['t','m'],rows:who(p.rows,x=>x.tiers)}
    return periodBar()+exports({title:'Rapport financier',subtitle:said([a,b]),cards:[[fcfa(r.income),'Produits'],[fcfa(r.gross),'Marge brute'],[fcfa(r.net),'Résultat'],[fcfa(c.end),'Trésorerie en fin de période'],[fcfa(q.total),'Créances clients'],[fcfa(p.total),'Dettes fournisseurs']],tables:[T1,T2,T3,T4,T5]})
      +`<div class="ls-kpis rp-six">${kpi('Produits',short(r.income)+' <em>FCFA</em>','Hors taxes et débours')}${kpi('Marge brute',short(r.gross)+' <em>FCFA</em>',pct(r.rate)+' des produits')}${kpi('Résultat',short(r.net)+' <em>FCFA</em>','Avant impôt',r.net<0?'bad':'')}${kpi('Trésorerie',short(c.end)+' <em>FCFA</em>',c.known?'En fin de période':'Aucun solde de départ',c.end<0?'bad':'')}${kpi('Créances clients',short(q.total)+' <em>FCFA</em>','Dont échues : '+short(q.late))}${kpi('Dettes',short(p.total)+' <em>FCFA</em>','Fournisseurs et commissions')}</div>
      ${r.waiting.count?`<p class="ls-warn">${r.waiting.count} frais à valider, soit ${fcfa(r.waiting.total)}. Ils ne sont pas dans le résultat.</p>`:''}
      ${mon.length>1?`<section class="ls-panel"><header><h2>Produits et charges par mois</h2><small>FCFA</small></header>${columns(mon.map(x=>[x.ym.slice(5)+'/'+x.ym.slice(2,4),[x.income,x.costs]]),['Produits','Charges'])}</section>`:''}${table(T1)}${table(T2)}<div class="lpi-bar">${register('comptes','Comptes de trésorerie')}${register('depenses','Frais')}${register('commandes','Commandes')}</div>${table(T3)}<div class="ls-cols">${table(T4,12)}${table(T5,12)}</div>`
  }
  function rentabilite(){
    if(!money())return none('Ces chiffres sont réservés aux comptes qui voient les finances.')
    const d=data(),[a,b]=period(),by=m.by,open=can('couts'),bar=`<div class="lpi-filters" role="group" aria-label="Analyser par">${[['activite','Par activité'],['commune','Par commune'],['dossier','Par dossier']].map(([k,n])=>`<button type="button" class="btn" data-by="${k}" aria-pressed="${k===by}">${n}</button>`).join('')}</div>`
    const rule='Marge = honoraires HT + ventes définitives − temps valorisé − frais − sous-traitance − travaux − commissions. Le temps vaut les heures × le coût horaire en vigueur ce jour-là.',T=by==='dossier'
      ?(list=>({title:'Rentabilité par dossier',heads:['Dossier','Honoraires HT','Heures','Temps valorisé','Frais','Sous-traitance','Marge','Marge (%)'],types:['t','m','n','m','m','m','m','p'],ids:list.map(x=>'dossiers:'+x.row.id),rows:list.map(x=>[x.row.objet,x.ca,x.heures,x.temps,x.frais,x.soustraitance,x.marge,x.taux]),missing:list.reduce((n,x)=>n+x.sansCout,0)}))(F.cases(d,a,b).sort((x,y)=>x.marge-y.marge))
      :(list=>({title:'Rentabilité par '+(by==='commune'?'commune':'activité'),heads:[by==='commune'?'Commune':'Activité','Honoraires HT','Ventes','Temps valorisé','Frais','Sous-traitance','Travaux','Commissions','Marge','Marge (%)'],types:['t','m','m','m','m','m','m','m','m','p'],rows:list.map(x=>[x.nom,x.ca,x.ventes,x.temps,x.frais,x.soustraitance,x.travaux,x.commissions,x.marge,x.taux]),missing:list.reduce((n,x)=>n+x.sansCout,0)}))(F.split(d,a,b,by))
    T.total=['Total',...T.heads.slice(1,-1).map((_,i)=>T.rows.reduce((n,r)=>n+(r[i+1]||0),0)),null];const at=T.heads.length-2;T.total[at+1]=(v=>v?T.total[at]/v*100:null)(by==='dossier'?T.total[1]:T.total[1]+T.total[2]);T.formula=rule+(by==='activite'?' Une pièce sans dossier suit la colonne Activité ; sans activité, elle reste « Non réparti ».':'')
    return periodBar()+bar+exports({title:T.title,subtitle:said([a,b]),bars:{title:'Marge',list:T.rows.map(r=>[r[0],r[at]]).sort((x,y)=>y[1]-x[1])},tables:[T]})+(T.missing?`<p class="ls-warn">${nf(T.missing,1)} heure(s) n’ont pas de coût horaire${open?'':' visible pour votre compte'} : la marge est donc surévaluée.</p>`:'')+(T.rows.length>1?`<section class="ls-panel"><header><h2>Marge</h2><small>FCFA</small></header>${bars(T.rows.map(r=>[r[0],r[at]]).sort((x,y)=>y[1]-x[1]).slice(0,12))}</section>`:'')+table(T)+`<div class="lpi-bar">${open?register('couts','Coûts horaires'):''}${register('temps','Feuilles de temps')}</div>`
  }
  function equipes(){
    const [a,b]=period(),list=F.teams(data(),a,b),T={title:'Temps moyen par dossier',heads:['Personne','Fonction','Heures','Dossiers','Terrain (h par dossier)','Dessin et calcul (h par dossier)','Retouches (%)','Missions terminées','Durée d’une mission (j)','Avec incident'],types:['t','t','n','n','n','n','p','n','n','n'],ids:list.map(x=>'personnel:'+x.row.id),rows:list.map(x=>[x.row.nom,x.row.fonction||'',x.heures,x.dossiers,x.leve,x.dessin,x.retouche,x.missions,x.duree,x.incidents]),formula:'Heures saisies ÷ dossiers différents, pour les tâches Levé et Déplacement, puis Dessin et Calcul. Une mission compte pour son chef de brigade.',empty:'Aucune heure ni mission terminée sur cette période.'}
    return periodBar()+exports({title:'Performance des équipes',subtitle:said([a,b]),tables:[T]})+table(T)+`<p class="ls-note">Un dossier difficile demande plus de temps. Regardez ces moyennes avec le chef d’équipe avant toute conclusion.</p><div class="lpi-bar">${register('temps','Feuilles de temps')}${register('missions','Missions')}</div>`
  }
  function satisfaction(){
    const [a,b]=period(),s=F.satisfaction(data(),a,b),T={title:'Motifs de réclamation',heads:['Motif','Réclamations','Part'],types:['t','n','p'],rows:s.motifs.map(([k,n])=>[k,n,s.reclamations?n/s.reclamations*100:0]),empty:'Aucune réclamation sur cette période.'},N={title:'Recommandation',heads:['Réponses','Nombre','Part'],types:['t','n','p'],rows:s.reponses?[['Promoteurs · 9 et 10',s.promoteurs],['Passifs · 7 et 8',s.passifs],['Détracteurs · 0 à 6',s.detracteurs]].map(([n,v])=>[n,v,v/s.reponses*100]):[],formula:'NPS = part des promoteurs − part des détracteurs, sur '+nf(s.reponses)+' réponse(s).',empty:'Aucune réponse à l’enquête. Envoyez-la depuis Relation client.'}
    return periodBar()+exports({title:'Satisfaction des clients',subtitle:said([a,b]),cards:[[s.note===null?'—':nf(s.note,1)+' / 10','Note moyenne'],[s.nps===null?'—':String(s.nps),'NPS'],[String(s.reclamations),'Réclamations']],bars:{title:'Motifs de réclamation',list:s.motifs,unit:nf},tables:[N,T]})+`<div class="ls-kpis">${kpi('Note moyenne',s.note===null?'—':nf(s.note,1)+' / 10',nf(s.notes)+' avis')}${kpi('Recommandation (NPS)',s.nps===null?'—':(s.nps>0?'+':'')+s.nps,nf(s.reponses)+' réponse(s), de −100 à +100')}${kpi('Réclamations ouvertes',s.ouvertes,s.retard?nf(s.retard)+' en retard':'Aucune en retard',s.retard?'bad':'')}${kpi('Délai de résolution',s.delai===null?'—':nf(s.delai,1)+' j','De la réception à la résolution')}</div>${s.reponses&&s.reponses<20?'<p class="ls-note">Moins de vingt réponses : l’indice varie beaucoup d’un avis à l’autre.</p>':''}<div class="ls-cols">${table(N)}<div class="ls-stack">${s.motifs.length?`<section class="ls-panel"><header><h2>Motifs</h2></header>${bars(s.motifs,nf)}</section>`:''}${table(T)}</div></div><div class="lpi-bar">${register('reclamations','Réclamations & satisfaction')}</div>`
  }
  function appareils(){
    const list=F.gear(data().ctx).sort((x,y)=>(x.resultat??Infinity)-(y.resultat??Infinity)),blind=list.filter(x=>x.cout===null).length
    const T={title:'Coût et rentabilité des appareils',heads:['Appareil','Jours d’emploi','Amorti','Entretien','Coût total','Coût par jour','Valeur d’un jour','Résultat'],types:['t','n','m','m','m','m','m','m'],ids:list.map(x=>'materiel:'+x.row.id),rows:list.map(x=>[x.row.nom,x.jours,x.amorti,x.entretien,x.cout,x.parJour,x.tarif,x.resultat]),formula:'Depuis l’achat. Jours d’emploi : missions en cours ou terminées et levés réalisés, un jour compté une seule fois. Coût : amortissement linéaire + entretiens hors garantie. Résultat : jours d’emploi × valeur d’un jour saisie sur la fiche − coût.',empty:'Aucun appareil dans le parc.'}
    return exports({title:'Rentabilité des appareils',subtitle:'Au '+fmtDate(today()),bars:{title:'Coût par jour d’emploi',list:list.filter(x=>x.parJour!==null).map(x=>[x.row.nom,x.parJour])},tables:[T]})+(blind?`<p class="ls-warn">${accord(blind,'appareil(s)')} sans prix, date d’achat ou durée d’amortissement : le coût n’est pas calculé.</p>`:'')+table(T)+`<div class="lpi-bar">${register('materiel','Parc topographique')}${register('entretiens','Entretiens')}${register('missions','Missions')}</div>`
  }
  function indemnites(){
    if(!can('indemnites'))return none('Ce registre est fermé à votre compte.')
    const ctx=data().ctx,ops=[...new Set(ctx.rows('indemnites').map(r=>r.operation||''))].sort((a,b)=>a.localeCompare(b,'fr'));if(!ops.length)return none('Aucune indemnité saisie. Ajoutez le sol, le bâti, les cultures et le préjudice par bénéficiaire.')+`<div class="lpi-bar">${register('indemnites','Indemnités')}${register('baremes','Barèmes')}</div>`
    if(!ops.includes(m.operation))m.operation=ops[0]
    const x=F.compensation(ctx,m.operation),name=m.operation||'Sans opération'
    const N={title:'Par nature de préjudice',heads:['Nature','Lignes','Indemnité','Dont payée'],types:['t','n','m','m'],rows:x.natures.map(r=>[r.nom,r.lignes,r.montant,r.paye]),total:['Total',x.rows.filter(r=>r.nature!=='Redevance annuelle').length,x.total,x.paid]}
    const P={title:'Par bénéficiaire',heads:['Bénéficiaire','Sol','Bâti','Cultures','Préjudice moral','Autres','Total','Accord','Payé'],types:['t','m','m','m','m','m','m','t','m'],rows:x.people.map(r=>[r.nom,r.Sol,r['Bâti'],r.Cultures,r['Préjudice moral'],r.autres,r.montant,r.accord?'Donné':'À recueillir',r.paye]),total:['Total',...['Sol','Bâti','Cultures','Préjudice moral','autres','montant'].map(k=>x.people.reduce((n,r)=>n+r[k],0)),'',x.paid]}
    const D={title:'Détail et justification',heads:['Libellé','Bénéficiaire','Nature','Quantité','Montant unitaire','État (%)','Total','Source'],types:['t','t','t','n','m','n','m','t'],ids:x.rows.map(r=>'indemnites:'+r.row.id),rows:x.rows.map(({row:r,nom,montant})=>{const b=ctx.rows('baremes').find(k=>k.id===r.bareme);return [r.objet,nom,r.nature,r.quantite??1,r.unitaire??b?.montant??null,r.etat??100,montant,[b&&b.libelle+' · '+b.source,r.justification].filter(Boolean).join(' · ')||'À préciser']}),formula:'Total = quantité × montant unitaire × taux d’état. Le montant unitaire vient du barème choisi ou de l’avis de l’expert.'}
    return `<div class="lpi-bar"><label>Opération<select data-operation>${opts(ops.map(o=>[o,o||'Sans opération']),m.operation)}</select></label></div>`+exports({title:'État des indemnités',subtitle:name+' · au '+fmtDate(today()),cards:[[fcfa(x.total),'Indemnité totale'],[fcfa(x.paid),'Déjà payée'],[fcfa(x.total-x.paid),'Reste à payer'],...(x.yearly?[[fcfa(x.yearly),'Redevances annuelles, hors total']]:[])],bars:{title:'Par nature',list:x.natures.map(r=>[r.nom,r.montant])},tables:[N,P,D]})
      +`<div class="ls-kpis">${kpi('Indemnité totale',short(x.total)+' <em>FCFA</em>',accord(x.people.length,'bénéficiaire(s)'))}${kpi('Déjà payée',short(x.paid)+' <em>FCFA</em>','Reste '+short(x.total-x.paid))}${kpi('À justifier',String(x.weak),'Ligne sans source ou en écart',x.weak?'bad':'')}</div>${x.unknown?`<p class="ls-warn">${accord(x.unknown,'ligne(s)')} sans montant : le total est incomplet.</p>`:''}`
      +table(N)+table(P)+table(D)+`<div class="lpi-bar">${register('indemnites','Indemnités')}${register('baremes','Barèmes')}</div><p class="ls-note">Cet état reprend vos saisies. L’indemnité définitive relève de l’autorité expropriante ou du juge.</p>`
  }
  function agences(){
    const [a,b]=period(),list=F.agencies(data(),a,b),cash=money(),T={title:'Comparaison des agences',heads:['Agence','Équipe','Dossiers en cours','En retard (%)','Obtenus',...(cash?['Encaissé','Produits','Coûts','Marge','Marge (%)']:[]),'Note sur 10'],types:['t','n','n','p','n',...(cash?['m','m','m','m','p']:[]),'n'],rows:list.map(x=>[x.nom,x.equipe,x.ouverts,x.retard,x.obtenus,...(cash?[x.encaisse,x.produits,x.couts,x.marge,x.taux]:[]),x.note===null?null:Math.round(x.note*10)/10]),formula:'Une pièce appartient à l’agence de la personne qui la suit : vendeur, responsable du dossier ou chef de mission. Renseignez la colonne Agence du registre Équipe.',empty:'Aucune agence. Renseignez la colonne Agence du registre Équipe.'}
    return periodBar()+exports({title:T.title,subtitle:said([a,b]),bars:cash?{title:'Produits',list:list.map(x=>[x.nom,x.produits])}:{title:'Dossiers en cours',list:list.map(x=>[x.nom,x.ouverts]),unit:nf},tables:[T]})+(list.length>1?`<section class="ls-panel"><header><h2>${cash?'Produits':'Dossiers en cours'}</h2></header>${cash?bars(list.map(x=>[x.nom,x.produits])):bars(list.map(x=>[x.nom,x.ouverts]),nf)}</section>`:'')+table(T)+`<div class="lpi-bar">${register('personnel','Équipe')}</div>`
  }
  const allowed=x=>!x.finance||money()
  // Réalisé d’un indicateur : mesure de l’application, ou valeur saisie.
  const achieved=(d,x)=>{const k=F.MEASURES.find(z=>z.key===x.mesure);return k?allowed(k)?F.measure(d,k.key,x.debut||'1900-01-01',x.fin||today()):null:x.constate??null}
  function bailleurs(){
    const d=data(),all=d.ctx.rows('indicateurs'),projects=[...new Set(all.map(x=>x.projet))].sort((x,y)=>x.localeCompare(y,'fr'));if(!projects.includes(m.project))m.project=projects[0]||''
    const list=all.filter(x=>x.projet===m.project).sort((x,y)=>(x.rang??999)-(y.rang??999)||x.id-y.id),val=x=>achieved(d,x)
    const T={title:'Cadre de suivi · '+m.project,heads:['Indicateur','Unité','Départ','Cible','Réalisé','Atteint (%)','Du','Au','Source de vérification'],types:['t','t','n','n','n','p','d','d','t'],ids:list.map(x=>'indicateurs:'+x.id),rows:list.map(x=>{const v=val(x),base=x.depart||0;return [x.nom,x.unite||F.MEASURES.find(k=>k.key===x.mesure)?.unite||'',x.depart??null,x.cible,v,v===null||x.cible===base?null:(v-base)/(x.cible-base)*100,x.debut||null,x.fin||null,x.preuve||(x.mesure?'Registres de l’application':'')]}),formula:'Atteint = (réalisé − départ) ÷ (cible − départ).',empty:'Aucun indicateur.'}
    const write=can('indicateurs','write')
    return `<div class="lpi-bar">${projects.length?`<label>Programme<select data-project>${opts(projects.map(p=>[p,p]),m.project)}</select></label>`:''}${write?`<button type="button" class="btn primary" data-indicator>${icon('plus',16)} Ajouter un indicateur</button>`:''}${register('formats','Formats des bailleurs')}${register('indicateurs','Registre')}</div>${projects.length?exports({title:T.title,subtitle:'Au '+fmtDate(today()),tables:[T]})+table(T):none('Ajoutez les indicateurs du cadre logique de votre bailleur : départ, cible et source de vérification.')}<p class="ls-note">Départ, cible, réalisé et source de vérification forment le cadre habituel d’un projet. Pour des colonnes imposées, saisissez-les dans Formats des bailleurs, puis exportez depuis Procédures foncières.</p>${landFunders.panel()}`
  }
  function indicatorForm(){
    officeKit.ask('Ajouter un indicateur',`<label class="wide">Programme et bailleur<input name="projet" required maxlength="200" value="${esc(m.project)}"></label><label class="wide">Indicateur<input name="nom" required maxlength="200"></label><label class="wide">Réalisé<select name="mesure"><option value="">Je le saisis</option>${opts(F.MEASURES.filter(allowed).map(x=>[x.key,x.nom+' ('+x.unite+')']))}</select></label><label>Réalisé saisi<input name="constate" inputmode="decimal"></label><label>Unité<input name="unite" maxlength="40"></label><label>Valeur de départ<input name="depart" inputmode="decimal"></label><label>Cible<input name="cible" inputmode="decimal" required></label><label>Du<input type="date" name="debut"></label><label>Au<input type="date" name="fin"></label><label class="wide">Source de vérification<input name="preuve" maxlength="200"></label>`,'Ajouter',async f=>{const cells={};for(const k of ['projet','nom','mesure','constate','unite','depart','cible','debut','fin','preuve'])if(f[k].value.trim())cells[k]=f[k].value;await commit('indicateur',[{op:'add',sheet:'indicateurs',cells:landSheets.clean('indicateurs',cells)}]);m.project=cells.projet.trim();closeModal();toast('Indicateur ajouté');render()})
  }
  const say=(v,u)=>v===null?'—':u==='FCFA'?fcfa(v):nf(v,1)+(u?' '+u:'')
  function alertes(){
    if(!can('veilles'))return none('Les alertes sont réglées par la direction.')
    const d=data(),list=d.ctx.rows('veilles'),write=can('veilles','write'),rows=list.map(x=>({x,w:F.watch(d,x,landGrid.all)}))
    return `<div class="lpi-bar">${write?`<button type="button" class="btn primary" data-watch>${icon('plus',16)} Créer une alerte</button>`:''}${register('veilles','Registre')}${register('seuils','Seuils de calcul')}</div>${rows.length?`<section class="ls-panel"><header><h2>Alertes</h2><small>${list.length}</small></header>${rows.map(({x,w})=>{const hit=F.crossed(x,w.value);return `<div class="ld-row"><button type="button" class="ph-link" data-edit="veilles:${x.id}">${esc(x.nom)}</button><small>${esc(w.nom)} : <b>${say(w.value,w.unite)}</b>, limite ${esc(x.sens.toLowerCase())} ${say(x.limite,w.unite)}. ${esc(w.formule)} Avis : ${esc((x.canal||'À l’écran').toLowerCase())}.</small>${tag(!x.actif?'mute':w.value===null?'mute':hit?'danger':'ok',!x.actif?'En pause':w.value===null?'Aucune donnée':hit?'Limite franchie':'Dans la limite')}</div>`}).join('')}</section>`:none('Aucune alerte. Créez-en une, par exemple si la trésorerie descend sous votre minimum.')}<p class="ls-note">Un avis part une seule fois, au franchissement. Il repart si la mesure revient dans la limite puis la franchit de nouveau. Sur un serveur permanent, le contrôle a lieu chaque minute. En ligne, il a lieu au passage programmé.</p>`
  }
  function watchForm(){
    const saved=landGrid.ctx().rows('rapports').filter(r=>{try{return JSON.parse(r.modele).mode!=='liste'}catch{return false}})
    const form=officeKit.ask('Créer une alerte',`<label class="wide">Mesure<select name="mesure"><optgroup label="Mesures">${opts(F.MEASURES.map(x=>[x.key,x.nom+' ('+x.unite+')']))}</optgroup>${saved.length?`<optgroup label="Total d’un rapport enregistré">${opts(saved.map(r=>['rapport:'+r.id,r.nom]))}</optgroup>`:''}</select></label><p class="ls-note wide" data-now></p><label>Alerter si elle est<select name="sens"><option>En dessous de</option><option>Au-dessus de</option></select></label><label>Limite<input name="limite" inputmode="decimal" required></label><label class="wide">Nom de l’alerte<input name="nom" required maxlength="120"></label><label>Avis<select name="canal"><option>À l’écran</option><option>Notification</option><option>Courriel</option><option>Notification et courriel</option></select></label><label>Courriel de l’équipe<input name="courriel" type="email" maxlength="200" autocomplete="off"></label>`,'Créer l’alerte',async f=>{const cells={};for(const k of ['nom','mesure','sens','limite','canal','courriel'])if(f[k].value.trim())cells[k]=f[k].value;const clean=landSheets.clean('veilles',{...cells,actif:true});landSheets.complete('veilles',clean);await commit('alerte',[{op:'add',sheet:'veilles',cells:clean}]);closeModal();toast('Alerte créée');render()})
    const f=form.elements,see=()=>{const w=F.watch(data(),{mesure:f.mesure.value},landGrid.all);form.querySelector('[data-now]').textContent='Valeur actuelle : '+say(w.value,w.unite)+'. '+w.formule;if(!f.nom.dataset.own)f.nom.value=w.nom};f.nom.oninput=()=>{f.nom.dataset.own='1'};f.mesure.onchange=see;see()
  }

  const VIEWS={construire:build,resultat,rentabilite,equipes,satisfaction,agences,appareils,indemnites,bailleurs,alertes}
  function render(){
    if(owner!==sessionUser){owner=sessionUser;m={...first(),tab:m.tab}}
    const y=document.querySelector('.rp-chips')?.scrollTop,root=mount(`${tabs(TABS,m.tab,'Rapports')}<div class="rp">${VIEWS[m.tab]()}</div>`,{...(m.tab==='bailleurs'?landFunders.actions(render):{}),
      tabs:k=>{m.tab=k;render();document.querySelector('.ls-tabs [aria-selected=true]')?.focus()},out:k=>output(k),by:k=>{m.by=k;render()},save:saveForm,indicator:indicatorForm,watch:watchForm,field:k=>{add(m.zone,k);document.querySelector(`[data-field="${k}"]`)?.focus()},
      drop:v=>{const [z,i]=v.split(':');m.spec[z].splice(+i,1);if(z==='measures'&&!m.spec.measures.length)m.spec.measures.push({fn:'nombre'});render();document.querySelector(`[data-zone="${z}"] button`)?.focus()},
      shift:v=>{const [z,i,n]=v.split(':').map((x,k)=>k?+x:x),list=m.spec[z];list.splice(i+n,0,...list.splice(i,1));render();(document.querySelector(`[data-shift="${z}:${i+n}:${n}"]:not(:disabled)`)||document.querySelector(`[data-shift="${z}:${i+n}:${-n}"]`))?.focus()}})
    bindPeriod(root,render)
    if(m.tab==='indemnites'){const p=root.querySelector('[data-operation]');if(p)p.onchange=()=>{m.operation=p.value;render()}}
    if(m.tab==='bailleurs'){const p=root.querySelector('[data-project]');if(p)p.onchange=()=>{m.project=p.value;render()};landFunders.bind(root,render)}
    if(m.tab!=='construire')return
    if(y)root.querySelector('.rp-chips').scrollTop=y
    const redo=()=>{root.querySelector('[data-result]').innerHTML=results()}
    root.onchange=e=>{
      const t=e.target,d=t.dataset
      if(d.open!==undefined){const r=landGrid.ctx().rows('rapports').find(x=>x.id===+t.value);if(!r){m.saved=null;m.spec=blank()}else try{const spec=JSON.parse(r.modele),def=sources().find(x=>x.key===spec.source);if(!def)throw Error('Ce rapport porte sur un registre fermé à votre compte.');F.checkSpec(spec,def);m.spec={...blank(),...spec};m.saved=r.id}catch(err){toast(err.message,'error')}return render()}
      if(d.source!==undefined){m.spec={...blank(),source:t.value,mode:m.spec.mode};m.saved=null;return render()}
      if(d.mode!==undefined){m.spec.mode=t.value;return render()}
      if(d.sort!==undefined){m.spec.sort=t.value;return redo()}
      if(t.name==='zone'){m.zone=t.value;return}
      if(d.spec){const [z,i,k]=d.spec.split(':');m.spec[z][i][k]=t.value;if(z==='filters'&&k==='op'){m.spec.filters[i].value='';render();document.querySelector(`[data-spec="${d.spec}"]`)?.focus()}else redo()}
    }
    // Une frappe est gardée tout de suite : l’écran peut être redessiné entre deux touches.
    root.oninput=e=>{const d=e.target.dataset;if(d.find!==undefined){m.find=e.target.value;const q=landSheets.plain(m.find);for(const b of root.querySelectorAll('[data-field]'))b.hidden=!!q&&!landSheets.plain(b.textContent).includes(q)}if(d.spec&&e.target.tagName==='INPUT'){const [z,i,k]=d.spec.split(':');m.spec[z][i][k]=e.target.value}}
    root.ondragstart=e=>{const b=e.target.closest('[data-field]');if(b){e.dataTransfer.setData('text/plain',b.dataset.field);e.dataTransfer.effectAllowed='copy'}}
    const over=on=>{for(const z of root.querySelectorAll('.rp-zone'))z.classList.toggle('over',z===on)}
    root.ondragover=e=>{const z=e.target.closest('.rp-zone');over(z);if(z)e.preventDefault()}
    root.ondragend=()=>over(null)
    root.ondrop=e=>{const z=e.target.closest('.rp-zone');if(!z)return;e.preventDefault();over(null);add(z.dataset.zone,e.dataTransfer.getData('text/plain'))}
  }
  landPilot.add({'foncier-rapports':render})
  // Carte du tableau de bord : seules les limites franchies.
  const crossed=()=>{if(!can('veilles'))return [];const d=data();return d.ctx.rows('veilles').filter(x=>x.actif).map(x=>({x,w:F.watch(d,x,landGrid.all)})).filter(({x,w})=>F.crossed(x,w.value)).map(({x,w})=>[x.nom,w.nom+' : '+say(w.value,w.unite)])}
  globalThis.landReports={achieved,measures:()=>F.MEASURES.filter(allowed),kit,crossed,tab(k){m.tab=k;go('foncier-rapports')},reset(){m=first();owner=null;waiting.clear()}}
})()
