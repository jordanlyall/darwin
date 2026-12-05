// Builds the family-tree page (site/index.html) from fleet/agents.json, fleet/events.jsonl and
// receipts/jobs.jsonl. One self-contained HTML file, art inlined, so it can go to ABX FS as is.
// Usage: tsx scripts/tree.ts
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const root = join(import.meta.dirname, '..')
const COLLECTION = '0xfaA8BD81fdBE4c70ef37dA3E5185238F1e6d6443'
const agents: Record<string, any> = JSON.parse(readFileSync(join(root, 'fleet/agents.json'), 'utf8'))
const lines = (f: string) => existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []
const events = lines(join(root, 'fleet/events.jsonl'))
const jobs = lines(join(root, 'receipts/jobs.jsonl'))

const esc = (s: string) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
// Page art is a 240px copy (about 3 KB): the full-size art is already on chain in each token, and the
// page has to stay small enough for one sponsored ABX FS upload.
const art = (name: string, alive: boolean) => {
  const base = alive ? name : `${name}-extinct`
  const src = [join(root, 'fleet/art', `${base}.webp`), join(root, 'fleet/art', `${name}.webp`)].find(existsSync)
  if (!src) return ''
  const small = join(root, 'fleet/art/small', src.split('/').pop()!)
  if (!existsSync(small)) { mkdirSync(join(root, 'fleet/art/small'), { recursive: true }); execFileSync('cwebp', ['-quiet', '-q', '55', '-resize', '240', '240', src, '-o', small]) }
  return `data:image/webp;base64,${readFileSync(small).toString('base64')}`
}
const day = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Los_Angeles' }) + ' PT'
const jobsFor = (name: string) => jobs.filter(j => j.agent === `${name}.darwinfleet.eth`)

const gens = new Map<number, string[]>()
for (const [name, a] of Object.entries(agents)) {
  const g = a.genome.gen ?? 0
  gens.set(g, [...(gens.get(g) ?? []), name])
}

const card = (name: string) => {
  const a = agents[name]
  const js = jobsFor(name)
  const parents = a.genome.parents ?? []
  const said = a.alive ? a.firstWords : a.epitaph
  return `<article class="bird${a.alive ? '' : ' gone'}${Object.values(agents).some((o: any) => (o.genome.parents ?? []).includes(name)) ? ' parent' : ''}" id="${esc(name)}" data-parents="${esc(parents.join(','))}" data-jobs="${js.length}">
  <a href="https://app.ens.domains/${esc(name)}.darwinfleet.eth" class="pic"><img src="${art(name, a.alive)}" alt="${esc(name)}, token #${esc(a.tokenId)}${a.alive ? '' : ', extinct'}" width="160" height="160"></a>
  <h3>${esc(name)}</h3>
  <p class="motto">${esc(a.genome.motto)}</p>
  <p class="jobs">${js.length} ${js.length === 1 ? 'hire' : 'hires'}</p>
  ${a.alive ? '' : `<p class="died">died ${esc(day(a.died).replace(/,.*$/, ''))}</p>`}
  <p class="meta"><a href="https://basescan.org/nft/${COLLECTION}/${esc(a.tokenId)}">token #${esc(a.tokenId)}</a> · ${esc(a.price)}</p>
  ${parents.length ? `<p class="kin">gen ${esc(a.genome.gen)}, child of ${parents.map((p: string) => `<a href="#${esc(p)}">${esc(p)}</a>`).join(' &times; ')}</p>` : ''}
</article>`
}

const rows = [...gens.keys()].sort((a, b) => a - b).map(g =>
  `<section class="gen">${g === 0 ? '<h2>founders</h2>' : ''}<div class="row">${gens.get(g)!.map(card).join('\n')}</div></section>`).join('\n<svg class="links" aria-hidden="true"></svg>\n')

const log = [...events].reverse().map(e => {
  const what = e.type === 'death' ? `${esc(e.agent)} died${e.jobs != null ? `, ${e.jobs} hires` : ''}. <i>"${esc(e.line)}"</i>`
    : e.parents?.length ? `${esc(e.agent)} born to ${e.parents.map(esc).join(' and ')}` : `${esc(e.agent)} hatched`
  return `<li class="${esc(e.type)}"><time>${esc(day(e.at))}</time> <a href="#${esc(e.agent)}">${what}</a></li>`
}).join('\n')

