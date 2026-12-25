// Analyse d’images · tout se passe sur l’appareil. Le lecteur de texte est local, les autres contrôles sont des calculs.
;(()=>{
  const {mount,none,create,can}=landPilot.kit,V=landVision
  const first=()=>({tool:'document',file:null,img:null,scale:1,out:null,marks:[],lines:null,ring:null,tol:28,min:40,turn:0,sheet:1,sheets:1,ratio:'',fills:false,pile:[],at:0,link:''})
  let m=first(),owner=null
  const nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d})
  const TOOLS={
    document:{name:'Reconnaître un document',hint:'Photo nette d’un ACD, d’un titre, d’une CNI ou d’un certificat.',go:'Lire le document'},
    lot:{name:'Classer un lot',hint:'Jusqu’à 30 images ou PDF. Chaque fichier reçoit une nature et un nom proposés, à relire avant l’ajout.',go:null},
    facture:{name:'Facture fournisseur',hint:'Ticket de carburant, facture de matériel ou reçu.',go:'Lire la facture'},
    controle:{name:'Contrôle d’un scan',hint:'Recherche un tampon recopié, une zone retouchée ou un logiciel de retouche.',go:'Contrôler l’image'},
    plan:{name:'Plan papier vers DAO',hint:'Plan scanné bien contrasté. Les traits deviennent des lignes modifiables.',go:'Tracer les lignes'},
    pdf:{name:'PDF vers DAO',hint:'Plan PDF sorti d’un logiciel de dessin. Ses vraies lignes et ses textes deviennent modifiables.',go:'Extraire les lignes'},
    ortho:{name:'Parcelle sur orthophoto',hint:'Touchez l’intérieur du terrain : la zone de même teinte devient un contour.',go:null}
  }
  // Le lecteur PDF est local : aucun fichier ne sort de l’appareil.
  async function pdfPage(file,number,job,side=1600){
    const pdf=await import('/geo-pdf/pdf.min.mjs');pdf.GlobalWorkerOptions.workerSrc='/geo-pdf/pdf.worker.min.mjs'
    const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useWasm:false,useWorkerFetch:false,enableXfa:false,stopAtErrors:true,maxImageSize:16000000})
    try{const doc=await task.promise,p=await doc.getPage(Math.min(number,doc.numPages)),v0=p.getViewport({scale:1}),scale=side/Math.max(v0.width,v0.height);return await job(p,p.getViewport({scale}),pdf,doc,scale)}finally{await task.destroy()}
  }
  // Fichier image ou page PDF vers une toile, au plus « side » points de côté. Sert aussi au calage sur la carte.
  async function raster(file,sheet=1,side=1600){
    if(file.type==='application/pdf'){
      const canvas=document.createElement('canvas');let sheets=1
      await pdfPage(file,sheet,async(p,v,pdf,doc)=>{sheets=doc.numPages;canvas.width=Math.ceil(v.width);canvas.height=Math.ceil(v.height);await p.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport:v,background:'#fff',annotationMode:pdf.AnnotationMode.DISABLE}).promise},side)
      return {canvas,sheets,scale:null}
    }
    if(!/^image\//.test(file.type))throw Error('Image ou PDF requis.')
    const img=new Image(),url=URL.createObjectURL(file)
    try{img.src=url;try{await img.decode()}catch{throw Error('Image illisible. Essayez un fichier JPEG ou PNG.')}
      if(img.naturalWidth*img.naturalHeight>64e6)throw Error('Image trop grande : 64 millions de points au maximum.')
      const k=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*k));canvas.height=Math.max(1,Math.round(img.naturalHeight*k))
      const x=canvas.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,canvas.width,canvas.height);x.drawImage(img,0,0,canvas.width,canvas.height)
      return {canvas,sheets:1,scale:[canvas.width/img.naturalWidth,canvas.height/img.naturalHeight]}
    }finally{URL.revokeObjectURL(url)}
  }
  async function open(file,sheet=1){
    if(!file)return
    const turn=++m.turn
    try{
      const {canvas,sheets}=await raster(file,sheet)
      if(turn!==m.turn||page!=='foncier-images')return
      Object.assign(m,{file,sheet,sheets,texts:null,img:canvas,out:null,marks:[],lines:null,ring:null});render()
    }catch(e){if(turn===m.turn)toast(e.message,'error')}
  }
  const pixels=()=>m.img.getContext('2d',{willReadFrequently:true}).getImageData(0,0,m.img.width,m.img.height)
  const pause=()=>new Promise(r=>setTimeout(r,30))
  async function read(){const [r]=await LogisScan.recognize([m.img],t=>{const s=document.querySelector('[data-status]');if(s)s.textContent=t});return r}
  // Nature reprise des frais déjà classés chez ce fournisseur ; doublon signalé.
  const known=o=>{if(!can('depenses'))return o;const c=landGrid.ctx(),s=landLearn.supplier(c,o.fournisseur),title=[o.fournisseur,o.numero].filter(Boolean).join(' · '),twin=o.numero&&c.rows('depenses').find(r=>landSheets.plain(r.objet)===landSheets.plain(title));return {...o,nature:s?s.nature:o.nature,learned:s,twin:twin?.id||null}}
  const jobs={
    async document(){const r=await read(),c=V.classify(r.text),d=/\b(?:N[°O.º]+|NUM[EÉ]RO)\s*[:.]?\s*([A-Z0-9][A-Z0-9/ .-]{2,30}\d)/i.exec(r.text)?.[1]?.trim();return {text:r.text,confidence:r.confidence,type:c.type,list:c.list,numero:d||''}},
    async facture(){const r=await read();return {text:r.text,confidence:r.confidence,items:V.items(r.text),...(o=>({...known(o),...V.taxes(r.text,o.total)}))(V.invoice(r.text))}},
    async controle(){
      const k=Math.min(1,800/Math.max(m.img.width,m.img.height)),c=document.createElement('canvas');c.width=Math.round(m.img.width*k);c.height=Math.round(m.img.height*k)
      const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(m.img,0,0,c.width,c.height)
      const g=V.gray(x.getImageData(0,0,c.width,c.height)),dup=V.duplicates(g,c.width,c.height)
      // La compression ne se compare que sur l’image d’origine, jamais sur un PDF redessiné.
      let odd=[]
      if(m.file.type==='image/jpeg'){const G=V.gray(pixels()),again=new Image();again.src=m.img.toDataURL('image/jpeg',.85);await again.decode();const d=document.createElement('canvas');d.width=m.img.width;d.height=m.img.height;const y=d.getContext('2d',{willReadFrequently:true});y.drawImage(again,0,0);odd=V.uneven(G,V.gray(y.getImageData(0,0,d.width,d.height)),d.width,d.height)}
      const up=b=>({x:b.x/k,y:b.y/k,w:b.w/k,h:b.h/k})
      return {soft:V.software(new Uint8Array(await m.file.slice(0,65536).arrayBuffer())),dup:dup.map(d=>({from:up(d.from),to:up(d.to)})),odd}
    },
    async pdf(){
      if(m.file.type!=='application/pdf')throw Error('Choisissez un fichier PDF.')
      return pdfPage(m.file,m.sheet,async(p,v,pdf,doc,scale)=>{
        const T=v.transform,put=([x,y])=>[T[0]*x+T[2]*y+T[4],T[1]*x+T[3]*y+T[5]],paths=V.pdfLines(await p.getOperatorList(),pdf.OPS),items=(await p.getTextContent()).items
        if(!paths.length)throw Error('Aucune ligne dans ce PDF : c’est sans doute une image scannée. Utilisez « Plan papier vers DAO ».')
        m.unit=scale;m.paths=paths.map(l=>({fill:l.fill,points:l.points.map(put)}))
        m.texts=items.filter(t=>t.str?.trim()).slice(0,5000).map(t=>({text:t.str.trim(),at:put([t.transform[4],t.transform[5]]),up:put([t.transform[4]+t.transform[0],t.transform[5]+t.transform[1]]),size:Math.hypot(t.transform[2],t.transform[3])*scale}))
        keep();return {count:m.lines.length}
      })
    },
    async plan(){m.lines=V.vectorize(V.gray(pixels()),m.img.width,m.img.height,{min:m.min});return {count:m.lines.length}}
  }
  const keep=()=>{m.lines=m.paths.filter(l=>m.fills||!l.fill).map(l=>l.points)}
  async function run(){
    const b=document.querySelector('[data-run]'),s=document.querySelector('[data-status]'),turn=++m.turn,tool=m.tool;if(b)b.disabled=true;if(s)s.textContent='Analyse en cours…';await pause()
    try{const out=await jobs[tool]();if(turn!==m.turn||page!=='foncier-images'||tool!==m.tool)return;m.out=out;render()}
    catch(e){if(turn===m.turn){if(s)s.textContent='';if(b)b.disabled=false;toast(e.message,'error')}}
  }
  // --- Lot de documents · un fichier après l’autre, arrêt possible à tout moment ---
  const number_=t=>/\b(?:N[°O.º]+|NUM[EÉ]RO)\s*[:.]?\s*([A-Z0-9][A-Z0-9/ .-]{2,30}\d)/i.exec(t)?.[1]?.trim()||''
  const clean_=t=>t.replace(/[\\/:*?"<>|\p{Cc}]/gu,'-').replace(/\s+/g,' ').trim()
  async function textOf(file){
    if(file.type==='application/pdf'){
      const t=await pdfPage(file,1,async p=>(await p.getTextContent()).items.map(i=>i.str+(i.hasEOL?'\n':' ')).join(''));if(t.replace(/\s/g,'').length>40)return {text:t.slice(0,8000),how:'Texte du PDF'}
    }
    const {canvas}=await raster(file,1,2000),[r]=await LogisScan.recognize([canvas]);return {text:r?.text||'',how:'Lisibilité '+nf((r?.confidence||0)*100)+' %'}
  }
  async function pile(files){
    if(files.length>30)return toast('30 fichiers au maximum par lot.','error')
    const turn=++m.turn,mine=m;Object.assign(m,{img:null,out:null,at:0,busy:true,pile:files.map(file=>({file,nature:'Autre',nom:file.name.replace(/\.[^.]+$/,'').slice(0,120),on:true,how:'En attente'}))});render()
    for(const x of m.pile){
      if(turn!==mine.turn||m!==mine||page!=='foncier-images'||m.tool!=='lot')return
      try{
        if(x.file.size>25*1024*1024)throw Error('Plus de 25 Mo')
        const {text,how}=await textOf(x.file),c=V.classify(text);if(m!==mine||turn!==mine.turn)return
        x.sure=!!c.type;x.nature=sheetsHas('pieces','nature',c.type)?c.type:'Autre';x.numero=number_(text);x.how=how
        if(c.type&&!x.touched)x.nom=clean_([c.type,x.numero||x.nom].join(' · ')).slice(0,120)
      }catch(e){x.how=e.message;x.on=false}
      m.at++;if(page==='foncier-images'&&m.tool==='lot')render()
    }
    m.busy=false;if(page==='foncier-images'&&m.tool==='lot')render()
  }
  // Deux documents de même nom reçoivent un numéro : aucun fichier n’en écrase un autre.
  function named(){const used=new Map();return m.pile.filter(x=>x.on).map(x=>{const base=clean_(x.nom)||'Document',n=(used.get(base.toLowerCase())||0)+1;used.set(base.toLowerCase(),n);return {...x,nom:n>1?base+' ('+n+')':base}})}
  function pileView(){
    if(!m.pile.length)return none('Choisissez plusieurs fichiers à la fois. Rien ne quitte cet appareil.')
    const natures=landSheets.sheets.pieces.columns.find(c=>c.key==='nature').options,c=landGrid.ctx(),plots=can('parcelles')?c.rows('parcelles'):[],n=m.pile.filter(x=>x.on).length
    return `<section class="ls-panel"><header><h2>${m.busy?'Lecture '+Math.min(m.at+1,m.pile.length)+' sur '+m.pile.length:accord(m.pile.length,'document(s)')}</h2><small>${accord(m.pile.filter(x=>x.sure).length,'nature(s) reconnue(s)')}</small></header>
      <ul class="lx-pile">${m.pile.map((x,i)=>`<li><label class="lx-check"><input type="checkbox" data-pile="${i}:on" ${x.on?'checked':''} aria-label="Retenir ${esc(x.file.name)}"></label><div><small>${esc(x.file.name)} · ${esc(x.how)}</small><div class="lx-pair"><label>Nature<select data-pile="${i}:nature">${natures.map(v=>`<option ${v===x.nature?'selected':''}>${esc(v)}</option>`).join('')}</select></label><label>Nom<input data-pile="${i}:nom" maxlength="120" value="${esc(x.nom)}"></label></div></div></li>`).join('')}</ul>
      ${plots.length?`<label>Parcelle commune, facultatif<select data-link><option value="">Aucune</option>${plots.map(p=>`<option value="${p.id}" ${String(p.id)===m.link?'selected':''}>${esc(p.designation)}</option>`).join('')}</select></label>`:''}
      <p class="ls-note">Nature et nom sont proposés d’après le texte lu. Relisez chaque ligne. Le registre garde la fiche, pas le fichier : conservez vos originaux.</p>
      ${m.busy||!n?'':`<div class="ls-exports">${can('pieces','write')?`<button type="button" class="btn primary" data-keepall>Ajouter ${accord(n,'pièce(s)')}</button>`:''}${canExport()?'<button type="button" class="btn" data-zip>Télécharger les fichiers renommés (ZIP)</button>':''}</div>`}</section>`
  }
  const pileActs={
    keepall(){const list=named();landGrid.add('pieces',list.map(x=>({nom:x.nom,nature:x.nature,controle:'À contrôler',...(x.numero?{numero:x.numero.slice(0,200)}:{}),...(m.link?{parcelle:+m.link}:{}),note:'Fichier d’origine : '+x.file.name.slice(0,200)})));toast(accord(list.length,'pièce(s) ajoutée(s)'));m.pile=m.pile.filter(x=>!x.on);render()},
    async zip(){try{const files={};for(const x of named())files[x.nom+(/\.[a-z0-9]{2,5}$/i.exec(x.file.name)?.[0]||'')]=[new Uint8Array(await x.file.arrayBuffer()),{level:0}];landGrid.download('documents-classes-'+today()+'.zip',new Blob([fflate.zipSync(files)],{type:'application/zip'}),'application/zip')}catch(e){toast(e.message,'error')}}
  }
  // --- Calage et exports --------------------------------------------------------------------------------
  const number=v=>Number(String(v).replace(/[\s\u00a0\u202f]/g,'').replace(',','.'))
  const fit=()=>{const p=m.marks.filter(q=>q.x!==''&&q.y!==''&&Number.isFinite(number(q.x))&&Number.isFinite(number(q.y))).map(q=>({...q,x:number(q.x),y:number(q.y)}));if(p.length<2)return null;try{return V.calibrate(p)}catch(e){return {error:e.message}}}
  const ready=()=>{const c=fit();if(!c)throw Error('Placez au moins deux points de calage et saisissez leurs coordonnées UTM.');if(c.error)throw Error(c.error);return c}
  const name=()=>m.file.name.replace(/\.[^.]+$/,'').slice(0,60)
  // Nom proposé : nature, numéro lu et nom du fichier d’origine s’il apporte autre chose.
  const title=()=>m.out.type?[m.out.type,m.out.numero||name()].filter(Boolean).join(' · ').slice(0,120):name()
  const actions={
    piece:()=>create('pieces',{nom:title(),nature:sheetsHas('pieces','nature',m.out.type)?m.out.type:'Autre',numero:m.out.numero||undefined,controle:'À contrôler'}),
    depense:()=>create('depenses',{objet:[m.out.fournisseur,m.out.numero].filter(Boolean).join(' · ')||'Achat',nature:m.out.nature||'Autre',date:m.out.date||today(),montant:m.out.total||undefined,justificatif:true,taxe:m.out.coherent!==false&&m.out.tva||undefined,etat:'À valider',...(m.out.items.length?{note:lines_(m.out.items).slice(0,7900)}:{})}),
    signaler:()=>create('signalements',{numero:name(),nature:'Tampon ou signature suspect',date:today(),etat:'À vérifier',note:summary().join('\n')}),
    dxf(){
      if(!canExport())return toast('Export non autorisé pour ce compte.','error')
      let c=null;try{c=ready()}catch(e){if(m.marks.some(p=>p.x||p.y))return toast(e.message,'error')}
      const ratio=m.tool==='pdf'&&String(m.ratio).trim()?number(m.ratio):0
      if(!c&&ratio&&!(ratio>=1&&ratio<=1e6))return toast('Échelle attendue entre 1 et 1 000 000.','error')
      // Sur un PDF, un point vaut 1/72 de pouce : l’échelle du plan suffit pour retrouver les mètres.
      const k=ratio?.0254/72*ratio/m.unit:1,at=c?c.apply:([x,y])=>[x*k,(m.img.height-y)*k],texts=m.tool==='pdf'?m.texts.map(t=>{const p=at(t.at),q=at(t.up);return {text:t.text,at:p,size:t.size*(c?c.scale:k),angle:Math.atan2(q[1]-p[1],q[0]-p[0])*180/Math.PI}}):[]
      landGrid.download((m.tool==='pdf'?'plan-':'trace-')+today()+'.dxf',V.dxf(m.lines.map(l=>l.map(at)),texts),'application/dxf');toast(c?'Tracé exporté en UTM':ratio?'Tracé exporté en mètres, sans position':'Tracé exporté sans échelle')
    },
    parcelle(){try{const c=ready(),pts=m.ring.ring.map(c.apply),bad=landCore.defects(pts);if(bad.length)throw Error(bad[0]);create('parcelles',{designation:name(),levee:Math.round(landCore.area(pts)*10)/10,contour:pts.map((p,i)=>'B'+(i+1)+' ; '+p[0].toFixed(2)+' ; '+p[1].toFixed(2)).join('\n'),note:'Contour lu sur une image, à confirmer par un levé.'})}catch(e){toast(e.message,'error')}}
  }
  const lines_=list=>list.map(x=>x.designation+' : '+(x.quantite?nf(x.quantite,2)+' × '+nf(x.prix)+' = ':'')+nf(x.montant)+' FCFA').join('\n')
  // Les lignes sont comparées au hors taxe, ou au total quand la facture n’a pas de TVA.
  function basket(o){
    if(!o.items?.length)return ''
    const sum=o.items.reduce((n,x)=>n+x.montant,0),goal=[o.ht,o.total].filter(Boolean),fits=goal.some(g=>Math.abs(g-sum)<=1)
    return `<h3>${accord(o.items.length,'article(s) lu(s)')}</h3><div class="lx-scroll"><table class="lx-items"><thead><tr><th>Désignation</th><th>Qté</th><th>Prix</th><th>Montant</th></tr></thead><tbody>${o.items.map(x=>`<tr><td>${esc(x.designation)}</td><td>${x.quantite?nf(x.quantite,2):''}</td><td>${x.prix?nf(x.prix):''}</td><td>${nf(x.montant)}</td></tr>`).join('')}</tbody><tfoot><tr><th colspan="3">Total des lignes</th><td>${nf(sum)}</td></tr></tfoot></table></div>${goal.length?`<p class="${fits?'ls-note':'ls-warn'}">${fits?'Les lignes donnent bien le montant de la facture.':'Les lignes ne donnent pas le montant de la facture : une ligne a pu échapper à la lecture.'}</p>`:''}`
  }
  const sheetsHas=(s,k,v)=>landSheets.sheets[s].columns.find(c=>c.key===k).options.includes(v)
  const summary=()=>[...m.out.soft.map(s=>'Fichier passé par '+s+'.'),...m.out.dup.map((_,i)=>'Zone recopiée n° '+(i+1)+' : deux endroits de la page sont identiques.'),...(m.out.odd.length?['Compression inégale sur '+accord(m.out.odd.length,'zone(s)')+'.']:[])]
  function result(){
    const o=m.out,fact=list=>`<dl class="ls-facts">${list.map(([k,v])=>`<div><dt>${k}</dt><dd>${v===null||v===undefined||v===''?'À saisir':esc(v)}</dd></div>`).join('')}</dl>`,text=o?.text!==undefined?`<details><summary>Texte lu</summary><p class="ld-pre">${esc(o.text||'Aucun texte.')}</p></details>`:''
    if(m.tool==='document'&&o)return `<h2>${o.type?esc(o.type):'Nature non reconnue'}</h2><p class="ls-note">${o.type?'Proposition à confirmer sur l’original.':'Choisissez la nature dans la fiche.'} Lisibilité ${nf(o.confidence*100)} %.</p>${fact([['Nom proposé',title()],['Numéro lu',o.numero]])}${text}${can('pieces','write')?'<button type="button" class="btn primary" data-do="piece">Ajouter aux pièces</button>':''}`
    if(m.tool==='facture'&&o)return `<h2>${o.total?nf(o.total)+' FCFA':'Total non trouvé'}</h2><p class="ls-note">Comparez chaque valeur avec le papier avant d’enregistrer.</p>${o.twin?'<p class="ls-warn">Cette facture semble déjà enregistrée dans vos frais.</p>':''}${o.coherent===false?'<p class="ls-warn">Hors taxe et TVA ne donnent pas ce total. Relisez les montants.</p>':''}${o.learned?`<p class="ls-note">Nature reprise de ${o.learned.count} frais sur ${o.learned.total} chez ce fournisseur.</p>`:''}${fact([['Fournisseur',o.fournisseur],['Hors taxe',o.ht&&nf(o.ht)+' FCFA'],['TVA',o.tva&&nf(o.tva)+' FCFA'],['Numéro',o.numero],['NCC',o.ncc],['Date',o.date&&fmtDate(o.date)],['Nature',o.nature]])}${basket(o)}${text}${can('depenses','write')?'<button type="button" class="btn primary" data-do="depense">Préparer la dépense</button>':'<p class="ls-note">La comptabilité enregistre la dépense.</p>'}`
    if(m.tool==='controle'&&o){const s=summary();return `<h2>${s.length?accord(s.length,'indice(s) à examiner'):'Aucun indice trouvé'}</h2>${s.length?`<ul>${s.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}<p class="ls-note">${s.length?'Un logo répété ou une simple conversion peut aussi donner un indice. Comparez avec l’original.':'Cela ne prouve pas que le document est authentique. Vérifiez le titre auprès du service compétent.'}</p>${s.length&&can('signalements','write')?'<button type="button" class="btn primary" data-do="signaler">Ajouter aux documents signalés</button>':''}`}
    if(m.tool==='plan'&&m.lines)return `<h2>${accord(m.lines.length,'ligne(s) tracée(s)')}</h2><label>Longueur minimale (pixels)<input type="range" data-min min="10" max="200" step="5" value="${m.min}"></label><p class="ls-note">Augmentez la longueur pour retirer le texte et les petits signes.</p>${marks()}${m.lines.length?'<button type="button" class="btn primary" data-do="dxf">Exporter en DXF</button>':''}`
    if(m.tool==='pdf'&&m.lines)return `<h2>${accord(m.lines.length,'ligne(s) extraite(s)')}</h2><p>${accord(m.texts.length,'texte(s)')} dans le calque TEXTES.</p><label class="lx-check"><input type="checkbox" data-fills ${m.fills?'checked':''}> Garder le contour des surfaces pleines</label><label>Échelle du plan, 1/<input data-ratio inputmode="numeric" placeholder="500" value="${esc(m.ratio)}"></label><p class="ls-note">L’échelle suffit si le PDF est au format d’origine. Le calage donne en plus la position réelle.</p>${marks()}${m.lines.length?'<button type="button" class="btn primary" data-do="dxf">Exporter en DXF</button>':''}`
    if(m.tool==='ortho')return `${m.ring?`<h2>${accord(m.ring.ring.length,'sommet(s)')}</h2>${m.ring.edge?'<p class="ls-warn">La zone touche le bord de l’image : le contour est incomplet.</p>':''}`:'<p>Touchez l’intérieur du terrain sur l’image.</p>'}<label>Tolérance de teinte<input type="range" data-tol min="6" max="90" value="${m.tol}"></label>${marks()}${m.ring&&can('parcelles','write')?'<button type="button" class="btn primary" data-do="parcelle">Créer la parcelle</button>':''}`
    return none('Lancez l’analyse.')
  }
  function marks(){
    const c=fit()
    return `<fieldset class="lx-picks"><legend>Calage au terrain</legend><p class="ls-note">${m.placing?'Touchez maintenant le point sur l’image.':'Placez deux points connus ou plus, puis saisissez leurs coordonnées WGS 84 / UTM 30 Nord.'}</p>${m.marks.map((p,i)=>`<div class="lx-mark"><strong>${i+1}</strong><input data-mark="${i}:x" inputmode="decimal" aria-label="X du point ${i+1}" placeholder="X" value="${esc(p.x)}"><input data-mark="${i}:y" inputmode="decimal" aria-label="Y du point ${i+1}" placeholder="Y" value="${esc(p.y)}"><button type="button" class="btn" data-unmark="${i}" aria-label="Retirer le point ${i+1}">×</button></div>`).join('')}<button type="button" class="btn" data-place aria-pressed="${!!m.placing}">Placer un point</button><p role="status" data-fit>${fitText(c)}</p></fieldset>`
  }
  const fitText=c=>!c?'':c.error?esc(c.error):'1 pixel = '+nf(c.scale,3)+' m'+(c.rms===null?'. Ajoutez un troisième point pour contrôler le calage.':'. Écart moyen '+nf(c.rms,2)+' m.')+(m.ring&&m.tool==='ortho'?' Surface '+nf(landCore.area(m.ring.ring.map(c.apply)),1)+' m².':'')
  function paint(canvas){
    canvas.width=m.img.width;canvas.height=m.img.height
    const x=canvas.getContext('2d'),u=Math.max(1,m.img.width/700);x.drawImage(m.img,0,0)
    const box=(b,color)=>{x.strokeStyle=color;x.lineWidth=3*u;x.strokeRect(b.x,b.y,b.w,b.h)},path=(l,close)=>{x.beginPath();l.forEach((p,i)=>i?x.lineTo(...p):x.moveTo(...p));if(close)x.closePath()}
    if(m.tool==='controle'&&m.out){for(const d of m.out.dup){box(d.from,'#c2410c');box(d.to,'#c2410c')}for(const c of m.out.odd)box(c,'#7c3aed')}
    if(['plan','pdf'].includes(m.tool)&&m.lines){x.fillStyle='#ffffffb0';x.fillRect(0,0,canvas.width,canvas.height);x.strokeStyle='#0b6b4f';x.lineWidth=2*u;for(const l of m.lines){path(l);x.stroke()}}
    if(m.tool==='ortho'&&m.ring){path(m.ring.ring,true);x.fillStyle='#ffd54a55';x.fill();x.strokeStyle='#b42318';x.lineWidth=3*u;x.stroke();x.fillStyle='#b42318';for(const p of m.ring.ring){x.beginPath();x.arc(...p,4*u,0,7);x.fill()}}
    if(['plan','pdf','ortho'].includes(m.tool))m.marks.forEach((p,i)=>{x.fillStyle='#1d4ed8';x.beginPath();x.arc(p.px,p.py,9*u,0,7);x.fill();x.fillStyle='#fff';x.font='bold '+12*u+'px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(i+1,p.px,p.py)})
  }
  function select(){try{m.ring=V.region(pixels(),...m.seed,m.tol)}catch(e){m.ring=null;toast(e.message,'error')}render()}
  const pick=k=>{if(k!==m.tool)Object.assign(m,{tool:k,out:null,lines:null,placing:false,busy:false,turn:m.turn+1})}
  function render(){
    if(owner!==sessionUser){owner=sessionUser;m={...first(),tool:m.tool,turn:m.turn+1}}
    const t=TOOLS[m.tool]
    const root=mount(`<div class="ls-tabs" role="tablist" aria-label="Analyses">${Object.entries(TOOLS).map(([k,x])=>`<button type="button" role="tab" data-lens="${k}" aria-selected="${k===m.tool}">${x.name}</button>`).join('')}</div>
      <div class="lpi-bar">${m.tool==='lot'?`<label class="btn primary lx-file">${icon('up',16)} Choisir les fichiers<input type="file" data-files multiple accept="image/*,application/pdf"></label>${m.busy?'<button type="button" class="btn" data-halt>Arrêter la lecture</button>':''}`:`<label class="btn primary lx-file">${icon('up',16)} ${m.img?'Changer d’image':'Choisir une image'}<input type="file" data-image accept="image/*,application/pdf"></label>`}${m.img&&t.go?`<button type="button" class="btn" data-run>${t.go}</button>`:''}${m.img&&m.sheets>1?`<label>Page<select data-sheet>${Array.from({length:Math.min(m.sheets,200)},(_,i)=>`<option ${i+1===m.sheet?'selected':''}>${i+1}</option>`).join('')}</select></label>`:''}<span role="status" data-status></span></div>
      <p class="ls-note">${t.hint} L’image reste sur cet appareil.</p>${m.tool==='lot'?pileView():m.img?`<div class="ls-cols lx-cols"><section class="ls-panel"><canvas class="lx-image" role="img" aria-label="${esc(m.file.name)}"></canvas></section><section class="ls-panel">${result()}</section></div>`:none('Aucune image. Les résultats sont des propositions à relire, jamais une décision.')}`,{
      ...pileActs,halt:()=>{m.turn++;m.busy=false;render()},lens:k=>{pick(k);render()},run,do:k=>actions[k](),place:()=>{m.placing=!m.placing;render()},unmark:i=>{m.marks.splice(+i,1);render()}})
    const single=root.querySelector('[data-image]');if(single)single.onchange=e=>open(e.target.files[0])
    const many=root.querySelector('[data-files]');if(many)many.onchange=e=>{if(e.target.files.length)pile([...e.target.files])}
    root.querySelectorAll('[data-pile]').forEach(i=>i.onchange=()=>{const [n,k]=i.dataset.pile.split(':'),x=m.pile[n];x[k]=k==='on'?i.checked:i.value;if(k==='nom')x.touched=true;if(k==='on')render()})
    const link=root.querySelector('[data-link]');if(link)link.onchange=()=>{m.link=link.value}
    const c=root.querySelector('canvas')
    if(c){paint(c);c.onclick=e=>{
      const r=c.getBoundingClientRect(),p=[(e.clientX-r.left)/r.width*m.img.width,(e.clientY-r.top)/r.height*m.img.height]
      if(m.placing){m.marks.push({px:p[0],py:p[1],x:'',y:''});m.placing=false;render();const f=document.querySelector(`[data-mark="${m.marks.length-1}:x"]`);f?.focus({preventScroll:true})}
      else if(m.tool==='ortho'){m.seed=p;select()}
    }}
    root.querySelectorAll('[data-mark]').forEach(i=>i.oninput=()=>{const [n,k]=i.dataset.mark.split(':');m.marks[n][k]=i.value;root.querySelector('[data-fit]').innerHTML=fitText(fit())})
    const sheet=root.querySelector('[data-sheet]');if(sheet)sheet.onchange=()=>open(m.file,+sheet.value)
    const fills=root.querySelector('[data-fills]');if(fills)fills.onchange=()=>{m.fills=fills.checked;keep();render()}
    const ratio=root.querySelector('[data-ratio]');if(ratio)ratio.oninput=()=>{m.ratio=ratio.value}
    const min=root.querySelector('[data-min]');if(min)min.onchange=()=>{m.min=+min.value;run()}
    const tol=root.querySelector('[data-tol]');if(tol)tol.onchange=()=>{m.tol=+tol.value;m.seed?select():render()}
  }
  landPilot.add({'foncier-images':render})
  globalThis.landLens={raster,tool(k){pick(k);go('foncier-images')},reset(){m=first()}}
})()
