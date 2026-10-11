# LocAI Studio — Build Plan v5.3.2
**Base:** v5.3.1 as shipped. **Source:** Ty's 3 Sep test pass + eight new requests.
**Excluded by agreement:** Tiered Memory, the Hub.

---

## 0. Read first

Every root cause below was traced in the v5.3.1 tree; anchors are real lines. Two
items are marked **HYPOTHESIS** and say what to check first — those are cases where
I can describe a plausible mechanism but could not prove it without a browser, and
I would rather say so than write a confident fix for the wrong thing.

**Three of these are mine from v5.3.1.** A1 is a regression I introduced fixing
Kimi. B1/B2 are surfaces I never checked against Compare. A3 is a gap I claimed
closed and did not.

**Ordering principle:** the transport bundle first, because three separate symptoms
share one area and fixing them apart would mean reading the same code three times.
Then the work-log bundle, same reason. Then Gallery, Compare, the new model, and the
small global items.

---

## A. THE TOOL-CONTINUATION BUNDLE
*Three symptoms, three providers, one region of the codebase. Do them together.*

### A1 — Kimi: `tool_call_id is not found` (mine, v5.3.1)

**Symptom** (image 2): `_[Could not continue after the action: Invalid request:
tool_call_id is not found]_`. Different error from last build, same dead turn.

**Root cause.** v5.3.1 taught the transport that Moonshot's Responses are stateless
and must be replayed. The replay body is built at `api.ts:1113` as:

```ts
input: continuing ? outputItems : replaying ? [...input, ...outputItems] : input,
```

`input` is the wire transcript — user and assistant *text*. It does **not** contain
the `function_call` items the model emitted. A `function_call_output` must reference
a `call_id` that appears in the same input as a `function_call`; the provider looks
for one, finds nothing, and rejects.

The stateful path never had this problem because the provider was holding the calls
server-side. I ported the outputs and not the calls that justify them.

**Fix.** A replay must carry the call *and* its answer, as a pair:

```ts
// v5.3.2 — a function_call_output is meaningless without the function_call it
// answers. The stateful path gets that for free from the provider's own copy of
// the turn; a replay has to rebuild it.
const replayPairs = replaying
  ? (opts.toolResults ?? []).flatMap(r => [
    { type: 'function_call', call_id: r.callId, name: r.name, arguments: r.argsJson ?? '{}' },
    ...outputItemFor(r),
  ])
  : [];
```

This needs `argsJson` on `ToolResult`, which the callers have and currently drop.
`Chat.tsx`'s `runProposal` has it on `consumed.calls[]`; `toolLoop.ts` has it in
`calls[]`. **Add the field at the type and fill it at both call sites** — a replay
that invents `{}` for the arguments will work for zero-arg tools and mislead the
model for every other one.

**Acceptance:** Kimi completes "read your core memory file, then say test received",
and the work log shows Round 1 followed by an answer rather than a hold.

### A2 — Gemini: built-ins and functions together now need a flag

**Symptom** (image 3): `Please enable tool_config.include_server_side_tool_invocations
to use Built-in tools with Function calling.`

**Root cause.** `gemini.ts:311` computes `canCombine = /gemini-[3-9]/`, and on a
3-series model sends `function_declarations` **and** `google_search` /
`code_execution` / `url_context` in the same request. That combination was legal
when v5.2.5 enabled it. Google now requires the caller to opt in explicitly, and the
request carries no `tool_config` block at all.

**Fix.** When `useFunctions && keepBuiltins`, add:

```ts
/* v5.3.2 — Gemini now requires the caller to say out loud that it will accept
   server-side tool invocations interleaved with its own function calls. v5.2.5
   enabled the combination and the flag did not exist yet; the request has been
   silently one API revision behind ever since. Only sent when BOTH kinds are
   present, so a functions-only or built-ins-only turn is unchanged. */
body.tool_config = { include_server_side_tool_invocations: true };
```

**Check the shape before shipping**: `tool_config` already exists in the Gemini API
for `function_calling_config`. If this request also sets that, the two must merge
into one object rather than one overwriting the other.

**Blast radius:** Gemini chat, Gemini Compare pane, Gemini Roundtable seats, Gemini
Projects. All four go through `generateContent`; verify each after the fix, because
this is exactly the kind of change that lands on one surface.

### A3 — Claude Projects has no tools (mine, v5.3.1)

**Symptom** (image 7): Claude Projects — *"I can't generate images directly."* The
same model in Claude Chat generates fine.

