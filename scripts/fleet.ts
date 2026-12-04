// Fleet lifecycle, run by hand. Every write goes through the official CLIs (abx for the token,
// scripts/ens.ts for ENS). Without --send it only plans and simulates.
//   tsx scripts/fleet.ts birth <label> '<genome json>' [--send]   mint a token, set its genome + face, give it a subname
//   tsx scripts/fleet.ts adopt <label> '<genome json>' [--send]   same, for an agent whose subname already exists (kestrel)
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFileSync, writeFileSync, appendFileSync, existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { draw, toWebp, extinctWebp, artPng, artWebp, MAX_ART, type Genome } from '../src/art.ts'
import { speak, checkName, checkMotto } from '../src/voice.ts'

process.loadEnvFile()
const run = promisify(execFile)
const ROOT = new URL('..', import.meta.url).pathname
export const TOKEN = '0xfaA8BD81fdBE4c70ef37dA3E5185238F1e6d6443'
const CHAIN = process.env.DARWIN_TOKEN_CHAIN ?? 'base'
const ENDPOINT_BASE = process.env.DARWIN_PUBLIC_URL ?? 'https://darwin.isgenerativeartdead.com'
const AGENT_WALLET = '0xe5eD68d122629d6E28C31661527bE0E37D3098aA'
const send = process.argv.includes('--send')
const FLEET_FILE = join(ROOT, 'fleet/agents.json')
const EVENTS = join(ROOT, 'fleet/events.jsonl')

type Agent = { price: string; tokenId?: string; genome?: Genome; alive?: boolean; born?: string; died?: string; firstWords?: string }
const fleet = (): Record<string, Agent> => JSON.parse(readFileSync(FLEET_FILE, 'utf8'))
const saveFleet = (f: Record<string, Agent>) => writeFileSync(FLEET_FILE, JSON.stringify(f, null, 2) + '\n')
const event = (e: Record<string, unknown>) => appendFileSync(EVENTS, JSON.stringify({ at: new Date().toISOString(), ...e }) + '\n')

async function abx(args: string[]) {
  const { stdout, stderr } = await run('abx', args, { cwd: ROOT, env: { ...process.env, ABX_CHAIN: CHAIN }, maxBuffer: 16 << 20, timeout: 300_000 })
  return { stdout, stderr }
}

export function validate(label: string, g: Genome) {
  const err = checkName(label) ?? checkMotto(g.motto)
  if (err) throw new Error(err)
  if (g.name !== label) throw new Error('genome.name must equal the label')
  if (!Array.isArray(g.genes) || g.genes.length !== 8 || g.genes.some((x) => !Number.isInteger(x) || x < 0 || x > 99)) throw new Error('genes: 8 integers 0-99 (hue, body, eyes, mouth, crest, swagger, warmth, wordiness)')
  if (!Number.isInteger(g.price) || g.price < 1 || g.price > 10) throw new Error('price: 1-10 cents')
}

const tokenRef = (id: string) => `eip155:8453/erc721:${TOKEN}/${id}`

// The portrait: founders' are already drawn; a newborn's is drawn now (~2 min, ChatGPT via Codex).
async function ensureArt(g: Genome) {
  if (existsSync(artWebp(g.name))) return console.log(`  art: ${artWebp(g.name)} (${statSync(artWebp(g.name)).size} B)`)
  if (existsSync(artPng(g.name))) await toWebp(g.name)
  else { console.log('  drawing portrait from genome + parents (~2 min)...'); await draw(g) }
  console.log(`  art: ${artWebp(g.name)} (${statSync(artWebp(g.name)).size} B)`)
}

