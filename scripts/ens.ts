// ENS fleet admin, run by the Darwin server wallet.
//   tsx scripts/ens.ts setup [--send]                 deploy the fleet registry + agent resolver
//   tsx scripts/ens.ts owner-tx                       print + simulate the one tx darwinfleet.eth's owner signs
//   tsx scripts/ens.ts spawn <label> <endpoint> [--send]   register <label>.darwinfleet.eth and write its records
// Without --send every write is only simulated.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { createWalletClient, http, encodeFunctionData, labelhash, parseEventLogs, type Address, type Hex } from 'viem'
import { mainnet } from 'viem/chains'
import { privateKeyToAccount } from 'viem/accounts'
import { toCoinType } from 'viem/ens'
import { verifiableFactoryDeployProxySnippet, proxyDeployedEventSnippet, subregistryInitializeSnippet } from '@ensdomains/ensjs-abi/v2/verifiableFactory'
import { userRegistryRegisterSnippet, userRegistrySetParentSnippet, userRegistrySetSubregistrySnippet } from '@ensdomains/ensjs-abi/v2/userRegistry'
import { permissionedResolverInitializeSnippet, permissionedResolverSetTextSnippet, permissionedResolverSetDataSnippet, permissionedResolverSetAddressSnippet, permissionedResolverMulticallSnippet } from '@ensdomains/ensjs-abi/v2/permissionedResolver'
import { ensClient, dnsEncode, encode7930, KEYS } from '../src/ens.ts'

process.loadEnvFile()
const PARENT = 'darwinfleet'
const OWNER: Address = '0xcf88FA6eE6D111b04bE9b06ef6fAD6bD6691B88c' // jordanlyall.eth
const C = {
  ethRegistry: '0xf60aba43E1f7F3DAB1186Ff03B561401C9Df85E2',
  factory: '0x77510ba162dfeA3d8989E3f0928a691B345730D2',
  userRegistryImpl: '0x3269b830b61b3186Dc6d2f57Cab118E2FBC3E2df',
  resolverImpl: '0x565b0F456a04Ac9b48758190e90030623Cff57C5',
} as const
const USDC_BASE: Address = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'
const ALL = BigInt('0x' + '1'.repeat(64))
const STATE = process.env.DARWIN_ENS_STATE ?? new URL('../fleet/ens.json', import.meta.url)

const pub = ensClient()
const account = privateKeyToAccount(process.env.DARWIN_SERVER_PK as Hex)
const wallet = createWalletClient({ account, chain: mainnet, transport: http(process.env.DARWIN_ETH_RPC ?? 'https://ethereum-rpc.publicnode.com') })
const send = process.argv.includes('--send')
const state: { registry?: Address; resolver?: Address } = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {}
const save = () => writeFileSync(STATE, JSON.stringify(state, null, 2) + '\n')

async function write(label: string, req: any): Promise<Hex | null> {
  const sim = await pub.simulateContract({ ...req, account })
  const gas = await pub.estimateContractGas({ ...req, account })
  console.log(`${label}: simulated ok, ~${gas} gas`)
  if (!send) return null
  const hash = await wallet.writeContract(sim.request as any)
  const rcpt = await pub.waitForTransactionReceipt({ hash })
  console.log(`${label}: ${rcpt.status} https://etherscan.io/tx/${hash}`)
  if (rcpt.status !== 'success') throw new Error(`${label} reverted`)
  return hash
}

async function deployProxy(label: string, impl: Address, data: Hex): Promise<Address | null> {
  const salt = BigInt(labelhash(`darwin/${label}/${account.address}`))
  const req = { address: C.factory, abi: verifiableFactoryDeployProxySnippet, functionName: 'deployProxy', args: [impl, salt, data] }
  const hash = await write(`deploy ${label}`, req)
  if (!hash) return null
  const rcpt = await pub.getTransactionReceipt({ hash })
  const [ev] = parseEventLogs({ abi: proxyDeployedEventSnippet, logs: rcpt.logs })
  return (ev as any).args.proxyAddress
}

async function setup() {
  console.log(`server wallet ${account.address}, balance ${await pub.getBalance({ address: account.address })} wei`)
  if (!state.registry) {
    const init = encodeFunctionData({ abi: subregistryInitializeSnippet, functionName: 'initialize', args: [[{ account: account.address, roleBitmap: ALL }]] })
    const a = await deployProxy('registry', C.userRegistryImpl, init)
    if (a) { state.registry = a; save(); console.log('registry', a) }
  }
  if (!state.resolver) {
    const init = encodeFunctionData({ abi: permissionedResolverInitializeSnippet, functionName: 'initialize', args: [[{ account: account.address, roleBitmap: ALL }], []] })
    const a = await deployProxy('resolver', C.resolverImpl, init)
    if (a) { state.resolver = a; save(); console.log('resolver', a) }
  }
  if (state.registry) {
    await write('setParent', { address: state.registry, abi: userRegistrySetParentSnippet, functionName: 'setParent', args: [C.ethRegistry, PARENT] })
  }
}