**Root cause.** v5.3.1 wired the app tools into `ProjectWorkspace` and passed
`onRunAppTool` to all five mounts. That was necessary and not sufficient. The tools
travel out on `SendArgs.fileTools` / `onFileTool`, and **`claudeProjectSender`
(`App.tsx:1612`) reads neither field.** `grep` for `fileTools` inside it returns
nothing. The OpenAI-compatible project senders handle it; the Anthropic one never
did, which is also why `read_file` has never worked in a Claude project.

I checked the workspace and the mounts and did not check the sender. Same failure as
the Compare glyph: I verified the half I had written.

**Fix.** Give `claudeProjectSender` the same custom-function channel the other
project senders have — map `fileTools` into the Anthropic `tools` array, route
`tool_use` blocks to `onFileTool`, and return `tool_result` blocks on the
continuation. `sendClaudeMessage` already runs an awaiting loop for chat tools, so
this is wiring an existing capability to a caller, not building one.

**Then check the other four project senders the same way** — do not assume. The grid
in §9 has a row for it.

---

## B. THE WORK-LOG BUNDLE
*Two symptoms, one wrong assumption: these surfaces take a single provider.*

### B1 — Compare's account work log says "Nothing yet"

**Root cause.** `CompareAccount.tsx:74` renders `<WorkLogCard provider="xai" />`.
Compare stamps each row with the **pane's** provider — `anthropic`, `kimi`,
`openai`, `gemini`, `xai` — so the card filters five providers' rows down to the one
space that happens to be named there. Copied from `Account.tsx:646`, where it is
correct, into a space where it cannot be.

### B2 — Compare's chat rail has no work log at all

**Root cause.** `ChatConfigPanel.tsx:212` renders `<WorkLogPanel provider={provider} />`.
Compare does not use `ChatConfigPanel`; it builds its own rail. So the panel simply
was never added — and could not have been added as written, for the same single-
provider reason as B1.

### B3 — Rows render badly in the narrow rail (image 5)

**HYPOTHESIS, check first.** Rows overlap and clip in the rail-width panel, and the
newly added `round` and `diagnostic` rows carry the longest `detail` text in the app
— *"The turn continued after the tool result rather than ending on it…"* — which is
the obvious suspect. **Before restyling, reproduce with an expanded row in the rail
and confirm it is overflow rather than a stacking-context fault.** The account-page
rendering of the same rows is fine (image 1), which points at width, not markup.

### The fix for all three

Make the work-log surfaces take a **set**, not a single key:

```ts
// v5.3.2 — a space is not always one provider. Compare is five, the Roundtable is
// as many as you have keys for, and the Hub will be a roster. `provider` as a
// single string was an assumption from when only chat pages had a work log.
providers: string[] | 'all'
```

`WorkLogCard` and `WorkLogPanel` both take it; existing call sites pass `['xai']`
and are unchanged. `CompareAccount` passes all five. Add `WorkLogPanel` to Compare's
rail with the same set, and to the Roundtable rail while the code is open —
Roundtable has the identical shape and nobody has asked yet only because nobody has
looked.

For B3, once reproduced: the row's `detail` and `result` need `overflow-wrap:
anywhere` and a max-height with expand, in the rail layout only.

**Also verify while here (Test 9):** that the Stop diagnostic row wrote correctly.
Ty stopped a turn successfully but could not confirm the row. If `finishStop()`
returned null the press was clean and no row is correct — **the panel should say so
rather than being silent**, so add a one-line "Stop was clean, no diagnostic" note
to the work log at `ok: true` rather than writing nothing.

---

## C. GALLERY

### C1 — Thumbnails drop when a new generation is added

**Root cause, and it is a complete one.** `Gallery.tsx:183–186`:

```ts
const [src, setSrc] = useState(usable(rec.thumb));
const upgradedRef = React.useRef(false);
useEffect(() => { setSrc(usable(rec.thumb)); }, [rec.thumb]);
```

Two faults that combine:

1. **`upgradedRef` is never reset.** The gallery is windowed (`visibleRange` is
   imported at line 10), so React recycles a card component for a *different*
   record as the list changes. The new record inherits `upgradedRef.current === true`
   from the old one, so the IntersectionObserver at line 190 refuses to heal it.
2. **The reset effect keys on `rec.thumb`, not `rec.id`.** Most records carry an
   empty `thumb` — the image lives in IndexedDB under `prev:`/`thumb:`. So when a
   new generation shifts every card's record, the effect fires and sets `src` back
   to `''`, wiping the healed image.

Together: add a generation → cards get new records → healed images wiped, healing
blocked → **blank**. Scroll → the window changes → components genuinely unmount and
remount → `upgradedRef` starts false → IO heals → **they come back**. That is
exactly the reported behaviour.

**Fix.**

```ts
/* v5.3.2 — reset on IDENTITY, not on a thumb value that is usually empty.
   This card is recycled for different records as the window moves, so the
   upgrade guard has to be re-armed with it — otherwise a recycled card refuses
   to load the record it now represents, which is why adding one generation
   blanked the wall until you scrolled. */
