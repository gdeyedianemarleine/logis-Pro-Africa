;(() => {
  const blank = label => `<span role="textbox" aria-label="${label}" contenteditable="plaintext-only" data-field="${label}">[${label}]</span>`
  const value = (v, label) => v ? esc(v) : blank(label)
  const party = (title, person) => `<p><b>${title} · ${esc(person.name)}</b><br>
    Domicile ou siège social — ${value(person.address, 'adresse')} · Tél. ${esc(person.phone)}<br>
    Pièce d'identité ou immatriculation — ${value(person.identity, 'référence')}</p>`
  const clause = (title, body) => `<section><h3>${title}</h3><p>${body}</p></section>`

  function residential(lease) {
    return clause('Usage et durée', `Le bailleur donne le logement désigné ci-dessus en location au locataire pour son usage exclusif d'habitation, du <b>${fmtDate(lease.start)}</b> au <b>${fmtDate(lease.end)}</b>. Le bien ne peut être utilisé à d'autres fins sans accord écrit du bailleur. Les parties établissent un état des lieux contradictoire à l'entrée et à la sortie, consignent la remise des clés et en conservent chacun un exemplaire.`) +
      clause('Loyer et charges', `Le loyer mensuel de <b>${money(lease.rent)}</b> est payable le ${lease.dueDay} de chaque mois auprès de ${blank('bénéficiaire et mode de règlement')}. Charges locatives récupérables et modalités de régularisation annuelle — ${blank('détail ou néant')}. Chaque paiement donne lieu à une quittance ou reçu. Un reçu partiel mentionne le solde dû. La révision du loyer reste soumise aux conditions, indices et délais légaux (Loi 2019-576, art. 15).`) +
      clause('Avance et garantie', `Avance de loyer convenue — <b>${money(lease.advance || 0)}</b>${lease.advance ? ', à imputer sur ' + blank('périodes concernées') : ''}. Dépôt de garantie convenu — <b>${money(lease.deposit || 0)}</b>, non productif d'intérêts, restituable dans le délai légal après la sortie, déduction faite des retenues justifiées sur justificatifs. Cette clause ne constate aucun versement.`) +
      clause('Assurances et risques', `Le locataire souscrit et maintient une assurance multirisques habitation couvrant les risques locatifs (incendie, dégât des eaux, explosion, responsabilité civile) et remet l'attestation au bailleur à l'entrée et à chaque renouvellement. Le bailleur assure l'immeuble en propriété.`) +
      clause('Entretien et jouissance', `Le bailleur délivre un logement décent, habitable, exempt de risques manifestes, garantit une jouissance paisible et assure les grosses réparations (art. 1721 Code Civil ivoirien, Décret 2020-147). Le locataire paie le loyer et charges, entretient les lieux, effectue les menues réparations, prévient le bailleur des désordres et répond des dégradations imputables.`) +
      clause('Travaux et modifications', `Aucun travail de transformation, modification de structure ou adjonction ne peut être entrepris sans accord écrit préalable du bailleur. Les améliorations apportées par le locataire restent sa propriété ou sont indemnisées selon accord.`) +
      clause('Sous-location et cession', `La sous-location, même partielle, et la cession du bail sont interdites sans autorisation écrite du bailleur, sous réserve des dispositions légales.`) +
      clause("Congé, renouvellement et restitution", `Le renouvellement tacite s'applique à l'expiration du terme sauf congé donné dans les formes et délais légaux (préavis 3 mois pour le locataire, 6 mois pour le bailleur, motifs limitatifs). Le congé est signifié par huissier ou LRAR. À la sortie, les parties arrêtent les comptes sur justificatifs, dressent l'état des lieux de sortie et signent un procès-verbal de restitution des clés.`) +
      clause('Élection de domicile et attribution de juridiction', `Pour l'exécution du présent bail, le bailleur élit domicile à ${blank('adresse bailleur')}, le locataire à ${blank('adresse locataire')}. Tout litige relève des tribunaux compétents du lieu de situation de l'immeuble, sous réserve des règles d'attribution OHADA.`) +
      clause('Enregistrement et formalités', `Le bail est enregistré auprès de l'administration fiscale dans les délais légaux. Les frais d'enregistrement, de timbre et de formalités sont répartis selon la loi. Les parties s'engagent à accomplir toutes formalités de publicité foncière si nécessaires.`)
  }

  function management(mandate) {
    const rate = Number(mandate.commission).toLocaleString('fr-FR',{maximumFractionDigits:5})
    return clause('Mission et durée', `Le mandant confie au mandataire la gestion locative complète du bien, du <b>${fmtDate(mandate.start)}</b> au <b>${fmtDate(mandate.end)}</b>. Le mandant remet ses justificatifs de propriété (titre, attestation, RCCM) et les pièces nécessaires. Exclusivité — ${blank('conditions ou néant')}.`) +
      clause("Pouvoirs et limites", `Le mandataire : (i) met en location, rédige et signe les baux au nom du mandant ; (ii) encaisse loyers, charges, dépôts et avances ; (iii) délivre quittances ; (iv) assure relances amiables, constats d'huissier, procédures contentieuses ; (v) suit travaux d'entretien et réparations locatives ; (vi) tient la comptabilité locative. La vente, l'hypothèque, les baux commerciaux, les actions en justice (hors relances) exigent mandat spécial écrit.`) +
      clause('Reddition des comptes', `Le mandataire adresse chaque mois au mandant un état détaillé : encaissements (loyers, charges, pénalités), soldes dus par locataire, dépenses autorisées avec justificatifs, honoraires. Reversement des fonds nets sous ${blank('délai')} par ${blank('virement/chèque')}, relevé joint.`) +
      clause('Honoraires', `La commission de gestion à la charge du mandant est de <b>${rate} %</b> des loyers effectivement encaissés hors charges et dépôts de garantie. Base : ${blank('HT ou TTC')}. Taxes applicables — ${blank('préciser')}. Les dépenses pour compte du mandant (travaux, huissier, expertise) sont facturées au coût réel sur justificatifs.`) +
      clause('Assurance et responsabilité', `Le mandataire souscrit une assurance responsabilité civile professionnelle couvrant les fautes de gestion. Le mandant assure l'immeuble en propriétaire non occupant.`) +
      clause('Fin de mission', `Révocation, renonciation, préavis — ${blank('conditions')}, sous réserve du droit applicable (Loi 2019-576, Code Civil, OHADA). En fin de mission : reddition définitive, reversement soldes, remise dossiers, baux, clés, pièces contre décharge. Clause de non-concurrence — ${blank('conditions ou néant')}.`) +
      clause('Élection de domicile et juridiction', `Le mandant élit domicile à ${blank('adresse mandant')}, le mandataire à ${blank('adresse mandataire')}. Litiges : tribunaux du siège du mandataire, sous réserve attribution OHADA.`)
  }

  window.printContract = (resource, id) => {
    const lease = resource === 'leases'
    if (!lease && resource !== 'mandates') return
    const record = state[resource].find(item => item.id === Number(id))
    const property = state.properties.find(item => item.id === record?.propertyId)
    const owner = state.contacts.find(item => item.id === property?.ownerId)
    const tenant = state.contacts.find(item => item.id === record?.tenantId)
    const agency = state.agency[0]
    if (!record || !property || !owner || !agency || (lease && !tenant)) {
      return toast('Complétez les fiches du bien et des parties avant de générer le contrat.', 'error')
    }
    if (lease && property.type === 'Commerce') {
      return modal("Bail professionnel", "<p>Le modèle d'habitation ne convient pas à ce commerce. Faites préparer un bail à usage professionnel adapté au droit OHADA.</p>")
    }
    const title = lease ? "Bail à usage d'habitation" : "Mandat de gestion locative"
    const ref = (lease ? 'BAIL-' : 'MANDAT-') + String(record.id).padStart(4,'0')
    const agencyInfo = `<b>${esc(agency.name)}</b> · ${esc(agency.address)} · ${esc(agency.phone)}`
    const draft = `<article class="contract-page">
      <div class="contract-meta"><span>République de Côte d'Ivoire</span><span>Projet · ${ref}</span></div>
      <h2>${title}</h2>
      ${party(lease ? 'Bailleur' : 'Mandant', owner)}
      ${lease ? party('Locataire', tenant) + '<p>Agence de suivi — ' + agencyInfo + '</p>'
        : `<p>Mandataire · ${agencyInfo}<br>Agrément — ${value(agency.license, 'numéro')} · RCCM — ${blank('immatriculation')}<br>Représentant habilité — ${blank('nom et qualité')}</p>`}
      ${clause('Désignation du bien', `<b>${esc(property.name)}</b> · ${esc(property.type)} · ${esc(property.address)}, ${esc(property.city)}${property.rooms ? ' · '+esc(property.rooms)+' pièce(s)' : ''}${property.area ? ' · '+esc(property.area)+' m²' : ''}. Références et dépendances — ${blank('précisions')}.`)}
      ${lease ? residential(record) : management(record)}
      ${clause('Conditions particulières et annexes', value(record.notes, 'clauses ou néant') + '<br>Pièces jointes — ' + blank('liste des annexes'))}
      <section class="contract-end"><p>Fait à ${blank('ville')}, le ${blank('date')}, en ${blank('nombre')} exemplaires originaux.</p>
      <div><b>${lease ? 'Le bailleur' : 'Le mandant'}</b><b>${lease ? 'Le locataire' : 'Le mandataire'}</b></div></section>
    </article>`
    const body = modal('Aperçu du contrat', `<div class="contract-tools">
      <button type="button" class="btn primary" disabled>${icon('print')} Imprimer / PDF</button>
      <p>Complétez les champs surlignés pour cette impression. Ces saisies sont temporaires. Faites vérifier le projet et les formalités d'enregistrement avant signature.</p></div>
      ${draft}<iframe hidden title="Impression du contrat"></iframe>`, 820)
    const frame = body.querySelector('iframe')
    const print = body.querySelector('.contract-tools button')
    frame.onload = () => { print.disabled = false }
    frame.srcdoc = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>${ref}</title><link rel="stylesheet" href="/contracts.css"><body></body></html>`
    body.querySelectorAll('[data-field]').forEach(field => {
      field.addEventListener('focus', () => {
        if (field.textContent === '['+field.dataset.field+']') field.textContent = ''
      })
      field.addEventListener('blur', () => {
        if (!field.textContent.trim()) field.textContent = '['+field.dataset.field+']'
      })
    })
    print.onclick = () => {
      const clone = body.querySelector('.contract-page').cloneNode(true)
      clone.querySelectorAll('[data-field]').forEach(el => el.replaceWith(el.textContent.trim() || '['+el.dataset.field+']'))
      frame.contentDocument.body.replaceChildren(clone)
      frame.contentWindow.print()
    }
  }
})()