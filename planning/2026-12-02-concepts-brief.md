# ETHGlobal Agentic Markets: three concepts for review

## What this is for (read first)

Jordan Lyall (CPO at Art Blocks) is entering ETHGlobal's async hackathon "Agentic Markets" solo, with Claude Code as his pair. Two goals, in this order of weight:

1. **Introduce other builders and partners to what ABX can do.** ABX is Art Blocks' open, agent-facing protocol. The entry should show as much of ABX as it honestly uses, and ideally get other hackers USING it during the event, not just watching a video.
2. **Win.** Partner prizes and, ideally, finalist.

Taste: one confident direction, not a feature pile. Show, don't explain. Art Blocks DNA (generative art, things that live on chain forever) is an asset, not a costume. A thin integration that exists to tick a prize box is worse than skipping that prize.

## Hard constraints

- **Scratch track.** All project code is written after kickoff (Thu Dec 3, 9 AM PT). Public libraries are fine: ABX and ABX FS are used as published libraries. No pre-existing project code.
- **Submissions due Sun Dec 6, 9 AM PT.** About 3.5 days. Solo. The 2-4 minute demo video must be recorded by Saturday night, in his own voice (no AI voiceover, no speed-up).
- AI use must be documented; spec/prompt files go in the repo; frequent commits required.
- Up to 3 partner prizes. Each selected partner's team judges the README/demo asynchronously, which also makes each pick a chance to put ABX in front of that partner.
- Finalist judging (top ~20% advance): technicality, originality, practicality, usability, WOW factor. 4-min demo + 3-min Q&A.

## Prizes (open to Scratch track)

