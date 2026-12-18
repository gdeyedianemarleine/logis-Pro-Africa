// LOGIS PRO AFRICA V3.0 — Client API freeLLMAPI (wrapper pour IA locale)
// Zero external dependencies — vanilla Node.js 24

const DEFAULT_FRELLMAPI_HOST = '127.0.0.1'
const DEFAULT_FRELLMAPI_PORT = 9090
const DEFAULT_TIMEOUT_MS = 30000

function buildFreellmapiUrl(host = DEFAULT_FRELLMAPI_HOST, port = DEFAULT_FRELLMAPI_PORT, path = '/api/chat/completions') {
  const safeHost = host.replace(/^https?:\/\//, '').split(':')[0]
  const safePort = Math.max(1, Math.min(65535, Number(port) || DEFAULT_FRELLMAPI_PORT))
  const safePath = path.startsWith('/') ? path : `/${path}`
  return `http://${safeHost}:${safePort}${safePath}`
}

export async function checkFreellmapiHealth({ host, port, timeout = DEFAULT_TIMEOUT_MS } = {}) {
  const url = buildFreellmapiUrl(host, port)
  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), timeout)
    const resp = await fetch(url, { method: 'GET', signal: controller.signal })
    clearTimeout(timeoutId)
    return {
      ok: resp.ok,
      status: resp.status,
      headers: Object.fromEntries(resp.headers.entries())
    }
  } catch (err) {
    return { ok: false, error: err.message, code: err.name }
  }
}

export async function freellmapiChat({
  messages,
  host = DEFAULT_FRELLMAPI_HOST,
  port = DEFAULT_FRELLMAPI_PORT,
  model,
  maxTokens = 2048,
  temperature = 0.7,
  timeout = DEFAULT_TIMEOUT_MS
}) {
  if (!messages || !Array.isArray(messages) || messages.length === 0) {
    throw new Error('messages est requis et doit être un tableau non vide.')
  }

  const url = buildFreellmapiUrl(host, port)
  const body = {
    model: model || 'llama3:latest',
    messages,
    max_tokens: maxTokens,
    temperature
  }

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeout)

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(body)
    })
    clearTimeout(timeoutId)

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '')
      throw new Error(`freeLLMAPI API error (${resp.status}): ${errText}`)
    }

    const data = await resp.json()
    return {
      success: true,
      usage: data.usage || {},
      choices: data.choices || [],
      message: data.choices?.[0]?.message || {}
    }
  } catch (err) {
    clearTimeout(timeoutId)
    if (err.name === 'AbortError') {
      throw new Error(`Temps d'attente dépassé (${timeout}ms).`)
    }
    throw err
  }
}

export async function freellmapiEmbeddings({
  input,
  host = DEFAULT_FRELLMAPI_HOST,
  port = DEFAULT_FRELLMAPI_PORT,
  model,
  timeout = DEFAULT_TIMEOUT_MS
}) {
  if (!input) throw new Error('input est requis.')

  const url = buildFreellmapiUrl(host, port, '/api/embeddings')
  const body = {
    model: model || 'nomic-embed-text:latest',
    input
  }

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeout)

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(body)
    })
    clearTimeout(timeoutId)

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '')
      throw new Error(`freeLLMAPI API error (${resp.status}): ${errText}`)
    }

    const data = await resp.json()
    return {
      success: true,
      embeddings: data.data?.map(d => d.embedding) || [],
      data
    }
  } catch (err) {
    clearTimeout(timeoutId)
    if (err.name === 'AbortError') {
      throw new Error(`Temps d'attente dépassé (${timeout}ms).`)
    }
    throw err
  }
}

export async function freellmapiListModels({ host, port, timeout = DEFAULT_TIMEOUT_MS } = {}) {
  const url = buildFreellmapiUrl(host, port, '/api/tags')
  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), timeout)
    const resp = await fetch(url, { method: 'GET', signal: controller.signal })
    clearTimeout(timeoutId)

    if (!resp.ok) {
      return { models: [], error: `API error ${resp.status}` }
    }

    const data = await resp.json()
    return {
      models: data.models?.map(m => ({
        name: m.name,
        size: m.size,
        modifiedAt: m.modified_at,
        digest: m.digest,
        parameters: m.parameters,
        quantization: m.quantization
      })) || [],
      success: true
    }
  } catch (err) {
    return { models: [], error: err.message }
  }
}

export async function loadFreellmapiConfig(envPath) {
  const fs = await import('node:fs/promises')
  try {
    const content = await fs.readFile(envPath, 'utf8')
    const result = {}
    for (const line of content.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const idx = trimmed.indexOf('=')
      if (idx > 0) {
        const key = trimmed.slice(0, idx).trim()
        let value = trimmed.slice(idx + 1).trim()
        if ((value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1)
        }
        result[key] = value
      }
    }
    return result
  } catch {
    return {}
  }
}

export async function loadFreellmapiEnv(envPath) {
  if (!envPath) throw new Error('envPath est requis')
  const fs = await import('node:fs/promises')
  try {
    const content = await fs.readFile(envPath, 'utf8')
    const result = {}
    for (const line of content.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const idx = trimmed.indexOf('=')
      if (idx > 0) {
        const key = trimmed.slice(0, idx).trim()
        let value = trimmed.slice(idx + 1).trim()
        if ((value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1)
        }
        result[key] = value
      }
    }
    return result
  } catch {
    return {}
  }
}

export class FreellmapiClient {
  constructor({ host = DEFAULT_FRELLMAPI_HOST, port = DEFAULT_FRELLMAPI_PORT, timeout = DEFAULT_TIMEOUT_MS } = {}) {
    this.host = host
    this.port = port
    this.timeout = timeout
    this.baseUrl = buildFreellmapiUrl(host, port)
  }

  get config() {
    return { host: this.host, port: this.port, baseUrl: this.baseUrl, timeout: this.timeout }
  }

  async chat(options) {
    return freellmapiChat({
      host: this.host,
      port: this.port,
      timeout: this.timeout,
      ...options
    })
  }

  async embeddings(options) {
    return freellmapiEmbeddings({
      host: this.host,
      port: this.port,
      timeout: this.timeout,
      ...options
    })
  }

  async listModels() {
    return freellmapiListModels({
      host: this.host,
      port: this.port,
      timeout: this.timeout
    })
  }

  async health() {
    return checkFreellmapiHealth({
      host: this.host,
      port: this.port,
      timeout: this.timeout
    })
  }
}