// Mint, then write genome, alive, art, name and the thumbnail. Returns the token id.
async function makeToken(label: string, g: Genome): Promise<string> {
  if (statSync(artWebp(label)).size > MAX_ART) throw new Error('art over one chunk')
  if (!send) {
    console.log(`  would mint a token in ${TOKEN} to ${AGENT_WALLET}, then set genome, alive=true, art, name, image`)
    return '?'
  }
  // DARWIN_RESUME_ID=<id> finishes a token that was minted but not set up (a run that stopped after the mint).
  let id = process.env.DARWIN_RESUME_ID
  if (!id) {
    const m = await abx(['mint', TOKEN, '--to', AGENT_WALLET, '--embedded', '--json'])
    const out = m.stdout.slice(m.stdout.indexOf('{'), m.stdout.lastIndexOf('}') + 1)
    id = String(JSON.parse(out).tokenIds[0])
    console.log(`  minted token #${id}`)
  } else console.log(`  resuming token #${id}`)
  await abx(['configure-param', TOKEN, id, 'genome', JSON.stringify(g), '--embedded'])
  await abx(['configure-param', TOKEN, id, 'alive', 'true', '--embedded'])
  await abx(['configure-param', TOKEN, id, 'art', '--file', artWebp(label), '--embedded'])
  await abx(['set-field', TOKEN, '--field', 'name', '--text', `${label}.darwinfleet.eth`, '--token', id, '--embedded'])
  await abx(['set-field', TOKEN, '--field', 'image', '--file', artWebp(label), '--token', id, '--embedded'])
  console.log(`  token #${id}: genome, art, name, image set`)
  return id
}

// Retire a token's look: alive=false (the live card greys and stamps itself) and the stamped grey thumbnail.
export async function markExtinct(id: string, g: Genome) {
  await abx(['configure-param', TOKEN, id, 'alive', 'false', '--embedded'])
  await abx(['set-field', TOKEN, '--field', 'image', '--file', await extinctWebp(g), '--token', id, '--embedded'])
}

async function ens(args: string[]) {
  const { stdout } = await run(join(ROOT, 'node_modules/.bin/tsx'), [join(ROOT, 'scripts/ens.ts'), ...args, ...(send ? ['--send'] : [])], { cwd: ROOT, maxBuffer: 4 << 20, timeout: 300_000 })
  process.stdout.write(stdout.split('\n').filter((l) => /simulated|success|reverted|etherscan/.test(l)).map((l) => '  ' + l).join('\n') + '\n')
}

async function bring(label: string, genomeJson: string, mode: 'birth' | 'adopt') {
  const g: Genome = JSON.parse(genomeJson)
  validate(label, g)
  const f = fleet()
  if (mode === 'birth' && f[label]?.tokenId) throw new Error(`${label} already exists`)
  console.log(`${mode} ${label}.darwinfleet.eth  (price ${g.price}c, gen ${g.gen}, parents ${g.parents.join(' + ') || 'founder'})`)

  const names = [...new Set([...Object.keys(f), label])]
  const { line, source } = await speak(g, { kind: 'birth', parents: g.parents }, names)
  console.log(`  first words (${source}): "${line}"`)

  await ensureArt(g)
  const id = await makeToken(label, g)
  const extra = {
    description: line,
    avatar: tokenRef(id),
    context: { token: tokenRef(id), gen: g.gen, parents: g.parents, priceCents: g.price, status: 'alive', motto: g.motto },
  }
  if (mode === 'birth') await ens(['spawn', label, `${ENDPOINT_BASE}/hire/${label}`, JSON.stringify(extra)])
  else await ens(['records', label, JSON.stringify(extra)])

  if (!send) return console.log('  (dry run: nothing sent; add --send)')
  f[label] = { ...(f[label] ?? {}), price: `$${(g.price / 100).toFixed(2)}`, tokenId: id, genome: g, alive: true, born: new Date().toISOString(), firstWords: line }
  saveFleet(f)
  event({ type: mode, agent: label, tokenId: id, parents: g.parents, line })
  console.log(`  done. restart the server so it serves ${label}.`)
}

const [cmd, a, b] = process.argv.slice(2).filter((x) => x !== '--send')
if (import.meta.url === `file://${process.argv[1]}`) {
  if (cmd === 'birth' || cmd === 'adopt') await bring(a, b, cmd)
  else console.log("usage: birth|adopt <label> '<genome json>' [--send]")
}
