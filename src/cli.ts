// darwin hire <agent.darwinfleet.eth> <file>
// Everything about the agent (endpoint, chain, token, payee) comes from ENS.
import { readFileSync, writeFileSync, mkdirSync, existsSync, appendFileSync, chmodSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join, basename, extname } from 'node:path'
import { createPublicClient, http, erc20Abi, formatUnits, getAddress, type Hex } from 'viem'
import { base } from 'viem/chains'
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts'
import { x402Client, wrapFetchWithPayment, decodePaymentResponseHeader } from '@x402/fetch'
import { ExactEvmScheme } from '@x402/evm/exact/client'
import { resolveAgent } from './ens.ts'

const MAX_USD = process.env.DARWIN_MAX_USD ?? '0.10'
const DAILY_USD = Number(process.env.DARWIN_DAILY_USD ?? '1.00')
const CLIENT_VERSION = 'darwin-cli/1.1'
const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'
const DIR = join(homedir(), '.darwin')
const SPEND = join(DIR, 'spend.jsonl')
const qr = createRequire(import.meta.url)('qrcode-terminal')

function privateDir() {
  mkdirSync(DIR, { recursive: true, mode: 0o700 })
  chmodSync(DIR, 0o700)
}

// USDC (6 decimals) spent today, from the local spend log every paid hire appends to.
function spentToday(): number {
  if (!existsSync(SPEND)) return 0
  const day = new Date().toISOString().slice(0, 10)
  return readFileSync(SPEND, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
    .filter((r) => String(r.at).startsWith(day)).reduce((a, r) => a + Number(r.amount) / 1e6, 0)
}

async function usdcBalance(addr: `0x${string}`) {
  return createPublicClient({ chain: base, transport: http() }).readContract({ address: USDC_BASE, abi: erc20Abi, functionName: 'balanceOf', args: [addr] })
}

// EIP-681 link: a phone wallet opens a USDC transfer on Base with the address and amount filled in.
function fundingQR(addr: string, cents = 10) {
  const link = `ethereum:${USDC_BASE}@8453/transfer?address=${addr}&uint256=${cents * 10000}`
  console.log(`\nScan with a phone wallet to send ${(cents / 100).toFixed(2)} USDC on Base to ${addr}:\n`)
  qr.generate(link, { small: true })
  console.log(link)
}
const TYPES: Record<string, string> = { '.html': 'text/html', '.htm': 'text/html', '.txt': 'text/plain', '.md': 'text/markdown', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' }

function wallet() {
  if (process.env.DARWIN_PK) return privateKeyToAccount(process.env.DARWIN_PK as Hex)
  privateDir()
  const f = join(DIR, 'key')
  if (!existsSync(f)) {
    writeFileSync(f, generatePrivateKey() + '\n', { mode: 0o600 })
    console.log(`made a new wallet for Darwin jobs at ${f}`)
  }
  return privateKeyToAccount(readFileSync(f, 'utf8').trim() as Hex)
}

async function hire(name: string, file: string) {
  if (!name || !file) throw new Error('usage: darwin hire <agent.darwinfleet.eth> <file>')
  const bytes = readFileSync(file)

  console.log(`resolving ${name} from ENS...`)
  const agent = await resolveAgent(name)
  const payees = new Map<number, string>()
  for (const p of agent.prefs) { const a = await agent.payee(p.chainId); if (a) payees.set(p.chainId, a.toLowerCase()) }
  console.log(`  endpoint  ${agent.endpoint}`)
  for (const p of agent.prefs) console.log(`  pays in   ${p.token} on eip155:${p.chainId} to ${payees.get(p.chainId) ?? '(no payee in ENS)'}`)

  const signer = wallet()
  let broke = false
  const usdcPref = agent.prefs.find((p) => p.chainId === 8453)
  if (usdcPref) {
    const bal = await createPublicClient({ chain: base, transport: http() }).readContract({ address: usdcPref.token, abi: erc20Abi, functionName: 'balanceOf', args: [signer.address] })
    console.log(`  your wallet ${signer.address} has ${formatUnits(bal, 6)} USDC on Base`)
    if (bal === 0n) { broke = true; console.log(`  no USDC yet: asking for your free first job`) }
  }
  const today = spentToday()
  if (today + Number(MAX_USD) > DAILY_USD) throw new Error(`daily cap: spent $${today.toFixed(2)} today of $${DAILY_USD.toFixed(2)} (set DARWIN_DAILY_USD to change)`)
  const jobKey = createHash('sha256').update(bytes).digest('hex')
  let terms: any = null

  const client = new x402Client()
  client.register('eip155:*', new ExactEvmScheme(signer))
  client.setSpendControls({ maxAmountPerPayment: `$${MAX_USD}` })
  // Only pay what ENS says: same chain, same token, same payee.
  client.registerPolicy((_v, reqs) => reqs.filter((r) => {
    const chainId = Number(String(r.network).split(':')[1])
    const pref = agent.prefs.find((p) => p.chainId === chainId)
    const ok = !!pref && getAddress(r.asset) === pref.token && r.payTo.toLowerCase() === payees.get(chainId)
    if (!ok) console.log(`  refusing a payment option ENS does not name: ${r.network} ${r.asset} -> ${r.payTo}`)
    else terms ??= { scheme: r.scheme, network: r.network, asset: r.asset, amount: r.amount, payTo: r.payTo }
    return ok
  }))
  const pay = wrapFetchWithPayment(fetch, client)

  console.log(`sending ${basename(file)} (${bytes.length} bytes)... this takes a minute while it is written on chain`)
  const res = await (broke ? fetch : pay)(agent.endpoint, {
    method: 'POST',
    headers: { 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'x-darwin-filename': basename(file), 'x-darwin-payer': signer.address, 'x-darwin-job': jobKey },
    body: bytes,
  })
  const body = await res.json().catch(() => ({}))
  if (res.status === 402) {
    console.log(`\nYour free first job is used up (or the free ones ran out). Fund this wallet with a little USDC on Base:`)
    fundingQR(signer.address)
    console.log(`\nThen run this again.`)
    process.exit(2)
  }
  if (!res.ok) throw new Error(`${res.status}: ${JSON.stringify(body)}`)
  const header = res.headers.get('PAYMENT-RESPONSE') ?? res.headers.get('X-PAYMENT-RESPONSE')
  const settle = header ? decodePaymentResponseHeader(header) : null
  const receipt = {
    ...body,
    payment: settle,
    terms,
    resolvedFrom: { name: agent.name, endpoint: agent.endpoint, paymentPreferences: agent.prefs, payees: Object.fromEntries(payees), at: new Date().toISOString() },
    client: { version: CLIENT_VERSION, maxPerPaymentUsd: MAX_USD, dailyCapUsd: DAILY_USD, fileSha256: jobKey },
  }
  if (settle?.transaction && terms && !body.reused) appendFileSync(SPEND, JSON.stringify({ at: new Date().toISOString(), agent: agent.name, amount: terms.amount, tx: settle.transaction }) + '\n')

  mkdirSync('darwin-receipts', { recursive: true })
  const out = join('darwin-receipts', `${agent.name}-${Date.now()}.json`)
  writeFileSync(out, JSON.stringify(receipt, null, 2) + '\n')
  if (body.reused) console.log(`\nalready done: you sent this exact file before, so here is the same link (no new charge)`)
  if (body.free) console.log(`\nfirst job free, on the fleet`)
  if (body.says) console.log(`\n${String(body.agent).split('.')[0]}: "${body.says}"`)
  console.log(`\npermanent link  ${body.link}`)
  console.log(`project page    ${body.page}`)
  if (settle?.transaction) console.log(`payment         https://basescan.org/tx/${settle.transaction}`)
  console.log(`receipt         ${out}`)
}

const [cmd, ...args] = process.argv.slice(2)
try {
  if (cmd === 'hire') await hire(args[0], args[1])
  else if (cmd === 'resolve') console.log(await resolveAgent(args[0]))
  else if (cmd === 'wallet') { const a = wallet().address; console.log(`your Darwin wallet: ${a}  (key in ${DIR})`); fundingQR(a) }
  else if (cmd === 'balance') { const a = wallet().address; console.log(`${a}: ${formatUnits(await usdcBalance(a), 6)} USDC on Base, $${spentToday().toFixed(2)} spent today of $${DAILY_USD.toFixed(2)} cap`) }
  else console.log('usage: darwin hire <agent.darwinfleet.eth> <file> | wallet | balance | resolve <name>')
} catch (e: any) {
  console.error(`darwin: ${e.message ?? e}`)
  process.exit(1)
}
