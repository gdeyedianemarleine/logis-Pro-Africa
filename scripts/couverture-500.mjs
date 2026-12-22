// Assemble public/land-coverage.json et docs/couverture-foncier-500.md
// à partir des intitulés déjà publiés et du relevé scripts/couverture-500.txt.
import {readFile,writeFile} from 'node:fs/promises'
const root=new URL('../',import.meta.url),source=process.argv[2]||new URL('public/land-coverage.json',root)
const data=JSON.parse(await readFile(source,'utf8'))
const items=Array.isArray(data)?data:data.items
const states={L:'Disponible',E:'Déjà présent',P:'Partiel',X:'Service externe requis',N:'Non réalisé'}
const rows=(await readFile(new URL('couverture-500.txt',import.meta.url),'utf8')).trim().split('\n').map(l=>/^(\d+) ([LEPXN]) (\S+)(?: (.*))?$/.exec(l))
if(rows.length!==500||rows.some((r,i)=>!r||+r[1]!==i+1))throw Error('Relevé incomplet.')
const out=items.map(([n,pillar,text],i)=>[n,pillar,text.trim(),rows[i][2],rows[i][3]==='-'?'':rows[i][3],rows[i][4]||''])
const pillars=['Interconnexions administratives','Vérification foncière','Géolocalisation et SIG','Topographie','Plans et DAO','Procédures urbaines','Foncier rural','Lotissement et commercialisation','Gestion locative','Expertise','Sécurité et authentification','Facturation et finances','Mobilité terrain','Portails clients','Matériel et logistique','Équipes et planning','Relation client','Intelligence artificielle','Pilotage','Architecture technique']
await writeFile(new URL('public/land-coverage.json',root),JSON.stringify({pillars,items:out}))
const count=(list,k)=>list.filter(r=>r[3]===k).length
await writeFile(new URL('docs/couverture-foncier-500.md',root),`# Couverture des 500 exigences foncières

Relevé établi par lecture du code et des essais automatiques. Il ne vaut pas homologation par une administration.

| État | Exigences | Signification |
| --- | ---: | --- |
| Disponible | ${count(out,'L')} | Utilisable dans le tableur ou l’atelier |
| Déjà présent | ${count(out,'E')} | Couvert par un module antérieur |
| Partiel | ${count(out,'P')} | Une partie fonctionne, la limite est indiquée |
| Service externe requis | ${count(out,'X')} | Convention, matériel ou contrat à obtenir |
| Non réalisé | ${count(out,'N')} | Aucun développement livré |

${pillars.map((p,i)=>{const list=out.filter(r=>String(r[1])===String(i+1));return `## ${i+1}. ${p}

| N° | Exigence | État | Limite |
| ---: | --- | --- | --- |
${list.map(r=>`| ${r[0]} | ${r[2].replace(/\|/g,'/')} | ${states[r[3]]} | ${r[5]} |`).join('\n')}`}).join('\n\n')}
`)
console.log(Object.keys(states).map(k=>states[k]+' '+count(out,k)).join(' · '))
