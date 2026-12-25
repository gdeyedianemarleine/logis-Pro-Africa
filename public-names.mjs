// Nom court des pages publiques · une seule liste pour toutes les agences du serveur, dans la base des comptes.
// Un nom retiré reste bloqué un an : un ancien lien imprimé ne peut pas mener chez un autre cabinet.
const HOLD=365*86400000,KEEP=5
// Noms du service et noms d’administrations ou d’organismes : aucun cabinet ne peut se présenter ainsi.
const RESERVED=new Set(('admin administration aide accueil agence agences api app application assistance auth avis bank banque bceao blog cadastre catalogue cepici cie client clients compte connexion conservation-fonciere contact cote-divoire demarches demo dgi '+
  'diaspora direction domaine etat foncier gouv gouvernement gouv-ci guichet guichet-unique gufh help impots justice logis logis-pro logis-pro-africa logispro login mairie ministere mon-compte notaire notaires afor oge oge-ci oneci paiement paystack prefecture police portail portal '+
  'public republique root saas securite service-public sigfu sodeci sous-prefecture static superadmin support test tresor tribunal urbanisme verifier verification vote www').split(' '))
function check(ok,message,status=422){if(!ok)throw Object.assign(Error(message),{status})}
export const NAME=/^(?=.{3,40}$)(?!\d+$)[a-z0-9]+(?:-[a-z0-9]+)*$/

export function publicNames(db,{clock=Date.now}={}){
  db.exec('CREATE TABLE IF NOT EXISTS public_names(name TEXT PRIMARY KEY,agencyId INTEGER NOT NULL,created INTEGER NOT NULL,released INTEGER)')
  const of=agencyId=>db.prepare('SELECT name FROM public_names WHERE agencyId=? AND released IS NULL').get(agencyId)?.name||null
  const find=name=>typeof name==='string'&&NAME.test(name)?db.prepare('SELECT agencyId FROM public_names WHERE name=? AND released IS NULL').get(name)?.agencyId??null:null
  const release=agencyId=>db.prepare('UPDATE public_names SET released=? WHERE agencyId=? AND released IS NULL').run(clock(),agencyId).changes===1
  function take(agencyId,name){
    check(typeof name==='string'&&NAME.test(name),'Choisissez 3 à 40 caractères : lettres sans accent, chiffres et tirets.')
    db.exec('BEGIN IMMEDIATE')
    try{
      db.prepare('DELETE FROM public_names WHERE released<?').run(clock()-HOLD)
      const old=db.prepare('SELECT agencyId,released FROM public_names WHERE name=?').get(name)
      // Même réponse pour un nom réservé, pris ou bloqué : rien n’est dit d’un autre cabinet.
      check(!RESERVED.has(name)&&(!old||old.agencyId===agencyId),'Ce nom n’est pas disponible. Essayez avec votre ville.',409)
      if(old&&!old.released){db.exec('COMMIT');return name}
      check(old||db.prepare('SELECT count(*) AS n FROM public_names WHERE agencyId=?').get(agencyId).n<KEEP,KEEP+' noms au maximum par an. Reprenez un de vos anciens noms.',409)
      release(agencyId)
      db.prepare('INSERT INTO public_names VALUES(?,?,?,NULL) ON CONFLICT(name) DO UPDATE SET created=excluded.created,released=NULL').run(name,agencyId,clock())
      db.exec('COMMIT');return name
    }catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
  }
  return {of,find,take,release}
}
