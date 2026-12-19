// Run after cap sync. Change only the generated WebView files, never public/.
import { readFileSync, writeFileSync } from 'node:fs'

export function configureMobile(directory, apiBase, version) {
  if (!apiBase) {
    console.warn('LOGIS_API_BASE absent, API distante non configurée')
    return
  }
  const url = new URL(apiBase)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/')
    throw Error('LOGIS_API_BASE doit être une origine HTTPS sans chemin ni identifiants')
  const script = '<script src="/mobile-api.js"></script>'
  if (version && !/^\d+\.\d+\.\d+$/.test(version)) throw Error('Version du client mobile invalide')
  const client = version ? 'window.LOGIS_MOBILE_VERSION = ' + JSON.stringify(version) + '\n' : ''
  writeFileSync(new URL('mobile-api.js', directory), 'window.LOGIS_API_BASE = ' + JSON.stringify(url.origin) + '\n' + client)
  for (const page of ['index.html','scanner.html']) {
    const file = new URL(page, directory)
    const html = readFileSync(file, 'utf8')
    if (!/<head>/i.test(html)) throw Error('Balise head manquante dans ' + page)
    if (!html.includes(script)) writeFileSync(file, html.replace(/<head>/i, '<head>' + script))
  }
}

if (process.argv[2] === 'android' || process.argv[2] === 'ios') {
  const target = process.argv[2] === 'ios' ? 'ios/App/App' : 'android/app/src/main/assets'
  configureMobile(new URL('../mobile/' + target + '/public/', import.meta.url), process.env.LOGIS_API_BASE || ((process.env.ANDROID_KEYSTORE_PATH || process.env.IOS_SIGNED === 'true') ? 'https://gestlocatif.vercel.app' : undefined), process.env.VERSION)
}
