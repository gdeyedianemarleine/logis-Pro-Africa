// Paie des journaliers · une feuille arrêtée fige jours, heures et montants. Une journée ne se paie qu’une fois.
// Tarifs et taux viennent des registres saisis par l’agence. Sans taux, aucune cotisation n’est calculée.
import './public/land-core.js'
import './public/land-schema.js'
import {createHash} from 'node:crypto'

const {context,right,clock,addDays,addMonths,sheets}=globalThis.landSheets
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const sha=v=>createHash('sha256').update(v).digest('hex'),DATE=/^20\d{2}-\d\d-\d\d$/,fr=d=>d.split('-').reverse().join('/'),sum=(l,f)=>l.reduce((n,x)=>n+f(x),0)
const real=d=>typeof d==='string'&&DATE.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
const PLUS=['Prime de mission','Prime de terrain','Heures supplémentaires'],LESS=['Avance sur salaire','Retenue'],MODES=['Espèces','Mobile Money','Virement','Chèque']
const TABLES={pay_sheets:['id','start','end','state','data','hash','created','author','closed','reason'],pay_slips:['sheet','person','name','paid','mode','payer'],pay_days:['person','day','sheet'],pay_items:['variable','sheet']}

// Minutes travaillées : deux pointages qui se recouvrent ne comptent pas deux fois.
export function minutesOf(list){
  const spans=list.map(p=>[clock(p.arrivee),clock(p.depart),p.pause||0]).sort((a,b)=>a[0]-b[0]);let total=0,end=-1
  for(const [a,b] of spans){total+=Math.max(0,b-Math.max(a,end));end=Math.max(end,b)}
  return Math.max(0,total-sum(spans,s=>s[2]))
}
// Tarif du jour : celui de la personne, sinon celui de sa fonction, à la date d’effet la plus récente.
export function rateOn(rates,person,day){
  const live=rates.filter(t=>t.depuis<=day&&(!t.fin||t.fin>=day)),last=l=>l.sort((a,b)=>a.depuis.localeCompare(b.depuis)||a.id-b.id).at(-1)
  return last(live.filter(t=>t.personne===person.id))||last(live.filter(t=>t.fonction&&t.fonction===person.fonction))||null
}
export function dayPay(minutes,rate,site){
  const norm=Math.round(rate.duree*60),short=minutes<norm,base=!short||rate.partielle==='Payée entière'?rate.jour:rate.partielle==='Non payée'?0:Math.round(rate.jour*minutes/norm)
  const over=Math.max(0,minutes-norm),sup=over&&rate.heuresup?Math.round(over*rate.heuresup/60):0,prime=site&&rate.prime&&base?rate.prime:0
  return {base,over,sup,prime,total:base+sup+prime}
}

