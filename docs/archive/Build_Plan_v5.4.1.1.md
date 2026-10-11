# LocAI Studio — Build Plan v5.4.1.1
**Base:** v5.4.1. **Source:** Ty's 6 Sep smoke pass + the independent audit
(`LocAI_Audit_Report_v5_4_1.docx`) + refreshed `Research.md`.
**Excluded by Ty:** the .dmg / Tauri work from audit §9.

---

## 0. What went wrong last build, structurally

Six of the ten fixes did not land. Reading back, they fail in two patterns and
both are avoidable:

**Pattern 1 — I fixed the child and not the container.** The Projects panes got
`overflow-y: auto` on children of a flex row that has no bounded height, so
nothing could scroll. The scroll rules got the right logic on the wrong number of
surfaces.

**Pattern 2 — I changed a writer and left the reader.** The sticky note now
writes to a session key and the panel still reads the page key, so a model's note
lands where nothing displays it. That is a regression I introduced *while fixing*
the thing it broke.

**The check that would have caught both:** after any change, name the *other end*
— who reads what I just wrote, what contains what I just sized — and look at it.
Going into CONTRACTS as a rule, because "walk the grid" clearly is not enough on
its own.

---

## A. MEMORY — THE PATH GUARD BLOCKS THE PATHLESS COMMANDS
*Smoke 2, and it is upstream of smoke 3's failures too.*

**Root cause.** `memoryTool.ts:984`, before the command switch:

```ts
const path = validPath(input.path);
if (!path) return err('Error: the path must be inside /memories and may not contain "..".');
```

`manifest` and `search` take **no path**. They are rejected before their handlers
run. Grok worked around it by passing `path: /memories` — which his transcript
shows him discovering on a retry — and Kimi did not, so its manifest returned an
error and the turn died.

**Fix.** Move the guard inside the commands that need it:

```ts
// v5.4.1.1 — manifest and search are pathless by design. The guard ran ahead of
// the switch and refused them, so the two commands the whole tiering design
// leads with were the two that could not be called. Grok found the workaround
// on a retry; nobody should have to.
const PATHLESS = new Set(['manifest', 'search']);
const path = PATHLESS.has(cmd) ? '' : validPath(input.path);
if (!PATHLESS.has(cmd) && !path) return err(…);
```

**And a second, durable fix that matters more.** GPT's failure was
`No tool output found for function call call_…`, and Kimi returned nothing.
Whatever the trigger, **every `function_call` must receive a
`function_call_output`, including when the tool errored.** An error is an answer;
a missing answer is a dead turn and a charged one. Audit that in
`runProposal`, `toolLoop` and `makeOpenAiCompatSender` — one of them is dropping
an output when the outcome is `isError: true`.

---

## B. THE STICKY NOTE — I MOVED THE WRITER AND LEFT THE READER
*Smoke 6.*

`App.tsx:2775` writes to `noteScopeKey` (session-scoped at the Roundtable).
`App.tsx:4442, 4446, 4499` — the panel, the note body and the collapsed excerpt —
still read `notes[scopeKey]`. So a model's roundtable note is written to a key
nothing renders. **This is worse than the bug it replaced**, and it came from my
own bulk revert last build.

**Fix.** One `noteScopeKey` derived once at component level from `page` and the
active roundtable session, used by writer *and* reader. The session id has to
reach App for the panel to read it — lift it, or have `RoundtableWorkspace`
report it up the way it reports `onGenerated`.

---

## C. PROJECTS — THE PANES CANNOT SCROLL BECAUSE THE ROW IS UNBOUNDED
*Smoke 10.*

**Root cause.** `ProjectWorkspace.tsx:724`:

```tsx
<div style={{ display: 'flex', gap: 14, alignItems: 'stretch', minHeight: 520 }}>
```

No height, no `maxHeight`, no `minHeight: 0`. A flex row with no bound grows to
its tallest child, so the children I gave `overflow-y: auto` last build have no
height to scroll inside. The page scrolls; the panes never do. My v5.4.1 change
was correct and inert.

**Fix.** Bound the row to the viewport the way the Roundtable does:
`height: 100%; minHeight: 0` with every ancestor between it and the page shell
also carrying `minHeight: 0`. Then the three children scroll independently, and
the instruction/notes pane keeps its natural height until its content exceeds it.

**Match the Roundtable's composer too**, per Ty: the composer narrows to the
width of the centre column rather than spanning under the side panes.

