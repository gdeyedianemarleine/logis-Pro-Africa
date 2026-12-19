import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { nextVersion, versionCode } from './scripts/release-version.mjs'
import { configureMobile } from './scripts/mobile-config.mjs'

test('Versions automatiques supérieures au client et aux tags stables', () => {
  assert.equal(nextVersion('3.0.0', []), '3.0.1')
  assert.equal(nextVersion('3.0.0', ['v3.0.2', 'v3.0.13', 'v4.0.0-beta']), '3.0.14')
  assert.equal(nextVersion('3.0.0', ['v3.0.999']), '3.1.0')
  assert.equal(nextVersion('3.0.0', ['v3.999.999']), '4.0.0')
  for (const invalid of ['1.2','1.2.3;exit','1.1000.0','2100.0.0','v1.2.3'])
    assert.throws(() => versionCode(invalid))
})

test('Origine API HTTPS injectée une seule fois dans les ressources mobiles', t => {
  const dir = mkdtempSync(join(tmpdir(), 'logis-build-'))
  t.after(() => rmSync(dir, { recursive:true, force:true }))
  const url = pathToFileURL(dir + sep)
  for (const file of ['index.html','scanner.html']) writeFileSync(join(dir,file), '<head></head>')
  for (const invalid of ['http://localhost','https://name:pass@example.org','https://example.org/path','https://example.org?token=x'])
    assert.throws(() => configureMobile(url, invalid))
  configureMobile(url, 'https://example.org/')
  configureMobile(url, 'https://example.org')
  assert.equal(readFileSync(join(dir,'mobile-api.js'),'utf8'), 'window.LOGIS_API_BASE = "https://example.org"\n')
  for (const file of ['index.html','scanner.html'])
    assert.equal(readFileSync(join(dir,file),'utf8'), '<head><script src="/mobile-api.js"></script></head>')
})
