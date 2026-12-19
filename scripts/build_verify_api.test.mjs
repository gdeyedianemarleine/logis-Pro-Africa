import { test } from 'node:test'
import assert from 'node:assert/strict'
import { verifyDeployment } from './build_verify_api.mjs'

const host = 'https://agence.example.org'
const healthy = () => Response.json({ok:true, status:'healthy', mode:'production'})

test('Contrôle du serveur public sans identifiants ni redirection', async () => {
  const requests = []
  await verifyDeployment(host + '/', async (url, options) => {
    requests.push(url)
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'error')
    return url.endsWith('/health') ? healthy() : Response.json({user:null, demo:false})
  })
  assert.deepEqual(requests, [host + '/api/health', host + '/api/auth/me'])
})

test('Refus de publier avec une origine invalide, une page HTML ou un serveur de démonstration', async () => {
  for (const invalid of ['http://localhost', host + '?token=x', 'https://u:p@example.org', '']) {
    await assert.rejects(verifyDeployment(invalid, () => assert.fail('Aucune requête attendue')), /LOGIS_API_BASE/)
  }
  for (const response of [
    new Response('Maintenance', {status:503}),
    new Response('<html></html>'),
    Response.json({ok:true, status:'healthy', mode:'demo'})
  ]) await assert.rejects(verifyDeployment(host, async () => response))
  await assert.rejects(verifyDeployment(host, async url =>
    url.endsWith('/health') ? healthy() : Response.json({user:{id:1}, demo:false})
  ), /Session anonyme/)
})
