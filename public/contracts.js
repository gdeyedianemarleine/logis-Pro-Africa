;(() => {
  // =========================================================================
  // 1. Conversion montant en lettres (français juridique — francs CFA)
  // =========================================================================
  const SMALL_WORDS = [
    'zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf',
    'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize'
  ]
  const TENS_WORDS = [
    '', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', '', 'quatre-vingt'
  ]

  function numberToFrench(n) {
    const val = Math.round(Math.abs(Number(n) || 0))
    if (val <= 16) return SMALL_WORDS[val]
    if (val < 20) return 'dix-' + numberToFrench(val - 10)
    if (val < 100) {
      const base = val >= 80 ? 80 : val >= 60 ? 60 : val - (val % 10)
      const prefix = TENS_WORDS[base / 10]
      const r = val - base
      if (!r) return prefix + (base === 80 ? 's' : '')
      const sep = base !== 80 && (r === 1 || r === 11) ? ' et ' : '-'
      return prefix + sep + numberToFrench(r)
    }
    const scales = [
      [1e12, 'billion'],
      [1e9, 'milliard'],
      [1e6, 'million'],
      [1000, 'mille'],
      [100, 'cent']
    ]
    const [div, unit] = scales.find(([d]) => val >= d)
    const k = Math.floor(val / div)
    const rem = val % div
    let prefix = ''
    if (!(k === 1 && div <= 1000)) {
      let kw = numberToFrench(k)
      if (div === 1000) kw = kw.replace(/(cent|vingt)s$/, '$1')
      prefix = kw + ' '
    }
    const plural = k > 1 && (div >= 1e6 || (div === 100 && rem === 0)) ? 's' : ''
    const rest = rem ? ' ' + numberToFrench(rem) : ''
    return (prefix + unit + plural + rest).trim()
  }

  window.amountToWords = amountToWords
  function amountToWords(n) {
    const val = Math.round(Math.abs(Number(n) || 0))
    if (val === 0) return 'zéro franc CFA'
    if (val === 1) return 'un franc CFA'
    const words = numberToFrench(val)
    if (val >= 1e6 && val % 1e6 === 0) return words + ' de francs CFA'
    return words + ' francs CFA'
  }

  // =========================================================================
  // 2. Utilitaires de formatage, durée & vérification déterministe
  // =========================================================================
  function localVerifyCode(docRef, dateStr, amount) {
    const payload = `LOGIS-PRO-V3|${String(docRef || '').trim()}|${String(dateStr || '').trim()}|${Math.round(Number(amount) || 0)}`
    let h1 = 0x811c9dc5
    let h2 = 0x9e3779b9
    for (let i = 0; i < payload.length; i++) {
      const ch = payload.charCodeAt(i)
      h1 ^= ch
      h1 = Math.imul(h1, 0x01000193)
      h2 ^= (ch + i * 31)
      h2 = Math.imul(h2, 0x85ebca6b)
      h2 ^= h2 >>> 13
    }
    h1 = (h1 ^ (h1 >>> 16)) >>> 0
    h2 = (Math.imul(h2 ^ (h2 >>> 15), 0xc2b2ae35) ^ (h2 >>> 16)) >>> 0
    const hex = h1.toString(16).toUpperCase().padStart(8, '0') + h2.toString(16).toUpperCase().padStart(8, '0')
    return `LP-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`
  }

  function getVerifyCode(docRef, dateStr, amount) {
    if (typeof window.generateLogisVerifyCode === 'function') {
      return window.generateLogisVerifyCode(docRef, dateStr, amount)
    }
    return localVerifyCode(docRef, dateStr, amount)
  }

  function fmtLongDate(iso) {
    if (!iso) return ''
    const d = new Date(String(iso).slice(0, 10) + 'T00:00:00Z')
    if (Number.isNaN(d.getTime())) return fmtDate(iso)
    const str = d.toLocaleDateString('fr-FR', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
    })
    return str.replace(/^1 /, '1er ')
  }

  function formatDueDay(day) {
    const n = Math.min(28, Math.max(1, Number(day) || 5))
    return n === 1 ? '1er' : String(n)
  }

  function computeDuration(startIso, endIso) {
    if (!startIso || !endIso) return { months: 0, label: 'Durée à préciser' }
    const [sy, sm, sd] = String(startIso).slice(0, 10).split('-').map(Number)
    const [ey, em, ed] = String(endIso).slice(0, 10).split('-').map(Number)
    const startUtc = new Date(Date.UTC(sy, sm - 1, sd))
    const endPlus1 = new Date(Date.UTC(ey, em - 1, ed + 1))
    if (Number.isNaN(startUtc.getTime()) || Number.isNaN(endPlus1.getTime()) || endPlus1 <= startUtc) {
      return { months: 0, label: 'Durée non calculable' }
    }
    let months = (endPlus1.getUTCFullYear() - sy) * 12 + (endPlus1.getUTCMonth() + 1 - sm)
    if (endPlus1.getUTCDate() < sd) months -= 1
    if (months <= 0) {
      const days = Math.max(1, Math.round((endPlus1 - startUtc) / 86400000))
      return { months: 0, label: `${days} jour${days > 1 ? 's' : ''}` }
    }
    const years = Math.floor(months / 12)
    const rem = months % 12
    let extra = ''
    if (years > 0 && rem === 0) extra = ` (${years} an${years > 1 ? 's' : ''})`
    else if (years > 0 && rem > 0) extra = ` (${years} an${years > 1 ? 's' : ''} et ${rem} mois)`
    return { months, label: `${months} mois${extra}` }
  }

  function monthEquivalent(amount, rent) {
    const a = Number(amount) || 0
    const r = Number(rent) || 0
    if (a <= 0) return '0 mois'
    if (r <= 0) return ''
    const ratio = a / r
    const txt = Math.abs(ratio - Math.round(ratio)) < 0.01
      ? String(Math.round(ratio))
      : ratio.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
    return `${txt} mois de loyer`
  }

  const editable = (val, fallback) =>
    `<span class="ct-edit" contenteditable="plaintext-only" data-edit="inline">${esc(val || fallback)}</span>`

  const editableBlock = (val, fallback) =>
    `<div class="ct-edit-block" contenteditable="plaintext-only" data-edit="block">${esc(val || fallback)}</div>`

  const moneyBoth = n => {
    const v = Math.round(Number(n) || 0)
    return `<strong>${esc(money(v))}</strong> <span class="ct-amount-words">(${esc(amountToWords(v))})</span>`
  }

  const article = (num, title, body) =>
    `<section class="ct-article"><h3><span class="ct-art-num">Article ${num} —</span> ${esc(title)}</h3>${body}</section>`

  // =========================================================================
  // 3. Blocs Parties, Bien & Récapitulatif Financier Automatique
  // =========================================================================
  // Les anciennes fiches regroupaient aussi les revenus et le garant dans identity.
  // L’avance n’est pas une somme distincte des loyers. Elle règle les premiers mois.
  function advanceNote(lease){
    const list=lease?.start&&lease?.end&&lease.advance>0?globalThis.rentMonths?.advance(lease)||[]:[]
    if(!list.length)return ''
    const name=({month})=>new Date(month+'-01T12:00Z').toLocaleDateString('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'})
    return ', correspondant '+(list.length>1?'aux loyers payés d’avance des '+list.length+' premiers mois':'au loyer payé d’avance du premier mois')+
      ' du bail ('+esc(list.map(name).join(', '))+')'
  }
  window.identityReference = person => {
    if(person?.idNumber)return [person.idType,person.idNumber].filter(Boolean).join(' ')
    const legacy=String(person?.identity||'').split(' | ')[0].trim()
    return /^(Pro:|Garant:|Reversement |Recherche:|Né\(e\) le )/.test(legacy)?'':legacy
  }
  function partyCard(role, person, fallbackAddress, gold = false) {
    const addr = person.address
      ? esc(person.address)
      : editable('', fallbackAddress)
    const phone = person.phone ? esc(person.phone) : editable('', 'Non renseigné')
    const reference=window.identityReference(person)
    const idDoc = reference
      ? esc(reference)
      : editable('', 'Pièce d’identité à préciser à la signature')
    const emailRow = person.email
      ? `<dt>E-mail :</dt><dd>${esc(person.email)}</dd>`
      : ''
    return `<div class="ct-party-card${gold ? ' gold' : ''}">
      <div class="ct-party-role">${esc(role)}</div>
      <div class="ct-party-name">${esc(person.name)}</div>
      <dl class="ct-party-dl">
        <dt>Adresse :</dt><dd>${addr}</dd>
        <dt>Téléphone :</dt><dd>${phone}</dd>
        ${emailRow}
        <dt>Pièce d’identité :</dt><dd>${idDoc}</dd>
      </dl>
    </div>`
  }

  function agencyMandataireCard(agency, agentName) {
    const emailRow = agency.email ? `<dt>E-mail :</dt><dd>${esc(agency.email)}</dd>` : ''
    const licRow = agency.license
      ? `<dt>Agrément :</dt><dd>${esc(agency.license)}</dd>`
      : `<dt>Agrément :</dt><dd>${editable('', 'En cours / Régime agence')}</dd>`
    return `<div class="ct-party-card gold">
      <div class="ct-party-role">Le Mandataire (Agence Immobilière)</div>
      <div class="ct-party-name">${esc(agency.name)}</div>
      <dl class="ct-party-dl">
        <dt>Siège social :</dt><dd>${agency.address ? esc(agency.address) : editable('', 'Abidjan, Côte d’Ivoire')}</dd>
        <dt>Téléphone :</dt><dd>${agency.phone ? esc(agency.phone) : '—'}</dd>
        ${emailRow}
        ${licRow}
        <dt>Représentant :</dt><dd>${editable(agentName, agency.name)}</dd>
      </dl>
    </div>`
  }

  function propertySection(property) {
    const city = property.city || 'Abidjan'
    const rooms = property.rooms
      ? `${esc(property.rooms)} pièce${Number(property.rooms) > 1 ? 's' : ''}`
      : 'Non précisé'
    const area = property.area
      ? `${Number(property.area).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} m²`
      : 'Non précisée'
    return `<div class="ct-section-label">Désignation du bien immobilier</div>
      <div class="ct-property-box">
        <div class="ct-property-grid">
          <div class="ct-prop-item"><span>Désignation</span><strong>${esc(property.name)}</strong></div>
          <div class="ct-prop-item"><span>Nature / Type</span><strong>${esc(property.type || 'Logement')}</strong></div>
          <div class="ct-prop-item"><span>Ville / Commune</span><strong>${esc(city)}</strong></div>
          <div class="ct-prop-item"><span>Adresse exacte</span><strong>${esc(property.address || city)}</strong></div>
          <div class="ct-prop-item"><span>Nombre de pièces</span><strong>${rooms}</strong></div>
          <div class="ct-prop-item"><span>Superficie</span><strong>${area}</strong></div>
        </div>
      </div>`
  }

  function leaseFinancialSummary(lease, isCommercial) {
    const rent = Math.round(Number(lease.rent) || 0)
    const deposit = Math.round(Number(lease.deposit) || 0)
    const advance = Math.round(Number(lease.advance) || 0)
    const totalEntry = deposit + advance
    const dueStr = formatDueDay(lease.dueDay)
    const duration = computeDuration(lease.start, lease.end)
    const depEq = monthEquivalent(deposit, rent)
    const advEq = monthEquivalent(advance, rent)
    const regimeTag = isCommercial ? 'Régime OHADA (AUDCG)' : 'Loi n° 2019-576 (CCH)'

    return `<div class="ct-fin-box">
      <div class="ct-fin-head">
        <span>Récapitulatif financier &amp; durée du bail</span>
        <span>${regimeTag}</span>
      </div>
      <table class="ct-fin-table">
        <tbody>
          <tr>
            <th>Loyer mensuel</th>
            <td class="ct-num">${esc(money(rent))}</td>
            <td class="ct-words">${esc(amountToWords(rent))}</td>
          </tr>
          <tr>
            <th>Jour d’échéance mensuelle</th>
            <td class="ct-num">Le ${dueStr} de chaque mois</td>
            <td class="ct-words">Payable d’avance à terme à échoir</td>
          </tr>
          <tr>
            <th>Dépôt de garantie (Caution)</th>
            <td class="ct-num">${esc(money(deposit))}${depEq ? ` <span class="ct-eq-tag">${esc(depEq)}</span>` : ''}</td>
            <td class="ct-words">${esc(amountToWords(deposit))}</td>
          </tr>
          <tr>
            <th>Avance sur loyers</th>
            <td class="ct-num">${esc(money(advance))}${advEq ? ` <span class="ct-eq-tag">${esc(advEq)}</span>` : ''}</td>
            <td class="ct-words">${esc(amountToWords(advance))}</td>
          </tr>
          <tr class="ct-total-row">
            <th>Total à verser à l’entrée</th>
            <td class="ct-num">${esc(money(totalEntry))}</td>
            <td class="ct-words">${esc(amountToWords(totalEntry))} (Caution + Avance)</td>
          </tr>
          <tr>
            <th>Durée &amp; Période du bail</th>
            <td class="ct-num">${esc(duration.label)}</td>
            <td class="ct-words">Du ${esc(fmtLongDate(lease.start))} au ${esc(fmtLongDate(lease.end))} inclus</td>
          </tr>
        </tbody>
      </table>
    </div>`
  }

  function mandateFinancialSummary(mandate, property) {
    const rate = Number(mandate.commission) || 0
    const rateStr = rate.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
    const refRent = Math.round(Number(property.rent) || 0)
    const estFee = Math.round((refRent * rate) / 100)
    const duration = computeDuration(mandate.start, mandate.end)

    return `<div class="ct-fin-box">
      <div class="ct-fin-head">
        <span>Récapitulatif financier du mandat de gestion</span>
        <span>Commission ${esc(rateStr)} %</span>
      </div>
      <table class="ct-fin-table">
        <tbody>
          <tr>
            <th>Taux de commission de gestion</th>
            <td class="ct-num">${esc(rateStr)} %</td>
            <td class="ct-words">Calculé sur les loyers effectivement encaissés (hors charges et cautions)</td>
          </tr>
          <tr>
            <th>Loyer mensuel de référence</th>
            <td class="ct-num">${esc(money(refRent))}</td>
            <td class="ct-words">${esc(amountToWords(refRent))}</td>
          </tr>
          <tr class="ct-total-row">
            <th>Honoraires mensuels estimés</th>
            <td class="ct-num">${esc(money(estFee))} / mois</td>
            <td class="ct-words">${esc(amountToWords(estFee))} par mois (sur loyer plein encaissé)</td>
          </tr>
          <tr>
            <th>Reddition &amp; Reversement</th>
            <td class="ct-num">Mensuelle</td>
            <td class="ct-words">Relevé détaillé et virement des fonds nets au plus tard le 10 du mois suivant</td>
          </tr>
          <tr>
            <th>Durée &amp; Période du mandat</th>
            <td class="ct-num">${esc(duration.label)}</td>
            <td class="ct-words">Du ${esc(fmtLongDate(mandate.start))} au ${esc(fmtLongDate(mandate.end))} inclus</td>
          </tr>
        </tbody>
      </table>
    </div>`
  }

  // =========================================================================
  // 4. Clauses des 3 types de contrats
  // =========================================================================

  // --- TYPE 1 : Bail à usage d'habitation (Loi ivoirienne n° 2019-576) ---
  function residentialAmounts(record) {
    const valid = v => (typeof v === 'number' || (typeof v === 'string' && /^\d+$/.test(v.trim()))) &&
      Number.isSafeInteger(Number(v)) && Number(v) >= 0
    if (![record.rent, record.deposit, record.advance].every(valid) || Number(record.rent) === 0)
      return 'incomplete'
    const limit = 2 * Number(record.rent)
    return Number(record.deposit) <= limit && Number(record.advance) <= limit ? 'ok' : 'over'
  }

  function residentialClauses(lease, property, owner, tenant, agency) {
    const rent = Math.round(Number(lease.rent) || 0)
    const deposit = Math.round(Number(lease.deposit) || 0)
    const advance = Math.round(Number(lease.advance) || 0)
    const totalEntry = deposit + advance
    const dueStr = formatDueDay(lease.dueDay)
    const duration = computeDuration(lease.start, lease.end)
    const city = property.city || 'Abidjan'
    const ownerAddr = owner.address || `${city}, Côte d’Ivoire`
    const tenantAddr = tenant.address || `${property.address || property.name}, ${city}`
    const status = residentialAmounts(lease)
    const complianceText = status === 'incomplete'
      ? 'Montants à vérifier avant signature. Le contrôle du loyer, du dépôt et de l’avance est incomplet.'
      : status === 'over'
        ? 'Le dépôt ou l’avance dépasse deux mois de loyer. Régulariser les montants avant signature.'
        : 'Le dépôt de garantie et l’avance sur loyers représentent chacun au plus deux mois de loyer.'

    return [
      article(1, 'Objet et destination des lieux',
        `<p>Le Bailleur donne à bail au Locataire, qui accepte, le bien immobilier désigné ci-dessus (<strong>${esc(property.name)}</strong>, sis à ${esc(property.address || city)}, ${esc(city)}), pour son <strong>usage exclusif d’habitation principale</strong>. Le présent contrat est régi par la <strong>Loi ivoirienne n° 2019-576 du 26 juin 2019</strong> instituant Code de la Construction et de l’Habitat et les dispositions non contraires du Code Civil.</p>
         <p>Le Locataire s’interdit d’exercer dans les lieux toute activité commerciale, artisanale, industrielle ou professionnelle, ainsi que toute activité contraire à l’ordre public ou aux bonnes mœurs, sans l’autorisation écrite préalable du Bailleur.</p>`),

      article(2, 'Durée du bail et renouvellement',
        `<p>Le présent bail est consenti et accepté pour une durée de <strong>${esc(duration.label)}</strong>, prenant effet le <strong>${esc(fmtLongDate(lease.start))}</strong> pour se terminer le <strong>${esc(fmtLongDate(lease.end))}</strong> inclus.</p>
         <p>À l’expiration du terme convenu, à défaut de congé donné par l’une des parties dans les formes et délais légaux, le bail se renouvellera par tacite reconduction pour une période équivalente, aux mêmes clauses et conditions.</p>`),

      article(3, 'Loyer, échéance et modalités de règlement',
        `<p>Le présent bail est consenti moyennant un loyer mensuel principal de ${moneyBoth(rent)}, payable d’avance au plus tard le <strong>${dueStr} de chaque mois</strong> entre les mains de l’agence mandataire <strong>${esc(agency.name)}</strong> (${editable('virement bancaire, chèque ou espèces au guichet')}).</p>
         <p>Chaque règlement intégral donne lieu à la délivrance d’une quittance de loyer nominative. Tout paiement partiel fait l’objet d’un reçu mentionnant le solde restant dû. Les charges locatives individuelles (eau, électricité, internet, gardiennage le cas échéant) sont supportées directement par le Locataire. La révision du loyer ne peut intervenir que dans les conditions et délais prévus par la Loi n° 2019-576.</p>`),

      article(4, 'Dépôt de garantie (Caution) et avance sur loyers',
        `<p>À la signature des présentes, le Locataire s’engage à verser : (i) un dépôt de garantie (caution) d’un montant de ${moneyBoth(deposit)}${rent > 0 ? ` (${esc(monthEquivalent(deposit, rent))})` : ''} ; et (ii) une avance sur loyers d’un montant de ${moneyBoth(advance)}${rent > 0 ? ` (${esc(monthEquivalent(advance, rent))})` : ''}${advanceNote(lease)} — soit un montant total à l’entrée de ${moneyBoth(totalEntry)}.</p>
         <p>${complianceText} Le dépôt de garantie, non productif d’intérêts, est destiné à couvrir les dégradations locatives ou loyers impayés constatés lors de l’état des lieux de sortie et sera restitué dans le délai légal après remise des clés, déduction faite des sommes dûment justifiées.</p>`),

      article(5, 'État des lieux et remise des clés',
        `<p>Un état des lieux contradictoire est établi et signé par les parties (ou leur mandataire) lors de la remise des clés à l’entrée, puis lors de la restitution des clés à la sortie. À défaut d’état des lieux d’entrée, le logement est présumé avoir été délivré en bon état d’usage et de réparations locatives.</p>`),

      article(6, 'Obligations du Bailleur et du Locataire',
        `<p><strong>Le Bailleur</strong> s’oblige à délivrer un logement décent et habitable, à assurer au Locataire une jouissance paisible des lieux et à prendre en charge les grosses réparations touchant au gros œuvre, à la toiture et à l’étanchéité.</p>
         <p><strong>Le Locataire</strong> s’oblige à payer ponctuellement le loyer et les charges, à user paisiblement des lieux en bon père de famille, à assurer l’entretien courant et les menues réparations locatives, et à signaler sans délai au Bailleur ou à l’agence mandataire tout sinistre ou désordre affectant l’immeuble.</p>`),

      article(7, 'Assurance habitation et travaux',
        `<p>Le Locataire est tenu de souscrire auprès d’une compagnie agréée une assurance multirisques habitation couvrant les risques locatifs (incendie, dégât des eaux, explosion, recours des voisins) et d’en remettre l’attestation à l’entrée puis à chaque échéance annuelle. Aucune transformation, percement de mur ou modification de structure ne peut être réalisé sans l’accord écrit préalable du Bailleur.</p>`),

      article(8, 'Sous-location et cession',
        `<p>Toute sous-location, totale ou partielle, ainsi que toute cession du présent bail sont strictement interdites sans l’autorisation expresse et écrite du Bailleur.</p>`),

      article(9, 'Congé, résiliation et clause résolutoire',
        `<p>Le Locataire peut donner congé à tout moment en respectant un préavis de <strong>trois (3) mois</strong> notifié par exploit de commissaire de justice ou lettre recommandée avec accusé de réception. Le Bailleur peut donner congé pour motif légitime et sérieux (reprise pour habiter, vente, inexécution) avec un préavis de <strong>six (6) mois</strong>.</p>
         <p>À défaut de paiement d’un seul terme de loyer à son échéance ou d’inexécution d’une obligation essentielle du bail, et après mise en demeure restée infructueuse dans les délais légaux, le Bailleur pourra poursuivre la résiliation judiciaire du bail et l’expulsion du Locataire.</p>`),

      article(10, 'Enregistrement, élection de domicile et juridiction',
        `<p>Le présent bail sera soumis aux formalités d’enregistrement auprès de l’administration fiscale compétente. Pour l’exécution des présentes, le Bailleur élit domicile à <strong>${esc(ownerAddr)}</strong> et le Locataire dans les lieux loués sis à <strong>${esc(tenantAddr)}</strong>. Tout différend non résolu à l’amiable sera porté devant les juridictions compétentes de <strong>${esc(city)}</strong>.</p>`)
    ].join('')
  }

  // --- TYPE 2 : Bail à usage professionnel / commercial (Acte Uniforme OHADA) ---
  function commercialClauses(lease, property, owner, tenant, agency) {
    const rent = Math.round(Number(lease.rent) || 0)
    const deposit = Math.round(Number(lease.deposit) || 0)
    const advance = Math.round(Number(lease.advance) || 0)
    const totalEntry = deposit + advance
    const dueStr = formatDueDay(lease.dueDay)
    const duration = computeDuration(lease.start, lease.end)
    const city = property.city || 'Abidjan'
    const ownerAddr = owner.address || `${city}, Côte d’Ivoire`
    const tenantAddr = tenant.address || `${property.address || property.name}, ${city}`

    return [
      article(1, 'Objet, régime OHADA et activité autorisée',
        `<p>Le Bailleur donne à bail à usage professionnel au Preneur (Locataire), qui accepte, le local désigné ci-dessus (<strong>${esc(property.name)}</strong>, sis à ${esc(property.address || city)}, ${esc(city)}). Le présent contrat est régi par les dispositions impératives de l’<strong>Acte Uniforme OHADA portant sur le Droit Commercial Général (AUDCG, Livre VI, Articles 101 à 134)</strong>.</p>
         <p>Les lieux loués sont exclusivement destinés à l’exercice de l’activité suivante : ${editable('Activité commerciale, professionnelle ou de services conforme à la destination de l’immeuble')}. Tout changement d’activité ou adjonction d’activité connexe est soumis aux conditions de l’article 113 de l’AUDCG.</p>`),

      article(2, 'Durée et droit au renouvellement (Art. 123 AUDCG)',
        `<p>Le présent bail est conclu pour une durée déterminée de <strong>${esc(duration.label)}</strong>, commençant à courir le <strong>${esc(fmtLongDate(lease.start))}</strong> pour expirer le <strong>${esc(fmtLongDate(lease.end))}</strong> inclus.</p>
         <p>Conformément aux articles 123 et suivants de l’AUDCG, le Preneur qui justifie avoir exploité conformément aux stipulations du bail l’activité prévue pendant une durée minimale de deux (2) ans bénéficie d’un droit au renouvellement, à demander par acte extrajudiciaire au plus tard trois (3) mois avant la date d’expiration du bail.</p>`),

      article(3, 'Loyer, échéance et révision triennale (Art. 116 AUDCG)',
        `<p>Le loyer mensuel est librement fixé entre les parties à la somme de ${moneyBoth(rent)}, payable d’avance au plus tard le <strong>${dueStr} de chaque mois</strong> auprès de l’agence mandataire <strong>${esc(agency.name)}</strong> (${editable('virement bancaire, chèque ou espèces contre quittance')}).</p>
         <p>Conformément à l’article 116 de l’AUDCG, le loyer est révisable dans les conditions fixées par les parties ou, à défaut, lors de chaque période triennale, à la demande de l’une ou l’autre des parties.</p>`),

      article(4, 'Dépôt de garantie (Caution) et avance sur loyers',
        `<p>Pour garantir la bonne exécution de ses obligations, le Preneur verse : (i) un dépôt de garantie de ${moneyBoth(deposit)}${rent > 0 ? ` (${esc(monthEquivalent(deposit, rent))})` : ''} ; et (ii) une avance sur loyers de ${moneyBoth(advance)}${rent > 0 ? ` (${esc(monthEquivalent(advance, rent))})` : ''}${advanceNote(lease)} — représentant un total à l’entrée de ${moneyBoth(totalEntry)}.</p>
         <p>Le dépôt de garantie, non productif d’intérêts, sera restitué au Preneur en fin de bail après libération complète des locaux, remise des clés, établissement de l’état des lieux de sortie et justification du paiement intégral des loyers, charges et impôts lui incombant.</p>`),

      article(5, 'Charges, impôts, taxes et assurances professionnelles',
        `<p>Le Preneur acquittera exactement ses contributions personnelles, patentes, taxes professionnelles et toutes charges liées à son exploitation (eau, électricité, téléphone, sécurité, entretien des parties communes le cas échéant). Il devra souscrire une assurance multirisques professionnelle couvrant les risques locatifs, le matériel et la responsabilité civile exploitation, et en justifier annuellement.</p>`),

      article(6, 'État des lieux, entretien et grosses réparations (Art. 106 & 114 AUDCG)',
        `<p>Un état des lieux contradictoire est dressé à l’entrée et à la sortie. Le Bailleur assume les grosses réparations devenues nécessaires et urgentes dans les lieux loués (murs porteurs, voûtes, poutres, toitures, murs de soutènement, Art. 106 AUDCG). Le Preneur est tenu aux réparations d’entretien courant et répond des dégradations dues à un défaut d’entretien (Art. 114 AUDCG).</p>`),

      article(7, 'Cession de bail et sous-location (Art. 118 à 122 AUDCG)',
        `<p>La cession du bail accompagnée de la totalité des éléments permettant l’activité dans les lieux loués s’impose au Bailleur sous réserve de signification conforme à l’article 118 de l’AUDCG. Toute cession partielle ou toute sous-location, totale ou partielle, est interdite sauf accord écrit et préalable du Bailleur (Art. 121 AUDCG).</p>`),

      article(8, 'Clause résolutoire (Art. 133 AUDCG)',
        `<p>En cas de non-paiement du loyer à son échéance ou d’inexécution d’une clause essentielle du bail, la partie diligente pourra demander à la juridiction compétente la résiliation du bail et l’expulsion du Preneur, après avoir fait délivrer par acte d’huissier ou de commissaire de justice une <strong>mise en demeure d’avoir à respecter les clauses du bail restée infructueuse pendant un (1) mois</strong> (Art. 133 AUDCG).</p>`),

      article(9, 'Enregistrement, élection de domicile et juridiction commerciale',
        `<p>Les frais de timbre et d’enregistrement du présent bail sont à la charge de ${editable('la partie prenante (Preneur)')}. Pour l’exécution des présentes, le Bailleur élit domicile à <strong>${esc(ownerAddr)}</strong> et le Preneur dans les locaux loués sis à <strong>${esc(tenantAddr)}</strong>. Tout litige relève de la compétence exclusive du <strong>Tribunal de Commerce</strong> territorialement compétent pour <strong>${esc(city)}</strong>.</p>`)
    ].join('')
  }

  // --- TYPE 3 : Mandat de gestion locative ---
  function mandateClauses(mandate, property, owner, agency) {
    const rate = Number(mandate.commission) || 0
    const rateStr = rate.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
    const refRent = Math.round(Number(property.rent) || 0)
    const estFee = Math.round((refRent * rate) / 100)
    const duration = computeDuration(mandate.start, mandate.end)
    const city = property.city || 'Abidjan'
    const ownerAddr = owner.address || `${city}, Côte d’Ivoire`
    const agencyAddr = agency.address || `${city}, Côte d’Ivoire`

    return [
      article(1, 'Objet du mandat et cadre légal',
        `<p>Par le présent contrat régi par les articles 1984 et suivants du Code Civil ivoirien et la Loi n° 2019-576 du 26 juin 2019, le Mandant (Propriétaire) confie au Mandataire (<strong>${esc(agency.name)}</strong>), qui accepte, la <strong>gestion locative complète</strong> ${property.portfolio?'de l’ensemble des biens du Mandant confiés à l’agence pendant la durée du mandat':`du bien immobilier désigné ci-dessus (<strong>${esc(property.name)}</strong>, sis à ${esc(property.address || city)}, ${esc(city)})`}. Caractère du mandat : ${editable('Mandat de gestion exclusif')}.</p>
         <p>Le Mandant déclare être pleinement propriétaire du bien et remet au Mandataire une copie des titres de propriété ou attestations foncières, des plans disponibles et des clés nécessaires à l’exercice de la mission.</p>`),

      article(2, 'Durée et renouvellement',
        `<p>Le présent mandat est conclu pour une durée de <strong>${esc(duration.label)}</strong>, du <strong>${esc(fmtLongDate(mandate.start))}</strong> au <strong>${esc(fmtLongDate(mandate.end))}</strong> inclus. Il se renouvellera ensuite par tacite reconduction par périodes annuelles, sauf dénonciation par l’une des parties notifiée par écrit au moins <strong>trois (3) mois</strong> avant l’échéance.</p>`),

      article(3, 'Étendue de la mission et pouvoirs du Mandataire',
        `<p>Le Mandataire est expressément habilité à agir au nom et pour le compte du Mandant pour : (i) rechercher, sélectionner et vérifier la solvabilité des candidats locataires ; (ii) rédiger, faire signer et renouveler les baux d’habitation et états des lieux d’entrée et de sortie ; (iii) appeler et encaisser les loyers, charges, dépôts de garantie et avances, et délivrer les quittances correspondantes ; (iv) assurer le suivi des impayés, relances amiables, mises en demeure et procédures de recouvrement ; (v) faire exécuter les réparations urgentes et suivre l’entretien courant sur accord préalable du Mandant au-delà de ${editable('100 000 FCFA')}.</p>
         <p>Toute vente, constitution d’hypothèque ou action judiciaire au fond hors recouvrement locatif courant requiert un pouvoir spécial écrit du Mandant.</p>`),

      article(4, 'Reddition mensuelle des comptes et reversement',
        `<p>Le Mandataire tient une comptabilité locative rigoureuse et adresse chaque mois au Mandant un <strong>relevé de gérance détaillé</strong> présentant les loyers encaissés, les éventuels arriérés, les dépenses autorisées appuyées de factures justificatives et les honoraires de gestion.</p>
         <p>Le solde net revenant au Mandant est reversé mensuellement, au plus tard le ${editable('10 du mois suivant')}, par ${editable('virement bancaire, chèque ou espèces')}, accompagné du relevé propriétaire.</p>`),

      article(5, 'Honoraires de gestion et frais',
        `<p>En rémunération de sa mission, le Mandataire percevra une commission de gestion fixée à <strong>${esc(rateStr)} %</strong> des loyers effectivement encaissés (hors charges récupérables et dépôts de garantie), soit une estimation mensuelle de ${moneyBoth(estFee)} sur la base du loyer de référence actuel (${moneyBoth(refRent)}). Base fiscale : ${editable('Hors Taxes (HT) — TVA applicable selon régime fiscal en vigueur')}.</p>
         <p>Les honoraires sont prélevés directement lors de la reddition mensuelle des comptes. Les dépenses engagées pour le compte du Mandant (travaux approuvés, actes d’huissier, diagnostics) sont imputées au coût réel sur présentation de justificatifs.</p>`),

      article(6, 'Assurances et responsabilités',
        `<p>Le Mandataire s’engage à exécuter sa mission avec diligence et professionnalisme et dispose d’une assurance Responsabilité Civile Professionnelle couvrant son activité de gestion immobilière. Le Mandant s’engage à maintenir une assurance Propriétaire Non Occupant (PNO) couvrant l’immeuble.</p>`),

      article(7, 'Fin de mandat, élection de domicile et juridiction',
        `<p>À l’expiration ou résiliation du mandat, le Mandataire procède à la reddition définitive des comptes, reverse les sommes dues au Mandant et remet contre décharge l’ensemble des dossiers locataires, baux en cours, clés et pièces comptables.</p>
         <p>Les parties élisent domicile respectivement à <strong>${esc(ownerAddr)}</strong> (Mandant) et à <strong>${esc(agencyAddr)}</strong> (Mandataire). Tout litige relatif à l’interprétation ou à l’exécution du présent mandat relève des tribunaux compétents de <strong>${esc(city)}</strong>.</p>`)
    ].join('')
  }

  // =========================================================================
  // 5. Point d'entrée public : window.printContract(resource, id)
  // =========================================================================
  window.printContract = (resource, id) => {
    const isLease = resource === 'leases'
    if (!isLease && resource !== 'mandates') return

    const record = (state[resource] || []).find(item => item.id === Number(id))
    const globalMandate=!isLease && record && (!record.propertyId || record.scope==='owner_all')
    const units=globalMandate?state.properties.filter(p=>p.ownerId===record.ownerId):[]
    const property = globalMandate
      ? {ownerId:record.ownerId, rent:units.reduce((sum,p)=>sum+p.rent*(p.unitCount||1),0), portfolio:true}
      : (state.properties || []).find(item => item.id === record?.propertyId)
    const owner = (state.contacts || []).find(item => item.id === property?.ownerId)
    const tenant = isLease ? (state.contacts || []).find(item => item.id === record?.tenantId) : null
    const agency = (state.agency || [])[0]

    if (!record || !property || !owner || !agency || (isLease && !tenant)) {
      return toast('Complétez les fiches du bien et des parties avant de générer le contrat.', 'error')
    }

    const isCommercial = isLease && property.type === 'Commerce'
    const year = String(record.start || today()).slice(0, 4)
    const ref = `${isLease ? 'BAIL' : 'MANDAT'}-${year}-${String(record.id).padStart(4, '0')}`
    const verifyAmount = isLease
      ? (Number(record.rent) || 0) + (Number(record.deposit) || 0) + (Number(record.advance) || 0)
      : Math.round(((Number(property.rent) || 0) * (Number(record.commission) || 0)) / 100)
    const verifyCode = getVerifyCode(ref, record.start || today(), verifyAmount)

    const city = property.city || 'Abidjan'
    const todayLong = fmtLongDate(today())
    const agentName = (typeof sessionUser !== 'undefined' && sessionUser?.name) ? sessionUser.name : agency.name

    // Titres & badges juridiques selon les 3 types
    let docTitle = 'Contrat de Bail à Usage d’Habitation'
    let legalSubtitle = 'Régi par la Loi ivoirienne n° 2019-576 du 26 juin 2019 (Code de la Construction et de l’Habitat)'
    let pillHtml = ''
    let complianceBanner = ''

    if (isLease && !isCommercial) {
      const rent = Number(record.rent) || 0
      const dep = Number(record.deposit) || 0
      const adv = Number(record.advance) || 0
      const status = residentialAmounts(record)
      const ok = status === 'ok'
      const title = ok ? 'Dépôt et avance vérifiés séparément' :
        status === 'over' ? 'Plafond de deux mois dépassé' : 'Contrôle des montants incomplet'
      const detail = status === 'incomplete'
        ? 'Renseignez un loyer positif, le dépôt et l’avance en FCFA entiers. Indiquez 0 si aucun dépôt ou aucune avance ne sont prévus.'
        : 'Dépôt (' + esc(monthEquivalent(dep, rent)) + ') et avance (' + esc(monthEquivalent(adv, rent)) +
          '). Plafond retenu pour chaque montant, deux mois de loyer.'
      pillHtml = '<span class="ct-legal-pill' + (ok ? '' : ' warn') + '">' + title + '</span>'
      complianceBanner = '<div class="contract-compliance-alert ' + (ok ? 'ok' : 'warn') + '">' +
        title + '. ' + detail + ' Vérifiez les clauses avant signature.</div>'
    } else if (isCommercial) {
      docTitle = 'Contrat de Bail à Usage Professionnel & Commercial'
      legalSubtitle = 'Régi par l’Acte Uniforme OHADA portant sur le Droit Commercial Général (AUDCG, Art. 101 à 134)'
      pillHtml = `<span class="ct-legal-pill ohada">Droit Commercial OHADA · Bail Professionnel &amp; Commercial</span>`
      complianceBanner = `<div class="contract-compliance-alert ok">✓ Modèle OHADA (AUDCG) activé automatiquement pour ce local commercial (${esc(property.name)}).</div>`
    } else {
      docTitle = 'Mandat de Gestion Locative'
      legalSubtitle = 'Régi par le Code Civil ivoirien (Art. 1984 et suivants) et la Loi n° 2019-576 du 26 juin 2019'
      pillHtml = `<span class="ct-legal-pill">Commission de gestion : ${esc(Number(record.commission).toLocaleString('fr-FR', { maximumFractionDigits: 2 }))} % · Reddition mensuelle</span>`
      complianceBanner = `<div class="contract-compliance-alert ok">✓ Mandat de gestion généré automatiquement · Taux de commission ${esc(Number(record.commission).toLocaleString('fr-FR', { maximumFractionDigits: 2 }))} %.</div>`
    }

    // Blocs Parties
    const ownerFallbackAddr = `${city}, Côte d’Ivoire`
    const tenantFallbackAddr = `${property.address || property.name}, ${city}`
    const partiesHtml = isLease
      ? `<div class="ct-section-label">Identification des parties contractantes</div>
         <div class="ct-parties-grid">
           ${partyCard('Le Bailleur (Propriétaire)', owner, ownerFallbackAddr)}
           ${partyCard(isCommercial ? 'Le Preneur (Locataire)' : 'Le Locataire', tenant, tenantFallbackAddr, true)}
         </div>
         <div class="ct-agency-strip">
           <strong>Agence Mandataire chargée du suivi :</strong> ${esc(agency.name)}
           ${agency.address ? ' · ' + esc(agency.address) : ''}
           ${agency.phone ? ' · Tél. ' + esc(agency.phone) : ''}
           ${agency.email ? ' · ' + esc(agency.email) : ''}
           ${agency.license ? ' · Agrément ' + esc(agency.license) : ''}
           · Agent responsable : <strong>${esc(agentName)}</strong>
         </div>`
      : `<div class="ct-section-label">Identification des parties au mandat</div>
         <div class="ct-parties-grid">
           ${partyCard('Le Mandant (Propriétaire)', owner, ownerFallbackAddr)}
           ${agencyMandataireCard(agency, agentName)}
         </div>`

    // Clauses métier
    const clausesHtml = isLease
      ? (isCommercial
          ? commercialClauses(record, property, owner, tenant, agency)
          : residentialClauses(record, property, owner, tenant, agency))
      : mandateClauses(record, property, owner, agency)

    const nextArtNum = isLease ? (isCommercial ? 10 : 11) : 8
    const specialClauseHtml = article(
      nextArtNum,
      'Conditions particulières, annexes et clauses additionnelles',
      `<p>Les parties conviennent des dispositions particulières et annexes suivantes (cliquez pour ajuster avant impression) :</p>
       ${editableBlock(
         record.notes || '',
         isLease
           ? 'Néant — Annexes jointes : État des lieux contradictoire d’entrée, copie de la pièce d’identité du locataire, attestation d’assurance.'
           : 'Néant — Annexes jointes : Copie du titre de propriété / attestation foncière, copie de la pièce d’identité du mandant, jeu de clés.'
       )}`
    )

    // Signatures
    const signaturesHtml = isLease
      ? `<div class="ct-signatures with-agency">
           <div class="ct-sig-box">
             <div>
               <div class="ct-sig-role">Le Bailleur</div>
               <div class="ct-sig-name">${esc(owner.name)}</div>
               <div class="ct-sig-mention">« Lu et approuvé — Bon pour accord »</div>
             </div>
             <div class="ct-sig-line">Signature</div>
           </div>
           <div class="ct-sig-box">
             <div>
               <div class="ct-sig-role">${isCommercial ? 'Le Preneur' : 'Le Locataire'}</div>
               <div class="ct-sig-name">${esc(tenant.name)}</div>
               <div class="ct-sig-mention">« Lu et approuvé — Bon pour accord »</div>
             </div>
             <div class="ct-sig-line">Signature</div>
           </div>
           <div class="ct-sig-box agency-stamp">
             <div>
               <div class="ct-sig-role">Cachet Agence Mandataire</div>
               <div class="ct-sig-name">${esc(agency.name)}</div>
               <div class="ct-sig-mention">Agent : ${esc(agentName)}</div>
             </div>
             <div class="ct-sig-line">Cachet &amp; Visa</div>
           </div>
         </div>`
      : `<div class="ct-signatures">
           <div class="ct-sig-box">
             <div>
               <div class="ct-sig-role">Le Mandant (Propriétaire)</div>
               <div class="ct-sig-name">${esc(owner.name)}</div>
               <div class="ct-sig-mention">« Lu et approuvé — Bon pour mandat »</div>
             </div>
             <div class="ct-sig-line">Signature</div>
           </div>
           <div class="ct-sig-box agency-stamp">
             <div>
               <div class="ct-sig-role">Le Mandataire (Agence)</div>
               <div class="ct-sig-name">${esc(agency.name)}</div>
               <div class="ct-sig-mention">Représenté par ${esc(agentName)} — « Bon pour acceptation »</div>
             </div>
             <div class="ct-sig-line">Signature &amp; Cachet officiel</div>
           </div>
         </div>`

    const agencySubLine = [
      agency.address,
      agency.phone ? 'Tél. ' + agency.phone : '',
      agency.email,
      agency.license ? 'Agrément ' + agency.license : ''
    ].filter(Boolean).map(esc).join(' · ')

    const model = isCommercial ? 'commercial' : isLease ? 'lease' : 'mandate'
    const doc = window.agencyDocument(model)
    docTitle = doc.title || docTitle
    const draft = `<article class="contract-page" style="overflow-wrap:anywhere">
      <header class="ct-banner" style="background:${doc.color}">
        <div class="ct-banner-left">
          <div class="ct-republic">République de Côte d’Ivoire · Union – Discipline – Travail</div>
          <div class="ct-agency-name">${esc(agency.name)}</div>
          <div class="ct-agency-sub">${agencySubLine}</div>
        </div>
        <div class="ct-banner-right">
          <span class="ct-ref-badge">${esc(ref)}</span>
          ${doc.showQrCode ? `<span class="ct-verify-code">VÉRIF : ${esc(verifyCode)}</span>` : ''}
          <span class="ct-date-stamp">Édité le ${esc(todayLong)}</span>
        </div>
      </header>

      ${doc.header}
      <div class="ct-title-block">
        <h1>${esc(docTitle)}</h1>
        <p class="ct-legal-subtitle">${esc(legalSubtitle)}</p>
        ${pillHtml}
      </div>

      ${partiesHtml}
      ${globalMandate?`<div class="ct-section-label">Mandat global · patrimoine actuel du propriétaire</div>
        <ul>${units.map(p=>`<li>${esc(p.name)} · ${esc(p.type)} × ${esc(p.unitCount||1)} · ${esc(p.address)}, ${esc(p.city)} · ${esc(money(p.rent))} par unité</li>`).join('')}</ul>
        <p>Le périmètre inclut également les biens confiés ultérieurement pendant la durée du mandat.</p>`:propertySection(property)}
      ${isLease ? leaseFinancialSummary(record, isCommercial) : mandateFinancialSummary(record, property)}

      <div class="ct-section-label">Clauses et conditions générales</div>
      <div class="ct-clauses">
        ${clausesHtml}
        ${specialClauseHtml}
        ${doc.clauses ? `<section class="ct-clause"><h3>Clauses additionnelles de l’agence</h3><p style="white-space:pre-wrap">${esc(doc.clauses)}</p></section>` : ''}
      </div>

      <section class="ct-closing">
        <p class="ct-place-date">
          Fait à ${editable(city, 'Abidjan')}, le ${editable(todayLong, todayLong)}, en ${editable(isLease ? 'trois (3)' : 'deux (2)', 'deux (2)')} exemplaires originaux, dont un remis à chaque partie.
        </p>
        ${signaturesHtml}
      </section>

      ${doc.footer}
      <footer class="ct-footer">
        <span><strong>${esc(agency.name)}</strong> · Réf. ${esc(ref)}</span>
        ${doc.showQrCode ? `<span>Code de vérification : <strong>${esc(verifyCode)}</strong> · LOGIS PRO AFRICA</span>` : ''}
      </footer>
    </article>`

    const modalTitle = isLease
      ? (isCommercial ? `Bail Professionnel OHADA · ${ref}` : `Bail d’Habitation · ${ref}`)
      : `Mandat de Gestion · ${ref}`

      const body = modal(
      modalTitle,
      `<div class="contract-tools">
         <div class="contract-tools-actions" style="display:flex;gap:8px;flex-wrap:wrap">
           <button type="button" class="btn primary" data-ct-print disabled>${icon('print')} Imprimer / PDF A4</button>
           ${canDelete() ? `<button type="button" class="btn" data-ct-custom>${icon('settings', 16)} Personnaliser le modèle</button>` : ''}
         </div>
         <p>Tous les champs ont été pré-remplis automatiquement depuis vos fiches. Cliquez sur les zones surlignées pour ajuster une mention optionnelle avant impression.</p>
         ${complianceBanner}
       </div>
       ${draft}
       <iframe hidden title="Impression du contrat ${esc(ref)}"></iframe>`,
      900
    )
    const customBtn = body.querySelector('[data-ct-custom]')
    if (customBtn) customBtn.onclick = () => typeof window.openDocumentCustomizerModal === 'function' && window.openDocumentCustomizerModal(model, () => window.printContract(resource, id))

    const frame = body.querySelector('iframe')
    const printBtn = body.querySelector('[data-ct-print]')
    frame.onload = () => { printBtn.disabled = false }
    frame.srcdoc = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(ref)} — ${esc(docTitle)}</title><link rel="stylesheet" href="/contracts.css"></head><body></body></html>`

    printBtn.onclick = async () => {
      const clone = body.querySelector('.contract-page').cloneNode(true)
      clone.querySelectorAll('[data-edit="inline"]').forEach(node => {
        const text = node.textContent.trim()
        node.replaceWith(document.createTextNode(text))
      })
      clone.querySelectorAll('[data-edit="block"]').forEach(node => {
        node.removeAttribute('contenteditable')
        node.removeAttribute('data-edit')
      })
      frame.contentDocument.body.replaceChildren(clone)
      await Promise.all(Array.from(clone.querySelectorAll('img'), img => img.decode().catch(() => {})))
      frame.contentWindow.focus()
      frame.contentWindow.print()
    }
  }
})()
