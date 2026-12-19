;(() => {
  globalThis.logisCases.push({
    id:'identityUnion',module:2,title:'Rapprochement réversible de deux contacts',link:'contacts',
    fields:[['secondary','N° de la fiche secondaire','number'],['proof','Contrôle de concordance','text'],['consent','Concordance vérifiée',['Non','Oui']]],
    evaluate(d,ctx){
      const errors=[]
      const second=ctx.state.contacts.find(c=>c.id===d.secondary)
      if(!second||d.secondary===ctx.record.id)errors.push('Choisissez deux contacts distincts de cette agence.')
      if(d.consent!=='Oui')errors.push('Confirmez la concordance sur justificatifs.')
      for(const k of ['birthDate','idNumber']){
        if(second?.[k]&&ctx.record[k]&&ctx.record[k]!==second[k])errors.push('Identités contradictoires. Vérifiez les pièces et les dates de naissance.')
      }
      if(ctx.state.caseFiles.some(c=>c.id!==ctx.id && c.stage==='approved'&&c.caseType==='identityUnion'&&
        [ctx.record.id,d.secondary].some(id=>[c.linkedId,c.details.secondary].includes(id))))errors.push('Fiche déjà rapprochée. Archivez le lien existant avant une nouvelle demande.')
      return {errors,metrics:{'Fiche de référence':'#'+ctx.record.id,'Fiche associée':'#'+d.secondary,
        'Effet':'Regroupement dans la recherche de dossiers. Les contrats et les reçus originaux restent inchangés. Archiver pour dissocier.'}}
    }
  })
})()
