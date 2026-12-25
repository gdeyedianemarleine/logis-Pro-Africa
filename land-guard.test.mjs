// Double visa et journal en chaîne : chaque contournement connu a son essai.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {auditChain,verifyExport} from './audit-chain.mjs'
import {open} from './fixtures/agence-essai.mjs'

const visa=(call,body)=>call('land-visa',body)

test('double visa : suppression et émission passent par une seconde personne, sur toutes les routes',async t=>{
  const {boss,root,staff,add}=await open(t)
  const plot=await add(staff,'parcelles',{designation:'Terrain visa'}),plan=await add(staff,'plans',{titre:'Plan visa',etat:'Brouillon'}),bill=await add(boss,'factures',{reference:'FA-VISA',type:'Facture',ht:100000,etat:'Brouillon'})
  assert.equal((await visa(staff,{action:'rule',rule:'delete',active:true})).status,403)
  for(const rule of ['delete','issue'])assert.equal((await visa(boss,{action:'rule',rule,active:true})).status,200)
  // Refus direct, même pour la direction.
  for(const who of [staff,boss,root])assert.equal((await who('land-rows',{ops:[{op:'del',id:plot}]})).status,428)
  assert.equal((await staff('land-rows',{ops:[{op:'set',id:plan,cells:{etat:'Validé'}}]})).status,428)
  assert.equal((await staff('land-rows',{ops:[{op:'set',id:plan,cells:{etat:'valide'}}]})).status,428,'variante d’écriture')
  assert.equal((await staff('land-rows',{ops:[{op:'add',sheet:'plans',cells:{titre:'Direct',etat:'Validé'}}]})).status,428,'création déjà émise')
  // Clé d’API en écriture : même règle.
  const key=(await boss('open',{action:'key',label:'Essai',scope:['plans'],days:7,writable:true})).data.secret
  assert.equal((await staff('v1/plans',{lignes:[{titre:'API',etat:'Validé'}]},'POST',{Authorization:'Bearer '+key})).status,428)
  // Demande, puis accord : ni par l’auteur, ni par un agent, ni deux fois.
  assert.equal((await visa(staff,{action:'ask',ops:[{op:'set',id:plan,cells:{etat:'Validé'}}]})).status,422,'motif requis')
  const ask=(await visa(staff,{action:'ask',reason:'Plan relu',ops:[{op:'set',id:plan,cells:{etat:'Validé'}}]})).data.id;assert.ok(ask)
  assert.equal((await visa(staff,{action:'approve',id:ask})).status,403)
  const seen=(await visa(boss)).data.visas.find(v=>v.id===ask);assert.equal(seen.detail[0].cells[0].apres,'Validé');assert.equal((await boss('state')).data.landGuard.waiting,1)
  assert.equal((await visa(boss,{action:'approve',id:ask})).status,200);assert.equal((await visa(boss,{action:'approve',id:ask})).status,409)
  assert.equal((await boss('land-rows')).data.find(r=>r.id===plan).cells.etat,'Validé')
  // Demande de la direction : l’auteur ne l’accorde pas lui-même.
  const own=(await visa(boss,{action:'ask',reason:'Facture prête',ops:[{op:'set',id:bill,cells:{etat:'Émise'}}]})).data.id
  assert.equal((await visa(boss,{action:'approve',id:own})).status,403)
  // Contenu changé après la demande : l’accord ne vaut plus.
  assert.equal((await boss('land-rows',{ops:[{op:'set',id:bill,cells:{ht:900000}}]})).status,200)
  assert.equal((await visa(root,{action:'approve',id:own})).status,409);assert.equal((await boss('land-rows')).data.find(r=>r.id===bill).cells.etat,'Brouillon')
  const again=(await visa(boss,{action:'ask',reason:'Facture prête',ops:[{op:'set',id:bill,cells:{etat:'Émise'}}]})).data.id;assert.equal((await visa(root,{action:'approve',id:again})).status,200)
  // Modifier une pièce émise, y compris en repassant par Brouillon dans le même envoi.
  assert.equal((await boss('land-rows',{ops:[{op:'set',id:bill,cells:{ht:1}}]})).status,428)
  assert.equal((await boss('land-rows',{ops:[{op:'set',id:bill,cells:{etat:'Brouillon'}},{op:'set',id:bill,cells:{ht:1}},{op:'set',id:bill,cells:{etat:'Émise'}}]})).status,428)
  assert.equal((await boss('land-rows',{ops:[{op:'set',id:bill,cells:{note:'Relance faite'}}]})).status,200)
  // Une demande impossible est refusée tout de suite ; un essai à blanc n’écrit rien.
  assert.equal((await visa(staff,{action:'ask',reason:'Essai',ops:[{op:'del',id:plan}]})).status,409)
  const drop=(await visa(staff,{action:'ask',reason:'Doublon',ops:[{op:'del',id:plot}]})).data.id
  assert.ok((await boss('land-rows')).data.some(r=>r.id===plot));assert.equal((await visa(boss,{action:'refuse',id:drop,note:'À garder'})).status,200)
  assert.ok((await boss('land-rows')).data.some(r=>r.id===plot))
  // Fiches communes : contacts, lots et lotissements suivent la même règle.
  const person=(await boss('contacts',{name:'Contact visa',role:'Prospect',phone:'0700000000'})).data.id
  assert.equal((await boss('contacts/'+person,null,'DELETE')).status,428)
  const p=(await visa(boss,{action:'ask',kind:'contacts',id:person,reason:'Doublon'})).data.id;assert.equal((await visa(root,{action:'approve',id:p})).status,200);assert.equal((await boss('contacts/'+person)).status,404)
  // La règle elle-même ne se retire pas seul.
  assert.equal((await visa(boss,{action:'rule',rule:'delete',active:false})).data.asked,true)
  assert.equal((await boss('land-rows',{ops:[{op:'del',id:plot}]})).status,428)
  const off=(await visa(root)).data.visas.find(v=>v.target==='rules'&&v.state==='attente');assert.equal((await visa(root,{action:'approve',id:off.id})).status,200)
  assert.equal((await boss('land-rows',{ops:[{op:'del',id:plot}]})).status,200)
})

