# LocAI Studio — Build Plan v5.2.8.3 (FINAL)
**Supersedes every earlier draft of this plan.** This is the only build-plan file.
**Base:** `LocAI-studio_v5_2_8_2.zip` as shipped. **Evidence:** `LocAI_AUDIT_v5_2_8_2.md`.
**Scope:** every open item in the audit **except tiered memory**, which is the next build.

---

## 0. Read first

**Verified on the v5.2.8.2 tree before this plan was written:** `tsc -b` exits 0 and
`vite build` succeeds. Every line number cited was read. Any new error after these
edits is caused by these edits.

**Not verified:** no live provider call was possible (no keys in the sandbox). Every
behavioural claim is derived from reading code. §9 is how it gets confirmed.

**Line numbers are v5.2.8.2 numbers and will shift.** Every anchor is also given as a
searchable string. **Use the string, not the number.**

**One honest note on the version, offered once.** This is nine phases and touches
every provider surface. By the project's own rule — point releases correct the
immediately prior build, a new minor version marks a body of stable work — this is
shaped like **v5.3.0**. Ty's call; the plan works under either label.

**The rule that governs the whole build.** Ty's stated burn point is a capability
crossing providers unevenly. So: **no phase is complete until §10's provider ×
capability grid has been walked and the result written down as "N of N".** "I fixed
the one I found" is not a completion state.

---

## 1. Phase order, and why it is this order

Shared primitives before consumers, consumers before new surfaces, deletions last.
Anything that renames, moves or removes code goes after everything that edits it, so
no phase has to re-anchor against a tree a later phase already changed.

| Phase | Work | Why here | Cut line |
|:--|:--|:--|:--|
| **P0** | Turn lifecycle: `batchRef`, ceiling, abort | The page currently locks after a tool turn, so nothing else can be manually tested until this lands | **Never cut** |
| **P1** | Shared primitives: approval scope, work-log cursors, `sandboxedOnly`, `snapRail` | Everything in P2/P3 consumes these | **Never cut** |
| **P2** | Consumers: Chat, Compare, Roundtable, Projects, Gemini rail | Uses P1; leaves every surface honest even if P3 never happens | **Never cut** |
| **P3** | Portable approval surface → tools for Compare, Roundtable, Projects | New capability. Lifts P2's restrictions | Cut here first |
| **P4** | `App.tsx` seam | Must follow every phase that edits `App.tsx` mounts | Cut second |
| **P5** | Dead code removal | Deletions last so no phase re-anchors | Cut third |
| **P6** | Build config: lint, chunking, ONNX | Independent of source edits | Cut fourth |
| **P7** | Docs + package | Always last | **Never cut** |

**If the session runs short, ship after P2.** That state is coherent: every bug is
fixed, every surface is honest about what it can and cannot do, nothing is half-built.

---

# PHASE 0 — Turn lifecycle

Both items edit the region immediately before `try { await send(` in `runProposal`.
**Do them as one anchored edit, not two passes.**

## P0.1 — `batchRef` is never cleared, so the page locks

### Root cause
`batchRef` (`Chat.tsx:283`) means *"the batch for the response now in flight."* It is
assigned only inside `onToolCall` (lines 693 and 1094), only when a call arrives with
a different `responseId`, and **is never set back to `null`**. Three end-of-turn
conditions read it:

| Line | Expression | Effect when stale |
|:--|:--|:--|
| 756 | `isStreaming: !!(batchRef.current && …calls.length && round + 1 < maxRounds)` | Bubble keeps its spinner |
| 781 | `if (!(batchRef.current && …calls.length && round + 1 < maxRounds))` | `setIsStreaming(false)` / `setActiveTurn(undefined)` **skipped** |
| 1239 | `const more = !!(batchRef.current && …calls.length)` | Same, in `handleSend`'s `finally` |

GPT reads a memory file → batch with one call. Memory auto-runs. `sealBatch` →
`continueAfterBatch` → hop 2 streams *"Test received."* with no tool calls, so
`onToolCall` never fires and **hop 1's batch is still there**. `1 && 0+1 < 4` → true.
Pulse never dies, `sealBatch` returns early (already sealed), no third hop.

**Worse than the pulse:** `setIsStreaming(false)` has three writers — 782 and 1242 are
behind that stale guard, 792 is a `catch` that cannot be reached. The composer swaps
Send for Stop while `isStreaming` (`Chat.tsx:1685`). **After any tool-using turn that
ends before exhausting its rounds, the chat page is locked and only a reload clears
it.** Memory auto-runs on every provider, so this is the normal path.

**This is a v5.2.8.2 §3 regression.** That build fixed the opposite symptom — the
pulse dying before the tool row landed — by making end-of-turn depend on the batch
having calls. The missing half was clearing the batch once consumed.

### Fix
In `runProposal`, immediately before `try { await send(`:

```ts
/* v5.2.8.3 — THE BATCH IS CONSUMED BY THIS REQUEST.
   `batchRef` means "the batch for the response now in flight". It was assigned
   on the first tool call of a response and never cleared, so after any tool turn
   it kept reporting calls that had already been answered. Three end-of-turn
   conditions read it, so a stale batch left the page streaming forever — and
   because the composer shows Stop while streaming, it left the conversation
   unusable. Clearing it here means a new `onToolCall` starts a fresh batch and
   the guards test THIS hop's calls. */
const consumed = batchRef.current;
batchRef.current = null;
```

