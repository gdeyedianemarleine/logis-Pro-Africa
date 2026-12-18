#!/usr/bin/env node
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { provisionSuperAdmin } from './auth.mjs'

function usage() {
  console.log(`
ImmoVia · Création / mise à jour du compte Super Admin SaaS

Utilisation :
  node create-superadmin.mjs [options]
  npm run create-superadmin -- [options]

Options :
  --login <identifiant>     Identifiant du Super Admin (3-100 car., ex: admin@immovia.ci)
  --password <mot_de_passe> Mot de passe (12-256 car.)
  --code <code_acces>       Code d'accès personnel (8-256 car., généré si omis)
  --name <nom>              Nom complet affiché (défaut: Administrateur)
  --agency <nom_agence>     Nom de l'agence principale (défaut: Mon agence)
  --db <chemin>             Chemin de la base SQLite (défaut: agency.sqlite ou data.sqlite)
  --production              Mode production (PRAGMA application_id = 2)
  --demo                    Mode démonstration/local (PRAGMA application_id = 1)
  --update, --force         Met à jour le Super Admin existant (identifiant, mot de passe, code)
  --generate                Génère automatiquement un mot de passe et un code sécurisés si omis
  --env-out <fichier>       Écrit/met à jour le fichier .env (ADMIN_*, MFA_KEY, VAULT_KEY)
  --json                    Sortie JSON structurée (sans bannière)
  -h, --help                Affiche cette aide

Exemples :
  node create-superadmin.mjs
  node create-superadmin.mjs --production --login admin@immovia.ci --generate --env-out .env.production
  node create-superadmin.mjs --production --login admin@immovia.ci --password "MonSuperMotDePasse!2026" --code "CODE-SAAS-2026" --update
`.trim())
}

function parseArgs(argv) {
  const opts = {
    login: '',
    password: '',
    code: '',
    name: 'Administrateur',
    agency: '',
    db: '',
    production: null,
    update: false,
    generate: false,
    envOut: '',
    json: false,
    help: false
  }
  const valueFlags = new Set(['--login', '--password', '--code', '--name', '--agency', '--db', '--env-out'])
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '-h' || arg === '--help') { opts.help = true; continue }
    if (arg === '--production') { opts.production = true; continue }
    if (arg === '--demo') { opts.production = false; continue }
    if (arg === '--update' || arg === '--force') { opts.update = true; continue }
    if (arg === '--generate') { opts.generate = true; continue }
    if (arg === '--json') { opts.json = true; continue }

    let flag = arg
    let val
    const eq = arg.indexOf('=')
    if (eq > 0 && arg.startsWith('--')) {
      flag = arg.slice(0, eq)
      val = arg.slice(eq + 1)
    }
    if (valueFlags.has(flag)) {
      if (val === undefined) {
        if (i + 1 >= argv.length) throw Error(`Valeur manquante pour ${flag}.`)
        val = argv[++i]
      }
      if (flag === '--login') opts.login = val
      else if (flag === '--password') opts.password = val
      else if (flag === '--code') opts.code = val
      else if (flag === '--name') opts.name = val
      else if (flag === '--agency') opts.agency = val
      else if (flag === '--db') opts.db = val
      else if (flag === '--env-out') opts.envOut = val
      continue
    }
    throw Error(`Option inconnue : ${arg}`)
  }
  return opts
}

