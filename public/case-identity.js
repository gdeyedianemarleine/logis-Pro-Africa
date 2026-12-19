// Vue logique. Les identifiants des contacts, des contrats et des reçus restent immuables.
;(()=>{
  function decisions(files){
    const splits=new Map()
    for(const c of files)if(c.caseType==='identitySplit'&&(c.stage==='approved'||(c.stage==='archived'&&c.approvedBy)))
      splits.set(c.details.unionId,c)
    return files.filter(c=>c.caseType==='identityUnion'&&(c.stage==='approved'||(c.stage==='archived'&&c.approvedBy)))
      .map(c=>({union:c,split:splits.get(c.id),active:c.stage==='approved'&&!splits.has(c.id)}))
  }
  globalThis.identityDecisions=decisions
  globalThis.logisCases.push({
    id:'identityUnion',module:2,title:'Regrouper deux fiches clients après visa',link:'contacts',
    fields:[['secondary','N° de la fiche secondaire','number'],['proof','Contrôle de concordance','text'],['consent','Concordance vérifiée',['Non','Oui']]],
    evaluate(d,ctx){
      const errors=[]
      const second=ctx.state.contacts.find(c=>c.id===d.secondary)
      if(!second||d.secondary===ctx.record.id)errors.push('Choisissez deux contacts distincts de cette agence.')
      if(d.consent!=='Oui')errors.push('Confirmez la concordance sur justificatifs.')
      const clean=x=>x.trim().normalize('NFKC').toUpperCase().replace(/[ -]/g,'')
      for(const k of ['birthDate','idNumber']){
        if(second?.[k]&&ctx.record[k]&&clean(ctx.record[k])!==clean(second[k]))errors.push('Identités contradictoires. Vérifiez les pièces et les dates de naissance.')
      }
      if(decisions(ctx.state.caseFiles).some(({union:c,active})=>active&&c.id!==ctx.id&&
        [ctx.record.id,d.secondary].some(id=>[c.linkedId,c.details.secondary].includes(id))))errors.push('Fiche déjà rapprochée. Faites viser la dissociation avant une nouvelle demande.')
      return {errors,metrics:{'Fiche de référence':'#'+ctx.record.id,'Fiche associée':'#'+d.secondary,
        'Effet':'Regroupement dans la recherche de dossiers. Les contrats et les reçus originaux restent inchangés. La dissociation exige un second dossier visé.'}}
    }
  },{
    id:'identitySplit',module:2,title:'Dissocier deux fiches clients après visa',link:'contacts',
    fields:[['unionId','N° du dossier de regroupement visé','number'],['reason','Motif de dissociation','text']],
    evaluate(d,ctx){
      const source=decisions(ctx.state.caseFiles).find(r=>r.active&&r.union.id===d.unionId&&r.union.linkedId===ctx.record.id)?.union
      if(!source)return {errors:['Regroupement actif introuvable pour cette fiche de référence.'],metrics:{}}
      if(!ctx.state.contacts.some(c=>c.id===source.details.secondary))return {errors:['La fiche associée est introuvable.'],metrics:{}}
      return {errors:[],metrics:{'Référence initiale':'#'+source.linkedId,'Fiche à rétablir':'#'+source.details.secondary,
        'Effet':'Après visa, chaque dossier retrouve sa chronologie et ses références originales. La décision reste inscrite au journal.'}}
    }
  })
})()
