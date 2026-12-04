// Agent portraits. Founders were drawn once (fleet/art/<label>.png). A newborn's portrait is drawn by
// ChatGPT's image model through the Codex CLI, from its genome in words plus both parents' portraits, so the
// chick looks inherited while its beak follows its own gene. The token stores a WebP under 24 KB (one chunk).
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync, statSync, mkdtempSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export type Genome = { name: string; motto: string; parents: string[]; gen: number; price: number; genes: number[] }

const run = promisify(execFile)
export const ART_DIR = new URL('../fleet/art/', import.meta.url).pathname
export const MAX_ART = 24000
export const artPng = (label: string) => join(ART_DIR, `${label}.png`)
export const artWebp = (label: string) => join(ART_DIR, `${label}.webp`)
export const deadWebp = (label: string) => join(ART_DIR, `${label}-extinct.webp`)

const band = (v: number, words: string[]) => words[Math.min(words.length - 1, Math.floor((v / 100) * words.length))]
const HUES = ['crimson red', 'tangerine orange', 'mustard gold', 'lemon yellow', 'leaf green', 'jade green', 'teal', 'sky blue', 'cobalt blue', 'violet purple', 'magenta', 'rose pink']

export function describe(g: Genome): string {
  const [hue, body, eye, beak, crest, swagger, warmth] = g.genes
  const beakWords = band(beak, [
    'tiny, short and fine, a delicate little pick',
    'small and neat, short and pointed',
    'medium length and slightly curved',
    'short, deep and sharply hooked at the tip, like a tiny raptor',
    'thick and conical, a sturdy seed-eater',
    'massive, deep and thick at the base, a heavy seed-cracking beak like a grosbeak',
    'long and gently down-curved, like a honeycreeper',
    'long and straight, sharply pointed',
    'very long, thin, straight and sharply pointed, like a spear, clearly the longest feature of the head',
  ])
  return [
    `- beak: ${beakWords}`,
    `- plumage: ${band(hue, HUES)} body with darker wings of the same family and a pale belly`,
    `- crest: ${band(crest, ['none, a smooth round head', 'a small neat fan of short crown feathers', 'a single slender plume curving up from the crown', 'a tall spray of four or five upright crown feathers', 'a bold showy crest of several tall swept-back feathers'])}`,
    `- body: ${band(body, ['very small and slim', 'compact and round', 'medium and plump', 'large and rounded'])}`,
    `- posture: ${band(swagger, ['shy, a little hunched', 'calm and modest', 'alert and upright', 'chest out, head high, cocky'])}`,
    `- eye: ${band(eye, ['small and beady', 'small and calm', 'large and round', 'large and bright'])}, ${band(warmth, ['a stern expression', 'a neutral expression', 'a friendly expression'])}`,
  ].join('\n')
}

export function prompt(g: Genome, out: string, withParents: boolean): string {
  return `Use your built-in image generation tool (not code). Save the result as ${out} in the current directory, 1024x1024.

Match the style of the attached reference images exactly: Charley Harper mid-century modern bird print, playful minimal geometric shapes, flat color fields, crisp edges, subtle silkscreen texture, characterful eye, plain warm cream background, one bird perched on a small twig, side profile facing right, same framing and margin.
${withParents ? `The attached birds are this bird's two parents: it should look like their child, a mix of the two, but its own traits below win wherever they differ.\n` : ''}A bird character of the same family:
${describe(g)}

No text, no labels, no numbers, no border, no signature.`
}

// Draw a newborn: ~2 minutes. Writes fleet/art/<label>.png and .webp.
export async function draw(g: Genome): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'darwin-art-'))
  const refs = g.parents.map(artPng).filter(existsSync)
  if (!refs.length) refs.push(artPng('kestrel'))
  const args = ['exec', '--skip-git-repo-check', '--sandbox', 'workspace-write', '--image', refs.join(','), '-']
  await new Promise<void>((resolve, reject) => {
    const child = execFile('codex', args, { cwd: dir, timeout: 600_000, maxBuffer: 16 << 20 }, (e) => (e ? reject(e) : resolve()))
    child.stdin!.end(prompt(g, 'out.png', g.parents.length > 0))
  })
  const out = join(dir, 'out.png')
  if (!existsSync(out)) throw new Error(`codex drew nothing (see ${dir})`)
  copyFileSync(out, artPng(g.name))
  await toWebp(g.name)
}

// Shrink to one storage chunk: lower quality, then size, until it fits.
export async function toWebp(label: string): Promise<string> {
  for (const [size, q] of [[720, 78], [640, 74], [576, 70], [512, 66]]) {
    await run('magick', [artPng(label), '-resize', `${size}x${size}`, '-quality', String(q), artWebp(label)])
    if (statSync(artWebp(label)).size <= MAX_ART) return artWebp(label)
  }
  throw new Error(`${label}: art will not fit in ${MAX_ART} bytes`)
}

// The marketplace thumbnail for a retired agent: a screenshot of its own extinct card (token/face.js, alive=false),
// so the thumbnail and the live view are the same picture.
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
export async function extinctWebp(g: Genome): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'darwin-extinct-'))
  const face = readFileSync(new URL('../token/face.js', import.meta.url), 'utf8')
  const td = { genome: JSON.stringify(g), alive: 'false', art: readFileSync(artWebp(g.name)).toString('base64') }
  writeFileSync(join(dir, 'c.html'), `<!doctype html><html><head><meta charset="utf-8"></head><body><script>window.abx={tokenData:${JSON.stringify(td)},traits(){},done(){}}</script><script>${face}</script></body></html>`)
  await run(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--window-size=720,720', '--virtual-time-budget=1000', `--screenshot=${join(dir, 'c.png')}`, `file://${join(dir, 'c.html')}`])
  for (const q of [76, 68, 60]) {
    await run('magick', [join(dir, 'c.png'), '-quality', String(q), deadWebp(g.name)])
    if (statSync(deadWebp(g.name)).size <= MAX_ART) return deadWebp(g.name)
  }
  throw new Error('extinct art too large')
}