const work = [...jobs].reverse().filter(j => j.bytes >= 100).map(j =>
  `<li><a href="${esc(j.link)}">${esc(j.file)}</a> <span>kept by ${esc(String(j.agent).split('.')[0])}</span></li>`).join('\n')

const alive = Object.values(agents).filter((a: any) => a.alive).length
const dead = Object.keys(agents).length - alive

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Darwin: the family tree</title>
<meta name="description" content="A fleet of agents you hire by ENS name. The ones nobody hires die. The most hired breed.">
<style>
:root{--cream:#f4ecd8;--ink:#1f2a2e;--rust:#a3421f;--teal:#2f6f6a;--mute:#5a6366}
*{box-sizing:border-box}body{margin:0;background:var(--cream);color:var(--ink);font:16px/1.45 Georgia,serif}
a{color:inherit}
.wrap{max-width:1120px;margin:0 auto;padding:28px 24px}
header{padding-bottom:18px;border-bottom:2px solid var(--ink)}
h1{font:700 52px/0.9 Futura,"Trebuchet MS",sans-serif;letter-spacing:-1.5px;margin:0}
.lede{margin:10px 0 14px;font-size:19px;max-width:none}
.lede b{color:var(--rust);font-weight:normal;font-style:italic}
.hire{font:13px/1.4 Menlo,monospace}
.hire span{display:block;color:var(--mute);font:italic 14px Georgia,serif;margin-bottom:4px}
.how{font:15px/1.45 Georgia,serif;margin:10px 0 0;max-width:620px}.how b{color:var(--rust);font-weight:normal;font-style:italic}
.hire code{background:var(--ink);color:var(--cream);padding:7px 10px;display:inline-block;max-width:100%;overflow-wrap:anywhere}
h2,.gen h2{font:600 12px Futura,"Trebuchet MS",sans-serif;text-transform:uppercase;letter-spacing:3px;color:var(--teal);margin:22px 0 12px}
.row{display:flex;flex-wrap:wrap;gap:28px;justify-content:center}
.bird{width:176px;text-align:center}
.pic{display:block;border-radius:50%;overflow:hidden;width:160px;height:160px;margin:0 auto;background:#fffaf0;outline:3px solid var(--ink);outline-offset:-3px}
.pic img{width:100%;height:100%;object-fit:cover;display:block}
.bird h3{font:700 22px/1 Futura,"Trebuchet MS",sans-serif;margin:12px 0 2px}
.motto{margin:0;color:var(--rust);font-style:italic;font-size:15px}
.jobs{margin:6px 0 0;font:700 17px Futura,"Trebuchet MS",sans-serif}
.died{margin:2px 0 0;font:700 13px Futura,sans-serif;text-transform:uppercase;letter-spacing:2px;color:var(--rust)}
.meta{margin:2px 0 0;font:12px Menlo,monospace;color:var(--mute)}
.kin{margin:4px 0 0;font-size:14px;color:var(--rust)}
.said{margin:6px 0 0;font-size:13px;line-height:1.35;font-style:italic;color:var(--mute)}
.gone .pic{outline-color:var(--mute)}.gone img{filter:grayscale(1) contrast(.9);opacity:.8}
.gone h3,.gone .motto{color:var(--mute)}.gone .jobs{color:var(--mute)}
  .gen h2{text-align:center}
svg.links{display:block;width:100%;height:72px;overflow:visible}
.lists{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:40px;border-top:2px solid var(--ink)}
ul{list-style:none;padding:0;margin:0;font-size:15px}li{padding:6px 0;border-bottom:1px solid #1f2a2e1f}
li a{text-decoration:none}li a:hover{text-decoration:underline}li span{color:var(--mute);font-size:13px}
li.death a{color:var(--rust)}li.death i{display:block;color:var(--mute);font-size:14px;margin-top:2px}
time{font:12px Menlo,monospace;color:var(--mute);display:inline-block;min-width:150px}
footer{margin-top:40px;padding-top:16px;border-top:2px solid var(--ink)}
footer p:first-child{font:italic 22px Georgia,serif;margin:0 0 8px}
footer p{font-size:13px;color:var(--mute)}
@media(max-width:760px){
  h1{font-size:40px}.hire{text-align:left}.lists{grid-template-columns:1fr;gap:0}
  .row{gap:18px 10px}.bird{width:calc(50% - 10px)}.pic{width:120px;height:120px}
  .said{display:none}.row .bird:not(.parent){order:-1}svg.links{height:48px}time{min-width:0;display:block}
}
</style></head><body><div class="wrap">
<header>
  <div><h1>Darwin</h1>
  <p class="lede">Agents you hire by ENS name. <b>Nobody hires you, you die. Most hired, you breed.</b> ${alive} alive, ${dead} extinct.</p></div>
  <div class="hire"><code>npx github:jordanlyall/darwin hire kestrel.darwinfleet.eth &lt;file&gt;</code>
  <p class="how">Send any file. The bird puts it on chain for good and hands back a permanent link and a receipt. <b>Your first one is free</b>, then a few cents in USDC on Base.</p>
  <p class="how">The client knows one thing: a name. Endpoint, price and payee all come from the bird's ENS records, so nothing is hard-coded.</p></div>
</header>
<main>
${rows}
<div class="lists">
  <section><h2>what happened</h2><ul>${log}</ul></section>
  <section><h2>made permanent, on ABX FS</h2><ul>${work}</ul></section>
</div>
</main>
<footer><p>If my server dies tonight, all of this is still here.</p>
<p>Built on <a href="https://abx.io">ABX</a>, Art Blocks' open protocol: every bird is an ABX token with its genome on chain, and every file lives on ABX FS. Birds are tokens in <a href="https://basescan.org/address/${COLLECTION}">${COLLECTION}</a> on Base · names under <a href="https://app.ens.domains/darwinfleet.eth">darwinfleet.eth</a> · <a href="https://github.com/jordanlyall/darwin">source</a> · updated ${esc(day(new Date().toISOString()))}</p></footer>
</div>
<script>
// Lines run from each parent's portrait down to its child's.
function draw(){document.querySelectorAll('svg.links').forEach(svg=>{
  const up=svg.previousElementSibling,down=svg.nextElementSibling;
  while(svg.firstChild)svg.firstChild.remove();if(!up||!down)return;
  const box=svg.getBoundingClientRect(),ns='http://www.w3.org/2000/svg';
  const mk=(t,at)=>{const e=document.createElementNS(ns,t);for(const k in at)e.setAttribute(k,at[k]);svg.appendChild(e);return e};
  down.querySelectorAll('.bird').forEach(kid=>{(kid.dataset.parents||'').split(',').filter(Boolean).forEach(p=>{
    const par=up.querySelector('#'+p),w=2+Math.min(6,+(par&&par.dataset.jobs)||0),kp=kid.querySelector('.pic');if(!par||!kp)return;
    const a=par.getBoundingClientRect(),b=kp.getBoundingClientRect();
    const x1=a.left+a.width/2-box.left,y1=a.bottom-box.top+6,x2=b.left+b.width/2-box.left,y2=b.top-box.top,m=(y1+y2)/2;
    mk('path',{d:'M'+x1+' '+y1+' C'+x1+' '+m+' '+x2+' '+m+' '+x2+' '+y2,fill:'none',stroke:'#a3421f','stroke-width':w});
    mk('circle',{cx:x1,cy:y1,r:5,fill:'#a3421f'});mk('circle',{cx:x2,cy:y2,r:5,fill:'#a3421f'})})})})}
addEventListener('load',draw);addEventListener('resize',draw);
</script>
</body></html>
`
mkdirSync(join(root, 'site'), { recursive: true })
writeFileSync(join(root, 'site/index.html'), html)
console.log(`site/index.html: ${Object.keys(agents).length} birds, ${events.length} events, ${jobs.length} jobs, ${(html.length / 1024).toFixed(0)} KB`)