useEffect(() => {
  upgradedRef.current = false;
  setSrc(usable(rec.thumb));
}, [rec.id]);
```

and, in the IO callback, do not `setSrc('')` on a record that already has a healed
image. Re-observe on id change so the observer is watching the current element.

**Acceptance:** generate an image with the Gallery open; no card blanks.

### C2 — The time spine cuts off

**Root cause.** `08-gallery.css:162`: `.gal-spinewrap { display: flex; align-items:
stretch; }` with the spine and the wall as siblings. The wall owns the scroll
(`.gallery-scroll`), the spine has no overflow of its own, so it renders to its full
natural height inside a fixed-height flex row and is clipped.

**Fix.** Give the spine its own scroll container:

```css
/* v5.3.2 — the spine scrolls itself. It is a ruler for a list that can be years
   long, so it has to be able to be longer than the viewport; before this it was
   simply cut off at the fold and the months below were unreachable, which made
   the date jump useless for exactly the archives that need it most. */
.gal-spine {
  overflow-y: auto;
  max-height: 100%;
  scrollbar-width: thin;
  overscroll-behavior: contain;   /* do not chain into the wall */
}
```

Then **scroll the active tick into view** when `activeDay` changes, so the spine
tracks the wall rather than needing two independent scrolls to stay in sync. That is
the part that makes it feel right rather than merely reachable.

---

## D. COMPARE

### D1 — Enter to send
The composer requires ⌘/Ctrl+Enter (image 8). Match the Roundtable change: Enter
sends, Shift+Enter newlines, ⌘/Ctrl+Enter kept so an existing habit is not punished.
**Take the handler from `RoundtableWorkspace`** rather than writing a third variant.

### D2 — Persistent history in the result panes

Today each pane holds `xaiReply` / `gptReply` / … as a single string and a new turn
overwrites it. The comparison is therefore one-shot, which fights the whole point of
a five-way conversation.

**Design.** Each pane keeps `Array<{ id, prompt, text, usage, at }>` and renders a
stack, newest last, with the prompt as a divider so it is clear which answer belongs
to which question. `openTurn` cursors are already per-pane, so the work-log rows
attach correctly to whichever entry produced them — that part is already done.

**Two things to decide up front, because they are cheaper now than later.**
Whether "Save to Gallery" saves one entry or the thread (recommend: the entry, with
a separate "save thread" affordance), and whether Compare's history persists across
navigation like Chat's does (recommend: yes, lifted to App like `xaiChatInput`
already is — otherwise the pane clears the moment you check something in another
tab, which is exactly when you would want it).

### D3 — Gemini returned JSON instead of generating (image 8)

Gemini's Compare pane printed a fenced `json` block containing
`{"prompt": "Photorealistic editorial beach portrait…"}` rather than calling the
tool. The other four called it.

**Root cause.** Compare's Gemini pane calls `geminiGenerate` **without an
`onFunctionCall` handler** — confirmed in v5.3.1's audit and unchanged. Without one,
`gemini.ts:298` sets `useFunctions = false`, the function declarations are never
sent, and the model does the only thing left: it writes what it *would* have called
as text. That is not a rendering problem; the tool was never offered.

**Fix.** Give the Compare Gemini pane the same `onFunctionCall` → `runClientTool`
wiring the other four panes have, with the pane cursor and its `ApprovalHost` scope.
This is the last cell of the v5.3.1 grid that was quietly still empty.

**On Ty's question — "is there a JSON/Rust renderer to see what Gemini sent?"** The
fenced block is already rendered by `MessageContent`'s code path, which is why it has
Copy and Download. Once D3 lands there will be nothing to inspect, because the tool
call will be a tool call. **No renderer work needed** — recorded so it is not built.

---

## E. IMAGES INLINE, ON EVERY PROVIDER

**Ty's question first, because the answer is "working as intended".** Grok did not
prompt before generating because in the xAI space image generation is a **hosted**
tool — it runs on xAI's servers inside the same request (visible in the xAI tools
list, image 8). Hosted tools never raise a card; the app is not executing anything,
so there is nothing to approve. GPT asked because in the GPT space the same job goes
through this app's `generate_image`, which spends money on the app's behalf. That
distinction is correct and should stay. **What is missing is that the rail does not
say so** — one line under the hosted image toggle: *"Runs on xAI's servers; no
approval card."*

**The real gap:** two of five providers rendered the image inline; three did not.
The image reaches the app either way — the Gallery received them — so this is the
`onImage` sink not being wired on every path. `runClientTool` takes `onImage`
(v5.1.8) and `ProjectWorkspace` uses it; the chat pages, the Compare panes and the
Roundtable seats each need the same sink so a generated image lands in the bubble
that asked for it.

**Do this as one pass across all five providers and all four surfaces**, and fill in
the §9 grid rather than fixing the two Ty happened to notice.

---

## F. GPT-6 ASTRA

### F.1 What the console screenshots establish as fact

| | |
|:--|:--|
| Id / snapshot | `gpt-6-astra` (alias resolves to itself) |
| Context | 1,050,000 in · 128,000 max output |
| Cutoff | 30 Apr 2026 |
| Price | **$10.00 in · $50.00 out** per 1M · cached input $1.00 · **cache writes $12.50** |
| ⚠️ Long-prompt surcharge | **over 272K input tokens: 2× input and cache rates, 1.5× output, for the whole request** |
| Effort | `reasoning.effort` — `low`, `medium`, `high`, **`xhigh`**, `max` |
| Modalities | text in/out; **image input only** (no image output, no audio, no video) |
| Endpoints | Chat Completions, **Responses**, Batch. No realtime, no assistants, no fine-tuning |
| Features | streaming ✓ · function calling ✓ · structured outputs ✓ · fine-tuning ✗ |
| Responses tools | web search · file search · image generation · code interpreter · **hosted shell** · **apply patch** · **skills** · computer use · MCP · **tool search** |

### F.2 What to build

- **Model entry + pricing.** `costs.ts` / the OpenAI model table. The 272K surcharge
  is a real trap: LocAI meters spend and enforces a per-turn ceiling, and a 1M-context
  model makes crossing 272K ordinary rather than exotic. **The estimator must apply
  the multiplier**, or every long-context Astra turn is billed at half what the rail
  claims and the ceiling stops late.
- **Effort.** `xhigh` is a real level here. LocAI already maps OpenAI `medium`→`high`
  and `extra`→`max` for Kimi; check that the GPT rail exposes five levels for Astra
  and does not clamp to the old four.
- **Rail snapping.** Image output is **not** supported, so this app's
  `generate_image` still routes elsewhere — that is existing behaviour and correct.
  Fine-tuning and the realtime endpoints must not be offered. `snapRail` should clear
  anything Astra cannot host when it is selected.
- **New hosted tools.** `tool_search`, `skills`, `hosted shell` and `apply_patch` are
  new to this app's vocabulary. **Add only what LocAI can honestly host** — see F.4.
- **Research.md**: a new §GPT-6 Astra with the table above, sourced to the console
  screenshots, plus the apply_patch findings and their URLs.

### F.3 What `apply_patch` is — answered

Grounded in OpenAI's own tool guide rather than memory. It is a Responses-API-only
built-in for **agentic file editing**. You enable it with `tools=[{"type":
"apply_patch"}]`. The model then returns one or more `apply_patch_call` objects,
each describing a single **create, update or delete** on one file as a V4A-format
diff. <cite index="2-1">Your application runs a patch harness that interprets the diff for each call, applies it to your working directory, and records whether each patch succeeded</cite>, then reports back with an `apply_patch_call_output` carrying the `call_id`, a `status`, and an optional message. <cite index="2-1">A failure with a clear message — "File not found at path 'lib/baz.py'" — lets the model adjust its next diff</cite>.

The important property for us: **the model never applies anything.** It proposes a
structured diff and the app decides. That is precisely the shape of LocAI's approval
card, which is a pleasing accident and the reason F.4 is worth considering rather
than dismissing.

### F.4 My recommendation on the new tools, offered once

- **`apply_patch` — do not enable against a filesystem.** LocAI runs in a browser and
  has no working directory; there is nothing to patch, and enabling a tool whose
  output the app cannot act on is the "rail advertises what it cannot do" failure we
  have spent three builds removing.
  **But it maps almost exactly onto Project files.** Projects already has
  `write_file`; `apply_patch` is a better version of it — structured diffs, explicit
  create/update/delete, per-file failure reporting the model can recover from. If
  that is interesting, it is a self-contained feature for a later build, and I would
  want it behind the approval card showing the diff before it applies.
- **`hosted shell` — do not enable.** It executes commands on OpenAI's machines. It
  is not dangerous to the user's computer, but nothing in LocAI consumes its output
  and it duplicates the code interpreter for our purposes.
- **`tool_search` — worth having, cheap.** It lets the model find the right tool when
  many are offered instead of being given all of them every turn. With this app's
  five app tools plus hosted ones plus MCP, that is a real token saving on a
  1M-context model.
- **`skills` — needs a decision, not a toggle.** Verify what it means for the
  Responses API before exposing it; I do not have that grounded and will not guess.

---

## G. SMALL GLOBAL ITEMS

**G1 — Default tool rounds 10.** `ChatConfigPanel.tsx:143` reads
`config.toolRounds ?? defaultRounds`, and `Chat.tsx:641` independently defaults to
`4`. Two defaults for one setting, which is the same class of bug as the ceiling.
**Make one constant, use it in both**, set it to 10, and check the per-space
overrides — the Gemini rail is showing 11 and GPT 4 in Ty's screenshots, which means
something is already supplying its own.

**G2 — The tips panel (Test 13).** Two faults. It is truncated because
`.tips-panel` renders **inside** `.studio-pagehead`, which is a fixed-height header
block, so it is clipped. And Ty is right that it should open **over** the chat pane.
Fix both at once: make it a popover — `position: absolute` anchored to the pill,
`z-index` above the transcript, `max-height: min(70vh, 640px)` with its own scroll,
click-outside and Escape to close. That also removes the layout reflow the current
inline panel causes.

**G3 — xAI multi-image edit estimator.** The estimate does not update when a source
photo is added or the model changed. **HYPOTHESIS, check first:** almost certainly a
`useMemo` whose dependency array omits the source list and the model id. Read the
estimator's deps before changing anything — if it is instead computing from a stale
ref, the fix is different. Whatever it is, it is the same shape as the v5.2.8.2
stale-closure bug and should be checked against the other estimators in the same
pass.

**G4 — JSON export captures Projects and Roundtable.** The export currently misses
both. They are the two surfaces holding the most irreplaceable user work — project
files, instructions, roundtable sessions and transcripts — so this is the highest-
value item in §G despite being the least visible.
**Version the export format** and make the importer tolerate an older file, or the
first person to restore a pre-5.3.2 backup loses whatever the new fields describe.

---

## H. STILL OWED FROM v5.3.1

1. **`App.tsx` seam** (`utils/senders.ts`, `utils/runAppTool.ts`). Now genuinely
   unblocked. **A3 touches `claudeProjectSender` anyway**, so if the seam is going to
   happen, doing it immediately after A3 costs least.
2. **Bundle chunking** — Gallery, Forge, Comfy, same pattern as Releases. Suspense
   goes **inside** the KeepAlive.
3. **Lint** — 174 findings counted, unfixed.

---

## I. ORDER OF WORK

| Gate | Work | Why here |
|:--|:--|:--|
| **1** | **A1 · A2 · A3** — the transport bundle | Three dead paths, one region. Kimi and Claude Projects are broken *now*. |
| **2** | **B** — work-log surfaces take a set | Small, and it is the instrument for testing everything else. |
| **3** | **G1** — one tool-rounds default at 10 | One constant. Do it before the rails are touched again. |
| **4** | **D3 · E** — Gemini's Compare tools, then inline images everywhere | D3 is the last empty cell of the old grid; E is the parity pass over all five providers. |
| **5** | **C1 · C2** — Gallery | Self-contained, and C1 is a daily irritant. |
| **6** | **D1 · D2** — Compare Enter, then persistent history | D2 is the largest single piece of new UI in this build. |
| **7** | **F** — GPT-6 Astra | Additive. Wants the rails settled first. |
| **8** | **G2 · G3 · G4** | |
| **9** | **H1** — the App.tsx seam | After every phase that edits App.tsx. |
| **10** | **H2 · H3**, docs, package | |

**Two reproduce-first items, deliberately:** B3 and G3. Both are cases where I can
describe a mechanism and be wrong, and both are the class of bug this project has
lost builds to by fixing the symptom.

---

## J. THE GRID — walk it before calling anything done

| | xAI | GPT | Gemini | Kimi | Claude |
|:--|:-:|:-:|:-:|:-:|:-:|
| Chat: tool turn completes | | | **A2** | **A1** | |
| Chat: generated image renders inline | | | | | |
| Compare: tools offered and approvable | | | **D3** | | |
| Compare: image renders inline in the pane | | | | | |
| Roundtable: tools + inline image | | | | | |
| Projects: tools work | | | | | **A3** |
| Projects: read_file works | | | | | **A3** |
| Work log rows visible in that space's rail | | | | | |
| Rail states hosted vs app tool approval | | | | | |

Named cells are known-broken today. **Empty cells are unverified, not passing** —
that distinction is what §9 of the last handoff got right and the build before it
got wrong.
