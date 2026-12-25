// Comptabilité de syndic en partie double, une par copropriété. Une écriture ne se modifie pas : elle s’annule par une écriture inverse.
// L’agence saisit ses numéros de compte. La clôture répartit les charges aux tantièmes, au franc près, et fige l’exercice.
import './public/land-core.js'
import './public/land-schema.js'
import {createHash} from 'node:crypto'

const {right,split,addDays,addMonths}=globalThis.landSheets
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const sha=v=>createHash('sha256').update(v).digest('hex'),fr=d=>d.split('-').reverse().join('/')
const real=d=>typeof d==='string'&&/^20\d{2}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
export const ROLES={banque:'Banque ou caisse',copros:'Copropriétaires',provisions:'Provisions appelées pour charges courantes',fonds:'Fonds de travaux',travaux:'Provisions pour travaux votés',fournisseurs:'Fournisseurs',charges:'Charges',produits:'Autres produits',report:'Report à la reprise'}
const MANY=['charges','produits'],PER_LOT=['copros','provisions'],BUCKET={'Fonds de travaux':'fonds','Travaux votés':'travaux','Régularisation':null},MODES=['Espèces','Mobile Money','Virement','Chèque']
const ACCOUNTS=['id','role','number','title','active'],BOOKS=['copro','start','created','author'],ENTRIES=['id','copro','no','date','journal','piece','label','source','lines','at','author'],YEARS=['id','copro','start','end','data','prev','hash','closed','author']
const link=r=>sha(JSON.stringify([r.prev,r.copro,r.start,r.end,r.data,r.closed,r.author]))
const tot=(list,f)=>list.reduce((n,x)=>n+f(x),0),bump=(m,k,v)=>m.set(k,(m.get(k)||0)+v)

