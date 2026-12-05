// Darwin hire server: one endpoint for the whole fleet.
//   POST /hire/<agent>   body = the file, x-darwin-filename header. Paid via x402.
import { appendFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import express from 'express'
import { paymentMiddleware, x402ResourceServer } from '@x402/express'
import { ExactEvmScheme } from '@x402/evm/exact/server'
import { HTTPFacilitatorClient } from '@x402/core/server'
import { privateKeyToAccount } from 'viem/accounts'
import type { Hex } from 'viem'
import { preserve } from './abxfs.ts'
import { resolveAgent } from './ens.ts'
import { speak } from './voice.ts'

try { process.loadEnvFile() } catch {}
const PORT = Number(process.env.PORT ?? 8787)
const FACILITATOR = process.env.DARWIN_FACILITATOR ?? 'https://facilitator.payai.network'
const NETWORK = 'eip155:8453'
const MAX_BYTES = 512 * 1024
const FLEET: Record<string, { price: string; genome?: any; alive?: boolean }> = JSON.parse(readFileSync(new URL('../fleet/agents.json', import.meta.url), 'utf8'))
const MIME: Record<string, string> = { html: 'text/html', htm: 'text/html', txt: 'text/plain', md: 'text/markdown', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }
const payTo = privateKeyToAccount(process.env.DARWIN_SERVER_PK as Hex).address
const RECEIPTS = new URL('../receipts/', import.meta.url)
mkdirSync(RECEIPTS, { recursive: true })

const agentOf = (path: string) => decodeURIComponent(path.split('/')[2] ?? '').toLowerCase()

// Retry safety: one job per (agent, file hash, payer). A retry after a slow upload gets the same
// receipt, unpaid, instead of a second job and a second charge. The hash is computed here, never trusted.
const done = new Map<string, any>()
const running = new Map<string, Promise<any>>()
const jobKey = (req: any) => `${agentOf(req.originalUrl)}:${createHash('sha256').update(req.body as Buffer).digest('hex')}:${String(req.headers['x-darwin-payer'] ?? '').toLowerCase()}`
const jobsFile = new URL('jobs.jsonl', RECEIPTS)
if (existsSync(jobsFile)) for (const l of readFileSync(jobsFile, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); if (r.jobKey) done.set(r.jobKey, r) }

// Check our own ENS records at boot: the server must agree with what clients will read.
for (const label of Object.keys(FLEET).filter((l) => FLEET[l].alive !== false)) {
  try {
    const a = await resolveAgent(`${label}.darwinfleet.eth`)
    const p = await a.payee(8453)
    if (p?.toLowerCase() !== payTo.toLowerCase()) console.warn(`! ${a.name}: ENS payee ${p} != server ${payTo}`)
    else console.log(`ENS ok: ${a.name} -> ${a.endpoint}`)
  } catch (e: any) { console.warn(`! ${label}.darwinfleet.eth: ${e.message}`) }
}

const server = new x402ResourceServer(new HTTPFacilitatorClient({ url: FACILITATOR })).register(NETWORK, new ExactEvmScheme())
server.onAfterSettle(async (ctx: any) => {
  appendFileSync(new URL('settlements.jsonl', RECEIPTS), JSON.stringify({ at: new Date().toISOString(), result: ctx.result, requirements: ctx.requirements }) + '\n')
})

const app = express()
app.set('trust proxy', 'loopback')

app.get('/', (_req, res) => {
  res.json({ fleet: 'darwinfleet.eth', service: 'make-it-permanent', agents: Object.keys(FLEET), hire: 'POST /hire/<agent> with the file as the body. Find agents by ENS name, not by this URL.' })
})

app.use('/hire/:agent', (req, res, next) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST the file' })
  if (!FLEET[agentOf(req.originalUrl)]) return res.status(404).json({ error: 'no such agent in the fleet' })
  if (FLEET[agentOf(req.originalUrl)].alive === false) return res.status(410).json({ error: 'this agent is extinct; pick a living one at darwinfleet.eth' })
  const len = Number(req.headers['content-length'] ?? 0)
  if (!len) return res.status(400).json({ error: 'empty body' })
  if (len > MAX_BYTES) return res.status(413).json({ error: `max ${MAX_BYTES} bytes` })
  next()
})

app.use('/hire/:agent', express.raw({ type: () => true, limit: MAX_BYTES }), async (req, res, next) => {
  if (!req.headers['x-darwin-payer']) return next()
  const key = jobKey(req)
  const prior = done.get(key) ?? (running.has(key) ? await running.get(key)!.catch(() => null) : null)
  if (prior) return res.json({ ...prior, reused: true })
  next()
})

