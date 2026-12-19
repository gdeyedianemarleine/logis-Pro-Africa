import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { DatabaseSync } from 'node:sqlite'
import { parseMrz, parseIdText, sanitizeScannerConfig, publicScannerConfig, createScannerSessionManager } from './scanner-service.mjs'
import { application } from './server.mjs'

test('parseMrz : extrait correctement une CNI biométrique ivoirienne (ICAO TD1)', () => {
  const mrz = [
    'IDCIVCI0048291<0<<<<<<<<<<<<<<',
    '9208153F3208151CIV<<<<<<<<<<<6',
    'KOUASSI<<AYA<NADEGE<<<<<<<<<<<'
  ].join('\n')
  const res = parseMrz(mrz)
  assert.ok(res)
  assert.equal(res.format, 'TD1')
  assert.equal(res.idType, 'CNI')
  assert.equal(res.idNumber, 'CI0048291')
  assert.equal(res.lastName, 'KOUASSI')
  assert.equal(res.firstName, 'Aya Nadege')
  assert.equal(res.civilite, 'Mme')
  assert.equal(res.birthDate, '1992-08-15')
  assert.equal(res.expiryDate, '2032-08-15')
  assert.equal(res.nationality, 'Côte d’Ivoire')
})

test('parseMrz : extrait correctement un passeport (ICAO TD3)', () => {
  const mrz = [
    'P<CIVTOURE<<JEAN<MARC<<<<<<<<<<<<<<<<<<<<<<<',
    '19AA456784CIV8503201M2903205<<<<<<<<<<<<<<02'
  ].join('\n')
  const res = parseMrz(mrz)
  assert.ok(res)
  assert.equal(res.format, 'TD3')
  assert.equal(res.idType, 'Passeport')
  assert.equal(res.idNumber, '19AA45678')
  assert.equal(res.lastName, 'TOURE')
  assert.equal(res.firstName, 'Jean Marc')
  assert.equal(res.civilite, 'M.')
  assert.equal(res.birthDate, '1985-03-20')
  assert.equal(res.expiryDate, '2029-03-20')
})

test('parseIdText : extrait les champs d’une fiche/CNI texte libre', () => {
  const txt = `
    Nom : KONAN
    Prénoms : Yao Michel
    Né le : 14/05/1990
    Sexe : Masculin
    N° CNI : CI009876543
    Profession : Ingénieur
    Domicile : Cocody Angré 8e tranche, Abidjan
    Téléphone : +225 07 08 09 10 11
    Email : yao.konan@example.ci
  `
  const res = parseIdText(txt)
  assert.equal(res.lastName, 'KONAN')
  assert.equal(res.firstName, 'Yao Michel')
  assert.equal(res.birthDate, '1990-05-14')
  assert.equal(res.civilite, 'M.')
  assert.equal(res.idNumber, 'CI009876543')
  assert.equal(res.idType, 'CNI')
  assert.equal(res.profession, 'Ingénieur')
  assert.equal(res.address, 'Cocody Angré 8e tranche, Abidjan')
  assert.equal(res.email, 'yao.konan@example.ci')
})

test('Configuration scanner : sanitize et masquage de la clé API privée', () => {
  const saved = sanitizeScannerConfig({
    ocrMode: 'auto',
    maxPhotoKb: 2048,
    sessionTtlMinutes: 20,
    customApiKey: 'AIzaSyTestSecretKey123456'
  })
  const pub = publicScannerConfig(saved)
  assert.equal(pub.maxPhotoKb, 2048)
  assert.equal(pub.sessionTtlMinutes, 20)
  assert.equal(pub.hasCustomApiKey, true)
  assert.equal(pub.hasServerAiKey, true)
  assert.equal('customApiKey' in pub, false)
})

