# LocAI Studio — Build Plan v5.3.1
**Base:** v5.3.0 as shipped. **Source of items:** Ty's test pass, 3 Sep 2026.
**Companions:** `Project_handoff_v5.3.0.txt`, `LocAI_AUDIT_v5_2_8_2.md`, `Research.md`.

---

## 0. Read first

**Verified by reading the v5.3.0 tree:** every line number and mechanism below was
checked in source. Where I could **not** establish a mechanism from static reading I
say so explicitly and make finding it step one rather than prescribing a fix —
items **C** and **E** are both in that state.

**Two of these are v5.3.0 regressions and one is mine specifically.** Item A is the
big one: it crashed the whole Compare page, which is why smoke items 10–13 all
failed together. They are not four failures; they are one.

**Ordering rule for this build:** A first, because the page is down and nothing on
it can be tested until it renders. Then the correctness items (B, C), then the
interaction work, then carry-forward.

---

## A. THE COMPARE CRASH — one prop doing two jobs

### A.1 Root cause

`Compare.tsx`'s `ChatPane` takes `side: string`. Every call site passes a **display
glyph**, not a provider key:

```
<ChatPane side="𝕏" …/>   <ChatPane side="G" …/>   <ChatPane side="✦" …/>
<ChatPane side="C" …/>   <ChatPane side="K" …/>
```

Two separate features then treated that glyph as an identity:

1. **v5.2.8.2** added `<TurnPulse speaker={(side === 'openai' ? 'gpt' : side) as Speaker} …/>`
   (`Compare.tsx:224`). `TurnPulse` does `const meta = SPEAKER_META[speaker]` and
   immediately reads `meta.tint` (`TurnBody.tsx:82, 96`). `SPEAKER_META` is keyed
   `xai | gpt | gemini | kimi | anthropic`. `SPEAKER_META["𝕏"]` is `undefined`.
   The `as Speaker` cast is what let it compile. **`if (!live) return null` is why it
   never fired until a pane was busy** — which is exactly what Ty's screenshot shows:
   `undefined is not an object (evaluating 'meta.tint')`.
2. **v5.3.0 (mine)** added `<ApprovalHost scope={side} …/>` to the same component.
   `ApprovalHost` filters `a.provider === scope`, and `runClientTool` stamps
   `'anthropic'`, `'kimi'`, `'xai'`, `'openai'`. `"C" !== "anthropic"`. **Even
   without the crash, no Compare approval card would ever have appeared.** I read the
   component's props line and not its call sites. That is the exact failure this
   project keeps paying for, and it is on me.

The same file already learned this lesson once: `Compare.tsx:420` carries a v4.10.1
note that *"`SPEAKER_META[m.speaker]` was indexed unguarded"* and guards it. The fix
was applied at one call site and not the other.

### A.2 The fix

**a. Separate display from identity.** Add a `who: Speaker` prop to `ChatPane`:

```tsx
function ChatPane({ side, who, tint, label, text, busy, error, usage, onSave, turn }: {
  /** Display glyph only — 𝕏, G, ✦, C, K. Never an identity. */
  side: string;
  /**
   * ⚠️ v5.3.1 — WHO THIS PANE IS, as the rest of the app spells it.
   * `side` is a GLYPH. v5.2.8.2 passed it to TurnPulse as a Speaker and v5.3.0
   * passed it to ApprovalHost as an approval scope; the first crashed the page
   * the moment a pane went busy, and the second silently matched nothing. One
   * prop cannot be both a label and a key.
   */
  who: Speaker;
  …
})
```

Pass it at all **five** call sites (`Compare.tsx:1240, 1242, 1244, 1247, 1251`):
`who="xai"`, `who="gpt"`, `who="gemini"`, `who="anthropic"`, `who="kimi"`.

Then inside `ChatPane`: `<TurnPulse speaker={who} …/>` and
`<ApprovalHost scope={who === 'gpt' ? 'openai' : who} …/>`.