// First job free: one per wallet and one per IP, at most FREE_JOBS in all. The payer header is not signed, so the
// caps are what bound abuse; ABX FS gas is sponsored, so a free job costs the fleet nothing but a queue slot.
const FREE_JOBS = Number(process.env.DARWIN_FREE_JOBS ?? 25)
const freeFile = new URL('free.jsonl', RECEIPTS)
const freeUsed = new Set<string>(existsSync(freeFile) ? readFileSync(freeFile, 'utf8').split('\n').filter(Boolean).flatMap((l) => { const r = JSON.parse(l); return [r.payer, r.ip] }) : [])
let freeCount = existsSync(freeFile) ? readFileSync(freeFile, 'utf8').split('\n').filter(Boolean).length : 0
app.use('/hire/:agent', (req: any, _res, next) => {
  const payer = String(req.headers['x-darwin-payer'] ?? '').toLowerCase()
  // Only cloudflared reaches us, and Cloudflare overwrites CF-Connecting-IP with the real client address.
  const peer = String(req.socket.remoteAddress ?? '')
  const cf = String(req.headers['cf-connecting-ip'] ?? '')
  const ip = /^(127\.|::1$|::ffff:127\.)/.test(peer) && /^[0-9a-f:.]{3,45}$/i.test(cf) ? cf : peer
  if (!/^0x[0-9a-f]{40}$/.test(payer) || req.headers['payment-signature'] || req.headers['x-payment']) return next()
  if (freeCount >= FREE_JOBS || freeUsed.has(payer) || freeUsed.has(ip)) return next()
  freeCount++; freeUsed.add(payer); freeUsed.add(ip); req.darwinFreeIp = ip
  appendFileSync(freeFile, JSON.stringify({ at: new Date().toISOString(), payer, ip, agent: agentOf(req.originalUrl) }) + '\n')
  req.darwinFree = true
  next()
})

const paid = paymentMiddleware({
  'POST /hire/*': {
    accepts: [{
      scheme: 'exact',
      network: NETWORK,
      payTo,
      price: (ctx: any) => FLEET[agentOf(ctx.path)]?.price ?? '$0.01',
      maxTimeoutSeconds: 600,
    }],
    description: 'Make it permanent: your file on ABX FS (Base), with a permanent link.',
    mimeType: 'application/json',
  },
}, server)
app.use((req: any, res, next) => req.darwinFree ? next() : paid(req, res, next))

// One job at a time: one creator wallet, one serialized write sequence.
let queue: Promise<unknown> = Promise.resolve()

app.post('/hire/:agent', async (req: any, res) => {
  const agent = agentOf(req.originalUrl)
  const filename = String(req.headers['x-darwin-filename'] ?? 'index.html').replace(/[^\w.\-]/g, '_').slice(0, 80) || 'index.html'
  const bytes = new Uint8Array(req.body as Buffer)
  const started = new Date().toISOString()
  const key = req.headers['x-darwin-payer'] ? jobKey(req) : null
  const job = queue.then(() => preserve(bytes, filename, `darwin/${agent}/${started}`))
  queue = job.catch(() => {})
  const result = job.then(async (p) => ({
      agent: `${agent}.darwinfleet.eth`,
      service: 'make-it-permanent',
      file: filename,
      bytes: bytes.length,
      link: p.link,
      page: p.page,
      abxfs: { chainId: p.chainId, org: p.org, projectId: p.projectId, root: p.root, txs: p.txs },
      fileSha256: createHash('sha256').update(bytes).digest('hex'),
      price: req.darwinFree ? '$0' : FLEET[agent].price,
      ...(req.darwinFree ? { free: true } : {}),
      payTo,
      at: started,
      says: FLEET[agent].genome ? (await speak(FLEET[agent].genome, { kind: 'job', bytes: bytes.length, mime: MIME[filename.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream' }, Object.keys(FLEET))).line : undefined,
      ...(key ? { jobKey: key } : {}),
  }))
  if (key) running.set(key, result)
  try {
    const receipt = await result
    if (key) done.set(key, receipt)
    appendFileSync(jobsFile, JSON.stringify(receipt) + '\n')
    res.json(receipt)
  } catch (e: any) {
    console.error('job failed', e)
    if (req.darwinFree) { freeCount--; freeUsed.delete(String(req.headers['x-darwin-payer']).toLowerCase()); freeUsed.delete(req.darwinFreeIp) }
    res.status(500).json({ error: 'preservation failed; you were not charged' })
  } finally {
    if (key) running.delete(key)
  }
})

// Loopback only: cloudflared is the one way in, so CF-Connecting-IP can't be forged from the network.
app.listen(PORT, '127.0.0.1', () => console.log(`darwin on 127.0.0.1:${PORT}, payTo ${payTo}, facilitator ${FACILITATOR}`))
app.listen(PORT, '::1')