test('Intégration API Scanner : config, appairage smartphone Android/iOS, upload OCR & historique (Desktop)', async () => {
  const app = await application(':memory:')
  let cookie = ''

  async function req(method, url, body, useAuth = true) {
    const headers = { host: 'localhost' }
    if (useAuth && cookie) headers.cookie = cookie
    if (method !== 'GET') headers['content-type'] = 'application/json'
    const stream = body !== undefined ? Readable.from([Buffer.from(JSON.stringify(body))]) : Readable.from([])
    const resHeaders = new Map()
    let raw = ''
    const res = {
      statusCode: 200,
      setHeader(k, v) { resHeaders.set(k.toLowerCase(), v) },
      end(v) { raw = Buffer.isBuffer(v) ? v.toString('utf8') : String(v || '') }
    }
    const request = {
      method, url, headers, socket: { remoteAddress: '127.0.0.1' },
      [Symbol.asyncIterator]: () => stream[Symbol.asyncIterator]()
    }
    try { await app.respond(request, res) } catch (e) {
      res.statusCode = e.status || 500
      raw = JSON.stringify({ error: e.message })
    }
    const sc = resHeaders.get('set-cookie')
    if (sc) cookie = (Array.isArray(sc) ? sc[0] : sc).split(';')[0]
    let data = raw
    try { data = raw ? JSON.parse(raw) : null } catch {}
    return { status: res.statusCode, data, raw }
  }

  try {
    // 1. Page mobile /scanner.html servie en 200 OK
    const page = await req('GET', '/scanner.html', undefined, false)
    assert.equal(page.status, 200)
    assert.match(page.raw,/<title>Scanner mobile/i)
    assert.match(page.raw,/id="fileInput"/)

    // 2. Connexion manager
    const login = await req('POST', '/api/auth/login', {
      login: 'agence', code: 'AGENCE-DEMO-2026', password: 'EssaiAgence!2026'
    })
    assert.equal(login.status, 200)

    // 3. Lecture et mise à jour de la configuration scanner
    const cfg0 = await req('GET', '/api/scanner/config')
    assert.equal(cfg0.status, 200)
    assert.equal(cfg0.data.enabled, true)

    const cfg1 = await req('PUT', '/api/scanner/config', {
      ocrMode: 'local', maxPhotoKb: 1800, sessionTtlMinutes: 25
    })
    assert.equal(cfg1.status, 200)
    assert.equal(cfg1.data.ocrMode, 'local') // sanitizeScannerConfig accepte 'local' comme mode valide
    assert.equal(cfg1.data.maxPhotoKb, 1800)

    // 4. Création d'une session d'appairage smartphone (Desktop)
    const sess = await req('POST', '/api/scanner/sessions', { category: 'id_card', target: 'wizard' })
    assert.equal(sess.status, 201)
    assert.match(sess.data.token,/^[a-f0-9]{64}$/)
    assert.equal('pin' in sess.data,false)

    // 5. Le smartphone Android/iOS vérifie la session sans cookie admin (via jeton)
    const mobileInfo = await req('GET', '/api/scanner/pair/' + sess.data.token, undefined, false)
    assert.equal(mobileInfo.status, 200)
    assert.equal('pin' in mobileInfo.data,false)
    assert.equal('token' in mobileInfo.data,false)

    // 6. Le smartphone envoie une CNI (MRZ + image JPEG valide)
    const mrz = 'IDCIVCI0048291<0<<<<<<<<<<<<<<\n9208153F3208151CIV<<<<<<<<<<<6\nKOUASSI<<AYA<NADEGE<<<<<<<<<<<'
    const up = await req('POST', '/api/scanner/pair/' + sess.data.token + '/upload', {
      category: 'id_card',
      label: 'CNI Aya Kouassi',
      mrzText: mrz,
      rawText: mrz
    }, false)
    assert.equal(up.status, 200)
    assert.equal(up.data.extracted.fields.lastName, 'KOUASSI')
    assert.equal(up.data.extracted.fields.firstName, 'Aya Nadege')
    assert.equal(up.data.extracted.fields.birthDate, '1992-08-15')

    // 7. Une seconde tentative d'upload sur le même QR Code est refusée (usage unique, 409)
    const replayUp = await req('POST', '/api/scanner/pair/' + sess.data.token + '/upload', {
      category: 'id_card',
      mrzText: mrz,
      rawText: mrz
    }, false)
    assert.equal(replayUp.status, 409)

    // 8. Le PC Desktop récupère le scan reçu via polling
    const polled = await req('GET', '/api/scanner/sessions/' + sess.data.token)
    assert.equal(polled.status, 200)
    assert.equal(polled.data.status, 'received')
    assert.equal(polled.data.result.extracted.fields.idNumber, 'CI0048291')

    // 8. Historique & suppression
    const list = await req('GET', '/api/scanner/scans')
    assert.equal(list.status, 200)
    assert.ok(list.data.scans.length >= 1)

    const del = await req('DELETE', '/api/scanner/scans/' + up.data.scanId, {})
    assert.equal(del.status, 200)

    // 9. Tolérance aux slashs finaux sur /api/scanner/config/
    const cfgSlash = await req('GET', '/api/scanner/config/')
    assert.equal(cfgSlash.status, 200)
  } finally {
    app.close()
  }
})

