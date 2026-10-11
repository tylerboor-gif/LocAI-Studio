# LocAI Studio — Build Plan v5.3.2.2
**Base:** v5.3.2.1 as shipped. **Source:** Ty's 4 Sep test pass, twelve items.
**Excluded:** Tiered Memory, the Hub. **Removed this build:** the Anthropic payment
diagnostics (§0.1).

---

## 0. Read first

**Four of your twelve items are one bug.** Items 4, 5, 8 and part of the tips
complaint all come from a single wrong cast in `ProjectWorkspace`. §B.

**Two more are one bug.** Items 1 and 9 — Kimi's and GPT's memory stamps — are the
same lost-update race, and GPT demonstrated it for us in the file itself. §A.

**My v5.3.2.1 memory fix was inert and I should say so plainly.** I added a
"fall back to the file's own header" floor without checking that the header is
*stripped before storage* and regenerated on read from the same sidecar record it
was supposed to cross-check. It could never have worked. §A.3.

Everything below has a traced mechanism. Nothing is marked reproduce-first this
time.

### 0.1 — Removing the payment diagnostics
`ProviderRefusalCard` comes off the Claude account page and
`utils/providerDiagnostics.ts` is deleted, along with the `noteProviderRefusal`
call in `anthropic.ts`. No effort wasted — it was a day's misread and the code is
twenty minutes.

---

## A. THE MEMORY STAMP — A LOST-UPDATE RACE
*Items 1 and 9. This is the actual fix.*

### A.1 Root cause

All provenance for **every** memory file lives in **one IndexedDB document**,
`mem-meta`. `stampWrite` (`memoryTool.ts:296`) is a read-modify-write on it:

```ts
const meta = await readMeta();      // ← reads the WHOLE map
meta[path] = { …, by, at: now, writes: prev.writes + 1 };
await idbPut(META_KEY, JSON.stringify(meta));   // ← writes the WHOLE map back
```

`readMeta` has no cache and no lock. Two writes that overlap both read the same
snapshot, each mutates its own path, and **the second `idbPut` overwrites the
first one's entry with its own stale copy of it.**

Your own screenshot contains the proof. `Core_Memories_GPT.md` reads *"last by
**Claude** 23h ago · 9 writes"* while the body's last line is *"— GPT, 2026-09-04
17:48"*. The record does not merely lag — it names the **wrong model**, because
the snapshot that won the race was taken before GPT's stamp and still carried
Claude's entry for that file.

And the trigger is written into the file two lines above:

> *"LocAI UI parallel-tool-call demonstration requested by the user; core-memory
> write completed."*

Parallel tool calls. Several memory writes in flight from one response, each
racing the others through one document.

`Shared_Memories.md` shows *"just now"* for the same reason inverted: it happened
to be the last `idbPut` to land, so its snapshot won.

### A.2 The fix

**Store provenance per file, not in one map.** `mem-meta:<path>` instead of one
`mem-meta` document. Two files can then never contend at all, which removes the
whole class rather than narrowing the window.

**And serialise stamps for the same file**, because two writes to *one* file in a
single parallel batch still collide. A one-line promise chain is enough:

```ts
/* v5.3.2.2 — stamps for one file are serialised. Per-file keys stop two FILES
   racing; this stops two writes to the SAME file in one parallel tool batch,
   which is exactly what GPT does. */
let stampChain: Promise<unknown> = Promise.resolve();
function queueStamp<T>(fn: () => Promise<T>): Promise<T> {
  const next = stampChain.then(fn, fn);
  stampChain = next.catch(() => {});
  return next;
}
```

**Migrate on read.** `readMeta` keeps reading the legacy `mem-meta` document once
and folds it into per-file keys, so nobody loses history. Delete the old key only
after a successful fold.

**Acceptance:** ask GPT for three parallel core-memory writes, then open the
Account memory pane. `last by` reads GPT, the time is now, and `writes`
incremented by three.

### A.3 Remove the v5.3.2.1 "floor" — it cannot work

