// Numéros des plans émis · attribués par le serveur à la validation, jamais réutilisés, chaînés par empreinte.
import {createHash} from 'node:crypto'

function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const sha=v=>createHash('sha256').update(v).digest('hex')
const columns=['id','seq','version','number','plan','state','prev','hash','issued','author']
const ABIDJAN=new Set(['ABIDJAN','ABOBO','ADJAME','ANYAMA','ATTECOUBE','BINGERVILLE','COCODY','KOUMASSI','MARCORY','PLATEAU','PORT BOUET','SONGON','TREICHVILLE','YOPOUGON'])
const plain=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim()
// Code court du lieu, propre au logiciel : ABJ pour les communes d’Abidjan, sinon les trois premières lettres.
export const place=commune=>{const c=plain(commune);return !c?'CIV':ABIDJAN.has(c)?'ABJ':c.replace(/ /g,'').slice(0,3).padEnd(3,'X')}
// L’état peut passer de « Validé » à « Remplacé » : il ne fait pas partie du contenu signé.
const digest=cells=>sha(JSON.stringify(Object.entries(cells).filter(([k,v])=>k!=='etat'&&v!=null).sort(([a],[b])=>a<b?-1:1)))
const link=r=>sha(JSON.stringify([r.prev,r.seq,r.version,r.number,r.plan,r.state,r.issued,r.author]))
const present=db=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='plan_numbers'").get()

export function planNumbers(db,{list}){
  db.exec(`CREATE TABLE IF NOT EXISTS plan_numbers(id INTEGER PRIMARY KEY,seq INTEGER NOT NULL,version INTEGER NOT NULL,number TEXT UNIQUE NOT NULL,plan INTEGER NOT NULL,state TEXT NOT NULL,prev TEXT NOT NULL,hash TEXT NOT NULL,issued TEXT NOT NULL,author TEXT NOT NULL,UNIQUE(seq,version));
    CREATE TABLE IF NOT EXISTS plan_series(id INTEGER PRIMARY KEY CHECK(id=1),last INTEGER NOT NULL,prefix TEXT NOT NULL)`)
  const series=()=>db.prepare('SELECT last,prefix FROM plan_series WHERE id=1').get()||{last:0,prefix:'CAB'}
  const keep=s=>db.prepare('INSERT INTO plan_series(id,last,prefix) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET last=max(plan_series.last,excluded.last),prefix=excluded.prefix').run(s.last,s.prefix)
  const rows=()=>db.prepare('SELECT * FROM plan_numbers ORDER BY id').all()
  // Appelé dans la transaction qui valide le plan. Rend les cellules complétées.
  function issue(id,cells,user,now){
    const parent=cells.remplace&&db.prepare('SELECT seq FROM plan_numbers WHERE plan=?').get(cells.remplace),s=series()
    const seq=parent?parent.seq:s.last+1,version=parent?db.prepare('SELECT max(version) AS n FROM plan_numbers WHERE seq=?').get(seq).n+1:Math.max(1,Math.trunc(cells.version||1))
    check(version<1000,'Numéro de version trop élevé.')
    const plot=cells.parcelle&&list('landRows').find(r=>r.id===cells.parcelle&&r.sheet==='parcelles')
    const number=[s.prefix,now.slice(0,4),place(plot?.cells.commune),String(seq).padStart(5,'0'),'V'+version].join('-')
    const out={...cells,version,emission:number},last=db.prepare('SELECT id,hash FROM plan_numbers ORDER BY id DESC LIMIT 1').get()
    const r={id:(last?.id||0)+1,seq,version,number,plan:id,state:digest(out),prev:last?.hash||'',issued:now,author:user.name}
    r.hash=link(r)
    db.prepare('INSERT INTO plan_numbers('+columns.join(',')+') VALUES('+columns.map(()=>'?').join(',')+')').run(...columns.map(k=>r[k]))
    keep({...s,last:Math.max(s.last,seq)})
    return out
  }
  function audit(){
    const all=rows(),plans=new Map(list('landRows').filter(r=>r.sheet==='plans').map(r=>[r.id,r.cells])),problems=[]
    let prev=''
    const seen=new Set()
    all.forEach((r,i)=>{
      const cells=plans.get(r.plan);seen.add(r.plan)
      if(r.id!==i+1||r.prev!==prev||r.hash!==link(r))problems.push({number:r.number,what:'Registre des numéros modifié ou incomplet'})
      if(!cells)problems.push({number:r.number,what:'Plan absent des registres'})
      else if(cells.emission!==r.number||digest(cells)!==r.state)problems.push({number:r.number,what:'Plan modifié depuis son émission'})
      prev=r.hash
    })
    const used=new Set(all.map(r=>r.seq)),s=series()
    for(let n=1;n<=s.last;n++)if(!used.has(n))problems.push({number:String(n).padStart(5,'0'),what:'Numéro manquant dans la suite'})
    for(const [id,c] of plans)if(c.emission&&!seen.has(id))problems.push({number:c.emission,what:'Numéro inconnu du registre'})
    // Les plans validés avant ce registre gardent leur ancien numéro.
    const older=[...plans.values()].filter(c=>['Validé','Remplacé'].includes(c.etat)&&!c.emission).length
    return {prefix:s.prefix,last:s.last,count:all.length,older,problems:problems.slice(0,200),ok:!problems.length,list:all.slice(-200).reverse().map(({number,plan,issued,author})=>({number,plan,issued,author}))}
  }
  function setPrefix(value,user){
    check(['manager','superadmin'].includes(user.role),'Préfixe réservé à la direction.',403)
    const prefix=typeof value==='string'?value.trim().toUpperCase():'';check(/^[A-Z0-9]{2,8}$/.test(prefix),'Préfixe de 2 à 8 lettres ou chiffres, sans accent.')
    keep({...series(),prefix});db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES('update','plan_series','1',?)").run(user.login)
    return audit()
  }
  return {issue,audit,setPrefix}
}
export function attachPlans(db,data){
  if(!present(db))return
  const rows=db.prepare('SELECT '+columns.join(',')+' FROM plan_numbers ORDER BY id').all(),series=db.prepare('SELECT last,prefix FROM plan_series WHERE id=1').get()
  if(rows.length||series)data.planNumbers={rows,series:series||{last:0,prefix:'CAB'}}
}
// Un numéro émis après la sauvegarde reste consommé : le compteur ne recule jamais.
export function restorePlans(db,saved){
  if(!present(db)||saved===undefined)return
  const {rows,series}=saved||{}
  check(Array.isArray(rows)&&rows.length<=100000&&Number.isSafeInteger(series?.last)&&series.last>=0&&/^[A-Z0-9]{2,8}$/.test(series.prefix),'Registre des numéros de plan invalide.')
  let prev=''
  rows.forEach((r,i)=>{check(r?.id===i+1&&r.prev===prev&&r.hash===link(r),'Registre des numéros de plan incohérent.');prev=r.hash})
  const local=db.prepare('SELECT id,hash FROM plan_numbers ORDER BY id').all(),same=local.every((r,i)=>i>=rows.length||r.hash===rows[i].hash)
  if(!same)db.exec('DELETE FROM plan_numbers')
  const add=db.prepare('INSERT INTO plan_numbers('+columns.join(',')+') VALUES('+columns.map(()=>'?').join(',')+')')
  for(const r of rows.slice(same?local.length:0))add.run(...columns.map(k=>r[k]))
  db.prepare('INSERT INTO plan_series(id,last,prefix) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET last=max(plan_series.last,excluded.last),prefix=excluded.prefix').run(Math.max(series.last,...rows.map(r=>r.seq)),series.prefix)
}
