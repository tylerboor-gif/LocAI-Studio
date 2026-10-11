# LocAI Studio — Build Plan v5.3.2.1
**Base:** v5.3.2 as shipped. **Source:** Ty's 4 Sep test pass + seven bugs.
**Excluded:** Tiered Memory, the Hub.

---

## 0. Read first

Every root cause below was traced in the v5.3.2 tree; line numbers are real. Two
items are marked **REPRODUCE FIRST** — those are cases where I can describe a
mechanism and be wrong, and I would rather instrument than guess.

**Most of this list is one bug.** Gemini failing in Projects, in Compare, in
Roundtable and on Test 7 is a single omission repeated three times, and it is mine
from v5.3.1/v5.3.2. Fixing it properly closes five reported failures at once.

**One report is already fixed and reads as broken** — see §E.2. Worth knowing
before you spend a test on it.

---

## A. THE GEMINI DIALECT — ONE OMISSION, THREE SURFACES
*Closes Test 3A, Test 4 (Gemini), Test 7, Test 12.*

### A.1 Root cause

Your error, verbatim and repeated once per tool:

> `Invalid JSON payload received. Unknown name "additionalProperties" at 'tools[0].function_declarations[0].parameters': Cannot find field.`

This is a bug the project already solved. `appTools.ts:200–262` carries a full
write-up of it from v5.2.5 — Google's `function_declarations` take a subset of
OpenAPI 3.0, `additionalProperties` is refused outright, and `geminiSchema()`
exists to strip it. There is even a v5.2.5.1 note about the follow-up bug that fix
introduced.

**`geminiSchema()` is called in exactly one place: `App.tsx:942`** — inside
`geminiSender`, the Gemini *chat* space. Confirmed by
`grep -rn "geminiSchema" src/` returning two lines, the import and that call.

Then I wired Gemini tools onto three more surfaces and carried the capability
without the adapter:

| Surface | Where | Added |
|:--|:--|:--|
| Gemini Projects | `App.tsx` `geminiProjectSender` — `functionDeclarations: a.fileTools as never` | v5.3.2 (me) |
| Compare's Gemini pane | `Compare.tsx` — `functionDeclarations: toolsForRequest(...)` | v5.3.2 (me) |
| Roundtable Gemini seat | `RoundtableWorkspace.tsx` `seatToolsFor` | v5.3.1 (me) |

All three send raw schemas. All three 400. This is precisely the failure your own
rule names — a provider change has to reach every surface that offers that
provider — and I applied the rule to the *tools* and not to the *dialect adapter
the tools need*.

### A.2 The fix — and not by adding three more call sites

Adding `geminiSchema(...)` at three more places would be a fourth copy of one
decision, and the fifth surface would miss it too. **Sanitise inside
`generateContent`**, at `gemini.ts:315`, where the transport already knows it is
Gemini:

```ts
function_declarations: opts.functionDeclarations!.map(f => ({
  name: f.name,
  description: f.description,
  /* ⚠️ v5.3.2.1 — SANITISED HERE, NOT AT THE CALL SITE.
     `geminiSchema` has existed since v5.2.5 and was applied in ONE caller —
     geminiSender. Every surface added since (Projects, Compare, Roundtable)
     sent raw JSON Schema and 400'd on `additionalProperties`, which is a field
     the other four providers REQUIRE. A dialect adapter belongs in the
     transport for the same reason wire names live in toolCapabilities: one
     dialect, decided once, and a new caller is correct by construction. */
  parameters: geminiSchema(f.parameters),
})),
```

Then **remove the call at `App.tsx:942`** — it becomes redundant, and a redundant
sanitiser is a second place someone can later "fix".

`geminiSchema` is idempotent, so the ordering is safe either way, but leaving both
is exactly the dead-rule-with-a-comment trap.

### A.3 Acceptance
Ask for a memory write with tools on, in **all four** Gemini surfaces: chat,
Projects, Compare pane, Roundtable seat. §J's grid has the row.

---

## B. EVERY IMAGE ROUTES TO xAI

**Symptom** (image 6): all five Compare panes show *"Image engine: xai (borrowed —
this space has none)"*, including Grok's own pane and GPT's, both of which have
their own engines.

**Root cause.** `App.tsx:2559`:

```ts
const imageSpace: 'gemini' | 'gpt' | 'xai' =
  activeSpace === 'gemini' ? 'gemini'
    : activeSpace === 'gpt' ? 'gpt'
      : 'xai';
```