`readFileProvenance` reads the stored body and regex-matches the provenance
header. **The header is not in the stored body.** `forStorage()` calls
`stripHeader()` on every write (`memoryTool.ts:489`, used at 659 and 824), and the
header is *generated on read* from `mem-meta`. So the "cross-check" was reading
the very record it was meant to check, found nothing, and returned null every
time. Delete it and the `MemoryManager` reconciliation with it; A.2 makes the
sidecar correct, which is the only real answer.

Keep the `stampWrite` failure logging from v5.3.2.1 — that part is sound and will
now report a genuine failure rather than a race.

---

## B. ONE WRONG CAST, FOUR SYMPTOMS
*Items 4, 5, 8, and the Claude half of the tips work.*

### B.1 Root cause

`ProjectWorkspace.tsx:155`:

```ts
const registryProvider: ProviderKey = provider === 'gpt' ? 'openai' : (provider as ProviderKey);
```

`ProviderId` is `'xai' | 'gpt' | 'gemini' | 'kimi' | 'claude' | 'compare'`
(`projectChat.ts:67`). The tool registry's `ProviderKey` spells Anthropic
**`'anthropic'`**. The mapping handles `gpt → openai` and then **casts `'claude'`
straight through**, producing a key the registry has never heard of. The `as`
silenced the compiler; this is the same shape as the Compare glyph in v5.3.2.1.

Everything downstream of that variable is therefore wrong in the Claude space —
and *only* in the Claude space, which is why it read as five unrelated bugs:

| Consumer | Result with `'claude'` |
|:--|:--|
| `toolsFor(registryProvider, model)` | `[]` → **"This model has no built-in tools"** on a model that has five (item 4, item 8) |
| `snapToolFlags(registryProvider, …)` | no-op → the snapping I added in v5.3.2.1 never ran for Claude |
| `<ChatTips provider={registryProvider} />` | wrong/empty tips (the tips fix, broken for Claude) |
| `approvalScopeFor(registryProvider)` | `'claude'`, while Chat stamps `'anthropic'` — self-consistent inside Projects, inconsistent with the rest of the app |

**And there is a second, different mapping in the same file** (`~line 897`):
`provider === 'gpt' ? 'openai' : provider === 'kimi' ? 'kimi' : provider ===
'gemini' ? 'gemini' : 'xai'` — which drops `'claude'` to **`'xai'`**. Two wrong
mappings, three vocabularies, one file.

### B.2 The fix

**One mapping, in the registry that owns the vocabulary.** Add to
`providerNames.ts` beside `approvalScopeFor`:

```ts
/** v5.3.2.2 — ProviderId ('claude') → ProviderKey ('anthropic'). Two spellings
 *  exist and both are load-bearing; this is the only place that converts. Any
 *  `as ProviderKey` on a ProviderId is this bug. */
export function registryKeyFor(p: string): ProviderKey { … }
```

Replace **both** mappings in `ProjectWorkspace`, then
`grep -rn "as ProviderKey" src/` and check every remaining cast against its
input type. That cast from a wider union is the signature.

### B.3 The rest of item 8 — Projects' rail is missing model rules

Separate from the cast, and genuinely missed on the pass where I was auditing
these rails. The Projects rail has a bare temperature slider and nothing else.
The chat rail resolves three things per model and Projects resolves none:

- **`temperatureFor`** — the Projects slider ignores it. Claude 5 models set their
  own temperature and the parameter is refused; the rail let you set 0.7 and the
  request carried it. Lock and label, exactly as `ChatConfigPanel` does.
- **`thinkingFor`** — no adaptive-thinking control at all in Projects. Claude
  Fable 5.1 must send no `thinking` field; Opus 5 cannot disable it above `high`.
- **`effortLevelsFor`** — no effort control in Projects, on any provider.

**Do it by sharing, not copying.** These three live inline in `ChatConfigPanel`.
Extract a `ModelRulesSection` the way `AppToolsSection` was extracted in
v5.3.2.1, and mount it in Projects *and* the Roundtable seat rail. Copying them
is how Projects fell four versions behind in the first place.