test('createScannerSessionManager : persistance SQLite inter-requêtes', () => {
  const db = new DatabaseSync(':memory:')
  try {
    const m1 = createScannerSessionManager(db)
    const created = m1.createSession({ agencyId: 1, userId: 2, actor: 'Aminata', category: 'id_card' })
    const m2 = createScannerSessionManager(db)
    const resolved = m2.resolveSession(created.token)
    assert.ok(resolved)
    assert.equal(resolved.token, created.token)
    assert.equal(resolved.status, 'waiting')
    m2.completeSession(created.token, { scanId: 7, extracted: { fields: { lastName: 'KONE' } } })
    const m3 = createScannerSessionManager(db)
    const done = m3.resolveSession(created.token)
    assert.equal(done.status, 'received')
    assert.equal(done.result.scanId, 7)

    const sanitized = sanitizeScannerConfig({ aiModel: '../evil' })
    assert.equal(sanitized.aiModel, 'gemini-2.5-flash')
  } finally {
    db.close()
  }
})

const principal = {agencyId:1,userId:2,actor:'Aminata'}
for (const mode of ['mémoire','SQLite']) {
  test('Appairage '+mode+' · réservation unique, annulation privée et expiration stricte',t=>{
    const db = mode==='SQLite' ? new DatabaseSync(':memory:') : null
    t.after(()=>db?.close())
    t.mock.timers.enable({apis:['Date'],now:Date.UTC(2026,0,1)})
    const a=createScannerSessionManager(db)
    const b=db?createScannerSessionManager(db):a
    const {token}=a.createSession(principal)
    assert.match(token,/^[a-f0-9]{64}$/)
    const other=a.createSession(principal)
    assert.notEqual(token,other.token)
    if(db){
      const row=db.prepare('SELECT token FROM scanner_sessions_qr LIMIT 1').get()
      assert.notEqual(row.token,token)
      assert.notEqual(row.token,other.token)
      assert.equal(a.resolveSession(row.token),null)
    }
    for(const invalid of ['ABC123',token.slice(0,-1),token+' ',null,{},[token]]){
      assert.equal(a.resolveSession(invalid),null)
      assert.equal(b.completeSession(invalid,{scanId:3}),null)
      assert.equal(b.cancelSession(invalid,1,2),false)
    }
    assert.equal(a.cancelSession(token,2,2),false)
    assert.equal(a.cancelSession(token,1,3),false)
    assert.equal(b.cancelSession(other.token,1,2),true)
    assert.equal(a.resolveSession(other.token),null)
    assert.equal(a.completeSession(other.token,{scanId:2}),null)
    const claim=a.claimSession(token)
    assert.ok(claim)
    assert.equal(b.claimSession(token),null)
    assert.equal(b.completeSession(token,{scanId:3}),null)
    assert.equal(b.completeClaim(token,other.token,{scanId:3}),null)
    const pending=b.resolveSession(token)
    assert.equal('claimHash' in pending,false)
    pending.status='waiting'
    assert.equal(a.claimSession(token),null)
    const stored=a.completeClaim(token,claim,{scanId:4})
    assert.equal(stored.status,'received')
    stored.result.scanId=9
    assert.equal(b.completeClaim(token,claim,{scanId:8}),null)
    assert.equal(b.completeSession(token,{scanId:2}),null)
    assert.deepEqual(a.resolveSession(token).result,{scanId:4})
    assert.equal(a.cancelSession(token,1,2),true)
    assert.equal(b.resolveSession(token),null)
    const x=a.createSession({...principal,ttlMinutes:1})
    const y=a.createSession({...principal,ttlMinutes:3})
    t.mock.timers.tick(179999)
    const reservation=b.claimSession(y.token)
    assert.ok(reservation)
    assert.equal(b.resolveSession(x.token).status,'waiting')
    t.mock.timers.tick(1)
    assert.equal(b.completeClaim(y.token,reservation,{scanId:6}),null)
    assert.equal(b.claimSession(x.token),null)
    assert.equal(a.resolveSession(x.token),null)
    if(db)assert.equal(db.prepare('SELECT COUNT(*) AS n FROM scanner_sessions_qr').get().n,0)
  })
}

