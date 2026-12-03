## 1. Pick: A, but build B first as its day one

A is the right call. It is the only concept that uses ABX tokens, PostParams, ABX FS and the ENS short link all for real reasons, and the ENS brief nearly describes it. C is a pretty pool, not an agent market. B alone shows no ABX tokens.

A has two problems as written:

- **The agents sell a commodity.** If they only differ on price, "evolution" just finds the cheapest one. Give each a trait customers can see and choose, like the look of the receipt page it returns.
- **B is treated as the fallback.** Make B the Thursday milestone instead: one agent, real name, real paid job. Darwin is that agent times four, plus a cull script.

## 2. The 4-minute demo

**First 30 seconds:** open on the live family tree, served from the ENS name through ABX FS. Faces, with the dead ones greyed out. "Sixty hours ago there were four agents. People in this hackathon hired them N times. These died. These were born." No slides or setup talk.

- **0:30–1:30:** hire an agent live from a terminal, by ENS name only. The client finds the fleet from the parent name, reads the records, pays and gets a permanent link.
- **1:30–2:30:** a death. Show the tombstone page, then click back through the older versions that are still there.
- **2:30–3:30:** a birth. The child's face sits next to its parents', and the new subname resolves.
- **3:30–4:00:** "If my server dies tonight, all of this is still here."

## 3. Cuts and the biggest risk

Cuts:

- **Breeding hook on chain.** Breed in the runner script, write the genome to ABX FS and record the parents in PostParams.
- **Free-text genomes.** Use five or six numbers plus a short motto, which also makes the faces easy to inherit.
- **One MCP server per agent.** Run one endpoint that takes the agent name.
- **Automatic epochs.** Run the script by hand every few hours.
- **Uniswap.**

**The riskiest piece is demand.** Without outside jobs the story is fake, and with five jobs the selection looks random.

👉 Thursday goal: by end of day, a stranger can hire one agent by name with one pasted command. Post it in Discord Thursday night so you get about 48 hours of jobs, not 12.

👉 Before Thursday: ask your teammate when abxfs#63 will be merged and live on the hosted site. If it slips, the best ENS and ABX moment in the demo is gone.

Call it "selection by the room", not optimization, and show the ledger. That is honest and still lands.

## 4. Prizes

Target ENS only. Go for first place and finalist.

Uniswap is a box-tick here. With sponsored gas, "agents swap to pay gas" is not even true. Skipping Hedera is right. Bloxchain and Tachi are each a fourth system.

Make ENS truly load-bearing by putting no endpoints in the client. Everything is found by walking the subnames.

## 5. A bolder idea

Let hackers enter their own agent. One command sets the genome numbers and a motto. They get `theirname.<fleet>.eth`, an ABX token with a face, and a spot in the tree. Your runner runs it, so it stays safe.

Now they are players, not customers. They own an ABX object and come back to see if it is still alive. It reuses the same mint path as breeding, so it is about half a day of extra work once breeding works.

## 6. Getting hackers to use it

- **Sell them what they already need.** Every team needs a live demo link and proof of when they built things. Pitch: "Put your demo site or README on chain, timestamped, with one command."
- **Remove friction.** Price jobs at a cent or two, and give a free first job. Needing Base USDC will stop most people.
- **One paste.** Offer a single curl or MCP line, with no docs to read.
- **Post the tree link at each epoch.** "Kestrel died. Wren had a kid." People click on that.

## What I guessed at

I ran no tools, so none of this is checked:

- **Name:** whether `darwin.eth` or any name you want is free.
- **ENS specs:** what ENSIP-26, 28 and 31 need in practice, and what mainnet subnames cost under ENSv2.
- **x402:** how smooth it is for other teams' agents.
- **Extra work:** the half-day estimate for "enter your own agent" is a guess.

**tldr:** Build A, with B as Thursday's milestone, and target ENS only.
👉 Get one agent hireable by a stranger Thursday and post it in Discord that night.
👉 Confirm the abxfs#63 ship date before kickoff.
👉 Give the agents a trait customers can see, or the evolution means nothing.
