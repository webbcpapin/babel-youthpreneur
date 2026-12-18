import { readParticipantArchive } from '../server/participant-results.mjs'

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0')
  res.setHeader('Pragma', 'no-cache')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ ok: false, error: 'Gunakan POST.' })
  }
  let body
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body } catch { return res.status(400).json({ ok:false, error:'Permintaan tidak valid.' }) }
  const result = await readParticipantArchive(body?.session_token)
  return res.status(result.status).json(result.body)
}
