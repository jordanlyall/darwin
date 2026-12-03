// Darwin hire server: one endpoint for the whole fleet.
//   POST /hire/<agent>   body = the file, x-darwin-filename header. Paid via x402.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import express from 'express'
import { paymentMiddleware, x402ResourceServer } from '@x402/express'
import { ExactEvmScheme } from '@x402/evm/exact/server'
import { HTTPFacilitatorClient } from '@x402/core/server'
import { privateKeyToAccount } from 'viem/accounts'
import type { Hex } from 'viem'
import { preserve } from './abxfs.ts'
import { resolveAgent } from './ens.ts'

try { process.loadEnvFile() } catch {}
const PORT = Number(process.env.PORT ?? 8787)
const FACILITATOR = process.env.DARWIN_FACILITATOR ?? 'https://facilitator.payai.network'
const NETWORK = 'eip155:8453'
const MAX_BYTES = 512 * 1024
const FLEET: Record<string, { price: string }> = JSON.parse(readFileSync(new URL('../fleet/agents.json', import.meta.url), 'utf8'))
const payTo = privateKeyToAccount(process.env.DARWIN_SERVER_PK as Hex).address
const RECEIPTS = new URL('../receipts/', import.meta.url)
mkdirSync(RECEIPTS, { recursive: true })

const agentOf = (path: string) => decodeURIComponent(path.split('/')[2] ?? '').toLowerCase()

// Check our own ENS records at boot: the server must agree with what clients will read.
for (const label of Object.keys(FLEET)) {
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
app.set('trust proxy', true)

app.get('/', (_req, res) => {
  res.json({ fleet: 'darwinfleet.eth', service: 'make-it-permanent', agents: Object.keys(FLEET), hire: 'POST /hire/<agent> with the file as the body. Find agents by ENS name, not by this URL.' })
})

app.use('/hire/:agent', (req, res, next) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST the file' })
  if (!FLEET[agentOf(req.originalUrl)]) return res.status(404).json({ error: 'no such agent in the fleet' })
  const len = Number(req.headers['content-length'] ?? 0)
  if (!len) return res.status(400).json({ error: 'empty body' })
  if (len > MAX_BYTES) return res.status(413).json({ error: `max ${MAX_BYTES} bytes` })
  next()
})

app.use(paymentMiddleware({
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
}, server))

// One job at a time: one creator wallet, one serialized write sequence.
let queue: Promise<unknown> = Promise.resolve()

app.post('/hire/:agent', express.raw({ type: () => true, limit: MAX_BYTES }), async (req, res) => {
  const agent = agentOf(req.originalUrl)
  const filename = String(req.headers['x-darwin-filename'] ?? 'index.html').replace(/[^\w.\-]/g, '_').slice(0, 80) || 'index.html'
  const bytes = new Uint8Array(req.body as Buffer)
  const started = new Date().toISOString()
  const job = queue.then(() => preserve(bytes, filename, `darwin/${agent}/${started}`))
  queue = job.catch(() => {})
  try {
    const p = await job
    const receipt = {
      agent: `${agent}.darwinfleet.eth`,
      service: 'make-it-permanent',
      file: filename,
      bytes: bytes.length,
      link: p.link,
      page: p.page,
      abxfs: { chainId: p.chainId, org: p.org, projectId: p.projectId, root: p.root, txs: p.txs },
      at: started,
    }
    appendFileSync(new URL('jobs.jsonl', RECEIPTS), JSON.stringify(receipt) + '\n')
    res.json(receipt)
  } catch (e: any) {
    console.error('job failed', e)
    res.status(500).json({ error: 'preservation failed; you were not charged' })
  }
})

app.listen(PORT, () => console.log(`darwin on :${PORT}, payTo ${payTo}, facilitator ${FACILITATOR}`))