### B.4 Item 4's other half — GPT Projects showing Astra's tools

`ProjectWorkspace.tsx:282`: `if (!model && models.length) setModel(models[0].id);`

Projects defaults to **the first model in the list**. v5.3.2 put `gpt-6-astra`
first in `CHAT_ORDER`, so GPT Projects silently defaulted to Astra — which is why
its rail offers Tool search, Hosted shell and Skills while Chat and Code do not,
and why it would have failed on send.

**Fix:** a per-provider default that names a model rather than taking whatever
sorts first, and a check that the default is actually in the live list. A
positional default is a default that changes whenever someone reorders a menu.

### B.5 The Roundtable audit, since you asked

Same three checks: does the seat rail resolve `temperatureFor`, `thinkingFor` and
`effortLevelsFor` per seat? Your screenshot shows *"This model does not expose a
reasoning-effort control"* for some seats and a Low/High/Max row for Kimi, so
effort is partly there. Temperature shows `1 · fixed` for Claude, which is
correct. **Walk all five seats against §J's grid and fix what the grid finds** —
not what the screenshot happened to show.

---

## C. PROJECTS: THE LOST TURN AND THE CRASH
*Item 6. Two faults, and the first one explains why you were billed for nothing.*

### C.1 The turn is only committed after the send resolves

`ProjectWorkspace.tsx:481` — the assistant message is written into the chat by a
single `patchChat` **after `await send()` returns**. Until then the streamed text
lives in `streaming`, a piece of component state.

So a reload mid-stream loses the whole reply, however much of it you had read.
That is exactly what you saw: the answer was on screen, the tab reloaded, the
answer was gone, and the tokens were spent because the request completed on the
provider's side regardless.

The `catch` block keeps a partial answer — but a crash-and-reload never reaches
the `catch`.

**Fix:** commit the assistant message when the stream **starts**, with empty
content, and patch its content as chunks arrive — the shape `Chat.tsx` already
uses with `setMessages` and a message id. The transcript then always holds what
was received, and the reload keeps it.

### C.2 The crash — a re-render storm, not a leak

Every chunk calls `setStreaming(acc)` with the **whole accumulated answer**, and
the transcript re-renders. `InterleavedTurn` re-parses that growing markdown on
every chunk, so a reply of *n* chunks does O(n²) parse work — and this turn had
359 KB of project files in the same render tree.

**Fix, in order of value:**
1. **Throttle the streaming render** to ~16 ms with a ref holding the true buffer,
   so the parse count is bounded by time rather than by chunk count. This is the
   fix; the rest are hygiene.
2. Memoise `InterleavedTurn` on its content so committed turns do not re-parse
   when the live one changes.
3. Do not hold full file text in render state — `resolveContextFiles` output
   belongs in a ref, read at send time.

**Acceptance:** ask Claude to read eight project files and write a long answer.
Memory should stay flat during the stream, and a reload mid-answer should keep
what had arrived.

---

## D. THE PROJECTS RAIL — REMOVE, DON'T RE-EXPLAIN
*Item 3.*

I read "the ceiling should be off by default" as "open it to maximum". You meant
**take the control away**. Remove the max-tokens slider from the Projects rail
entirely and send the model's own maximum. The rail keeps one line saying the
dollar ceiling is the bound that applies, which is true and is the only number
you should have to think about on a long-form surface.

Same in the Roundtable seat rail.

---

## E. STREAMING FEEDBACK IN PROJECTS
*Item 5.*

Projects renders `streaming` as raw text with a pulse dot. It never got the
v5.3.0/v5.3.1 turn treatment: no `Round N — tool` rows, no `ToolDisclosure`, no
line break per round, no tool-status line.

Projects **does** call `logWork` through `runClientTool`, so the rows exist — they
are simply not rendered in the transcript. Mount `ToolDisclosure` against
`turnId`, exactly as Chat and the Roundtable do, and emit the round row from the
Projects tool loop the way `runProposal` and `toolLoop` do.

