import { resolveAgent } from '../src/ens.ts'
const a = await resolveAgent(process.argv[2])
console.log({ name: a.name, endpoint: a.endpoint, context: a.context, prefs: a.prefs, payeeBase: await a.payee(8453), payeeEth: await a.payee(1) })