Change the `toolResults:` expression (`Chat.tsx:721–727`) to read `consumed`:

```ts
toolResults: consumed?.calls.length
  ? consumed.calls.map(c => {
    const out = consumed.outputs.get(c.callId) ?? '';
    return {
      callId: c.callId, name: c.name, output: out,
      screenshot: isHitlComputer(c.name) && out.startsWith('data:image') ? out : undefined,
    };
  })
  : [{ callId, output, name: p.name, /* …unchanged tail… */ }],
```

In `handleSend`, alongside the other per-turn resets (anchor `turnSpendRef.current = 0;`):

```ts
batchRef.current = null;   // v5.2.8.3 — no batch survives into a new turn
```

### Ordering check (verified)
`Chat.tsx:541` (`const batch = batchRef.current;`) records the tool's output and runs
*before* the send, therefore before the null. `continueAfterBatch` (299) reads the
batch before calling `runProposal`. `sealBatch` (308) runs *after* the send and now
seals the new hop's batch, or returns early when nothing further was called — the
correct terminal state.

### Blast radius
`handleSend`'s own uses (1163, 1239) stay correct — the batch genuinely belongs to
the response just finished. This does **not** re-break v5.2.8.2 §3: the batch is
cleared only once `runProposal` owns it and is about to make the continuation
request. `grep -rn "batchRef\|sealBatch\|PendingBatch" src/` — **all hits in
`Chat.tsx`. 1 of 1.**

## P0.2 — The ceiling and the Stop button

### Root cause
`turnSpendRef` is declared at 281, reset at 929, written at 1184, read at 1185 and
1228 — **every one inside `handleSend`.** `runProposal`'s usage callback (779) calls
`onSpend(cost)` and never touches either. So a one-shot answer is metered and a
chained tool loop is not, which is inverted from the control's stated purpose.

**And the continuation is unstoppable.** `sendChatMessage` (`api.ts:1508–1517`) takes
`signal?: AbortSignal` as its **seventh** positional argument. `handleSend` passes it
(1193). `runProposal` passes six and stops; `abortRef` appears nowhere between 478
and 800. The Stop button (1687) aborts a controller the in-flight request never
received, while v5.2.8.2 §3 deliberately holds the page lock to keep that button
visible. **Stop is decorative for the whole of every continuation.**

**Ordering trap.** `sealBatch(cid => { void continueAfterBatch(cid, 0); })` fires at
1219, on the line before the `catch`, and `runProposal` reaches its first `await`
synchronously (the `precomputed` branch has no await). So the continuation is already
in flight when `handleSend`'s `finally` runs `abortRef.current = null`. Any fix that
just creates a controller inside `runProposal` has it nulled from underneath.

### Fix

**a. Move `abortRef` above `runProposal`.** Cut `Chat.tsx:802`
(`const abortRef = useRef<AbortController | null>(null);`) and paste immediately
after `const turnSpendRef = useRef(0);` (281). Pure move.

**b. One charging function.** Insert with the other refs:

```ts
/** v5.2.8.3 — set when this turn has hit its ceiling. Gates the NEXT model
 *  request; tokens already in flight are already spent. */
const ceilingHitRef = useRef(false);

/**
 * v5.2.8.3 — THE ONE PLACE THE TURN IS CHARGED, AND THE ONLY PLACE THAT DECIDES
 * WHETHER IT MAY CONTINUE. v5.2.4 put this rule inline in `handleSend`'s usage
 * callback. `runProposal` — the continuation hop, and the only path that can
 * actually run away — grew afterwards and never got a copy. A rule two callers
 * need does not live in one of them.
 * Accumulates unconditionally so the figure is available to handleSend's error
 * text and so turning the ceiling on mid-conversation behaves.
 */
const chargeTurn = React.useCallback((cost: number): boolean => {
  turnSpendRef.current += cost;
  const cap = config.turnCeiling ?? 0;
  if (cap <= 0) return false;
  const hit = turnSpendRef.current >= cap;
  if (hit) ceilingHitRef.current = true;
  return hit;
}, [config.turnCeiling]);
```

**c. `handleSend` uses it.** Replace `Chat.tsx:1183–1190` (anchor
`if (config.turnCeiling && config.turnCeiling > 0) {`):

```ts
// v5.2.8.3 — the rule moved to `chargeTurn`; this is now only the response to it.
if (chargeTurn(cost)) {
  abortRef.current?.abort();
  setMessages(prev => prev.map(m => m.id === assistantId
    ? { ...m, content: `${m.content}\n\n_Stopped: this turn reached its $${(config.turnCeiling ?? 0).toFixed(2)} ceiling._` }
    : m));
}
```

At the reset (929) add `ceilingHitRef.current = false;`.

**d. `runProposal` uses it.** Anchor `onSpend(cost);` (779, i.e. before line 800):

```ts
onSpend(cost);
// v5.2.8.3 — the continuation is charged against the same ceiling as hop 1.
// This is the hop that can run away; it was the one not being counted.
if (chargeTurn(cost)) {
  abortRef.current?.abort();
  setMessages(prev => prev.map(m => m.id === contId
    ? { ...m, content: `${m.content}\n\n_Stopped: this turn reached its $${(config.turnCeiling ?? 0).toFixed(2)} ceiling._` }
    : m));
}
if (ceilingHitRef.current
  || !(batchRef.current && batchRef.current.calls.length && round + 1 < maxRounds)) {
  setIsStreaming(false);
  setActiveTurn(undefined);
}
```