test('Migration SQLite · révoque les anciennes sessions par PIN et préserve les documents',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec(`CREATE TABLE scanner_sessions(token TEXT PRIMARY KEY,pin TEXT UNIQUE NOT NULL,expiresAt INTEGER);
    CREATE INDEX scanner_sessions_pin ON scanner_sessions(pin);
    CREATE INDEX scanner_sessions_exp ON scanner_sessions(expiresAt);
    CREATE TABLE scanner_scans(id INTEGER PRIMARY KEY,label TEXT);
    INSERT INTO scanner_scans VALUES(1,'CNI');`)
  const legacy='f'.repeat(40)
  db.prepare('INSERT INTO scanner_sessions VALUES(?,?,?)').run(legacy,'ABC123',Date.now()+60000)
  const manager=createScannerSessionManager(db)
  assert.equal(manager.resolveSession('ABC123'),null)
  assert.equal(manager.resolveSession(legacy),null)
  assert.equal(db.prepare('PRAGMA table_info(scanner_sessions)').all().length,0)
  assert.equal(db.prepare('PRAGMA table_info(scanner_sessions_qr)').all().some(r=>r.name==='pin'),false)
  const fresh=manager.createSession(principal)
  // Retour temporaire à la version historique, qui recrée sa table et ses index.
  db.exec(`CREATE TABLE IF NOT EXISTS scanner_sessions(token TEXT PRIMARY KEY,pin TEXT UNIQUE NOT NULL,expiresAt INTEGER);
    CREATE INDEX IF NOT EXISTS scanner_sessions_pin ON scanner_sessions(pin);
    CREATE INDEX IF NOT EXISTS scanner_sessions_exp ON scanner_sessions(expiresAt);`)
  assert.ok(createScannerSessionManager(db).resolveSession(fresh.token))
  assert.equal(db.prepare('PRAGMA table_info(scanner_sessions)').all().length,0)
  assert.equal(db.prepare('SELECT label FROM scanner_scans WHERE id=1').get().label,'CNI')
})

test('QR · migration SQLite sans claimHash et envoi unique après mise à niveau',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const first=createScannerSessionManager(db)
  const {token}=first.createSession(principal)
  db.exec(`ALTER TABLE scanner_sessions_qr RENAME TO scanner_sessions;
    DROP INDEX scanner_sessions_qr_exp;
    CREATE INDEX scanner_sessions_exp ON scanner_sessions(expiresAt);
    ALTER TABLE scanner_sessions DROP COLUMN claimHash;`)
  const upgraded=createScannerSessionManager(db)
  assert.equal(upgraded.resolveSession(token).status,'waiting')
  assert.equal(upgraded.completeSession(token,{scanId:6}).result.scanId,6)
  assert.equal(upgraded.completeSession(token,{scanId:7}),null)
})

test('QR · fusion après retour temporaire à une version QR intermédiaire',t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  const manager=createScannerSessionManager(db)
  const first=manager.createSession(principal)
  db.exec('CREATE TABLE scanner_sessions AS SELECT * FROM scanner_sessions_qr')
  assert.equal(manager.completeSession(first.token,{scanId:8}).result.scanId,8)
  const second=manager.createSession(principal)
  db.exec(`INSERT INTO scanner_sessions SELECT * FROM scanner_sessions_qr WHERE status='waiting';
    DELETE FROM scanner_sessions_qr WHERE status='waiting'`)
  const upgraded=createScannerSessionManager(db)
  assert.equal(upgraded.completeSession(first.token,{scanId:9}),null)
  assert.equal(upgraded.resolveSession(first.token).result.scanId,8)
  assert.equal(upgraded.resolveSession(second.token).status,'waiting')
  assert.equal(db.prepare('PRAGMA table_info(scanner_sessions)').all().length,0)
})
