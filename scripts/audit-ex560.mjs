// Depuis la racine : node scripts/audit-ex560.mjs ../recette560/recette.csv [../audit560] [ancien.csv]
// Seul le dictionnaire ex.json est écrit. Aucune exécution de test, modification de base ou connexion.
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,writeFileSync,existsSync} from 'node:fs'
import {dirname,join,resolve,basename} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const read=path=>readFileSync(path,'utf8').replace(/^\uFEFF/,'').replaceAll('\r\n','\n')
const repo=file=>read(join(root,file))
const receipt=resolve(process.argv[2]||join(root,'../recette317/recette.csv'))
const dir=resolve(process.argv[3]||join(root,'../audit560'))
const attachments=join(root,'../attachments')
const prior=process.argv[4]|| (existsSync(attachments)&&readdirSync(attachments)
 .map(name=>join(attachments,name,'LOGIS_PRO_AFRICA_500.csv')).find(f=>existsSync(f)))
const newCsv=join(dir,'LOGIS_PRO_AFRICA_Suivi_560.csv')
const newMd=join(dir,'LOGIS_PRO_AFRICA_Foncier_560.md')
const runDir=dirname(receipt)
const run=basename(runDir)
function csv(path){
 const source=read(path),rows=[]
 let field='',row=[],inside=false
 for(let i=0;i<source.length;i++){
   const ch=source[i]
   if(ch==='"'){
     if(inside&&source[i+1]==='"'){field+='"';i++}
     else inside=!inside
   }else if(!inside&&(ch===';'||ch==='\n')){
     row.push(field);field=''
     if(ch==='\n'){if(row.length>1||row[0])rows.push(row);row=[]}
   }else field+=ch
 }
 assert.ok(!inside,'Guillemets non fermés dans '+path)
 if(field||row.length)rows.push([...row,field])
 const header=rows.shift()
 for(const r of rows)assert.equal(r.length,header.length,'Largeur CSV '+r[0])
 return rows
}
function index(rows,label,count=500){
 const map=new Map()
 for(const row of rows){
   const id=row[0]
   assert.match(id,/^(EX|GEO)\d{3}$/,label+' identifiant invalide')
   assert.ok(!map.has(id),label+' doublon '+id)
   map.set(id,row)
 }
 assert.equal(map.size,count,label+' effectif inattendu')
 return map
}
const ids=Array.from({length:500},(_,i)=>'EX'+String(i+1).padStart(3,'0'))
const demanded=index(csv(newCsv),'CSV 560',560)
const markdown=index(read(newMd).split('\n').filter(l=>/^\| (EX|GEO)\d{3} \|/.test(l)).map(l=>l.slice(2,-2).split(' | ')),'Markdown 560',560)
const archived=prior?index(csv(prior),'Catalogue initial'):null
const matrix=index(repo('docs/tracabilite-exigences.md').split('\n').filter(l=>/^\| EX\d{3} \| P[12]/.test(l)).map(l=>l.slice(2,-2).split(' | ')),'Matrice historique')
const reports=index(csv(receipt),'Recette')
const nodeLog=read(join(runDir,'tests.log')).split('\n')
const chromeLog=read(join(runDir,'browser.log')).split('\n')
const pass=new Map()
for(const [i,line] of nodeLog.entries()){
 const match=line.match(/^✔ (.*) \([\d.]+ms\)$/)
 if(match)pass.set(match[1],i+1)
}
assert.ok(!nodeLog.some(l=>l.startsWith('✘ ')), 'Le journal contient des tests en échec ou ignorés')
const files=new Map()
function lines(file){
 if(!files.has(file))files.set(file,repo(file).split('\n'))
 return files.get(file)
}
// Les références web de la matrice initiale peuvent désigner un commentaire.
// Pointer vers l’assertion qui suit et vérifier son contenu.
const browserChecks={
 19:['assert.ok(log?.actor','Consultation de pièce tracée sans contenu'],
 204:['/incompatible · Point/','Rapport des objets incompatibles'],
 416:['EX416 · Réimprimer','Réimpression sans écriture supplémentaire'],
 483:['EX483 · zéros','Conservation des zéros sur deux références'],
 493:["assert.equal(await available.innerText(),'1')",'Stock disponible après exclusions'],
 496:["assert.equal(await page.innerText('.dash-kpi-pill.hero'),'Non applicable')",'Recouvrement sans échéance exigible'],
 500:["assert.equal(await view.locator('#side .navItem.selected')",'Sélection des menus historiques sous Chromium']
}
// Compléments vérifiés dans browser.log, distincts des repères de recette.csv.
const extraBrowser={
 18:['register',"locator('.case-card').count(),1",'Filtre des visas par secteur'],
 34:['client-history','receipt(primary.id),original','Justificatif inchangé après regroupement'],
 35:['client-history','Dissociation visée #','Dissociation retrouvée dans le journal'],
 118:['lease-project','l.sourceDraftId===draft.id).length,1','Un bail après double conversion'],
 468:['sharing',"guest.textContent('section'),/FCFA/",'Relevé par lien dans un profil distinct'],
 469:['sharing','window.printed),undefined','Impression refusée après révocation'],
 475:['sharing','/^Bonjour/','Repli sur le texte français'],
 476:['sharing','assert.doesNotMatch(await p.inputValue','Aperçu anglais sans chiffres ni URL'],
 490:['offline-conflict','texts[1],/Version du bureau/','Arbitrage entre les deux versions de la visite'],
 492:['offline-conflict','/Anomalie la plus ancienne/','Ancienneté dans la file locale'],
 499:['register','assert.doesNotMatch(csv','Export des totaux sans coordonnées ni secteur nominatif']
}
function proofFor(id,n,refs,names){
 const evidence=[],kinds=new Set()
 const sourceRefs=[...matrix.get(id)[5].matchAll(/\(\.\.\/([\w./-]+)#L(\d+)\)/g)].map(m=>m[1]+':'+m[2])
 assert.deepEqual(refs,sourceRefs,id+' références divergentes')
 assert.equal(refs.length,names.length,id+' essai sans libellé')
 for(const [i,key] of refs.entries()){
  const [file,num]=key.split(':')
  assert.match(file,/^(?:[\w-]+\.test\.mjs|scripts\/test-[\w-]+\.cjs)$/)
  if(file.endsWith('.cjs')){
    const [fragment,title]=browserChecks[n]||[]
    const log=chromeLog.indexOf('OK '+file)+1
    const line=lines(file).findIndex((s,j)=>j>=Number(num)-1&&s.includes(fragment))+1
    assert.ok(log&&line&&names[i]==='Parcours Chromium complet',id+' parcours non prouvé '+file)
    evidence.push(title+' ('+file+':'+line+', browser.log L'+log+')')
    kinds.add('Chromium')
  }else{
    const source=lines(file)[Number(num)-1]
    const title=names[i],log=pass.get(title)
    assert.ok(log&&source?.startsWith("test('"+title+"'"),id+' titre ou ligne non corroborés '+key)
    const tagged=[...title.matchAll(/EX(\d{3})(?:[–—-](?:EX)?(\d{3}))?/g)].some(([,a,b])=>n>=Number(a)&&n<=Number(b||a))
    assert.ok(tagged,id+' absent du scénario '+key)
    evidence.push(title+' ('+key+', tests.log L'+log+')')
    kinds.add(file==='integration.test.mjs'?'API':'Node')
  }
 }
 // Une assertion d’agrégation par guichet ne prouve pas une course à l’ouverture.
 // Lier l’essai réellement exécuté qui exerce le conflit, à partir du journal.
 if(n===401||n===415){
   const name=[...pass.keys()].find(s=>s.startsWith('EX401 et EX415 • ouvertures concurrentes'))
   const line=lines('logis-domain.test.mjs').findIndex(s=>s.startsWith("test('"+name+"'"))+1
   if(name&&line)evidence.unshift(name+' (logis-domain.test.mjs:'+line+', tests.log L'+pass.get(name)+')')
   else if(n===401)throw Error('EX401 · essai concurrent absent')
 }
 const apiEvidence={
   179:['land-transfer','EX179 · exécution HTTP'],
   373:['owner-transfer','EX373 • API de double visa'],
   413:['rejected-check','EX413 • HTTP'],
   479:['document-purge','EX479 · API'],
   489:['offline','EX489 · même clé'],
   491:['offline','EX491 · une intention répétée']
 }
 if([403,404,405,407,408,409,411].includes(n))apiEvidence[n]=['logis-domain','EX403, EX404, EX405, EX407, EX408, EX409 et EX411 • API']
 if(apiEvidence[n]){
   const [module,prefix]=apiEvidence[n]
   const file=module+'.test.mjs'
   const name=[...pass.keys()].find(s=>s.startsWith(prefix))
   const line=lines(file).findIndex(s=>s.startsWith("test('"+name+"'"))+1
   if(name&&line){
     evidence.push(name+' ('+file+':'+line+', tests.log L'+pass.get(name)+')')
     if(module!=='offline')kinds.add('API')
   }
 }
 if(extraBrowser[n]){
   const [test,fragment,title]=extraBrowser[n]
   const file='scripts/test-'+test+'-browser.cjs'
   const log=chromeLog.indexOf('OK '+file)+1
   const line=lines(file).findIndex(s=>s.includes(fragment))+1
   if(log&&line){
     evidence.push(title+' ('+file+':'+line+', browser.log L'+log+')')
     kinds.add('Chromium')
   }
 }
 return {proof:evidence.join(' | '),scope:[...kinds].join(' et ')}
}

// Chaque borne termine un intervalle inclusif. Les identifiants désignent les fiches
// réellement déclarées, y compris les renvois entre modules. @ désigne un parcours direct.
const cases=new Map()
for(const name of ['cases-core','cases-agency','cases-people','cases-property','cases-land','cases-sales','cases-finance','document-packet','case-identity']){
 const start=globalThis.logisCases?.length||0
 await import('../public/'+name+'.js')
 for(const d of globalThis.logisCases.slice(start))cases.set(d.id,{...d,file:'public/'+name+'.js'})
}
const mapping=`
3:branchLicense 4:brokerStatus 5:branchActivity 6:sectorTeam 7:delegationCheck 9:discountReview 10:@export 11:@bank 12:dutyRotation 14:portfolioTransfer 15:delegationCheck 16:branchLicense 17:dutyRotation 18:sectorTeam 19:@scanner 20:delegationCheck
22:@clients 27:clientProfile 29:clientCompany 30:clientProfile 33:@clients 34:identityUnion 35:identitySplit 36:clientMainContact 37:clientCommunication 38:@clients 39:clientProfile 40:clientCorrection
41:ownerClaim 47:ownerShares 49:ownerDelegation 50:ownerDelegation 52:ownerDelegation 53:ownerTransfer 54:ownerProration 55:ownerStatement 56:ownerBankReview 57:ownerDispute 58:ownerProration 59:ownerPortfolio 60:ownerOriginals
62:mandatePower 63:mandateExclusivity 70:mandateFees 71:mandateReferral 73:mandateLimits 75:mandatePower 76:mandateAmendment 77:mandateRevocation 78:mandateAmendment 80:mandateLimits
82:buyerSearch 85:buyerParcel 88:buyerBudget 91:buyerLoan 94:buyerSignatures 95:buyerComparison 96:buyerBudget 97:buyerSearch 98:buyerParcel 100:buyerBudget
103:tenantApplication 106:tenantIncome 107:tenantApplication 111:tenantGuarantee 112:tenantEvidence 113:tenantApplication 114:tenantComparison 115:tenantApplication 116:tenantWithdrawal 117:tenantApplication 118:tenantDraft 119:tenantReplacement 120:tenantRetention
124:unitAddress 126:unitAnnex 128:unitAddress 129:unitEquipment 132:unitSupply 135:unitSiteVisit 136:chargeClosure 137:leaseNotice 138:unitMerge 139:unitSplit 140:unitVacancy
141:@land 143:landOrigin 144:@lots 147:landOrigin 149:landLimits 150:landOrigin 151:landMeasure 152:landLimits 156:landMeasure 157:landOrigin 159:landMeasure 160:landOrigin
165:urbanCheck 166:urbanDeposit 168:urbanCheck 169:urbanDeed 171:urbanDeposit 173:urbanDeed 174:urbanDeposit 176:urbanDeed 177:urbanMutation 178:urbanDeed 179:landTransfer 180:urbanCheck
182:ruralRights 183:ruralClaim 185:ruralRights 188:ruralUse 193:ruralInquiry 199:ruralRights 200:ruralPacket
207:@survey 208:landSurvey 216:@survey 217:landSurvey 220:@survey
221:landAgreement 222:landTitles 223:@lots 224:@simulate 225:landAgreement 226:@simulate 227:@land 228:@lots 230:landBalance 231:landAgreement 232:@simulate 233:landFiling 234:landPlan 235:landFiling 237:landPlan 238:landPlan 239:landPlan 240:landHandover
241:lotSeries 244:@import 246:@lots 247:lotEligibility 248:@lots 250:lotEligibility 251:@lots 252:lotReferences 253:lotRework 254:lotReferences 255:@land 257:lotEligibility 258:@qr 259:lotSeries 260:@stock
264:siteMeasurement 267:siteReception 268:siteAccess 270:siteTask 271:siteComparison 272:siteMeasurement 274:sitePayment 275:siteAllocation 277:siteReception 278:siteRelease 279:siteAllocation 280:@works
282:salesMessage 283:salesOpportunity 284:salesResponse 285:salesSelection 288:@crm 290:salesListing 295:salesTour 296:salesObservation 298:salesTour 299:salesPriceDrop 300:salesOutcome
305:salesOption 306:optionQueue 307:optionNotice 309:salesOption 310:optionExtension 314:salesOption 316:optionChange 318:salesCancellation 319:optionChange 320:optionReconciliation
325:salesOffer 328:notaryDelivery 331:saleCondition 334:notaryBalance 337:deedClosing 338:saleHandover 339:notaryBalance 340:deedClosing
348:salePlan 350:saleAllocation 353:salePlan 354:planAmendment 355:salePlan 356:planAmendment 357:salePlan 358:saleDiscount 359:saleAllocation 360:salePlan
364:leaseEntryPolicy 365:leaseEntryCost 369:leaseTermCheck 370:leaseRegistration 372:leaseRevision 373:leaseLandlordChange 374:leaseSublet 376:leaseCondition 377:leaseNotice 380:leaseRefundPlan
383:chargeReading 386:chargeOccupancy 387:chargeGuard 390:chargeTicket 394:chargeContractor 395:chargeTicket 398:chargeClaim 399:chargeClosure 400:@maintenance
401:@cash 402:cashCount 405:operatorArchive 406:paymentEvidence 409:operatorArchive 410:paymentEvidence 411:operatorArchive 413:checkDeposit 414:transferMatch 416:@receipts 417:bankDeposit 418:@cash 419:reverseReceipt 420:refundCheck
422:@accounting 423:journalPair 424:ledgerMapping 427:feeReview 430:principalFunds 431:jointShares 432:@payout 433:principalFunds 437:bankBatchLine 438:principalFunds 439:monthLock 440:programMargin
441:saleConflict 444:landDispute 445:friendlyReminder 446:disputedRent 447:friendlyReminder 449:paymentPromise 451:letterDelivery 452:legalCounsel 453:hearingReview 454:legalCounsel 455:hearingReview 456:settlementClause 457:evidenceHold 458:disputedRent 459:evidenceHold 460:litigationReopen
461:documentReview 463:documentPacket 464:documentReview 465:originalVault 466:originalLoan 467:documentPacket 472:@share 473:documentPacket 474:@verify 476:@reminder 477:privacyAccess 479:retentionReview 480:privacyIncident
481:migrationInventory 482:legacyOwner 483:@import 484:legacyOwner 485:migrationReplay 486:migrationBalance 487:restoreCheck 489:@offline 490:conflictReview 491:@offline 492:syncAnomaly 493:marketableStock 494:salesVelocity 495:transferDuration 496:rentCollection 497:rentForecast 498:branchComparison 499:@stats 500:@menu
`
const paths=[]
for(const entry of mapping.trim().split(/\s+/)){
 const [last,key]=entry.split(':')
 assert.ok(Number(last)>paths.length,entry)
 while(paths.length<Number(last))paths.push(key)
}
assert.equal(paths.length,500)
const direct={
 export:['Utilisateurs → restrictions du compte → export','server.mjs · export-check','users.restrictions, événements','Super Admin pour la restriction, compte restreint pour le refus'],
 bank:['Entreprise & Licence → coordonnées bancaires','server.mjs · enterprise/config','financial.bankIban, bankAccountNumber','Agent en lecture'],
 scanner:['Scanner & OCR → Scans & Pièces reçues → Voir','server.mjs · scanner/scans','scanner_scans, audit','Compte habilité au scanner'],
 clients:['Clients → recherche et comparaison','public/client-match.js','contacts, caseFiles, historique','Lecture clients autorisée'],
 survey:['Lotissements → relevé du programme','public/survey.js','relevé, anneaux, bornes et repères','Accès au lotissement, visa professionnel à contrôler'],
 lots:['Lots de terrain → fiche ou filtre','public/gestion.js + server.mjs','lots, developments','Compte autorisé sur les lots'],
 land:['Lots de terrain → contrôle de disponibilité','public/land-rules.js + server.mjs','lots, developments, mandates','Compte autorisé sur les lots'],
 simulate:['Lotissements → simulation','public/land-simulation.js','scénario de surface, lots et programme','Accès au lotissement'],
 import:['Lots de terrain → import CSV','public/lot-import.js + server.mjs · lots/import','developments, lots','Droit de création de lots'],
 qr:['Lots de terrain → QR de la fiche','public/lot-qr.js','référence du lot, session','Compte autorisé sur les lots'],
 stock:['Lots de terrain → stock à date','server.mjs · stock-at','stock_events, lots','Lecture des lots'],
 works:['Lotissements → rapport de travaux','public/property-reports.js','developments, caseFiles','Accès au programme et aux contrôles'],
 crm:['CRM & Prospection → annonce','public/prospect-tools.js','lots, annonce, image','Accès à la prospection'],
 maintenance:['Biens immobiliers → carnet d’entretien','public/property-reports.js','properties, caseFiles, tickets','Accès au bien et aux contrôles'],
 cash:['Caisse & Clôture → guichet','logis-domain.mjs · validateLogis','cashboxes, payments, expenses','Caissier ou comptable autorisé'],
 receipts:['Paiements et reçus → journal → reçu','server.mjs + public/loyers.js','payments, reçu et instantané','Droits de caisse ou de consultation selon action'],
 accounting:['Comptabilité → états','accounting.mjs · buildAccountingReport','écritures, charges et soldes par propriétaire','Comptable habilité'],
 payout:['Rapprochements → reversement','finance.mjs · validateFinance','payouts, payments','Comptable habilité'],
 share:['Clients → partage du dossier → consultation du lien','public/client-sharing.js + server.mjs','client_links, reçus et lots autorisés','Émetteur habilité puis destinataire du lien'],
 verify:['Paiements et reçus → vérification du QR','public/lot-qr.js + server.mjs · verify-receipt','jeton opaque du reçu','Vérification publique limitée'],
 reminder:['Clients → prévisualisation du rappel','public/client-sharing.js','modèles de rappel, préférence locale','Compte habilité à la consultation'],
 offline:['Mode hors ligne → Mon compte → Mes synchronisations','public/logis-offline.js','IndexedDB, file locale, révisions','Session de l’agence sur cet appareil'],
 stats:['Contrôles métier → synthèse CSV','public/cases-ui.js','caseFiles agrégés','Direction avec droit d’export'],
 menu:['Navigation → menus agence et plateforme','public/app.js · nav','routes du menu et session','Responsable et Super Admin']
}

// Contrôle concret à effectuer sur une copie isolée avant toute bascule.
const migration=[
 'Rapprocher les identifiants d’agence, les droits et les anciens visas.',
 'Recenser les doublons sans fusion automatique et rapprocher les reçus historiques.',
 'Reconstituer les périodes et contrôler les parts et bénéficiaires par bien.',
 'Importer pouvoirs et avenants datés sans recalculer les périodes closes.',
 'Préserver les versions des budgets et distinguer les apports reçus.',
 'Rapprocher les candidatures, garanties et baux issus des admissions.',
 'Conserver les identifiants des portes, les compteurs et les anciens baux.',
 'Conserver les graphies cadastrales et signaler les identifiants en conflit.',
 'Rapprocher les pièces urbaines de chaque version de plan et du titulaire daté.',
 'Conserver les listes de bénéficiaires et les oppositions sans conversion urbaine.',
 'Vérifier les projections, les sommets et les liens aux photos après reprise.',
 'Comparer les surfaces, les tranches et les versions approuvées du programme.',
 'Préserver références, filiation et historique du stock à date.',
 'Rapprocher les attachements, les quantités et les cumuls payés par marché.',
 'Dédupliquer les affaires sans perdre les consentements et campagnes.',
 'Reconstituer chaque verrou actif et isoler les engagements contradictoires.',
 'Contrôler les actes, les parties et les débours par dossier.',
 'Rapprocher soldes, reçus et imputations au franc près par lot.',
 'Conserver la version du bail et l’historique des termes et dépôts.',
 'Reprendre les index, les périodes occupées et les tickets ouverts.',
 'Rapprocher références externes, moyens de paiement et numéros de reçus.',
 'Réconcilier chaque compte mandant et la balance avant et après reprise.',
 'Vérifier la persistance des gels, des recours et des preuves.',
 'Contrôler les empreintes, droits de consultation, gels et versions de pièces.',
 'Tester un retour arrière sur copie et rapprocher les effectifs et soldes.'
]
const gaps={
 1:'Rejouer les routes directes et les exports avec une activité transaction seule.',
 7:'La simulation de suppléance ne démontre pas une révocation de session à échéance.',
 10:'Refus et trace contrôlés avec un responsable restreint. Rejouer sous le rôle commercial.',
 13:'Contrôler le transfert de toutes les tâches ouvertes et leur visibilité par le nouveau titulaire.',
 14:'Rapprocher les commissions acquises avec les écritures historiques après transfert.',
 15:'Vérifier le partage effectif entre deux agences et le refus d’écriture côté serveur.',
 19:'Étendre le contrôle du journal du scanner aux autres pièces sensibles.',
 34:'Rapprocher les libellés des reçus avant fusion et après dissociation.',
 35:'Contrôler la restitution de chaque lien après dissociation sur copie restaurée.',
 44:'Le rejet de la ventilation ne prouve pas seul le blocage de tout canal de versement.',
 53:'Comparer un relevé effectivement réédité à la projection historique.',
 64:'Vérifier que la validation d’une offre relit le prix net avec les frais en vigueur.',
 86:'Le coût total est calculé. Contrôler aussi son effet sur les résultats présentés.',
 117:'Deux requêtes dans le même environnement. Refaire le conflit sur deux postes.',
 118:'Contrôler le rejeu après interruption entre visa et création du bail.',
 136:'Contrôle rattaché à la fermeture pour travaux du module Entretien.',
 137:'Contrôle rattaché au congé du module Locations.',
 145:'La démonstration concerne une agence. Vérifier la portée à l’échelle de l’organisation.',
 164:'Vérifier manuellement source, date, périmètre et pièce. Aucun accès SIGFU automatique attesté.',
 179:'Inscription interne. Faire contrôler le titre et la formalité par le professionnel compétent.',
 199:'Un contrôle applicatif ne remplace pas l’avis rural spécialisé.',
 201:'Rayon calculé sur coordonnées fictives. Mesurer la précision sur site.',
 217:'Contrôler précision constatée et visa du professionnel indépendamment.',
 218:'Rouvrir le contour sur appareil redémarré hors réseau, au-delà de la sérialisation testée.',
 220:'Examiner le fichier exporté et ses métadonnées avant diffusion.',
 242:'Rejouer un import avec plusieurs erreurs, vérifier que le stock reste intact.',
 244:'Vérifier aussi le stockage des références en texte et les doublons entre tranches.',
 252:'Rapprocher le stock et les anciennes références après division exécutée.',
 253:'Le rapprochement des surfaces ne démontre pas la fusion juridique des titres.',
 285:'Contrôler la révocation effective du lien dans une session indépendante.',
 287:'Vérifier l’image finale sur appareil, le dessin utilise un support simulé.',
 288:'Vérifier les métadonnées du fichier encodé. Le test porte sur une surface simulée.',
 290:'Une action de retrait proposée reste à exécuter et à documenter sur le canal.',
 302:'Concurrence HTTP sur base de test. Rejouer avec deux agences sur le même programme.',
 312:'Tester le retour arrière du panier complet sous concurrence.',
 325:'Contrôler le journal et les écritures après la seconde acceptation refusée.',
 340:'Le contrôle interne ne vaut pas clôture par le notaire.',
 360:'Rapprocher le solde nul avec le statut distinct du transfert de propriété.',
 363:'Paramétrage fictif. Faire confirmer le plafond applicable et ses exceptions.',
 364:'Contrôler séparément dépôt et avances avec un profil juridique validé.',
 369:'Contrôler deux exécutions concurrentes, la persistance du terme puis son encaissement.',
 373:'Rapprocher les montants avant et après changement, dont les paiements tardifs.',
 401:'La référence initiale teste les totaux. Le scénario complémentaire teste la double ouverture.',
 415:'Vérifier le même reçu après redémarrage et perte de réponse du poste.',
 416:'Contrôler le duplicata imprimé en A5 et les écritures après réouverture.',
 419:'La proposition de contrepassation ne démontre pas seule sa comptabilisation.',
 424:'Faire vérifier les comptes, la balance et le fichier exporté par un comptable.',
 432:'Essayer le même dépassement depuis la caisse et rapprocher le compte après refus.',
 442:'Vérifier que tous les lots réellement intersectés sont trouvés avant leur gel.',
 452:'Tester l’accès réel du conseil externe et le refus sur un dossier voisin.',
 459:'Les oppositions sur preuve sont testées. Recontrôler séparément le blocage de la vente.',
 469:'Une consultation de lien révoqué échoue. Contrôler aussi les téléchargements et copies.',
 470:'Le scénario vérifie des reçus choisis. Contrôler le relevé complet du mandant et les autres biens.',
 473:'Le classement en quarantaine ne démontre pas une analyse antivirus des fichiers.',
 479:'Vérifier également la durée de conservation des sauvegardes antérieures.',
 481:'Le contrôle compare les listes déclarées. Inventorier les fichiers réels sur copie.',
 483:'Lots uniquement. CSV, TSV et première feuille XLSX. Tester les autres registres et les références numériques avec masque.',
 485:'Une proposition de reprise ne prouve pas un redémarrage effectif de l’import interrompu.',
 487:'Le contrôle de réouverture ne suffit pas. Restaurer une sauvegarde complète avec les pièces.',
 493:'Les exclusions du tableau de bord sont testées. Recalculer avec les nouvelles restrictions géographiques.',
 498:'Comparer les périodes et jours communs sur des antennes aux historiques différents.',
 499:'CSV agrégé des contrôles. Vérifier tous les champs exportés, y compris les métadonnées.',
 500:'Vérification de navigation. Tester les actions internes par rôle sur les appareils visés.'
}
const familyGaps=[
 'Refaire avec des droits provisoires retirés et contrôler le journal.',
 'Vérifier la confidentialité entre deux clients homonymes et deux agences.',
 'Faire contrôler les pouvoirs de chaque titulaire et le destinataire des règlements.',
 'Vérifier les effets en aval à la date limite du mandat.',
 'Comparer les offres réellement proposées au projet et au budget validés.',
 'Vérifier confidentialité et conservation après clôture de candidature.',
 'Rapprocher l’état de la porte avec le calendrier des locations.',
 'Vérifier les références sur les plans et sources datés du dossier.',
 'Faire confirmer les pièces et leur portée par un intervenant compétent.',
 'Faire vérifier les droits et oppositions par un spécialiste du foncier rural.',
 'Contrôler les coordonnées et les mesures avec un géomètre.',
 'Comparer au plan applicable et refaire le visa avec une version rectifiée.',
 'Recalculer la disponibilité sur un stock comportant plusieurs versions.',
 'Faire constater les travaux et rapprocher le cumul payé après contrôle.',
 'Vérifier les effets dans le parcours commercial sans envoi externe.',
 'Rejouer sur deux postes concurrents puis vérifier le verrou et le journal.',
 'Rapprocher les parties, preuves et obligations avec le dossier notarial.',
 'Contrôler toutes les imputations sur le relevé après un rejeu.',
 'Comparer aux clauses validées et au journal des loyers après clôture.',
 'Comparer la répartition, les justificatifs et les coûts réels du dossier.',
 'Rapprocher journal, caisse et pièces après un rejeu et une clôture.',
 'Faire rapprocher le résultat de la balance et des auxiliaires par le comptable.',
 'Rejouer avec une opposition active et un second utilisateur non habilité.',
 'Contrôler la confidentialité entre deux dossiers après révocation.',
 'Comparer les valeurs sources et le résultat après restauration sur une autre instance.'
]
const focus={
 1:'Tableau de bord et menus en mode transaction',
 18:'Contrôles métier → Secteur de validation → Visa attendu',
 403:'Caisse & Clôture → Historique opérateur → Opérateur',
 405:'Caisse & Clôture → Historique opérateur → Importer un relevé',
 490:'Mon compte → Mes synchronisations → comparer les versions',
 492:'Mon compte → Mes synchronisations → anomalie la plus ancienne',
 493:'Tableau de bord → Lots disponibles',
 496:'Tableau de bord et Suivi des loyers'
}
const effect={
 13:'transfert des tâches',14:'transfert et commissions',138:'fusion de portes',179:'mutation interne',252:'division des lots',
 373:'changement de bailleur',479:'purge contrôlée'
}
const modules=[...read(newMd).matchAll(/^### (\d{2}) • (.+)\n\nPilote proposé • (.+?) \/ Étape (\d+) \/ (.+)$/gm)]
assert.equal(modules.length,25,'Modules de la section EX du Markdown')
const result={}
for(const [i,id] of ids.entries()){
 const n=i+1,group=Math.floor(i/20),key=paths[i]
 const row=demanded.get(id),matrixRow=matrix.get(id),record=reports.get(id),old=archived?.get(id)
 const target=row.slice(2,4)
 assert.deepEqual(markdown.get(id).slice(1),target,id+' CSV et Markdown 560')
 assert.deepEqual(matrixRow.slice(2,4),target,id+' matrice')
 assert.deepEqual(record.slice(2,4),target,id+' recette déplacée')
 assert.equal(matrixRow[1],record[1],id+' priorité')
 if(old){
  assert.deepEqual(old.slice(3,5),target,id+' ancienne définition')
  assert.equal(old[6],matrixRow[1],id+' priorité originale')
  assert.deepEqual([old[1],old[7],old[5],old[2]],modules[group].slice(2),id+' module, pilote, étape ou renvoi V2')
 }
 const {proof,scope}=proofFor(id,n,record[4].split(' | '),record[5].split(' | '))
 const def=cases.get(key)
 assert.ok(def||key.startsWith('@'),id+' fiche interne absente '+key)
 const details=def?['Contrôles métier → '+def.title+' → Nouveau contrôle',
   def.file+' · '+key+' → /api/caseFiles','caseFiles.details → '+def.link,
   'Saisie et visa par responsable ou Super Admin sans restriction, selon séparation des tâches']:direct[key.slice(1)]
 assert.ok(details,id+' référence non résolue '+key)
 let [parcours,service,donnees,roles]=details
 if(focus[n])parcours=focus[n]+' / '+parcours
 if(effect[n]){
   parcours+=' → visa → exécution explicite'
   service+=' + /api/case-executions'
 }
 if(def)donnees='caseFiles ('+key+', linkedId → '+def.link+'), détails et révision'
 if(n===18)service+=' + public/cases-ui.js'
 if(n===18)donnees='caseFiles.reviewSector, details.sector, stage'
 if(n===1)donnees+=' et mode transactionOnly'
 if(n===403)donnees+=' et payments.method'
 if([490,492].includes(n))donnees+=' et file IndexedDB'
 if([468,469,470,471,472,475,476].includes(n))roles='Direction avec droits de contrôle et export, destinataire limité au partage'
 if(n===475||n===476)roles='Direction avec droits de contrôle et export'
 if(n===1)service+=' + public/app.js'
 if(n===403||n===405)service+=' + public/logis-modules.js'
 if([490,492].includes(n))service+=' + public/logis-offline.js'
 if(n===496||n===493)service+=' + public/dashboard.js'
 const reserve=gaps[n]||(n>=403&&n<=411?'Archive opérateur sur données fictives. Essayer les flux autorisés en environnement de test avant tout encaissement réel.':
  n>=488&&n<=492?'Rejouer sur deux appareils avec coupure, redémarrage, changement de compte et perte de réponse.':familyGaps[group])
 result[id]={
   statut:'Partiel',
   diagnostic:record[1]+' · '+(effect[n]?'Exécution de contrôle ('+effect[n]+')':def?'Contrôle interne '+def.id:'Fonction applicative')+' · Essai technique réussi ('+scope+'). Avis en agence '+record[6].toLowerCase()+'.',
   preuve:run+'/recette.csv '+id+' · '+proof,
   reserve,parcours,service,donnees,roles,
   migration:'À vérifier sur copie. '+migration[group]
 }
}
writeFileSync(join(dir,'ex.json'),JSON.stringify(result,null,2)+'\n')
console.log(Object.keys(result).length+' EX rapprochés, '+paths.filter(k=>cases.has(k)).length+' adossés aux contrôles internes. '+(archived?'Comparaison du CSV 2.1 effectuée.':'Historique vérifié sur la matrice du dépôt seulement.'))