It keys on **the space the user is in**, not on **the provider that asked**. In a
single-provider space those are the same thing, which is why this has been correct
since v5.2.7.3 and looked correct. In Compare `activeSpace` is `'compare'`; in the
Roundtable it is `'compare'` too. Both fall through to `'xai'` for every pane and
every seat.

So Grok borrows from itself, GPT borrows from a competitor, and the `borrowed`
flag lies in the other direction: `borrowed = imageSpace === 'xai' && activeSpace
!== 'xai'` is true for the xAI pane inside Compare.

**Fix.** `runClientTool` already knows who asked — it stamps `provider` on the
approval and the work-log row. Thread that through `run` so `runAppTool` decides
on the **asker**, falling back to `activeSpace` when a caller does not supply one
(the generate tabs, which genuinely are the space).

```ts
// v5.3.2.1 — the ENGINE follows the model that asked, not the tab you are on.
const asker = requestedBy ?? activeSpace;
const imageSpace = asker === 'gemini' ? 'gemini' : asker === 'gpt' || asker === 'openai' ? 'gpt' : 'xai';
```

**Also fix the `borrowed` test**: borrowed means *the asker has no engine*, i.e.
`imageSpace !== asker`, not a comparison against the tab.

**And say it in the rail.** GPT and xAI both have *hosted* image tools as well as
this app's `generate_image`; which one answers depends on which toggle is on. That
is why Grok never showed you a card and GPT did. One line under each hosted image
toggle: *"Runs on the provider's servers — no approval card."*

---

## C. GPT-6 ASTRA IS NOWHERE

**Root cause, two halves.**

**C.1 — the live filter drops it silently.** `curateModels` (`openai.ts:108`)
builds the menu from `/v1/models` and keeps only ids in `live`. If your key's
catalog does not return `gpt-6-astra`, it is filtered out with no trace — the rail
just does not mention it. That is defensible behaviour and terrible diagnostics:
"not available anywhere" is currently unanswerable from inside the app.

**Fix:** in the GPT Account tab, list the ids `/v1/models` returned and the curated
ids that were dropped, with the reason. That turns this into a question you can
answer in five seconds, and it will pay for itself again on the next model.

**C.2 — it is only in `CHAT_ORDER`.** `curateModels` returns `{ chat, image, code }`
and Astra was added to the chat order alone. **GPT Code would never offer it even
when live**, and per your directive that is a surface it is offered on. Add it to
the code order, and check the Compare GPT pane and GPT Projects read
`gptModels.chat` (they do — so they follow chat automatically).

**C.3 — while there, verify the rail actually snaps.** Astra's four new tools are
gated by `toolAllowedOnModel` to `/^gpt-6/`. Confirm switching Astra → 5.6 Terra
clears `toolSearch` / `hostedShell` / `skills`, and that five effort rungs appear
on Astra and four on 5.6.

---

## D. PROJECTS — BRING THE RAIL AND THE COMPOSER CURRENT
*One surface, six items. Do them as one pass.*

Projects has drifted behind Chat and Code by about four versions. Every item here
is Projects-global — all five provider spaces.

**D.1 — The rail lists no tools** (image 3: Claude Projects shows *"This model has
no built-in tools"* while the model was, in the same conversation, able to run
`generate_image`). The rail is describing **hosted** tools and never mentions
**this app's** tools, which Projects gained in v5.3.1. So the model can do a thing
the UI says it cannot. Add the app-tools section the chat rail has, with the same
per-model gating.

**D.2 — Model→settings snapping never reached Projects.** The v5.2.8.2 work landed
in `ChatConfigPanel` and Projects builds its own rail. Wire `snapRail` /
`snapToolFlags` so an illegal persisted pair clears on model change, the same way
Chat does.

**D.3 — Token sliders default too low, and default wrong for the surface.** Claude
Projects defaults to 4,096 (image 3) and Ty hit it reading docs; Gemini Projects
sits at 11,776 (image 5). Projects and the Roundtable are **long-form surfaces** —
the ceiling should be off by default there and the dollar ceiling should be the
bound, exactly as agreed for tool rounds in v5.3.2. Set the Projects and Roundtable
default to the model's maximum, and label it so the cost implication is visible.