**Note the `gpt → openai` mapping.** `runClientTool` is called with `provider: who`
where `who` is `'xai' | 'openai'` in the reporting loop, but `SPEAKER_META` keys the
OpenAI seat as `gpt`. Those two vocabularies already exist and `providerNames.ts` is
the registry that knows both — **route the scope through it rather than writing the
ternary a sixth time.** Add `approvalScopeFor(speaker)` there if one does not exist.

**b. Guard the lookup so this class cannot crash a page again.** In
`TurnBody.tsx:82`:

```tsx
/* v5.3.1 — a transcript or a pane can name a speaker this build does not know,
   and a pulse is decoration: it must not take the page down with it. The same
   guard has been on the roundtable transcript since v4.10.1; this call site
   never got it. */
const meta = SPEAKER_META[speaker];
if (!meta) return null;
```

**c. Sweep for the same shape.** `grep -rn "as Speaker" src/` and check every hit
against its call sites. A cast to `Speaker` from a `string` is the signature of this
bug, and the compiler cannot help once the cast is written.

### A.3 About Compare's single composer — answering the question directly

Yes, Compare's side-by-side chat has one composer that prompts all panes at once, and
yes it affects this — **but it argues for the scoped design, not against it.**

One prompt means up to **five** models can each ask for a tool in the same turn. If
the approval surface were global, you would get five cards stacked with no reliable
way to tell which pane each belonged to, and pressing the wrong one is a real spend.
Scoping each host to its own pane means the card appears *inside the column of the
model that asked*. That is the whole reason `ApprovalHost` takes a scope.