And the message's own flag a few lines above (anchor
`isStreaming: !!(batchRef.current && batchRef.current.calls.length && round + 1 < maxRounds),`):

```ts
isStreaming: !ceilingHitRef.current
  && !!(batchRef.current && batchRef.current.calls.length && round + 1 < maxRounds),
```

**e. The continuation becomes abortable.** In the same block as P0.1's edit:

```ts
/* v5.2.8.3 — HOP 2 GETS ITS OWN CONTROLLER, AND STOP FINALLY WORKS.
   `sendChatMessage` takes the signal as its seventh argument. This call passed
   six, so every continuation ran unstoppable while the composer displayed a Stop
   button. A fresh controller per hop, because the previous one may be aborted. */
const hopAbort = new AbortController();
abortRef.current = hopAbort;

// v5.2.8.3 — the ceiling stops the NEXT request, not the tool the user just
// approved. The tool has run and its row is in the work log; what does not
// happen is another paid call to the model.
if (ceilingHitRef.current) {
  setIsStreaming(false);
  setActiveTurn(undefined);
  setMessages(prev => prev.map(m => m.id === contId
    ? { ...m, isStreaming: false, content: m.content
        || '_[Stopped: this turn reached its dollar ceiling. The action above ran; the model was not asked to continue.]_' }
    : m));
  return;
}
```

Extend `runProposal`'s `send(...)` from six arguments to seven by appending
`hopAbort.signal,` after the usage callback (the trailing comma exists at 786). In
`runProposal`'s `catch` (anchor `_[Could not continue after the action:`), add first:
`if (hopAbort.signal.aborted) return;`

**f. Do not null a controller you no longer own.** At 943 (anchor
`abortRef.current = new AbortController();`):

```ts
const myAbort = new AbortController();   // v5.2.8.3
abortRef.current = myAbort;
```

In the `finally` (anchor `abortRef.current = null;`):

```ts
// v5.2.8.3 — a continuation may already have installed its own controller before
// this finally runs (`sealBatch` fires on the line above the catch and
// `runProposal` reaches its first await synchronously). Only clear our own.
if (abortRef.current === myAbort) abortRef.current = null;
```

If `1193` (`abortRef.current.signal`) now complains about null, use `myAbort.signal`.

### Blast radius
`handleSend`'s error text (1227–1230) reads `turnSpendRef.current >=
config.turnCeiling` to tell a ceiling stop from a user stop — it keeps working and
gets *more* accurate. Rail copy needs no change: *"dollars, then the turn stops"*
becomes true. `config.toolRounds` untouched; round count and dollar ceiling stay
independent bounds. `grep -rn "turnCeiling" src/` — five hits in `Chat.tsx`, two in
`ChatConfigPanel.tsx` that only render the input. **1 of 1.**

---

# PHASE 1 — Shared primitives

No UI in this phase. Everything here is consumed by P2 and P3.

## P1.1 — `toolApproval.ts`: scoped cancellation

### Root cause
`Chat.tsx:342` registers `useEffect(() => cancelAllApprovals, []);`.
`cancelAllApprovals` resolves **every** pending promise across every provider, and
**six `ChatPage` mounts each register it** against one shared module singleton. Any
one page unmounting silently declines every other provider's waiting card, reporting
*"The user declined to run this tool"* when the user did nothing. Keep-alive makes it
rare today; `CrashGuard` and P3's new subscribers make it not-rare.

The display side already scopes by provider (`Chat.tsx:382–385`) and the comment
there states the principle. **Cancellation must agree with display.**

### Fix
In `toolApproval.ts`, make `provider` **required** on `ApprovalRequest` (line 33 —
drop the `?`). The compiler then finds every site; today there is exactly one
(`toolBridge.ts:86–88`, confirmed by `grep -rn "requestToolApproval" src/`), which
already passes it. An optional key here means a future caller's promise becomes
uncancellable.

Add after `cancelAllApprovals`:

```ts
/**
 * v5.2.8.3 — cancel only what this key raised.
 *
 * `cancelAllApprovals` was registered as unmount cleanup by all six ChatPage
 * mounts against one shared broker, so any one page unmounting declined every
 * other provider's waiting card. The display side already scopes by provider;
 * cancellation has to agree with it.
 *
 * `cancelAllApprovals` is kept for genuine app teardown and should have no other
 * caller. The Hub will want this same shape keyed by role id.
 */
