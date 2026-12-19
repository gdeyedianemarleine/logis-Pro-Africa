#!/usr/bin/env node
/**
 * LOGIS PRO AFRICA — Script de configuration du SaaS (Identité, Contacts & Logo)
 *
 * Usage interactif :
 *   node scripts/configure-saas.mjs
 *
 * Usage non-interactif (CLI) :
 *   node scripts/configure-saas.mjs \
 *     --name "LOGIS PRO AFRICA" \
 *     --tagline "Votre patrimoine. Notre intelligence." \
 *     --email "contact@mon-saas.ci" \
 *     --support-email "support@mon-saas.ci" \
 *     --phone "+225 07 00 00 00 00" \
 *     --whatsapp "+225 07 00 00 00 00" \
 *     --address "Cocody Angré, Abidjan" \
 *     --city "Abidjan" \
 *     --country "Côte d'Ivoire" \
 *     --website "https://mon-saas.ci" \
 *     --logo "./chemin/vers/logo.png"
 */
import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs'
import { resolve, extname, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')
const BRANDING_PATH = resolve(ROOT, 'public', 'saas-branding.json')
const MANIFEST_PATH = resolve(ROOT, 'public', 'manifest.webmanifest')
const ALLOWED_LOGO_EXTS = ['.svg', '.png', '.jpg', '.jpeg', '.webp']

export function loadBranding(brandingPath = BRANDING_PATH) {
  if (!existsSync(brandingPath)) {
    return {
      name: 'LOGIS PRO AFRICA',
      shortName: 'LOGIS PRO',
      tagline: 'Votre patrimoine. Notre intelligence.',
      logo: '/mark.svg',
      email: 'contact@logisproafrica.ci',
      supportEmail: 'support@logisproafrica.ci',
      phone: '+225 07 00 00 00 00',
      whatsapp: '+225 07 00 00 00 00',
      address: 'Cocody Riviera, Abidjan',
      city: 'Abidjan',
      country: "Côte d'Ivoire",
      website: 'https://gestlocatif.vercel.app',
      githubRepo: 'gdeyedianemarleine/logis-Pro-Africa',
      copyright: 'LOGIS PRO AFRICA · Tous droits réservés'
    }
  }
  return JSON.parse(readFileSync(brandingPath, 'utf8'))
}

function parseArgs(argv) {
  const args = {}
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]
    if (!token.startsWith('--')) continue
    const key = token.slice(2)
    if (key === 'help' || key === 'h') { args.help = true; continue }
    const eq = key.indexOf('=')
    if (eq !== -1) {
      args[key.slice(0, eq)] = key.slice(eq + 1)
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      args[key] = argv[++i]
    } else {
      args[key] = 'true'
    }
  }
  return args
}

export function applySaasBranding(updates, { brandingPath = BRANDING_PATH, manifestPath = MANIFEST_PATH, publicDir = resolve(ROOT, 'public') } = {}) {
  const current = loadBranding(brandingPath)
  const next = { ...current }
  const map = {
    name: 'name',
    'short-name': 'shortName',
    shortName: 'shortName',
    tagline: 'tagline',
    email: 'email',
    'support-email': 'supportEmail',
    supportEmail: 'supportEmail',
    phone: 'phone',
    whatsapp: 'whatsapp',
    address: 'address',
    city: 'city',
    country: 'country',
    website: 'website',
    'github-repo': 'githubRepo',
    githubRepo: 'githubRepo',
    copyright: 'copyright'
  }
  for (const [k, targetKey] of Object.entries(map)) {
    if (updates[k] !== undefined && String(updates[k]).trim() !== '') {
      const val = String(updates[k]).trim()
      if ((targetKey === 'email' || targetKey === 'supportEmail') && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val)) {
        throw new Error(`Adresse e-mail invalide pour ${targetKey} : ${val}`)
      }
      next[targetKey] = val.slice(0, 240)
    }
  }

  if (updates.logo && String(updates.logo).trim() !== '') {
    const rawLogo = String(updates.logo).trim()
    if (rawLogo.startsWith('/') && !existsSync(rawLogo)) {
      next.logo = rawLogo
    } else {
      const srcPath = resolve(process.cwd(), rawLogo)
      if (!existsSync(srcPath)) {
        throw new Error(`Fichier logo introuvable : ${srcPath}`)
      }
      const ext = extname(srcPath).toLowerCase()
      if (!ALLOWED_LOGO_EXTS.includes(ext)) {
        throw new Error(`Format logo non supporté (${ext}). Formats acceptés : ${ALLOWED_LOGO_EXTS.join(', ')}`)
      }
      const destFile = `saas-logo${ext}`
      copyFileSync(srcPath, resolve(publicDir, destFile))
      next.logo = `/${destFile}`
    }
  }

  next.updatedAt = new Date().toISOString()
  writeFileSync(brandingPath, JSON.stringify(next, null, 2) + '\n', 'utf8')

  if (manifestPath && existsSync(manifestPath)) {
    try {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
      if (next.name) manifest.name = `${next.name} — Gestion Immobilière`
      if (next.shortName || next.name) manifest.short_name = (next.shortName || next.name).slice(0, 20)
      writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8')
    } catch {}
  }

  return next
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    console.log(`LOGIS PRO AFRICA — Configuration du SaaS (Contacts & Logo)
Options :
  --name           Nom commercial du SaaS
  --short-name     Nom court (PWA)
  --tagline        Slogan affiché sur la page de connexion
  --email          Email principal de contact
  --support-email  Email du support technique
  --phone          Téléphone principal
  --whatsapp       Numéro WhatsApp
  --address        Adresse physique
  --city           Ville
  --country        Pays
  --website        Site web
  --github-repo    Dépôt GitHub Releases (ex: owner/repo)
  --copyright      Mention de copyright
  --logo           Chemin vers un fichier logo (.svg, .png, .jpg, .webp)`)
    return
  }

  const hasFlags = Object.keys(args).length > 0
  let updates = args

  if (!hasFlags) {
    const cur = loadBranding()
    const rl = createInterface({ input, output })
    console.log('\n=== Configuration du SaaS LOGIS PRO AFRICA ===')
    console.log('Appuyez sur Entrée pour conserver la valeur actuelle.\n')
    try {
      const ask = async (label, def) => {
        const ans = await rl.question(`${label} [${def || ''}]: `)
        return ans.trim() || def
      }
      updates = {
        name: await ask('Nom commercial du SaaS', cur.name),
        shortName: await ask('Nom court (PWA)', cur.shortName),
        tagline: await ask('Slogan', cur.tagline),
        email: await ask('Email de contact', cur.email),
        supportEmail: await ask('Email support technique', cur.supportEmail),
        phone: await ask('Téléphone principal', cur.phone),
        whatsapp: await ask('Numéro WhatsApp', cur.whatsapp),
        address: await ask('Adresse physique', cur.address),
        city: await ask('Ville', cur.city),
        country: await ask('Pays', cur.country),
        website: await ask('Site web', cur.website),
        copyright: await ask('Mention de copyright', cur.copyright),
        logo: await ask('Chemin du logo (.svg/.png/.jpg/.webp) ou URL publique', cur.logo)
      }
    } finally {
      rl.close()
    }
  }

  const saved = applySaasBranding(updates)
  console.log('\n✅ Configuration SaaS enregistrée dans public/saas-branding.json :')
  console.log(JSON.stringify(saved, null, 2))
}

const isMain = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  main().catch(err => {
    console.error('❌ Erreur :', err.message)
    process.exit(1)
  })
}
