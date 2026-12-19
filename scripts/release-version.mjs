import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const format = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
export function versionCode(version) {
  if (!format.test(version)) throw Error('Version stable X.Y.Z attendue')
  const [major, minor, patch] = version.split('.').map(Number)
  const code = major * 1e6 + minor * 1e3 + patch
  if (minor > 999 || patch > 999 || code + 30000 > 2100000000)
    throw Error('Version incompatible avec le versionCode Android')
  return code
}

export function nextVersion(base, tags) {
  let next = versionCode(base) + 1
  for (const tag of tags) {
    if (!tag.startsWith('v') || !format.test(tag.slice(1))) continue
    next = Math.max(next, versionCode(tag.slice(1)) + 1)
  }
  const result = [Math.floor(next / 1e6), Math.floor(next / 1e3) % 1000, next % 1000].join('.')
  versionCode(result)
  return result
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const requested = process.argv[2]
  if (requested) {
    versionCode(requested)
    console.log(requested)
  } else {
    const tags = execFileSync('git', ['tag', '--list', 'v*'], { encoding: 'utf8' }).split('\n')
    const base = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version
    console.log(nextVersion(base, tags))
  }
}