function generatePassword(length = 20) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghijkmnopqrstuvwxyz'
  const digits = '23456789'
  const symbols = '!@#$%^&*-_=+'
  const all = upper + lower + digits + symbols
  const pick = set => set[randomBytes(1)[0] % set.length]
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)]
  while (chars.length < length) chars.push(pick(all))
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomBytes(1)[0] % (i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

function generateAccessCode() {
  const raw = randomBytes(15).toString('hex').toUpperCase()
  return `SAAS-${raw.slice(0, 6)}-${raw.slice(6, 12)}-${raw.slice(12, 18)}`
}

function resolveAuthPath(dbArg, production) {
  const base = dbArg?.trim() || process.env.DB_PATH || (production ? 'agency.sqlite' : 'data.sqlite')
  const authFile = base.endsWith('.auth.sqlite') ? base : `${base}.auth.sqlite`
  return resolve(authFile)
}

async function promptSecret(label) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) return ''
  process.stdout.write(label)
  return await new Promise((resolvePromise, reject) => {
    const chars = []
    const wasRaw = process.stdin.isRaw
    process.stdin.setRawMode(true)
    process.stdin.resume()
    process.stdin.setEncoding('utf8')

    function cleanup() {
      process.stdin.removeListener('data', onData)
      if (process.stdin.isTTY) process.stdin.setRawMode(Boolean(wasRaw))
      process.stdin.pause()
    }

    function onData(chunk) {
      for (const ch of chunk) {
        if (ch === '\u0003') {
          cleanup()
          process.stdout.write('\n')
          reject(Error('Opération annulée par l’utilisateur.'))
          return
        }
        if (ch === '\r' || ch === '\n') {
          cleanup()
          process.stdout.write('\n')
          resolvePromise(chars.join(''))
          return
        }
        if (ch === '\u007f' || ch === '\b') {
          if (chars.length > 0) {
            chars.pop()
            process.stdout.write('\b \b')
          }
          continue
        }
        if (ch >= ' ') {
          chars.push(ch)
          process.stdout.write('*')
        }
      }
    }
    process.stdin.on('data', onData)
  })
}

