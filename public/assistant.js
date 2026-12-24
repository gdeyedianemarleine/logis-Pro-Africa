// Assistant · recherche dans les textes du cabinet, réponses citées et brouillons par le modèle de l’agence.
;(()=>{
  const {mount,none,tag}=landPilot.kit,{post,keep,submit,ask,when,tabs,checked}=officeKit
  let tab='textes',data=null,owner=null,memory={},found=null,records=[],chosen=new Map(),seen=null,draft=null,rewritten=null,working=''
  const lead=()=>['manager','superadmin'].includes(sessionUser?.role)&&!sessionUser.restrictions?.includes('readOnly')
  const act=async(body,done)=>{data=await post('assistant',body);if(done)toast(done);return data}
  const error='<p class="g-error wide" role="alert"></p>'
  const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  const mark=(text,terms)=>text.split(/([\p{L}\p{N}]+)/u).map(w=>terms?.some(t=>t.length>2&&fold(w).startsWith(t)||fold(w)===t)?`<mark>${esc(w)}</mark>`:esc(w)).join('')
  const busy=label=>`<p class="ls-none" role="status">${label}</p>`
  const unsure=list=>list?.length?`<p class="ls-warn" role="alert">${icon('alert',16)} Nombres absents des sources, à vérifier : ${esc(list.join(', '))}</p>`:''
  async function load(){
    const user=sessionUser
    try{const next=await api('assistant');if(user!==sessionUser||page!=='assistant-ia')return;data=next;if(!document.activeElement?.matches?.('.lpi :is(input,textarea,select)'))draw()}
    catch(e){if(page==='assistant-ia'&&user===sessionUser)mount(`${none(esc(e.message))}<button type="button" class="btn" data-again>Réessayer</button>`,{again:render})}
  }
  function render(){
    if(owner!==sessionUser){owner=sessionUser;data=null;memory={};found=draft=seen=rewritten=null;records=[];chosen=new Map();tab='textes'}
    data?draw():mount('<p class="ls-none" role="status">Chargement…</p>');load()
  }
  const passage=(d,i,terms)=>`<article class="ls-panel as-passage" id="as-${i}"><header><h2>${i?`[${i}] `:''}${esc(d.label)}</h2><small>${esc(d.title)}</small></header><blockquote>${mark(d.text,terms)}</blockquote><small class="ls-note">${esc([d.reference,d.dated&&'texte du '+fmtDate(d.dated),'source : '+d.source,'importé le '+when(d.added)].filter(Boolean).join(' · '))}</small></article>`
  function texts(){
    const m=data.model,f=found
    return `<section class="ls-panel"><form class="ls-fields" data-keep="question"><label class="wide">Votre question ou des mots du texte<input name="question" required maxlength="500" placeholder="Délai pour contester une décision"></label>${error}<div class="ls-exports wide"><button class="btn primary" value="search">${icon('search',16)} Chercher les passages</button>${m?'<button class="btn" value="answer">Rédiger une réponse citée</button>':''}</div></form>
      <p class="ls-note">${m?`La réponse est rédigée par « ${esc(m.name)} » sur ${esc(m.host)}. Votre question et les passages trouvés lui sont transmis.`:'La recherche fonctionne sans modèle : elle affiche le passage exact. Aucune réponse n’est rédigée tant qu’aucun modèle n’est installé.'}</p></section>
      ${working==='question'?busy('Recherche en cours…'):!f?(data.texts.length?'':none('Aucun texte importé. Ajoutez vos lois et règlements dans Textes importés.')):`
        ${f.answer?`<section class="ls-panel"><header><h2>Réponse à vérifier</h2>${tag('warn','Rédigée par un modèle')}</header>${unsure(f.unsure)}<p class="as-answer">${esc(f.answer).replace(/\[(\d+)\]/g,(x,n)=>n<=f.found.length?`<button type="button" class="ls-link" data-see="${n}">[${n}]</button>`:x)}</p><p class="ls-note">Lisez les passages cités avant de conclure. Cette réponse ne remplace pas un conseil juridique.</p></section>`:f.why?`<p class="ls-warn" role="status">${icon('alert',16)} ${esc(f.why)}</p>`:''}
        ${f.found.length?f.found.map((d,i)=>passage(d,f.answer||f.why?i+1:0,f.terms)).join(''):f.why?'':none('Aucun passage trouvé dans les textes importés.')}`}`
  }
  function drafts(){
    const m=data.model
    if(!m)return `<section class="ls-panel"><header><h2>Aucun modèle installé</h2></header><p>La rédaction de brouillons demande un modèle libre installé par votre agence, par exemple avec Ollama. Rien n’est rédigé en son absence.</p>${lead()?'<div class="ls-exports"><button type="button" class="btn primary" data-tab="modele">Régler un modèle</button></div>':'<p class="ls-note">Demandez à la direction de le régler.</p>'}</section>`
    return `<div class="ls-cols"><section class="ls-panel"><header><h2>1. Choisir les fiches</h2><small>${chosen.size} sur 8</small></header><form class="ls-fields" data-keep="find"><label class="wide">Chercher une fiche<input name="q" type="search" maxlength="100" placeholder="Nom, dossier, lot"></label>${error}<button class="btn wide">Chercher</button></form>
      <div class="as-picks">${[...chosen.values()].map(r=>`<div class="ld-row"><span>${esc(r.label)}</span><small>${esc(r.type)}</small><span><button type="button" class="btn" data-drop="${esc(r.key)}">Retirer</button></span></div>`).join('')}${records.filter(r=>!chosen.has(r.key)).map(r=>`<div class="ld-row"><span>${esc(r.label)}</span><small>${esc(r.type)}</small><span><button type="button" class="btn" data-pick="${esc(r.key)}">Ajouter</button></span></div>`).join('')}</div></section>
      <section class="ls-panel"><header><h2>2. Demander le brouillon</h2></header><form class="ls-fields cm-text" data-keep="draft"><label class="wide">Document<select name="type"><option value="courrier">Courrier</option><option value="rapport">Rapport</option></select></label><label class="wide">Votre consigne<textarea name="wish" rows="4" required maxlength="1500" placeholder="Informer le client de l’avancement de son dossier"></textarea></label>${error}<button class="btn primary wide" ${chosen.size?'':'disabled'}>Voir les données transmises</button></form>
      <p class="ls-note">Téléphones, courriels, pièces d’identité et notes internes ne sont jamais transmis.</p></section></div>
      ${working==='draft'?busy('Rédaction en cours sur '+esc(m.host)+'…'):seen?`<section class="ls-panel"><header><h2>Données transmises à ${esc(m.host)}</h2></header>${seen.facts.map(f=>`<h3>${esc(f.title)}</h3><dl class="ls-facts">${f.values.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`).join('')}<p class="ls-note">Consigne : ${esc(seen.wish)}</p><div class="ls-exports"><button type="button" class="btn primary" data-write>Transmettre et rédiger</button><button type="button" class="btn" data-cancel>Annuler</button></div></section>`:''}
      ${draft&&!working?`<section class="ls-panel"><header><h2>Brouillon à relire</h2>${tag('warn','Rédigé par un modèle')}</header>${unsure(draft.unsure)}<form class="ls-fields cm-text" data-keep="text"><label class="wide">Texte<textarea name="body" rows="16">${esc(draft.draft)}</textarea></label></form><div class="ls-exports"><button type="button" class="btn primary" data-copy>${icon('copy',16)} Copier</button><button type="button" class="btn" data-print>${icon('print',16)} Imprimer</button></div><p class="ls-note">Modèle « ${esc(draft.model.name)} ». Le texte n’est ni enregistré ni envoyé.</p></section>`:''}`
  }
  function library(){
    return `<div class="ls-cols"><section class="ls-panel"><header><h2>Textes du cabinet</h2><small>${data.texts.length}</small></header>${data.texts.map(t=>`<div class="ld-row"><span>${esc(t.title)}</span><small>${esc([t.reference,t.dated&&fmtDate(t.dated)].filter(Boolean).join(' · '))}<br>Source : ${esc(t.source)} · ${accord(t.passages,'passage(s)')} · importé par ${esc(t.actor)}</small><span>${lead()?`<button type="button" class="btn" data-remove="${t.id}">Retirer</button>`:''}</span></div>`).join('')||none('Aucun texte importé.')}</section>
      ${lead()?`<section class="ls-panel"><header><h2>Importer un texte</h2></header><form class="ls-fields" data-keep="import"><label class="wide">Fichier PDF ou texte<input type="file" accept=".pdf,.txt,.md,application/pdf,text/plain"></label><label class="wide">Titre<input name="title" required maxlength="200"></label><label>Référence<input name="reference" maxlength="200"></label><label>Date du texte<input name="dated" type="date"></label><label class="wide">Source, avec l’adresse ou le numéro du Journal officiel<input name="source" required maxlength="300"></label><label class="wide">Contenu<textarea name="body" rows="10" required maxlength="900000"></textarea></label>${error}<button class="btn primary wide">Importer le texte</button></form><p class="ls-note">Vérifiez le contenu lu avant d’importer. L’application ne fournit aucun texte et ne vérifie pas s’il est à jour.</p></section>`:''}</div>`
  }
  function model(){
    const m=data.model
    return `<div class="ls-cols"><section class="ls-panel"><header><h2>Modèle de l’agence</h2>${tag(m?'ok':'mute',m?'Réglé':'Désactivé')}</header>${lead()?`<form class="ls-fields" data-keep="model"><label class="wide">Adresse du serveur<input name="url" type="url" required maxlength="300" placeholder="http://localhost:11434/v1" value="${esc(m?.url||'')}"></label><label class="wide">Nom du modèle<input name="model" required maxlength="120" placeholder="nom affiché par votre serveur" value="${esc(m?.name||'')}"></label><label class="wide">Jeton, si votre serveur en exige un<input name="token" type="password" autocomplete="new-password" maxlength="500" placeholder="${m?.token?'Inchangé si vide':''}"></label>${error}<div class="ls-exports wide"><button class="btn primary">Enregistrer le modèle</button>${m?`<button type="button" class="btn" data-check ${working?'disabled':''}>${working==='check'?'Essai en cours…':'Essayer le modèle'}</button><button type="button" class="btn" data-off>Désactiver</button>`:''}</div></form>`:none(m?esc(m.name)+' sur '+esc(m.host):'La direction n’a réglé aucun modèle.')}
      ${m?.tested?`<p>${tag(m.tested.ok?'ok':'danger',m.tested.ok?'Répond':'Échec')} ${when(m.tested.at)}</p><p class="ls-note">${esc(m.tested.reply)}</p>`:''}</section>
      <section class="ls-panel"><header><h2>Installation</h2></header><ol class="as-steps"><li>Installez un serveur compatible, comme Ollama, sur un ordinateur de l’agence.</li><li>Téléchargez un modèle dont la licence convient à votre usage.</li><li>L’exploitant inscrit l’adresse locale dans LOGIS_PRIVATE_HOSTS, par exemple localhost:11434.</li><li>Saisissez ici l’adresse et le nom du modèle, puis essayez-le.</li></ol><p class="ls-note">${data.cloud?'Version en ligne : le modèle doit avoir une adresse HTTPS publique et répondre en moins de 25 secondes. ':''}Aucune clé et aucun modèle ne sont fournis. L’application ne joint que cette adresse.</p></section></div>`
  }
  async function readPdf(file){
    const pdf=await import('/geo-pdf/pdf.min.mjs');pdf.GlobalWorkerOptions.workerSrc='/geo-pdf/pdf.worker.min.mjs'
    const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useWasm:false,useWorkerFetch:false,enableXfa:false,maxImageSize:16000000}),out=[]
    try{const doc=await task.promise;if(doc.numPages>400)throw Error('Ce PDF dépasse 400 pages. Importez-le en plusieurs parties.')
    for(let n=1;n<=doc.numPages;n++){const c=await (await doc.getPage(n)).getTextContent();out.push(c.items.map(i=>i.str+(i.hasEOL?'\n':'')).join(''))}
    return out.join('\n')}finally{await task.destroy()}
  }
  const run=async(kind,go)=>{working=kind;draw();try{await go()}finally{working='';if(page==='assistant-ia')draw()}}
  // Compte rendu d’une transcription et traduction, par le modèle de l’agence.
  function rewrite(){
    const m=data.model,s=memory.rewrite||={}
    if(!m)return drafts()
    return `<div class="ls-cols"><section class="ls-panel"><header><h2>Texte de départ</h2></header><form class="ls-fields cm-text" data-keep="rewrite"><label class="wide">Travail demandé<select name="job"><option value="minutes">Compte rendu d’une transcription</option><option value="en">Traduire en anglais</option><option value="fr">Traduire en français</option></select></label><label class="wide">Texte<textarea name="source" rows="12" required maxlength="12000">${esc(s.source||'')}</textarea></label>${error}<p class="ls-note wide">Ce texte part vers ${esc(m.host)}, avec tout ce qu’il contient. Retirez les données personnelles inutiles.</p><button class="btn primary wide">Envoyer au modèle</button></form></section>
      ${working==='rewrite'?busy('Traitement en cours sur '+esc(m.host)+'…'):rewritten?`<section class="ls-panel"><header><h2>Texte à relire</h2>${tag('warn','Rédigé par un modèle')}</header>${unsure(rewritten.unsure)}${rewritten.missing.length?`<p class="ls-warn">Nombres absents du résultat : ${esc(rewritten.missing.join(', '))}</p>`:''}<form class="ls-fields cm-text" data-keep="text"><label class="wide">Texte<textarea name="body" rows="16">${esc(rewritten.text)}</textarea></label><label class="wide as-read"><input type="checkbox" data-read> J’ai relu ce texte en entier</label></form><div class="ls-exports"><button type="button" class="btn primary" data-copy disabled>${icon('copy',16)} Copier</button><button type="button" class="btn" data-print disabled>${icon('print',16)} Imprimer</button></div></section>`:''}</div>`
  }
  const views={textes:texts,transformer:rewrite,brouillon:drafts,bibliotheque:library,modele:model}
  function draw(){
    if(page!=='assistant-ia')return
    const root=mount(tabs([['textes','Chercher dans les textes'],['brouillon','Rédiger un brouillon'],['transformer','Résumer et traduire'],['bibliotheque','Textes importés'],['modele','Modèle']],tab,'Assistant')+views[tab](),{
      tab:k=>{tab=k;draw()},see:n=>el('as-'+n)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth',block:'start'}),
      pick:k=>{if(chosen.size>=8)return toast('Huit fiches au plus.','error');chosen.set(k,records.find(r=>r.key===k));seen=null;draw()},drop:k=>{chosen.delete(k);seen=null;draw()},cancel:()=>{seen=null;draw()},
      write:()=>run('draft',async()=>{const s=seen;draft=await post('assistant-query',{action:'draft',type:s.type,wish:s.wish,records:s.records});delete memory.text;seen=null}).catch(e=>toast(e.message,'error')),
      copy:()=>navigator.clipboard.writeText(root.querySelector('form[data-keep=text] textarea').value).then(()=>toast('Brouillon copié'),()=>toast('Copie refusée par le navigateur.','error')),
      print:()=>printSheet('Brouillon à relire',`<p style="white-space:pre-line">${esc(root.querySelector('form[data-keep=text] textarea').value)}</p>`),
      remove:id=>{const t=data.texts.find(x=>x.id===+id);ask('Retirer ce texte ?',`<p class="wide">${esc(t.title)}</p>`,'Retirer le texte',async()=>{await act({action:'remove',id:+id},'Texte retiré');found=null;closeModal();draw()})},
      check:()=>run('check',()=>act({action:'test'})).catch(e=>toast(e.message,'error')),off:()=>ask('Désactiver le modèle ?','<p class="wide">La recherche dans les textes reste disponible.</p>','Désactiver le modèle',async()=>{await act({action:'unmodel'},'Modèle désactivé');delete memory.model;closeModal();draw()})})
    keep(root,memory)
    const on=(k,go)=>{const f=root.querySelector(`form[data-keep="${k}"]`);if(f)submit(f,go)}
    on('question',async(f,_,b)=>{const question=f.question.value,action=b.value||'search';await run('question',async()=>{found=null;found=await post('assistant-query',{action,question})}).catch(e=>toast(e.message,'error'))})
    on('find',async f=>{records=(await post('assistant-query',{action:'records',q:f.q.value})).records;if(!records.length)throw Error('Aucune fiche trouvée.');draw()})
    on('draft',async f=>{const s={type:f.type.value,wish:f.wish.value,records:[...chosen.keys()]};if(!s.records.length)throw Error('Choisissez au moins une fiche.');seen={...s,...await post('assistant-query',{action:'preview',records:s.records})};draw()})
    on('model',async f=>{await act({action:'model',url:f.url.value.trim(),model:f.model.value.trim(),token:f.token.value},'Modèle enregistré');delete memory.model;draw()})
    on('import',async f=>{await act({action:'import',title:f.title.value,reference:f.reference.value,dated:f.dated.value,source:f.source.value,body:f.body.value},'Texte importé');delete memory.import;found=null;draw()})
    on('rewrite',async f=>{const job=f.job.value,text=f.source.value;await run('rewrite',async()=>{rewritten=null;delete memory.text;rewritten=await post('assistant-query',job==='minutes'?{action:'minutes',text}:{action:'translate',to:job,text})}).catch(e=>toast(e.message,'error'))})
    const read=root.querySelector('[data-read]');if(read)read.onchange=()=>root.querySelectorAll('[data-copy],[data-print]').forEach(b=>{b.disabled=!read.checked})
    const text=root.querySelector('form[data-keep=text]');if(text)text.onsubmit=e=>e.preventDefault()
    const file=root.querySelector('input[type=file]')
    if(file)file.onchange=async()=>{
      const f=file.files[0],box=memory.import||={};if(!f)return
      const alert=root.querySelector('form[data-keep=import] [role=alert]');alert.textContent='Lecture du fichier…'
      try{const body=(/\.pdf$/i.test(f.name)?await readPdf(f):await f.text()).trim();if(body.length<40)throw Error('Aucun texte lisible. Un PDF scanné doit d’abord être lu par OCR.');box.body=body;box.title||=f.name.replace(/\.[^.]+$/,'').slice(0,200);if(tab==='bibliotheque')draw()}
      catch(e){alert.textContent=/OCR|400 pages/.test(e.message)?e.message:'Ce fichier ne peut pas être lu.'}
    }
  }
  landPilot.add({'assistant-ia':render})
})()
