// Vote en ligne d’une assemblée de copropriétaires. Un lien et un code par copropriétaire, une seule voix pondérée par ses tantièmes.
// Chaque vote est scellé avec l’empreinte du précédent : la liste complète se recalcule après la clôture.
import {createHash,randomBytes,randomInt} from 'node:crypto'
import './public/land-core.js'
import './public/land-schema.js'

const sha=v=>createHash('sha256').update(v).digest('hex')
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const CHOICES=['Pour','Contre','Abstention'],TOKEN=/^\d{1,15}\.[a-f0-9]{64}$/,WRONG='Lien indisponible ou code incorrect.',TRIES=5,LIMIT=20,PAUSE=15*60000
const BALLOTS=['id','meeting','title','place','base','opens','closes','state','questions','created','author','closed','result','reason'],TICKETS=['id','ballot','contact','name','weight','lots','token','code','seen','fails','misses','locked','voted','receipt'],CASTS=['id','ballot','rank','ticket','sealed','hash']

// Relit la chaîne complète et recompte les voix. La page publique refait le même calcul dans le navigateur.
export function recount(ballot,questions,casts){
  let prev=sha('scrutin-'+ballot);const totals=questions.map(()=>({Pour:0,Contre:0,Abstention:0})),seen=new Set()
  for(const [i,c] of casts.entries()){
    const [b,rank,before,nonce,weight,choices]=JSON.parse(c.sealed)
    if(sha(c.sealed)!==c.hash||b!==ballot||rank!==i+1||before!==prev||seen.has(nonce)||!Number.isInteger(weight)||choices.length!==questions.length)return {sound:false,totals:[]}
    choices.forEach((x,q)=>{totals[q][x]+=weight});seen.add(nonce);prev=c.hash
  }
  return {sound:true,totals,seal:prev}
}