What it does change is the **shape of the test**. Smoke item 10 as written ("ask the
Claude pane for an image") is not actually possible — you ask all five. So the test
becomes: send one image request, expect cards to appear under whichever panes chose
to ask, each in its own column, each independently runnable or dismissable. That is a
better test anyway. §5 has it rewritten.

### A.4 And I wrote "four" throughout

Compare has **five** panes — xAI, GPT, Gemini, Claude, Kimi. The v5.3.0 comments, the
handoff and the smoke tests all say four. Every one of those is wrong and they were
wrong before I inherited them too. Fix the count in: the `ApprovalHost` header
comment, the `Compare.tsx` rationale comment, `workLog.ts`'s `TurnCursor` doc, the
handoff, and the Compare tips copy. **This is not cosmetic** — "four streams would
race" is the sentence that justified the cursor design, and if it names the wrong
number the next reader will not trust the reasoning attached to it.

---

## B. KIMI CANNOT BE CHAINED (smoke item 2)

### B.1 Root cause

Ty's error, verbatim:

> `previous_response_id is not supported: responses are stateless (store=false) and cannot be chained`

`api.ts:1081–1107` builds the continuation:

```ts
const continuing = !!(opts.previousResponseId && opts.toolResults?.length);
…
if (continuing) body.previous_response_id = opts.previousResponseId;
```

with the comment *"the provider already holds the conversation under
previousResponseId, so only the outputs are sent — resending the transcript would
duplicate it and bill for it twice."* That is correct **for a stateful Responses
implementation**. Kimi's is not one.

The transport's own doctrine already says so. `api.ts:924–928`:

> *"That only works where the provider keeps conversation state — xAI and OpenAI do;
> **Kimi and Gemini do not**. So those two get the shape that needs no server-side
> state."*

So the design was right and the routing drifted away from it. `Research.md:297`
records the change that caused it: *v5.2.8 treated Kimi as Responses-less
(`dialectHasResponses = !isKimiBase`); the vendor docs made that stale, and v5.2.8.2
moved Kimi onto the Responses path.* Moving the dialect moved the continuation shape
with it, and nothing re-checked the statefulness assumption underneath.

`Research.md:400` still lists Kimi's endpoints as `/v1/chat/completions` **only
(today)**, which sits in tension with §297. That tension is itself the finding: **the
research doc is not internally consistent on Kimi, and the build shipped on the
optimistic half.**

### B.2 The fix

**Do not revert Kimi to Chat Completions.** The Responses route was chosen
deliberately (`api.ts:1112`) so that *function tools and reasoning effort can coexist*
— on Completions one of the two silently drops, and per `Research.md:303` K3's effort
levels (`low`/`high`/`max`) are the whole point of the model. Reverting trades a
capability to dodge a shape problem.

**Make statefulness an explicit capability, not an assumption:**

```ts
/**
 * ⚠️ v5.3.1 — A RESPONSES ENDPOINT IS NOT AUTOMATICALLY A STATEFUL ONE.
 *
 * `previous_response_id` continues a turn by REFERENCE. That needs the provider
 * to have stored the response. Moonshot's Responses implementation runs with
 * store=false and rejects chaining outright, so when v5.2.8.2 moved Kimi onto
 * this dialect the continuation shape came along with it and every Kimi tool
 * turn died on hop 2 with "responses are stateless and cannot be chained".
 *
 * Dialect and statefulness are two different questions. This is the second.
 */
export function responsesAreStateful(apiBase: string | undefined): boolean {
  return !isKimiBase(apiBase);
}
```

Then in the continuation body:

```ts
const canChain = responsesAreStateful(opts.apiBase);
const continuing = !!(opts.previousResponseId && opts.toolResults?.length && canChain);
// Stateless: replay. Costs the transcript again, which is why it is not the
// default — but a turn that completes and bills twice beats one that 400s.
const replaying = !!(opts.toolResults?.length && !canChain);
```

When `replaying`, send the full `input` transcript **plus** the tool outputs as
`function_call_output` items, and omit `previous_response_id` entirely.

**Also add a failure that teaches.** Any provider rejecting `previous_response_id`
should be caught once and retried in replay form, with a single work-log row saying
what happened. A 400 that ends a turn is the worst outcome; a 400 that is absorbed
and reported is acceptable.

**Verify against the other stateless provider.** `Gemini` is named in the same
comment. Gemini uses the awaiting shape today and so is not affected — but confirm
that with a grep before shipping rather than trusting the comment, because that is
the comment that has already drifted once.

### B.3 What Kimi's Responses API actually gets you (item 11 answered)

From `Research.md` §4, with confidence levels stated:

| | |
|:--|:--|
| **Confirmed by the doc** | K3 is 1M context, $3.00/$0.30/$15.00, 2.8T params, **always-on thinking**. `reasoning_effort` accepts **`low` / `high` / `max` only** — no `none`, no `medium`, default `max`. Temperature **fixed at 1.0**. Vision by base64; video via `ms://file-id`; **no public image URLs**. Prompt cache auto-enables above 256 tokens. Requires a ≥$1 top-up to unlock. |
| **What the dialect buys** | Function tools **and** reasoning effort in one request. On Chat Completions one of them drops. `sendChatMessage` already remaps OpenAI `medium`→`high` and `extra`→`max` for `kimi-*`, which is correct. |
| **What it does not buy** | Server-side conversation state. See B.1. |
| **Unresolved in the doc** | §297 says Responses now exists; §400's endpoint table still says Completions only. **Re-check the live docs before building B.2** — 15 minutes, and it decides whether B.2 is a fix or a workaround. |
| **Keep hidden** | Kimi web search. `Research.md:315` — *being updated, not recommended for production*, and LocAI already hides the toggle. Leave it hidden. |

---

## C. STOP STILL DOES NOT STOP (smoke item 8)

### C.1 What I verified, and what I could not

**Verified:** `sendFn?: typeof sendChatMessage` (`Chat.tsx:106`), so every custom
sender shares the signature and the seventh argument really is the signal.
`geminiSender` (`App.tsx:905`) destructures `signal` in that position.
`runProposal` now creates `hopAbort`, assigns `abortRef.current`, and passes
`hopAbort.signal`. The Stop button (`Chat.tsx:1785`) calls `abortRef.current?.abort()`.
So the wiring I added in v5.3.0 is present and correctly ordered.

**Not established:** whether the signal reaches the actual `fetch`. In `api.ts` the
signal is forwarded explicitly in the *video* paths (`signal,` inside the fetch
init at several sites) but I did **not** confirm the same for the streaming chat
paths, and `geminiSender` destructures `signal` without my having confirmed it passes
it into `geminiGenerate`.

**I am not going to prescribe a fix for a mechanism I have not nailed.** That is what
produced six attempts at the Ref→Video thumbnail bug.

### C.2 Step one — a five-minute instrumented check

Before writing any fix, run this and report which line prints:

1. In the Stop handler, log `abortRef.current` and `abortRef.current.signal.aborted`
   immediately after `.abort()`. Confirms the button reaches the live controller.
2. In `sendChatMessage`'s streaming read loop, log on `signal.aborted`.
3. `grep -n "signal" src/utils/api.ts` inside the `sendChatViaResponses` and
   Completions bodies, and inside `src/utils/gemini.ts` / `src/utils/anthropic.ts`.
   **Any streaming fetch whose init lacks `signal` is the bug.**

There are only three possible answers and they have different fixes:
- **Button never reaches a live controller** → an ordering problem around
  `abortRef`, in the code I touched.
- **Controller aborts, fetch was never given the signal** → thread it through each
  sender's fetch init. Most likely, and it would mean Stop has never worked on the
  paths that omit it, hop 1 or hop 2.
- **Fetch aborts, UI continues** → the stream reader swallows `AbortError` and
  `onDone` still fires. Fix in the read loop.

### C.3 Regardless of the answer, Stop should not depend on the network

The button currently does one thing and hopes. Add a local stop alongside the abort,
so the UI is correct even if a transport ignores its signal:

```tsx
onClick={() => {
  /* v5.3.1 — abort AND stand down locally. The signal is the request's business;
     the turn being over is the page's. Making the page wait for the network to
     acknowledge a cancel is how a Stop press looked like it did nothing. */
  stoppedRef.current = true;
  abortRef.current?.abort();
  setIsStreaming(false);
  setActiveTurn(undefined);
}}
```

and have `runProposal` / `handleSend` check `stoppedRef.current` before starting any
further hop, cleared alongside `ceilingHitRef` at the top of `handleSend`. This makes
Stop authoritative over the *turn* even where it is not yet authoritative over the
*socket*, which is the property Ty actually pressed the button for.

---

## D. WORK-LOG PARITY (item 5)

### D.1 Two different things are being compared

Claude's screenshot shows: `Round 1 — memory` · `Listed /memories` ·
`Round 2 — memory, memory` · `Read Core_Memories_Claude.md` · `Read Shared_Memories.md`.
The others show only the read.

Those differ for **two unrelated reasons**, and only one is ours to fix.

**Ours — the round markers.** `Round 1 — memory` and `Round 2 — memory, memory` come
from `sendClaudeMessage`'s own awaiting loop, which knows it is on round N and what
that round asked for. The reporting transports do too — `runProposal` takes `round`
as a parameter and `runToolLoop` tracks it — but neither writes a row. **Every
provider can have this. It is a missing `logWork` call, not a limitation.**

**Not ours — which tools got called.** `Listed /memories` and two separate reads are
there because Claude *chose* to list the directory and then read two files. Gemini
read one file because Gemini decided one was enough. No amount of UI makes another
model take more steps. Presenting that as a parity gap would be presenting a model's
judgement as a bug.

### D.2 The fix

Emit a round row from both continuation paths, in the shape Claude's already uses:

```ts
/* v5.3.1 — the awaiting transports have logged rounds since 5.1.3 and the
   reporting ones never did, so Claude's turn read as a sequence of decisions and
   everyone else's read as one stray tool call. Same row, same wording, both
   paths — the difference was never a capability. */
logWork({
  kind: 'round', provider, model,
  title: `Round ${round + 1} — ${names.join(', ')}`,
  cursor,
});
```

Call sites: `runProposal` in `Chat.tsx` (it has `round` and the batch's call names)
and `runToolLoop` in `toolLoop.ts` (it has both). **Check `WorkLogEntry['kind']`
accepts `'round'` before writing** — if Claude's rows use a different kind, use
Claude's, because the goal is one shape not two.

**Acceptance:** run the same "read your core memory then say test received" prompt on
all five providers and confirm each shows a `Round 1 — memory` row. Then the only
remaining differences are the models' own choices, which is correct.

---

## E. THE THINKING TEXT IS RENDERED TWICE (item 6)

### E.1 What I confirmed and what I did not

**Confirmed:** `Chat.tsx` has two independent status renderers inside one assistant
bubble.

| Where | What it draws |
|:--|:--|
| `Chat.tsx:1550–1568` | Spinner glyph + a tool-specific line, falling back to `` `${config.model} is thinking…` `` |
| `Chat.tsx:1581` | `<TurnPulse speaker label={thinkingLabel} />`, where `thinkingLabel` rotates through `THINKING_WORDS` (`Chat.tsx:361–362`) |

GPT's screenshot is exactly those two: *"gpt-5.6-luna is thinking…"* on top,
*"Considering the angles…"* below. **That pair is fully explained.**

**Not explained:** Grok and Gemini show the *same rotating word twice* — Ty's Gemini
capture reads "Working it through…" above the tool row and again below it. Only one
`<TurnPulse>` exists in `Chat.tsx`, so the upper one is coming from somewhere I have
not located. Candidates: `InterleavedTurn`, or a second bubble being rendered for the
same turn.

### E.2 Step one, before any redesign

`grep -rn "THINKING_WORDS\|thinkingLabel" src/` and read `InterleavedTurn` in
`TurnBody.tsx` in full. Identify the third renderer. **Do not restyle until it is
named** — restyling two of three renderers is how a duplicate survives a "fix".

### E.3 The target, once the inventory is complete

Ty's stated shape, and it is the right one:

- **Keep** the pulsing provider mark under the response. That is the "still working"
  signal and it is doing its job.
- **One** status line above the body, not two, and the same one for every provider.
- **Prefer the specific over the generic.** When a tool is actually running, the line
  should say what it is doing (*Searching the web…*, *Generating an image…*) —
  that is the `isSearching` block's real value and it should win. Only when nothing
  specific is known does it fall back, and the fallback should be **one** thing:
  either the model name or a rotating word, not both.
- Recommendation: drop the rotating words from the **upper** line entirely and let
  them live only on the pulse below, where they read as ambient rather than as a
  claim about the model's state. The upper line becomes tool-status-or-nothing.

---

## F. TIPS PANEL NEEDS A WAY BACK (item 7)

The tips panel disappears permanently on first use of a chat / code / project
surface. There is no route back, which makes it a one-shot for exactly the
non-technical user it was written for.

**Ty's proposal is the right one and it is consistent with the existing design:**
collapse it into a pill beside the page heading rather than deleting it.

- A small `?` or `Tips` pill next to the "Chat" / "Code" / "Projects" heading,
  top-left, in the space tint.
- Click reopens the panel in place; closing collapses it back to the pill.
- Persist collapsed-vs-open **per surface** in the same store the current
  dismiss-state uses, so it stays where the user left it.
- The pill is always present after first dismissal. It never disappears again.

Find the current dismissal flag first (`grep -rn "introTips\|tipsDismissed" src/`) and
extend it to a tri-state rather than adding a second store beside it.

---

## G. ROUNDTABLE (item 8)

**G.1 Enter to send.** The composer requires a click. Match the chat composers
exactly — Enter sends, Shift+Enter newlines — and take the handler from a working
chat composer rather than writing a third variant. `grep -rn "onKeyDown" src/pages/Chat.tsx`
for the existing one.

**G.2 Renderer parity — the honest answer is "probably not, and here is how to
check."** Roundtable renders through `MessageContent`, which is the same component
Chat and Projects use, so markdown, code fences and KaTeX should behave identically.
What is **not** guaranteed is everything that sits *around* the text: the live
HTML/SVG/XML preview blocks, `MediaBlock` images, and `ToolDisclosure`. Those are
mounted per surface, not by `MessageContent`.

Test rather than assume — one prompt, run in Chat and in Roundtable, comparing:
a fenced `html` block (does it render live?), a fenced `svg`, a `python` block, a
KaTeX expression, a table, and a generated image. Fix the gaps the test finds. **Do
not pre-emptively wire all six**; that is how a surface acquires features nobody
asked for.

---

## H. KIMI'S COLOUR (item 9)

### H.1 It is hardcoded in at least twelve places

`grep -rn "ff6f61"` finds `#ff6f61` written out in `StudioTopBar.tsx:21`,
`roundtable.ts:41`, `spaces.ts:83, 174, 227`, `App.tsx:3162, 4039, 4183, 4190`,
`01-base.css:891, 915`, and `KIMI_CORAL` in `Compare.tsx`. Changing the colour means
changing all of them, and missing one leaves a coral pane in a pink space.

**So do the centralisation first, then the change.** One exported constant, every
site referencing it, and a CSS custom property for the stylesheet hits. Otherwise
this recurs the next time anyone adjusts a tint.

### H.2 The colour itself

Ty is right about the cause: Claude's `#a8482a` clay is true to Anthropic's brand,
Kimi's `#ff6f61` coral was assigned arbitrarily, and at chip size beside clay they are
hard to tell apart. `roundtable.ts:42–46` already documents an earlier attempt to
solve this by *darkening Claude* — the wrong end of the problem, since Claude's is the
one that is correct.

Target: hot bright pink, pushed toward red. Something in the region of **`#FF1F6B`**
— unmistakable against clay at 16px, unmistakable against Gemini's blue and GPT's
teal, and still legible as white-on-tint in the pulse mark. **Show Ty two or three
candidates rendered at chip size before committing**; this is his call, not mine, and
one offer is enough.

Also update the Kimi suffix colour (`spaces.ts:174`, currently `#ff9d94`) to a tint
derived from the new base rather than an independently chosen value.

---

## I. CLAUDE'S THINKING TOGGLE (item 10)

### I.1 Ty's instinct is right, and the rule is finer than model-by-model

From `Research.md:342–346` and the confirmation at `:386`:

| Model | Rule |
|:--|:--|
| `claude-fable-5-1` | Adaptive, **always on**. Omit `thinking` entirely — **both `enabled` and `disabled` return 400.** The toggle must not appear at all. |
| `claude-opus-5` | Adaptive. **`disabled` is legal only when effort is `high` or below. `xhigh`/`max` + `disabled` = 400.** No `enabled`+budget on 5-series. |
| `claude-sonnet-5` | Adaptive, same family rules. |
| `claude-haiku-4-5` | Extended thinking in **budget** form, not adaptive. Different shape entirely. |

So the toggle's availability is **a function of model *and* current effort**, not
model alone. That is why v5.2.8.2's rail work did not catch it: `snapRail` snaps
tool flags and effort levels, and the thinking rule crosses the two.

`Research.md:386` says the *wire* is already correct — *"Thinking/effort matrix in
`sendClaudeMessage` matches current troubleshooting rules… Opus 5 cannot disable
thinking at xhigh/max."* **So this is a rail-honesty bug, not a transport bug.** The
request would be built correctly; the rail is offering a control that the request
will then override or that would 400 if it got through.

### I.2 The fix
- Read `thinkingFor(cap, model)` in `modelCapabilities.ts` and give it the effort as
  an input, not just the model.
- Hide the toggle entirely for Fable 5.1.
- For 5-series, hide or lock it when effort is `xhigh`/`max`, with the reason stated
  inline — *"Opus 5 cannot disable thinking above high effort"* — rather than a
  control that silently does nothing.
- Extend `snapRail` so raising effort to `xhigh` on a 5-series model also snaps
  `thinkingMode` off `disabled`. That is the persisted-illegal-pair case and it is
  exactly what `snapRail` exists for.

### I.3 One more thing the research doc flags, unprompted

`Research.md:356`: **LocAI still prices several Opus 4.x rows at $15/$75 when the
current Anthropic page lists 4.5–4.8 at $5/$25.** If that is still true in
`costs.ts`, every Claude 4.8 cost readout — the message receipt, the spend chip, the
ledger, the turn ceiling — is **three times too high**, and the ceiling would stop
turns early. Worth checking early in this build; it is a one-table fix if confirmed.

---

## J. VERSION (item 4)

`package.json` was bumped to 5.3.0; the UI was not. `APP_VERSION` lives in
`src/types.ts` and is rendered at `App.tsx:3014` and `:3085`. `Releases.tsx:22` still
opens at `v5.2.8.2`.

- Set `APP_VERSION` to `5.3.1`.
- Add a `Releases.tsx` entry for **5.3.0** as well as 5.3.1 — 5.3.0 shipped real
  user-visible change (Compare tools, the locked-composer fix) and skipping it leaves
  a hole in the notes.
- **Add a build-time assertion** that `APP_VERSION` matches `package.json`'s version.
  This has drifted before and a check costs one line:
  ```ts
  // v5.3.1 — the UI said 5.2.8.2 for a whole release because two files hold one
  // fact. They still do; now they have to agree.
  ```

---

## K. STILL OWED FROM v5.3.0

Carried forward verbatim so nothing goes quiet.

1. **Roundtable and Projects app tools.** The blocker. `runToolLoop` and
   `ApprovalHost` both exist and are now exercised. Wiring: append
   `toolsForRequest(...)` to each seat's `fileTools`, route `onFileTool` to
   `runClientTool` for non-file names, mount `<ApprovalHost scope={seatId}
   layout="compact" />` per seat, and the same in `projectChat.ts`. **Do A first** —
   the scope bug in A.1 is the same mistake this wiring is most likely to repeat.
2. **`App.tsx` seam** (`utils/senders.ts`, `utils/runAppTool.ts`). Must follow K1.
3. **Bundle chunking.** Main chunk ~3.8 MB raw. Suspense boundaries go **inside**
   each `KeepAlive`, never around it — the shell uses positional selectors.
4. **Lint gate.** `eslint.config.mjs` is still decorative; no packages, no script.
5. **Tiered memory.** Still next after this.

---

## L. ORDER OF WORK

| Gate | Work | Why here |
|:--|:--|:--|
| **1** | **A** — Compare crash + `who` prop + `as Speaker` sweep | The page is down. Nothing on it can be tested. |
| **2** | **J** — version + release notes | One line, and every screenshot after it is self-identifying. |
| **3** | **C** step one — instrument Stop, **report before fixing** | Cheap, and it decides which of three fixes is right. |
| **4** | **B** — Kimi statefulness (re-check live docs first) | Correctness. Kimi tool turns are dead today. |
| **5** | **I** — Claude thinking rule + the Opus 4.x pricing check | Correctness; the pricing half may be affecting ceilings. |
| **6** | **C** the fix, whichever step one indicates | |
| **7** | **D** — round rows on both continuation paths | |
| **8** | **E** step one (find the third renderer), then unify | |
| **9** | **H** — centralise the Kimi tint, then change it | Centralise first or it recurs. |
| **10** | **F** — tips pill · **G** — Roundtable Enter + renderer audit | |
| **11** | **K1** — Roundtable/Projects tools | The Hub blocker; do it after A so the scope lesson is fresh. |
| **12** | **K2–K4**, docs, package | |

**Two report-back points, deliberately.** C step one and E step one both end with
"tell Ty what you found" rather than a fix. Both are cases where I could write
something plausible from static reading and be wrong, and both are in the class of
bug this project has spent multiple builds on by fixing symptoms.

**Cut line: after gate 8.** That state is coherent — every regression fixed, every
correctness item closed, the interaction polish outstanding. K1 is the only item that
would hurt to defer again, so if the session is going well it should jump the queue
ahead of F, G and H.