**Then check the ancestors, not just this row.** That is Pattern 1 from §0.

---

## D. FILE SELECTION AND `read_file`
*Smoke 3, second half.*

Deselecting a file removes it from the **injected context** — `resolveContextFiles`
is correct and the token estimate correctly drops to zero. It does **not** stop
`read_file` from opening that same file, so Grok read it with a tool and was
billed. Both behaviours are individually defensible and together they are a trap:
the UI says "0 of 1 in context" and the model reads it anyway.

**Fix — make the selection mean one thing.** A deselected file is not listed by
`list_files` and `read_file` refuses it with a sentence that names the way back:
*"That file is not in this chat's context. Select it in the Files pane if you want
me to read it."* The estimate then tells the truth, and the model gets a reason
rather than silence.

---

## E. CLAUDE STILL WRITES TO THE STICKY NOTE
*Smoke 3, third part — and this is the second time.*

Claude has `memory` in its project tool list and chooses `add_note` anyway, even
when asked for a digest. Two things to check before changing behaviour:

1. **Is the Projects core system prompt actually sent on the Anthropic path?**
   `claudeProjectSender` builds its own options object. If it does not read
   `systemPromptFor('projects', …)`, Claude never sees the manifest-and-digest
   instruction that v5.4.1 wrote — and it would be behaving correctly on the
   information it has. **Check this first; it is the likeliest answer.**
2. If the prompt does arrive, the tool descriptions are competing: `add_note`
   says "append an observation… for things worth remembering about this page",
   which is close enough to a digest that a model can reasonably pick it.

**Fix for (2), regardless:** make the two tools describe different jobs.
`add_note` is *"a scratchpad for you, the user — never read back by the model"*;
`memory` is *"the model's own record, which it can read back next turn."* Right
now both read like "somewhere to write things down."

---

## F. SCROLL — REVERSE ONE RULE, WIDEN THE OTHER
*Smoke 9.*

Ty wants a streaming reply to **drag the conversation down**. I chose the
opposite and said so; he has decided, so it changes.

**Fix:** streaming always follows. Keep the deferred frame so `scrollHeight` is
read after layout.

