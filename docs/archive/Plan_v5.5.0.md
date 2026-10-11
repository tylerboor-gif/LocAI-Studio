# LocAI Studio — Plan v5.5.0
**Base:** v5.4.1.2, which passed 8 of 10. **Contents:** the three open items, then
Hub Phase 1 re-scoped for Chrome — and Astra landing changes what is possible.

---

## PART ONE — THE THREE OPEN ITEMS

### A. Promote creates a new file instead of adding to the one you meant
*Smoke 5.*

**Root cause, confirmed.** `memoryTool.ts` `case 'promote'`:

```ts
const leaf = from.split('/').pop();
const to = `${MEMORY_ROOT}/${leaf}`;
```

It copies the entry to the **root of memory under its own name**. Your Memory
pane shows exactly that: `Research_md_digest.md`, `Research_Digest.md`,
`LocAI_Project_Findings.md`, all sitting at root beside the five core files.

So Grok did write — the pane proves it — but not where you asked. "Promote to
your core memory file" means *append to `Core_Memories_Grok.md`*, and promote has
never done that. GPT and Claude "starting another core memory file" is the same
behaviour seen from the other side.

**Fix.** Promote appends into the writer's own core file, under a short header
naming where it came from:

```
## From project scope · Research_md_digest.md · 2026-09-06
<body>
— Grok, 2026-09-06 20:50
```

The standalone root file only happens if the model explicitly asks for a new name
(`promote … as <name>`). Provenance still records `promotedFrom`.

**Cleanup:** yes, clear the four stray root files before retesting — they are
real writes to a real store, not artefacts, and leaving them makes the next
manifest noisy. Use Clear entries, not Delete, if you want the history.

### B. The composer floats and the transcript can't reach it
*Smoke 9.*

**Root cause, confirmed.** `.chat-composer-shell` is:

```css
position: fixed;
left: calc(var(--sidebar-w) + 20px);
right: calc(var(--rail-w) + 20px);
bottom: 20px;
```

**Fixed to the viewport.** So moving it inside the centre column in v5.4.1.2 did
nothing for its width — it still spans sidebar-to-rail — and because it is out of
flow entirely, the transcript has nothing to end against. That is the dark gap in
your screenshot: the column ends where its content ends and the composer floats
below it.

**Fix.** A `.chat-composer-shell--inline` variant — `position: static; width:
100%` — used by Projects and the Roundtable, where the composer belongs to a
column. Chat and the generative pages keep the floating one, which is correct
there because they have no side panes to be narrower than. The transcript then
gets `flex: 1; min-height: 0` and ends at the composer.

### C. Claude answers in one block instead of round by round
*Your note.*

Every other provider interleaves: text, tool row, line break, text. Claude's
project turns arrive as a single dump.

**Not yet confirmed, and I want one check rather than a guess** — three builds
have been spent on guesses. The check is narrow: does `claudeProjectSender` pass
its `onChunk` into **every round** of the awaiting tool loop, or only the first?
`sendClaudeMessage` streams; the loop that continues after a tool result is where
a per-round emit gets dropped. Chat's Claude path interleaves correctly, so the
answer is a diff between two callers of the same transport — the same shape as
every other miss this month.

---

## PART TWO — HUB PHASE 1, RE-SCOPED

### What Astra changes, immediately

**GPT-6 Astra is live on your key**, which unblocks `apply_patch` — registered,
gated and wired on the request side since v5.3.2 and deliberately switched off
because nothing could answer an `apply_patch_call`.

That moves write-back from "build the executor and hope" to "build the executor
and test it this session." It also means **Phase 1's write half can be proven
before the read half is finished**, which is a better order: patches against
project files first, then repo access.

### What Chrome changes

`showDirectoryPicker()` — Chrome and Edge, not Safari. You grant access to a
folder once; the app reads and writes real files in it, with the browser's own
permission prompt as the security boundary.

**This replaces most of Phase 1's server work.** No endpoints, no path-traversal
test on a route, no allowlist to maintain — the user picked the directory and the
browser enforces it. What it does **not** give is process execution, so `tsc` and
the linter still need the local server. Those belong to Phase 4 (Diagnose), not
here.

**Practical shape:**
- A "Connect a folder" control in the Projects rail. The handle persists in
  IndexedDB, so it survives a reload with a re-prompt.