**D.4 — Tips button missing.** `usePublishTips` was wired into `ChatPage` only.
Projects (and the Roundtable) never publish, so no pill appears. Publish from both,
with the same `active` discipline.

**D.5 — Enter to send**, everywhere. Projects composer today is ⌘/Ctrl+Enter
(image 3, image 5). Enter sends, Shift+Enter newlines, ⌘/Ctrl+Enter retained. Take
the handler from `RoundtableWorkspace` — third variant, one source.

**D.6 — Drag and drop onto the files pane.** `ImageToImage` already has a drop host
(`dropHostRef`); reuse that pattern rather than writing a second one. Accept the
same types `extractFiles` accepts, and show the same rejection message for the rest.

---

## E. WORK LOG PRESENTATION

**E.1 — Account tabs are unreadable** (image 1: 35 entries crushed into hairlines).
Your call overrides my handoff note, and you are right — the account page is where
you go to *read* the log, and it currently cannot be read.

Fix: give the card's list a `max-height` with `overflow-y: auto`, and pad each row
so the glyph, provider chip, title and time sit on a legible line. **Check against
v5.3.1 first** — v5.3.2 added `.wlog .wlog-result { max-height: 220px }` and
wrapping rules for the narrow rail, and it is worth ten seconds to know whether the
crush predates that or was caused by it.

**E.2 — Compare Chat's rail work log is already there.** Image 6 shows `WORK LOG 8`
in the Compare rail, collapsed. It landed in v5.3.2; it defaults closed because
`WorkLogPanel` opens only with `startOpen`, which the account card passes and the
rail does not. A collapsed section reading as an absent one is a real problem —
**pass `startOpen` in the Compare and Roundtable rails**, or show the count and
the newest row's title in the collapsed header so it is visibly non-empty.

---

## F. TIPS ARE STILL PARTIAL

**F.1 — Missing on xAI and GPT.** The pill publishes from `ChatPage`, which those
spaces use, so this is not a mount problem — it is that those two spaces pass no
`introTips` node. Check `App.tsx`'s ChatPage mounts: the ones with a pill have the
prop, the ones without do not.

**F.2 — The content is the short version.** Today the pill shows the provider's
own tips only. What you want back is everything the UI told you once and then took
away: what each tool does, which providers accept structured outputs, what effort
costs, what the memory files are. That content already exists — it is scattered
across the rail `detail` fields in `toolCapabilities`, the `structuredOutput`
support table, and the welcome copy.

**The right shape is a tips panel with sections, sourced from the registries rather
than retyped**, so a tool added later appears in the tips without anyone
remembering to. Provider tips stay at the top; below them, "Tools in this space"
generated from `toolsFor(provider, model)`, and "What this model can do" from the
capability registries.

That last part matters: a hand-written tips document is a fourth place the truth
lives, and it will drift by the next build.

---

## G. THE REST

**G.1 — Release Notes missing from some spaces' nav.** Present on Gemini and GPT
(images 3, 5), absent on Kimi and Claude. `nav.ts` is the registry; the entry is
simply not in those two spaces' item lists. Add it wherever missing and check all
eight spaces, not the two reported.

**G.2 — Compare's prompt display, now that panes hold history.** v5.3.2 gave each
pane a stack with the question as a small label per entry, which was the cheap
version and it does not scale past two rounds — the same question is repeated five
times across the row.

**Proposal:** hoist the prompt out of the panes into a single full-width row above
them, one per round, with the five answers beneath it. The panes become columns of
a table whose rows are questions. That is what a comparison actually is, it removes
four redundant copies of every prompt, and it makes "scroll back to the third
question" a real gesture. Worth a mockup before building.

**G.3 — Compare rail audit.** Same treatment as Projects in §D: model→settings
locking, hosted tools offered per model, effort rungs. It has never had the
`snapRail` pass either.

**G.4 — Pane growth.** Compare panes do not grow to fit a long answer (image 6:
Claude's and Kimi's panes clip). Likely a fixed `min-height` with no `height: auto`
on the pane body, or a flex child without `min-height: 0`. Read the pane style
before changing it — this is a layout regression risk on a five-column grid.

---

## H. CLAUDE PROJECTS HUNG, AND THE TURN VANISHED
**REPRODUCE FIRST.**

Three symptoms in one report (image 3): a `generate_image` call that never
returned, a Stop button that did nothing, and — the interesting one — **the whole
exchange disappeared after a reload.**

