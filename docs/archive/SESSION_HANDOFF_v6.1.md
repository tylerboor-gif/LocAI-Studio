# LocAI Studio — Session handoff, v6.1 (8 Sep 2026)

Written by Claude at the end of the 6–8 Sep 2026 build session (v5.5.0.2 → v5.5.0.3 → v5.5.1 → v6.0.0 → v6.1.0) for whoever picks this up — human or model. The master handoff (`docs/LocAI_Master_Handoff.txt`, entry v6.1.0) has the mechanism-level record and the smoke list; this file is the part a handoff usually leaves out: why the decisions went the way they did, what I got wrong, what I learned about working with Ty, and what I would build next and how.

---

## 1. Why the decisions went the way they did

**Estimates by arithmetic, never by a model.** Ty's ask was "no anxiety that hitting Plan costs real dollars." The obvious implementation — ask the Lead to estimate — fails twice: it costs a turn to produce the number, and the number is a guess a model has no way to check. The app already keeps every provider's pricing table (`OPENAI_CHAT_PRICING`, `KIMI_PRICING`, `CLAUDE_PRICING`, the xAI price fields on `CHAT_MODELS`). `hubCost.ts` multiplies those by a stated reading model: a turn reads what it is handed (system + task + dependency results + the files it is likely to open, capped at 40k chars) and writes ~1,500 tokens. The two assumptions are written in the file header and the UI says *est.* everywhere. The Global Ledger keeps actual÷estimate per job precisely so the constants can be tuned from evidence after ten jobs rather than argued about now.

**The repository through the launcher, not the browser.** The roadmap said `showDirectoryPicker`. Three things argued against it: it is Chrome-only (Ty had just migrated, and did not want a reason to migrate back), it hands a folder to the browser (so the guard would live in the renderer), and it cannot run `tsc`. A Node process already runs in the repo on loopback for the local backends. Adding `/repo/*` there put the allowlist and never-write list server-side — the v5.4.1 audit's exact recommendation — works in any browser through Vite's proxy, and made the verify gate real. The cost is that it is dev-only (`npm run dev`), which for this project is every session.

**Repository writes never run unattended, even under standing consent.** Project-file writes land as revisions with no card because the project store keeps history and the write guard bounds the damage. A repo write can break the build. So `repo_write` queues on the task; the user applies from the Board; the launcher backs up, writes, and runs `tsc -b`; the result shows on the task. Ty's caveat — "the user needs full visibility and edit/delete/retrieval access" — became `RepoBrowser` on every Account tab, driven by the same endpoints and the same guard, with `.hub-backups` as the retrieval path. One set of rules for crews and the user.

**Reconcile archives; it never deletes.** The memory sprawl in Ty's screenshot had a mechanical cause (the v6.0 project merge orphaned tiers keyed on dropped project ids) and a testing cause (the same digest written under three ids). Both are fixable by lookup — `mergedFrom` was recorded by the migration for exactly this — and by body comparison. Because those digests cost real money to compile, the safe operation is a move into a tier models cannot read (`/memories/archive/…`), shown greyed in the pane, with the plan displayed before anything moves.

**Compaction at job end by logic.** Folding a job's run-tier notes into one project-tier file is concatenation with a header, not summarisation. A model turn would cost money and could drop things. If Ty wants a *summary*, that is a Scribe task in the next job, and it will be estimated like any other.

**Presets: built-ins from code, yours persisted.** Built-ins are re-read from code on every load so a build can improve them; user presets are the only thing stored. "Copy" on a built-in makes an editable one. This is the same rule as Roundtable stances (custom as copies) and it prevents the "my edit vanished" class of bug from `LocAI_Session_Handoff §2.6`.

**Tokens over literals, even in a hurry.** I shipped hex colours in the Hub CSS and the first HubWorkspace, caught it at the end, and replaced them with `--green`/`--amber` (added to `00-tokens.css` in both schemes) and `SPACE_TINT` from `spaces.ts`. Ty's light/dark rule from the v6.0 feedback is why this matters: a literal that looks right in one scheme is a bug in the other.

**What I said no to, quietly, and should say out loud.** Per-role MCP toggles: MCP servers apply globally through `mcpForRequest` on every speaker turn; a per-role toggle would need a change in the sender's dependency shape and I judged it below the line. Computer/browser use in crews: HITL screenshots cannot run unattended; excluded with the reason on the chip. A `readCore` toggle that did not actually restrict reads: I found `allowCore` already existed in the scope, so the toggle is honest (job-private vs read everything).

## 2. Lessons learned this session