export function cancelApprovalsFor(provider: string): void {
  const mine = pending.filter(p => p.provider === provider);
  if (!mine.length) return;
  pending = pending.filter(p => p.provider !== provider);
  notify();
  for (const p of mine) {
    const resolve = resolvers.get(p.id);
    resolvers.delete(p.id);
    resolve?.({ approved: false, args: {} });
  }
}
```

**Order matters and mirrors `settleApproval`:** mutate `pending`, `notify()`, *then*
resolve. Resolving first can re-enter a round loop that reads a queue not yet updated.

## P1.2 — `workLog.ts`: per-stream cursors

### Root cause
`activeTurn` and `activeLen` are module-level singletons (`workLog.ts:134, 138`). One
writer at a time is assumed. Compare runs four streams and therefore **declines to
call `setActiveLen` at all** — documented in `TurnBody.tsx:8` and in the v5.2.8.2
handoff as "four streams would race" — so every Compare work-log row records
`at_len = 0` and the disclosure strip cannot place a row against the text. Roundtable
gets away with it only because its seats are sequential.

This is also Hub blocker #4: parallel sub-agents make per-stream cursors mandatory.

### Fix
Keep the existing API as a shim so the seven importers keep compiling, and add a
handle-based one beside it:

```ts
/**
 * v5.2.8.3 — ONE CURSOR PER STREAM.
 *
 * `activeTurn` / `activeLen` were module singletons, so a surface with more than
 * one stream in flight could not use them: Compare has four and opted out
 * entirely, which is why every Compare row records at_len = 0. The Hub's
 * parallel sub-agents have the same shape.
 *
 * A cursor is a handle, not a global. `logWork` reads the cursor it is given and
 * falls back to the default cursor when it is not — which is what keeps the
 * single-stream call sites (Chat, Roundtable, Projects) working unchanged.
 */
export interface TurnCursor {
  readonly id: string;
  setLen(n: number): void;
  end(): void;
}
export function openTurn(id: string): TurnCursor;
```

`logWork` gains an optional `cursor?: TurnCursor` field on its argument. When absent
it uses the module default cursor, which `setActiveTurn` / `setActiveLen` continue to
drive. **Both old functions keep working and keep their current meaning.**

### Blast radius — walk all seven importers
`WorkLogPanel.tsx`, `MemoryManager.tsx`, `ProjectWorkspace.tsx`,
`RoundtableWorkspace.tsx`, `App.tsx`, `Chat.tsx`, `Compare.tsx`. Only `Compare.tsx`
changes behaviour in this build (P2.2); the rest must compile and behave identically.
**Acceptance: `tsc -b` clean with zero edits to five of the seven.**

## P1.3 — `appTools.ts`: `sandboxedOnly`

### Root cause
`toolsForRequest` (339–369) returns **all of `APP_TOOLS`** — `generate_image`,
`save_prompt`, `add_note`, `computer` — plus memory. Every one of those except memory
raises an approval card. A surface with no card renderer must be able to ask for the
sandboxed set only.

### Fix
Widen the options and gate the list **before serialisation** (the serialised schema
differs per dialect — Anthropic puts `name` at top level, OpenAI nests it under
`function` — so filtering the output would need a shape check that will drift):

```ts
opts?: {
  memory?: boolean;
  writer?: string;
  /**
   * v5.2.8.3 — offer ONLY tools that can run with no approval surface present.
   * Architecture rule 8b's three conditions: cannot spend money, cannot reach the
   * archive or the network, fully visible and erasable. Memory is the only one
   * today. For surfaces with no ToolProposalCard — offering a card-raising tool
   * where nothing can render a card is a turn that stops with no visible reason.
   */
  sandboxedOnly?: boolean;
}
```
```ts
const list = (opts?.sandboxedOnly ? [] : APP_TOOLS).map(toolSchema);
```

**Acceptance:** `grep -rn "toolsForRequest(" src/` — every existing call site omits
the new option and is unchanged.

## P1.4 — `railFor.ts`: one snapper (B5)

### Root cause
`snapRail` exists so there is one implementation of "clear settings this model cannot
host." There are three. `ChatConfigPanel.tsx` (399, 469) calls `snapRail`.
`RoundtableWorkspace.tsx:997–1007` hand-rolls it per seat with a `Set` of allowed ids.
`GeminiChat.tsx:501–508` and again inline at `534–536` clears `googleSearch` /
`codeExecution` / `urlContext` its own way. Two of the three were added in v5.2.8.2.

The next illegal persisted pair gets fixed in Chat and missed in the other two.

### Fix
Add one export to `railFor.ts` beside `snapRail`:

```ts
/**
 * v5.2.8.3 — the same rule as `snapRail`, for surfaces that store their toggles
 * as a flat boolean map keyed by ToolId rather than as a ChatConfig. Roundtable
 * holds one per seat; the Gemini rail holds one per field name. Both hand-rolled
 * this and both would have drifted from `snapRail` on the next capability change.
 */
export function snapToolFlags(
  provider: ProviderKey,
  model: string,
  flags: Record<string, boolean>,
  /** Optional ToolId -> stored field name, for stores that renamed their keys.
   *  Gemini's `webSearch -> googleSearch` mapping is the only one today. */
  keyMap?: Partial<Record<ToolId, string>>,
): Record<string, boolean>;
```

**Do not rename any persisted field.** Gemini's `googleSearch` / `codeExecution` keys
are in users' localStorage; the `keyMap` argument exists precisely so they stay.

---

# PHASE 2 — Consumers

Each surface is taken in turn and checked against §10's grid before moving on.

## P2.1 — `Chat.tsx`
- Import `cancelApprovalsFor`; replace line 342:
  ```ts
  /* v5.2.8.3 — scoped. This was `cancelAllApprovals`, registered by all six chat
     mounts against one shared broker. `speaker` is fixed per mount (derived from
     apiBase), so this is still effectively mount-only. */
  useEffect(() => () => cancelApprovalsFor(speaker), [speaker]);
  ```
- No work-log change: Chat is single-stream and keeps the default cursor.

## P2.2 — `Compare.tsx`

**a. Honest tools on the two awaiting panes.** `Compare.tsx:704–710` (Claude) and
`743–747` (Kimi) are byte-for-byte the same shape: full `toolsForRequest` set and an
unguarded `onClientTool` → `runClientTool`. **This is 2 of 2, not 1 of 1** — the Kimi
pane is easy to miss because the explaining comment sits only above Claude's. The
xAI/GPT loop already refuses honestly (646–647); Gemini's pane has no `onFunctionCall`
and is clean.

Hoist the refusal to a module constant:
```ts
/** v5.2.8.3 — the answer every Compare pane gives to a tool it cannot get
 *  approval for. One string because the same sentence was needed in three places
 *  and existed in one. */
