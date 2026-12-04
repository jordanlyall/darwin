import { execFile } from 'node:child_process'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, basename } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const ABXFS = join(import.meta.dirname, '..', 'node_modules', '.bin', 'abxfs')

export type Preserved = {
  chainId: number
  root: string
  org: string
  projectId: string
  link: string
  page: string
  txs: string[]
  raw: unknown
}

// Writes one file to ABX FS on Base as a new project, signed by the ABX creator
// wallet with sponsored gas. Shells out to the official CLI so we never
// reimplement chunking, CIDs or signing.
export async function preserve(bytes: Uint8Array, filename: string, projectName: string, opts: { dryRun?: boolean } = {}): Promise<Preserved> {
  const dir = await mkdtemp(join(tmpdir(), 'darwin-job-'))
  const path = join(dir, basename(filename) || 'index.html')
  await writeFile(path, bytes)
  const args = ['upload', path, '--name', projectName, '--chain', process.env.DARWIN_FS_CHAIN ?? 'base', '--embedded', '--json']
  args.push(opts.dryRun ? '--dry-run' : '--yes')
  try {
    // abxfs exits 1 when only its after-publish presentation step fails (seen: the public RPC lagging a block
    // behind its own write). The file is already permanent then, so "published: true" counts as done.
    let stdout: string
    try { ({ stdout } = await run(ABXFS, args, { maxBuffer: 16 << 20, timeout: 300_000 })) }
    catch (e: any) { if (!e.stdout) throw e; stdout = e.stdout }
    const r = JSON.parse(stdout.trim().split('\n').pop()!)
    if (!r.ok && !(r.published && r.root && r.tokenId != null)) throw new Error(`abxfs upload failed: ${JSON.stringify(r)}`)
    if (!r.ok) console.warn(`abxfs: published, but ${r.outcome}; recovery: ${(r.recovery ?? []).join(' ; ')}`)
    const org: string = r.org.toLowerCase()
    const projectId: string = String(r.tokenId)
    const chainId: number = r.chainId
    const link = `https://${chainId}-${org.slice(2)}-${projectId}.abxfs.app/`
    const page = `https://fs.abx.io/projects/${chainId}/${org}/${projectId}`
    const txs: string[] = [...(r.contentTxHashes ?? []), r.publishTxHash].filter(Boolean)
    return { chainId, root: r.root, org, projectId, link, page, txs, raw: r }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
