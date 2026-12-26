// Consultations et sorties de fichiers faites hors connexion, transmises au retour. Voir public/land-trace.js.
// Le compte est celui de la session. L’heure vient de l’appareil et n’est pas contrôlable : chaque ligne le dit.
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
const KINDS={view:'landRows',list:'landSheet',name:'landFiles',more:'landTrace'},DIGEST=/^[a-f0-9]{64}$/

export const printed=(name,digest)=>digest===undefined?name:(check(typeof digest==='string'&&DIGEST.test(digest),'Empreinte SHA-256 attendue.'),name+' · sha256:'+digest)
export function receiveOffline(db,items,user,{on,visible,may,warn=()=>{}}){
  check(Array.isArray(items)&&items.length>=1&&items.length<=100,'De 1 à 100 lignes par envoi.')
  const lines=items.map(x=>{
    const what=x&&Object.keys(KINDS).filter(k=>x[k]!==undefined);check(what?.length===1&&typeof x.key==='string'&&/^[a-f0-9]{24}$/.test(x.key),'Ligne de trace invalide.')
    check(typeof x.at==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x.at)&&Number.isFinite(Date.parse(x.at)),'Heure de l’appareil invalide.')
    const k=what[0],v=x[k]
    if(k==='view')check(Number.isSafeInteger(v)&&v>0,'Fiche invalide.')
    if(k==='more')check(Number.isSafeInteger(v)&&v>0&&v<1e7,'Nombre invalide.')
    if(k==='list')check(typeof v==='string'&&/^[a-zA-Z0-9]{1,40}$/.test(v),'Registre invalide.')
    if(k==='name')check(typeof v==='string'&&v.trim()&&v.length<=160&&!/\p{Cc}/u.test(v),'Nom de fichier invalide.')
    // Droits relus maintenant. Une consultation qui a eu lieu reste notée, avec cette réserve ; la réponse n’en dit rien.
    const open=k==='view'?visible(v):k==='list'?may(v):true
    const text=k==='name'?printed(v,x.digest):k==='more'?v+' consultation(s) de plus, file pleine':String(v)
    return {k,key:x.key,text:text+(open?'':' · accès refusé au retour')+' · hors ligne, heure de l’appareil '+x.at+' · '+x.key}
  })
  db.exec('BEGIN IMMEDIATE')
  try{
    // Le journal lui-même sert de mémoire : une ligne déjà inscrite pour ce compte est reconnue à son numéro.
    const known=new Set(db.prepare("SELECT id FROM audit WHERE actor=? AND id LIKE '% · hors ligne, heure de l’appareil %'").all(user.login).map(r=>r.id.slice(-24)))
    const add=db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)');let kept=0,files=0
    for(const l of lines){
      // Les ouvertures suivent la règle de la direction ; les fichiers sortis sont toujours notés.
      if(known.has(l.key)||l.k!=='name'&&!on)continue
      known.add(l.key);add.run(l.k==='name'?'export':'read',KINDS[l.k],l.text,user.login);kept++;if(l.k==='name')files++
    }
    db.exec('COMMIT')
    const alert=files>=15;if(alert)warn(files)
    return {ok:true,recues:lines.length,inscrites:kept,...(alert?{alert}:{})}
  }catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
}
// Qui a sorti ce fichier exact ? Réservé à la direction.
export const exporters=(db,digest)=>DIGEST.test(digest)?db.prepare("SELECT at,id,actor FROM (SELECT seq,at,id,actor,action,kind FROM audit UNION ALL SELECT seq,at,id,actor,action,kind FROM audit_past) WHERE action='export' AND kind='landFiles' AND id LIKE ? ORDER BY at DESC,seq DESC LIMIT 20").all('% · sha256:'+digest+'%').map(r=>{
  const m=/hors ligne, heure de l’appareil (\S+)/.exec(r.id);return {type:'Sorti par '+r.actor+(m?' hors ligne, heure de l’appareil':''),nom:r.id.split(' · sha256:')[0],date:m?m[1]:r.at.replace(' ','T')+'Z',compte:r.actor}
}):[]