async function writeEnvFile(envPath, { production, login, password, code, dbArg }) {
  const target = resolve(envPath)
  let existing = ''
  if (existsSync(target)) {
    existing = await readFile(target, 'utf8')
  }
  const map = new Map()
  for (const line of existing.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = line.indexOf('=')
    if (idx > 0) map.set(line.slice(0, idx).trim(), line.slice(idx + 1).trim())
  }
  map.set('NODE_ENV', production ? 'production' : 'development')
  if (dbArg) map.set('DB_PATH', dbArg)
  map.set('ADMIN_LOGIN', login)
  map.set('ADMIN_PASSWORD', password)
  map.set('ADMIN_CODE', code)
  if (!/^[a-f0-9]{64}$/i.test(map.get('MFA_KEY') || '')) {
    map.set('MFA_KEY', randomBytes(32).toString('hex'))
  }
  if (!/^[a-f0-9]{64}$/i.test(map.get('VAULT_KEY') || '')) {
    map.set('VAULT_KEY', randomBytes(32).toString('hex'))
  }
  const formatVal = v => /[\s#"'`]/.test(v) ? JSON.stringify(v) : v
  const content = Array.from(map.entries()).map(([k, v]) => `${k}=${formatVal(v)}`).join('\n') + '\n'
  await writeFile(target, content, { mode: 0o600 })
  return target
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  if (opts.help) {
    usage()
    return
  }

  const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY) && !opts.json
  let production = opts.production ?? (process.env.NODE_ENV === 'production')

  let rl = null
  try {
    if (interactive) {
      rl = createInterface({ input: process.stdin, output: process.stdout })
      if (opts.production === null) {
        const modeAns = (await rl.question('Mode d’exécution [1: Production (recommandé SaaS), 2: Démo/Local] (1) : ')).trim()
        production = modeAns !== '2'
      }
      if (!opts.login) {
        opts.login = (await rl.question('Identifiant Super Admin (ex. admin@immovia.ci) : ')).trim()
      }
      if (opts.name === 'Administrateur') {
        const nameAns = (await rl.question('Nom complet [Administrateur SaaS] : ')).trim()
        if (nameAns) opts.name = nameAns
        else opts.name = 'Administrateur SaaS'
      }
      if (!opts.agency) {
        const agAns = (await rl.question('Nom de l’agence principale [ImmoVia SaaS] : ')).trim()
        opts.agency = agAns || 'ImmoVia SaaS'
      }
      rl.close()
      rl = null

      if (!opts.password && !opts.generate) {
        const pwd = await promptSecret('Mot de passe (12+ car., Entrée pour générer automatiquement) : ')
        if (pwd) {
          const confirm = await promptSecret('Confirmez le mot de passe : ')
          if (pwd !== confirm) throw Error('Les mots de passe saisis ne correspondent pas.')
          opts.password = pwd
        } else {
          opts.password = generatePassword()
        }
      }
      if (!opts.code && !opts.generate) {
        const rlCode = createInterface({ input: process.stdin, output: process.stdout })
        const codeAns = (await rlCode.question('Code d’accès personnel (8+ car., Entrée pour générer) : ')).trim()
        rlCode.close()
        opts.code = codeAns || generateAccessCode()
      }
    }

    if (!opts.login) opts.login = process.env.ADMIN_LOGIN || ''
    if (!opts.password) opts.password = opts.generate ? generatePassword() : (process.env.ADMIN_PASSWORD || '')
    if (!opts.code) opts.code = opts.generate ? generateAccessCode() : (process.env.ADMIN_CODE || generateAccessCode())
    if (!opts.agency) opts.agency = production ? 'ImmoVia SaaS' : 'Lagune Immobilier'

    if (!opts.login || !opts.password) {
      throw Error('Identifiant (--login) et mot de passe (--password ou --generate) requis.')
    }

    const authPath = resolveAuthPath(opts.db, production)
    let updateExisting = opts.update

    if (interactive && !updateExisting && existsSync(authPath)) {
      const rlAsk = createInterface({ input: process.stdin, output: process.stdout })
      const ans = (await rlAsk.question(`La base ${authPath} existe déjà. Mettre à jour le Super Admin ? (o/N) : `)).trim().toLowerCase()
      rlAsk.close()
      updateExisting = ans === 'o' || ans === 'oui' || ans === 'y' || ans === 'yes'
      if (!updateExisting) throw Error('Création annulée : un compte Super Admin existe déjà dans cette base.')
    }

    const result = await provisionSuperAdmin({
      path: authPath,
      production,
      agencyName: opts.agency,
      login: opts.login,
      password: opts.password,
      code: opts.code,
      name: opts.name,
      updateExisting
    })

    let envFile = null
    if (opts.envOut) {
      envFile = await writeEnvFile(opts.envOut, {
        production,
        login: result.user.login,
        password: opts.password,
        code: opts.code,
        dbArg: opts.db || ''
      })
    }

    if (opts.json) {
      console.log(JSON.stringify({
        ok: true,
        ...result,
        credentials: {
          login: result.user.login,
          password: opts.password,
          code: opts.code
        },
        ...(envFile ? { envFile } : {})
      }, null, 2))
      return
    }

    console.log('\n==============================================================')
    console.log(`  Super Admin SaaS ${result.updated ? 'mis à jour' : 'créé'} avec succès (${result.mode})`)
    console.log('==============================================================')
    console.log(`  Base auth   : ${result.path}`)
    console.log(`  Identifiant : ${result.user.login}`)
    console.log(`  Nom         : ${result.user.name}`)
    console.log(`  Mot de passe: ${opts.password}`)
    console.log(`  Code d’accès: ${opts.code}`)
    if (envFile) console.log(`  Fichier env : ${envFile} (permissions 0600)`)
    console.log('--------------------------------------------------------------')
    console.log('  Conservez ces 3 identifiants en lieu sûr (gestionnaire de secrets).')
    console.log('  Pour la connexion UI : saisissez Identifiant + Code + Mot de passe.')
    console.log('==============================================================\n')
  } finally {
    rl?.close()
  }
}

main().catch(err => {
  console.error(`Erreur : ${err.message}`)
  process.exit(1)
})
