// Écrit user_guide.md et la liste des chapitres à partir du même contenu que la page interactive.
require('../../public/guide-data.js');require('../../public/guide-video.js')
const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'../..')
const time=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0')
const G=globalThis.LOGIS_GUIDE,V=globalThis.LOGIS_VIDEO
exports.guide=()=>`# Mode d’emploi · Logis Pro Africa

Version interactive : ouvrez **Centre d’aide → Mode d’emploi interactif** dans l’application (page \`/guide.html\`). Elle ajoute la recherche, les étapes à cocher, les vidéos et un test. Ce fichier est produit par \`node scripts/video/document.cjs\` : modifiez \`public/guide-data.js\`, pas ce texte.
${Object.values(G).map(g=>`\n# ${g.titre}\n${g.parties.map(([p,l])=>`\n## ${p}\n${l.map(c=>`\n### ${c[2]}\n\n${c[3]}\n\n${c[4].map((s,i)=>`${i+1}. ${s}`).join('\n')}\n\n> **À savoir.** ${c[5]}\n`).join('')}`).join('')}`).join('')}`
exports.chapters=()=>Object.entries(G).map(([k,g])=>`## ${g.titre} · ${time(V[k].duree)}\n\n${V[k].chapitres.map(([id,at])=>`- ${time(at)} · ${g.parties.flatMap(p=>p[1]).find(c=>c[0]===id)[2]}`).join('\n')}\n`).join('\n')
exports.formation=()=>`# Vidéos de prise en main

Deux vidéos présentent l’application, une par métier : \`public/formation-locatif.mp4\` et \`public/formation-foncier.mp4\`. Dans l’application, choisir **Démonstration vidéo** depuis Mes raccourcis ou le Centre d’aide. Une agence locative ne voit que la vidéo locative ; une agence foncière, que la vidéo foncière. Le lecteur donne accès à chaque chapitre, aux sous-titres français et au téléchargement. La vidéo n’est demandée qu’à son ouverture et n’est pas gardée hors connexion : la télécharger au préalable si besoin.

Les écrans sont ceux de l’application réelle, filmés sur une base de démonstration fictive. Aucun compte réel n’est utilisé.

## Refaire une vidéo

1. Modifier les phrases et les gestes dans \`scripts/video/scenes-locatif.cjs\` ou \`scenes-foncier.cjs\`, et les titres dans \`public/guide-data.js\`.
2. Produire la voix : \`python scripts/video/voix.py phrases.json modele.onnx <travail>/voix\`.
3. Filmer : \`node scripts/video/filmer.cjs <locatif|foncier> <travail> <part> <parts> [chapitres]\`.
4. Monter : \`node scripts/video/monter.cjs <locatif|foncier> <travail>\` (FFmpeg requis). Les sous-titres, repères et images des fiches sont écrits en même temps.
5. Mettre à jour les documents : \`node scripts/video/document.cjs\`.

## Crédits

Voix de synthèse [sherpa-onnx et Piper fr_FR-siwis-medium](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models), d’après le [corpus SIWIS](https://datashare.is.ed.ac.uk/handle/10283/2353) sous [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Piste générée, normalisée et synchronisée aux actions.

${exports.chapters()}`
if(require.main===module){fs.writeFileSync(path.join(root,'user_guide.md'),exports.guide());fs.writeFileSync(path.join(root,'docs/formation.md'),exports.formation())}
