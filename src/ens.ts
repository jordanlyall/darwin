import { createPublicClient, http, encodeFunctionData, decodeFunctionResult, getAddress, toHex, type Address, type Hex } from 'viem'
import { mainnet } from 'viem/chains'
import { normalize, namehash, packetToBytes, toCoinType } from 'viem/ens'

// Record keys, from the ENSIPs.
export const KEYS = {
  endpoint: 'agent-endpoint[x402]', // ENSIP-26 agent-endpoint[<protocol>]
  context: 'agent-context',         // ENSIP-26, JSON for Darwin agents
  payPref: 'payment-preference',    // ENSIP-31 data record (ERC-7930 entries)
} as const

export type PaymentPref = { chainId: number; token: Address }

export type Agent = {
  name: string
  endpoint: string
  context: Record<string, unknown> | null
  prefs: PaymentPref[]
  payee: (chainId: number) => Promise<Address | null>
}

export function ensClient(rpc = process.env.DARWIN_ETH_RPC ?? 'https://ethereum-rpc.publicnode.com') {
  return createPublicClient({ chain: mainnet, transport: http(rpc) })
}

export const dnsEncode = (name: string): Hex => toHex(packetToBytes(name))

// ERC-7930 interoperable address, EVM only: 0x0001 | 0x0000 | len | chainRef | len | addr
export function encode7930(chainId: number, addr: Address): Hex {
  const ref = chainId.toString(16).padStart(2, '0')
  const refHex = ref.length % 2 ? '0' + ref : ref
  return `0x00010000${(refHex.length / 2).toString(16).padStart(2, '0')}${refHex}14${addr.slice(2).toLowerCase()}` as Hex
}

export function decode7930List(hex: Hex): PaymentPref[] {
  const b = hex.slice(2)
  const out: PaymentPref[] = []
  let i = 0
  while (i < b.length) {
    const version = b.slice(i, i + 4); i += 4
    const chainType = b.slice(i, i + 4); i += 4
    if (version !== '0001') throw new Error(`unknown ERC-7930 version ${version}`)
    const refLen = parseInt(b.slice(i, i + 2), 16) * 2; i += 2
    const ref = b.slice(i, i + refLen); i += refLen
    const addrLen = parseInt(b.slice(i, i + 2), 16) * 2; i += 2
    const addr = b.slice(i, i + addrLen); i += addrLen
    if (chainType === '0000' && addrLen === 40 && refLen > 0) out.push({ chainId: parseInt(ref, 16), token: getAddress('0x' + addr) })
  }
  return out
}

const URA = [{
  name: 'resolve', type: 'function', stateMutability: 'view',
  inputs: [{ name: 'name', type: 'bytes' }, { name: 'data', type: 'bytes' }],
  outputs: [{ name: '', type: 'bytes' }, { name: '', type: 'address' }],
}] as const
const DATA = [{
  name: 'data', type: 'function', stateMutability: 'view',
  inputs: [{ name: 'node', type: 'bytes32' }, { name: 'key', type: 'string' }],
  outputs: [{ name: '', type: 'bytes' }],
}] as const

// ENSIP-24 data record through the Universal Resolver. viem has no helper yet.
export async function getEnsData(name: string, key: string, client = ensClient()): Promise<Hex | null> {
  const n = normalize(name)
  const call = encodeFunctionData({ abi: DATA, functionName: 'data', args: [namehash(n), key] })
  try {
    const [res] = await client.readContract({
      address: client.chain.contracts.ensUniversalResolver.address,
      abi: URA, functionName: 'resolve', args: [dnsEncode(n), call],
    })
    const v = decodeFunctionResult({ abi: DATA, functionName: 'data', data: res })
    return v === '0x' ? null : v
  } catch { return null }
}

export async function resolveAgent(name: string, client = ensClient()): Promise<Agent> {
  const n = normalize(name)
  const [endpoint, context, pref] = await Promise.all([
    client.getEnsText({ name: n, key: KEYS.endpoint }).catch(() => null),
    client.getEnsText({ name: n, key: KEYS.context }).catch(() => null),
    getEnsData(n, KEYS.payPref, client),
  ])
  if (!endpoint) throw new Error(`${n} has no ${KEYS.endpoint} record; it is not a hireable agent`)
  if (!/^https:\/\/|^http:\/\/localhost[:/]/.test(endpoint)) throw new Error(`bad endpoint in ENS: ${endpoint}`)
  if (!pref) throw new Error(`${n} has no ${KEYS.payPref} record; refusing to pay without one`)
  let ctx: Record<string, unknown> | null = null
  try { ctx = context ? JSON.parse(context) : null } catch { ctx = null }
  return {
    name: n,
    endpoint,
    context: ctx,
    prefs: decode7930List(pref),
    payee: async (chainId) => {
      const a = await client.getEnsAddress({ name: n, coinType: toCoinType(chainId) }).catch(() => null)
      return a ? getAddress(a) : null
    },
  }
}