---

## F. THE CORE SYSTEM PROMPTS
*Item 7, and one of these is a lying control.*

**F.1 — The two empty boxes are empty because there is no text.** I added
`projects` and `compare` to `systemPromptDefs` with `fallback: ''` and a `derived`
note. The card renders an editable field for the fallback, so both show a blank
box that looks broken.

**F.2 — Compare's box does nothing, which is worse.** Compare hardcodes
`systemPrompt: ''` in its request builder. Typing in that account field changes
nothing. Compare already has a per-session system prompt in its own composer
(*"Optional system prompt — sent identically to all five"*), which is the real
control. **Make the account entry read-only** with the explanation, or delete it.
An editable field that is not read is the exact failure this page exists to
prevent.

**F.3 — Projects' box should hold the real default.** Projects sends the
project's own instruction. Give this entry the app's default project instruction
as its `fallback` so it has content, and state that a project's own instruction
replaces it.

**F.4 — Audit all of them, per provider, end to end.** For each entry: does the
text it shows match what the transport actually sends, does editing change the
request, and does saving survive a reload. Any entry that fails becomes read-only
until it is wired. **This is the whole point of the page** and it has never been
verified as a set.

---

## G. MODELS — AVAILABILITY, NOT ABSENCE
*Items 2 and 11.*

**G.1 — Astra flashes then vanishes.** The fallback list renders first, the live
catalog fetch resolves, and `curateModels` drops anything not in it. So a model
this build knows appears for one frame and disappears with no explanation.

**Fix:** render known-but-unavailable models **greyed and unselectable**, with the
reason inline — *"not on your key yet"*. That is honest, it is stable across the
fetch, and it answers the question at the point of confusion instead of on the
account page.

**G.2 — Does the sweep re-check? No.** `fetchOpenAIModels` runs when the account
page mounts or the key changes. Nothing re-checks, so a model that becomes
available mid-session stays greyed until reload.

**Fix:** re-fetch on a long interval and when a space is entered, and surface
"checked N minutes ago" with a manual refresh. When a previously-greyed id
appears, it simply becomes selectable — no notification needed, the grey lifting
is the notification.

**G.3 — Every account tab gains the model query** (item 11). xAI has one; the
other four do not. Each provider's catalog endpoint differs, so this is per
provider, not one component with five callers:

| Provider | Endpoint | Note |
|:--|:--|:--|
| xAI | exists today | the reference implementation |
| OpenAI | `/v1/models` | already fetched; needs the UI |
| Anthropic | `/v1/models` | supported; never called here |
| Gemini | `models.list` | different shape — `models/*` names, not bare ids |
| Kimi | `/v1/models` | OpenAI-shaped |

Share the *card*, not the *fetch*. The `CatalogReadoutCard` from v5.3.2.1 already
has the right shape; give each provider its own fetch feeding the same readout.

---

## H. GPT FILE SEARCH
*Item 12.*

Correct that it is unrelated to Gemini's. Gemini's File Search reads a store on
your Google account; **OpenAI's reads a vector store you create on your OpenAI
account**, referenced by id (`vs_…`).

`ChatConfigPanel` already has `vectorStoreIds` on the config and passes it to the
tool row's `configured` check — and, exactly like Gemini before v5.3.2, **there is
no field in the rail to set it**, so `requiresConfig` keeps the toggle disabled
forever.

**Fix:** the same shape as the Gemini store input — a `vs_…` field in the GPT
rail, shown only when the model can host File search, with the toggle unblocking
once it is set. Then verify the id reaches the request as
`{ type: 'file_search', vector_store_ids: [...] }`, because the config field
existing is not evidence that the sender reads it.

**Global check:** `grep -rn "requiresConfig" src/` and confirm every tool with
that flag has somewhere to supply the config. A tool that can never be enabled is
a rail entry that lies.

---