**And it is more than four surfaces.** Applied last build to Chat, Projects and
the Roundtable. Missing: **Code** (a separate ChatPage mount, so it inherits
Chat's — verify), **Compare's five panes**, and any generative tab with a
transcript. Walk `grep -rn "overflowY: 'auto'"` and fix every transcript, not the
ones I happened to open.

---

## G. THE SMALLER SMOKE ITEMS

**Smoke 4 and 5 were unclear tests, not failures.** Ty is right that neither said
where the note should come from. Rewritten in §K: smoke 4 names the exact source
(*"promote your Research digest to core"*), smoke 5 names the exact target
(*"write a finding into this project's memory"*).

**Smoke 8 — the approval card's white box is too large.** The floating card caps
at 40vh but the card inside keeps its own generous padding, so a two-line note
renders in a box sized for a page. Cap the *card*, not just the container:
shrink-to-fit with a min, and collapse the argument to three lines with
"show more".

**Smoke 12 — xAI's account board.** Everyone else took the treatment; xAI did not.
I normalised its spans and the board still reads wrong, so the spans were not the
whole story. **Compare xAI's `WidgetBoard` mount against GPT's line by line** —
storage key, widget count, and whether a stale saved layout in
`locai-acct-layout-xai` is overriding the new defaults. A saved layout that
predates the span change is the likeliest answer, and if so the fix is a layout
version stamp that invalidates old saves.

**Smoke 13 — stances need edit and delete.** Currently save-only. Add both, and
keep the rule that editing a built-in one saves a copy.

---

## H. THE TWO BUGS

**H.1 — Projects presets come from the wrong provider.** `App.tsx` passes
`SYSTEM_PRESETS` — which is xAI's set — to the **xAI, Gemini and Kimi** project
mounts, `OPENAI_SYSTEM_PRESETS` to GPT and `CLAUDE_PRESETS` to Claude. So Gemini
and Kimi projects offer xAI's prompts, and GPT's projects differ from GPT's Code
tab because Code uses `OPENAI_CODE_PRESETS`.

**Fix:** a per-provider preset resolver — one function that returns the chat and
code sets for a provider, used by Chat, Code and Projects alike. Where a provider
has no set of its own today, that is a finding to record rather than a reason to
borrow xAI's.

**H.2 — `.docx` is not accepted.** `ACCEPTED_EXTENSIONS` is text formats plus
`zip`. A `.docx` **is** a zip, so `extractFiles` may already half-handle it.
Add `docx` and extract `word/document.xml`, stripping tags to text. `.pdf` is the
obvious next ask and is a bigger job — note it, do not start it.

---

## I. FROM THE AUDIT — what to fold in now

The audit is largely a confirmation, which is good news. Three items are cheap
and belong in this build:

**I.1 — xAI's ≥200k 2× billing is not in the cost helper.** Astra's 272k
surcharge is. Same rule, one provider done and one not — and long Roundtables are
exactly where it bites. One entry beside the Astra multiplier.

**I.2 — Fallback model lists omit current ids** (Opus 4.8, K2.7 highspeed, some
Grok dated SKUs). A first launch before the catalog fetch lands makes the key look
poorer than it is. Refresh the fallbacks from `Research.md`.

**I.3 — Sunset dates are real and close.** Sora dies 24 Sep 2026; Imagine Quality
retires 2 Nov 2026; Gemini 2.5 image October 2026. Add a sunset badge and date to
those model entries so a dead pane is explained before it 404s rather than after.

**Recorded, not built this pass:** the `App.tsx` seam (audit §5.1 agrees it is
blocking, and it is Hub Phase 1 item 1), keys in localStorage (only matters for a
packaged app), CSP / untrusted model output (worth a pass before computer-use
transcripts and MCP become routine), duplicated facts across
`imageCapabilities` / fallbacks / `costs.ts`.

---

## J. ORDER OF WORK

| Gate | Work | Why here |
|:--|:--|:--|
| **1** | **A** — pathless commands + every call gets an output | Two providers are failing and being charged for it. |
| **2** | **B** — one note scope key, writer and reader | A regression I shipped. |
| **3** | **C** — bound the Projects row, then the ancestors | The fix Ty has now asked for twice. |
| **4** | **E** — check the Claude project prompt path first, then the tool wording | Cheap, and it decides whether E.2 is even needed. |
| **5** | **D** — deselected files are not readable | Money. |
| **6** | **F** — streaming drags down, on every transcript | |
| **7** | **G** — card size, xAI board, stance edit/delete | |
| **8** | **H** — per-provider presets, docx | |
| **9** | **I.1 · I.2 · I.3** — xAI surcharge, fallbacks, sunsets | |
| **10** | Docs, walk the grid, package | |

**No cut line.** Every item here is either a regression, a re-report, or one
registry entry.

---

## K. SMOKE TESTS — REWRITTEN TO BE UNAMBIGUOUS

The last set failed partly because two tests did not say what to do.

1. Any project: *"list what you have in memory."* The model calls `manifest`
   with **no path** and it works first try. Repeat on all five providers.
2. Same project: *"search your memory for 'digest'."* Works with no path.
3. Attach a file. *"Read this file and write a memory digest of it."* A `digest`
   entry appears in the Memory pane under a scope path. **Repeat on Claude** —
   it must not use the sticky note.
4. New chat, same project, file **deselected**: ask about the file. The model
   says it cannot read it and names the Files pane. No charge for a re-read.
5. Re-select the file, change it, ask again: the manifest says stale and it
   re-reads that one file.
6. *"Promote your Research digest to core memory."* — names the source. It
   succeeds and the Memory pane shows it in Core with "promoted from".
7. Roundtable, seat A: *"write a finding into this table's memory."* — names the
   target. New session, seat B only: *"what findings are recorded here?"* B reads
   the scope and names A.
8. Roundtable: a model writes a sticky note. It appears in the note panel. Open
   another session — not there.
9. Project with a long instruction: the instruction pane scrolls on its own, the
   project list scrolls on its own, and the conversation stays put.
10. Scroll up mid-reply: the stream drags you back down. Every transcript —
    Chat, Code, Projects, Roundtable, all five Compare panes.
11. Trigger a two-line tool card: the box fits the content.
12. xAI account board fills the window like GPT's.
13. Save a stance, edit it, delete it.
14. Gemini and Kimi projects show **their own** preset prompts, not xAI's. GPT's
    projects show the same set as GPT's Chat and Code.
15. Drop a `.docx` onto a project's files pane — it is accepted and readable.
16. A long Roundtable past 200k input on xAI bills at the higher rate.