test('une sauvegarde ne permet pas d’alléger la règle, et une ancienne sauvegarde reste acceptée',async t=>{
  const {boss,root}=await open(t),before=(await root('backup/export')).data
  assert.equal((await visa(boss,{action:'rule',rule:'issue',active:true})).status,200)
  const r=await root('backup/restore',{mode:'replace',snapshot:before});assert.equal(r.status,200,JSON.stringify(r.data))
  assert.equal((await visa(boss)).data.rules.issue,true)
  assert.equal((await root('backup/export')).data.data.guardRules.find(x=>x.rule==='issue').active,1)
})

test('journal : consultations, appareil, export vérifiable et altérations détectées',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'logis-journal-'));t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const path=join(dir,'essai.sqlite'),{boss,staff,add,stop}=await open(t,path),plot=await add(staff,'parcelles',{designation:'Terrain journal'})
  const lines=async()=>(await boss('open',{action:'audit-export'})).data
  await staff('land-exports',{view:plot});assert.ok(!(await lines()).lignes.some(l=>l.action==='read'&&l.id===String(plot)),'trace choisie par la direction')
  assert.equal((await visa(boss,{action:'rule',rule:'trace',active:true})).status,200);assert.equal((await staff('land-exports',{view:plot})).status,200);assert.equal((await staff('land-exports',{view:999999})).status,404)
  assert.equal((await staff('land-exports',{list:'parcelles'})).status,200);for(const list of ['couts','inconnu',{}])assert.equal((await staff('land-exports',{list})).status,403)
  assert.ok((await lines()).lignes.some(l=>l.action==='read'&&l.kind==='landSheet'&&l.id==='parcelles'))
  const out=await lines(),read=out.lignes.find(l=>l.action==='read'&&l.id===String(plot));assert.equal(read.actor,'terrain');assert.match(read.device,/Windows · Chrome/)
  assert.equal(out.controle.ok,true);assert.equal(verifyExport(out.lignes),true);out.lignes[3].actor='autre';assert.equal(verifyExport(out.lignes),false)
  assert.equal((await staff('open',{action:'audit-verify'})).status,403)
  stop()
  // Altérations faites directement dans le fichier de la base.
  const tamper=(sql,kind)=>{const db=new DatabaseSync(path);db.exec('SAVEPOINT s');db.exec(sql);const c=auditChain(db).verify();db.exec('ROLLBACK TO s');db.close();assert.equal(c.ok,false,sql);assert.ok(c.faults.some(f=>f.kind===kind),sql+' '+JSON.stringify(c.faults[0]))}
  tamper("UPDATE audit SET actor='x' WHERE seq=5",'modifiee');tamper('DELETE FROM audit WHERE seq=5','retiree')
  tamper("INSERT INTO audit(action,kind,id,actor) VALUES('update','x','1','y')",'ajoutee')
  tamper('DELETE FROM audit WHERE seq>(SELECT max(seq)-2 FROM audit);DELETE FROM audit_chain WHERE n>(SELECT max(n)-2 FROM audit_chain)','tronquee')
  tamper("UPDATE audit_chain SET device='autre' WHERE n=4",'modifiee')
  const db=new DatabaseSync(path),c=auditChain(db);assert.equal(c.verify().ok,true);assert.equal(c.holds(out.controle.head),true);assert.equal(c.holds('0'.repeat(64)),false);db.close()
})

