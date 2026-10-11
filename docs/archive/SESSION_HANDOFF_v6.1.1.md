# LocAI Studio — Session handoff, v6.1.1 (8 Sep 2026)

Written at the end of the v6.1.1 build. The master handoff entry has the
mechanism-level record and the thirteen smoke tests; this is the reasoning, what
I got wrong, and what I would do next.

## Why these decisions

**Reading was fixed before anything the review panel recommended.** Four of the
five seats that audited this project read the first 40% of every long document
and wrote digests from it. Acting on their conclusions before fixing the reader
would have been building on a measurement error. Ty saw this himself — "a big
hurdle is getting them all to read files correctly before addressing their
concerns" — and he was right.

**Paging, not a bigger cap.** A larger slice moves the cliff; it does not remove
it. Stating the total, the slice, and the next call turns a silent truncation
into a decision the model can make. The cap still exists (60k per read) because
a context window is finite — the difference is that nothing is hidden.

**The Roundtable transport was rebuilt rather than patched.** Its bug was the
same one fixed three times elsewhere, and a fourth patch would have left a fourth
shape. It now runs the same code path as Projects: accumulate, answer every id,
continue against the response that asked. When two places have the same problem,
they should end up with the same solution, not two.

**The stall got a bound, not a guess.** I could not prove from the log whether
the socket died or the end-of-turn writer was skipped. A watchdog fixes the
user-visible failure either way and does not pretend to a diagnosis I do not
have. If it recurs, the Network tab decides it in one glance.

**Spend became one writer per provider.** Three honest numbers describing three
different things is worse than one wrong number, because every reconciliation
starts by asking which one lies. Now they are three views of one fact, and the
multi-provider surfaces dispatch through a table because an if-chain with a
fallback is how the fifth provider goes missing — this project's oldest lesson.

**Roots exist because Vite watches exactly one folder.** That single fact
answers Ty's crash worry, his clone request, and the safety of a self-heal at
once: the dangerous tree is the app's own, everything else is inert. Read-only by
default because the cost of asking is one click and the cost of not asking is
someone's other project.

**Apply became atomic.** Write-then-verify left a broken file on disk and a
person staring at an error overlay. Backup → write → verify → rollback means the
worst outcome of a bad patch is a wasted turn, and the compiler's own words go
back to the crew as its next task, which is the self-healing loop actually
closing.

## Lessons

1. **Believe the model's report about the wire.** GPT said the file tool cut off
   large documents. It was right, in writing, while being ignored. This project's
   own handoff says a model's self-report is not evidence about its *capabilities*
   — but a report about what it *received* is a bug report.
2. **Types catch what comments do not.** `onSpend` landed on the sender contract
   instead of the component's Props and the compiler found it at four mounts. A17
   keeps earning.
3. **Anchor edits on a unique, complete line.** Two builds running, a
   scripted edit landed inside the wrong JSX branch.
4. **Never `import()` a script whose top level starts servers.** `node --check`
   for syntax, a deliberately started process plus curl for behaviour.
5. **Test the destructive path in the build box.** Writing a deliberately broken
   file into this source and watching it roll back was ten minutes and is the
   only reason I would tell Ty to press Apply.

## What I learned about Ty this round

He trades scope for proof, and says so: "call this v6.1.1, just so we can verify
everything lands — if it does, you can have 6.2." He would rather ship a build
whose every claim is checkable than a bigger one he cannot afford to test. He
also asks the question under the question: "won't that crash me?" was not about
crashes, it was about whether an agent editing live code is safe to allow at all.
Answering the literal question would have missed it.

He notices the small wrong thing and it is usually load-bearing: a duplicated
sentence in a screenshot, a chip reading `<0.01`, a row clipped at its edge. None
of those were cosmetic; two were ledger bugs and one was a container bug.

## Next priorities, and how I would build them

**P1 — Run smokes 1–4 and 8–10.** The two cheap presets exist so this costs under
a dollar. Watch for: the Lead's plan JSON surviving `extractJson`, the first
actual-vs-estimate ratio, and whether the paged reader changes how agents
summarise (it should make them say which lines they read).

**P2 — Project Home.** A `view: 'chat' | 'home'` toggle in `ProjectWorkspace`'s
centre column rendering four cards from data already in hand: files, every
model's chats with their origin tints, the project's memory tier, and its ledger
rows. No new store, ~200 lines.

**P3 — `repo_publish`.** A crew working in the repository cannot hand its output
back to the project store. One launcher read plus one `applyFileWrite` closes it,
so a handoff written to `docs/` also appears as a project file card.

**P4 — Roundtable parallel seats.** Lift the Hub scheduler's per-role
serialisation into `roundtable.ts` as `runRound({ seats, maxParallel })`, keep the
builder seat serialised, order the transcript by completion with a "spoke at"
stamp.

**P5 — Ollama as the Scribe.** A `local` speaker, probe-appear-explain, OpenAI
shape through `makeOpenAiCompatSender`, `rateFor` returns zero, and the Scribe
preset's default provider flips when localhost answers. Nothing in the Hub
changes — that is the point of the registry.

**P6 — Per-root capability profiles.** Now that roots exist, a root could carry
its own verify command (`tsc -b`, `pytest`, `cargo check`) instead of assuming
TypeScript. One field, one spawn, and the self-heal loop works on any project Ty
points it at.