- `repo_list` / `repo_search` / `repo_read` become directory-handle walks.
  **Search before read still holds** — a repo is bigger than any context, and
  `repo_read` takes a line range.
- The digest mechanism applies unchanged: read once, digest, don't re-read until
  the hash changes. That is now proven working as of v5.4.1.2.
- Safari degrades to project files only, with the rail saying so.

**OPFS** is worth a look later for the archive — origin-private storage is faster
and less eviction-prone than IndexedDB — but it is a migration, not a feature, and
it does not belong in the same build as repo access.

### Phase 1, revised order

| Gate | Work |
|:--|:--|
| **1** | **A · B · C** — the three open items |
| **2** | **The `App.tsx` seam.** `utils/senders.ts`, `utils/runAppTool.ts`. Two builds in a row have added to a 4,700-line file and the orchestrator cannot live there. First, not alongside. |
| **3** | **`apply_patch` execution.** Parse `apply_patch_call`, render the V4A diff on the approval card, apply to project files, answer with `apply_patch_call_output`. Testable on Astra now. |
| **4** | **The Projects builder** — a per-project "this chat may write to project files" switch, off by default, every write showing a diff. |
| **5** | **Directory access.** `showDirectoryPicker`, persisted handle, the three repo tools, Safari fallback. |
| **6** | **The verify gate and the exclusion list**, both non-negotiable from the first line: no patch applies until `tsc -b` passes, and `toolApproval.ts` plus server config are readable and never writable. |
| **7** | Memory read budget and `compact`. Lessons accrete; a scope with sixty entries is a manifest nobody reads. |

Gates 2–4 are one shippable release: **LocAI can edit its own project files under
approval.** Gates 5–7 are the second.

---

## PART THREE — THE TWO COST IDEAS

Not for the next build. Recorded because both are better than they first look,
and one of them needs reframing.

### 1. "Ask Gemini" — reframe it as "ask the cheap seat"

The instinct is right: a global quick-ask for one-off questions that should not
cost flagship money. Tying it to Gemini specifically is the part I would change.

**Better shape:** a topbar quick-ask that routes to **whichever model you have
marked as your cheap default** — Gemini free tier, Haiku, Grok, or a local model
once Ollama is in. One control, one setting, and it stays right when the free
tier's terms change or you switch providers.

Two things to design around: a free-tier key is a *different key* from your paid
one, so the account page needs to hold both without confusing which is billing;
and rate limits mean the widget has to fail gracefully into "ask the paid one
instead" rather than just erroring.

**Where it pays off most:** the Hub's docs seat. A crew that runs its handoff and
changelog writing on a free or near-free model is materially cheaper per job, and
that seat does not need a flagship.

### 2. Ollama — the strategic answer

You named the tension yourself: local generative tabs are built for you, not for
thee. The honest resolution is the one Forge and unComfy already use — **a space
that only exists when the machine answers.**

**The product shape:** LocAI probes `localhost:11434` on load. If Ollama responds,
a local space appears with the models it actually has. If not, nothing appears
and nobody sees a dead tab. Same posture as the GPU spaces, and it obeys the
standing rule about never building for one setup: the models come from the
endpoint, never from a hardcoded list.

**What it is genuinely good for**, and this is the strategic case rather than the
enthusiast one:
- **Free tokens for work that does not need to be brilliant** — handoffs,
  changelogs, HISTORY entries, digests of files someone else already read. In the
  Hub's crew these are the docs seat, which is ~20% of a job's cost today.
- **Work you would rather not send anywhere.** A local model reading your repo is
  a different privacy posture from a hosted one, and this app's stated principle
  is local-first.
- **A free failure mode.** Retries, sanity checks and "did this file change"
  questions cost nothing.

**What it is not:** a flagship seat. An 8B model leading a design sprint produces
work you pay a flagship to correct. Scope it as the cheap seat and it earns its
place; scope it as a peer and it costs more than it saves.

**One caution.** It is the third "only works if your machine has it" space after
Forge and unComfy. Before adding a fourth, the pattern deserves one shared
treatment — probe, appear, explain in one place — rather than a third bespoke
implementation.

---

## Still owed
Bundle chunking past Releases · 174 lint findings · PDF support · the roundtable
half of smoke 10.