async function ownerTx() {
  if (!state.registry) throw new Error('run setup --send first')
  const data = encodeFunctionData({ abi: userRegistrySetSubregistrySnippet, functionName: 'setSubregistry', args: [BigInt(labelhash(PARENT)), state.registry] })
  console.log(JSON.stringify({ from: OWNER, to: C.ethRegistry, value: '0', data }, null, 2))
  await pub.call({ account: OWNER, to: C.ethRegistry, data })
  const gas = await pub.estimateGas({ account: OWNER, to: C.ethRegistry, data })
  console.log(`simulated from ${OWNER}: ok, ~${gas} gas`)
}

// Extra per-agent records, passed as JSON by the fleet script: description, avatar, and fields merged
// into agent-context (token, genome summary, status, parents).
type Extra = { description?: string; avatar?: string; context?: Record<string, unknown>; texts?: Record<string, string> }
const parseExtra = (j?: string): Extra => (j ? JSON.parse(j) : {})
const baseCtx = { kind: 'darwin-agent', service: 'make-it-permanent', fleet: `${PARENT}.eth`, storage: 'ABX FS on Base', protocol: 'x402' }

function textCalls(dn: Hex, extra: Extra): Hex[] {
  const text = (k: string, v: string) => encodeFunctionData({ abi: permissionedResolverSetTextSnippet, functionName: 'setText', args: [dn, k, v] })
  const calls: Hex[] = []
  if (extra.context) calls.push(text(KEYS.context, JSON.stringify({ ...baseCtx, ...extra.context })))
  if (extra.description) calls.push(text('description', extra.description))
  if (extra.avatar) calls.push(text('avatar', extra.avatar))
  for (const [k, v] of Object.entries(extra.texts ?? {})) calls.push(text(k, v))
  return calls
}

// Update text records on an existing agent (adopt a token, mark a death, refresh a bio). One multicall.
async function records(label: string, extraJson: string) {
  if (!state.resolver) throw new Error('run setup --send first')
  const calls = textCalls(dnsEncode(`${label}.${PARENT}.eth`), parseExtra(extraJson))
  if (!calls.length) throw new Error('nothing to write')
  await write(`records ${label}`, { address: state.resolver, abi: permissionedResolverMulticallSnippet, functionName: 'multicall', args: [calls] })
}

async function spawn(label: string, endpoint: string, extraJson?: string) {
  if (!state.registry || !state.resolver) throw new Error('run setup --send first')
  const name = `${label}.${PARENT}.eth`
  const expiry = BigInt(Math.floor(Date.parse('2027-12-01T00:00:00Z') / 1000))
  await write(`register ${name}`, { address: state.registry, abi: userRegistryRegisterSnippet, functionName: 'register', args: [label, account.address, '0x0000000000000000000000000000000000000000', state.resolver, 0n, expiry] })
  const dn = dnsEncode(name)
  const extra = parseExtra(extraJson)
  const text = (k: string, v: string) => encodeFunctionData({ abi: permissionedResolverSetTextSnippet, functionName: 'setText', args: [dn, k, v] })
  const calls: Hex[] = [
    text(KEYS.endpoint, endpoint),
    ...textCalls(dn, { ...extra, context: extra.context ?? {}, description: extra.description ?? `${label}: a Darwin agent. Send it a file, pay a cent in USDC on Base, get a permanent ABX FS link.` }),
    encodeFunctionData({ abi: permissionedResolverSetDataSnippet, functionName: 'setData', args: [dn, KEYS.payPref, encode7930(8453, USDC_BASE)] }),
    encodeFunctionData({ abi: permissionedResolverSetAddressSnippet, functionName: 'setAddress', args: [dn, 60n, account.address] }),
    encodeFunctionData({ abi: permissionedResolverSetAddressSnippet, functionName: 'setAddress', args: [dn, BigInt(toCoinType(8453)), account.address] }),
  ]
  await write(`records ${name}`, { address: state.resolver, abi: permissionedResolverMulticallSnippet, functionName: 'multicall', args: [calls] })
}

async function setEndpoint(label: string, endpoint: string) {
  if (!state.resolver) throw new Error('run setup --send first')
  await write(`endpoint ${label}`, { address: state.resolver, abi: permissionedResolverSetTextSnippet, functionName: 'setText', args: [dnsEncode(`${label}.${PARENT}.eth`), KEYS.endpoint, endpoint] })
}

const [cmd, a, b, c] = process.argv.slice(2).filter((x) => x !== '--send')
if (cmd === 'setup') await setup()
else if (cmd === 'endpoint') await setEndpoint(a, b)
else if (cmd === 'owner-tx') await ownerTx()
else if (cmd === 'spawn') await spawn(a, b, c)
else if (cmd === 'records') await records(a, b)
else console.log('usage: setup | owner-tx | spawn <label> <endpoint> [extraJson] | records <label> <extraJson>  [--send]')
