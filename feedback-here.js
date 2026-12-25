// While testing at home (`npm run dev`, `npm run playtest`), feedback lands in the feedback/ folder on this computer.
// It also gets every round's notes, which the published site never sends.
import fs from 'node:fs'
import { clean } from './api/_clean.js'

export const feedbackHere = () => {
  const listen = (server) => {
    server.middlewares.use('/api/feedback', (request, response) => {
      const done = (status) => { response.statusCode = status; response.end() }
      if (request.method !== 'POST') return done(405)
      const parts = []
      request.on('data', (part) => parts.push(part))
      request.on('end', () => {
        try {
          const body = JSON.parse(Buffer.concat(parts).toString('utf8'))
          const lines = [...clean(body), ...(Array.isArray(body.rounds) ? body.rounds.map((round) => ({ ...round, site: body.site, round: true })) : [])]
          fs.mkdirSync('feedback', { recursive: true })
          fs.appendFileSync('feedback/notes.jsonl', lines.map((line) => JSON.stringify(line) + '\n').join(''))
          done(204)
        } catch { done(400) }
      })
    })
  }
  return { name: 'heardle-feedback-here', configureServer: listen, configurePreviewServer: listen }
}
