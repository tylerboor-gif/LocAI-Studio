# LocAI Studio — Build Plan v5.4.1.2
**Base:** v5.4.1.1. **Budget:** minimal. Every item below has a confirmed
mechanism — nothing here is a guess, because a fourth guess is what has been
costing us.

---

## A. CLAUDE HAS NO MEMORY TOOL AT ALL
*Smoke 1, 2, 3, 4, 5, 6 — every "Claude can't" is this one line.*

`appTools.ts:415`:

```ts
const nativeMemory = !!apiBase && /anthropic/i.test(apiBase);
```

The app's `memory` tool is **stripped for Anthropic**, on the assumption the
transport sends Anthropic's own `{type:'memory_20250818'}` instead. In Projects
it does not — `claudeProjectSender` never pushes it. So Claude is given neither.
Claude's own message says exactly this: *"I don't actually have that tool
available… the only memory-adjacent tool I have is `add_note`."* He has been
right every time and reported wrong three times.

**And wiring the native tool would not fix it.** Anthropic's trained-in schema has
six commands. It has no `manifest`, no `search`, no `digest`, no `promote` — the
entire tiering surface. Claude would still fail every test above.

**Fix — one line, and it is the right one anyway.** Delete the `nativeMemory`
exclusion and stop sending `memory_20250818`. Claude gets the same ten-command
tool as everyone else, over the same store. There is no collision because only
one tool named `memory` is ever sent. The v5.2.3 comment's fear was two tools at
once; the answer is to send one, not to send the weaker one.

---

## B. GPT ANSWERS ONE PARALLEL CALL AND DROPS THE REST
*Smoke 1, 2 — "No tool output found for function call …", still.*

`App.tsx:1285`:

```ts
onToolCall: (c) => { pendingToolCall.current = c; },
…
toolResults: continuing ? [{ callId: call.callId, name: call.name, output: result }] : undefined,
```

A **single ref** holds one call and a **single-element array** answers it. GPT
issues parallel calls; each one overwrites the ref, and only the last is
answered. The provider rejects the continuation for the unanswered ones.

My v5.4.1.1 fix covered `toolLoop` and Chat's batch path and missed this third
one — `makeOpenAiCompatSender`, which is what GPT **and Kimi** Projects use.

**Fix:** accumulate calls into an array, run them all, and send one
`toolResults` entry per call. Same guarantee already in `toolLoop`: every call
gets an output, errors included.

---

## C. A WRITE OUTSIDE SCOPE IS REFUSED WHERE IT SHOULD BE REDIRECTED
*Smoke 3, 6 — Kimi gave up; Grok and Gemini created new core files.*

Kimi's transcript: `create /memories/Digest_Research_2026-09-06.md` →
*"this conversation may only write inside /memories/scope/proj:c9cbd888…"*. It
tried once, was refused, and stopped. A model has no way to know a scope root
that looks like a UUID.

And Grok and Gemini creating **new** core files instead of appending to their own
is the same gap seen from the other side: nothing tells a model what its own file
is called.

**Two fixes, both small:**

1. **Redirect instead of refusing.** A `create`/`insert`/`str_replace` aimed
   outside the scope root lands in the scope root under the same leaf name, and
   the result says so: *"Saved as scope/…/Digest_Research.md — this conversation
   writes into its own memory."* An error the model cannot act on is a dead turn;
   a redirect it can read is a working one.
2. **The manifest states the two facts a model needs.** Its own core file by name
   (`Core_Memories_Kimi.md`) and the writable root. Both are already known at
   manifest time and neither is currently printed.

**No, Smoke 6's behaviour was not intended.** A model should append to its own
core file. It created a new one because it did not know the name.

---

## D. DOCX / PDF, AND THE THINGS THAT LOOK EASY
*Smoke 16.*

