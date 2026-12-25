/* ==========================================================================
   LOGIS PRO AFRICA V3.0 — LOGIS Cloud : Cache Offline IndexedDB & Outbox Sync
   - Stockage local IndexedDB (logis_pro_offline_v1 : stores snapshots & outbox)
   - Repli automatique en mémoire si IndexedDB est indisponible
   - File d'attente hors-ligne (Outbox) avec blocage strict Mobile Money offline
   - Synchronisation séquentielle idempotente au retour réseau (online)
   - Centre de synchronisation & mode hors-ligne (window.renderSyncCenter)
   ========================================================================== */
;(() => {
  // Chargé avant l’application, ce module garde sa propre règle d’accord.
  const accord = (n, words) => n + ' ' + words.replace(/\(s\)/g, n > 1 ? 's' : '')
  const DB_NAME = 'logis_pro_offline_v1'
  const DB_VERSION = 1
  const STORE_SNAPSHOTS = 'snapshots'
  const STORE_OUTBOX = 'outbox'
  const SESSION_KEY = 'logis_offline_session_v1'
  const CURRENT_ACCOUNT = 'logis_active_account_v1'

  function currentUser() {
    return typeof sessionUser !== 'undefined' ? sessionUser : null
  }

  function samePermissions(snapshot, user) {
    return snapshot.role === user?.role &&
      JSON.stringify(snapshot.restrictions || []) === JSON.stringify(user?.restrictions || [])
  }

  function scope(user = currentUser()) {
    // Ne jamais attribuer une opération ancienne sans propriétaire à l’utilisateur suivant.
    const base = window.LOGIS_API_BASE || (typeof localStorage !== 'undefined' && localStorage.getItem('logis_api_base')) || ''
    return JSON.stringify([base.replace(/\/+$/, ''), user?.agencyId, user?.id, user?.login])
  }

  // Une autre fenêtre peut avoir choisi un compte différent pendant une lecture IndexedDB.
  function stillActive(owner) {
    if(owner!==scope())return false
    try{
      const saved=JSON.parse(sessionStorage.getItem(SESSION_KEY))
      if(!saved)return !localStorage.getItem(CURRENT_ACCOUNT)||localStorage.getItem(CURRENT_ACCOUNT)===owner
      return saved.scope===owner && saved.expiresAt>Date.now() && localStorage.getItem(CURRENT_ACCOUNT)===owner
    }catch{return typeof sessionStorage==='undefined'}
  }

  function writable(db,name){
    // Demander la persistance disque avant de confirmer une opération terrain.
    try{return db.transaction(name,'readwrite',{durability:'strict'})}
    catch{return db.transaction(name,'readwrite')}
  }

  function forgetSession() {
    try {
      const owner=currentUser()?scope():JSON.parse(sessionStorage.getItem(SESSION_KEY))?.scope
      sessionStorage.removeItem(SESSION_KEY)
      if(localStorage.getItem(CURRENT_ACCOUNT)===owner)localStorage.removeItem(CURRENT_ACCOUNT)
    } catch {}
  }

  function rememberSession(user, expiresAt) {
    try {
      sessionStorage.removeItem(SESSION_KEY)
      localStorage.setItem(CURRENT_ACCOUNT, scope(user))
      if (!user?.active || user.mustChangePassword || !(expiresAt > Date.now())) return
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ user, expiresAt, scope: scope(user) }))
    } catch {}
  }

  async function resumeSession() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY))
      if (!saved?.user?.active || saved.user.mustChangePassword || !(saved.expiresAt > Date.now()) ||
          saved.scope !== scope(saved.user) || localStorage.getItem(CURRENT_ACCOUNT) !== saved.scope) return null
      const cached = await readSnapshot(saved.scope)
      if(sessionStorage.getItem(SESSION_KEY)!==JSON.stringify(saved)||localStorage.getItem(CURRENT_ACCOUNT)!==saved.scope||
        saved.scope!==scope(saved.user)||saved.expiresAt<=Date.now())return null
      if (!cached.state || !samePermissions(cached,saved.user)) return null
      return { user: saved.user, expiresAt: saved.expiresAt, state: cached.state }
    } catch { return null }
  }

  // Ajout d'icônes SVG complémentaires si absentes
  if (typeof paths !== 'undefined') {
    if (!paths.cloud) {
      paths.cloud = '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>'
    }
    if (!paths.wifi) {
      paths.wifi = '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.859a10 10 0 0 1 14 0"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/>'
    }
  }

  // =========================================================================
  // 1. Couche IndexedDB + Repli mémoire gracieux
  // =========================================================================
  let dbPromise = null
  let idbUnavailable = false
  let syncing = false
  let outboxFilter = 'all'
  let retryTimer = null
  let retryDelay = 3000

  // Stockage de secours si IndexedDB est indisponible (ex: navigation privée stricte)
  const memoryStore = {
    snapshot: null,
    outbox: [],
    nextId: 1
  }

  function hasIndexedDB() {
    if (idbUnavailable) return false
    try {
      return typeof indexedDB !== 'undefined' && indexedDB !== null
    } catch {
      return false
    }
  }

  function openDB() {
    if (!hasIndexedDB()) return Promise.resolve(null)
    if (dbPromise) return dbPromise
    dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION)
        req.onupgradeneeded = event => {
          const db = event.target.result
          if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
            db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'key' })
          }
          if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
            const store = db.createObjectStore(STORE_OUTBOX, { keyPath: 'id', autoIncrement: true })
            store.createIndex('status', 'status', { unique: false })
            store.createIndex('createdAt', 'createdAt', { unique: false })
          }
        }
        req.onsuccess = () => {
          const db = req.result
          reachable = true
          db.onclose = () => dropDB(db)
          // Suppression demandée (effacement de l’appareil) : ne pas réécrire ensuite une opération en cours.
          db.onversionchange = () => { retired.add(db); db.close(); dropDB(db) }
          current = db
          resolve(db)
        }
        req.onerror = () => {
          dbPromise = null
          // Base déjà utilisée sur cet appareil : signaler la panne, sans présenter une file vide.
          if (reachable) return reject(req.error || Error('Base locale momentanément indisponible.'))
          idbUnavailable = true
          resolve(null)
        }
        req.onblocked = () => {
          idbUnavailable = true
          dbPromise = null
          resolve(null)
        }
      } catch {
        idbUnavailable = true
        dbPromise = null
        resolve(null)
      }
    })
    return dbPromise
  }

  // Le navigateur ferme parfois la base de lui-même : veille du téléphone, manque de place, nettoyage.
  // La connexion est alors abandonnée, avec la clé lue dans cette base.
  let current = null
  let reachable = false
  const retired = new WeakSet()
  function dropDB(db) {
    if (current !== db) return
    current = null
    dbPromise = null
    secret = null
  }
  // Exécute une opération locale, et la reprend sur une nouvelle connexion si l’ancienne était fermée.
  // Rien n’a été écrit dans ce cas : chaque opération contient une seule transaction d’écriture.
  async function withDB(work) {
    for (let turn = 0; ; turn++) {
      const db = await openDB()
      try { return await work(db) }
      catch (err) {
        if (!db || turn >= 2 || retired.has(db) || !['InvalidStateError', 'AbortError'].includes(err?.name)) throw err
        dropDB(db)
      }
    }
  }

  function idbRequest(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error || new Error('Erreur IndexedDB'))
    })
  }

  // Une requête peut réussir alors que la transaction est ensuite annulée (quota).
  function committed(tx, request) {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error || new Error('Écriture locale annulée'))
    })
  }

  // Chiffrement des copies locales · AES-GCM 256 bits. La clé est créée sur l’appareil, reste dans cette base et ne peut pas en être extraite.
  // Elle protège les fichiers copiés du disque, pas un appareil laissé ouvert avec la session active.
  const KEY_ID = 'cle:v1'
  const utf8 = text => new TextEncoder().encode(text)
  let secret = null
  function deviceKey() {
    if (typeof crypto === 'undefined' || !crypto.subtle) return Promise.resolve(null)
    return secret ??= withDB(async db => {
      if (!db) return null
      const read = async () => (await idbRequest(db.transaction(STORE_SNAPSHOTS).objectStore(STORE_SNAPSHOTS).get(KEY_ID)))?.secret
      const known = await read()
      if (known) return known
      const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
      const tx = writable(db, STORE_SNAPSHOTS)
      // Deux onglets ouverts ensemble : « add » refuse la seconde clé, la première sert aux deux.
      try { await committed(tx, tx.objectStore(STORE_SNAPSHOTS).add({ key: KEY_ID, secret: fresh })); return fresh }
      catch (err) { const other = await read(); if (other) return other; throw err }
    }).catch(() => { secret = null; return null })
  }
  // Sans chiffrement disponible, la valeur est rendue telle quelle : la saisie passe avant tout.
  async function seal(slot, value) {
    const key = await deviceKey()
    if (!key) return { value }
    const iv = crypto.getRandomValues(new Uint8Array(12))
    return { iv, box: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8(slot) }, key, utf8(JSON.stringify(value)))) }
  }
  async function unseal(slot, sealed) {
    if (!sealed?.box) return sealed?.value
    const key = await deviceKey()
    if (!key) throw Error('Copie locale illisible sur cet appareil.')
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.iv, additionalData: utf8(slot) }, key, sealed.box)))
  }
  // Même protection pour une valeur rangée en texte.
  const TEXT = 'scelle:1:'
  const pack = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s) }
  const unpack = text => Uint8Array.from(atob(text), c => c.charCodeAt(0))
  async function sealText(slot, value) {
    const s = await seal(slot, value)
    return s.box ? TEXT + pack(s.iv) + ':' + pack(s.box) : JSON.stringify(value)
  }
  async function openText(slot, text) {
    if (!text?.startsWith(TEXT)) return JSON.parse(text || 'null')
    const [iv, box] = text.slice(TEXT.length).split(':').map(unpack)
    return unseal(slot, { iv, box })
  }
  // Fiches de la base : seuls restent lisibles les champs utiles au tri et à la reprise.
  const CLEAR = ['id', 'key', 'scope', 'kind', 'status', 'createdAt', 'localRevision', 'savedAt']
  async function lock(record) {
    const open = Object.fromEntries(CLEAR.filter(k => record[k] !== undefined).map(k => [k, record[k]]))
    const s = await seal(record.key || record.scope, Object.fromEntries(Object.entries(record).filter(([k]) => !CLEAR.includes(k))))
    return s.box ? { ...open, sealed: s } : record
  }
  async function unlock(record) {
    if (!record?.sealed) return record
    const { sealed, ...open } = record
    return { ...await unseal(record.key || record.scope, sealed), ...open }
  }

  function safeClone(obj) {
    try {
      return JSON.parse(JSON.stringify(obj))
    } catch {
      return obj
    }
  }

  function generateIdempotencyKey() {
    try {
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        return 'lp-off-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join('')
      }
    } catch {}
    return 'lp-off-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
  }

  function isOnline() {
    try {
      return typeof navigator === 'undefined' ? true : navigator.onLine !== false
    } catch {
      return true
    }
  }

  function notify(msg, type = 'success') {
    if (typeof toast === 'function') toast(msg, type)
  }

  function fmtDateTime(iso) {
    if (!iso) return '—'
    try {
      const d = new Date(iso)
      if (Number.isNaN(d.getTime())) return String(iso)
      return d.toLocaleString('fr-FR', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    } catch {
      return String(iso)
    }
  }

  // =========================================================================
  // 2. Règles métier hors-ligne (Mobile Money bloqué, Provisoire marqué)
  // =========================================================================
  const MOBILE_MONEY_PATTERNS = [
    'wave',
    'orange money',
    'mtn money',
    'moov money',
    'paystack',
    'mobile money',
    'momo',
    'flooz',
    'tmoney',
    'cinetpay'
  ]

  function normalizeText(v) {
    return String(v || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
  }

  function isMobileMoneyOperation(kind, data, label) {
    const candidates = [
      data && data.method,
      data && data.channel,
      data && data.provider,
      data && data.paymentMethod,
      kind === 'payments' ? label : ''
    ]
    return candidates.some(val => {
      const norm = normalizeText(val)
      return norm && MOBILE_MONEY_PATTERNS.some(p => norm.includes(p))
    })
  }

  function markProvisionalData(kind, rawData, preservePayload = false) {
    const data = safeClone(rawData || {})
    // La clé est liée au contenu exact de la première tentative côté serveur.
    if (preservePayload) return data
    if (kind === 'payments') {
      const baseRef = String(data.reference || '').trim()
      const tag = 'PROVISOIRE'
      if (!baseRef.toUpperCase().includes(tag)) {
        const suffix = baseRef ? '-' + baseRef : '-' + (typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10))
        data.reference = (tag + suffix).slice(0, 80)
      }
      if (!data.method) data.method = 'Espèces'
    } else if (kind === 'tickets') {
      const note = String(data.notes || '').trim()
      if (!note.includes('[Provisoire')) {
        data.notes = (note ? note + '\n' : '') + '[Provisoire hors-ligne]'
      }
      if (!data.status) data.status = 'Ouvert'
    } else if (typeof data === 'object' && data !== null) {
      if (typeof data.notes === 'string' && !data.notes.includes('[Provisoire')) {
        data.notes = (data.notes ? data.notes + '\n' : '') + '[Provisoire hors-ligne]'
      }
    }
    return data
  }

  // =========================================================================
  // 3. API Cache Snapshot & Outbox
  // =========================================================================
  async function cacheState(stateObj) {
    const target = stateObj || (typeof state !== 'undefined' ? state : null)
    if (!target || typeof target !== 'object') {
      throw new Error('Aucun état applicatif disponible à mettre en cache.')
    }
    if(target.documentSettings?.agencyId!=null && target.documentSettings.agencyId!==currentUser()?.agencyId)
      throw Error('Copie d’une autre agence refusée.')
    const savedAt = new Date().toISOString()
    const record = {
      key: scope(),
      role: currentUser()?.role,
      restrictions: currentUser()?.restrictions || [],
      state: safeClone(target),
      savedAt,
      agencyName: target.agency?.[0]?.name || '',
      userId: typeof sessionUser !== 'undefined' && sessionUser ? sessionUser.id : null
    }

    return withDB(async db => {
      if (!db) {
        memoryStore.snapshot = record
        return { savedAt, storage: 'memory' }
      }
      const locked = await lock(record)
      const tx = writable(db,STORE_SNAPSHOTS)
      await committed(tx, tx.objectStore(STORE_SNAPSHOTS).put(locked))
      return { savedAt, storage: 'indexeddb' }
    })
  }

  async function readSnapshot(key) {
    const rec = await withDB(async db => db
      ? unlock(await idbRequest(db.transaction(STORE_SNAPSHOTS).objectStore(STORE_SNAPSHOTS).get(key))).catch(()=>null)
      : memoryStore.snapshot)
    if (!rec || rec.key !== key) return { state: null, savedAt: null }
    return { state: safeClone(rec.state), savedAt: rec.savedAt, role: rec.role, restrictions: rec.restrictions }
  }

  async function loadCachedState() {
    const owner=scope()
    const cached = await readSnapshot(owner)
    if (!stillActive(owner)||!samePermissions(cached,currentUser())) return { state: null, savedAt: null }
    return cached
  }

  // Les droits de modification d'une fiche ne donnent pas nécessairement accès
  // aux pièces jointes. Conserver l'opération intacte jusqu'au retour des droits.
  function permitted(kind, data) {
    if (typeof canWrite === 'function' && !canWrite(kind)) return false
    const denied = currentUser()?.restrictions || []
    if (kind === 'caseFiles' && denied.length) return false
    if (denied.includes('scanner') && ['idFrontImage','idBackImage','attachments']
      .some(field => Object.hasOwn(data || {}, field))) return false
    return true
  }

  // Une fiche illisible reste en place et n’est jamais effacée d’office.
  let unreadable = 0
  async function openRows(rows) {
    const list = await Promise.all(rows.map(r=>unlock(r).catch(()=>null)))
    const lost = list.filter(r=>!r).length
    if(lost && lost!==unreadable)notify(lost+' saisie'+(lost>1?'s':'')+' de cet appareil illisible'+(lost>1?'s':'')+'. Prévenez l’administrateur.','error')
    unreadable = lost
    return list.filter(Boolean)
  }
  async function listOutbox() {
    const owner=scope()
    const rows = await withDB(async db => db
      ? openRows((await idbRequest(db.transaction(STORE_OUTBOX).objectStore(STORE_OUTBOX).getAll())).filter(item=>item.scope===owner))
      : memoryStore.outbox)
    if(!stillActive(owner))return []
    return rows.filter(item => item.scope === owner && permitted(item.kind,item.data)).map(safeClone).sort((a, b) => b.id - a.id)
  }

  // La recherche et l'ajout doivent partager la transaction. Un autre onglet
  // peut avoir inscrit la même clé entre la saisie et l'ouverture de la base.
  function prepareWrite(item, rows) {
    if (!stillActive(item.scope)) throw Error('Session modifiée.')
    if (!permitted(item.kind,item.data)) throw Error('Droits insuffisants.')
    if(item.id!=null){
      const current=rows.find(x=>x.id===item.id && x.scope===item.scope)
      if(!current || (current.localRevision||0)!==(item.localRevision||0))
        throw Error('Opération modifiée dans un autre onglet. Actualisez le journal.')
      return null
    }
    const matches=rows.filter(x=>x.scope===item.scope && x.kind===item.kind)
    const previous=item.idempotencyKey && matches.find(x=>x.idempotencyKey===item.idempotencyKey)
    if(previous){
      if(JSON.stringify(previous.data)!==JSON.stringify(item.data)||(previous.recordId||null)!==item.recordId)
        throw Error('Cette clé de reprise correspond déjà à une autre opération.')
      return previous
    }
    if(item.kind==='leases'){
      const {tenantId,propertyId,start,end}=item.data
      if(matches.some(({status,data:l})=>['pending','error'].includes(status)&&
        (l.tenantId===tenantId||l.propertyId===propertyId)&&l.start<=end&&l.end>=start))
        throw Error('Un bail en attente couvre déjà cette période pour le locataire ou le bien. Vérifiez la synchronisation.')
    }
    if(item.status==='intent')return matches.find(x=>x.status==='intent'&&x.recordId===item.recordId&&
      JSON.stringify(x.data)===JSON.stringify(item.data))
    if(matches.some(x=>['pending','error'].includes(x.status)&&
      (item.recordId && item.recordId===x.recordId ||
        item.kind==='inspections'&&x.data.leaseId===item.data.leaseId&&x.data.type===item.data.type)))
      throw Error('Une version attend déjà dans le centre de synchronisation.')
    return null
  }

  const putOutboxItem = item => withDB(db => putRow(db,item))
  async function putRow(db,item) {
    const next={...item,localRevision:(item.localRevision||0)+1}
    if (!db) {
      if(typeof document!=='undefined')throw Error('Stockage persistant indisponible.')
      const previous=prepareWrite(item,memoryStore.outbox)
      if(previous)return safeClone(previous)
      if(next.id==null)next.id=memoryStore.nextId++
      const idx=memoryStore.outbox.findIndex(x=>x.id===next.id)
      if(idx>=0)memoryStore.outbox[idx]=safeClone(next)
      else memoryStore.outbox.push(safeClone(next))
      return next
    }
    // Le déchiffrement ne peut pas se faire dans une transaction. La file est donc lue avant, puis comparée
    // au moment d’écrire : si un autre onglet l’a changée entre-temps, tout le contrôle recommence.
    const sign=rows=>JSON.stringify(rows.map(r=>[r.id,r.localRevision||0]))
    for(let turn=0;turn<8;turn++){
      const before=await idbRequest(((s)=>item.id==null?s.getAll():s.getAll(item.id))(db.transaction(STORE_OUTBOX).objectStore(STORE_OUTBOX)))
      const previous=prepareWrite(item,await openRows(before.filter(r=>r.scope===item.scope)))
      if(previous)return previous
      const locked=await lock(next),seen=sign(before)
      if(!stillActive(item.scope))throw Error('Session modifiée.')
      const id=await new Promise((resolve,reject)=>{
        const tx=writable(db,STORE_OUTBOX)
        const store=tx.objectStore(STORE_OUTBOX)
        const read=item.id==null?store.getAll():store.getAll(item.id)
        let write
        read.onsuccess=()=>{if(sign(read.result)===seen)write=store.put(locked)}
        tx.onabort=()=>reject(tx.error||Error('Écriture locale annulée.'))
        tx.oncomplete=()=>resolve(write?.result??null)
      })
      if(id!==null)return {...next,id}
    }
    throw Error('File d’attente occupée. Réessayez.')
  }

  function deleteOutboxItem(id, revision) {
    const owner = scope()
    return withDB(db => deleteRow(db,Number(id),revision,owner))
  }
  async function deleteRow(db, numId, revision, owner) {
    // Un envoi peut déjà avoir été accepté sans que la réponse soit arrivée.
    // Garder sa clé de reprise et obliger à arbitrer les conflits.
    const removable = item => item && item.scope === owner && stillActive(owner) &&
      permitted(item.kind,item.data) && !item.conflict &&
      ['intent','synced','error'].includes(item.status) &&
      (revision === undefined || (item.localRevision || 0) === revision)
    if (!db) {
      const index = memoryStore.outbox.findIndex(x => x.id === numId && removable(x))
      if (index < 0) return false
      memoryStore.outbox.splice(index,1)
      return true
    }
    // Le contenu est contrôlé avant ; la transaction vérifie que la version n’a pas changé.
    const known = await idbRequest(db.transaction(STORE_OUTBOX).objectStore(STORE_OUTBOX).get(numId))
    if (!known || known.scope !== owner) return false
    const [plain] = await openRows([known])
    if (!removable(plain)) return false
    const tx = writable(db,STORE_OUTBOX)
    const store = tx.objectStore(STORE_OUTBOX)
    const read = store.get(numId)
    let removed = false
    const done = committed(tx, read)
    read.onsuccess = () => {
      if (read.result && (read.result.localRevision || 0) === (known.localRevision || 0) && stillActive(owner)) {
        store.delete(numId)
        removed = true
      }
    }
    await done
    return removed
  }

  // Brouillon indépendant de la file à transmettre. L’identité est figée à l’ouverture.
  function inspectionDraft(leaseId,type) {
    const user=currentUser()
    const owner=scope()
    const key='inspection:'+JSON.stringify([owner,leaseId,type])
    const allowed=()=>user && stillActive(owner) && (typeof canWrite!=='function'||canWrite('inspections'))
    return {
      async load() {
        if(!allowed())return null
        const record=await withDB(async db=>db ? unlock(await idbRequest(db.transaction(STORE_SNAPSHOTS).objectStore(STORE_SNAPSHOTS).get(key)))
          : JSON.parse(localStorage.getItem(key)))
        return allowed() && record && samePermissions(record,currentUser()) ? record.draft : null
      },
      async store(draft) {
        if(!allowed())throw Error('Session du constat terminée.')
        const record={key,role:user.role,restrictions:user.restrictions||[],draft:safeClone(draft)}
        await withDB(async db=>{
          if(!allowed())throw Error('Session du constat terminée.')
          if(!db)return draft ? localStorage.setItem(key,JSON.stringify(record)) : localStorage.removeItem(key)
          const locked=draft&&await lock(record)
          if(!allowed())throw Error('Session du constat terminée.')
          const tx=writable(db,STORE_SNAPSHOTS)
          const store=tx.objectStore(STORE_SNAPSHOTS)
          await committed(tx,draft ? store.put(locked) : store.delete(key))
        })
      }
    }
  }

  async function listInspectionDrafts() {
    const owner=scope()
    const keys=await withDB(db=>db ? idbRequest(db.transaction(STORE_SNAPSHOTS).objectStore(STORE_SNAPSHOTS).getAllKeys()) : Object.keys(localStorage))
    if(!stillActive(owner)||!currentUser()||!canWrite('inspections'))return []
    const drafts=[]
    for(const key of keys){
      if(typeof key!=='string'||!key.startsWith('inspection:'))continue
      try{
        const [account,leaseId,type]=JSON.parse(key.slice('inspection:'.length))
        if(owner===account && Number.isSafeInteger(leaseId) && ['Entrée','Sortie'].includes(type))drafts.push({leaseId,type})
      }catch{}
    }
    return drafts
  }

  function restricted(kind,data) {
    return (kind==='lots' && data?.status!=='Disponible') || (kind==='inspections' && data?.status!=='Brouillon') ||
      (kind==='caseFiles' && data?.stage!=='draft')
  }

  async function saleIntent(data,id) {
    const owner=scope()
    if(data?.status!=='Vendu')throw Error('Intention de vente attendue.')
    if(!currentUser() || (typeof canWrite==='function'&&!canWrite('lots')))throw Error('Droits insuffisants.')
    if(typeof document!=='undefined' && !(await openDB()))throw Error('Stockage persistant indisponible.')
    if(!stillActive(owner))throw Error('Session modifiée.')
    const existing=(await listOutbox()).find(row=>row.status==='intent' && row.recordId===(id||null) &&
      row.data.developmentId===data.developmentId && row.data.number===data.number && row.data.clientId===data.clientId &&
      row.data.blockCode===data.blockCode && row.data.price===data.price)
    if(existing){
      notify('Intention de vente déjà conservée sur cet appareil.')
      return existing
    }
    if(!stillActive(owner))throw Error('Session modifiée.')
    const item=await putOutboxItem({scope:owner,createdAt:new Date().toISOString(),kind:'lots',method:'LOCAL',
      recordId:id||null,status:'intent',data:{...safeClone(data),status:'Intention'},
      label:'Intention de vente · lot '+data.number+' · aucune transmission automatique'})
    notify('Intention locale enregistrée. Vérifiez en ligne si la vente a déjà été enregistrée avant toute décision.')
    refreshSyncCenterIfOpen()
    return item
  }

  // En cas de réponse perdue, le POST rejoué garde sa clé. Un PUT garde sa révision.
  const storageConflict=err=>err?.status===409&&/Modification simultanée|État indisponible/i.test(err.message)

  async function submitField(kind,data,id,label) {
    if(typeof canWrite==='function'&&!canWrite(kind))throw Error('Droits insuffisants.')
    if(!['visits','inspections'].includes(kind)||restricted(kind,data))throw Error('Validation en ligne obligatoire.')
    const owner=scope()
    const token=generateIdempotencyKey()
    if((await listOutbox()).some(item=>item.kind===kind && ['pending','error'].includes(item.status) &&
      (id && item.recordId===id || kind==='inspections' && item.data.leaseId===data.leaseId && item.data.type===data.type)))
      throw Error('Une version attend déjà dans le centre de synchronisation.')
    if(!stillActive(owner))throw Error('Session modifiée.')
    if(isOnline()){
      try{return await save(kind,data,id,token)}
      catch(err){
        if(owner!==scope() || (!err.network && ![408,429,500,502,503,504].includes(err.status) && !storageConflict(err) && !(id && err.status===409)))throw err
        if(id && err.status===409 && !storageConflict(err)){
          await enqueue(kind,data,label,token,id,err)
          return null
        }
      }
    }
    await enqueue(kind,data,label,token,id)
    return null
  }

  async function enqueue(kind, data, label, idempotencyKey = null, recordId = null, conflict = null) {
    const owner=scope()
    if(typeof document!=='undefined'&&!currentUser())throw Error('Connexion requise.')
    if(restricted(kind,data))throw Error('Validation en ligne obligatoire.')
    if(recordId && (!['visits','inspections'].includes(kind)||!Number.isSafeInteger(data.revision)))throw Error('Révision requise.')
    if (!kind || typeof kind !== 'string') {
      throw new Error('Type de ressource (kind) requis pour la file hors-ligne.')
    }
    if (!permitted(kind,data)) throw new Error('Droits insuffisants pour cette opération.')
    if (isMobileMoneyOperation(kind, data, label)) {
      const msg = 'Paiement Mobile Money suspendu : enregistrez uniquement un règlement autorisé.'
      notify(msg, 'error')
      throw new Error(msg)
    }

    if (typeof document !== 'undefined' && !(await openDB())) {
      throw new Error('Stockage persistant indisponible. Réessayez en ligne avant de valider cette opération.')
    }
    if(!stillActive(owner))throw Error('Session modifiée.')
    const preparedData = markProvisionalData(kind, data, Boolean(idempotencyKey))
    const cleanLabel = String(label || (kind === 'payments' ? 'Encaissement espèces' : kind === 'tickets' ? 'Ticket de maintenance' : kind)).trim()
    const provisionalLabel = cleanLabel.includes('Provisoire') ? cleanLabel : `${cleanLabel} (Provisoire)`

    const item = {
      scope: scope(),
      createdAt: new Date().toISOString(),
      kind,
      recordId,
      method: recordId?'PUT':'POST',
      data: preparedData,
      label: provisionalLabel,
      provisional: true,
      tag: 'Provisoire',
      idempotencyKey: idempotencyKey || generateIdempotencyKey(),
      status: conflict?'error':'pending',
      conflict: Boolean(conflict),
      error: conflict?.message || null
    }

    const saved = await putOutboxItem(item)
    if (!stillActive(owner)) throw Error('Session modifiée.')
    if (isOnline()) scheduleSync()
    if(conflict)notify('Modification concurrente. Comparez les deux versions dans le centre de synchronisation.', 'error')
    else notify(`Opération mise en file hors-ligne : ${provisionalLabel}`)
    refreshSyncCenterIfOpen()
    return saved
  }

  // Un PUT validé juste avant une coupure ne doit pas devenir un faux
  // conflit. La révision suivante et tous les champs doivent correspondre.
  function matchesRevision(item,remote){
    if(remote?.id!==item.recordId || remote.revision!==item.data.revision+1)return false
    const fields=item.kind==='visits'
      ? ['propertyId','clientId','leaseId','date','time','duration','type','status','agent','notes']
      : ['leaseId','type','date','agent','notes','water','electricity','keys','status','items']
    const normalize=v=>typeof v==='string'?v.trim()||null:v??null
    function same(a,b){
      if(Array.isArray(a))return Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>same(v,b[i]))
      if(a&&typeof a==='object'&&b&&typeof b==='object'){
        return [...new Set([...Object.keys(a),...Object.keys(b)])].every(k=>same(a[k],b[k]))
      }
      return normalize(a)===normalize(b)
    }
    return fields.every(k=>same(item.data[k],remote[k]))
  }

  async function transmit(item){
    try {
      const result=await save(item.kind,item.data,item.recordId||null,item.idempotencyKey)
      if(!Number.isSafeInteger(result?.id)||result.id<=0||(item.recordId&&result.id!==item.recordId))
        throw Error('Confirmation du serveur manquante.')
      return result
    } catch(err){
      if(!item.recordId||err.status!==409||!/^Cette fiche a changé/.test(err.message)||typeof api!=='function'||
         !['visits','inspections'].includes(item.kind)||!stillActive(item.scope))throw err
      const remote=await api(item.kind+'/'+item.recordId,{cache:'no-store'})
      if(!stillActive(item.scope)||!matchesRevision(item,remote))throw err
      return remote
    }
  }

  // Reprendre aussi les changements des autres postes même si la file
  // locale est vide. Ne pas écraser une écriture ou un changement de compte.
  let pullPending=false
  async function pullState(owner){
    if(!stillActive(owner)||!isOnline()||typeof api!=='function'||typeof state==='undefined'||!state||
       typeof onPlatform==='function'&&onPlatform()||typeof writing!=='undefined'&&writing)return
    const before=state,user=currentUser()
    const epoch=typeof mutationEpoch==='undefined'?0:mutationEpoch
    const changedWhileReading=()=>!stillActive(owner)||currentUser()!==user||before!==state||
      typeof writing!=='undefined'&&writing||typeof mutationEpoch!=='undefined'&&epoch!==mutationEpoch
    const next=await api('state?photos=0',{cache:'no-store',signal:window.AbortSignal?.timeout?.(15000)})
    if(changedWhileReading())return
    if(!Array.isArray(next?.agency)||!next.agency.length||!Array.isArray(next.contacts)||
       next.documentSettings?.agencyId!=null&&next.documentSettings.agencyId!==user?.agencyId)
      throw Error('Copie distante incomplète ou agence différente.')
    const changed=JSON.stringify(next)!==JSON.stringify(before)
    await cacheState(next)
    if(changedWhileReading())return
    pullPending=false
    if(!changed)return
    state=next
    if(typeof refreshView==='function')refreshView()
  }

  async function syncOutbox(options = {}) {
    const silentIfEmpty = Boolean(options.silentIfEmpty)
    if(options.pull)pullPending=true
    if (syncing) {
      if (!silentIfEmpty) notify('Synchronisation déjà en cours…')
      return { synced: 0, errors: 0, busy: true }
    }
    if (!isOnline()) {
      if (!silentIfEmpty) notify('Hors connexion : la synchronisation reprendra dès le retour du réseau.', 'error')
      return { synced: 0, errors: 0, offline: true }
    }
    if (typeof save !== 'function') {
      const msg = 'Fonction save() indisponible pour la synchronisation.'
      if (!silentIfEmpty) notify(msg, 'error')
      return { synced: 0, errors: 0, unavailable: true }
    }

    syncing = true
    try {
      const owner=scope()
      const run=()=>stillActive(owner)?flushPending(silentIfEmpty):{synced:0,errors:0,total:0}
      // Sérialiser les onglets. Le serveur conserve également la clé en cas de coupure.
      const result=await (typeof navigator!=='undefined'&&navigator.locks?.request
        ? navigator.locks.request('logis-outbox:'+owner,run) : run())
      // Sur les clients distants app.js gère déjà le sondage par révision.
      const polled=typeof pollMode!=='undefined'&&pollMode||window.LOGIS_API_BASE||
        typeof localStorage!=='undefined'&&localStorage.getItem('logis_api_base')
      if(polled&&!options.pull)pullPending=false
      else if(result.synced)pullPending=true
      if(pullPending && !result.errors) {
        try{await pullState(owner)}
        catch(err){
          if(!err.network&&stillActive(owner))notify('Actualisation différée. '+err.message,'error')
        }
      }
      return result
    } finally {
      syncing = false
      refreshSyncCenterIfOpen()
    }
  }

  async function flushPending(silentIfEmpty) {
    const all = await listOutbox()
    const pending = all
      .filter(item => item.status === 'pending')
      .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || (a.id - b.id))

    if (!pending.length) {
      if (!silentIfEmpty) notify('Aucune opération en attente dans l’Outbox.')
      return { synced: 0, errors: 0, total: 0 }
    }

    clearTimeout(retryTimer)
    retryTimer = null
    refreshSyncCenterIfOpen()
    let syncedCount = 0
    let errorCount = 0
    let latestSyncedPayment = null
    let retryableFailure = false

    for (const item of pending) {
      if (!isOnline() || !stillActive(item.scope)) break
      if(!permitted(item.kind,item.data))continue
      try {
        if(restricted(item.kind,item.data)||item.method==='LOCAL')throw Object.assign(Error('Validation en ligne obligatoire.'),{status:403})
        const saved = await transmit(item)
        if(!stillActive(item.scope))break
        if (item.kind === 'payments' && (!saved?.receipt || !saved.id)) {
          throw new Error('Confirmation du reçu manquante.')
        }
        item.status = 'synced'
        item.error = null
        item.syncedAt = new Date().toISOString()
        await putOutboxItem(item)
        syncedCount++
        if(!stillActive(item.scope))break
        if (item.kind === 'payments' && saved?.receipt) {
          notify(`Paiement synchronisé · reçu ${saved.receipt}`)
          latestSyncedPayment = saved
        }
      } catch (err) {
        if(!stillActive(item.scope))break
        const retryable = Boolean(item.idempotencyKey) &&
          (!Number.isInteger(err?.status) || [401, 408, 429].includes(err.status) || err.status >= 500 ||
             storageConflict(err))
        item.conflict=Boolean(!retryable && item.recordId && err.status===409 && ['visits','inspections'].includes(item.kind))
        item.status = retryable ? 'pending' : 'error'
        item.firstFailureAt ||= new Date().toISOString()
        item.error = err?.message || 'Erreur lors de la synchronisation'
        item.lastAttemptAt = new Date().toISOString()
        await putOutboxItem(item)
        errorCount++
        if (retryable) {
          retryableFailure = true
          break
        }
      }
    }

    if (retryableFailure) {
      const delay = retryDelay
      retryDelay = Math.min(retryDelay * 2, 300000)
      retryTimer = setTimeout(() => {
        retryTimer = null
        if (isOnline()) {
          syncOutbox({ silentIfEmpty: true }).catch(err => {
            notify('Nouvelle tentative de synchronisation impossible : ' + err.message, 'error')
          })
        }
      }, delay)
      notify('Connexion instable : nouvel essai automatique de synchronisation programmé.', 'error')
    } else if (errorCount === 0) {
      retryDelay = 3000
    }

    if (!stillActive(pending[0].scope))return {synced:syncedCount, errors:errorCount, total:pending.length}
    if (latestSyncedPayment && typeof showReceipt === 'function') {
      const owner = scope()
      const present = () => {
        if (!stillActive(owner)) return
        const dialog = typeof el === 'function' && el('dialog')
        if (dialog?.open) dialog.addEventListener('close', present, { once: true })
        else showReceipt(latestSyncedPayment.id, latestSyncedPayment)
      }
      present()
    }

    // Rafraîchit le cache local après une synchronisation réussie
    if (syncedCount > 0 && typeof state !== 'undefined' && state) {
      try {
        await cacheState(state)
      } catch (err) {
        notify('Synchronisation terminée, mais la copie locale n’a pas pu être actualisée : ' + err.message, 'error')
      }
    }

    if (syncedCount > 0 && errorCount === 0) {
      notify(`LOGIS Cloud : ${accord(syncedCount,'opération(s) synchronisée(s)')} avec succès.`)
    } else if (syncedCount > 0 && errorCount > 0) {
      notify(`Synchronisation partielle : ${accord(syncedCount,'réussie(s)')}, ${errorCount} en erreur.`, 'error')
    } else if (errorCount > 0) {
      notify(`Échec de synchronisation sur ${accord(errorCount,'opération(s)')}. Les données locales sont préservées.`, 'error')
    }

    return { synced: syncedCount, errors: errorCount, total: pending.length }
  }

  async function compareConflict(id) {
    const item=(await listOutbox()).find(x=>x.id===Number(id) && x.conflict)
    if(!item || !['visits','inspections'].includes(item.kind) || !item.recordId)throw Error('Conflit introuvable.')
    const remote=await api(item.kind+'/'+item.recordId)
    if(!stillActive(item.scope) || remote.id!==item.recordId || !Number.isSafeInteger(remote.revision))throw Error('Fiche distante indisponible.')
    const resolve=async choice=>{
      if(!['local','remote'].includes(choice)||item.scope!==scope()||!(await listOutbox()).some(x=>x.id===item.id&&x.conflict))throw Error('Conflit obsolète.')
      if(choice==='local'){
        if(remote.status==='Validé'||!canWrite(item.kind)||!['manager','superadmin'].includes(currentUser()?.role))
          throw Error('Visa de la direction requis sur un dossier modifiable.')
        await save(item.kind,{...item.data,revision:remote.revision},item.recordId)
      }else{
        // Le flux d’événements peut manquer une révision pendant la coupure.
        // Ne clôturer le conflit qu’après avoir conservé la version réellement comparée.
        const next=await api('state?photos=0')
        if(!stillActive(item.scope))throw Error('Session modifiée.')
        const latest=next[item.kind]?.find(x=>x.id===item.recordId)
        if(!latest||latest.revision!==remote.revision)throw Error('La version distante a changé. Comparez à nouveau avant de décider.')
        await cacheState(next)
        if(!stillActive(item.scope))throw Error('Session modifiée.')
        if(typeof state!=='undefined'&&state){
          state=next
          if(typeof refreshView==='function')refreshView()
        }
      }
      if(!stillActive(item.scope))throw Error('Session modifiée.')
      item.status='synced'
      item.conflict=false
      item.error=null
      item.syncedAt=new Date().toISOString()
      item.label+=choice==='local'?' · version locale retenue':' · version distante conservée'
      await putOutboxItem(item)
      refreshSyncCenterIfOpen()
    }
    return {local:item.data,remote,resolve}
  }

  async function openConflict(id) {
    const {local,remote,resolve}=await compareConflict(id)
    const view=data=>esc(JSON.stringify(data,(k,v)=>k==='photo'?'Photo jointe':v,2))
    const box=modal('Comparer avant de décider',`
      <div class="stack">
        <label>Version locale<textarea rows="10" readonly>${view(local)}</textarea></label>
        <label>Version distante<textarea rows="10" readonly>${view(remote)}</textarea></label>
        <button class="btn" data-choice="remote">Conserver la version distante</button>
        ${remote.status!=='Validé'&&['manager','superadmin'].includes(currentUser()?.role)?'<button class="btn primary" data-choice="local">Remplacer par ma version</button>':''}
      </div>`,700)
    box.querySelectorAll('[data-choice]').forEach(button=>button.onclick=async()=>{
      if(button.dataset.choice==='local'&&!confirm('Remplacer la version distante affichée par la version locale ?'))return
      box.inert=true
      try{
        await resolve(button.dataset.choice)
        if(button.isConnected)closeModal()
        notify('Conflit traité.')
      }catch(error){notify(error.message,'error')}
      finally{box.inert=false}
    })
  }

  function oldestFailure(items,now=Date.now()) {
    const times=items.filter(i=>i.status==='error'||(i.status==='pending'&&i.error))
      .map(i=>Date.parse(i.firstFailureAt||i.lastAttemptAt||i.createdAt)).filter(Number.isFinite)
    if(!times.length)return ''
    const elapsed=Math.max(0,Math.floor((now-times.reduce((a,b)=>Math.min(a,b)))/60000))
    const days=Math.floor(elapsed/1440),hours=Math.floor(elapsed/60)%24
    return 'Anomalie la plus ancienne · '+(days?days+' j ':'')+(hours||days?hours+' h ':'')+(elapsed%60)+' min'
  }

  // La file du tableur foncier est distincte ; elle se consulte au même endroit.
  function gridStatus(){
    if(!globalThis.landGrid||typeof state==='undefined'||!state?.landRows)return ''
    const n=landGrid.pending(),k=landGrid.aside()
    return `<section class="lp-card" data-grid-queue style="margin-bottom:18px"><h3>Tableur foncier</h3><p>${n?accord(n,'modification(s)')+' à envoyer dès le retour du réseau.':'Aucune modification en attente.'}</p>
      ${n||k?'<p style="color:var(--logis-muted);font-size:13px">Ces saisies sont gardées sans chiffrement dans ce navigateur. Protégez l’appareil par un code.</p>':''}
      ${k?`<button type="button" class="btn" data-grid-review>${accord(k,'saisie(s)')} à vérifier</button>`:''}</section>`
  }

  async function showMySync() {
    const owner=scope()
    const root=modal('Mes synchronisations','<div class="stack" data-mine>Lecture des opérations locales…</div>').querySelector('[data-mine]')
    let sequence=0
    root.refreshOperations=()=>renderMySync(root,owner,++sequence,()=>sequence)
    return root.refreshOperations()
  }

  async function renderMySync(root,owner,ticket,latest) {
    try{
      const all=await listOutbox()
      if(ticket!==latest()||!stillActive(owner)||!root.isConnected)return
      const rows=all.filter(i=>i.status!=='synced')
      const pending=rows.filter(i=>i.status==='pending').length
      const age=oldestFailure(rows)
      root.innerHTML=`
        <p>${pending?accord(pending,'opération(s)')+' en attente d’envoi automatique.':'Aucune opération en attente d’envoi automatique.'}</p>
        ${age?'<strong>'+esc(age)+'</strong>':''}
        ${rows.map(i=>`<section style="overflow-wrap:anywhere">
          <b>${esc(i.label)}</b> ${outboxStatusPill(i.status)}
          <p>${esc(fmtDateTime(i.createdAt))}</p>
          ${i.status==='intent'?'<p>Vérifiez la fiche du lot en ligne. Aucune vente ne sera transmise automatiquement.</p>':''}
          ${i.error?'<p>'+esc(i.error)+'</p>':''}
          ${i.conflict?'<button class="btn" data-compare="'+Number(i.id)+'">Comparer les versions</button>':''}
          ${i.status==='intent'?'<button class="btn" data-discard="'+Number(i.id)+'">Retirer cette intention locale</button>':''}
        </section>`).join('')}
        ${gridStatus()}
        <small>${accord(all.length-rows.length,'opération(s) synchronisée(s)')} dans l’historique local.</small>`
      root.onclick=async e=>{
        if(!stillActive(owner))return
        const action=e.target.closest('button')?.dataset
        if(action?.gridReview!==undefined)return landGrid.review()
        try{
          if(action?.compare)await openConflict(action.compare)
          if(action?.discard && confirm('Retirer cette intention de cet appareil ? Aucun changement ne sera fait sur le lot.')){
            await deleteOutboxItem(action.discard)
            if(root.isConnected)await root.refreshOperations()
          }
        }catch(err){notify(err.message,'error')}
      }
    }catch{if(ticket===latest()&&stillActive(owner))root.textContent='Historique local indisponible.'}
  }

  async function showFieldQueue(container,kind){
    if(!container||!canWrite(kind))return
    const owner=scope()
    const rows=(await listOutbox()).filter(i=>i.kind===kind && i.status!=='synced')
    if(!rows.length||!container.isConnected||!stillActive(owner))return
    const button=document.createElement('button')
    button.className='btn'
    button.type='button'
    button.textContent=accord(rows.length,'opération(s) locale(s)')+' · '+(oldestFailure(rows)||'Voir la synchronisation')
    button.onclick=showMySync
    container.append(button)
  }

  async function retryItem(id) {
    const all = await listOutbox()
    const item = all.find(x => x.id === Number(id))
    if (!item) return notify('Opération introuvable dans l’Outbox.', 'error')
    if(item.status==='intent'||item.status==='synced'||item.conflict||item.method==='LOCAL')return false
    if (item.status !== 'pending') {
      item.status = 'pending'
      item.error = null
      await putOutboxItem(item)
    }
    refreshSyncCenterIfOpen()
    if (isOnline()) {
      return syncOutbox()
    }
    notify('Opération replacée en attente (hors connexion).')
  }

  async function clearSynced() {
    const all = await listOutbox()
    const syncedItems = all.filter(x => x.status === 'synced')
    if (!syncedItems.length) {
      notify('Aucune opération synchronisée à nettoyer.')
      return 0
    }
    for (const item of syncedItems) {
      await deleteOutboxItem(item.id)
    }
    notify(`${accord(syncedItems.length,'opération(s) synchronisée(s) retirée(s)')} de l’historique local.`)
    refreshSyncCenterIfOpen()
    return syncedItems.length
  }

  async function exportSnapshot() {
    if (!canExport()) return notify('Export interdit pour ce compte.', 'error')
    const owner=scope()
    const cached = await loadCachedState()
    const outbox = await listOutbox()
    if(!stillActive(owner)||!canExport())return
    const snapshotState = cached.state || (typeof state !== 'undefined' ? state : null)
    if (!snapshotState && !outbox.length) {
      notify('Aucune donnée locale à exporter. Ouvrez votre espace en ligne pour initialiser la copie locale.', 'error')
      return
    }
    const payload = {
      app: 'LOGIS PRO AFRICA',
      module: 'LOGIS Cloud Offline Snapshot',
      exportedAt: new Date().toISOString(),
      cachedAt: cached.savedAt,
      storage: hasIndexedDB() ? 'IndexedDB (' + DB_NAME + ')' : 'Mémoire locale',
      outboxCount: outbox.length,
      outbox,
      state: snapshotState
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
    a.href = url
    a.download = `logis-pro-snapshot-${stamp}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
    notify('Snapshot JSON local téléchargé.')
  }

  // =========================================================================
  // 4. Interface Centre de Synchronisation (window.renderSyncCenter)
  // =========================================================================
  function kindLabel(kind) {
    const map = {
      tickets: 'Maintenance (Ticket)',
      payments: 'Encaissement',
      prospects: 'Prospect',
      mandates: 'Mandat',
      developments: 'Lotissement',
      lots: 'Lot',
      visits: 'Visite',
      inspections: 'État des lieux',
      quotes: 'Devis',
      contacts: 'Client',
      properties: 'Bien immobilier',
      leases: 'Bail',
      expenses: 'Dépense'
    }
    return map[kind] || kind
  }

  function outboxStatusPill(status) {
    if(status==='intent')return '<span class="lp-pill warn">Intention locale</span>'
    if (status === 'synced') return '<span class="lp-pill ok">● Synchronisé</span>'
    if (status === 'error') return '<span class="lp-pill danger">● Erreur</span>'
    return '<span class="lp-pill warn">● En attente</span>'
  }

  function refreshSyncCenterIfOpen() {
    // La liste personnelle peut être ouverte avant la fin de la reprise réseau.
    if(typeof document!=='undefined')document.querySelector?.('dialog[open] [data-mine]')?.refreshOperations?.()
    if (typeof el === 'function' && el('logisSyncRoot')) {
      window.renderSyncCenter()
    }
  }

  window.renderSyncCenter = async function renderSyncCenter() {
    const container = typeof el === 'function' ? el('content') : document.getElementById('content')
    if (!container) return

    const owner = scope()
    const online = isOnline()
    const [cached, outbox] = await Promise.all([loadCachedState(), listOutbox()])

    if(!stillActive(owner)||typeof page!=='undefined'&&page!=='sync-cloud')return
    const pendingCount = outbox.filter(x => x.status === 'pending').length
    const errorCount = outbox.filter(x => x.status === 'error').length
    const syncedCount = outbox.filter(x => x.status === 'synced').length

    const filtered = outbox.filter(item => {
      if(outboxFilter==='intent')return item.status==='intent'
      if (outboxFilter === 'pending') return item.status === 'pending'
      if (outboxFilter === 'synced') return item.status === 'synced'
      if (outboxFilter === 'error') return item.status === 'error'
      return true
    })

    const snap = cached.state
    const snapSummary = snap
      ? `${(snap.properties || []).length} biens · ${(snap.leases || []).length} baux · ${(snap.payments || []).length} paiements`
      : 'Aucun snapshot local enregistré'

    const storageLabel = hasIndexedDB() ? `IndexedDB · ${DB_NAME}` : 'Mémoire locale (IndexedDB indisponible)'

    container.innerHTML = `
      <div id="logisSyncRoot">
        <div class="lp-kpis">
          <div class="lp-kpi ${online ? 'accent' : ''}">
            <span>Statut réseau</span>
            <strong style="${online ? '' : 'color:var(--logis-danger)'}">${online ? 'En ligne' : 'Hors connexion'}</strong>
            <small>${esc(storageLabel)}</small>
          </div>
          <div class="lp-kpi">
            <span>Dernier cache local</span>
            <strong style="font-size:18px">${cached.savedAt ? esc(fmtDateTime(cached.savedAt)) : 'Aucun cache'}</strong>
            <small>${esc(snapSummary)}</small>
          </div>
          <div class="lp-kpi">
            <span>Opérations en attente (Outbox)</span>
            <strong style="color:${pendingCount || errorCount ? 'var(--logis-warning)' : 'var(--logis-ink)'}">${pendingCount}</strong>
            <small>${errorCount ? `${errorCount} en erreur à vérifier` : 'Prêtes à être rejouées sur LOGIS Cloud'}</small>
          </div>
          <div class="lp-kpi">
            <span>Opérations synchronisées</span>
            <strong style="color:var(--logis-good)">${syncedCount}</strong>
            <small>Sur ${accord(outbox.length,'opération(s)')} dans le journal local</small>
          </div>
        </div>

        <div class="lp-quick-actions">
          ${oldestFailure(outbox)?'<strong>'+esc(oldestFailure(outbox))+'</strong>':''}
          <p role="status">Copie locale automatique · ${syncing ? 'Synchronisation en cours…' : 'Envoi automatique dès le retour du réseau'}</p>
          <button type="button" class="lp-quick-btn" id="lpBtnNewOfflineOp">
            <i>${icon('plus', 16)}</i>
            <span>Créer une opération provisoire hors-ligne</span>
          </button>
          <button type="button" class="lp-quick-btn" id="lpBtnExportSnapshot" ${canExport()?'':'disabled'}>
            <i>${icon('download', 16)}</i>
            <span>Exporter snapshot JSON local</span>
          </button>
        </div>

        ${gridStatus()}

        <section class="lp-card" style="margin-bottom:18px">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px">
            <div>
              <h3>Politique de sécurité LOGIS Cloud (Mode Hors-Ligne)</h3>
              <p style="color:var(--logis-muted);font-size:13px;margin:4px 0 0">
                Les brouillons de maintenance et encaissements <strong>Espèces</strong> créés hors-ligne sont marqués
                <span class="lp-pill warn" style="margin:0 4px">Provisoire</span> et synchronisés automatiquement au retour de la connexion.
                Les confirmations <strong>Mobile Money</strong> sont suspendues.
              </p>
            </div>
            <span class="lp-pill ${online ? 'ok' : 'danger'}">${online ? '● LOGIS Cloud connecté' : '● Mode local actif'}</span>
          </div>
        </section>

        <section class="panel" style="padding:20px">
          <div class="lp-toolbar">
            <div class="lp-tabs">
              ${[
                ['all', `Toutes (${outbox.length})`],
                ['pending', `En attente (${pendingCount})`],
                ['synced', `Synchronisées (${syncedCount})`],
                ['intent','Intentions ('+outbox.filter(x=>x.status==='intent').length+')'],
                ['error', `Erreurs (${errorCount})`]
              ].map(([key, lbl]) =>
                `<button type="button" class="lp-tab ${outboxFilter === key ? 'active' : ''}" data-filter="${key}">${lbl}</button>`
              ).join('')}
            </div>
            <div style="display:flex;gap:8px;align-items:center">
              ${syncedCount ? `<button type="button" class="btn" id="lpBtnClearSynced">${icon('trash', 15)} Nettoyer les synchronisées</button>` : ''}
            </div>
          </div>

          <div class="lp-table-wrap">
            <table class="lp-table">
              <thead>
                <tr>
                  <th>Date & ID</th>
                  <th>Type</th>
                  <th>Opération</th>
                  <th>Statut</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map(item => `
                  <tr>
                    <td><b>#${esc(item.id)}</b><small style="display:block;color:var(--logis-muted)">${esc(fmtDateTime(item.createdAt))}</small></td>
                    <td>
                      <b>${esc(kindLabel(item.kind))}</b>
                      <small style="display:block;color:var(--logis-muted)">${esc(item.method || 'POST')} · ${esc(item.kind)}</small>
                    </td>
                    <td>
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                        <b>${esc(item.label)}</b>
                        ${item.provisional ? '<span class="lp-pill info">Provisoire</span>' : ''}
                      </div>
                      ${item.error ? `<small style="display:block;color:var(--logis-danger);margin-top:4px">${esc(item.error)}</small>` : ''}
                      ${item.syncedAt ? `<small style="display:block;color:var(--logis-muted);margin-top:2px">Synchronisé le ${esc(fmtDateTime(item.syncedAt))}</small>` : ''}
                    </td>
                    <td>${outboxStatusPill(item.status)}</td>
                    <td>
                      <div style="display:flex;gap:6px;align-items:center">
                        ${item.conflict ? '<button class="btn" data-compare="'+Number(item.id)+'">Comparer</button>' : item.status === 'error' || (item.status === 'pending' && online)
                          ? `<button type="button" class="btn" style="min-height:32px;padding:4px 10px" data-retry="${item.id}">${icon('refresh', 14)} Réessayer</button>`
                          : ''}
                        <button type="button" class="icon-btn" title="Voir les détails" data-inspect="${item.id}">${icon('eye', 16)}</button>
                        ${item.status==='pending'||item.conflict?'':`<button type="button" class="icon-btn" title="Supprimer de l’Outbox" data-remove="${item.id}">${icon('trash', 16)}</button>`}
                      </div>
                    </td>
                  </tr>
                `).join('') || `
                  <tr>
                    <td colspan="5" style="text-align:center;padding:28px;color:var(--logis-muted)">
                      Aucune opération dans la file Outbox pour ce filtre.
                    </td>
                  </tr>
                `}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `

    // Liaisons d'événements
    const grid=container.querySelector('[data-grid-review]');if(grid)grid.onclick=()=>landGrid.review()
    el('lpBtnNewOfflineOp').onclick = () => openOfflineOperationModal(snap)
    el('lpBtnExportSnapshot').onclick = () => exportSnapshot()

    const clearBtn = el('lpBtnClearSynced')
    if (clearBtn) clearBtn.onclick = () => clearSynced()

    container.querySelectorAll('.lp-tab[data-filter]').forEach(btn => {
      btn.onclick = () => {
        outboxFilter = btn.dataset.filter
        renderSyncCenter()
      }
    })

    container.querySelectorAll('[data-retry]').forEach(btn => {
      btn.onclick = () => retryItem(btn.dataset.retry)
    })

    container.querySelectorAll('[data-compare]').forEach(btn=>{
      btn.onclick=()=>openConflict(btn.dataset.compare).catch(err=>notify(err.message,'error'))
    })

    container.querySelectorAll('[data-inspect]').forEach(btn => {
      btn.onclick = () => {
        const found = outbox.find(x => x.id === Number(btn.dataset.inspect))
        if (!found || !stillActive(found.scope) || !permitted(found.kind,found.data)) return
        modal(`Opération hors-ligne #${found.id}`, `
          <div class="stack">
            <div class="lp-sim-result">
              <div class="lp-sim-row"><span>Ressource</span><strong>${esc(found.kind)} (${esc(found.method || 'POST')})</strong></div>
              <div class="lp-sim-row"><span>Créée le</span><strong>${esc(fmtDateTime(found.createdAt))}</strong></div>
              <div class="lp-sim-row"><span>Statut</span><strong>${outboxStatusPill(found.status)}</strong></div>
              <div class="lp-sim-row"><span>Clé d’idempotence</span><strong style="font-family:monospace;font-size:12px">${esc(found.idempotencyKey || '—')}</strong></div>
            </div>
            ${found.error ? `<div style="padding:10px 12px;border-radius:10px;background:#FEF2F2;color:#B91C1C;font-size:13px">${esc(found.error)}</div>` : ''}
            ${found.status==='intent'?'<p>Aucun droit sur le lot. Consultez sa situation en ligne avant de poursuivre. Une réponse perdue peut masquer une vente déjà enregistrée.</p>':''}
            <label>Données locales (JSON)
              <textarea rows="9" readonly style="font-family:monospace;font-size:12px">${esc(JSON.stringify(found.data, null, 2))}</textarea>
            </label>
            <div style="display:flex;justify-content:flex-end">
              <button type="button" class="btn primary" onclick="closeModal()">Fermer</button>
            </div>
          </div>
        `, 560)
      }
    })

    container.querySelectorAll('[data-remove]').forEach(btn => {
      btn.onclick = async () => {
        const item = outbox.find(x => x.id === Number(btn.dataset.remove))
        if (!item || !stillActive(owner)) return
        if (item.status !== 'synced' && !confirm('Supprimer définitivement cette opération locale non synchronisée ? Cette action ne modifie pas les données du serveur.')) return
        if (await deleteOutboxItem(item.id,item.localRevision || 0)) notify('Opération retirée de l’Outbox locale.')
        else notify('Suppression refusée. Vérifiez la version et le statut de l’opération.', 'error')
        renderSyncCenter()
      }
    })
  }

  // =========================================================================
  // 5. Modale : Créer une opération provisoire hors-ligne
  // =========================================================================
  function openOfflineOperationModal(cachedSnap) {
    const source = (typeof state !== 'undefined' && state) ? state : cachedSnap
    const properties = (source?.properties || []).filter(p=>!p.mergedInto)
    const leases = source?.leases || []
    const contacts = new Map((source?.contacts || []).map(c => [c.id, c.name]))
    const curDate = typeof today === 'function' ? today() : new Date().toISOString().slice(0, 10)
    const curMonth = typeof month !== 'undefined' && month ? month : curDate.slice(0, 7)
    const agentName = typeof sessionUser !== 'undefined' && sessionUser ? sessionUser.name : 'Agent terrain'

    const box = modal('Créer une opération provisoire hors-ligne', `
      <div class="stack">
        <div class="lp-tabs" id="lpOffTypeTabs">
          <button type="button" class="lp-tab active" data-op="ticket">${icon('tools', 15)} Brouillon ticket maintenance</button>
          <button type="button" class="lp-tab" data-op="cash">${icon('wallet', 15)} Encaissement espèces provisoire</button>
        </div>

        <form id="lpOffTicketForm" class="stack">
          <label>Intitulé de l’incident / travaux
            <input name="title" required minlength="3" placeholder="Ex : Fuite d’eau salle de bain, serrure bloquée…">
          </label>
          <div class="lp-grid-2">
            <label>Bien immobilier
              <select name="propertyId" required>
                ${properties.length
                  ? properties.map(p => `<option value="${p.id}">${esc(p.name)} (${esc(p.city || '')})</option>`).join('')
                  : '<option value="">Aucun bien en cache</option>'}
              </select>
            </label>
            <label>Catégorie
              <select name="category">
                ${['Plomberie', 'Électricité', 'Climatisation', 'Maçonnerie', 'Menuiserie', 'Sécurité', 'Peinture', 'Autre']
                  .map(c => `<option value="${c}">${c}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="lp-grid-3">
            <label>Priorité
              <select name="priority">
                ${['Basse', 'Normale', 'Haute', 'Urgente'].map(p => `<option value="${p}" ${p === 'Normale' ? 'selected' : ''}>${p}</option>`).join('')}
              </select>
            </label>
            <label>Coût estimé (FCFA)
              <input type="number" name="estimatedCost" min="0" step="500" value="0">
            </label>
            <label>Date
              <input type="date" name="date" required value="${esc(curDate)}">
            </label>
          </div>
          <label>Observations terrain
            <textarea name="notes" rows="3" placeholder="Constatation sur place…"></textarea>
          </label>
          <div style="display:flex;justify-content:flex-end;gap:10px">
            <button type="button" class="btn" onclick="closeModal()">Annuler</button>
            <button type="submit" class="btn primary" ${properties.length ? '' : 'disabled'}>Mettre en file (Provisoire)</button>
          </div>
        </form>

        <form id="lpOffCashForm" class="stack" hidden>
          <div style="padding:10px 12px;border-radius:10px;background:var(--logis-surface-alt);border:1px solid var(--logis-border);font-size:12.5px;color:var(--logis-muted)">
            Seuls les encaissements <strong>Espèces</strong> (ou chèque/virement à confirmer) peuvent être enregistrés en mode provisoire hors-ligne.
            Les paiements <strong>Mobile Money</strong> sont suspendus.
          </div>
          <label>Bail / Locataire
            <select name="leaseId" required>
              ${leases.length
                ? leases.map(l => {
                    const prop = properties.find(p => p.id === l.propertyId)
                    return `<option value="${l.id}">${esc(contacts.get(l.tenantId) || 'Locataire')} · ${esc(prop?.name || 'Bien')} (${money(l.rent)})</option>`
                  }).join('')
                : '<option value="">Aucun bail en cache</option>'}
            </select>
          </label>
          <div class="lp-grid-2">
            <label>Mois du loyer
              <input type="month" name="month" required value="${esc(curMonth)}">
            </label>
            <label>Date d’encaissement
              <input type="date" name="date" required value="${esc(curDate)}" max="${esc(curDate)}">
            </label>
          </div>
          <div class="lp-grid-2">
            <label>Montant reçu (FCFA)
              <input type="number" name="amount" required min="1" step="500" placeholder="Ex : 150000">
            </label>
            <label>Mode de règlement
              <select name="method">
                <option value="Espèces" selected>Espèces (Provisoire autorisé)</option>
                <option value="Chèque">Chèque (Provisoire)</option>
              </select>
            </label>
          </div>
          <div class="lp-grid-2">
            <label>Référence / N° carnet terrain
              <input name="reference" maxlength="60" placeholder="Ex : CARNET-042">
            </label>
            <label>Agent collecteur
              <input name="agent" readonly value="${esc(agentName)}">
            </label>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px">
            <button type="button" class="btn" onclick="closeModal()">Annuler</button>
            <button type="submit" class="btn primary" ${leases.length ? '' : 'disabled'}>Enregistrer en Outbox (Provisoire)</button>
          </div>
        </form>
      </div>
    `, 620)

    const ticketForm = box.querySelector('#lpOffTicketForm')
    const cashForm = box.querySelector('#lpOffCashForm')
    const tabs = box.querySelectorAll('#lpOffTypeTabs .lp-tab')

    tabs.forEach(tab => {
      tab.onclick = () => {
        tabs.forEach(t => t.classList.remove('active'))
        tab.classList.add('active')
        const isTicket = tab.dataset.op === 'ticket'
        ticketForm.hidden = !isTicket
        cashForm.hidden = isTicket
      }
    })

    ticketForm.onsubmit = async e => {
      e.preventDefault()
      const fd = Object.fromEntries(new FormData(ticketForm))
      const payload = {
        propertyId: Number(fd.propertyId),
        leaseId: null,
        title: fd.title.trim(),
        category: fd.category,
        priority: fd.priority,
        status: 'Ouvert',
        technician: '',
        estimatedCost: Number(fd.estimatedCost) || 0,
        actualCost: 0,
        payer: 'Propriétaire',
        date: fd.date,
        notes: fd.notes || ''
      }
      try {
        await enqueue('tickets', payload, `Ticket : ${payload.title}`)
        closeModal()
      } catch (err) {
        notify('Impossible d’enregistrer le ticket hors connexion : ' + err.message, 'error')
      }
    }

    cashForm.onsubmit = async e => {
      e.preventDefault()
      const fd = Object.fromEntries(new FormData(cashForm))
      const payload = {
        leaseId: Number(fd.leaseId),
        month: fd.month,
        date: fd.date,
        amount: Number(fd.amount),
        method: fd.method,
        reference: (fd.reference || '').trim(),
        agent: fd.agent || agentName
      }
      const lease = leases.find(l => l.id === payload.leaseId)
      const tenantName = lease ? (contacts.get(lease.tenantId) || 'Locataire') : 'Locataire'
      try {
        await enqueue('payments', payload, `Encaissement ${payload.method} · ${tenantName} (${money(payload.amount)})`)
        closeModal()
      } catch (err) {
        notify('Impossible d’enregistrer le paiement hors connexion : ' + err.message, 'error')
      }
    }
  }

  // =========================================================================
  // 6. Écouteurs réseau : auto-synchronisation au retour en ligne
  // =========================================================================
  function updateNetPill() {
    const pill = typeof el === 'function' ? el('netStatusPill') : document.getElementById('netStatusPill')
    if (!pill) return
    const online = isOnline()
    pill.classList.toggle('offline', !online)
    pill.innerHTML = `<i></i>${online ? 'En ligne' : 'Mode local'}`
  }

  function scheduleSync() {
    if (retryTimer || !isOnline() || typeof document === 'undefined') return
    retryTimer = setTimeout(() => {
      retryTimer = null
      autoSync()
    }, 1000)
  }

  async function autoSync() {
    if (!isOnline() || !currentUser() || syncing || (typeof onPlatform === 'function' && onPlatform())) return
    try {
      await syncOutbox({ silentIfEmpty: true })
    } catch (err) {
      notify('Synchronisation automatique impossible : ' + err.message, 'error')
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      pullPending=true
      updateNetPill()
      refreshSyncCenterIfOpen()
      autoSync()
    })
    window.addEventListener('focus', autoSync)
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) autoSync() })
      // Certains appareils gardent navigator.onLine=true même si le serveur est indisponible.
      window.setInterval(() => {
        if (!document.hidden && !retryTimer) autoSync()
      }, 30000)
    }

    window.addEventListener('offline', () => {
      pullPending=true
      updateNetPill()
      notify('Connexion interrompue : passage en mode local LOGIS Cloud.', 'error')
      refreshSyncCenterIfOpen()
    })

    // Exposition de l'API publique
    window.logisOffline = {
      DB_NAME,
      rememberSession,
      resumeSession,
      forgetSession,
      cacheState,
      loadCachedState,
      enqueue,
      inspectionDraft,
      listInspectionDrafts,
      saleIntent,
      submitField,
      compareConflict,
      showMySync,
      showFieldQueue,
      oldestFailure,
      syncOutbox,
      listOutbox,
      retryItem,
      removeItem: deleteOutboxItem,
      clearSynced,
      exportSnapshot,
      sealText,
      openText,
      isAvailable: hasIndexedDB
    }
  }
})()
