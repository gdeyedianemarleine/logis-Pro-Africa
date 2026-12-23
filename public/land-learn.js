// Modèles statistiques explicables, entraînés sur les seules données de l’agence. Calculs purs, sur l’appareil.
// Chaque modèle donne son nombre d’exemples et son erreur mesurée sur des cas mis de côté. Il refuse de répondre s’il ne bat pas un repère simple.
;(()=>{
  const {sheets,plain,days,schedule,metres,addDays}=landSheets
  const num=v=>typeof v==='number'&&Number.isFinite(v)?v:0,has=v=>v!==undefined&&v!==null&&v!=='',sum=(l,f)=>l.reduce((n,x)=>n+f(x),0)
  const rank=(list,p)=>{const v=[...list].sort((a,b)=>a-b);return v.length?v[Math.max(0,Math.ceil(p*v.length)-1)]:null}
  const median=list=>{const v=[...list].sort((a,b)=>a-b),n=v.length;return n?n%2?v[(n-1)/2]:(v[n/2-1]+v[n/2])/2:null}
  const nf=(v,d=0)=>Number(v).toLocaleString('fr-FR',{maximumFractionDigits:d})
  const refusal=(count,need,why)=>({ready:false,count,need,why})

  // --- Régression linéaire régularisée --------------------------------------------------------------
  // Résolution de Cholesky ; rend l’inverse, utile à l’erreur « un cas mis de côté ».
  function inverse(A){
    const n=A.length,L=A.map(()=>Array(n).fill(0)),inv=A.map(()=>Array(n).fill(0))
    for(let i=0;i<n;i++)for(let j=0;j<=i;j++){let s=A[i][j];for(let k=0;k<j;k++)s-=L[i][k]*L[j][k];if(i===j){if(s<=1e-12)throw Error('Calcul impossible sur ces données.');L[i][i]=Math.sqrt(s)}else L[i][j]=s/L[j][j]}
    for(let c=0;c<n;c++){
      const y=Array(n).fill(0)
      for(let i=0;i<n;i++){let s=i===c?1:0;for(let k=0;k<i;k++)s-=L[i][k]*y[k];y[i]=s/L[i][i]}
      for(let i=n-1;i>=0;i--){let s=y[i];for(let k=i+1;k<n;k++)s-=L[k][i]*inv[k][c];inv[i][c]=s/L[i][i]}
    }
    return inv
  }
  // cases : [{x:{nom:nombre|texte|null},y}] · les textes deviennent des catégories, gardées à partir de trois cas.
  function design(cases){
    const names=[...new Set(cases.flatMap(c=>Object.keys(c.x)))],cols=[]
    for(const n of names){
      const vals=cases.map(c=>c.x[n]).filter(has)
      if(vals.some(v=>typeof v==='string')){const count=new Map();for(const v of vals)count.set(v,(count.get(v)||0)+1);for(const [v,k] of [...count].sort((a,b)=>b[1]-a[1]).slice(0,12))if(k>=3&&k<cases.length)cols.push({name:n,value:v,mean:k/cases.length,scale:1})}
      else if(vals.length>=cases.length/2){const m=sum(vals,Number)/vals.length,s=Math.sqrt(sum(vals,v=>(v-m)**2)/vals.length);if(s>1e-9)cols.push({name:n,mean:m,scale:s})}
    }
    return {cols,row:x=>[1,...cols.map(c=>c.value!==undefined?has(x[c.name])?(x[c.name]===c.value?1:0)-c.mean:0:has(x[c.name])?(x[c.name]-c.mean)/c.scale:0)]}
  }
  function ridge(cases){
    const d=design(cases),X=cases.map(c=>d.row(c.x)),y=cases.map(c=>c.y),p=X[0].length;let best=null
    for(const penalty of [.3,1,3,10,30]){
      const A=Array.from({length:p},(_,i)=>Array.from({length:p},(_,j)=>sum(X,r=>r[i]*r[j])+(i===j?i?penalty:1e-9:0))),inv=inverse(A),b=Array.from({length:p},(_,i)=>X.reduce((n,r,k)=>n+r[i]*y[k],0)),w=inv.map(r=>r.reduce((n,v,k)=>n+v*b[k],0))
      const left=X.map((r,k)=>{let h=0;for(let i=0;i<p;i++)for(let j=0;j<p;j++)h+=r[i]*inv[i][j]*r[j];return (y[k]-r.reduce((n,v,i)=>n+v*w[i],0))/Math.max(1e-6,1-h)}),score=sum(left,e=>e*e)
      if(!best||score<best.score)best={score,w,left}
    }
    return {...best,cols:d.cols,predict:x=>d.row(x).reduce((n,v,i)=>n+v*best.w[i],0),
      parts:x=>{const r=d.row(x);return d.cols.map((c,i)=>({name:c.name,value:c.value,effect:r[i+1]*best.w[i+1]})).filter(e=>Math.abs(e.effect)>.005)}}
  }
  // Grandeur positive apprise sur son logarithme : prix au m², durée. L’erreur est un écart relatif médian.
  function positive(cases,x,{need=20}={}){
    const list=cases.filter(c=>c.y>0)
    if(list.length<need)return refusal(list.length,need,'Il faut '+need+' cas complets. Vous en avez '+list.length+'.')
    const m=ridge(list.map(c=>({x:c.x,y:Math.log(c.y)}))),ys=list.map(c=>c.y),off=(guess,y)=>Math.abs(guess-y)/y
    const error=median(m.left.map((e,i)=>off(ys[i]*Math.exp(-e),ys[i]))),simple=median(ys.map((y,i)=>off(median(ys.filter((_,k)=>k!==i)),y)))
    const base={count:list.length,need,error,simple}
    if(!(error<simple))return {ready:false,...base,why:'Le modèle ne fait pas mieux que la simple médiane : aucune prévision affichée.'}
    const g=m.predict(x),groups=new Map();for(const e of m.parts(x))groups.set(e.name,(groups.get(e.name)||0)+e.effect)
    return {ready:true,...base,value:Math.exp(g),low:Math.exp(g+rank(m.left,.1)),high:Math.exp(g+rank(m.left,.9)),effects:[...groups].map(([name,e])=>({name,percent:(Math.exp(e)-1)*100})).filter(e=>Math.abs(e.percent)>=1).sort((a,b)=>Math.abs(b.percent)-Math.abs(a.percent)),missing:[...new Set(m.cols.filter(c=>!has(x[c.name])).map(c=>c.name))],unknown:Object.entries(x).filter(([n,v])=>typeof v==='string'&&!m.cols.some(c=>c.name===n&&c.value===v)&&m.cols.some(c=>c.name===n&&c.value!==undefined)).map(([,v])=>v)}
  }

  // --- 429 · Prix au m² ---------------------------------------------------------------------------------
  const nearest=(ctx,lat,lon)=>{if(!Number.isFinite(lat)||!Number.isFinite(lon))return null;const d=ctx.rows('reperes').filter(r=>Number.isFinite(r.lat)&&Number.isFinite(r.lon)).map(r=>metres([lat,lon],[r.lat,r.lon]));return d.length?Math.log(50+Math.min(...d)):null}
  const priceCase=(ctx,r)=>({'Commune':has(r.commune)?plain(r.commune):null,'Type':r.type||null,'Titre':r.titre||null,'Surface':r.surface>0?Math.log(r.surface):null,'Date':r.date?days('2020-01-01',r.date)/365:null,'Distance au repère le plus proche':nearest(ctx,r.lat,r.lon)})
  function price(ctx,ask){
    // Transactions observées seulement. Les prix demandés ne sont pas des ventes.
    const cases=ctx.rows('comparables').filter(r=>r.prix>0&&r.surface>0).map(r=>({x:priceCase(ctx,r),y:r.prix/r.surface}))
    return positive(cases,priceCase(ctx,{...ask,date:ask.date||ctx.today}))
  }

  // --- 434 · Délai d’un dossier ------------------------------------------------------------------------
  const load=(list,at)=>list.filter(d=>d.depot&&d.depot<=at&&(!d.obtenu||d.obtenu>at)&&d.etape!=='Abandonné').length
  const delayCase=(list,d)=>({'Commune':has(d.commune)?plain(d.commune):null,'Procédure':d.procedure||null,'Service':d.service||null,'Dossiers en cours au dépôt':d.depot?Math.log(1+load(list,d.depot)):null,'Date de dépôt':d.depot?days('2020-01-01',d.depot)/365:null})
  function delay(ctx,ask){
    const list=ctx.rows('dossiers'),done=list.filter(d=>d.depot&&d.obtenu&&d.obtenu>d.depot),waiting=list.filter(d=>d.depot&&!d.obtenu&&!['Obtenu','Remis','Abandonné'].includes(d.etape))
    const r=positive(done.map(d=>({x:delayCase(list,d),y:days(d.depot,d.obtenu)})),delayCase(list,{...ask,depot:ask.depot||ctx.today}))
    // Les dossiers encore ouverts ne sont pas comptés : s’ils sont anciens, le délai réel est plus long.
    const old=done.length?waiting.filter(d=>days(d.depot,ctx.today)>median(done.map(x=>days(x.depot,x.obtenu)))).length:0
    return {...r,waiting:waiting.length,old,load:load(list,ask.depot||ctx.today)}
  }

  // --- 439 · Risque de retard de paiement ----------------------------------------------------------------
  // accounts : [{id,label,first,dues:[{date,amount}],pays:[{date,amount}]}] · un même calcul pour les ventes et les loyers.
  const GRACE=30
  function facing(a,i,seen){
    const before=a.dues.slice(0,i).filter(d=>addDays(d.date,GRACE)<=seen),late=before.map(d=>+lateAt(a,a.dues.indexOf(d)))
    return {'Retards passés':late.length?sum(late,v=>v)/late.length:0,'Dernière échéance en retard':late.at(-1)||0,'Ancienneté':Math.log(1+i),'Montant':Math.log(1+a.dues[i].amount),'Premier versement':a.first||0}
  }
  function lateAt(a,i){const limit=addDays(a.dues[i].date,GRACE),owed=sum(a.dues.slice(0,i+1),d=>d.amount),paid=sum(a.pays.filter(p=>p.date<=limit),p=>p.amount);return paid<owed-1}
  const sigmoid=z=>1/(1+Math.exp(-Math.max(-30,Math.min(30,z))))
  function logistic(cases){
    const d=design(cases),X=cases.map(c=>d.row(c.x)),p=X[0].length;let w=Array(p).fill(0)
    for(let turn=0;turn<25;turn++){
      const q=X.map(r=>sigmoid(r.reduce((n,v,i)=>n+v*w[i],0))),g=w.map((v,i)=>X.reduce((n,r,k)=>n+r[i]*(cases[k].y-q[k]),0)-(i?v:0)),H=w.map((_,i)=>w.map((_,j)=>X.reduce((n,r,k)=>n+r[i]*r[j]*q[k]*(1-q[k]),0)+(i===j?i?1:1e-6:0))),step=inverse(H).map(r=>r.reduce((n,v,k)=>n+v*g[k],0))
      w=w.map((v,i)=>v+step[i]);if(Math.max(...step.map(Math.abs))<1e-7)break
    }
    return {predict:x=>sigmoid(d.row(x).reduce((n,v,i)=>n+v*w[i],0)),parts:x=>{const r=d.row(x);return d.cols.map((c,i)=>({name:c.name,effect:r[i+1]*w[i+1]})).filter(e=>Math.abs(e.effect)>.1).sort((a,b)=>b.effect-a.effect)}}
  }
  function unpaid(accounts,today){
    const list=accounts.filter(a=>a.dues.length),cases=list.flatMap(a=>a.dues.flatMap((d,i)=>d.amount>0&&addDays(d.date,GRACE)<=today?[{who:a.id,x:facing(a,i,d.date),y:+lateAt(a,i)}]:[]))
    const who=[...new Set(cases.map(c=>c.who))],late=sum(cases,c=>c.y),count=cases.length,info={count,accounts:who.length,late}
    if(count<60||who.length<15||late<10||count-late<10)return {ready:false,...info,why:'Il faut au moins 60 échéances passées, 15 payeurs, 10 retards et 10 paiements à l’heure. Vous avez '+count+' échéances, '+who.length+' payeurs et '+late+' retards.'}
    // Chaque payeur est jugé par un modèle qui ne l’a jamais vu.
    let ours=0,simple=0
    for(let f=0;f<5;f++){const out=new Set(who.filter((_,i)=>i%5===f)),learn=cases.filter(c=>!out.has(c.who)),test=cases.filter(c=>out.has(c.who));if(!learn.some(c=>c.y)||learn.every(c=>c.y))return {ready:false,...info,why:'Les retards viennent d’un trop petit nombre de payeurs.'};const m=logistic(learn),rate=sum(learn,c=>c.y)/learn.length;for(const c of test){ours+=(m.predict(c.x)-c.y)**2;simple+=(rate-c.y)**2}}
    ours/=count;simple/=count
    if(!(ours<simple*.98))return {ready:false,...info,error:ours,simple,why:'Le modèle ne fait pas mieux que le taux moyen de retard : aucun score affiché.'}
    const m=logistic(cases)
    const rows=list.flatMap(a=>{const i=a.dues.findIndex(d=>d.date>=today&&d.amount>0);if(i<0)return [];const x=facing(a,i,today);return [{id:a.id,label:a.label,due:a.dues[i],risk:m.predict(x),reasons:m.parts(x).filter(e=>e.effect>0).slice(0,2).map(e=>e.name)}]}).sort((a,b)=>b.risk-a.risk)
    return {ready:true,...info,error:ours,simple,rate:late/count,rows}
  }
  const saleAccounts=(ctx,name=r=>r.reference)=>ctx.rows('ventes').filter(v=>v.etat!=='Désistement'&&v.date&&v.prix>0).map(v=>({id:v.id,label:name(v),first:num(v.apport)/v.prix,dues:[{date:v.date,amount:num(v.apport)},...schedule(v)],pays:(ctx.index('reglements','vente').get(v.id)||[]).filter(p=>p.date).map(p=>({date:p.date,amount:num(p.montant)}))}))
  // Loyers : une échéance par mois appelé. Le calcul ne lit que les données locatives.
  function rentAccounts(state,today){
    const called=new Set((state.rentCalls||[]).filter(c=>!c.stale).map(c=>c.leaseId+'/'+c.month)),pays=new Map();for(const p of state.payments||[])if(p.date&&!p.rejectedAt&&called.has(p.leaseId+'/'+p.month)){if(!pays.has(p.leaseId))pays.set(p.leaseId,[]);pays.get(p.leaseId).push({date:p.date,amount:num(p.amount)})}
    const calls=new Map();for(const c of state.rentCalls||[]){if(c.stale)continue;if(!calls.has(c.leaseId))calls.set(c.leaseId,[]);calls.get(c.leaseId).push({date:c.dueDate,amount:num(c.amount)})}
    return (state.leases||[]).map(l=>({id:l.id,label:'',first:0,pays:pays.get(l.id)||[],dues:(()=>{const d=(calls.get(l.id)||[]).sort((a,b)=>a.date.localeCompare(b.date)),z=d.at(-1);if(z&&z.date<today&&(!l.end||l.end>today)){let next=z.date;while(next<today)next=landSheets.addMonths(next,1);d.push({date:next,amount:z.amount})}return d})()}))
  }

  // --- 445 · Dérive de budget et de délai ------------------------------------------------------------------
  function drift(ctx){
    const works=ctx.rows('travaux').filter(t=>t.budget>0),done=works.filter(t=>t.etat==='Réceptionné'&&t.engage>0),ratio=done.map(t=>t.engage/t.budget),need=10
    let budget
    if(done.length<need)budget={...refusal(done.length,need,'Il faut '+need+' postes réceptionnés avec budget et montant engagé. Vous en avez '+done.length+'.'),rows:[]}
    else{
      const same=k=>done.filter(t=>plain(t.poste)===plain(k)).map(t=>t.engage/t.budget),expect=k=>{const s=same(k);return s.length>=5?s:ratio}
      const error=median(done.map(t=>{const mine=done.filter(o=>o!==t),s=mine.filter(o=>plain(o.poste)===plain(t.poste)),use=(s.length>=5?s:mine).map(o=>o.engage/o.budget),r=t.engage/t.budget;return Math.abs(median(use)-r)/r}))
      budget={ready:true,count:done.length,need,error,rows:works.filter(t=>['À lancer','En cours','Suspendu'].includes(t.etat)).map(t=>{const s=expect(t.poste),mid=Math.max(num(t.engage),t.budget*median(s)),high=Math.max(num(t.engage),t.budget*rank(s,.8));return {row:t,expected:Math.round(mid),high:Math.round(high),over:s.filter(r=>r>1).length/s.length,base:s.length}}).filter(r=>r.high>r.row.budget).sort((a,b)=>b.high-b.row.budget-(a.high-a.row.budget))}
    }
    const files=ctx.rows('dossiers').filter(d=>d.depot&&d.objectif&&!d.obtenu&&!['Obtenu','Remis','Abandonné'].includes(d.etape)),probe=delay(ctx,{})
    const time=!probe.ready?{ready:false,why:probe.why,count:probe.count,rows:[]}:{ready:true,count:probe.count,error:probe.error,rows:files.map(d=>{const r=delay(ctx,d);return {row:d,expected:Math.max(Math.round(r.value),days(d.depot,ctx.today)),target:d.objectif}}).filter(r=>r.expected>r.target).sort((a,b)=>b.expected-b.target-(a.expected-a.target))}
    return {budget,time}
  }

  // --- 447 · Phrases sur tous les registres ---------------------------------------------------------------------
  const EMPTY=new Set('LE LA LES UN UNE DES DU DE D L A AU AUX ET OU EN DANS SUR POUR PAR AVEC SANS CE CES CETTE MOIS ANNEE SEMAINE QUI QUE QUEL QUELS QUELLE QUELLES SONT EST TOUS TOUTES TOUT TOUTE LISTE LISTER MONTRE MONTRER AFFICHE AFFICHER CHERCHE CHERCHER TROUVE TROUVER DONNE MOI MES NOS MON NOTRE JE VEUX VOIR FCFA XOF F M2 PLUS MOINS ENTRE DEPUIS AVANT APRES'.split(' '))
  const MONTHS=['JANVIER','FEVRIER','MARS','AVRIL','MAI','JUIN','JUILLET','AOUT','SEPTEMBRE','OCTOBRE','NOVEMBRE','DECEMBRE'],TIMES={MILLION:1e6,MILLIONS:1e6,MILLIARD:1e9,MILLIARDS:1e9,MILLE:1e3}
  const flat=s=>' '+String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replaceAll('Œ','OE').replace(/M²/g,'M2').replace(/(\d)[\s\u00a0\u202f](?=\d{3}(?!\d))/g,'$1').replace(/(\d),(\d)/g,'$1.$2').replace(/[^A-Z0-9./]+/g,' ').replace(/[./](?= |$)/g,'').trim()+' '
  const stem=w=>w.length>3?w.replace(/(S|X)$/,''):w
  function which(q,allowed){
    const words=new Set(q.trim().split(' ').map(stem));let best=null
    for(const k of allowed){const t=flat(sheets[k].title).trim().split(' ').filter(w=>!EMPTY.has(w)).map(stem),hit=t.filter(w=>words.has(w)).length,score=hit&&hit+hit/t.length;if(score&&(!best||score>best.score))best={key:k,score,words:t}}
    return best
  }
  function ask(ctx,text,{allowed=Object.keys(sheets),name=()=>''}={}){
    let q=flat(text);const found=which(q,allowed);if(!found)return null
    const def=sheets[found.key],read=[],tests=[],add=(l,f)=>{read.push(l);tests.push(f)},cut=s=>{q=q.replace(s,'  ').replace(/ {2,}/g,' ')}
    const used=q.trim().split(' ').filter(w=>found.words.includes(stem(w)));let left
    const money=def.columns.find(c=>c.type==='money'&&/^(total|montant|prix|budget|ht)$/.test(c.key))||def.columns.find(c=>c.type==='money'),area=def.columns.find(c=>/m²/.test(c.label)&&c.type==='num'),date=def.columns.find(c=>c.type==='date'&&!c.calc)||def.columns.find(c=>c.type==='date')
    const val=(r,c)=>ctx.get(found.key,c.key,r),N='(\\d+(?:\\.\\d+)?)',unit='(?: (MILLIONS?|MILLIARDS?|MILLE))?(?: DE)?(?: (M2|HA|FCFA|XOF|F))?'
    const limit=(sign,v,mult,u)=>{const land=/^(M2|HA)$/.test(u||''),c=land?area:money;if(!c)return;const n=Number(v)*(TIMES[mult]||1)*(u==='HA'?1e4:1);add(c.label+(sign>0?' plus de ':' moins de ')+nf(n),r=>has(val(r,c))&&(sign>0?val(r,c)>n:val(r,c)<n))}
    for(const m of [...q.matchAll(RegExp(' (PLUS|MOINS) DE '+N+unit+'(?= )','g'))]){limit(m[1]==='PLUS'?1:-1,m[2],m[3],m[4]);cut(m[0])}
    if(date){
      const at=r=>val(r,date)||'',iso=(d,m,y)=>y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0'),show=d=>d.split('-').reverse().join('/')
      for(const m of [...q.matchAll(/ (DEPUIS|AVANT|APRES)(?: LE)? (\d{1,2})\/(\d{1,2})\/(\d{4})(?= )/g)]){const d=iso(m[2],m[3],m[4]);add(date.label+' '+m[1].toLowerCase().replace('apres','après')+' le '+show(d),r=>at(r)&&(m[1]==='AVANT'?at(r)<d:m[1]==='DEPUIS'?at(r)>=d:at(r)>d));cut(m[0])}
      const mo=RegExp(' (?:EN |DE |D )?('+MONTHS.join('|')+')(?: (20\\d\\d))? ').exec(q)
      if(mo){const ym=(mo[2]||ctx.today.slice(0,4))+'-'+String(MONTHS.indexOf(mo[1])+1).padStart(2,'0');add(date.label+' en '+ym.slice(5)+'/'+ym.slice(0,4),r=>at(r).startsWith(ym));cut(mo[0])}
      else{const y=/ EN (20\d\d) /.exec(q);if(y){add(date.label+' en '+y[1],r=>at(r).startsWith(y[1]));cut(y[0])}}
      if(/ CE MOIS /.test(q)){add(date.label+' ce mois',r=>at(r).startsWith(ctx.today.slice(0,7)));cut(/ CE MOIS /)}
      if(/ CETTE ANNEE /.test(q)){add(date.label+' cette année',r=>at(r).startsWith(ctx.today.slice(0,4)));cut(/ CETTE ANNEE /)}
      if(/ CETTE SEMAINE /.test(q)){const w=addDays(ctx.today,-6);add('7 derniers jours',r=>at(r)>=w&&at(r)<=ctx.today);cut(/ CETTE SEMAINE /)}
    }
    // Valeurs de listes, états calculés et noms liés, réellement présents dans le registre.
    const rows=ctx.rows(found.key),values=[]
    for(const c of def.columns){if(!(c.type==='pick'||c.calc&&c.format==='tag'||c.type==='ref'||['commune','quartier','lotissement'].includes(c.key)))continue
      const seen=new Map();for(const r of rows){const v=val(r,c);if(has(v)&&!seen.has(v))seen.set(v,c.type==='ref'?name(c.ref,v):String(v))}
      if(c.options)for(const o of c.options)if(!seen.has(o))seen.set(o,String(o))
      for(const [v,n] of seen){const p=flat(n);if(p.trim().length>=3)values.push({c,v,n,p})}}
    values.sort((a,b)=>b.p.length-a.p.length);const by=new Map(),soft=s=>s.replace(/(ES|E|S|EES)(?= )/g,'')
    for(const x of values){const hit=q.includes(x.p)?x.p:null;if(hit||soft(q).includes(soft(x.p))&&x.p.trim().length>4){if(!by.has(x.c.key))by.set(x.c.key,{c:x.c,v:new Set(),n:[]});const b=by.get(x.c.key);b.v.add(x.v);b.n.push(x.n);if(hit)cut(hit.trimEnd())
      else for(const w of x.p.trim().split(' '))q=q.replace(RegExp(' '+w.replace(/(EES|ES|E|S)$/,'')+'(EES|ES|E|S)?(?= )'),'')}}
    // Une même valeur dans deux colonnes : l’une ou l’autre convient.
    for(const b of by.values())add(b.c.label+' : '+b.n.join(' ou '),r=>b.v.has(val(r,b.c)))
    left=q.trim().split(' ').filter(w=>w&&!EMPTY.has(w)&&!used.includes(w)&&!found.words.includes(stem(w)))
    return {sheet:found.key,read,left,rows:rows.filter(r=>tests.every(t=>t(r)))}
  }

  // --- 440 · Texte d’un contrat face à la fiche technique ----------------------------------------------------------
  function contract(text,plot,{owner='',place=[]}={}){
    const q=flat(text),out=[],row=(what,said,known,ok)=>out.push({what,said,known,ok}),same=(a,b)=>plain(a).replace(/[^A-Z0-9]/g,'').replace(/^0+/,'')===plain(b).replace(/[^A-Z0-9]/g,'').replace(/^0+/,'')
    const areas=[...q.matchAll(/ (\d+(?:\.\d+)?) (M2|METRES? CARRES?)(?= )/g)].map(m=>+m[1])
    for(const m of q.matchAll(/ (\d+) (?:HA|HECTARES?)(?: (\d+) (?:A|ARES?))?(?: (\d+) (?:CA|CENTIARES?))?(?= )/g))areas.push(+m[1]*1e4+(+m[2]||0)*100+(+m[3]||0))
    const base=plot.levee||plot.surface
    if(base){if(areas.length){const near=areas.reduce((a,b)=>Math.abs(b-base)<Math.abs(a-base)?b:a);row('Surface',[...new Set(areas)].map(a=>nf(a,2)+' m²').join(', '),nf(base,2)+' m²'+(plot.levee?' levés':' déclarés'),Math.abs(near-base)<1&&new Set(areas.map(Math.round)).size===1)}else row('Surface','Non trouvée',nf(base,2)+' m²',null)}
    for(const [key,re,what] of [['lot',/ LOTS?(?: (?:N|NO|NUMERO))? ([A-Z]?\d+[A-Z]?)(?= )/g,'Lot'],['ilot',/ ILOTS?(?: (?:N|NO|NUMERO))? ([A-Z]?\d+[A-Z]?)(?= )/g,'Îlot'],['numero',/ (?:TITRE FONCIER|TF|ACD|ARRETE|CPF)(?: (?:N|NO|NUMERO))? ([A-Z]?\d[A-Z0-9./]*)(?= )/g,'N° du titre']])if(has(plot[key])){
      const said=[...new Set([...q.matchAll(re)].map(m=>m[1]))];row(what,said.join(', ')||'Non trouvé',String(plot[key]),said.length?said.every(v=>same(v,plot[key])):null)}
    if(has(plot.commune)){const other=place.filter(c=>!same(c,plot.commune)&&q.includes(' '+flat(c).trim()+' ')),mine=q.includes(' '+flat(plot.commune).trim()+' ');row('Commune',mine?plot.commune+(other.length?', '+other.join(', '):''):other.join(', ')||'Non trouvée',plot.commune,mine?true:other.length?false:null)}
    if(plot.prix){const sums=[...q.matchAll(/ (\d{5,}) (?:FCFA|XOF|F|FRANCS?)(?= )/g)].map(m=>+m[1]);row('Prix',sums.map(v=>nf(v)+' FCFA').join(', ')||'Non trouvé',nf(plot.prix)+' FCFA',sums.length?sums.includes(plot.prix):null)}
    if(owner){const parts=flat(owner).trim().split(' ').filter(w=>w.length>1),ok=parts.length&&parts.every(w=>q.includes(' '+w+' '));row('Propriétaire',ok?owner:'Nom non trouvé en entier',owner,ok?true:null)}
    return out
  }

  // --- 446 · Champs proposés d’après les fiches semblables ---------------------------------------------------------------
  function suggest(ctx,sheet,cells){
    const def=sheets[sheet],rows=ctx.rows(sheet),open=def.inputs.filter(c=>!has(cells[c.key])&&!c.required&&['pick','num','money','ref','text'].includes(c.type)&&!/^(note|numero|reference|recepisse|lat|lon|motif|rejet)$/.test(c.key)),keys=def.inputs.filter(c=>has(cells[c.key])&&['pick','ref'].includes(c.type)),out=[]
    for(const c of open){let best=null
      for(const k of keys){const like=rows.filter(r=>r[k.key]===cells[k.key]&&has(r[c.key]));if(like.length<5)continue
        const n=new Map();for(const r of like)n.set(r[c.key],(n.get(r[c.key])||0)+1);const [value,count]=[...n].sort((a,b)=>b[1]-a[1])[0],share=(count-1)/(like.length-1)
        if(share>=.7&&(!best||share>best.share))best={key:c.key,label:c.label,type:c.type,ref:c.ref,value,share,count:like.length,from:k.label}}
      if(best)out.push(best)}
    return out
  }
  // --- 449 · Nature apprise des frais déjà classés chez le même fournisseur ------------------------------------------------
  function supplier(ctx,name){
    const p=plain(name||'').trim();if(p.length<3)return null
    const like=ctx.rows('depenses').filter(r=>r.nature&&plain(r.objet).startsWith(p));if(like.length<3)return null
    const n=new Map();for(const r of like)n.set(r.nature,(n.get(r.nature)||0)+1);const [nature,count]=[...n].sort((a,b)=>b[1]-a[1])[0];return count/like.length>=.7?{nature,count,total:like.length}:null
  }
  globalThis.landLearn=Object.freeze({ridge,positive,price,delay,unpaid,saleAccounts,rentAccounts,drift,ask,contract,suggest,supplier})
})()