export function landPayroll(db,{list,transaction,apply,clock:now=Date.now}){
  db.exec(`CREATE TABLE IF NOT EXISTS pay_sheets(id INTEGER PRIMARY KEY,start TEXT NOT NULL,end TEXT NOT NULL,state TEXT NOT NULL,data TEXT NOT NULL,hash TEXT NOT NULL,created TEXT NOT NULL,author TEXT NOT NULL,closed TEXT,reason TEXT);
    CREATE TABLE IF NOT EXISTS pay_slips(sheet INTEGER NOT NULL,person INTEGER NOT NULL,name TEXT NOT NULL,paid TEXT,mode TEXT,payer TEXT,PRIMARY KEY(sheet,person));
    CREATE TABLE IF NOT EXISTS pay_days(person INTEGER NOT NULL,day TEXT NOT NULL,sheet INTEGER NOT NULL,PRIMARY KEY(person,day));
    CREATE TABLE IF NOT EXISTS pay_items(variable INTEGER PRIMARY KEY,sheet INTEGER NOT NULL)`)
  const today=()=>new Date(now()).toISOString().slice(0,10),audit=(action,id,user)=>db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES(?,'pay_sheets',?,?)").run(action,String(id),user.login)
  const access=(user,perm='read')=>check(['manager','superadmin','comptable'].includes(user?.role)&&right('variables',user,perm)&&right('journaliers',user,perm),'Paie réservée à la direction et à la comptabilité.',403)
  function period(from,to){
    check(real(from)&&real(to)&&from<=to,'Période invalide.');check(to<=today(),'La période se termine au plus tard aujourd’hui.');check(addDays(from,61)>to,'Période de 62 jours au plus.')
  }
  // Calcul sans écriture. « people » limite la feuille à quelques personnes.
  function compute(from,to,people=null){
    const ctx=context(list('landRows'),today()),rates=ctx.rows('journaliers'),notes=[],lines=[]
    const done=new Set(db.prepare('SELECT person,day FROM pay_days WHERE day BETWEEN ? AND ?').all(from,to).map(r=>r.person+'|'+r.day)),used=new Set(db.prepare('SELECT variable FROM pay_items').all().map(r=>r.variable))
    // Un taux qui change au milieu de la période oblige à la couper : aucune moyenne n’est inventée.
    const all=ctx.rows('cotisations'),taxes=all.filter(c=>c.depuis<=from&&(!c.fin||c.fin>=to)),moving=all.filter(c=>c.depuis<=to&&(!c.fin||c.fin>=from)&&!taxes.includes(c))
    const names=new Map();for(const c of taxes)names.set(c.nom,(names.get(c.nom)||0)+1)
    const twice=[...names].filter(([,n])=>n>1).map(([n])=>n)
    const stops=[...moving.map(c=>'Le taux « '+c.nom+' » change pendant la période. Faites une feuille avant et une feuille après.'),...twice.map(n=>'Deux taux « '+n+' » s’appliquent en même temps. Fermez l’ancien avec une date de fin.')]
    for(const p of ctx.rows('personnel').sort((a,b)=>String(a.nom).localeCompare(String(b.nom),'fr')||a.id-b.id)){
      if(people&&!people.includes(p.id))continue
      const own=rates.some(t=>t.personne===p.id||t.fonction&&t.fonction===p.fonction);if(!own&&p.fonction!=='Journalier')continue
      const worked=(ctx.index('pointages','personne').get(p.id)||[]).filter(x=>x.date>=from&&x.date<=to);if(!worked.length)continue
      const note=t=>notes.push({person:p.id,name:p.nom,text:t})
      // Journées déjà saisies à la main dans le même mois : rien ne dit lesquelles, donc rien n’est payé avant contrôle.
      const manual=(ctx.index('variables','personne').get(p.id)||[]).filter(v=>v.mois&&v.mois.slice(0,7)>=from.slice(0,7)&&v.mois.slice(0,7)<=to.slice(0,7)&&v.etat!=='Refusé')
      if(manual.some(v=>v.nature==='Journée de journalier')){note('Des journées sont déjà saisies à la main dans Primes & avances pour ce mois. Refusez ces lignes ou payez-les hors de cette feuille.');continue}
      const byDay=new Map();for(const x of worked)byDay.set(x.date,[...(byDay.get(x.date)||[]),x])
      const days=[];let paid=0,open=0,free=0
      for(const [date,shots] of [...byDay].sort((a,b)=>a[0].localeCompare(b[0]))){
        if(done.has(p.id+'|'+date)){paid++;continue}
        if(shots.some(x=>clock(x.arrivee)===null||clock(x.depart)===null)){open++;continue}
        const rate=rateOn(rates,p,date);if(!rate){free++;continue}
        const minutes=minutesOf(shots),site=shots.some(x=>x.lieu==='Terrain')
        days.push({date,minutes,rate:rate.id,tarif:rate.jour,site,...dayPay(minutes,rate,site)})
      }
      if(paid)note(paid+' journée(s) déjà payée(s), non reprise(s).');if(open)note(open+' journée(s) sans heure d’arrivée ou de départ. Complétez le pointage.');if(free)note(free+' journée(s) sans tarif à cette date.')
      if(!days.length)continue
      const late=sum(days,d=>d.over&&!d.sup?d.over:0);if(late)note(Math.floor(late/60)+' h '+String(late%60).padStart(2,'0')+' au-delà de la journée normale, sans prix d’heure supplémentaire.')
      const items=manual.filter(v=>v.etat==='Validé'&&!used.has(v.id)&&[...PLUS,...LESS].includes(v.nature)&&ctx.get('variables','montant',v)).map(v=>({id:v.id,nature:v.nature,objet:v.objet,montant:ctx.get('variables','montant',v)}))
      if(days.some(d=>d.sup)&&items.some(v=>v.nature==='Heures supplémentaires'))note('Des heures supplémentaires sont aussi saisies à la main : contrôlez qu’elles ne font pas double emploi.')
      if(days.some(d=>d.prime)&&items.some(v=>v.nature==='Prime de terrain'))note('Une prime de terrain est aussi saisie à la main : contrôlez qu’elle ne fait pas double emploi.')
      const base=sum(days,d=>d.base),over=sum(days,d=>d.sup),bonus=sum(days,d=>d.prime)+sum(items.filter(v=>PLUS.includes(v.nature)),v=>v.montant),brut=base+over+bonus,n=days.filter(d=>d.base).length
      const cuts=taxes.map(c=>{const cap=c.plafond?Math.min(brut,c.plafond*n):brut;return {nom:c.nom,source:c.source,depuis:c.depuis,base:cap,tauxSalarie:c.salarie??null,tauxEmployeur:c.employeur??null,salarie:Math.round(cap*(c.salarie||0)/100),employeur:Math.round(cap*(c.employeur||0)/100)}})
      const advance=-sum(items.filter(v=>v.nature==='Avance sur salaire'),v=>v.montant),held=-sum(items.filter(v=>v.nature==='Retenue'),v=>v.montant),legal=sum(cuts,c=>c.salarie),net=brut-legal-advance-held
      if(net<0)stops.push(p.nom+' : les avances et retenues dépassent le brut. Répartissez-les sur plusieurs périodes.')
      lines.push({person:p.id,fonction:p.fonction||'',jours:n,minutes:sum(days,d=>d.minutes),supminutes:sum(days,d=>d.sup?d.over:0),base,sup:over,primes:bonus,brut,cotisations:cuts,legal,charge:sum(cuts,c=>c.employeur),avances:advance,retenues:held,net,days,items})
    }
    const name=new Map(ctx.rows('personnel').map(p=>[p.id,p.nom])),data={from,to,rated:taxes.length>0,lines}
    return {data,digest:sha(JSON.stringify(data)),names:Object.fromEntries(lines.map(l=>[l.person,name.get(l.person)])),notes,stops}
  }
  const totals=lines=>Object.fromEntries(['jours','minutes','base','sup','primes','brut','legal','charge','avances','retenues','net'].map(k=>[k,sum(lines,l=>l[k])]))
  function view(r){
    const data=JSON.parse(r.data),slips=db.prepare('SELECT * FROM pay_slips WHERE sheet=? ORDER BY name COLLATE NOCASE,person').all(r.id),by=new Map(data.lines.map(l=>[l.person,l]))
    return {id:r.id,from:r.start,to:r.end,state:r.state,created:r.created,author:r.author,reason:r.reason,closed:r.closed,hash:r.hash,sound:sha(r.data)===r.hash,rated:data.rated,totals:totals(data.lines),lines:slips.map(s=>({...by.get(s.person),name:s.name,paid:s.paid,mode:s.mode,payer:s.payer}))}
  }
  const find=id=>{const r=db.prepare('SELECT * FROM pay_sheets WHERE id=?').get(Number(id)||0);check(r,'Feuille de paie introuvable.',404);return r}
  function overview(user){
    access(user)
    return {lead:['manager','superadmin'].includes(user.role),writable:right('variables',user,'write')&&right('journaliers',user,'write'),modes:MODES,sheets:db.prepare('SELECT * FROM pay_sheets ORDER BY id DESC LIMIT 300').all().map(r=>{const {lines,...v}=view(r);return {...v,people:lines.length,paid:lines.filter(l=>l.paid).length}})}
  }
  function read(id,user){access(user);return view(find(id))}
  function preview(d,user){
    access(user);period(d.from,d.to);const {data,...more}=compute(d.from,d.to)
    return {...more,rated:data.rated,totals:totals(data.lines),lines:data.lines.map(l=>({...l,name:more.names[l.person]}))}
  }
  // Une ligne de prime ou d’avance reprise passe à « Transmis » : l’écran Éléments de paie la garde, la feuille suivante l’ignore.
  const mark=(ids,etat,user,key)=>{const live=new Set(list('landRows').filter(r=>r.sheet==='variables').map(r=>r.id)),ops=ids.filter(id=>live.has(id)).map(id=>({op:'set',id,cells:{etat}}));for(let i=0;i<ops.length;i+=500)apply(ops.slice(i,i+500),key+'-'+i,user)}
  function close(d,user){
    access(user,'write');period(d.from,d.to)
    check(d.people===undefined||Array.isArray(d.people)&&d.people.length>0&&d.people.length<=2000&&d.people.every(Number.isSafeInteger),'Choisissez au moins une personne.')
    return transaction(()=>{
      const all=compute(d.from,d.to);check(all.digest===d.digest,'Un pointage, un tarif ou une avance a changé depuis l’affichage. Relisez la feuille.',409)
      const {data,names,stops}=d.people?compute(d.from,d.to,d.people):all
      check(!stops.length,stops[0],409);check(data.lines.length,'Aucune journée à payer sur cette période.',409)
      const text=JSON.stringify(data),id=(db.prepare('SELECT max(id) AS n FROM pay_sheets').get().n||0)+1
      db.prepare("INSERT INTO pay_sheets(id,start,end,state,data,hash,created,author) VALUES(?,?,?,'arrêtée',?,?,?,?)").run(id,d.from,d.to,text,sha(text),new Date(now()).toISOString(),user.name)
      const day=db.prepare('INSERT INTO pay_days(person,day,sheet) VALUES(?,?,?)'),item=db.prepare('INSERT INTO pay_items(variable,sheet) VALUES(?,?)'),slip=db.prepare('INSERT INTO pay_slips(sheet,person,name) VALUES(?,?,?)')
      for(const l of data.lines){slip.run(id,l.person,names[l.person]);for(const x of l.days)day.run(l.person,x.date,id);for(const v of l.items)item.run(v.id,id)}
      mark(data.lines.flatMap(l=>l.items.map(v=>v.id)),'Transmis',user,'paie-'+id+'-'+sha(text).slice(0,8))
      audit('close',id,user);return view(find(id))
    })
  }
  function pay(d,user){
    access(user,'write');check(MODES.includes(d.mode),'Choisissez le mode de paiement.');check(real(d.date)&&d.date<=today(),'Date de paiement invalide.')
    return transaction(()=>{
      const r=find(d.id);check(r.state==='arrêtée','Cette feuille est annulée.',409);check(d.date>=r.start,'Le paiement ne précède pas la période.')
      const done=db.prepare('UPDATE pay_slips SET paid=?,mode=?,payer=? WHERE sheet=? AND person=? AND paid IS NULL').run(d.date,d.mode,user.name,r.id,Number(d.person)||0)
      check(done.changes===1,'Cette personne est déjà payée ou absente de la feuille.',409);audit('pay',r.id+':'+d.person,user);return view(r)
    })
  }
  // Une feuille non payée s’annule : ses journées redeviennent à payer. Après un paiement, elle ne bouge plus.
  function cancel(d,user){
    access(user,'write');const reason=String(d.reason||'').trim();check(reason.length>=3&&reason.length<=300,'Indiquez le motif, en 300 caractères au plus.')
    return transaction(()=>{
      const r=find(d.id);check(r.state==='arrêtée','Cette feuille est déjà annulée.',409);check(!db.prepare('SELECT 1 FROM pay_slips WHERE sheet=? AND paid IS NOT NULL').get(r.id),'Une personne est déjà payée : cette feuille ne s’annule plus.',409)
      const items=db.prepare('SELECT variable FROM pay_items WHERE sheet=?').all(r.id).map(x=>x.variable)
      db.prepare('DELETE FROM pay_days WHERE sheet=?').run(r.id);db.prepare('DELETE FROM pay_items WHERE sheet=?').run(r.id)
      db.prepare("UPDATE pay_sheets SET state='annulée',closed=?,reason=? WHERE id=?").run(new Date(now()).toISOString(),reason,r.id)
      mark(items,'Validé',user,'paie-annule-'+r.id+'-'+r.hash.slice(0,8));audit('cancel',r.id,user);return view(find(r.id))
    })
  }
  // Personne effacée du registre Équipe : les montants restent, le nom et les libellés libres disparaissent.
  function forget(person){
    db.prepare("UPDATE pay_slips SET name='Personne supprimée' WHERE person=?").run(person)
    for(const r of db.prepare('SELECT id,data FROM pay_sheets WHERE id IN(SELECT sheet FROM pay_slips WHERE person=?)').all(person)){
      const data=JSON.parse(r.data),l=data.lines.find(x=>x.person===person);if(!l?.items.length)continue
      for(const v of l.items)v.objet='';const text=JSON.stringify(data);db.prepare('UPDATE pay_sheets SET data=?,hash=? WHERE id=?').run(text,sha(text),r.id)
    }
  }
  // Supprimer une fiche ne doit pas effacer par surprise le nom porté par des bulletins : la direction l’efface d’abord ici, en le disant.
  const GONE='Personne supprimée',named=person=>db.prepare("SELECT count(*) AS n FROM pay_slips p JOIN pay_sheets s ON s.id=p.sheet WHERE p.person=? AND p.name<>? AND s.state='arrêtée'").get(person,GONE).n
  function keep(person){const n=named(person);check(!n,'Cette personne figure sur '+n+' bulletin(s) de paie. Décochez « Actif » pour garder les bulletins. Pour effacer son nom, la direction le fait d’abord dans Paie des journaliers.',409)}
  function erase(d,user){
    access(user,'write');check(['manager','superadmin'].includes(user.role),'Seule la direction efface un nom.',403);const id=Number(d.person)||0
    return transaction(()=>{const r=find(d.id);check(db.prepare('SELECT 1 FROM pay_slips WHERE sheet=? AND person=? AND name<>?').get(r.id,id,GONE),'Nom déjà effacé, ou personne absente de la feuille.',404)
      check(!db.prepare("SELECT 1 FROM pay_slips p JOIN pay_sheets s ON s.id=p.sheet WHERE p.person=? AND p.paid IS NULL AND s.state='arrêtée'").get(id),'Un bulletin de cette personne reste à payer. Notez le paiement ou annulez la feuille d’abord.',409)
      forget(id);audit('erase',id,user);return view(find(r.id))})
  }
  return {overview,read,preview,close,pay,cancel,forget,keep,erase}
}
const present=db=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='pay_sheets'").get()
export function attachPayroll(db,data){
  if(!present(db))return
  const out=Object.fromEntries(Object.entries(TABLES).map(([t,c])=>[t,db.prepare('SELECT '+c.join(',')+' FROM '+t+' ORDER BY 1,2').all()]));if(out.pay_sheets.length)data.payroll=out
}
export function restorePayroll(db,saved){
  if(!present(db))return
  for(const t of Object.keys(TABLES))db.exec('DELETE FROM '+t)
  if(saved===undefined)return
  check(saved&&Object.keys(TABLES).every(t=>Array.isArray(saved[t])&&saved[t].length<=2e6)&&saved.pay_sheets.every(r=>typeof r?.data==='string'&&sha(r.data)===r.hash&&['arrêtée','annulée'].includes(r.state)),'Feuilles de paie altérées dans la sauvegarde.')
  // Les journées payées sont relues dans les feuilles : une liste raccourcie ne rouvre pas un paiement.
  const live=saved.pay_sheets.filter(r=>r.state==='arrêtée').flatMap(r=>JSON.parse(r.data).lines.flatMap(l=>l.days.map(d=>l.person+'|'+d.date+'|'+r.id))),known=new Set(saved.pay_days.map(d=>d.person+'|'+d.day+'|'+d.sheet))
  check(live.length===known.size&&live.every(k=>known.has(k)),'Journées payées incohérentes dans la sauvegarde.')
  for(const [t,c] of Object.entries(TABLES)){const put=db.prepare(`INSERT INTO ${t}(${c.join(',')}) VALUES(${c.map(()=>'?').join(',')})`);for(const r of saved[t])put.run(...c.map(k=>r[k]??null))}
}