- **ENS, $5K (2K/1.5K/1K/500): Best integration of AI agents with ENSv2.** Their brief: give agents names others can find, verify and pay; "manage your agent fleet as a subtree of your namespace: spawn new agents under it, or let an evolutionary loop prune the weak ones and regrow the fleet"; delegate record-editing rights to agents; publish what an agent does and how to reach it (MCP/A2A); link to an onchain agent registry; payment preferences. Rules: ENS must be load-bearing, names registered on Sepolia or Mainnet (bonus for Mainnet), no hard-coded values, a working live demo link is required. Relevant specs: ENSIP-25 (agent registry name verification), ENSIP-26 (agent text records), ENSIP-28 (name-owned accounts), ENSIP-31 (payment preferences).
- **Hedera, Most Profitable Agent $7K / Smartest DeFi Agent $7K.** Agent needs its own Hedera account, revenue from counterparties other than the builder, a ledger on HashScan. Leaning skip: ABX does not run on Hedera, and outside revenue in 3.5 days is not in our control.
- **Uniswap, $3K: build on/integrate any part of the Uniswap stack** (API, v2/v3/v4, hooks). Needs FEEDBACK.md + their form; README must point to exact integration lines.
- **Tachi, $1,750:** agentic EVM app on Bitcoin Signet via Tachi.
- **Bloxchain (ParticleCS), $1,750:** governed agent accounts; demo must show an allowed AND a rejected action enforced on chain.
- (Hedera "Built on Hedera" and Uniswap's second track are Continuity-only, so out.)

## What ABX and ABX FS are (facts)

- **ABX**: open protocol for minting and owning digital objects. Editions, collectibles, objects that change over time. Supports PostParams (on-chain inputs a token reads, which can be updated after mint so the token changes), hooks, custom minters, locks, sponsored gas on cheap chains. Live on Base, Arbitrum, Ethereum mainnet and others, plus Base Sepolia. Agent-facing by design (CLI, skill, MCP).
- **ABX FS**: files and websites stored fully on chain, every version kept, so records cannot be quietly edited and anyone can prove what something said on a given date. Runs on every ABX chain. Has a gateway that serves projects as websites (abxfs.app).
- **New this week (public repo, approved, not yet merged):** ABX FS "ENS short links" (ArtBlocks/abxfs#63). A `.eth` owner sets the text record `io.abx.fs` to an ABX FS project's CAIP-19 id; then `<name>.abxfs.app` redirects to that project's latest version. Second-level `.eth` names only (no subnames), hosted site will serve mainnet ENS. Built by a teammate, so the entry would be an early outside use of it.

## Concept A: Darwin, an agent fleet that evolves on chain (current favorite)

**One line:** a fleet of agents that compete for real work, where the weak die and the strong breed, and the whole family tree lives on chain forever.

- Each agent is an **ABX token**. Its genome (system prompt, strategy, price, style) is a file on **ABX FS**, and the live parts (price, generation, fitness) sit in the token's **PostParams**. The token's artwork is generated from the genome, so every agent has a face that visibly inherits from its parents.
- Each agent lives at an **ENS subname** (e.g. `kestrel.darwin.eth`) with ENSIP-26 agent records (what it does, MCP endpoint), ENSIP-31 payment preferences, and an ENSIP-25 link to its ERC-8004 registry entry. The parent name `darwin.eth` gets an ABX FS short link to the fleet's live family-tree site.
- **The work:** agents sell one service, "make it permanent" (snapshot a URL or file to ABX FS, return a permanent link), paid via x402 in USDC on Base.
- **Open to the room:** posted in the event Discord, so any team's agent can hire the fleet during the hackathon. Other hackers become ABX users, and their jobs decide which agents live.
- **Epochs (every few hours):** lowest-fitness agent dies. Its home site on ABX FS gets a final version, a tombstone with its ledger and last words, while all earlier versions stay readable. Its ENS records update to say so. Top two breed: a mint hook combines and mutates their genomes, writes the child genome to ABX FS, mints the child token, and spawns its ENS subname.
- **Demo story:** "the room shaped the fleet." Show a job, a death, a birth, and the family tree.
- **Prizes:** ENS (the brief describes this almost word for word). Uniswap only if agents genuinely swap earnings to pay their own gas.
- **Cut line:** if Friday goes badly, ship one agent with no breeding (that is Concept B).
- **Risks:** three systems in 3.5 days solo; evolution on a tiny job count may look random; needs outside jobs to feel real.

## Concept B: The Permanent Agent, open to the room (safe floor)

- One agent at a mainnet `.eth` name. You hire it by name; it makes your page or file permanent on ABX FS and returns the link. Its entire work history is the version history of its own ABX FS site, linked from ENS via `io.abx.fs`, so its reputation cannot be edited, not even by its owner.
- Open to every team via Discord, MCP and x402.
- **Prizes:** ENS. Shows ABX FS well, ABX tokens not at all.
- **Risks:** low. Less WOW, less originality.

## Concept C: The Living Market (most Art Blocks)

- A **Uniswap v4 hook** that, on every swap, updates an **ABX token's PostParams**, so the token's artwork is a living portrait of the pool: volatility becomes turbulence, big trades leave marks. A market-making agent runs the pool; the painting is its permanent diary. Renderer and libraries live on ABX FS.
- **Prizes:** Uniswap ($3K) plus finalist on originality. Weak on ENS.
- **Risks:** v4 availability on an ABX chain is unchecked; the hook needs permission to post params; less "agent market" than A.

## What we want from you

1. Which concept best serves BOTH goals (show builders/partners ABX, and win)? Pick one and say why. Disagree with the favorite if you think it is wrong.
2. For your pick: what is the strongest 4-minute demo? What should judges see in the first 30 seconds?
3. What would you cut to make it shippable solo by Saturday night? What is the riskiest piece, and how do we de-risk it Thursday?
4. Which partner prizes (max 3) should it target, and is any of them a box-tick we should drop?
5. Any bolder idea we missed that uses ABX/ABX FS and still ships in 3.5 days?
6. What will make other hackers actually use it during the event?

Be direct. Short answers beat long ones.
