// Compare the generated application with this checkout, including the local OCR runtime.
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const source = fileURLToPath(new URL('../public/', import.meta.url))

export function verifyAssets(target, { mobile = false } = {}) {
  const files = readdirSync(source, { recursive: true, withFileTypes: true })
    .filter(item => item.isFile()).map(item => join(item.parentPath, item.name).slice(source.length))
  for (const required of ['index.html','identity-parser.js','scan-engine.js',join('ocr','fra.traineddata.gz'),
    join('ocr','worker.min.js'),join('ocr','tesseract-core-lstm.wasm.js'),join('ocr','tesseract-core-simd-lstm.wasm.js')]) {
    if (!files.includes(required)) throw Error('Ressource source absente : ' + required)
  }
  for (const file of files) {
    const original = readFileSync(join(source, file))
    let packed = readFileSync(join(target, file))
    if (mobile && ['index.html', 'scanner.html'].includes(file)) {
      const script = '<script src="/mobile-api.js"></script>'
      if (!packed.includes(script)) throw Error('Configuration mobile absente dans ' + file)
      packed = Buffer.from(packed.toString().replace(script, ''))
    }
    if (!original.equals(packed)) throw Error('Ressource modifiée ou périmée : ' + file)
  }
  if (mobile) {
    const config = readFileSync(join(target, 'mobile-api.js'), 'utf8')
    const origin = new URL(process.env.LOGIS_API_BASE)
    if (origin.protocol !== 'https:' || !process.env.VERSION ||
        config !== 'window.LOGIS_API_BASE = ' + JSON.stringify(origin.origin) + '\nwindow.LOGIS_MOBILE_VERSION = ' + JSON.stringify(process.env.VERSION) + '\n')
      throw Error('Version ou origine de l’application mobile incohérente')
  }
  return files.length
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const count = verifyAssets(resolve(process.argv[2]), { mobile: process.argv.includes('--mobile') })
  console.log(count + ' ressources vérifiées, OCR inclus.')
}
