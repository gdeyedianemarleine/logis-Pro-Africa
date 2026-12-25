// Badge QR de pointage · signé par le serveur pour une personne et un seul jour, lu par l’appareil du chef d’équipe.
// L’heure et la date viennent du serveur. Un QR d’un autre jour, modifié ou remplacé est refusé.
import './public/land-core.js'
import './public/land-schema.js'
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto'

const {right,addDays}=globalThis.landSheets
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const LEADS=['manager','superadmin'],fr=d=>d.split('-').reverse().join('/'),SHAPE=/^LPB1\.(\d{1,12})\.(\d{1,12})\.(\d{8})\.(\d{1,6})\.([\w-]{22})$/
const real=d=>typeof d==='string'&&/^20\d{2}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
const SCANS=['id','person','way','at','by','byName','row']

export function landBadges(db,{list,transaction,apply,secrets,agencyId,sees=()=>true,clock=Date.now}){
  db.exec(`CREATE TABLE IF NOT EXISTS badge_key(id INTEGER PRIMARY KEY CHECK(id=1),sealed TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS badge_serials(person INTEGER PRIMARY KEY,serial INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS badge_scans(id INTEGER PRIMARY KEY AUTOINCREMENT,person INTEGER NOT NULL,way TEXT NOT NULL,at TEXT NOT NULL,by INTEGER NOT NULL,byName TEXT NOT NULL,row INTEGER NOT NULL)`)
  let ready
  function key(){
    if(ready)return ready
    const saved=db.prepare('SELECT sealed FROM badge_key').get();if(saved)try{return ready=Buffer.from(secrets.open('badge',saved.sealed),'hex')}catch{}
    // Première utilisation, ou clé de chiffrement changée : les badges déjà imprimés cessent d’être lus.
    const fresh=randomBytes(32);db.prepare('INSERT INTO badge_key(id,sealed) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET sealed=excluded.sealed').run(secrets.seal('badge',fresh.toString('hex')));return ready=fresh
  }
  const iso=()=>new Date(clock()).toISOString(),today=()=>iso().slice(0,10),serial=p=>db.prepare('SELECT serial FROM badge_serials WHERE person=?').get(p)?.serial||1
  const rows=sheet=>list('landRows').filter(r=>r.sheet===sheet),login=v=>String(v||'').trim().toLowerCase()
  const mac=text=>createHmac('sha256',key()).update('pointage|'+text).digest().subarray(0,16).toString('base64url')
  const make=(person,day)=>{const text=[agencyId,person,day.replaceAll('-',''),serial(person)].join('.');return 'LPB1.'+text+'.'+mac(text)}
  const lead=user=>LEADS.includes(user.role)&&!(user.restrictions||[]).includes('readOnly')
  const mine=user=>{const l=rows('personnel').filter(r=>r.cells.actif&&r.cells.compte&&login(r.cells.compte)===login(user.login));return l.length===1?l[0]:null}
  const audit=(action,id,user)=>db.prepare("INSERT INTO audit(action,kind,id,actor) VALUES(?,'badge',?,?)").run(action,String(id),user.login)

  function overview(user){
    const me=mine(user),read=right('pointages',user),since=addDays(today(),-31)
    return {today:today(),lead:lead(user),reader:right('pointages',user,'write'),mine:me?{name:me.cells.nom,token:make(me.id,today())}:null,
      // Heures relevées par badge : l’écran les compare au registre, que l’on peut modifier à la main.
      scans:read?db.prepare('SELECT * FROM badge_scans WHERE at>=? ORDER BY id DESC LIMIT 2000').all(since).filter(s=>sees(user,s.person)).map(s=>({row:s.row,person:s.person,way:s.way,at:s.at,by:s.byName})):[]}
  }
  function cards(d,user){
    check(lead(user),'Seule la direction imprime les badges.',403);check(real(d.from)&&d.from>=today()&&d.from<=addDays(today(),62),'Choisissez un premier jour à venir, dans les deux mois.');check(Number.isInteger(d.days)&&d.days>=1&&d.days<=31,'De 1 à 31 jours.')
    check(Array.isArray(d.people)&&d.people.length>0&&d.people.length<=60&&d.people.every(Number.isSafeInteger)&&d.people.length*d.days<=620,'Choisissez moins de personnes ou moins de jours.')
    const team=new Map(rows('personnel').filter(r=>r.cells.actif).map(r=>[r.id,r])),out=[...new Set(d.people)].map(id=>{const p=team.get(id);check(p,'Personne introuvable ou inactive.',404);return {id,name:p.cells.nom,role:p.cells.fonction||'',days:Array.from({length:d.days},(_,i)=>{const day=addDays(d.from,i);return {day,token:make(id,day)}})}})
    audit('print',out.map(p=>p.id).join(',').slice(0,200),user);return {cards:out}
  }
  // Badge perdu ou photographié : les anciens QR de la personne cessent d’être lus tout de suite.
  function renew(d,user){
    check(lead(user),'Seule la direction remplace un badge.',403);const p=rows('personnel').find(r=>r.id===d.person);check(p,'Personne introuvable.',404)
    db.prepare('INSERT INTO badge_serials(person,serial) VALUES(?,2) ON CONFLICT(person) DO UPDATE SET serial=serial+1').run(p.id);audit('renew',p.id,user);return {ok:true,name:p.cells.nom}
  }
  function verify(token){
    const m=SHAPE.exec(typeof token==='string'?token.trim():'');check(m,'Ce QR n’est pas un badge de pointage.');const [,agency,person,day,no,sig]=m
    const good=Buffer.from(mac([agency,person,day,no].join('.'))),got=Buffer.from(sig);check(good.length===got.length&&timingSafeEqual(good,got)&&Number(agency)===agencyId,'Badge non reconnu : il ne vient pas de cette agence ou il a été modifié.',403)
    const date=day.slice(0,4)+'-'+day.slice(4,6)+'-'+day.slice(6);check(date===today(),'Ce badge vaut pour le '+fr(date)+' seulement.',409);check(Number(no)===serial(Number(person)),'Ce badge a été remplacé.',409)
    return Number(person)
  }
  function scan(d,user){
    check(right('pointages',user,'write'),'Pointage non autorisé pour ce compte.',403);check(['arrivee','depart'].includes(d.way),'Choisissez Arrivée ou Départ.')
    const id=verify(d.token),p=rows('personnel').find(r=>r.id===id);check(p&&sees(user,id),'Personne introuvable.',404);check(p.cells.actif,'Cette personne n’est plus active.',409)
    check(login(p.cells.compte)!==login(user.login)||!p.cells.compte,'Une autre personne doit lire votre badge.',403)
    // La position n’est gardée qu’avec l’accord coché sur l’écran.
    let at=null;if(d.accord===true&&d.lat!==undefined){check(Number.isFinite(d.lat)&&Math.abs(d.lat)<=90&&Number.isFinite(d.lon)&&Math.abs(d.lon)<=180&&(d.precision===undefined||Number.isFinite(d.precision)&&d.precision>=0&&d.precision<1e6),'Position invalide.');at=[d.lat,d.lon,d.precision??null]}
    const mission=d.mission?rows('missions').find(r=>r.id===Number(d.mission)):null;if(d.mission)check(mission&&sees(user,mission.id),'Mission introuvable.',404)
    return transaction(()=>{
      const stamp=iso(),hour=stamp.slice(11,16),day=stamp.slice(0,10),open=rows('pointages').filter(r=>r.cells.personne===id&&r.cells.date===day&&r.cells.arrivee&&!r.cells.depart).at(-1),token=randomBytes(8).toString('hex');let row
      if(d.way==='arrivee'){
        check(!open,p.cells.nom+' est déjà pointé(e) depuis '+open?.cells.arrivee+'.',409)
        const cells={objet:('Badge · '+(mission?.cells.objet||'Présence')).slice(0,200),personne:id,date:day,lieu:mission?'Terrain':['Bureau','Terrain'].includes(d.lieu)?d.lieu:'Bureau',arrivee:hour,...(mission?{mission:mission.id}:{}),...(at?{lat:at[0],lon:at[1],...(at[2]===null?{}:{precision:at[2]})}:{})}
        row=apply([{op:'add',sheet:'pointages',cells}],'badge-'+token,user).rows[0].id
      }else{
        check(open,'Aucune arrivée ouverte aujourd’hui pour '+p.cells.nom+'.',409)
        row=open.id;apply([{op:'set',id:row,cells:{depart:hour,...(at?{latfin:at[0],lonfin:at[1],...(at[2]===null?{}:{precisionfin:at[2]})}:{})}}],'badge-'+token,user)
      }
      db.prepare('INSERT INTO badge_scans(person,way,at,by,byName,row) VALUES(?,?,?,?,?,?)').run(id,d.way,stamp,user.id,user.name,row)
      return {ok:true,name:p.cells.nom,way:d.way,hour,located:!!at}
    })
  }
  const forget=person=>{db.prepare('DELETE FROM badge_scans WHERE person=?').run(person);db.prepare('DELETE FROM badge_serials WHERE person=?').run(person)}
  return {overview,cards,renew,scan,forget}
}
const present=db=>!!db?.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='badge_scans'").get()
// La clé de signature reste hors de la sauvegarde.
export function attachBadges(db,data){
  if(!present(db))return
  const serials=db.prepare('SELECT person,serial FROM badge_serials ORDER BY person').all(),scans=db.prepare('SELECT '+SCANS.join(',')+' FROM badge_scans ORDER BY id').all();if(serials.length||scans.length)data.badges={serials,scans}
}
export function restoreBadges(db,saved){
  if(!present(db))return
  db.exec('DELETE FROM badge_scans');if(saved===undefined)return
  check(Array.isArray(saved?.serials)&&Array.isArray(saved?.scans)&&saved.scans.length<=2e6&&saved.serials.every(r=>Number.isSafeInteger(r?.person)&&Number.isSafeInteger(r.serial)&&r.serial>0)&&saved.scans.every(r=>['arrivee','depart'].includes(r?.way)&&typeof r.at==='string'),'Badges invalides dans la sauvegarde.')
  // Un badge remplacé depuis la sauvegarde reste refusé.
  for(const r of saved.serials)db.prepare('INSERT INTO badge_serials VALUES(?,?) ON CONFLICT(person) DO UPDATE SET serial=max(serial,excluded.serial)').run(r.person,r.serial)
  const put=db.prepare('INSERT INTO badge_scans('+SCANS.join(',')+') VALUES('+SCANS.map(()=>'?').join(',')+')');for(const r of saved.scans)put.run(...SCANS.map(k=>r[k]??null))
}
