// Même interprétation des pièces dans le navigateur (hors ligne) et sur le serveur.
;(() => {
  const COUNTRY_MAP = {
    CIV: 'Côte d’Ivoire', FRA: 'France', SEN: 'Sénégal', MLI: 'Mali', BFA: 'Burkina Faso',
    BEN: 'Bénin', TGO: 'Togo', NER: 'Niger', GHA: 'Ghana', NGA: 'Nigeria', GIN: 'Guinée',
    CMR: 'Cameroun', GAB: 'Gabon', COG: 'Congo', COD: 'RD Congo', MAR: 'Maroc', TUN: 'Tunisie'
  }

  const fold = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  const titleCase = value => String(value || '').trim().replace(/\s+/g, ' ').toLowerCase()
    .replace(/(^|[\s'’-])\p{L}/gu, part => part.toUpperCase())

  function isoDate(year, month, day) {
    const iso = [year, month, day].map(n => String(n).padStart(2, '0')).join('-')
    const parsed = new Date(iso + 'T12:00:00Z')
    return Number.isFinite(+parsed) && parsed.toISOString().slice(0,10) === iso ? iso : ''
  }

  const months = ['JAN', 'FEV', 'MAR', 'AVR', 'MAI', 'JUIN', 'JUIL', 'AOU', 'SEP', 'OCT', 'NOV', 'DEC']
  const englishMonths = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
  function normalizeFrDate(value) {
    const text = fold(String(value || ''))
    const iso = text.match(/\b(\d{4})[/ .-](\d{1,2})[/ .-](\d{1,2})\b/)
    if (iso) return isoDate(iso[1], iso[2], iso[3])
    const date = text.match(/\b(\d{1,2})[\s/.-]+(\d{1,2}|[A-Z]+)[\s/.-]+(\d{4})\b/)
    if (!date) return ''
    const [, day, name, year] = date
    const month = Number(name) || months.findIndex((m, i) => name.startsWith(m) || name.startsWith(englishMonths[i])) + 1
    return isoDate(year, month, day)
  }

  function mrzDate(raw, expiry = false) {
    // Correction OCR limitée aux positions obligatoirement numériques.
    const digits = raw.replace(/O/g,'0').replace(/[IL]/g,'1')
    if (!/^\d{6}$/.test(digits)) return ''
    const year = 2000 + Number(digits.slice(0,2))
    const mm = digits.slice(2,4), dd = digits.slice(4)
    const later = year + '-' + mm + '-' + dd > new Date().toISOString().slice(0,10)
    return isoDate(!expiry && later ? year - 100 : year, mm, dd)
  }

  function genderFields(sex) {
    if (sex === 'M') return { gender:'M', civilite:'M.' }
    if (sex === 'F') return { gender:'F', civilite:'Mme' }
    return {}
  }

  // Les chiffres de contrôle ICAO détectent des erreurs de lecture, pas l’authenticité.
  function validDigit(value, digit) {
    if (!/^\d$/.test(digit)) return false
    const sum = [...value].reduce((n, c, i) => n + (c === '<' ? 0 : parseInt(c, 36)) * [7,3,1][i%3], 0)
    return sum % 10 === Number(digit)
  }

  function parseMrz(rawText) {
    if (typeof rawText !== 'string') return null
    const lines = fold(rawText).split(/[\r\n]+/)
      .map(s => s.replace(/[«‹＜]/g, '<').replace(/[^A-Z0-9<]/g, ''))
      .filter(s => s.length >= 20 && s.length <= 48)
    for (let i = 0; i < lines.length-1; i++) {
      const [a,b,c] = lines.slice(i,i+3)
      const passport = /^P[A-Z<][A-Z]{3}/.test(a) && a.length >= 35 && b.length >= 28
      const card = /^[IAC][A-Z<][A-Z]{3}/.test(a) && a.length <= 32 && b.length <= 32 && c
      if (!passport && !card) continue
      const names = passport ? a.slice(5) : c
      if (!/^[A-Z<]+<<[A-Z<]*$/.test(names)) continue
      const [family, given] = names.split('<<')
      const cleanName = part => part.replace(/<+/g, ' ').trim()
      const lastName = cleanName(family)
      const firstName = titleCase(cleanName(given))
      const document = passport ? b.slice(0,9) : a.slice(5,14)
      const birth = passport ? 13 : 0
      const expiry = birth + 8
      const sex = b[birth + 7]
      const nat = passport ? b.slice(10,13) : b.slice(15,18)
      const birthDate = mrzDate(b.slice(birth,birth+6))
      const expiryDate = mrzDate(b.slice(expiry,expiry+6),true)
      if (!lastName || (!birthDate && !expiryDate) || !/^[MFX<]$/.test(sex)) continue
      let idNumber = document.replace(/</g,'')
      let numberValid = validDigit(document, passport ? b[9] : a[14])
      // TD1 : un numéro long peut continuer dans la première zone facultative.
      if (!passport && a[14] === '<') {
        const extra = a.slice(15,30).split('<')[0]
        if (extra.length > 1 && validDigit(idNumber + extra.slice(0,-1), extra.at(-1))) {
          idNumber += extra.slice(0,-1)
          numberValid = true
        }
      }
      const combined = passport
        ? b.slice(0,10) + b.slice(13,20) + b.slice(21,43)
        : a.slice(5,30) + b.slice(0,7) + b.slice(8,15) + b.slice(18,29)
      const mrzChecksValid = Boolean(numberValid && birthDate && expiryDate &&
        validDigit(b.slice(birth,birth+6), b[birth+6]) &&
        validDigit(b.slice(expiry,expiry+6), b[expiry+6]) &&
        validDigit(combined, b[passport ? 43 : 29]))
      const nationality = /^[A-Z]{3}$/.test(nat) ? COUNTRY_MAP[nat] || nat : ''
      return {
        format: passport ? 'TD3' : 'TD1',
        idType: passport ? 'Passeport' : a[0] === 'I' ? 'CNI' : 'Carte de séjour',
        idNumber, lastName, firstName, ...genderFields(sex), birthDate, expiryDate, nationality, mrzChecksValid
      }
    }
    return null
  }

  // Les libellés OCR peuvent se suivre sur une ligne ou précéder leur valeur.
  const labels = {
    ignore: /TAILLE|HEIGHT|SIGNATURE|AUTORITE|LIEU DE DELIVRANCE|PLACE OF ISSUE|EMAIL|E-MAIL|NOM DU PERE|NOM DE LA MERE/,
    fullName: /NOM (?:ET |\/ )?PRENOMS?|FULL NAME/,
    lastName: /N[O0]M(?: DE FAMILLE| DE NAISSANCE)?|SURNAME|FAMILY NAME|LAST NAME/,
    firstName: /PREN[O0]M(?:S|\(S\))?|GIVEN NAME(?:S|\(S\))?|FIRST NAMES?/,
    birthDate: /DATE (?:ET LIEU )?DE NAISSANCE|NE(?:E|\(E\))? LE|DATE OF BIRTH|BIRTH DATE|BIRTH|DOB/,
    birthPlace: /LIEU DE NAISSANCE|PLACE OF BIRTH|BIRTHPLACE|NE(?:E|\(E\))? A/,
    sex: /SEXE?|GENRE|GENDER|CIVILITE/,
    nationality: /NATIONALIT[EY](?: DU TITULAIRE)?/,
    expiryDate: /DATE D['’ ]?(?:EXPIRATION|ECHEANCE)|(?:DATE DE )?FIN DE VALIDITE|VALABLE JUSQU['’ ]?AU|EXPIRE LE|DATE OF EXPIRY|EXPIRY DATE|VALID UNTIL|EXPIRATION/,
    issueDate: /DATE DE DELIVRANCE|DATE D['’ ]?EMISSION|DELIVRE(?:E|\(E\))? LE|DATE OF ISSUE|ISSUE DATE/,
    nni: /N\.?N\.?I\.?|(?:NUMERO|N[°ºO]\.?) NATIONAL D['’ ]?IDENTIFICATION|N[°ºO] *NNI/,
    idNumber: /(?:N[°ºO]\.?|NUMERO) *(?:(?:DE |DU )?(?:LA )?(?:CNI|CARTE|PASSEPORT|PIECE(?: D['’ ]IDENTITE)?|TITRE|DOCUMENT|ID))?|(?:CNI|CARTE|PASSEPORT|DOCUMENT|PASSPORT|CARD|ID) (?:N[°ºO]\.?|NUMBER)|CNI(?= *[:\d])|ID NUMBER/,
    address: /DOMICILE|ADRESSE|RESIDENCE|LIEU DE RESIDENCE|ADDRESS/,
    profession: /PROFESSION|ACTIVITE|METIER|OCCUPATION/,
    phone: /TELEPHONE|TEL\.?|CONTACT|MOBILE|PHONE/,
  }
  const labelEntries = Object.entries(labels)
  const labelPattern = new RegExp('(?:^|[^A-Z0-9])(?:' +
    labelEntries.map(([,pattern]) => '(' + pattern.source + ')').join('|') +
    ')(?=$|[^A-Z])', 'g')

  function readFields(text) {
    const values = {}
    let pending = ''
    for (const raw of text.split(/[\r\n]+/)) {
      const line = raw.trim().replace(/\s+/g, ' ')
      if (!line || line.includes('<<')) { pending = ''; continue }
      const matches = [...fold(line).matchAll(labelPattern)]
      if (!matches.length && pending) {
        if (!values[pending]) values[pending] = line
        pending = ''
      }
      for (const [i,m] of matches.entries()) {
        const key = labelEntries[m.slice(1).findIndex(Boolean)][0]
        const value = line.slice(m.index + m[0].length, matches[i+1]?.index)
          .replace(/^[\s:/|.\-–]+|[\s:/|,;\-–]+$/g, '')
        pending = !value && key !== 'ignore' ? key : ''
        if (key !== 'ignore' && value && !values[key]) values[key] = value
      }
    }
    return values
  }

  function parseIdText(rawText) {
    if (typeof rawText !== 'string' || !rawText.trim()) return {}
    const text = rawText.normalize('NFC')
    const fields = readFields(text)
    const out = {}
    const name = str => String(str || '').match(/^[\p{L}’' -]{2,80}/u)?.[0].trim() || ''
    const [surname,...names] = name(fields.fullName).split(/\s+/)
    const family = name(fields.lastName) || surname
    const given = name(fields.firstName) || names.join(' ')
    if (family) out.lastName = family.toUpperCase()
    if (given) out.firstName = titleCase(given)
    for (const key of ['birthDate','issueDate','expiryDate']) {
      const iso = normalizeFrDate(fields[key])
      if (iso && (key !== 'birthDate' || iso <= new Date().toISOString().slice(0,10))) out[key] = iso
    }
    const afterDate = fields.birthDate?.match(/(?:\d{4}-\d\d-\d\d|\d{4})\s*(?:[àa]|at|[,/])\s+(.+)/i)?.[1]
    const combined = /DATE ET LIEU DE NAISSANCE/.test(fold(text))
    const place = fields.birthPlace || afterDate || (combined && fields.birthDate?.match(/\d{4}\s+([\p{L}’' -]+)/u)?.[1])
    if (place) out.birthPlace = place.slice(0,100)
    if (fields.nationality) out.nationality = COUNTRY_MAP[fold(fields.nationality)] || fields.nationality.slice(0,80)
    const sex = fold(fields.sex || '').split(/[ /]/)[0]
    if (['M','M.','MASCULIN','MALE','MONSIEUR'].includes(sex)) Object.assign(out, genderFields('M'))
    if (['F','FEMININ','FEMALE','MME','MADAME'].includes(sex)) Object.assign(out, genderFields('F'))
    const unlabelled = text.match(/\b(?:CI\s?\d{7,12}|C\s?\d{4}\s?\d{4}\s?\d{2})\b/i)?.[0]
    for (const id of [fields.idNumber, unlabelled, fields.nni]) {
      const docNumber = (id || '').replace(/\s+/g,'').toUpperCase()
      if (/^[A-Z0-9-]{5,24}$/.test(docNumber) && /\d/.test(docNumber)) {
        out.idNumber = docNumber
        break
      }
    }
    if (fields.address) out.address = fields.address.slice(0,120)
    if (fields.profession) out.profession = titleCase(fields.profession.slice(0,80))
    const phone = fields.phone?.match(/^\+?[\d .-]{8,22}/)?.[0].trim()
    if (phone && phone.replace(/\D/g,'').length >= 8) out.phone = phone
    const mail = text.match(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/)
    if (mail) out.email = mail[0].toLowerCase()
    const type = fold(text)
    if (/PASSEPORT|PASSPORT/.test(type)) out.idType = 'Passeport'
    else if (/CARTE DE (?:SEJOUR|RESIDENT)|RESIDENCE PERMIT/.test(type)) out.idType = 'Carte de séjour'
    else if (/PERMIS DE CONDUIRE|DRIVING LICEN[CS]E/.test(type)) out.idType = 'Permis'
    else if (out.idNumber || /\bCNI\b|CARTE NATIONALE D['’ ]IDENTITE|IDENTITY CARD/.test(type)) out.idType = 'CNI'
    return out
  }

  globalThis.LogisIdentity = Object.freeze({parseIdText, parseMrz, normalizeFrDate, titleCase})
})()