test('double visa : un accord ne modifie pas une résolution soumise au vote, ni un mode de paiement réservé',async t=>{
  const {boss,root,staff,add}=await open(t)
  const owner=(await boss('contacts',{name:'Copropriétaire Essai',role:'Prospect',phone:'0700000000'})).data.id
  const co=await add(boss,'copros',{nom:'Résidence visa',base:1000});await add(boss,'coprolots',{numero:'1',copro:co,proprietaire:owner,tantiemes:400})
  const meeting=await add(boss,'assemblees',{objet:'Assemblée visa',copro:co}),point=await add(boss,'votes',{resolution:'Refaire le toit',assemblee:meeting,majorite:'Simple des voix exprimées'})
  assert.equal((await visa(boss,{action:'rule',rule:'delete',active:true})).status,200)
  const before=(await visa(boss,{action:'ask',reason:'Point retiré',ops:[{op:'del',id:point}]})).data.id;assert.ok(before)
  const vote=await boss('votes-en-ligne',{action:'open',meeting,questions:[point],closes:new Date(Date.now()+2*3600000).toISOString(),accord:true});assert.equal(vote.status,200,JSON.stringify(vote.data))
  assert.equal((await visa(root,{action:'approve',id:before})).status,409,'accord donné pendant le vote')
  assert.equal((await visa(boss,{action:'ask',reason:'Nouvel essai',ops:[{op:'del',id:point}]})).status,409,'demande pendant le vote')
  assert.ok((await boss('state')).data.landRows.some(r=>r.id===point))
  assert.equal((await visa(boss,{action:'ask',reason:'Essai de mode',ops:[{op:'del',id:co},{op:'add',sheet:'reglements',cells:{reference:'R',date:'2026-01-02',montant:5,mode:'Paiement en ligne (Paystack)'}}]})).status,422)
})

test('double visa : une suppression depuis QGIS attend aussi l’accord d’un second responsable',async t=>{
  const {boss,staff,add}=await open(t)
  const id=await add(boss,'parcelles',{designation:'Terrain QGIS',contour:'395820 593656\n395845 593656\n395845 593676\n395820 593676'})
  const make=async more=>(await boss('open',{action:'key',label:'QGIS',scope:['parcelles'],days:7,writable:true,...more})).data.secret
  const drop=secret=>staff('v1/ogc/collections/parcelles/items/'+id,undefined,'DELETE',{Authorization:'Bearer '+secret})
  assert.equal((await drop(await make({}))).status,405,'droit distinct requis')
  const key=await make({removable:true})
  assert.equal((await visa(boss,{action:'rule',rule:'delete',active:true})).status,200)
  assert.equal((await drop(key)).status,428)
  assert.ok((await boss('state')).data.landRows.some(r=>r.id===id))
})

test('double visa : la fusion de deux fiches ne contourne pas la règle sur les suppressions',async t=>{
  const {boss,add}=await open(t)
  const keep=await add(boss,'attentes',{demandeur:'Demandeur un'}),drop=await add(boss,'attentes',{demandeur:'Demandeur deux'})
  const join=()=>boss('trade',{action:'merge',sheet:'attentes',keep,drop,confirm:true,reason:'Même personne, deux appels'})
  assert.equal((await visa(boss,{action:'rule',rule:'delete',active:true})).status,200)
  assert.equal((await join()).status,409)
  const rows=(await boss('state')).data.landRows.map(r=>r.id);assert.ok(rows.includes(keep)&&rows.includes(drop))
})
