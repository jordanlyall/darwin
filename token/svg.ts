// Runs the on-chain face program (token/face.js) in Node to get the same SVG as a standalone file,
// for the token's on-chain image field. One drawing code path for the live view and the thumbnail.
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const SRC = readFileSync(new URL('./face.js', import.meta.url), 'utf8')

export type Genome = { name: string; motto: string; parents: string[]; gen: number; price: number; genes: number[] }

export function faceSVG(genome: Genome, alive: boolean): string {
  const body: any = { style: {}, innerHTML: '' }
  const window = { abx: { tokenData: { genome: JSON.stringify(genome), alive: String(alive) } } }
  runInNewContext(SRC, { window, document: { body, documentElement: { style: {} } }, Math, JSON, Number, String, Array, isNaN })
  const m = /<svg[\s\S]*<\/svg>/.exec(body.innerHTML)
  if (!m) throw new Error('face.js produced no svg')
  return m[0].replace(/ style="[^"]*"/, ' width="1000" height="1000"')
}
