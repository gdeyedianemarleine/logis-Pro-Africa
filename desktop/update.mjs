import { execFile } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'
import { checkGithubUpdates, DEFAULT_UPDATER_CONFIG, downloadAndVerifyAsset } from '../updater-service.mjs'

export async function snapshotDesktop(dirs) {
  const target = mkdtempSync(join(dirs.backups, 'pre-update-'))
  for (const file of readdirSync(dirs.data).filter(name => /^agency\.sqlite(?:\.(?:auth|agency-\d+)\.sqlite)?$/.test(name))) {
    const db = new DatabaseSync(join(dirs.data, file), { readOnly: true })
    try { await backup(db, join(target, file)) } finally { db.close() }
  }
  return target
}

// No URLs, paths or executable arguments from the web client.
export function createDesktopInstaller(appRoot, dirs, shutdown) {
  const pin = join(appRoot, 'windows-signer.txt')
  if (process.platform !== 'win32' || !existsSync(pin)) return null
  const signer = readFileSync(pin, 'utf8').trim()
  if (!/^[A-F0-9]{40}$/i.test(signer)) return null
  let started = false
  return async (version, stillAuthorized) => {
    if (started) throw Error('Installation en cours')
    started = true
    try {
      const release = await checkGithubUpdates(DEFAULT_UPDATER_CONFIG, globalThis.fetch, 'Windows')
      const setup = release.assets?.windowsSetup
      if (!release.updateAvailable || release.latestVersion !== version || !setup?.sha256 ||
          setup.name !== 'LogisProAfrica_Setup.exe') throw Error('Version indisponible')
      const { path } = await downloadAndVerifyAsset({
        downloadUrl: setup.downloadUrl, fileName: setup.name,
        expectedSha256: setup.sha256, destDir: join(dirs.root, 'updates')
      })
      await snapshotDesktop(dirs)
      if (!stillAuthorized()) throw Error('Session expirée')
      const ps = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
      await promisify(execFile)(ps, ['-NoProfile', '-NonInteractive', '-Command', `
        $ErrorActionPreference = 'Stop'
        $lock = [IO.File]::OpenRead($env:LOGIS_SETUP)
        try {
          $sig = Get-AuthenticodeSignature -LiteralPath $env:LOGIS_SETUP
          if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Thumbprint -ne $env:LOGIS_SIGNER) { throw 'Signature' }
          if ((Get-FileHash -LiteralPath $env:LOGIS_SETUP -Algorithm SHA256).Hash -ne $env:LOGIS_HASH) { throw 'SHA256' }
          Start-Process -FilePath $env:LOGIS_SETUP -ArgumentList '/SILENT','/NORESTART'
        } finally { $lock.Dispose() }
      `], { windowsHide: true, env: { ...process.env, LOGIS_SETUP: path, LOGIS_HASH: setup.sha256, LOGIS_SIGNER: signer } })
      setTimeout(() => shutdown('UPDATE'), 500)
    } catch (err) {
      started = false
      throw err
    }
  }
}