const NO_APPROVAL_HERE =
  'That tool needs your approval, which the Compare view cannot ask for. '
  + 'Use this provider\u2019s own tab to run it.';
```
Use it at 646–647, and on both awaiting panes:
```ts
clientTools: toolsForRequest(claudeChatModel, '/anthropic', {
  memory: true, writer: 'Claude', sandboxedOnly: true,
}) as never,
onClientTool: (name, args) => name === 'memory'
  ? runClientTool({ name, args, provider: 'anthropic', providerLabel: 'Claude',
                    model: claudeChatModel, run: onRunAppTool })
  : Promise.resolve(NO_APPROVAL_HERE),
```
Identically for Kimi with `'/kimi'`, `'Kimi'`, `kimiChatModel`, `provider: 'kimi'`.
The `name === 'memory'` guard is belt and braces: `sandboxedOnly` means it is never
offered, but a model can emit a name it was not given, and the guard turns that into
an answer rather than a hang.

**b. Replace the wrong comment** at `692–702`. It reasons about transport shape when
the deciding property is tool class:
```
/* ⚠️ v5.2.8.3 — WHAT DECIDES THIS IS THE TOOL, NOT THE TRANSPORT.
   v5.2.7.5 gave the awaiting transports (Anthropic, Kimi) the whole app-tool set
   on the reasoning that they can await a decision and carry on. They can.
   Nothing here could make one: ToolProposalCard was mounted inside ChatPage and
   filtered to its own provider. So `generate_image` from this pane raised a card
   on the hidden claude-chat page and stalled the turn with nothing on screen.
   Memory is exempt because it is sandboxed under rule 8b and auto-runs — the only
   tool that needs no card, which is why it is the only one offered here.
   P3 lifts this by giving Compare its own consent surface; until that lands this
   is the honest behaviour. */
