// Vente et relation client, côté serveur · options échues, attribution des demandes, alertes, enquêtes, terrains publiés et fusion de fiches.
// Rien n’est actif par défaut : la direction règle chaque automatisme dans Relation client.
import {createHash,randomBytes} from 'node:crypto'
import './public/land-core.js'
import './public/land-schema.js'
import './public/land-figures.js'

const S=globalThis.landSheets,F=globalThis.landFigures
const sha=v=>createHash('sha256').update(v).digest('hex')
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const TOKEN=/^\d{1,15}\.[a-f0-9]{48}$/,DAY=86400000,ROBOT={id:'automate',login:'Automate',name:'Tâche automatique',role:'manager'}
const TABLES={surveys:['trade_surveys',['id','contact','dossier','digest','created','author','closes','answered','row']],lots:['trade_lots',['lot','price','created','author']],merges:['trade_merges',['id','sheet','kept','removed','copy','moved','author','at']]}

export function landTrade(db,{list,batch,uses,agencyId=1,courier,push,drop=()=>{},clock=Date.now}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS trade_settings(id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS trade_surveys(id INTEGER PRIMARY KEY AUTOINCREMENT,contact INTEGER,dossier INTEGER,digest TEXT UNIQUE NOT NULL,created TEXT NOT NULL,author TEXT NOT NULL,closes INTEGER NOT NULL,answered TEXT,row INTEGER);
    CREATE TABLE IF NOT EXISTS trade_lots(lot INTEGER PRIMARY KEY,price INTEGER NOT NULL,created TEXT NOT NULL,author TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS trade_merges(id INTEGER PRIMARY KEY AUTOINCREMENT,sheet TEXT NOT NULL,kept INTEGER NOT NULL,removed INTEGER NOT NULL,copy TEXT NOT NULL,moved TEXT NOT NULL,author TEXT NOT NULL,at TEXT NOT NULL);`)
  const iso=()=>new Date(clock()).toISOString(),today=()=>iso().slice(0,10),ctx=()=>S.context(list('landRows'),today())
  const audit=(action,kind,id,actor)=>db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(action,kind,String(id),actor)
  const tx=fn=>{if(db.isTransaction)return fn();db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
  const settings=()=>({options:false,survey:false,assign:{active:false,people:[]},memory:{},...JSON.parse(db.prepare('SELECT data FROM trade_settings WHERE id=1').get()?.data||'{}')})
  const store=s=>db.prepare('INSERT OR REPLACE INTO trade_settings(id,data) VALUES(1,?)').run(JSON.stringify(s))
  const leader=u=>['manager','superadmin'].includes(u?.role)&&!(u.restrictions||[]).includes('exports')

  // --- Attribution des demandes : la commune d’abord, puis la personne qui a le moins de demandes ouvertes --------------------------
  function choose(row,people=settings().assign.people){
    const c=ctx(),town=S.plain(row.commune||''),active=people.filter(p=>c.rows('personnel').some(x=>x.id===p.id&&x.actif)),near=town?active.filter(p=>p.communes.some(k=>S.plain(k)===town)):[],pool=near.length?near:active.filter(p=>!p.communes.length)
    const open=c.rows('attentes').filter(a=>a.agent&&!['Satisfaite','Abandonnée'].includes(a.etat)),load=id=>open.filter(a=>a.agent===id)
    return pool.map(p=>({id:p.id,n:load(p.id).length,last:Math.max(0,...load(p.id).map(a=>a.id))})).sort((a,b)=>a.n-b.n||a.last-b.last||a.id-b.id)[0]?.id||null
  }
  // Appelé dans la transaction de l’écriture : la demande n’existe jamais sans son responsable.
  function after(ops,rows){
    const s=settings();if(!s.assign.active&&!s.survey)return rows
    return rows.map((r,i)=>{
      if(s.assign.active&&ops[i]?.op==='add'&&r.sheet==='attentes'&&!r.cells.agent){const id=choose(r.cells,s.assign.people);if(id)return batch([{op:'set',id:r.id,cells:{agent:id}}],'attribution-'+r.id,ROBOT).rows[0]}
      if(s.survey&&r.sheet==='dossiers'&&ops[i]?.op==='set'&&ops[i].cells?.etape==='Remis'&&r.cells.client&&!db.prepare('SELECT 1 FROM trade_surveys WHERE dossier=?').get(r.id)&&courier().allowed(r.cells.client,'dossier'))invite({dossier:r.id,mail:true},ROBOT)
      return r
    })
  }

  // --- Enquête de satisfaction -------------------------------------------------------------------------------------------------------
  function invite(data,user){
    const row=ctx().rows('dossiers').find(d=>d.id===data.dossier);check(row,'Dossier introuvable.',404);check(['Obtenu','Remis'].includes(row.etape),'Le dossier n’est pas encore livré.',409)
    const contact=list('contacts').find(c=>c.id===row.client&&!c.anonymizedAt);check(contact,'Ce dossier n’a pas de client.',409)
    check(!db.prepare('SELECT 1 FROM trade_surveys WHERE dossier=? AND answered IS NOT NULL').get(row.id),'Ce client a déjà répondu pour ce dossier.',409)
    const site=courier().siteUrl();if(data.mail){check(site,'Indiquez l’adresse publique de l’application dans Messagerie.',409);check(courier().allowed(contact.id,'dossier'),'Ce client n’a pas accepté le suivi par courriel.',409)}
    return tx(()=>{
      db.prepare('DELETE FROM trade_surveys WHERE dossier=?').run(row.id)
      const token=agencyId+'.'+randomBytes(24).toString('hex'),id=Number(db.prepare('INSERT INTO trade_surveys(contact,dossier,digest,created,author,closes) VALUES(?,?,?,?,?,?)').run(contact.id,row.id,sha(token),iso(),user.name,clock()+60*DAY).lastInsertRowid)
      audit('create','enquete',id,user.login)
      if(data.mail)courier().send('enquete',contact.id,{dossier:row.objet,lien:site+'/avis.html#'+token},'enquete-'+id)
      return {id,token,site,nom:contact.name}
    })
  }
  function page(data){
    const s=TOKEN.test(String(data?.token))&&db.prepare('SELECT * FROM trade_surveys WHERE digest=?').get(sha(data.token));check(s,'Ce lien n’est plus valable.',404)
    const agency=list('agency')[0]||{},row=ctx().rows('dossiers').find(d=>d.id===s.dossier),view={cabinet:agency.name||'',telephone:agency.phone||'',dossier:row?.objet||'',repondu:!!s.answered};if(data.action===undefined||s.answered)return view
    check(data.action==='repondre','Action inconnue.',404);check(s.closes>clock(),'Cette enquête est terminée.',409)
    const note=(v,name)=>{check(Number.isInteger(v)&&v>=0&&v<=10,name+' : de 0 à 10.');return v},text=typeof data.avis==='string'?data.avis.replace(/[\x00-\x09\x0b-\x1f\x7f]+/g,' ').trim():'';check(text.length<=1500,'Votre avis est trop long.')
    const nps10=note(data.recommander,'Recommandation'),note10=note(data.note,'Note'),again=nps10<=6||data.rappel===true
    return tx(()=>{
      const cells={objet:'Avis après livraison',client:s.contact||undefined,dossier:row?s.dossier:undefined,date:today(),etat:again?'Ouverte':'Résolue',...(again?{limite:S.addDays(today(),7)}:{resolue:today()}),note10,nps10,avis:(data.rappel===true?'Demande à être rappelé. ':'')+text||undefined}
      for(const k of Object.keys(cells))if(cells[k]===undefined)delete cells[k]
      const id=batch([{op:'add',sheet:'reclamations',cells}],'enquete-'+s.id+'-reponse',{...ROBOT,login:'Enquête',name:'Réponse du client'}).rows[0].id
      check(db.prepare('UPDATE trade_surveys SET answered=?,row=? WHERE id=? AND answered IS NULL').run(iso(),id,s.id).changes===1,'Votre avis est déjà enregistré.',409)
      return {...view,repondu:true}
    })
  }

  // --- Terrains publiés : seuls les lots choisis et encore libres sortent ------------------------------------------------------------
  function free(){
    const c=ctx(),taken=new Set([...c.rows('ventes').filter(v=>v.lot&&S.activeSale(v,c)).map(v=>v.lot),...c.rows('reserves').filter(r=>r.etat!=='Libérée').map(r=>r.lot)]);return list('lots').filter(l=>l.status==='Disponible'&&!taken.has(l.id))
  }
  function catalog(){
    const on=new Map(db.prepare('SELECT lot,price FROM trade_lots').all().map(x=>[x.lot,x.price])),names=new Map(list('developments').map(d=>[d.id,d]))
    return free().filter(l=>on.has(l.id)).slice(0,500).map(l=>{const d=names.get(l.developmentId)||{};return {programme:d.name||'',commune:d.city||'',ilot:l.blockCode||'',lot:l.number,surface:l.area,usage:l.usageType||'',prix:on.get(l.id)?l.price:null}}).sort((a,b)=>a.programme.localeCompare(b.programme,'fr')||String(a.ilot).localeCompare(String(b.ilot),'fr',{numeric:true})||String(a.lot).localeCompare(String(b.lot),'fr',{numeric:true}))
  }
  function publish(data,user){
    const ids=[...new Set(Array.isArray(data.lots)?data.lots:[])],known=new Set(list('lots').map(l=>l.id));check(ids.length<=2000&&ids.every(id=>known.has(id)),'Lot introuvable.',404)
    return tx(()=>{db.exec('DELETE FROM trade_lots');const put=db.prepare('INSERT INTO trade_lots VALUES(?,?,?,?)');for(const id of ids)put.run(id,data.price?1:0,iso(),user.name);audit(ids.length?'publish':'unpublish','terrains',ids.length,user.login);return overview(user)})
  }

  // --- Fusion de deux fiches -----------------------------------------------------------------------------------------------------------
  const EMPTY=v=>v===undefined||v===null||v===''
  // Autres fiches de l’application qui citent un contact, hors tableur foncier.
  const outside=id=>db.prepare("SELECT kind,data FROM records WHERE kind NOT IN ('landRows','contacts','agency')").all().filter(r=>Object.entries(JSON.parse(r.data)).some(([k,v])=>v===id&&/^(ownerId|tenantId|clientId|contactId|buyerId|sellerId)$/.test(k)))
  function pair(data){
    const lead=data.sheet==='attentes';check(lead||data.sheet==='contacts','Registre inconnu.');check(Number.isInteger(data.keep)&&Number.isInteger(data.drop)&&data.keep!==data.drop,'Choisissez deux fiches différentes.')
    const all=lead?list('landRows').filter(r=>r.sheet==='attentes').map(r=>({id:r.id,...r.cells})):list('contacts').filter(c=>!c.anonymizedAt),keep=all.find(x=>x.id===data.keep),drop_=all.find(x=>x.id===data.drop);check(keep&&drop_,'Fiche introuvable.',404)
    const links=uses(data.sheet,drop_.id),fill={};for(const [k,v] of Object.entries(drop_))if(k!=='id'&&!EMPTY(v)&&EMPTY(keep[k])&&typeof v!=='object')fill[k]=v
    const differ=Object.keys(drop_).filter(k=>k!=='id'&&!EMPTY(drop_[k])&&!EMPTY(keep[k])&&typeof drop_[k]!=='object'&&drop_[k]!==keep[k])
    const sealed=links.filter(r=>S.sheets[r.sheet].locked?.(r.cells)||S.sheets[r.sheet].final),blocks=[]
    if(sealed.length)blocks.push(sealed.length+' ligne(s) validée(s) citent cette fiche. Gardez plutôt celle-ci.')
    if(!lead){const o=outside(drop_.id).filter(r=>!['lots','developments'].includes(r.kind));if(o.length)blocks.push('Cette fiche sert à la gestion locative ou à la comptabilité ('+o.length+'). Utilisez le regroupement avec visa du module Clients.')}
    return {lead,keep,drop:drop_,links,fill,differ,blocks}
  }
  function merge(data,user){
    check(leader(user),'Fusion réservée à la direction.',403);const p=pair(data);check(!p.blocks.length,p.blocks[0],409);check(data.confirm===true,'Confirmez la fusion.')
    const reason=String(data.reason||'').trim();check(reason.length>=5&&reason.length<=200,'Indiquez pourquoi ces fiches concernent la même personne.')
    return tx(()=>{
      const moved=[],by='fusion-'+data.sheet+'-'+p.drop.id+'-'+p.keep.id
      const ops=p.links.map(r=>{const cells={};for(const c of S.sheets[r.sheet].inputs)if(c.ref===data.sheet&&r.cells[c.key]===p.drop.id){cells[c.key]=p.keep.id;moved.push([r.sheet,r.id,c.key])}return {op:'set',id:r.id,cells}})
      if(p.lead){const {note,...fill}=p.fill,notes=[p.keep.note,p.drop.note].filter(Boolean).join('\n');ops.push({op:'set',id:p.keep.id,cells:{...fill,...(p.drop.note?{note:notes.slice(0,2000)}:{}),...(p.drop.date&&(!p.keep.date||p.drop.date<p.keep.date)?{date:p.drop.date}:{})}},{op:'del',id:p.drop.id})}
      for(let i=0;i<ops.length;i+=1000)batch(ops.slice(i,i+1000),by+'-'+i,user)
      if(!p.lead){
        const put=db.prepare('UPDATE records SET data=? WHERE kind=? AND id=?')
        for(const kind of ['lots','developments'])for(const r of list(kind)){const next={...r};let hit=false;for(const k of ['ownerId','clientId'])if(r[k]===p.drop.id){next[k]=p.keep.id;hit=true;moved.push([kind,r.id,k])}if(hit)put.run(JSON.stringify(next),kind,String(r.id))}
        put.run(JSON.stringify({...p.keep,...p.fill}),'contacts',String(p.keep.id))
        // Les liens privés et les accords de la fiche retirée cessent : un accord vaut pour une adresse précise.
        drop(p.drop.id);db.prepare('UPDATE trade_surveys SET contact=? WHERE contact=?').run(p.keep.id,p.drop.id);db.prepare("DELETE FROM records WHERE kind='contacts' AND id=?").run(String(p.drop.id));audit('delete','contacts',p.drop.id,user.login)
      }
      const id=Number(db.prepare('INSERT INTO trade_merges(sheet,kept,removed,copy,moved,author,at) VALUES(?,?,?,?,?,?,?)').run(data.sheet,p.keep.id,p.drop.id,JSON.stringify({fiche:p.drop,motif:reason}),JSON.stringify(moved),user.name,iso()).lastInsertRowid)
      audit('update','fusion',id,user.login);return {ok:true,moved:moved.length,...overview(user)}
    })
  }

  // --- Passage programmé : options échues et limites franchies ----------------------------------------------------------------------------
  function tick(){
    if(!list('landRows').length)return 0
    const s=settings(),c=ctx();let n=0
    if(s.options)for(const v of c.rows('ventes')){
      if(S.optionState(v,c,iso())!=='Expirée')continue
      try{batch([{op:'set',id:v.id,was:{etat:'Option',expiration:v.expiration??null},cells:{etat:'Désistement',clos:today(),motif:'Option échue sans acompte'}}],'option-echue-'+v.id+'-'+String(v.expiration).replaceAll('-',''),ROBOT);n++}catch(e){if(!e.status)throw e}
    }
    if(n)push().notice(['Option échue, lot libéré','#foncier-ventes'],'ventes')
    // Un avis par contrat et par échéance, quand la période de décision commence.
    const due=c.rows('contrats').filter(x=>c.get('contrats','suivi',x)==='À renouveler').map(x=>x.id+'|'+x.fin),told=s.contracts||[];if(due.some(k=>!told.includes(k))){push().notice(['Contrat à renouveler','#foncier-relation'],'contrats');n++}
    if(due.join()!==told.join())store({...settings(),contracts:due})
    const rules=c.rows('surveillances').filter(r=>r.actif);if(!rules.length)return n
    const data={ctx:c,lots:list('lots'),developments:list('developments'),contacts:list('contacts'),rental:(list('payments')||[]).map(p=>({date:p.date,montant:Math.round((p.amount||0)*(p.snapshot?.mandate?.commission||0)/100)})).filter(p=>p.montant)},memory={}
    let changed=false
    for(const r of rules){
      const w=F.watch(data,r),hit=F.crossed(r,w.value),old=s.memory[r.id];memory[r.id]={hit,at:old?.hit===hit?old.at:iso(),limit:r.sens+r.limite+r.mesure}
      if(old?.hit!==hit||old?.limit!==memory[r.id].limit)changed=true
      if(!hit||old?.hit&&old.limit===memory[r.id].limit)continue
      if(/otification/.test(r.canal||''))push().notice(['Alerte de gestion','#foncier-rapports'],'surveillances')
      if(/ourriel/.test(r.canal||'')&&r.courriel)courier().alert(r.courriel,{nom:r.nom,mesure:w.nom,valeur:Math.round(w.value*10)/10,unite:w.unite,sens:r.sens,limite:r.limite},'alerte-'+r.id+'-'+iso())
      n++
    }
    if(changed||Object.keys(s.memory).length!==rules.length)store({...settings(),memory});return n
  }

  function overview(user){
    const s=settings(),names=new Map(list('contacts').map(c=>[c.id,c.name]))
    return {site:courier().siteUrl(),lead:leader(user),options:s.options,survey:s.survey,assign:s.assign,publies:db.prepare('SELECT lot,price FROM trade_lots').all(),libres:free().map(l=>l.id),page:db.prepare("SELECT 1 FROM sqlite_master WHERE name='open_page'").get()?db.prepare('SELECT token FROM open_page').get()?.token||null:null,
      surveys:db.prepare('SELECT id,contact,dossier,created,author,closes,answered,row FROM trade_surveys ORDER BY id DESC LIMIT 300').all().map(x=>({...x,nom:names.get(x.contact)||''})),
      merges:leader(user)?db.prepare('SELECT id,sheet,kept,removed,copy,moved,author,at FROM trade_merges ORDER BY id DESC LIMIT 100').all().map(m=>{const c=JSON.parse(m.copy);return {id:m.id,sheet:m.sheet,kept:m.kept,removed:m.removed,nom:c.fiche?.name||c.fiche?.demandeur||'Fiche effacée',motif:c.motif||'',liens:JSON.parse(m.moved).length,author:m.author,at:m.at}}):[]}
  }
  function manage(data,user){
    const write=sheet=>check(S.right(sheet,user,'write'),'Écriture non autorisée.',403)
    switch(data.action){
      case 'settings':{
        check(leader(user),'Réglage réservé à la direction.',403);const s=settings(),people=data.assign?.people;check(['options','survey'].every(k=>data[k]===undefined||typeof data[k]==='boolean'),'Réglage invalide.')
        if(data.assign!==undefined){
          const team=new Set(list('landRows').filter(r=>r.sheet==='personnel').map(r=>r.id));check(typeof data.assign?.active==='boolean'&&Array.isArray(people)&&people.length<=100&&people.every(p=>team.has(p?.id)&&Array.isArray(p.communes)&&p.communes.length<=40&&p.communes.every(c=>typeof c==='string'&&c.length<=80)),'Répartition invalide.')
          check(!data.assign.active||people.length,'Choisissez au moins une personne.');s.assign={active:data.assign.active,people:people.map(p=>({id:p.id,communes:p.communes}))}
        }
        for(const k of ['options','survey'])if(data[k]!==undefined)s[k]=data[k]
        return tx(()=>{store(s);audit('update','vente_reglages',1,user.login);tick();return overview(user)})
      }
      case 'invite':write('reclamations');return invite(data,user)
      case 'publish':check(leader(user),'Publication réservée à la direction.',403);return publish(data,user)
      case 'history':{
        // La messagerie est réservée à la direction : l’objet des messages d’un client ne s’ouvre qu’aux comptes qui suivent les ventes.
        check(S.right('ventes',user,'write'),'Messages visibles par les comptes qui suivent les ventes.',403);check(Number.isInteger(data.contact)&&list('contacts').some(c=>c.id===data.contact),'Client introuvable.',404)
        return {messages:db.prepare("SELECT 1 FROM sqlite_master WHERE name='courier_outbox'").get()?db.prepare("SELECT subject,state,coalesce(sent,created) AS at FROM courier_outbox WHERE contact=? AND kind NOT IN ('essai','appel','quittance') ORDER BY id DESC LIMIT 300").all(data.contact):[]}
      }
      case 'compare':{check(leader(user),'Fusion réservée à la direction.',403);const {fill,differ,links,blocks}=pair(data);return {fill,differ,links:links.length,blocks}}
      case 'merge':return merge(data,user)
      default:check(false,'Action inconnue.',404)
    }
  }
  // Suppression ou anonymisation d’un contact : l’enquête devient anonyme et la copie de fusion est effacée.
  const forget=id=>forgetTrade(db,id)
  return {after,choose,invite,page,catalog,tick,overview,manage,forget,settings}
}
export function forgetTrade(db,id){
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='trade_surveys'").get())return
  db.prepare('UPDATE trade_surveys SET contact=NULL WHERE contact=?').run(id)
  for(const m of db.prepare('SELECT id,sheet,kept,copy FROM trade_merges').all()){const c=JSON.parse(m.copy);if(m.sheet==='contacts'?m.kept===id||c.fiche?.id===id:c.fiche?.client===id)db.prepare('UPDATE trade_merges SET copy=? WHERE id=?').run('{"motif":"Fiche effacée"}',m.id)}
}
export function attachTrade(db,data){
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='trade_surveys'").get())return
  const out={settings:db.prepare('SELECT data FROM trade_settings').get()?.data||null};for(const [k,[table,cols]] of Object.entries(TABLES))out[k]=db.prepare('SELECT '+cols.join(',')+' FROM '+table+' ORDER BY 1').all()
  if(out.settings||out.surveys.length||out.lots.length||out.merges.length)data.trade=out
}
export function restoreTrade(db,saved){
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='trade_surveys'").get())return
  for(const [table] of [...Object.values(TABLES),['trade_settings']])db.exec('DELETE FROM '+table);if(saved===undefined)return
  check(saved&&Object.keys(TABLES).every(k=>Array.isArray(saved[k])),'Relation client invalide dans la sauvegarde.')
  if(saved.settings){JSON.parse(saved.settings);db.prepare('INSERT INTO trade_settings VALUES(1,?)').run(saved.settings)}
  for(const [k,[table,cols]] of Object.entries(TABLES)){const put=db.prepare(`INSERT INTO ${table}(${cols.join(',')}) VALUES(${cols.map(()=>'?').join(',')})`);for(const r of saved[k]){if(k==='merges'){JSON.parse(r.copy);JSON.parse(r.moved)}put.run(...cols.map(c=>r[c]??null))}}
}
