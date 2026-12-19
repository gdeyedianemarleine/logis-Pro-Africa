// Read-only release checks. No cookies, no credentials, no redirections.
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

export async function verifyDeployment(base, request = fetch) {
  let root
  try { root = new URL(base) } catch { throw Error('LOGIS_API_BASE manquante ou invalide') }
  if (root.protocol !== 'https:' || root.origin !== base?.replace(/\/$/, ''))
    throw Error('LOGIS_API_BASE doit être une origine HTTPS, sans identifiant ni chemin')
  for (const path of ['/api/health', '/api/auth/me']) {
    let response
    try {
      response = await request(root.origin + path, {
        redirect: 'error', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15000)
      })
    } catch { throw Error('Connexion HTTPS impossible pour ' + path) }
    if (response.status !== 200) throw Error(path + ' HTTP ' + response.status)
    const data = await response.json().catch(() => null)
    if (path === '/api/health') {
      if (data?.ok !== true || data.status !== 'healthy' || data.mode !== 'production')
        throw Error('Le serveur de production ne répond pas correctement')
    } else if (data?.user !== null || data.demo !== false) {
      throw Error('Session anonyme de production inattendue')
    }
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await verifyDeployment(process.env.LOGIS_API_BASE)
      console.log('API de production et session anonyme vérifiées')
      break
    } catch (error) {
      console.error(error.message)
      if (attempt === 3) process.exitCode = 1
      else await delay(5000)
    }
  }
}