export function landVote(db,{list,batch,agencyId=1,siteUrl=()=>'',agency=()=>({}),clock=Date.now}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS vote_ballots(id INTEGER PRIMARY KEY AUTOINCREMENT,meeting INTEGER NOT NULL,title TEXT NOT NULL,place TEXT NOT NULL,base INTEGER NOT NULL,opens INTEGER NOT NULL,closes INTEGER NOT NULL,state TEXT NOT NULL,questions TEXT NOT NULL,created TEXT NOT NULL,author TEXT NOT NULL,closed TEXT,result TEXT,reason TEXT);
    CREATE TABLE IF NOT EXISTS vote_tickets(id INTEGER PRIMARY KEY AUTOINCREMENT,ballot INTEGER NOT NULL,contact INTEGER,name TEXT NOT NULL,weight INTEGER NOT NULL,lots TEXT NOT NULL,token TEXT UNIQUE NOT NULL,code TEXT NOT NULL,seen TEXT,fails INTEGER NOT NULL DEFAULT 0,misses INTEGER NOT NULL DEFAULT 0,locked INTEGER NOT NULL DEFAULT 0,voted TEXT,receipt TEXT);
    CREATE TABLE IF NOT EXISTS vote_casts(id INTEGER PRIMARY KEY AUTOINCREMENT,ballot INTEGER NOT NULL,rank INTEGER NOT NULL,ticket INTEGER UNIQUE NOT NULL,sealed TEXT NOT NULL,hash TEXT NOT NULL,UNIQUE(ballot,rank));`)
  const iso=()=>new Date(clock()).toISOString(),audit=(action,id,actor)=>db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES(?,'vote_en_ligne',?,?)").run(action,String(id),actor)
  const tx=fn=>{if(db.isTransaction)return fn();db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
  const rows=sheet=>list('landRows').filter(r=>r.sheet===sheet).map(r=>({id:r.id,...r.cells})),castsOf=id=>db.prepare('SELECT * FROM vote_casts WHERE ballot=? ORDER BY rank').all(id),ticketsOf=id=>db.prepare('SELECT * FROM vote_tickets WHERE ballot=? ORDER BY name,id').all(id)
  const ballot=id=>{const b=db.prepare('SELECT * FROM vote_ballots WHERE id=?').get(Number(id)||0);check(b,'Scrutin introuvable.',404);return {...b,questions:JSON.parse(b.questions),result:b.result?JSON.parse(b.result):null}}
  const secret=()=>{const token=agencyId+'.'+randomBytes(32).toString('hex'),code=String(randomInt(10000000,100000000));return {token,code}}

  // Électeurs : un contact par copropriétaire, tantièmes additionnés, lots au droit suspendu écartés.
  function electors(meeting){
    const m=rows('assemblees').find(a=>a.id===meeting);check(m,'Assemblée introuvable.',404)
    const co=rows('copros').find(c=>c.id===m.copro),names=new Map(list('contacts').filter(c=>!c.anonymizedAt).map(c=>[c.id,c.name])),people=new Map(),aside=[]
    for(const l of rows('coprolots').filter(l=>l.copro===m.copro)){
      const why=l.voix?'droit de vote suspendu':!names.has(l.proprietaire)?'copropriétaire non renseigné':!(l.tantiemes>0)?'tantièmes absents':''
      if(why){aside.push({lot:l.numero,why});continue}
      const p=people.get(l.proprietaire)||{contact:l.proprietaire,name:names.get(l.proprietaire),weight:0,lots:[]};p.weight+=l.tantiemes;p.lots.push(l.numero);people.set(l.proprietaire,p)
    }
    const total=[...people.values()].reduce((n,p)=>n+p.weight,0),base=co?.base||10000
    check(total<=base,'Les tantièmes dépassent la base de la copropriété. Corrigez l’état de division.',409)
    return {m,co,base,people:[...people.values()].sort((a,b)=>a.name.localeCompare(b.name)),aside,total,questions:rows('votes').filter(v=>v.assemblee===meeting).map(v=>({id:v.id,resolution:v.resolution,majorite:v.majorite||'',texte:v.note||'',done:v.pour!==undefined||v.contre!==undefined}))}
  }
  function open(data,user){
    const e=electors(data.meeting),picked=[...new Set(Array.isArray(data.questions)?data.questions:[])].map(id=>e.questions.find(q=>q.id===id)),closes=Date.parse(data.closes)
    check(!['PV signé','Annulée'].includes(e.m.etat),'Cette assemblée est close.',409);check(picked.length>=1&&picked.length<=60&&picked.every(Boolean),'Choisissez de 1 à 60 résolutions.')
    check(picked.every(q=>q.majorite),'Indiquez la majorité de chaque résolution.');check(picked.every(q=>!q.done),'Une résolution a déjà un résultat.',409)
    check(Number.isFinite(closes)&&closes>=clock()+3600000&&closes<=clock()+60*86400000,'La clôture doit être fixée entre une heure et soixante jours.')
    check(e.people.length>=1&&e.people.length<=1000,'Aucun copropriétaire ne peut voter. Renseignez les lots.');check(data.accord===true,'Confirmez que le vote à distance est permis.')
    const busy=new Set(db.prepare("SELECT questions FROM vote_ballots WHERE state='ouvert'").all().flatMap(b=>JSON.parse(b.questions).map(q=>q.id)));check(!picked.some(q=>busy.has(q.id)),'Une résolution est déjà soumise au vote.',409)
    return tx(()=>{
      const id=Number(db.prepare("INSERT INTO vote_ballots(meeting,title,place,base,opens,closes,state,questions,created,author) VALUES(?,?,?,?,?,?,'ouvert',?,?,?)").run(e.m.id,e.m.objet,e.co?.nom||'',e.base,clock(),closes,JSON.stringify(picked.map(({done,...q})=>q)),iso(),user.name).lastInsertRowid)
      const links=e.people.map(p=>{const s=secret();db.prepare('INSERT INTO vote_tickets(ballot,contact,name,weight,lots,token,code) VALUES(?,?,?,?,?,?,?)').run(id,p.contact,p.name,p.weight,p.lots.join(', '),sha(s.token),sha(s.token+'|'+s.code));return {name:p.name,weight:p.weight,...s}})
      audit('create',id,user.login);return {id,site:siteUrl(),closes,links}
    })
  }
  function renew(data,user){
    const t=db.prepare('SELECT * FROM vote_tickets WHERE id=?').get(Number(data.ticket)||0);check(t,'Accès introuvable.',404)
    const b=ballot(t.ballot);check(b.state==='ouvert'&&b.closes>clock(),'Le vote est terminé.',409);check(!t.voted,'Cette personne a déjà voté.',409)
    const s=secret();db.prepare('UPDATE vote_tickets SET token=?,code=?,fails=0,misses=0,locked=0,seen=NULL WHERE id=?').run(sha(s.token),sha(s.token+'|'+s.code),t.id);audit('update','acces-'+t.id,user.login)
    return {id:b.id,site:siteUrl(),closes:b.closes,links:[{name:t.name,weight:t.weight,...s}]}
  }
  let writing=false
  function close(data,user){
    const b=ballot(data.id),tickets=ticketsOf(b.id),casts=castsOf(b.id);check(b.state==='ouvert','Ce scrutin est déjà clos.',409)
    check(b.closes<=clock()||tickets.every(t=>t.voted),'Le vote reste ouvert jusqu’à la date annoncée, sauf si tous ont voté.',409)
    const r=recount(b.id,b.questions,casts);check(r.sound,'La suite des votes est altérée. Le résultat ne peut pas être établi.',409)
    const given=tickets.filter(t=>t.voted),weight=given.reduce((n,t)=>n+t.weight,0);check(given.length===casts.length&&given.every(t=>casts.some(c=>c.ticket===t.id&&c.hash===t.receipt&&JSON.parse(c.sealed)[4]===t.weight)),'Les votes et les accès ne correspondent pas.',409)
    const result={totals:r.totals,seal:r.seal,voters:given.length,electors:tickets.length,weight,base:b.base},m=rows('assemblees').find(a=>a.id===b.meeting)
    writing=true
    try{
      if(casts.length)batch([...b.questions.map((q,i)=>({op:'set',id:q.id,cells:{pour:r.totals[i].Pour,contre:r.totals[i].Contre,abstention:r.totals[i].Abstention}})),...(m&&m.presents===undefined?[{op:'set',id:m.id,cells:{presents:weight}}]:[])],'scrutin-'+b.id+'-'+r.seal.slice(0,24),user)
    }finally{writing=false}
    return tx(()=>{db.prepare("UPDATE vote_ballots SET state='clos',closed=?,result=? WHERE id=? AND state='ouvert'").run(iso(),JSON.stringify(result),b.id);audit('update','cloture-'+b.id,user.login);return overview()})
  }
  function cancel(data,user){
    const b=ballot(data.id),reason=String(data.reason||'').trim();check(b.state==='ouvert','Ce scrutin est déjà clos.',409);check(reason.length>=5&&reason.length<=300,'Indiquez le motif, 300 caractères au maximum.')
    return tx(()=>{db.prepare("UPDATE vote_ballots SET state='annulé',closed=?,reason=? WHERE id=?").run(iso(),reason,b.id);audit('update','annulation-'+b.id,user.login);return overview()})
  }
  // Une résolution en cours de vote ou votée en ligne ne change plus par le tableur.
  function guard(ops){
    if(writing||!Array.isArray(ops)||!ops.some(o=>o?.id))return
    const live=db.prepare("SELECT questions,state FROM vote_ballots WHERE state<>'annulé'").all().flatMap(b=>JSON.parse(b.questions).map(q=>[q.id,b.state]));if(!live.length)return
    const held=new Map(live);for(const o of ops)check(!held.has(o?.id)||o.op==='add',held.get(o?.id)==='ouvert'?'Cette résolution est soumise au vote en ligne.':'Le résultat de ce vote en ligne est définitif.',409)
  }
  // --- Page du copropriétaire --------------------------------------------------------------------------
  function face(t,b){
    const g=agency()||{},casts=b.state==='clos'?castsOf(b.id):[]
    return {cabinet:{nom:g.name||'',telephone:g.phone||''},titre:b.title,copropriete:b.place,nom:t.name,lots:t.lots,voix:t.weight,base:b.base,scrutin:b.id,cloture:b.closes,etat:b.state==='ouvert'&&b.closes<=clock()?'terminé':b.state,motif:b.reason||'',questions:b.questions.map(q=>({resolution:q.resolution,majorite:q.majorite,texte:q.texte})),vote:t.voted,recu:t.receipt,
      ...(b.state==='clos'?{resultat:b.result,liste:casts.map(c=>({texte:c.sealed,empreinte:c.hash}))}:{})}
  }
  function page(data){
    const t=TOKEN.test(String(data?.token))&&db.prepare('SELECT * FROM vote_tickets WHERE token=?').get(sha(data.token));if(!t)return {refus:WRONG}
    if(t.misses>=LIMIT)return {refus:'Ce lien est bloqué après trop de codes faux. Demandez-en un nouveau au syndic.'}
    if(t.locked>clock())return {refus:'Trop de codes faux. Réessayez dans '+Math.max(1,Math.ceil((t.locked-clock())/60000))+' min.'}
    if(!/^\d{8}$/.test(String(data.code))||sha(data.token+'|'+data.code)!==t.code){
      const fails=t.fails+1,stop=fails>=TRIES;db.prepare('UPDATE vote_tickets SET fails=?,misses=misses+1,locked=? WHERE id=?').run(stop?0:fails,stop?clock()+PAUSE:0,t.id)
      return {refus:stop?'Trop de codes faux. Réessayez dans 15 min.':WRONG}
    }
    db.prepare('UPDATE vote_tickets SET fails=0,misses=0,locked=0,seen=coalesce(seen,?) WHERE id=?').run(iso(),t.id)
    const b=ballot(t.ballot);if(data.action===undefined)return face(t,b)
    check(data.action==='voter','Action inconnue.',404);check(b.state==='ouvert'&&b.closes>clock(),'Le vote est terminé.',409);check(!t.voted,'Votre vote est déjà enregistré. Il ne peut plus changer.',409)
    check(Array.isArray(data.choix)&&data.choix.length===b.questions.length&&data.choix.every(x=>CHOICES.includes(x)),'Répondez à chaque résolution.')
    return tx(()=>{
      const last=db.prepare('SELECT rank,hash FROM vote_casts WHERE ballot=? ORDER BY rank DESC LIMIT 1').get(b.id),rank=(last?.rank||0)+1,at=iso(),sealed=JSON.stringify([b.id,rank,last?.hash||sha('scrutin-'+b.id),randomBytes(12).toString('hex'),t.weight,data.choix]),hash=sha(sealed)
      check(db.prepare('UPDATE vote_tickets SET voted=?,receipt=? WHERE id=? AND voted IS NULL').run(at,hash,t.id).changes===1,'Votre vote est déjà enregistré.',409)
      db.prepare('INSERT INTO vote_casts(ballot,rank,ticket,sealed,hash) VALUES(?,?,?,?,?)').run(b.id,rank,t.id,sealed,hash)
      return face({...t,voted:at,receipt:hash},b)
    })
  }
  // Pendant le vote, la direction voit qui a voté, jamais les choix.
  function overview(){
    return {site:siteUrl(),scrutins:db.prepare('SELECT id FROM vote_ballots ORDER BY id DESC LIMIT 100').all().map(({id})=>{
      const b=ballot(id),casts=b.state==='clos'?new Map(castsOf(id).map(c=>[c.ticket,JSON.parse(c.sealed)[5]])):new Map()
      return {...b,ended:b.closes<=clock(),sound:b.state==='clos'?recount(id,b.questions,castsOf(id)).sound:null,tickets:ticketsOf(id).map(t=>({id:t.id,name:t.name,weight:t.weight,lots:t.lots,seen:t.seen,voted:t.voted,blocked:t.misses>=LIMIT,choices:casts.get(t.id)||null}))}
    })}
  }
  function manage(data,user){
    if(data.action==='prepare'){const {people,aside,total,base,questions}=electors(data.meeting);return {people:people.map(({contact,...p})=>p),aside,total,base,questions}}
    const go={open,renew,close,cancel}[data.action];check(go,'Action inconnue.',404);return go(data,user)
  }
  const forget=contact=>db.prepare("UPDATE vote_tickets SET contact=NULL,name='Copropriétaire supprimé' WHERE contact=?").run(contact)
  return {page,overview,manage,guard,forget}
}
export function attachVote(db,data){
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='vote_ballots'").get())return
  const all=(t,c)=>db.prepare('SELECT '+c.join(',')+' FROM '+t+' ORDER BY id').all(),ballots=all('vote_ballots',BALLOTS)
  if(ballots.length)data.votes={ballots,tickets:all('vote_tickets',TICKETS),casts:all('vote_casts',CASTS)}
}
export function restoreVote(db,saved){
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='vote_ballots'").get())return
  db.exec('DELETE FROM vote_casts;DELETE FROM vote_tickets;DELETE FROM vote_ballots');if(saved===undefined)return
  check(['ballots','tickets','casts'].every(k=>Array.isArray(saved?.[k])),'Votes en ligne invalides dans la sauvegarde.')
  for(const [table,cols,list] of [['vote_ballots',BALLOTS,saved.ballots],['vote_tickets',TICKETS,saved.tickets],['vote_casts',CASTS,saved.casts]]){const put=db.prepare(`INSERT INTO ${table}(${cols.join(',')}) VALUES(${cols.map(()=>'?').join(',')})`);for(const r of list)put.run(...cols.map(c=>r[c]??null))}
  // Un vote en cours au moment de la sauvegarde a pu recevoir d’autres voix ensuite : il est annulé, jamais repris.
  db.prepare("UPDATE vote_ballots SET state='annulé',closed=?,reason='Vote en cours lors d’une restauration. Ouvrez un nouveau vote.' WHERE state='ouvert'").run(new Date().toISOString())
}