`isAccepted` reads `ACCEPTED_EXTENSIONS`, which **does** contain `docx` as of
v5.4.1.1 — so either the message came from a different path or the build under
test predates it. **Verify first with one drop before changing anything.** If it
still rejects, the rejection is coming from the drag-drop handler rather than
`extractFiles`.

**PDF is new scope, not a regression** — it was never on the list. It needs a text
extractor; `pdfjs-dist` is the realistic option and it is a real dependency, not a
one-liner. Say yes or no and I will scope it separately.

---

## E. THE xAI ACCOUNT BOARD — AND THE ANSWER IS IN GPT'S OWN COMMENT
*Smoke 13, fourth attempt.*

`GptAccount.tsx:86` documents the fix that xAI never received:

> *"provider cards inside `.acct-page`, a two-column grid — so the board was a
> CHILD of that grid and could never be wider than half the page. That is the
> right-justified column with dead space beside it."*

That is Ty's screenshot exactly. The spans and the storage key were never the
problem — **the xAI account page is still mounted inside the two-column
`.acct-page` wrapper.** GPT's mount was taken out of it and xAI's was not.

**Fix:** in `App.tsx`, mount the xAI account page the way GPT's is — no
`.acct-page` parent. One wrapper, and this closes.

---

## F. THE APPROVAL CARD CLIPS
*Smoke 12 — it no longer overflows, it now gets cut off.*

`position: sticky` inside the transcript works only while every ancestor allows
overflow, and the Projects column is `overflow: hidden` since the row was bounded
in v5.4.1.1. The card is being clipped by the fix that made the panes scroll.

**Fix:** render the card in the composer's own row — below the transcript, above
the input, in normal flow — rather than sticky inside a clipped scroller. It
stays inside the page (so it cannot follow you between tabs) and nothing can clip
it.

---

## G. THE PROJECTS RAIL AND CHROME
*Ty's list, plus the direction change.*

**G.1 — Work log and Memory in the Projects rail.** Both exist as components and
neither is mounted there. Add both, plus two lines saying what memory is: *this
project has a memory of its own; models read an index first and open only what
they need.* A feature nobody is told about is a feature nobody uses.

**G.2 — The composer spans the full width and the transcript stops short.** The
Roundtable narrows its composer to the centre column. Match it, and let the
transcript run to the composer.

**G.3 — The formulating indicator gets the provider icon and an ellipsis**, so it
reads as *"◆ Claude is thinking…"* rather than a bare dot.

**G.4 — Chrome direction, noted not built.** Before Hub Phase 1 is designed,
revisit it against the File System Access API: `showDirectoryPicker()` may give
real repo read/write with a browser permission prompt as the boundary, which is
smaller and safer than server endpoints. OPFS is worth a look for the archive
later. Neither belongs in this build.

---

## H. ORDER

| Gate | Work | Why here |
|:--|:--|:--|
| **1** | **A** — Claude gets the real memory tool | Six smoke failures, one line. |
| **2** | **B** — answer every parallel call | GPT and Kimi Projects, and it is money. |
| **3** | **C** — redirect scope writes; manifest names the file and the root | Three more failures. |
| **4** | **E** — unwrap the xAI account page | Fourth attempt, now with the mechanism. |
| **5** | **F** — card out of the clipped scroller | |
| **6** | **G.1–G.3** — rail, composer, indicator | |
| **7** | **D** — verify docx; decide on PDF | |
| **8** | Docs, package | |

---

## I. WHY THIS KEEPS HAPPENING, HONESTLY

Three of these five — A, B, E — are the **same failure**: a fix applied to two of
three call sites, or to one page and not its sibling. `toolLoop` and Chat got the
output guarantee; the compat sender did not. GPT's account page was unwrapped;
xAI's was not. Every provider got the app memory tool; Anthropic was excluded by a
condition nobody re-checked after Projects existed.

The rule in START_HERE §0 says to walk the grid. What it does not say is **count
the call sites before declaring a fix done** — `grep` for the pattern, not for the
symptom. That clause goes in with this build.
