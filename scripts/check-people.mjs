import assert from 'node:assert/strict'
import {automate,guard} from '../automation-people.mjs'
const shift=(s,n)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10)
export async function verify(file,after,before,{post,today}){
  const {details:d,linkedId:id}=file,n=+file.originEx.slice(2)
  const {register,entries:a}=file.application.automation,[x,y,z]=a
  const vals=a.map(i=>i.value)
  const eq=assert.strictEqual
  assert.ok(register&&a.length)
  for(const kind of ['lots','leases','deposits','payments','properties'])assert.deepEqual(after[kind],before[kind])
  const ctx={today,list:k=>after[k],get:(k,key)=>after[k].find(r=>r.id===key),check:(ok,msg)=>assert.ok(ok,msg)}
  const checkGuard=(kind,row,ok,pattern)=>{
    assert.throws(()=>guard(kind,row,null,ctx),pattern)
    guard(kind,ok,null,ctx)
    guard(kind,row,null,{...ctx,list:()=>[{...file,application:{...file.application,closed:{note:'Traitée'}}}]})
  }
  if([83,84,85,97,98].includes(n)){
    const buyer=n===97?id:d.buyer,lot=n===97?after.lots.find(l=>l.status==='Disponible'&&l.price>0).id:id
    const body={caseType:'salesSelection',linkedId:buyer,stage:'review',details:{reference:'SEL-'+n,lots:String(lot),expires:shift(today,10)},evidence:'Sélection'}
    const pattern=n===97?/veille/:/sélection de cet acheteur/
    checkGuard('caseFiles',body,{...body,linkedId:99999},pattern)
    assert.match((await post('caseFiles',body,'POST',409)).error,pattern)
  }
  if(n>=104&&n<=106){
    assert.deepEqual(a.map(r=>r.label),['Dernier mois à la saisie','Mois précédent','Deux mois avant le dernier'])
    const delayed=automate(file,{...ctx,state:after,today:shift(today,95)},file.application.result)
    assert.deepEqual(delayed.entries,a)
  }
  switch(n){
    case 81:assert.ok(a.some(r=>r.minimum>0&&r.revenuAnnuelCible===Math.ceil(r.minimum*0.065)));break
    case 82:eq(new Set(a.map(r=>r.label)).size,a.length);eq(vals.reduce((a,b)=>a+b,0),+file.metrics['Lots à examiner']);break
    case 83:eq(x.marge,-10);eq(y.value,'Bloquée');break
    case 84:eq(x.value,'Prévu');eq(x.conforme,'Non');break
    case 85:eq(x.value,'Déclarée');eq(x.conforme,'Non');break
    case 86:eq(x.reste,200000);eq(y.reste,-200000);break
    case 87:eq(x.nonMobilisé,500000);eq(y.nonReçu,1800000);break
    case 88:eq(x.emprunt,9000000);eq(y.emprunt,10800000);break
    case 89:eq(x.value,'Attendre');break
    case 90:eq(x.relance,shift(d.expiry,-7));eq(x.value,'Renouveler');break
    case 91:eq(x.blocage,'Oui');break
    case 92:{
      eq(y.value,'Relancer')
      const sale={id,status:'Vendu',clientId:d.buyer}
      checkGuard('lots',sale,{...sale,clientId:d.payer},/Signatures/)
      const deed={caseType:'deedClosing',linkedId:id,stage:'review',details:{buyer:d.buyer,act:'ACTE'}}
      checkGuard('caseFiles',deed,{...deed,details:{buyer:d.buyer}},/Signatures/)
      const details={...deed.details,promise:'PROM-92',date:today,promisedBuyer:d.buyer,signature:today,pending:0,close:'Non'}
      const refused=await post('caseFiles',{...deed,details,evidence:'Projet de signature'},'POST',409)
      assert.match(refused.error,/Signatures des acquéreurs/)
      break
    }
    case 93:eq(z.value,'Sans droit acquis');eq(x.paiement,'Non');break
    case 94:eq(a.at(-1).value,d.power);break
    case 95:for(const r of a)eq(r.value,Math.round(100*r.prix/r.surface));eq(a.length,2);break
    case 96:eq(x.solde,-200000);eq(y.solde,0);break
    case 97:assert.ok(a.every(r=>r.état==='Suspendu'&&!r.value));break
    case 98:eq(x.motif,d.reason);eq(x.dossier,file.id);break
    case 99:eq(x.value-y.value,400000);eq(x.label,'Scénario '+d.prior);break
    case 100:eq(x.mois,42);eq(y.mois,38);break
    case 101:eq(a.length,2);assert.notEqual(x.logement,y.logement);break
    case 102:eq(y.signature,'Non');eq(y.clés,'Oui');break
    case 103:eq(x.label,'Employeur');eq(y.label,'Salarié');break
    case 104:eq(y.value,0);eq(z.value,'Non déclaré');eq(y.solde,-110000);break
    case 105:assert.ok(a.every(r=>r.contrôle===d.review));break
    case 106:assert.ok(a.every(r=>r.solde===190000));break
    case 107:assert.deepEqual(Object.keys(x).sort(),['disponibilité','label','occupation','value']);break
    case 108:eq(x.nature,'Engagement');eq(y.nature,'Fonds');break
    case 109:eq(y.value,(Date.parse(d.until)-Date.parse(d.from))/86400000+1);eq(x.value+z.value,0);break
    case 110:eq(x.soldeDette,60000);break
    case 111:eq(x.soldeDette,70000);eq(y.soldeDette,10000);break
    case 112:assert.deepEqual(a.filter(r=>r.value==='Relancer').map(r=>r.label),['domicile']);break
    case 113:eq(x.disponibilité,'Indisponible');assert.ok(y.value>0);break
    case 114:assert.deepEqual(Object.keys(y).sort(),['disponibilité','label','type','value']);break
    case 115:eq(x.action,'Examiner la conservation');assert.ok(!JSON.stringify(a).includes(d.reason));break
    case 116:eq(x.rang,1);eq(a.length,1);break
    case 117:case 118:{
      const app=n===117?d:ctx.get('caseFiles',d.application).details
      const lease={propertyId:id,start:app.wanted,end:shift(app.wanted,300),tenantId:9999}
      checkGuard('leases',lease,{...lease,tenantId:app.candidate},/déjà réservée/)
      const other=await post('contacts',{role:'Locataire',name:'Autre candidature '+n,phone:'0700000'+n})
      const denied=await post('leases',{...lease,tenantId:other.id,rent:100000,advance:0,deposit:0,dueDay:1},'POST',409)
      assert.match(denied.error,/déjà réservée/)
      if(n===117)eq(y.value,d.wanted)
      else eq(y.loyerAnnuel,12*ctx.get('properties',id).rent)
      break
    }
    case 119:eq(x.value,1);eq(y.début,d.effective);break
    case 120:eq(y.value,shift(d.closed,90));eq(y.politique,d.policy);break
    case 121:eq(a.length,2);assert.notEqual(x.label,y.label);break
    case 122:eq(a.length,2);eq(x.entrée,y.entrée);break
    case 123:eq(x.niveau,'Plain-pied');break
    case 124:eq(x.affectation,'Habitation');break
    case 125:eq(x.locationAutonome,'Exclue');break
    case 126:assert.ok(a.every(r=>r.bail===d.separateLease&&r.value===ctx.get('leases',d.separateLease).rent));break
    case 128:eq(x.baseRetenue,'Oui');eq(y.baseRetenue,'Non');break
    case 129:eq(x.label,d.inventory);eq(x.série,d.serial);break
    case 130:eq(a.length,2);eq(x.compteur,y.compteur);break
    case 131:eq(x.dernierIndex,312);eq(x.fin,shift(y.value,-1));break
    case 132:assert.deepEqual(a.map(r=>r.label),['Pompe','Qualité de l’eau']);break
    case 133:eq(y.value,shift(d.last,120));eq(z.value,shift(d.last,180));break
    case 134:eq(x.depuis,d.observed);eq(x.motif,'Praticable');break
    case 135:eq(x.motif,'Signalée');break
    case 136:{
      eq(x.motif,d.reason)
      const visit={type:'Entrée',status:'Planifiée',propertyId:id,clientId:after.contacts[0].id,date:d.end,time:'10:00',agent:'Direction',duration:30}
      checkGuard('visits',visit,{...visit,date:shift(d.end,1)},/travaux/)
      assert.match((await post('visits',visit,'POST',409)).error,/travaux/)
      const tenant=await post('contacts',{role:'Locataire',name:'Locataire travaux EX136',phone:'0700000136'})
      const lease={propertyId:id,tenantId:tenant.id,start:d.end,end:shift(d.end,90),rent:100000,deposit:0,advance:0,dueDay:5}
      const valid={...lease,start:shift(d.end,1)}
      // Les deux dates de fermeture sont incluses, même si le contrat a commencé avant les travaux.
      for(const blocked of [lease,{...lease,start:shift(d.start,-30),end:d.start},{...lease,start:shift(d.start,-1)}]){
        checkGuard('leases',blocked,valid,/travaux/)
        assert.match((await post('leases',blocked,'POST',409)).error,/travaux/)
      }
      guard('leases',{...lease,rent:110000},lease,ctx)
      assert.throws(()=>guard('leases',{...lease,tenantId:9999},lease,ctx),/travaux/)
      const free=await post('leases',valid)
      assert.equal(free.start,shift(d.end,1))
      assert.match((await post('leases/'+free.id,{start:d.end},'PATCH',409)).error,/travaux/)
      assert.equal((await post('leases/'+free.id)).start,valid.start)
      break
    }
    case 137:eq(x.depuis,d.departure);eq(x.motif,'Confirmer le départ');break
    case 139:eq(x.value+y.value,100);eq(x.quotePart+y.quotePart,5);break
    case 140:eq(y.value,'Travaux');eq(y.jours,14);eq(x.jours+z.jours,24);break
    case 142:eq(x.value,d.commune);eq(y.value,d.village);assert.ok(x.correspondances>0);break
    case 143:eq(z.index,'ancien akandjé');break
    case 145:eq(x.référence,d.idufci);eq(x.signalement,'Même terrain');break
    case 146:eq(x.titreDuProjet,'Titre mère');eq(x.preuveIndividuelle,'À vérifier séparément');break
    case 147:eq(x.label,d.source);assert.ok(x.lots>0);break
    case 148:eq(y.intervalle,1);break
    case 149:eq(x.action,'Identifier');eq(y.action,'Convoquer');break
    case 150:eq(x.action,'Contre-visite');break
    case 151:eq(x.value,488);eq(y.montant,180000);break
    case 152:eq(x.label,d.route);eq(x.value,d.holder);break
    case 153:assert.deepEqual(vals,[10203,102.03,1.0203]);break
    case 154:eq(x.value,500);eq(z.value,ctx.get('lots',id).area);break
    case 155:eq(x.value,-1);eq(x.variation,-5);break
    case 156:eq(x.contrôle,'Dans le seuil');break
    case 157:eq(x.signalement,'Même cédant');break
    case 158:eq(x.pourcentage+y.pourcentage,100);eq(y.value,225000);break
    case 159:eq(x.montant,7500000);eq(y.montant,ctx.get('lots',id).price);break
    case 160:eq(x.value,'À vérifier');eq(y.value,'Concordante');break
    default:throw Error(file.originEx+' non couvert')
  }
}