1. **A hand-typed anchor is the same bug as a hand-typed registry.** The one tsc failure in this build was a Python edit that anchored on `rfind('<div')` and landed inside a ternary. Anchor on a unique, complete JSX line. (Same shape as the "spread the registry" clause — a shortcut that survives until the next entry.)
2. **Do not import a script whose top level starts servers.** A `node -e import(...)` self-check launched Vite in the sandbox and cost the rest of a turn. `node --check` is the syntax gate; the first live request is the behaviour gate.
3. **Before implementing a roadmap item that names a browser API, ask whether a process already sits in the right place.** The launcher was the answer to directory access, the verify gate, and repository visibility at once.
4. **When the user's fix request is symptom-shaped, find the one mechanism.** "Lead button doesn't take" and "the brief is hard to edit" were one cause: a draggable ancestor. One handle fixed both.
5. **Say what was not built in the same breath as what was.** The Project Home pane is named as not built in the handoff, the roadmap, and here. Ty catches quiet omissions; naming them costs nothing and keeps the next person from assuming.
6. **State saved per gate is what made "resume" free.** `BUILD_STATE.md` with DONE/TODO per gate, `snap-*` copies of `src/` at each green gate, and a rule of never leaving the tree red meant the tool-ceiling cut-off mid-build cost zero rework.

## 3. What I learned about Ty

- He asks for more than a cautious plan offers, and means it. Twice he said the plan underestimated what he wanted; the third time I planned to the edge and he said "that's a v6.1, alright." Plan to the edge; state limits plainly; let him pull back.
- His caveats arrive late and are load-bearing. "Files need a download button" and "the user needs full access to the repo" came in the resume message. Both were right and both were cheap once the plumbing existed. Leave room in the last gate for the caveat that will come.
- He tests everything, on a real key, and reports evidence: a screenshot of fifteen memory files told me more than a paragraph would have. Read screenshots as data.
- He cares about the *feel* of a product for a first-time user — tooltips everywhere while a space is tuned, labels on paid actions, no jargon at the button. "It shouldn't feel like work."
- He is budget-bound and says so. "Save your work so you can resume without token burn" is a standing instruction, not a mood. Batch edits; never re-read; snapshot at green.
- He will let you name the version if the plan earns it, and he will hold you to it.

## 4. Next priorities, and how I would architect them

**P1 — Live-run the new loop and tune the estimator.** Smokes 2, 4, 6, 7 in the master entry. Watch three things: whether the Lead's JSON survives `extractJson` (if Plan returns no tasks, that is the suspect), whether the review gate's attention signal is visible enough, and the first ten actual÷estimate ratios. Then adjust `estimateTask`'s reading model (the 40k cap, the per-round overhead, the 1,500-token output) from the Global Ledger. Architecture: keep the constants in `hubCost.ts` as named exports so tuning is one diff.

**P2 — Project Home pane.** The one v6.1 item not built. I would add a `view: 'chat' | 'home'` toggle in `ProjectWorkspace`'s centre column: Home renders four cards from data already in hand — files (FileContextPanel in read mode), every chat across providers (with the origin tint), memory for the project tier (`listMemory` filtered by `scope/proj:<id>`), and spend (`ledger` filtered by `projectId`). No new store. ~200 lines, one CSS block.

**P3 — Proposed-write diffs.** Today the Board shows the proposed file whole. Add a side-by-side of `repo_read` (current) vs proposed in the preview pane: `PreviewPane` already renders revisions; a `kind:'diff'` payload with two texts and a simple LCS line diff (fifty lines, no library) would make Apply & verify a decision rather than a leap.

**P4 — Roundtable parallel seats (Hub Phase 2).** The Hub scheduler already runs roles in parallel with per-role serialisation. I would lift `runTask`'s pattern into `roundtable.ts` as `runRound({ seats, maxParallel })`, keeping the builder seat serialised and the transcript ordered by completion with a "spoke at" stamp. The seat object model is right; only the loop changes.

**P5 — Ollama as the Scribe.** A `local` speaker in `Speaker`, a probe-appear-explain space (the pattern Forge/unComfy use), an `apiBase: '/ollama'` through `makeOpenAiCompatSender` (Ollama speaks the OpenAI shape), `rateFor('local') = [0, 0]`, and the Scribe preset's default provider flips when the probe answers. Nothing in the Hub changes; that is the point of the registry.

**P6 — Repo ↔ project sync.** A job with output `repo` cannot today hand its docs to the project store. A `repo_publish(path → project file)` tool (one line in the launcher: read; one in `fileToolFor`: `applyFileWrite`) closes the loop so the handoff a Scribe writes to `docs/` also appears as a project file card.

**P7 — Per-role MCP.** Change `SpeakerRunArgs` to carry `mcpServers` per turn (default: the global list) and let the role card list them as chips like tools. Small; the senders already take `mcpForRequest(provider, list)`.

**P8 — Packaging.** Unchanged from the audit: Tauri 2 + the launcher as the sidecar. The launcher is already the proxy table, the repo reader, and the verify gate; the .dmg is a window around it plus Keychain. Do not start it before P1–P3 are proven.

---

*Everything above is on disk in the package; the master handoff entry has the smoke list. Tree green at 6.1.0: `tsc -b` 0, `vite build` ok, `check-version` ✓.*
