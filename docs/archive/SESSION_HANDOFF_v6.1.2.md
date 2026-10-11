# LocAI Studio — Session handoff, v6.1.2 (8 Sep 2026)

The master handoff entry has the mechanisms and the fourteen smoke tests. This is
the reasoning, what went wrong, and what I would build next.

## Why these decisions

**The audit came before the fixes, and it found my own shape.** Ty asked for a
partial-implementation sweep after the Roundtable burned real money on a bug I
had "fixed" one build earlier. The finding was that A24 landed in `read_file` and
not in the sentence that announces truncation — so three of five seats obeyed a
prompt that was complete and wrong. Two more instances fell out of the same
search: Chat and Code kept a private copy of the file budgets and had no file
tool at all, and two price resolvers disagreed about whether a model had a rate.
The lesson I'd carry forward is narrow and useful: after fixing a capability, go
read every *sentence* the app says about that capability, not just every call
site. Call sites were already covered by A3; prose wasn't covered by anything.

**Estimates became ranges rather than better point figures.** I could have tuned
the constants and quoted a single number closer to the truth. But the spread
between "the Lead answers from the goal" and "the Lead reads every file it was
shown" is genuinely an order of magnitude, and a point estimate hides that the
user's own choices — files in scope, effort, tool rounds — are what move it. The
button showing `$0.03–$0.40` is honest about a decision the user can influence.

**Files in scope start empty.** Ty caught that a new job silently carried a whole
file store into its first prompt while the only control that turns files off
lives in a rail that doesn't exist until the job does. Cost before consent. The
default is now nothing, the composer asks, and it shows the character count of
what the first turn will carry.

**Visibility was recovery, not construction.** Everything the Crew room shows was
already assembled and sent — the app was throwing it away. That's why the whole
feature is a few fields on `HubTask` and a throttled write. The one design choice
worth naming: partial text flushes every 400ms rather than every token, because a
patch per token re-renders the board and persists the job store on every frame,
which is the v5.4.1 idle-crash shape.

**Projects became a space because the alternative decorates the problem.** My
v6.1.1 origin grouping and the auditor's "freeze the contract" both answer the
question *why is GPT's project in xAI's space* instead of removing it. The store
had been shared since v6.0; only the page's location still pretended otherwise.
And the arm table is the honest test of whether the registries are strong enough:
adding the space produced exactly two compiler errors, both tables missing a row,
and App.tsx got shorter.

**One risk I took deliberately:** the Projects collapse changes a mount that five
provider spaces used to own. `ProjectWorkspace` is unchanged when `providerChoices`
is absent, so any other host still gets the old behaviour, and the model resets if
the held id isn't in the new arm's catalog. Smokes 9 and 10 are the ones to run.

## Lessons

1. **Fix the prose, not just the plumbing.** A28 exists because a correct tool
   behind an incomplete sentence is an incomplete fix.
2. **Write the file per edit.** A scripted batch asserted mid-way and wrote
   nothing, so a change I believed was in had to be re-applied a gate later.
   Verify after every batch, or write incrementally.
3. **Types keep catching what comments don't.** `onSpend` on the wrong interface
   in v6.1.1, `providerChoices` here — both found by the compiler at the call
   sites, neither by review.
4. **The registries earn their keep at the moment of change, not at rest.** Nine
   spaces existed before this build; adding the tenth cost two table rows.

## What I learned about Ty this round

He reads the analysis someone else wrote and brings it in rather than paraphrasing
it — and he's right to, because the auditor's `TOTAL_ATTACH_CHARS` finding was
precise and checkable. He also tells you when your implementation of his own idea
isn't good enough ("I don't much like the way you implemented it, or his idea"),
which is more useful than agreement. And he asks the question under the question:
"won't that crash me?" wasn't about crashes, and "is another space another parity
risk?" wasn't really about spaces — it was about whether the architecture can
absorb growth without the lifecycle bugs coming back. Answering the literal
question would have missed both.

He trades scope for proof and says so. Given the choice between shipping and
verifying, he picks verifying — and then asks for the whole plan in one build
anyway, because he'd rather test one thing thoroughly than two things twice.

## Next priorities, and how I would build them

**P1 — Run smokes 1–3, 5–7, 9.** Cheap, and they cover every mechanism this build
touched. Watch particularly whether the paged reader changes how agents summarise
(they should now say which lines they read) and whether the plan range brackets
the actual.

**P2 — Project Home.** Now trivial to place: Projects is a space with one mount,
so a `view: 'chat' | 'home'` toggle in the centre column renders four cards from
data already in hand — files, every model's chats with their tints, the project's
memory tier, and its ledger rows. No new store.

**P3 — `repo_publish`.** A crew working in the repository still can't hand its
output back to the project store. One launcher read plus one `applyFileWrite`.

**P4 — Retire the arm concept upward.** Now that `PROJECT_ARMS` exists, the same
table would let a *chat* carry its own provider rather than the surface carrying
one — which is the last step to "continue any conversation with any model" and
removes `chatIsForeign` entirely. It needs `ProjectWorkspace` to read the provider
from the active chat rather than a prop, which is a real refactor and should ship
alone.

**P5 — Per-root verify commands.** Roots exist; each could carry its own check
(`tsc -b`, `pytest`, `cargo check`) instead of assuming TypeScript. One field, one
spawn, and self-heal works on any project Ty points it at.

**P6 — Estimator calibration.** After ten jobs the Global Ledger has the ratios;
the constants are named exports in `hubCost.ts` so tuning is one diff.