The third is the diagnostic. A turn that vanishes on reload was never committed to
the project's chat store, which means the commit happens **after** the send
resolves and that send never resolved. So Stop not working and the turn vanishing
are the same fault seen twice.

**What I can say from reading:** `claudeProjectSender` gained
`clientTools`/`onClientTool` in v5.3.2 and passes `a.signal` — but Projects has no
`stoppedRef`-style local stand-down, which is what made Stop authoritative in Chat
(v5.3.1). And `runClientTool` raises an approval; if Projects' `ApprovalHost` is
mounted only on the **last assistant message** and the message has not been
committed yet, **there may be no host rendered to answer the card.** That would
hang exactly as described.

**Instrument before fixing:** log whether an approval was pending, whether a host
was mounted, and whether the send promise settled. Then fix the real one. If it is
the host, the fix is to mount it at the transcript foot unconditionally rather than
against the last message.

**Bring the Chat-side Stop treatment to Projects and the Roundtable regardless** —
local stand-down plus a `stoppedRef` gate. It is the same three lines and both
surfaces now run tool loops.

---

## I. KIMI'S MEMORY STAMP
**REPRODUCE FIRST.**

`Core_Memories_Kimi.md` reports *last by Kimi 2d ago · 4 writes*, and its own
provenance header agrees — while `Shared_Memories.md` in the same list shows *1m
ago*. So stamping works; it did not happen for this file.

All four write commands stamp (`memoryTool.ts:608, 773, 819, 852`), so the likely
answer is that **the Core write did not land at all** and only the Shared one did.
There is a v5.2.6 note in that same file about a command reporting success while
the content was silently stripped — the same class.

**Check in this order:** (1) does the file body contain an entry newer than the
header, or not? If not, the write never happened and the tool lied about it. (2) If
it does, the body was written by a path that skipped `stampWrite`. The self-test
(`MemorySelfTest`, already on the Account page) exercises both and is the cheapest
instrument you have.

**Note:** the header text says an entry without a signature "has not been written
through the memory tool" — so an unsigned trailing entry is itself the answer.

---

## J. THE GRID — walk before calling done

| | xAI | GPT | Gemini | Kimi | Claude |
|:--|:-:|:-:|:-:|:-:|:-:|
| Chat: tools work | | | **A** | | |
| Projects: tools work | | | **A** | | **H** |
| Projects: rail lists app tools | **D.1** | **D.1** | **D.1** | **D.1** | **D.1** |
| Projects: settings snap on model change | **D.2** | **D.2** | **D.2** | **D.2** | **D.2** |
| Projects: tips pill · Enter · drop files | **D.4–6** | **D.4–6** | **D.4–6** | **D.4–6** | **D.4–6** |
| Compare pane: tools work | | | **A** | | |
| Roundtable seat: tools work | | | **A** | | |
| Image routes to the asker's engine | **B** | **B** | **B** | n/a | n/a |
| Model appears on every surface offered | | **C** | | | |
| Release Notes in nav | | | | **G.1** | **G.1** |
| Tips pill present | **F.1** | **F.1** | | | |

Named cells are known-broken. **Empty is unverified, not passing.**

---

## K. ORDER OF WORK

| Gate | Work | Why here |
|:--|:--|:--|
| **1** | **A** — Gemini dialect in the transport | Five reported failures, one edit. Everything Gemini is dead until this lands. |
| **2** | **B** — image routes to the asker | Correctness, and it is misattributing spend in the Gallery today. |
| **3** | **H** — instrument the Claude Projects hang, then fix | A hang that needs a reload is the worst thing on the list. |
| **4** | **C** — Astra plumbing + catalog diagnostics | Unblocks tests 10–11, which have never run. |
| **5** | **D** — the Projects pass, all six | One surface, one sweep, five providers. |
| **6** | **E** — work log readable and visibly non-empty | The instrument for testing the rest. |
| **7** | **F** — tips, generated from the registries | |
| **8** | **G.1 · G.3 · G.4** — nav, Compare rail audit, pane growth | |
| **9** | **I** — Kimi memory, once instrumented | |
| **10** | **G.2** — Compare prompt-row redesign | Mock it first; it is the only real UI change here. |
| **11** | Docs, sweep the grid, package | |

**Still owed and not in this build:** apply_patch execution, the `App.tsx` seam
(now well overdue — this build touches it in four places), chunking past Releases,
174 lint findings.
