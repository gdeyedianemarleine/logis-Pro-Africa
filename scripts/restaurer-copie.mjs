// Reprise après sinistre · récupère la dernière copie d’une agence, ou des comptes, depuis le second stockage.
// Usage : node scripts/restaurer-copie.mjs agence 1 sauvegarde.json   puis écran « Sauvegardes », « Vérification & Restauration ».
//         node scripts/restaurer-copie.mjs comptes comptes.auth.sqlite puis placez ce fichier à côté de la base, serveur arrêté.
// Variables : BACKUP_S3_* (ou S3_*) et la même VAULT_KEY qu’au moment de la copie. Aucun fichier existant n’est remplacé.
import {gunzipSync} from 'node:zlib'
import {writeFileSync} from 'node:fs'
import {copyConfig} from '../backup-copies.mjs'
import {objectStore} from '../object-store.mjs'

const [what,a,b]=process.argv.slice(2),out=what==='agence'?b:a
if(!(what==='agence'&&/^\d+$/.test(a||'')&&b||what==='comptes'&&a)){console.error('Usage : agence <numéro> <fichier.json> | comptes <fichier.sqlite>');process.exit(2)}
const config=copyConfig();if(!config.ready){console.error(config.reason);process.exit(1)}
const store=objectStore(config),keys=(await store.list(what==='agence'?'agence-'+a+'/sauvegardes/':'plateforme/comptes/')).filter(k=>k.endsWith('.lpb')).sort(),key=keys.at(-1)
if(!key){console.error('Aucune copie trouvée.');process.exit(1)}
const bytes=await store.get(key);writeFileSync(out,what==='agence'?gunzipSync(bytes):bytes,{flag:'wx',mode:0o600});console.log('Copie '+key+' écrite dans '+out)