## I. PROJECTS GAINS THE SAVED SYSTEM PROMPTS
*Item 10.*

Each space's Chat and Code tabs have preloaded prompt presets — and they differ
per provider (your GPT screenshot shows General / Advice / Research / Code /
Writing / Concise; other spaces have their own) — plus the user's saved prompts.

**Where:** the Instruction tab of the Files/Instruction/Notes panel, as a row of
chips beneath the text field. Selecting one writes it into the field; it does not
apply invisibly, so what is sent is always what you can see.

**Per provider, from the existing source.** The presets already live per space —
read them from wherever the Chat rail reads them rather than defining a Projects
copy. Saved prompts come from the same store the composer's Prompts control uses,
filtered to that provider.

---

## J. THE GRID — walk it, do not sample it

Item 8 landed because I fixed what a screenshot showed. Fill this in per cell.

| | xAI | GPT | Gemini | Kimi | Claude |
|:--|:-:|:-:|:-:|:-:|:-:|
| Projects rail: hosted tools listed correctly | | **B.4** | | | **B.1** |
| Projects rail: app tools listed | | | | | |
| Projects rail: temperature locked per model | **B.3** | **B.3** | **B.3** | **B.3** | **B.3** |
| Projects rail: thinking control correct | **B.3** | **B.3** | **B.3** | **B.3** | **B.3** |
| Projects rail: effort rungs correct | **B.3** | **B.3** | **B.3** | **B.3** | **B.3** |
| Projects: model default is named, not positional | | **B.4** | | | |
| Projects: tool rows + round markers render | **E** | **E** | **E** | **E** | **E** |
| Projects: turn survives a reload | **C.1** | **C.1** | **C.1** | **C.1** | **C.1** |
| Projects: preset + saved prompts available | **I** | **I** | **I** | **I** | **I** |
| Roundtable seat: same three model rules | **B.5** | **B.5** | **B.5** | **B.5** | **B.5** |
| Memory stamp survives parallel writes | **A** | **A** | **A** | **A** | **A** |
| Account: model query card | ✅ | **G.3** | **G.3** | **G.3** | **G.3** |
| System prompt entry edits the real request | **F.4** | **F.4** | **F.4** | **F.4** | **F.4** |
| File search has somewhere to configure it | n/a | **H** | ✅ | n/a | n/a |

---

## K. ORDER OF WORK

| Gate | Work | Why here |
|:--|:--|:--|
| **1** | **B.1/B.2** — one provider-key mapping, both call sites, sweep the casts | Four symptoms, one line. Everything else in Projects is measured against a rail that is currently wrong for Claude. |
| **2** | **A** — per-file provenance + serialised stamps, remove the inert floor | Your oldest open bug and my worst miss. |
| **3** | **C.1** — commit the turn at stream start | You are being billed for answers the app throws away. |
| **4** | **C.2** — throttle the streaming render | The crash. |
| **5** | **B.3/B.5** — extract `ModelRulesSection`, mount in Projects and Roundtable | The audit I should have done last build. |
| **6** | **B.4 · D** — named model defaults; remove the token slider | |
| **7** | **E** — tool rows and round markers in Projects | |
| **8** | **G.1/G.2** — greyed models, periodic re-check | |
| **9** | **H** — GPT file search field, plus the `requiresConfig` sweep | |
| **10** | **F** — system prompts audited end to end, per provider | |
| **11** | **I** — preset and saved prompts in Projects | |
| **12** | **G.3** — model query on the four remaining account tabs | |
| **13** | **§0.1** removal, docs, walk §J, package | |

**Nothing is cut.** If a gate cannot be finished it stops at a green typecheck
with the item named in the handoff, not half-wired.

---

## L. STILL OWED, UNCHANGED

1. Compare's multi-round prompt display — deferred by Ty, to be mocked first.
2. `apply_patch` execution — registered, gated, not offered.
3. The `App.tsx` seam — overdue.
4. Bundle chunking past Releases.
5. Lint: 174 findings.
