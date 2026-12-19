// Desktop mode entry point for ImmoVia - standalone server runner
import { createServer } from 'node:http'
import { application } from './server.mjs'

const HOST = process.env.HOST || '127.0.0.1'
const PORT = Number.parseInt(process.env.PORT || '5173', 10)
const DB_PATH = process.env.DB_PATH || 'agency.sqlite'

async function startDesktop() {
  const { respond, close } = await application(DB_PATH, false, null, true)
  const server = createServer((req, res) => {
    respond(req, res).catch(err => {
      console.error('Handler error:', err)
      if (!res.headersSent) {
        const status = err.status || 500
        res.statusCode = status
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.end(JSON.stringify({ error: err.status ? err.message : 'Erreur interne.' }))
      } else {
        res.end()
      }
    })
  })
  const shutdown = () => {
    server.close(() => {
      try { close() } catch {}
      process.exit(0)
    })
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
  server.listen(PORT, HOST, () => {
    console.log(`📂 Base de données: ${DB_PATH}`)
    console.log(`🌐 Serveur démarré: http://${HOST}:${PORT}`)
    console.log(`🚀 Mode bureau - arrêt avec Ctrl+C`)
  })
}

startDesktop().catch(err => {
  console.error('❌ Erreur de démarrage:', err.message)
  process.exit(1)
})