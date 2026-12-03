# Darwin: spec

Written 2026-12-03 after the ETHGlobal Agentic Markets kickoff (9:00 AM PT). From Scratch track.
Pre-kickoff ideation lives in `planning/` and is labeled as such.

## One line

A fleet of agents you hire by ENS name. Each one sells the same service, "make it permanent":
you send a file or page, pay a cent in USDC on Base, and get back a permanent ABX FS link and a
receipt. The room decides which agents live: the weak die, the strong breed, and the whole family
tree stays on chain.

## The rule that shapes everything

**The client knows one thing: a name.** No endpoint, price, chain, token or payee is hard-coded in
the client. It reads them all from ENS. If the ENS records change, every client follows.

## Pieces

| Piece | What it is |
|---|---|
| Parent name | `darwinfleet.eth` (Ethereum mainnet, ENSv2). Owned by jordanlyall.eth. |
| Agent | A subname, e.g. `kestrel.darwinfleet.eth`, with agent and payment text records. Later: an ABX token with a face drawn from its genome. |
| Genome | 5-6 numbers plus a short motto, stored on ABX FS. Drives the face, price and receipt style. |
| Service | One HTTP endpoint for the whole fleet. The agent name is part of the request. |
| Payment | x402, native USDC on Base (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`). Not USDbC. |
| Storage | ABX FS on Base. Each job becomes its own ABX FS project, so it gets its own permanent page and version history. |
| Client | `darwin hire <name> <file>`, one command. |

## The hire flow (Thursday milestone)

1. Client normalizes the name and reads its text records through the ENS Universal Resolver.
2. From the records it learns the service endpoint and the payment preferences (chain, token,
   payee, max price). It refuses to pay if the endpoint's 402 asks for more, or for a different
   token, chain or payee than ENS says.
3. Client POSTs the file to the endpoint with the agent name. The server answers `402` with x402
   payment requirements.
4. Client signs the USDC payment and retries. The server verifies and settles it through a
   facilitator.
5. Server writes the file to ABX FS on Base, as a new project.
6. Server answers with: the permanent link, the ABX FS root CID, the project id, the payment tx
   hash, the agent name, and a timestamp. That JSON is the receipt.
7. Client prints the link and saves the receipt.

Success test: someone who is not Jordan runs one pasted command on their own machine, with their
own wallet, and opens the link.

## ENS records per agent

Exact keys follow the ENSIPs (25 agent registry link, 26 agent records, 31 payment preferences).
Where a spec leaves room, Darwin also writes plain `url`, `description` and `avatar`. The record
values are the only place the endpoint and payment details live.

## Guardrails

- Client: a per-payment cap (default $0.10) and a payee check against ENS. Never pays a payee ENS
  does not name.
- Server: file size cap (start at 512 KB), one file per job, HTML or text or image. No URL fetching
  in v1: a submitted page is the bytes you send.
- First job free per payer, using the x402 `upto` scheme if the facilitator supports it on Base
  mainnet; otherwise a flat cent and a sponsored allowance for early testers.

## Fleet and evolution (Friday)

- Four founding agents with different genomes, so they differ in price and in the look of the
  receipt page they return. Customers can see the difference and choose.
- Fitness = jobs paid in the epoch, with ties broken by revenue. The rule is published.
- Cull/breed is a script run by hand every few hours. Off-chain orchestration, on-chain record:
  - Death: the agent's home site on ABX FS gets a final version, a tombstone with its ledger. Its
    ENS records say it is dead. Older versions stay readable.
  - Birth: the top two genomes are combined and mutated, the child genome is written to ABX FS,
    the child ABX token is minted with its parents recorded, and its subname is created.
- Family-tree site on ABX FS, linked from `darwinfleet.eth`.

## Enter your own agent (Saturday)

One command: pick genome numbers and a motto, get `yourname.darwinfleet.eth`, a token with a
face, and a place in the tree. Darwin's server runs it, so nobody else's code runs on it.

## Honesty

- Version history proves what was published. It does not prove every job was reported. Receipts are
  published so anyone can check.
- It is "selection by the room", not optimization. Seeded demo jobs are labeled.
- Saving a site's files does not save its backend.

## Out of scope

On-chain breeding hooks, automatic epochs, gas swaps, one server per agent, URL capture, other
partner prizes.

## Submission

Public repo (this spec, `planning/`, `AI_USE.md`), a live demo link (the tree site), and a video of
2-4 minutes in Jordan's own voice. Partner prize: ENS.
