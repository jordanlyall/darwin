// One round of selection, run by hand. Ranks the living agents by paid jobs (revenue breaks ties), retires the
// weakest, and breeds the two fittest into a new agent. Without --send it only prints the plan.
//   tsx scripts/cull.ts [--send] [--no-death] [--no-birth]
import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'
import { speak } from '../src/voice.ts'
import { describe, type Genome } from '../src/art.ts'
import { markExtinct, validate } from './fleet.ts'

process.loadEnvFile()
const run = promisify(execFile)
const ROOT = new URL('..', import.meta.url).pathname
const send = process.argv.includes('--send')
const FLEET_FILE = join(ROOT, 'fleet/agents.json')
const EVENTS = join(ROOT, 'fleet/events.jsonl')

type Agent = { price: string; tokenId?: string; genome?: Genome; alive?: boolean; born?: string; died?: string; firstWords?: string; epitaph?: string }
const fleet = (): Record<string, Agent> => JSON.parse(readFileSync(FLEET_FILE, 'utf8'))

// Fitness: paid jobs from the server's own receipts.
function scores(f: Record<string, Agent>) {
  const cents = (a: string) => Math.round(parseFloat(String(f[a]?.price ?? '0').replace('$', '')) * 100) || 0
  const jobs: Record<string, { jobs: number; cents: number }> = {}
  const file = join(ROOT, 'receipts/jobs.jsonl')
  if (existsSync(file)) for (const l of readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(l); const a = String(r.agent).split('.')[0]
    jobs[a] ??= { jobs: 0, cents: 0 }; jobs[a].jobs++; jobs[a].cents += r.price ? Math.round(parseFloat(String(r.price).replace('$', '')) * 100) : cents(a)
  }
  return Object.entries(f).filter(([, a]) => a.alive !== false && a.genome)
    .map(([name, a]) => ({ name, a, ...(jobs[name] ?? { jobs: 0, cents: 0 }) }))
    .sort((x, y) => y.jobs - x.jobs || y.cents - x.cents || String(x.a.born).localeCompare(String(y.a.born)))
}

// Children are named after real finches and songbirds, first unused wins.
const NAMES = ['siskin', 'linnet', 'tanager', 'bunting', 'grosbeak', 'redpoll', 'serin', 'twite', 'junco', 'vireo', 'warbler', 'oriole', 'pipit', 'chat', 'shrike', 'starling', 'thrush', 'robin', 'sparrow', 'lark', 'swift', 'martin', 'plover', 'avocet', 'dunlin', 'godwit', 'curlew', 'tern', 'petrel', 'puffin']
const MOTTOS = ['nothing gets lost', 'here for the long haul', 'one file at a time', 'kept is kept', 'small fee, long memory', 'still here', 'write it down forever', 'the chain remembers', 'built to last', 'quick and permanent']

function rand(seed: number) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32) }

// Each gene comes from one parent, then mutates: usually a nudge, sometimes a jump. The beak (gene 3)
// mutates hardest, as in Darwin's finches.
export function breed(p1: Genome, p2: Genome, name: string, motto: string, seed = Date.now()): Genome {
  const r = rand(seed)
  const genes = p1.genes.map((_, i) => {
    let v = r() < 0.5 ? p1.genes[i] : p2.genes[i]
    const big = r() < (i === 3 ? 0.35 : 0.12)
    v += Math.round((r() - 0.5) * (big ? 60 : 16))
    return Math.max(0, Math.min(99, v))
  })
  const price = Math.max(1, Math.min(10, Math.round((p1.price + p2.price) / 2 + (r() < 0.3 ? (r() < 0.5 ? -1 : 1) : 0))))
  return { name, motto, parents: [p1.name, p2.name], gen: Math.max(p1.gen, p2.gen) + 1, price, genes }
}