```

**c. Per-stream cursors.** Give each of the four panes its own `openTurn(...)` handle
from P1.2 and report length on that handle. Delete the "four streams would race"
comment in `TurnBody.tsx:8` once true. **Acceptance: a Compare work-log row records a
non-zero `at_len`.**

**d. `snapRail` on stored flags.** Compare persists per-pane tool flags and does not
snap them on model change — `ToolsSection` was given `model=` in v5.2.8.2, which is
display honesty only. Call `snapToolFlags` on each pane's model change.

**e. Check the Compare tips copy** for any sentence claiming the awaiting panes have
full tools. Correct it.

## P2.3 — `RoundtableWorkspace.tsx`
- Replace the hand-rolled snap at `997–1007` with `snapToolFlags`.
- No client-tool path yet — that is P3.3. Until then the rail's honesty is already
  correct (it says "No hosted tools" where there are none) and must stay that way.

## P2.4 — `ProjectWorkspace.tsx` / `utils/projectChat.ts`
- No change in P2. Projects has no tool path at all (`grep` for `clientTools`,
  `onClientTool`, `tools:` in `projectChat.ts` returns nothing); it gains one in P3.4.

## P2.5 — Gemini rail (`GeminiChatConfigPanel`)
- Replace the inline clearing at `501–508` and `534–536` with `snapToolFlags(...,
  GEMINI_TOOL_KEY)`. **Do not touch the persisted field names.**

---

# PHASE 3 — The portable approval surface, and the tool paths it unlocks

This is the phase that turns "honest" into "capable". **Cut it first if the session
runs short** — P2 leaves every surface correct without it.

## P3.1 — Extract the approval surface

`ToolProposalCard` is mounted only inside `Chat.tsx` (1540, 1553). Extract the
*hosting* logic — subscribe to the broker, filter by key, render cards, settle — into
one component:

```tsx
// components/ApprovalHost.tsx  (v5.2.8.3)
// The card was already provider-neutral; what was not portable was the SUBSCRIBER.
// Three surfaces need to raise a card and none of them is a ChatPage, so the
// filter-and-render half moves here and Chat becomes one caller of four.
export function ApprovalHost({ scope, layout }: {
  /** Which provider/pane/seat's approvals this host answers. */
  scope: string;
  /** 'inline' for a transcript foot (Chat, Projects); 'compact' for a pane
   *  header (Compare, Roundtable) where a full card would break the grid. */
  layout: 'inline' | 'compact';
}): JSX.Element | null;
```

`Chat.tsx` keeps its existing card rendering **unchanged** in this build. Do not
refactor a working surface at the same time as building a new one — mount
`ApprovalHost` on the three new surfaces only, and fold Chat into it in a later build
once it has been exercised.

## P3.2 — Compare gets consent (the standing earmark)
- Mount `ApprovalHost` with `layout="compact"` in each of the four pane headers,
  scoped per pane.
- Drop `sandboxedOnly` from the Claude and Kimi panes; keep the `name === 'memory'`
  fast path.
- Give the xAI/GPT `runWithTools` loop the same treatment: it can now await a
  decision, so `NO_APPROVAL_HERE` becomes the fallback for an *unavailable* tool
  rather than for every tool.
- Raise `requestAttention(spaceOf('compare'), 'approval', …)` — Compare currently
  raises none, so a stall on a pane the user has scrolled past is invisible.

## P3.3 — Roundtable seats get app tools
`runSpeaker` already takes a `fileTools` / `onFileTool` pair (`RoundtableWorkspace.tsx:
~318–322`). **Follow that precedent exactly** rather than inventing a second shape:
add `clientTools` / `onClientTool`, route through `runClientTool`, mount
`ApprovalHost` scoped to the seat.

**Cross-provider check is mandatory here.** Roundtable seats span all five providers
and the two transports. A seat on an awaiting transport (Claude, Kimi, Gemini) awaits
the bridge; a seat on a reporting transport (xAI, GPT) needs the response-id
continuation machinery that lives in `Chat.tsx` and **does not exist in Roundtable**.
Two honest options, pick one and write down which:
1. **Awaiting transports only in this build**, with the reporting seats keeping
   `sandboxedOnly` and the rail saying so. Ships safely.
2. Lift the continuation machinery into a shared helper first. Larger, and it is
   really P4 work.

**Recommend option 1.** It is the same shape as Compare's existing split and it does
not put a second copy of the continuation loop in the tree.

## P3.4 — Projects gets a client-tool path
`utils/projectChat.ts` has no tool support. Add `clientTools` / `onClientTool` through
`runClientTool`, mount `ApprovalHost` at the transcript foot, and apply the same
awaiting-only restriction as P3.3.

**Memory follows automatically** on both surfaces, since it rides `runClientTool` —
which closes the two ❌ cells in the audit's memory row.

---

# PHASE 4 — The `App.tsx` seam

4,627 lines doing four jobs: composition root, sender factory, app-tool executor,
mount table. **Must come after P0–P3**, all of which edit its mounts.

Extract, moving code without rewriting it:

| New module | Moves out of `App.tsx` | Roughly |
|:--|:--|:--|
| `utils/senders.ts` | `makeOpenAiCompatSender` (1155), `geminiSender` (904–980), the Claude sender | ~400 lines |
| `utils/runAppTool.ts` | `runAppTool` and its image/archive plumbing | ~250 lines |

`geminiSender` closes over `geminiChatConfig` with `[geminiChatConfig]` in its
dependency array — **that closure is load-bearing** (see §7) and must survive the
move. Pass the config in explicitly rather than relying on module scope.

**Acceptance:** `tsc -b` clean, `vite build` succeeds, and every smoke test in §9
re-passes. This phase changes no behaviour; if any test changes result, revert it.

---

# PHASE 5 — Dead code

Deletions last so nothing has to re-anchor.

## P5.1 — `GeminiChatPage`
`App.tsx:47` imports `GeminiChatConfigPanel` and the config type only.
`GeminiChatPage` (91–483) is imported by nothing; `gemini-chat` (`App.tsx:3804`)
mounts the shared `ChatPage` with `apiBase="/gemini"` and `sendFn={geminiSender}`.
The dead half carries its own `runClientTool` (217), MCP panel and composer.

**Correction to the audit, recorded so nobody deletes the wrong half:** the
`toolsFor('gemini', config.model)` rail at line 622 is in the **live**
`GeminiChatConfigPanel` (which starts at 484), not the dead page. The dead half is
the composer and send loop above 483.

**Do it as a move, not a splice** — index-range splicing has destroyed unrelated code
in this project before:
1. Create `src/components/GeminiChatConfigPanel.tsx` with, copied verbatim:
   `GEMINI_TOOL_KEY` (21–26), `GeminiChatConfig` (28–90), `GeminiChatConfigPanel`
   (484–end), and the imports they need.
2. Point `App.tsx:47` at `'./components/GeminiChatConfigPanel'`.
3. Delete `src/pages/GeminiChat.tsx` **whole** — one operation, no ranges.
4. `npx tsc -b`. Any surviving reference is now a compile error, which is the test.

## P5.2 — `utils/imageCapabilities.ts` (B6)
Zero importers, confirmed across all 246 files. Two choices and the build must pick
one, not defer again: **wire it into the image rails** where the per-model blurb,
wait and price belong, or **delete it**. Deleting is the honest default — a registry
nothing reads is a registry that is already wrong.

## P5.3 — `src/lib/**` (B7)
Nothing under `src/` imports it. `src/lib/lib/**` is a byte-identical duplicate
(`diff -rq` clean). ~5,000 lines including three test files for code nothing runs.
Already excluded from `tsconfig.app.json`, so this costs nothing at build time — but
it is 5,000 lines every future grep returns. **Delete the whole `src/lib` tree** and
remove the now-pointless `"exclude": ["src/lib", …]` entry from `tsconfig.app.json`,
keeping the `preview-host-bridge.tsx` exclusion.

---

# PHASE 6 — Build configuration

## P6.1 — Lint gate (W4)
`eslint.config.mjs` exists and looks maintained; `eslint` and `@eslint/js` are not in
`devDependencies` and there is no `lint` script. A rule nobody runs is the "dead rule
with a comment" trap at toolchain level. Add both packages and:
```json
"lint": "eslint src"
```
Run it once and **report the count**. Do not fix lint findings in this build —
capture them for the next one. Turning on a linter and silently rewriting 200 call
sites is exactly the unrequested-rework failure.

## P6.2 — Chunking (B8)
Measured: one `index.js` at **3,965 kB raw / 1,618 kB gzip**. Two safe wins before
any route splitting:
- Fix the two `INEFFECTIVE_DYNAMIC_IMPORT` warnings — `utils/idb.ts` is dynamically
  imported by `ReferenceBuilder.tsx` but statically imported by six modules;
  `utils/stars.ts` likewise. Pick one style per module.
- Lazy-load the three heaviest **routes** that are not on the first paint path:
  `Releases.tsx` (2,604 lines), `Gallery.tsx` (2,209), `ComfySandbox`/`ComfyImage`.
  **Careful:** pages are keep-alive and the shell uses positional selectors
  (`.app-shell > *:nth-child(2)` / `:nth-child(4)`). A `Suspense` boundary must not
  add a shell child. Wrap **inside** the existing `KeepAlive`, never around it.

**Acceptance:** main chunk under 3,000 kB raw, and every §9 test re-passes.

## P6.3 — The ONNX asset — decision, not a patch
`dist/` is 29 MB, of which **23.5 MB is `ort-wasm-simd-threaded.asyncify.wasm`**,
pulled by `@huggingface/transformers`. Its only source-level use is
`src/utils/embeddings.ts:78`, behind a dynamic `await import(...)`, and its consumers
are `DiagnosticsPanel.tsx` (the local-vs-cloud embedding probe) and `smokeTest.ts`.

**Recommendation: keep it, and say so out loud in the handoff.** A local embedding
backend is directly on the local-first product principle, and it is already lazy —
nothing downloads it until Diagnostics asks. The cost is package size on disk, not
first paint. The correct actions are therefore small: confirm no eager import has
crept in (`grep -rn "@huggingface/transformers" src/` must stay at one hit), and note
in the handoff that the zip is large by design and why. If Ty would rather drop it,
that removes the dependency, `embeddings.ts`'s local branch and one Diagnostics
control — his call, offered once.

---

# PHASE 7 — Documentation and package

- **`Project_handoff_v5_2_8_3.txt`** — new. Skipped/unverified at the **top**, not a
  footnote. State that no live provider call was made during implementation and that
  §9 is the verification.
- **`LocAI_ARCHITECTURE.md`** — bump the version. Add:
  - Rule **8a** extension: an approval promise is cancelled at scope, and a surface
    that cannot render a card must not be offered a card-raising tool.
  - Trap: **"A CONTROL ENFORCED INSIDE ONE OF TWO CALLERS IS NOT ENFORCED"** — the
    ceiling, plus the dropped abort signal that made Stop inert for every
    continuation.
  - Trap: **"A REF NAMED FOR WHAT IS IN FLIGHT MUST BE CLEARED WHEN NOTHING IS"** —
    `batchRef`, and the observation that it was introduced by the fix for the
    opposite symptom one build earlier. When an edit keeps state alive longer, that
    same edit owns the question of what ends it.
  - **Correct the drifted numbers:** CSS is **6,290** lines, not 4,433; inline style
    objects are **2,404**, not 2,314. That file has corrected this figure once
    before and it has drifted again.
- **`LocAI_CONTRACTS.md`** — a chat page returns to a Send button at the end of every
  turn, tool-using or not; the ceiling holds across every hop; Stop stops the hop in
  flight on every path; `cancelAllApprovals` has no page-level caller; every surface
  that offers a tool also hosts a way to approve it.
- **`LocAI_CODEMAP.md`** — `cancelApprovalsFor`, `openTurn`/`TurnCursor`,
  `sandboxedOnly`, `snapToolFlags`, `components/ApprovalHost.tsx`,
  `components/GeminiChatConfigPanel.tsx`, `utils/senders.ts`, `utils/runAppTool.ts`;
  removals of `pages/GeminiChat.tsx`, `src/lib/**`, and `imageCapabilities.ts` if
  deleted.
- **`LocAI_HISTORY.md`** — append v5.2.8.3, including §7's ruled-out investigation so
  it is not re-run.
- **Package** `LocAI-studio_v5_2_8_3.zip`, nested folder named to match.

---

# 8. Ruled out — do not re-investigate

`geminiChatConfig` is passed as `config={geminiChatConfig as never}` and its tool
fields are named `googleSearch` / `codeExecution`, while `ChatPage` reads
`config.webSearch` / `config.codeInterpreter`. That is the exact shape of the v4.8.4
inert-toggle bug. **It is not one.** `geminiSender` (`App.tsx:904–980`) opens with
`const cfg = geminiChatConfig` and reads the real fields, with `[geminiChatConfig]`
correctly in its dependency array. The toggles work.

They work by accident of the custom sender, not by type. **That is W2 and it is not
in scope**, but record it in `CONTRACTS`: the next space that mounts `ChatPage` with a
differently-shaped config and the shared sender will hit the real version.

---

# 9. Smoke tests

Needs real keys. Numbered so results come back in the same numbering.

**P0 — pulse and composer**
1. GPT chat, Memory on, Tool rounds 4. *"Read your core memory file, then say 'test received'."* Expect the row, the sentence, then **the pulse stops and Send returns.** (Today: pulse forever, Send stays Stop — the 2 Sep screenshot.)
2. Immediately send a second message in the same conversation. Expect it to work. (Today: impossible.)
3. Repeat 1 on Grok, Kimi and Claude — reporting and awaiting routes reach the stale batch differently.
4. A turn using **no** tools: pulse dies as always. Confirms v5.2.8.2 §3 is not re-broken.
5. A turn that genuinely chains two tool rounds: pulse survives the gap, dies at the end.

**P0 — ceiling and Stop**
6. Any provider. Tool rounds **8**, ceiling **$0.05**, Memory on. *"Read your core memory file, then write three separate entries to it, then summarise."* Expect the stop message and a turn spend **near $0.05, not several times it.**
7. Ceiling **$0** (off): the full chain completes, no ceiling message.
8. Ceiling **$0.05**, press **Stop** during hop 2 (after the first tool row, while streaming). Expect it to stop, and the message to read *"Cancelled — the request was stopped from this app"*, **not** the ceiling text. (Today: Stop does nothing here.)
9. Let the ceiling trip, then send a **new** message. Expect a normal turn.
10. Repeat 6 on one awaiting (Claude/Kimi) and one reporting (GPT/Grok) provider.

**P2 — Compare, Roundtable, Gemini rail**
11. Compare, Claude pane: *"Generate an image of a red bicycle."* Expect a written refusal within one turn, **no card, no stall**, no chip bouncing on the Claude tab.
12. Same on the Kimi pane.
13. Compare, any pane: *"Write one line to your core memory."* Expect it to work.
14. After 11 and 12, open the Claude and Kimi tabs. Expect **no orphaned cards**.
15. Compare: run a four-pane turn, open the work log, confirm a row records a **non-zero `at_len`**.
16. Compare and Roundtable: switch a seat/pane to a model that cannot host web search with it enabled. Expect the toggle to clear itself.
17. Gemini rail: switch from a 3.x to a 2.x model with Google Search on. Expect it to clear, and the persisted field names to survive a reload.

**P2 — scoped cancellation**
18. Claude tab: leave a card waiting. Go to GPT, leave a second card waiting. Return and run the Claude card. Expect the GPT card to still be there.
19. Topbar: a card waiting on another tab bounces that space's chip; clearing it clears the chip.

**P3 — if built**
20. Compare, Claude pane: *"Generate an image of a red bicycle."* Now expect a **card in the pane header**, runnable without leaving Compare.
21. Roundtable, an awaiting-transport seat: ask for a memory write and for an image. Memory runs; the image raises a card on that seat.
22. Roundtable, a reporting-transport seat (GPT/Grok): expect the honest refusal, and the rail to say so.
23. Projects: ask for a memory write. Expect a work-log row and the file updated.

**P4/P5/P6 — regression only, no behaviour should change**
24. Re-run 1, 6, 11, 13 after the `App.tsx` split.
25. Gemini tab: rail renders, models populate, toggles appear for 3.x and hide for 2.x, a grounded reply works.
26. Roundtable two-seat round; Projects message with a file attached; one image generation filed to the Gallery.
27. `npm run build` succeeds; main chunk under 3,000 kB raw; `npm run lint` runs and its count is recorded.

---

# 10. The provider × capability grid — walk this at the end of every phase

Ty's stated burn point is a capability that lands on one provider and not its
counterparts. **Do not mark a phase done without filling this in and writing the
result as "N of N".**

| Capability | xAI | GPT | Gemini | Kimi | Claude | Compare | Roundtable | Projects |
|:--|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Turn ends cleanly (pulse dies, Send returns) | | | | | | | | |
| Dollar ceiling holds on every hop | | | | | | | | |
| Stop aborts the hop in flight | | | | | | | | |
| Only offered tools it can get approval for | | | | | | | | |
| Approval reachable from the surface that raised it | | | | | | | | |
| Approvals cancelled at the right scope | | | | | | | | |
| Memory works | | | | | | | | |
| Illegal model/setting pairs snap | | | | | | | | |
| Work-log rows record a real `at_len` | | | | | | | | |
| Attention raised when the turn is blocked | | | | | | | | |

**Known and accepted asymmetries** — write these into the handoff rather than leaving
them blank, so the next reader knows they were decided and not missed:
- Reporting-transport seats in Roundtable/Projects stay sandboxed-only in this build
  (P3.3 option 1). The continuation machinery lives in `Chat.tsx` and does not get a
  second copy.
- Gemini's Compare pane has no function-calling path at all and is not gaining one
  here.
- `Chat.tsx` keeps its own card rendering rather than adopting `ApprovalHost` in this
  build; it is folded in once the new host has been exercised.

---

# 11. Not in this build

- **Tiered memory** — scoped stores for Projects/Roundtable/Hub with a "read Core"
  toggle. Next build, and it wants a chat page that reliably ends its turns, which is
  P0.
- **The Hub itself.** After tiered memory. P1.2's cursors, P1.1's scoped cancel, P3's
  portable approval host and P4's seam are the four things it was blocked on, and all
  four land here.
- **W2** — the `ChatPage` config contract and the 145 `as never` casts. Documented in
  `CONTRACTS` this build; fixed in its own.
- **Lint findings.** The gate goes in, the count is recorded, the fixes wait.