export function landSyndic(db,{list,transaction,apply,sees=()=>true,clock=Date.now}){
  db.exec(`CREATE TABLE IF NOT EXISTS syndic_accounts(id INTEGER PRIMARY KEY,role TEXT NOT NULL,number TEXT UNIQUE NOT NULL,title TEXT NOT NULL,active INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS syndic_books(copro INTEGER PRIMARY KEY,start TEXT NOT NULL,created TEXT NOT NULL,author TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS syndic_entries(id INTEGER PRIMARY KEY,copro INTEGER NOT NULL,no INTEGER NOT NULL,date TEXT NOT NULL,journal TEXT NOT NULL,piece TEXT NOT NULL,label TEXT NOT NULL,source TEXT NOT NULL,lines TEXT NOT NULL,at TEXT NOT NULL,author TEXT NOT NULL,UNIQUE(copro,no));
    CREATE INDEX IF NOT EXISTS syndic_source ON syndic_entries(copro,source);
    CREATE TABLE IF NOT EXISTS syndic_years(id INTEGER PRIMARY KEY,copro INTEGER NOT NULL,start TEXT NOT NULL,end TEXT NOT NULL,data TEXT NOT NULL,prev TEXT NOT NULL,hash TEXT NOT NULL,closed TEXT NOT NULL,author TEXT NOT NULL,UNIQUE(copro,start))`)
  const fates=new WeakMap(),iso=()=>new Date(clock()).toISOString(),today=()=>iso().slice(0,10),rows=s=>list('landRows').filter(r=>r.sheet===s).map(r=>({...r.cells,id:r.id}))
  const audit=(action,id,user)=>db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES(?,'syndic',?,?)").run(action,String(id),user.login)
  const access=(user,perm='read')=>check(['manager','superadmin','comptable'].includes(user?.role)&&right('appels',user,perm),'Comptabilité du syndic réservée à la direction et à la comptabilité.',403)
  function building(id,user){const c=rows('copros').find(x=>x.id===Number(id));check(c&&sees(user,c.id),'Copropriété introuvable.',404);return c}
  const lotsOf=copro=>rows('coprolots').filter(l=>l.copro===copro).sort((a,b)=>String(a.numero).localeCompare(String(b.numero),'fr',{numeric:true})||a.id-b.id)
  const accounts=()=>db.prepare('SELECT * FROM syndic_accounts ORDER BY number').all(),book=id=>db.prepare('SELECT * FROM syndic_books WHERE copro=?').get(id)
  const entries=id=>db.prepare('SELECT * FROM syndic_entries WHERE copro=? ORDER BY no').all(id).map(e=>({...e,lines:JSON.parse(e.lines)})),years=id=>db.prepare('SELECT * FROM syndic_years WHERE copro=? ORDER BY id').all(id)
  const opened=id=>{const b=book(id);check(b,'Ouvrez d’abord la comptabilité de cette copropriété.',409);const y=years(id).at(-1);return y?addDays(y.end,1):b.start}
  const only=role=>{const a=accounts().find(x=>x.role===role&&x.active);check(a,'Saisissez d’abord le compte « '+ROLES[role]+' ».',409);return a}
  const line=(a,debit,credit,lot)=>({id:a.id,role:a.role,number:a.number,title:a.title,...(lot?{lot:lot.id,ln:String(lot.numero)}:{}),debit,credit})
  // Un montant négatif passe de l’autre côté : une ligne n’est jamais négative.
  const side=(a,v,lot)=>v>=0?line(a,v,0,lot):line(a,0,-v,lot)
  const words=(v,n,label,need=true)=>{const s=typeof v==='string'?v.trim():'';check((!need||s)&&s.length<=n,label+(need&&!s?' requis.':' trop long.'));return s}
  const money=(v,label='Montant')=>{check(Number.isSafeInteger(v)&&v>0&&v<=1e12,label+' : nombre entier positif attendu.');return v}
  function dated(d,copro){const from=opened(copro);check(real(d),'Date invalide.');check(d>=from,'L’exercice ouvert commence le '+fr(from)+'. Les précédents sont clos.',409);check(d<=today(),'La date ne peut pas être à venir.');return d}
  function post(copro,{date,journal,piece='',label,source,lines},user){
    const used=lines.filter(l=>l.debit||l.credit),d=tot(used,l=>l.debit),c=tot(used,l=>l.credit);check(used.length>1&&d===c&&Number.isSafeInteger(d),'Écriture en déséquilibre.')
    check(used.every(l=>PER_LOT.includes(l.role)===!!l.lot),'Un compte de copropriétaire ou de provision demande un lot, les autres n’en ont pas.')
    const id=(db.prepare('SELECT max(id) AS n FROM syndic_entries').get().n||0)+1,no=(db.prepare('SELECT max(no) AS n FROM syndic_entries WHERE copro=?').get(copro).n||0)+1
    db.prepare('INSERT INTO syndic_entries('+ENTRIES.join(',')+') VALUES('+ENTRIES.map(()=>'?').join(',')+')').run(id,copro,no,date,journal,piece,label.slice(0,200),source,JSON.stringify(used),iso(),user.name);return id
  }

  // --- Appels de fonds : l’écart entre les pièces et les écritures, pièce par pièce -------------------------------------------
  function pending(copro,all){
    const lots=new Map(lotsOf(copro).map(l=>[l.id,l])),b=book(copro),have=new Map(),out=[],calls=new Map(rows('appels').filter(a=>lots.has(a.lot)).map(a=>[a.id,a])),names=new Map(lots);let undated=0,older=0
    for(const e of all)for(const l of e.lines)if(l.lot&&!names.has(l.lot))names.set(l.lot,{id:l.lot,numero:l.ln})
    for(const e of all){const m=/^appel:(\d+)$/.exec(e.source);if(!m)continue;const id=+m[1];if(!have.has(id))have.set(id,new Map());for(const l of e.lines)if(l.role==='copros'){const other=e.lines.find(x=>x!==l&&x.role!=='copros'&&(x.lot===undefined||x.lot===l.lot));bump(have.get(id),(other?.role||'provisions')+'|'+l.lot,l.debit-l.credit)}}
    for(const id of new Set([...calls.keys(),...have.keys()])){
      const a=calls.get(id),want=new Map(),posted=have.get(id)||new Map(),role=a?a.nature in BUCKET?BUCKET[a.nature]:'provisions':null
      if(a&&role){if(!a.date){undated++;continue}if(!posted.size&&(a.date<b.start)){older++;continue}if(a.date>today()&&!posted.size)continue;want.set(role+'|'+a.lot,a.montant)}
      const gaps=[];for(const k of new Set([...want.keys(),...posted.keys()])){const v=(want.get(k)||0)-(posted.get(k)||0);if(v)gaps.push([...k.split('|'),v])}
      for(const [r,lot,v] of gaps)out.push({id,role:r,lot:+lot,value:v,date:a?.date||today(),label:(posted.size?'Correction · ':'')+(a?.objet||'Appel supprimé'),numero:String(names.get(+lot)?.numero??lot)})
    }
    return {list:out,undated,older}
  }
  function sync(d,user){
    return change(d,user,(copro)=>{
      const from=opened(copro),p=pending(copro,entries(copro))
      for(const x of p.list){const lot={id:x.lot,numero:x.numero},a=only(x.role);post(copro,{date:x.date<from?from:x.date>today()?today():x.date,journal:'AP',piece:'Appel n° '+x.id,label:x.label+(x.date<from?' (appel du '+fr(x.date)+')':''),source:'appel:'+x.id,lines:[side(only('copros'),x.value,lot),side(a,-x.value,PER_LOT.includes(x.role)?lot:null)]},user)}
      return {count:p.list.length}
    })
  }
  // La colonne « Réglé » des appels suit la comptabilité, du plus ancien au plus récent, tant que personne ne l’a remplie à la main autrement.
  const calls=lot=>rows('appels').filter(a=>a.lot===lot).sort((a,b)=>String(a.echeance||a.date||'9').localeCompare(String(b.echeance||b.date||'9'))||a.id-b.id)
  const received=(all,lot)=>tot(all.filter(e=>/^(recu|annule-recu)(:|$)/.test(e.source)),e=>tot(e.lines.filter(l=>l.lot===lot&&l.role==='copros'),l=>l.credit-l.debit))
  const settledOf=list=>tot(list,a=>a.regle||0),capped=(list,v)=>Math.max(0,Math.min(v,tot(list,a=>a.montant)))
  function align(copro,lot,before,user,key){
    const list=calls(lot);if(settledOf(list)!==capped(list,before))return false
    let left=received(entries(copro),lot);const ops=[];for(const a of list){const v=Math.max(0,Math.min(a.montant,left));left-=v;if(v!==(a.regle||0))ops.push({op:'set',id:a.id,cells:{regle:v||null}})}
    if(ops.length)apply(ops,'syndic-'+key,user);return true
  }

  // --- Écritures -----------------------------------------------------------------------------------------------------------------
  function change(d,user,fn){access(user,'write');const c=building(d.copro,user);return transaction(()=>{const out=fn(c.id,c);audit(d.action,c.id,user);return {...out,state:read({copro:c.id},user)}})}
  const lotIn=(copro,id)=>{const l=lotsOf(copro).find(x=>x.id===Number(id));check(l,'Choisissez un lot de cette copropriété.');return l}
  const pick=(id,...roles)=>{const a=accounts().find(x=>x.id===Number(id)&&x.active);check(a&&(!roles.length||roles.includes(a.role)),'Choisissez un compte.');return a}
  const once=(copro,key)=>{check(typeof key==='string'&&/^[\w-]{8,60}$/.test(key),'Identifiant de saisie requis.');check(!db.prepare('SELECT 1 FROM syndic_entries WHERE copro=? AND source IN(?,?,?,?)').get(copro,'recu:'+key,'charge:'+key,'od:'+key,'produit:'+key),'Cette saisie est déjà enregistrée.',409);return key}
  function account(d,user){
    access(user,'write');check(Object.hasOwn(ROLES,d.role),'Choisissez l’usage du compte.');const number=words(d.number,12,'Numéro de compte'),title=words(d.title,80,'Intitulé');check(/^\d{2,12}$/.test(number),'N° de compte · de 2 à 12 chiffres.')
    return transaction(()=>{
      const old=d.id?accounts().find(a=>a.id===d.id):null;check(!d.id||old,'Compte introuvable.',404);check(!accounts().some(a=>a.number===number&&a.id!==old?.id),'Ce numéro existe déjà.',409)
      check(MANY.includes(d.role)||!accounts().some(a=>a.role===d.role&&a.active&&a.id!==old?.id),'Un seul compte actif pour cet usage.',409)
      // Un compte déjà employé garde son usage et son numéro : les écritures passées les portent.
      if(old&&(old.role!==d.role||old.number!==number))check(!db.prepare('SELECT 1 FROM syndic_entries,json_each(syndic_entries.lines) j WHERE json_extract(j.value,\'$.id\')=? LIMIT 1').get(old.id),'Ce compte porte déjà des écritures. Créez-en un autre.',409)
      const active=d.active===false?0:1;if(old)db.prepare('UPDATE syndic_accounts SET role=?,number=?,title=?,active=? WHERE id=?').run(d.role,number,title,active,old.id);else db.prepare('INSERT INTO syndic_accounts(role,number,title,active) VALUES(?,?,?,?)').run(d.role,number,title,active)
      audit('account',number,user);return {accounts:accounts()}
    })
  }
  function start(d,user){
    return change(d,user,copro=>{
      check(!book(copro),'Cette comptabilité est déjà ouverte.',409);check(real(d.start)&&d.start<=today(),'Date d’ouverture invalide.')
      db.prepare('INSERT INTO syndic_books VALUES(?,?,?,?)').run(copro,d.start,iso(),user.name)
      const b=d.balances||{},lines=[],whole=(v,n)=>{if(v===undefined||v===null||v===0)return 0;check(Number.isSafeInteger(v)&&Math.abs(v)<=1e12,n+' : nombre entier attendu.');return v}
      for(const [role,way] of [['banque',1],['fournisseurs',-1],['fonds',-1],['travaux',-1]]){const v=whole(b[role],ROLES[role]);if(v)lines.push(side(only(role),way*v))}
      check(b.lots===undefined||b.lots&&typeof b.lots==='object','Soldes des lots invalides.');for(const [id,v] of Object.entries(b.lots||{}).slice(0,5000)){const n=whole(v,'Solde du lot');if(n)lines.push(side(only('copros'),n,lotIn(copro,id)))}
      const gap=tot(lines,l=>l.debit-l.credit);if(gap)lines.push(side(only('report'),-gap))
      if(lines.length)post(copro,{date:d.start,journal:'AN',label:'Reprise des soldes au '+fr(d.start),source:'reprise',lines},user);return {}
    })
  }
  function receive(d,user){
    return change(d,user,copro=>{
      const lot=lotIn(copro,d.lot),v=money(d.amount),date=dated(d.date,copro),key=once(copro,d.key);check(MODES.includes(d.mode),'Choisissez le mode de paiement.');const before=received(entries(copro),lot.id)
      post(copro,{date,journal:'BQ',piece:words(d.piece,60,'Référence',false),label:'Encaissement lot '+lot.numero+' · '+d.mode,source:'recu:'+key,lines:[line(only('banque'),v,0),line(only('copros'),0,v,lot)]},user);return {aligned:align(copro,lot.id,before,user,key)}
    })
  }
  const balanceOf=(all,role)=>tot(all,e=>tot(e.lines.filter(l=>l.role===role),l=>l.credit-l.debit))
  function charge(d,user){
    return change(d,user,copro=>{
      const v=money(d.amount),date=dated(d.date,copro),key=once(copro,d.key),label=words(d.label,160,'Libellé'),from=d.funding
      check(['courant','fonds','travaux'].includes(from),'Choisissez qui supporte la dépense.');const a=from==='courant'?pick(d.account,'charges'):only(from)
      if(from!=='courant')check(balanceOf(entries(copro),from)>=v,'« '+ROLES[from]+' » ne contient que '+balanceOf(entries(copro),from).toLocaleString('fr-FR')+' FCFA.',409)
      post(copro,{date,journal:d.paid===true?'BQ':'AC',piece:words(d.piece,60,'Pièce',false),label:label+(d.supplier?' · '+words(d.supplier,80,'Fournisseur'):''),source:'charge:'+key,lines:[line(a,v,0),line(only(d.paid===true?'banque':'fournisseurs'),0,v)]},user);return {}
    })
  }
  function income(d,user){return change(d,user,copro=>{const v=money(d.amount),date=dated(d.date,copro),key=once(copro,d.key);post(copro,{date,journal:'BQ',piece:words(d.piece,60,'Pièce',false),label:words(d.label,160,'Libellé'),source:'produit:'+key,lines:[line(only('banque'),v,0),line(pick(d.account,'produits'),0,v)]},user);return {}})}
  function settle(d,user){
    return change(d,user,copro=>{
      const all=entries(copro),e=all.find(x=>x.id===d.entry),debt=e?.source.startsWith('charge:')&&e.lines.find(l=>l.role==='fournisseurs')?.credit;check(debt,'Facture introuvable ou déjà payée comptant.',404);check(!closedBy(all,e),'Cette facture est déjà payée ou annulée.',409)
      const date=dated(d.date,copro);check(date>=e.date,'Le paiement ne précède pas la facture.');post(copro,{date,journal:'BQ',piece:words(d.piece,60,'Pièce',false)||e.piece,label:'Paiement · '+e.label,source:'paie:'+e.id,lines:[line(only('fournisseurs'),debt,0),line(only('banque'),0,debt)]},user);return {}
    })
  }
  // Écritures annulées et factures payées, relevées en un seul passage.
  function closedBy(all,e){
    let at=fates.get(all);if(!at){const dead=new Set(),paid=new Set();for(const x of all){const m=/^annule(?:-recu)?:(\d+)$/.exec(x.source);if(m)dead.add(+m[1])}for(const x of all){const m=/^paie:(\d+)$/.exec(x.source);if(m&&!dead.has(x.id))paid.add(+m[1])}fates.set(all,at={dead,paid})}
    return at.dead.has(e.id)||at.paid.has(e.id)
  }
  function misc(d,user){
    return change(d,user,copro=>{
      const v=money(d.amount),date=dated(d.date,copro),key=once(copro,d.key),make=(id,lot,way)=>{const a=pick(id);return line(a,way>0?v:0,way<0?v:0,PER_LOT.includes(a.role)?lotIn(copro,lot):null)}
      const lines=[make(d.debit,d.debitLot,1),make(d.credit,d.creditLot,-1)];check(lines[0].id!==lines[1].id||lines[0].lot!==lines[1].lot,'Choisissez deux comptes ou deux lots différents.')
      post(copro,{date,journal:'OD',piece:words(d.piece,60,'Pièce',false),label:words(d.label,160,'Libellé'),source:'od:'+key,lines},user);return {}
    })
  }
  function reverse(d,user){
    return change(d,user,copro=>{
      const all=entries(copro),e=all.find(x=>x.id===d.entry);check(e,'Écriture introuvable.',404);const kind=e.source.split(':')[0],reason=words(d.reason,120,'Motif')
      check(['recu','charge','paie','od','produit'].includes(kind),kind==='appel'?'Corrigez l’appel de fonds, puis reprenez les appels.':'Cette écriture ne s’annule pas.',409);check(!closedBy(all,e),'Cette écriture est déjà annulée, ou son paiement doit l’être d’abord.',409)
      const lot=kind==='recu'&&e.lines.find(l=>l.lot)?.lot,before=lot&&received(all,lot),from=opened(copro),day=today()<from?from:today();check(day<=today(),'L’exercice ouvert n’a pas commencé.',409)
      post(copro,{date:day,journal:e.journal,piece:e.piece,label:'Annulation n° '+e.no+' · '+reason,source:(kind==='recu'?'annule-recu:':'annule:')+e.id,lines:e.lines.map(l=>({...l,debit:l.credit,credit:l.debit}))},user)
      if(lot)align(copro,lot,before,user,'annule-'+e.id);return {}
    })
  }

  // --- Clôture ----------------------------------------------------------------------------------------------------------------------
  function trial(all){const m=new Map();for(const e of all)for(const l of e.lines){const k=l.number;if(!m.has(k))m.set(k,{number:k,title:l.title,role:l.role,debit:0,credit:0});m.get(k).debit+=l.debit;m.get(k).credit+=l.credit}return [...m.values()].sort((a,b)=>a.number<b.number?-1:1)}
  function plan(copro,end){
    const from=opened(copro),co=rows('copros').find(c=>c.id===copro),stops=[];check(real(end)&&end>=from,'Fin d’exercice invalide.');check(end<addMonths(from,18),'Un exercice dure 18 mois au plus.')
    if(end>=today())stops.push('L’exercice n’est pas terminé.')
    const all=entries(copro),kept=all.filter(e=>e.date<=end),now=kept.filter(e=>e.date>=from),lots=lotsOf(copro),base=co.base||10000,wait=pending(copro,all)
    if(wait.list.length)stops.push(wait.list.length+' appel(s) à reprendre dans la comptabilité.');if(wait.undated)stops.push(wait.undated+' appel(s) sans date.')
    if(!lots.length||tot(lots,l=>l.tantiemes||0)!==base)stops.push('Les tantièmes retenus font '+tot(lots,l=>l.tantiemes||0).toLocaleString('fr-FR')+' sur '+base.toLocaleString('fr-FR')+'. Complétez la répartition.')
    const costs=new Map(),given=new Map(),due=new Map(),accountsBy=new Map()
    for(const e of now)for(const l of e.lines){if(MANY.includes(l.role)){accountsBy.set(l.id,l);bump(costs,l.id,l.debit-l.credit)}if(l.role==='provisions')bump(given,l.lot,l.credit-l.debit)}
    for(const e of kept)for(const l of e.lines)if(l.role==='copros')bump(due,l.lot,l.debit-l.credit)
    if([...given.keys()].some(id=>given.get(id)&&!lots.some(l=>l.id===id)))stops.push('Des provisions portent sur un lot supprimé. Passez une écriture diverse pour les déplacer.')
    const total=tot([...costs.values()],v=>v),parts=split(Math.abs(total),lots.map(l=>l.tantiemes||0)).map(v=>total<0?-v:v)
    const shares=lots.map((l,i)=>{const prov=given.get(l.id)||0,reg=parts[i]-prov;return {lot:l.id,numero:String(l.numero),contact:l.proprietaire||null,tantiemes:l.tantiemes||0,part:parts[i],provisions:prov,regularisation:reg,solde:(due.get(l.id)||0)+reg}})
    return {from,end,base,total,costs:[...costs].filter(([,v])=>v).map(([id,v])=>({id,number:accountsBy.get(id).number,title:accountsBy.get(id).title,value:v})),shares,provisions:tot(shares,s=>s.provisions),stops,count:now.length,digest:sha(JSON.stringify([from,end,total,shares,now.map(e=>[e.no,e.date,e.lines])]))}
  }
  const faults=list=>{let prev='';const out=[];list.forEach((r,i)=>{if(r.prev!==prev||r.hash!==link(r)||i&&r.start!==addDays(list[i-1].end,1))out.push(r.end);prev=r.hash});return out}
  function preview(d,user){access(user);return plan(building(d.copro,user).id,d.end)}
  function close(d,user){
    return change(d,user,copro=>{
      const p=plan(copro,d.end);check(!p.stops.length,p.stops[0],409);check(p.digest===d.digest,'Une écriture ou un tantième a changé depuis l’affichage. Relisez la répartition.',409);const done=years(copro);check(!faults(done).length,'Un exercice clos est altéré. Restaurez une sauvegarde.',409)
      const lots=new Map(lotsOf(copro).map(l=>[l.id,l])),copros=p.shares.some(s=>s.regularisation)?only('copros'):null,prov=p.provisions||p.shares.some(s=>s.provisions)?only('provisions'):null,lines=[]
      for(const c of p.costs)lines.push(side(accounts().find(a=>a.id===c.id),-c.value));for(const s of p.shares){if(s.provisions)lines.push(side(prov,s.provisions,lots.get(s.lot)));if(s.regularisation)lines.push(side(copros,s.regularisation,lots.get(s.lot)))}
      if(lines.length)post(copro,{date:p.end,journal:'OD',label:'Régularisation des charges du '+fr(p.from)+' au '+fr(p.end),source:'cloture:'+p.end,lines},user)
      const all=entries(copro).filter(e=>e.date<=p.end),balance=trial(all),data=JSON.stringify({base:p.base,total:p.total,provisions:p.provisions,charges:p.costs.map(({id,...c})=>c),lots:p.shares,balance,entries:all.length,digest:sha(JSON.stringify(all.map(e=>[e.no,e.date,e.source,e.lines])))})
      const r={id:(db.prepare('SELECT max(id) AS n FROM syndic_years').get().n||0)+1,copro,start:p.from,end:p.end,data,prev:done.at(-1)?.hash||'',closed:iso(),author:user.name};r.hash=link(r)
      db.prepare('INSERT INTO syndic_years('+YEARS.join(',')+') VALUES('+YEARS.map(()=>'?').join(',')+')').run(...YEARS.map(k=>r[k]));return {end:p.end}
    })
  }
  // Les écritures d’un exercice clos sont comparées à l’empreinte prise ce jour-là.
  const altered=(all,list)=>[...new Set([...faults(list),...list.filter(y=>{const at=JSON.parse(y.data);return sha(JSON.stringify(all.filter(e=>e.date<=y.end).map(e=>[e.no,e.date,e.source,e.lines])))!==at.digest}).map(y=>y.end)])]
  function read(d,user){
    access(user);const base={accounts:accounts(),roles:ROLES,many:MANY,perLot:PER_LOT,modes:MODES,writable:right('appels',user,'write')};if(!d.copro)return base
    const c=building(d.copro,user),b=book(c.id);if(!b)return {...base,copro:c.id,book:null}
    const all=entries(c.id),done=years(c.id),lots=lotsOf(c.id),from=opened(c.id),wait=pending(c.id,all)
    const gaps=lots.map(l=>{const list=calls(l.id),posted=received(all,l.id);return {lot:l.id,regle:settledOf(list),recu:posted,ok:settledOf(list)===capped(list,posted)}}).filter(g=>!g.ok)
    return {...base,copro:c.id,book:b,from,entries:all.map(e=>({...e,open:e.date>=from,reversible:['recu','charge','paie','od','produit'].includes(e.source.split(':')[0])&&!closedBy(all,e),unpaid:e.source.startsWith('charge:')&&e.lines.some(l=>l.role==='fournisseurs')&&!closedBy(all,e)})),
      trial:trial(all),pending:wait,gaps,years:done.map(y=>({id:y.id,from:y.start,end:y.end,hash:y.hash,closed:y.closed,author:y.author,...JSON.parse(y.data)})).reverse(),faults:altered(all,done)}
  }
  return {read,account,start,sync,receive,charge,income,settle,misc,reverse,preview,close}
}
const present=db=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='syndic_entries'").get()
const TABLES={syndic_accounts:ACCOUNTS,syndic_books:BOOKS,syndic_entries:ENTRIES,syndic_years:YEARS}
export function attachSyndic(db,data){
  if(!present(db))return
  const out=Object.fromEntries(Object.entries(TABLES).map(([t,c])=>[t,db.prepare('SELECT '+c.join(',')+' FROM '+t+' ORDER BY 1').all()]));if(Object.values(out).some(l=>l.length))data.syndic=out
}
export function restoreSyndic(db,saved){
  if(!present(db))return
  for(const t of Object.keys(TABLES))db.exec('DELETE FROM '+t)
  if(saved===undefined)return
  const bad='Comptabilité de syndic altérée dans la sauvegarde.';check(saved&&Object.keys(TABLES).every(t=>Array.isArray(saved[t])&&saved[t].length<=2e6),bad)
  for(const e of saved.syndic_entries){let l;try{l=JSON.parse(e.lines)}catch{};check(Array.isArray(l)&&l.length>1&&l.every(x=>Number.isSafeInteger(x.debit)&&Number.isSafeInteger(x.credit)&&x.debit>=0&&x.credit>=0)&&tot(l,x=>x.debit)===tot(l,x=>x.credit),bad)}
  const prev=new Map(),by=new Map();for(const e of saved.syndic_entries)by.set(e.copro,[...(by.get(e.copro)||[]),e]);for(const l of by.values())l.sort((a,b)=>a.no-b.no)
  for(const y of saved.syndic_years){check(y.prev===(prev.get(y.copro)||'')&&y.hash===link(y),bad);prev.set(y.copro,y.hash);check(JSON.parse(y.data).digest===sha(JSON.stringify((by.get(y.copro)||[]).filter(e=>e.date<=y.end).map(e=>[e.no,e.date,e.source,JSON.parse(e.lines)]))),bad)}
  for(const [t,c] of Object.entries(TABLES)){const put=db.prepare(`INSERT INTO ${t}(${c.join(',')}) VALUES(${c.map(()=>'?').join(',')})`);for(const r of saved[t])put.run(...c.map(k=>r[k]??null))}
}
