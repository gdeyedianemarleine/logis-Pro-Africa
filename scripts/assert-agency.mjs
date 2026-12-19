// Attentes propres aux jeux de démonstration de fixtures-agency.mjs.
import assert from 'node:assert/strict'
export async function verify(file,after,before){
  const {details:d,linkedId,originEx}=file
  const n=Number(originEx.slice(2)),{values:v,summary,title,due}=file.application.result
  const item=(kind,state=after)=>state[kind].find(r=>r.id===linkedId)
  const eq=(key,value)=>assert.equal(v[key],value,originEx+' · '+key)
  assert.ok(title.trim()&&summary.trim())
  assert.ok(Object.values(v).every(x=>typeof x==='string'&&x.trim()||Number.isFinite(x)),originEx)
  assert.deepEqual(after.payments,before.payments)
  if(n!==57)assert.deepEqual(after.lots,before.lots)
  if(![23,25,26,27].includes(n))assert.deepEqual(after.contacts,before.contacts)
  if(due)assert.match(due,/^\d{4}-\d\d-\d\d$/)
  switch(n){
    case 1:eq('Gestion locative','Masquée par le siège');assert.ok(after.transactionOnly);break
    case 2:eq('Autres dossiers avec ce numéro','Aucun');break
    case 3:eq('Source',d.source);assert.ok(due<d.expires);break
    case 4:eq('Affectation à ce jour','Interdite');break
    case 5:eq('Cumul déclaré (FCFA)',125000);break
    case 6:eq('Équipes',2);break
    case 7:eq('Motif','Hors période');assert.equal(due,d.asOf);break
    case 8:eq('Dépassement (FCFA)',10000);break
    case 9:assert.notEqual(v.Saisie,v.Visa);break
    case 12:eq('Agent','COM-C');break
    case 15:eq('Motif','Lecture seule');break
    case 16:assert.ok(v.Référence.startsWith(d.prefix+'-'));break
    case 17:assert.ok(due>d.closure);break
    case 18:eq('À viser',before.caseFiles.filter(r=>r.stage==='review'&&(r.reviewSector||r.details.sector)===d.sector).length);break
    case 20:eq('Motif','Suppléant suspendu');break
    case 23:case 25:
      eq('Numéro proposé',n===23?'+2250700000023':'+33600000025')
      eq('Décision','À confirmer')
      assert.deepEqual(after.contacts,before.contacts)
      break
    case 24:eq('Fiches concernées',2);break
    case 26:case 27:{
      const key=n===26?'postalAddress':'landmark'
      assert.deepEqual(item('contacts'),{...item('contacts',before),[key]:n===26?d.postal:d.landmark})
      break
    }
    case 28:eq('Représentant',after.contacts.find(r=>r.id===d.representative).name);break
    case 29:eq('Établissements',2);break
    case 30:eq('État','Expirée');break
    case 34:case 35:eq('Vues clients',n===34?1:2);break
    case 36:eq('Destinataire',after.contacts.find(r=>r.id===d.recipient).name);break
    case 37:eq('Usages permis','Avis contractuels');break
    case 39:eq('Visite d’achat','Possible');break
    case 40:eq('Auteur',file.author);eq('Motif',d.reason);break
    case 41:eq('Examen',d.exam);break
    case 42:eq('État','Échue');break
    case 43:case 44:case 45:case 46:case 47:{
      const rows=Object.entries(v).filter(([k])=>k.startsWith('Titulaire #'))
      assert.equal(rows.length,d.owners.split(';').length)
      assert.equal(rows.reduce((s,[,r])=>s+Number(r.split(' · ')[1].replace(/\D/g,'')),0),item('properties').rent)
      eq('Solde (FCFA)',0)
      if(n===45)eq('Instruction',d.instruction)
      if(n===47)eq('Quorum','3 / 3')
      break
    }
    case 48:case 51:eq('Seul acte examiné','Louer');eq('Autres actes','Nouvelle justification requise');break
    case 49:eq('Revue',d.review);break
    case 50:assert.equal(v.Héritiers.split(', ').length,2);break
    case 52:assert.equal(v.Chaîne.split(' → ').length,3);break
    case 53:eq('Cessionnaire (FCFA)',0);break
    case 54:case 58:assert.equal(v['Net cédant (FCFA)']+v['Net cessionnaire (FCFA)']+d.cost,d.rent);break
    case 55:assert.equal(due,d.exit);break
    case 56:eq('Compte','Inchangé');eq('Terminaison','••••0056');break
    case 57:
      eq('Gel','Litige')
      assert.equal(item('lots').freeze,'Litige')
      assert.deepEqual(after.lots.filter(l=>l.id!==linkedId),before.lots.filter(l=>l.id!==linkedId))
      break
    case 59:eq('Biens',1);eq('Loyer théorique (FCFA)',Math.round(0.6*after.properties[0].rent));break
    case 60:assert.match(v.Inventaire,/1\. ACTE-A \/ 2\. ACTE-B/);break
    case 61:eq('Opération','Visiter');break
    case 62:eq('Hors liste','Exclus');eq('Lots',after.lots.find(l=>l.id===d.target).number);break
    case 63:assert.ok(due>d.until);break
    case 64:eq('Manque au plancher',240000);break
    case 65:eq('Total acheteur',10640000);break
    case 66:eq('Part acheteur',0);eq('Part vendeur',440000);break
    case 67:eq('Assiette',10000000);break
    case 68:eq('Tranche haute',4000000);eq('Net vendeur',9560000);break
    case 69:eq('Minimum ajouté',60000);break
    case 70:eq('Reste à déclencher',440000);break
    case 71:eq('Prospect','Prospect fictif 71');break
    case 72:eq('Part non affectée (%)',0);break
    case 73:eq('Hors budget (FCFA)',10000);break
    case 74:eq('Reconduction','Aucune');break
    case 75:assert.equal((Date.parse(item('mandates').end)-Date.parse(due))/86400000,60);break
    case 76:eq('Diffusion','Retirer');break
    case 77:assert.ok(v['Dernier jour de pouvoir']<d.effective);break
    case 78:assert.ok(v['Première date applicable']>v['Clôture protégée']);eq('Taux précédent (%)',9);break
    case 79:eq('Clés en circulation',1);eq('Pointage requis','Oui');break
    case 80:eq('Transit (FCFA)',75000);eq('Pointage requis','Oui');break
    default:assert.fail('Attente métier absente '+originEx)
  }
}