async function ens(args: string[]) {
  const { stdout } = await run(join(ROOT, 'node_modules/.bin/tsx'), [join(ROOT, 'scripts/ens.ts'), ...args, ...(send ? ['--send'] : [])], { cwd: ROOT, maxBuffer: 4 << 20, timeout: 300_000 })
  process.stdout.write(stdout.split('\n').filter((l) => /simulated|success|reverted|etherscan/.test(l)).map((l) => '  ' + l).join('\n') + '\n')
}

async function main() {
  const f = fleet()
  const ranked = scores(f)
  console.log('ranking (paid jobs, revenue):')
  ranked.forEach((s, i) => console.log(`  ${i + 1}. ${s.name.padEnd(9)} ${s.jobs} jobs  ${s.cents}c  gen ${s.a.genome!.gen}`))
  if (ranked.length < 3) throw new Error('fewer than 3 living agents: nothing to cull')
  const names = Object.keys(f)

  // Death.
  if (!process.argv.includes('--no-death')) {
    const dead = ranked[ranked.length - 1]
    const survivors = ranked.slice(0, -1).map((s) => s.name)
    const { line, source } = await speak(dead.a.genome!, { kind: 'death', jobs: dead.jobs, revenueCents: dead.cents, rank: ranked.length, of: ranked.length, survivors }, names)
    console.log(`\nretire ${dead.name} (token #${dead.a.tokenId}): last of ${ranked.length}`)
    console.log(`  epitaph (${source}): "${line}"`)
    console.log(`  would set alive=false + extinct thumbnail, ENS: description=epitaph, status=extinct, endpoint cleared`)
    const ctx = { token: `eip155:8453/erc721:0xfaA8BD81fdBE4c70ef37dA3E5185238F1e6d6443/${dead.a.tokenId}`, gen: dead.a.genome!.gen, parents: dead.a.genome!.parents, priceCents: dead.a.genome!.price, motto: dead.a.genome!.motto, status: 'extinct', jobs: dead.jobs, died: new Date().toISOString() }
    if (send) await markExtinct(dead.a.tokenId!, dead.a.genome!)
    await ens(['records', dead.name, JSON.stringify({ description: `extinct. ${line}`, context: ctx, texts: { 'agent-endpoint[x402]': '' } })])
    if (send) {
      f[dead.name] = { ...dead.a, alive: false, died: new Date().toISOString(), epitaph: line }
      writeFileSync(FLEET_FILE, JSON.stringify(f, null, 2) + '\n')
      appendFileSync(EVENTS, JSON.stringify({ at: new Date().toISOString(), type: 'death', agent: dead.name, tokenId: dead.a.tokenId, jobs: dead.jobs, line }) + '\n')
    }
  }

  // Birth.
  if (!process.argv.includes('--no-birth')) {
    const [a, b] = ranked
    const name = NAMES.find((n) => !names.includes(n))!
    const motto = MOTTOS[Math.floor(Math.random() * MOTTOS.length)]
    const child = breed(a.a.genome!, b.a.genome!, name, motto)
    validate(name, child)
    console.log(`\nbreed ${a.name} x ${b.name} -> ${name} (gen ${child.gen}, ${child.price}c)`)
    console.log(`  genes ${JSON.stringify(child.genes)}  (parents ${JSON.stringify(a.a.genome!.genes)} / ${JSON.stringify(b.a.genome!.genes)})`)
    console.log(describe(child).split('\n').map((l) => '  ' + l).join('\n'))
    if (!send) return console.log('\n(dry run: nothing sent; add --send)')
    const { stdout, stderr } = await run(join(ROOT, 'node_modules/.bin/tsx'), [join(ROOT, 'scripts/fleet.ts'), 'birth', name, JSON.stringify(child), '--send'], { cwd: ROOT, maxBuffer: 16 << 20, timeout: 1_800_000 })
    process.stdout.write(stdout + stderr)
  } else if (!send) console.log('\n(dry run: nothing sent; add --send)')
}

if (import.meta.url === `file://${process.argv[1]}`) await main()
