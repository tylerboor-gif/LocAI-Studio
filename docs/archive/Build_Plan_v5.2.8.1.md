# Build plan — LocAI Studio v5.2.8.1

**Status:** plan only. Not building this turn.

**Base:** v5.2.8 source zip + 2 Sep 2026 screenshots (GPT, Claude, Kimi, Grok chat; Account memory panel) + `artifacts/Research.md` (3 Sep 2026).

**Who this is for:** the next agent that actually writes the patch. Read this whole file before touching code. Read `Research.md` §6–§8 before touching prices, tool wires, or the proxy.

**Declared scope.** Everything below is in. Do not silently drop a numbered item. If a gate fails, stop and report; do not “save the version number” with half the list.

**Out of scope unless Ty expands it:** Veo, computer-use, Anthropic browser/computer toolsets, proxy keep-alive experiments, a UI redesign.

---

## 0. What the screenshots actually proved

Lead with the answer, then the mechanism.

**The 502s were transient proxy drops, not a timeout you can fix by raising 600s.** Claude 502 at 1:16 and 1:18, then a clean Fable 5.1 tool turn at 1:49. GPT Responses 502 at 1:19, then two successful Terra turns at 1:42. Same afternoon, same keys. Vite already uses `timeout` / `proxyTimeout` of **600_000 ms**. A socket hang-up does not wait for that clock; it dies immediately and the proxy reports 502. Raising the window will not change that. The Gemini path already retries **once** on hang-up / 429 / 500 / 503. GPT Responses and Claude Messages do not. That is the class.

**GPT did not write memory.** The third GPT bubble says “Done — I added test entries to both the Core Memory and Shared Memory.” The work log for that turn shows only “Tools sent…” and “Holding — the reply is still asking for tools.” There is no `Read` / `Edited` / `Ran memory` row. `Core_Memories_GPT.md` on Account is **started by Grok, last written by Grok**, with Grok-signed lines at 15:09 and 17:43. Shared memory is last by Gemini, started by Claude. A model sentence is not evidence. The store is.

**Grok, Claude, and Kimi did write.** Grok: Read + Edited both files, paths visible. Claude: Listed / Read / Edited `Core_Memories_Claude.md` plus `add_note`. Kimi: Read + Edited `Core_Memories_Kimi.md` and `Shared_Memories.md`. So the store and the Claude/Kimi/Grok transports work. GPT’s reporting-route continuation is the broken instance of a class.

**Interleave is implemented in one file and only works when `at_len` moves.** Claude and Kimi look right because their transports run tools *between* text chunks and `setActiveLen` tracks the growing reply. Grok and GPT dump every work-log row at `at_len = 0`, then print the whole answer underneath — tools first, prose last, “Save to Gallery” wedged in between. Compare / Projects / Roundtable call `TurnActivity` **without** the offset split at all. Code tabs that mount `ChatPage` inherit Chat’s logic; the other surfaces do not.

**Kimi’s footer says “GPT can make mistakes.”** `Chat.tsx` line ~1752: `providerLabel ?? (isGpt ? 'GPT' : 'Grok')` and `isGpt = !!apiBase`. Kimi’s mount in `App.tsx` still does **not** pass `providerLabel` (the 5.2.8 handoff already named this). `/kimi` is an apiBase, so `isGpt` is true. One fallback, two lies.

**Grok’s usage chip on that memory turn is `0 in · 0 out · $0.00000`.** The footer still guessed ~124 tokens. Responses usage was not applied. `calculateChatCost` also has no `grok-4.6` row.

**Claude’s $0.18466 is internally consistent and still not trustworthy against the console.** 15,356 in × $10 + 622 out × $50 = $0.18466 on Fable 5.1. The arithmetic matches the table. What the table does not include: cache write/read, the Fable 5.1 0.025× cache-hit rate, or a breakdown of thinking tokens. Four tool rounds re-send the transcript each time, so input is real — but `claudeCost()` only sees `input_tokens` + `output_tokens`. If the Anthropic console is higher, missing cache/thinking fields are the first suspect. If it is lower, we may be summing rounds the console groups differently. Either way the chip is presenting a confident number.

---

## 1. Standing rules for this patch

- Fix the class, not the instance. Grep `src/` for the pattern. Report “N of M”.
- Read the working implementation first (Claude/Kimi activity + Gemini retry). Do not invent a third variant.
- No proxy rewrite on a theory. 5.2.8 rolled one back for this reason.
- Model IDs still come from the live catalogue. Price tables may be updated to official list rates from `Research.md`; label estimates as estimates.
- Writer / display name / space id stay one registry: `utils/providerNames.ts`. No new table.
- Tool rows stay out of `message.content` (C4.4). Interleave by rendering, not by concatenating markdown into the transcript.
- Do not offer a vendor capability LocAI does not build a request for.

---

## 2. Workstreams

Named so a mid-build handoff can say “I finished W2, W3 is open.”

| ID | Workstream | Surfaces |
|---|---|---|
| W1 | Transient 502 / hang-up | `api.ts` Responses + completions, `anthropic.ts`, optionally `kimi.ts`. **Not** `vite.config.ts` unless a repro on a healthy network demands it. |
| W2 | Activity interleave, every chat-like surface | `Chat.tsx`, `ProjectWorkspace.tsx`, `RoundtableWorkspace.tsx`, `Compare.tsx`, Gemini chat (already ChatPage). |
| W3 | GPT memory actually writes | Reporting-route tool loop in `Chat.tsx` + `runAppTool` attribution in `App.tsx` + `toolBridge.ts`. |
| W4 | Identity and labels | Every `ChatPage` mount, footer, `isGpt`, `providerLabel="xAI"` vs display “Grok”. |
| W5 | Spend / tokens / prices globally | Price tables, usage parsers, chips, composer estimate, session totals. |
| W6 | Kimi Responses transport | `api.ts` resolver + `kimi.ts` + smoke. Feature, gated. |
| W7 | Research-driven catalogue hygiene | Prices and fallback copy only. No new spaces. |
| W8 | Docs + smoke + zip | Handoff, Research pointer, version 5.2.8.1. |

Suggested order: W4 is small and prevents mis-reading W3. Then W3, W2, W1, W5, W6, W7, W8. W1 can go first if Ty is still eating 502s while testing the rest.

---

## 3. Bugs

### B1 — GPT / Claude 502 on a request that later succeeds

**Symptom.** Exact UI copy from the shots: `OpenAI rejected the Responses request (502)` and `Claude 502`. Later turns on the same models worked.

**Not the fix.** Do not raise the 600s proxy timeout. Do not reintroduce the 5.2.7.6 keep-alive agent without a healthy-network repro.

**Root cause class.** Vite `http-proxy` turning an upstream hang-up into 502. Gemini already documents this in `gemini.ts` (~one retry on hang-up / 429 / 500 / 503; 400 never retries).

**Fix.**

1. Extract Gemini’s retry helper (or a shared `retryTransientGateway` next to it) and use it on:
   - `sendChatViaResponses` fetch
   - `sendChatMessage` chat/completions fetch
   - `sendClaudeMessage` per-round `/v1/messages` fetch
2. Retry **once**, only on 502 / 504 / network throw / `hang up` / `ECONNRESET` / `ETIMEDOUT`. Never on 400/401/403.
3. Honest error copy on all three paths (today only completions tells the truth):

   > The local dev proxy could not reach {OpenAI|Claude|…} (502). This is usually a dropped connection, not a refusal. Retrying once…

   If the retry also dies, keep that sentence. Do not say the vendor “rejected” a 502.

**Grep before claiming done.** `rejected the Responses request`, `Claude ${res.status}`, `rejected the request (${res.status})` — fix every path that can print 502.

**Verify.** Cannot be fully verified in this sandbox. Smoke: force a dummy 502 in a unit-less manual test; confirm one retry log line; confirm a 400 is not retried.

### B2 — Tool / text interleave is wrong on Grok, GPT, Gemini; right on Claude, Kimi

**Symptom.** Good (Kimi, Claude): action row, break, assistant sentence, break, next action. Bad (Grok, GPT): a stack of “Tools sent / Holding / Read / Edited” then the entire answer. “Save to Gallery” sits in the stack. Gemini was reported the same class; no Gemini chat shot this turn, treat as same `ChatPage` path.

**Mechanism.**

- `TurnActivity` + `activityOffsets` + `setActiveLen` only exist as a *split* in `Chat.tsx`.
- `setActiveLen` is only called from `Chat.tsx` (2 sites). Compare / Projects / Roundtable set the turn id and never the length.
- Those three surfaces render `<TurnActivity turn={…} />` with no `from`/`to`, so every row for the turn dumps in one block.
- Even on ChatPage, the Responses reporting route (xAI + GPT) finishes a tool-only round at `at_len = 0`, then streams prose. Every row is therefore `at_len = 0`, `from={0} to={1}` draws them all above the text, and `cuts` is empty.
- Debug rows (`Tools sent with this request — transport: /v1/responses…`) are `kind: 'hosted'` and ride the same list as real Read/Edited rows. Claude’s “Round N — memory” is the shape that should win.

**Fix the class.**

1. **One interleave renderer.** Promote the Chat.tsx split (offsets + pieces + `TurnActivity` slices) into something `ProjectWorkspace`, `RoundtableWorkspace`, and Compare panes call. Passing only `turn` must still interleave when offsets exist; passing nothing must not regress the rail.
2. **`setActiveLen` on every streaming surface.** Projects / Roundtable / Compare must update length as tokens arrive, same as Chat. Report call sites: Chat 2, others 0 today.
3. **Do not rely on at_len alone for tool-then-text turns.** When a burst of rows share `at_len = 0` and text follows, keep them above the first sentence (that *is* the order they happened). When a later continuation appends more rows after some text, those rows must land after that text. The v5.2.8 one-bubble continuation is what makes GPT’s second-round tools need a non-zero offset.
4. **Move “Save to Gallery”** below the interleaved body, or next to the usage line. It is not an activity row and must not split tools from prose.
5. **Filter transcript activity.** `kind: 'hosted'` debug (“Tools sent with this request — transport:…”) belongs in the rail Work log, not in the bubble. Real operations stay: memory view/edit, add_note, generate_image, hosted web/code with a result. If a hosted row has no path and no result, it is telemetry.

**Working reference.** Kimi’s second bubble in the 1:11 shot is the target rhythm. Copy that, do not restyle around Grok’s stack.

**Verify.** Same prompt on all five chats: “write a core memory and a shared memory.” Claude/Kimi stay as they are. Grok/GPT/Gemini must show Read/Edited rows *adjacent to the sentence they belong to*, or if the model is silent until the end, all action rows then a break then the answer — never “Save to Gallery” in the middle, never the empty-reply notice glued to the answer.

### B3 — GPT claims a memory write that did not happen

**Symptom.** Prose claims both files updated. Account panel: `Core_Memories_GPT.md` last/started by Grok; no GPT signature; Shared last by Gemini.

**Mechanism (ranked).**

1. **Tool calls were offered, not executed.** Work log has “function:memory” on the *sent tools* line (the offer list) and “Holding”, but no `Ran memory` / `Edited /memories/…`. The model then wrote a sentence. That is narration.
2. **One-bubble placeholder + continuation.** First Responses round was tool-only. `onDone` wrote `_[The model ended this turn without a written reply…]_`. Continuation streamed `_Done — I added…` onto the same `content`. Screenshot is literally those two strings concatenated. Even if a later round had run memory, the user cannot tell from the bubble.
3. **Attribution still uses `activeSpace`.** `App.tsx` `runAppTool` `case 'memory'` stamps `spaceWriter(activeSpace)` and the comment says that is fine because “this route is only reached from a proposal card in the space they are looking at.” That is false: memory auto-runs from `onToolCall` with no card, and every ChatPage is keep-alive. A GPT write that fires while the topbar is on xAI becomes “Grok” on `Core_Memories_GPT.md`. That is the same class the 5.2.8 handoff thought it closed.
4. **Two execution paths.** Reporting route → `runAppTool` → `activeSpace`. Awaiting route → `toolBridge` → `providerName(provider)`. They can disagree. They must not.

**Fix.**

1. Stop writing the empty-reply placeholder until the *turn* (all rounds) is finished and still has no text. If a continuation later produces text, the placeholder must never have been committed. Grep the placeholder string; it is one site today, do not add a second.
2. Stamp memory `by` from the **calling mount’s writer** (`WRITER_NAME[speaker]` / `providerName(provider)`), never from `activeSpace`. Thread `by` into `runAppTool` or stop using `runAppTool` for memory and always go through `toolBridge`. Count: `activeSpace` in `runAppTool` memory = 1 site; image routing in the same function also uses `activeSpace` — fix memory this build; mention image routing as earmark if it is the same class.
3. After a GPT memory turn, the work log **must** contain a row with the path. If the model only talked, the bubble must not be allowed to imply a write. Do not police model prose; police the absence of a row.
4. Smoke: GPT “write a core memory and a shared memory” → `Core_Memories_GPT.md` last by **GPT**, Shared gains a GPT-signed line, work log shows both paths. Repeat with the xAI tab focused after kicking the turn off from GPT (keep-alive) if practical; provenance must stay GPT.

**Do not** “fix” `Core_Memories_GPT.md` by migrating Grok’s old lines. Leave history. New writes must be correct.

### B4 — `isGpt = !!apiBase` and missing `providerLabel` on Kimi

**Symptom.** `kimi-k3 · GPT can make mistakes`. Handoff 5.2.8 already said Kimi’s mount omitted `providerLabel` for memory; they patched `onRunAppTool` and left the footer.

**Fix the class.**

1. Every `ChatPage` mount passes `providerLabel` using `providerName(...)`: Grok, GPT, Gemini, Kimi, Claude. Grep `<ChatPage` — Kimi chat is the known miss; check Kimi Projects / Code if those mounts exist.
2. Kill `isGpt = !!apiBase`. Speaker already exists (`SPEAKER_BY_BASE`). Footer, attach-image title, and any other `isGpt` branch read `speaker` / `providerName`. Report count of `isGpt` and `!!apiBase` used as identity.
3. xAI mounts pass `providerLabel="xAI"`. Display name is Grok. Change those props to `providerName('xai')` → `Grok`, or stop passing the string and let speaker win. The user should never see “xAI can make mistakes” or Grok writes attributed to xAI.

### B5 — Claude spend chip vs Anthropic console

**Symptom.** User: chip does not match the account. Shot: 15,356 in / 622 out / $0.18466 on `claude-fable-5-1`.

**What we know.** `$0.18466` is exactly list $10/$50 on those two counts. So the chip is not using a random rate. It is incomplete.

**Fix.**

1. Parse the full `usage` object on `message_start` / `message_delta`: `input_tokens`, `output_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens` (and any thinking split Anthropic adds). Accumulate per round the same way input already is.
2. Price from `CLAUDE_PRICING` plus cache multipliers. Fable 5.1 cache **hit = 0.025×**, not the global 0.1. Write that as a per-id exception, not a silent formula.
3. If any usage field the console bills is absent from the stream, the chip says **estimated**, never a bare `$0.18466`.
4. Confirm Opus 4.5–4.8 rows: official page is $5/$25; v5.2.8 table still has several 4.x Opus at $15/$75 (`Research.md` A3). Correct to official list and note “was the 4.0/4.1 retired tier.”

**Verify.** One Fable 5.1 tool-using turn. Write down console input/output/cache vs the chip. They will not match to the cent until cache is modelled; they must be within a story we can tell.

### B6 — Grok usage `0 in · 0 out · $0.00` on a turn that did work

**Mechanism.** `sendChatViaResponses` only copies `response.usage` from certain SSE events. A client-tool-heavy xAI turn can complete without that event being applied, and `calculateChatCost` has no `grok-4.6` key (falls through to $1.25/$2.50 anyway).

**Fix.**

1. Read usage from every Responses event that carries it (`response.completed`, `response.done`, and the incremental payload already partially handled). If still zero at `onDone`, say “usage not returned” rather than $0.00.
2. Add `grok-4.6` at $2/$6 (and the 200k long-context tier if you touch that helper). Grep `grok-4.5` / `calculateChatCost` / `XAI_` price maps — all of them.
3. Composer footer that independently tokenizes with `gpt-tokenizer` can stay as a draft estimate; the bubble under the reply must use provider usage when present.

### B7 — Price and estimate tables stale vs 2 Sep 2026 official lists

From `Research.md`. Update tables; do not invent IDs.

| Table | Change |
|---|---|
| `OPENAI_CHAT_PRICING` + fallback sublabels | Sol **$4 / $20** (promo through ≥21 Nov 2026 — label the promo), Terra **$2 / $12**, Luna **$0.20 / $1.20** |
| xAI chat cost helper | `grok-4.6` $2/$6; cached input if the usage object exposes it |
| `CLAUDE_PRICING` | Opus 4.5–4.8 $5/$25 if that is what the official page still lists; Fable 5.1 cache-hit 0.025× |
| `FALLBACK_CLAUDE_CHAT` | Fable context **1M**, not 200k |
| Gemini curator / fallback | Accept `gemini-3.8-flash` when live list has it; intro $0.75/$3.75 until 31 Dec 2026 |
| `costs.ts` TTS | Official Voice 2.0 is $0.08/min + $0.004 text; $15/1M chars TTS on the current xAI pricing page. Reconcile the $4.20/1M-char comment with `Research.md` before touching; do not “fix” from memory. |

Every chip that uses these tables: composer footer, bubble usage, session spend, Compare, Account. Grep `OPENAI_CHAT_PRICING`, `CLAUDE_PRICING`, `KIMI_PRICING`, `calculateChatCost`, `costPer1M`.

Kimi $3/$15 is already right. Keep the “different tokenizer” footnote.

### B8 — Identity / disclaimer copy on Kimi (related B4)

Footer also says `kimi-k3 · GPT can make mistakes`. Same site as B4. After B4 the line must read `kimi-k3 · Kimi can make mistakes`. Roundtable already has per-seat copy; do not fork a fifth version — read `SPEAKER_META` / `providerName`.

---

## 4. Features

### F1 — Kimi on the Responses API (requested for this build)

**Why.** Official docs (2 Sep 2026) list `/v1/responses` on `https://api.moonshot.ai/v1`. v5.2.8 hard-codes `dialectHasResponses = !isKimiBase` and drops `reasoning_effort` so function tools can ride chat/completions. That is the row in Kimi’s shot: “reasoning effort dropped for this turn so function tools could be sent (this dialect cannot carry both).”

**What it buys.** Effort and client tools on one request. Same dialect GPT already uses. Less special-casing.

**What it does not buy.** Official web-search is still “not for production.” Do not turn the Kimi web-search toggle back on as part of F1.

**Plan.**

1. Teach the resolver that Kimi **may** use Responses when the request needs hosted-or-client tools plus effort.
2. Keep chat/completions as the fallback if Responses 404s / 400s on this key. First live call is the authority, not the docs page.
3. Map Kimi effort vocabulary on Responses the same way completions already does: `low | high | max` only. No `medium`, no `none` on K3.
4. Do not send temperature on K3 (already locked to 1).
5. Memory / app tools stay client-side function tools. Do not invent Formula URIs this build.
6. Activity interleave must keep working on whichever transport wins (W2).

**Gate.** A K3 turn with memory on and effort High: work log does **not** say effort was dropped; both files write; effort is present on the wire (log the body field in an existing debug row, not a new UI).

**If Responses is a paper tiger** (400 on every call): leave completions in place, keep the drop-effort notice, write that result in the handoff. Do not ship a broken default.

### F2 — Honest 502 / usage empty states

Covered under B1 and B6. Called out as a feature only so the UI copy is treated as product, not a debug string.

---

## 5. Research items folded in (from last turn, not dropped)

| ID | Item | This build? |
|---|---|---|
| A1 | OpenAI Sol/Terra/Luna prices | Yes — B7 |
| A2 | xAI `calculateChatCost` + grok-4.6 | Yes — B6/B7 |
| A3 | Claude Opus 4.x $15/$75 vs $5/$25 | Yes — B5/B7 |
| A4 | Fable 5.1 cache-hit 0.025× | Yes — B5 |
| A5 | Fable fallback context 1M | Yes — B7 |
| A6 | Gemini 3.8 Flash if live | Yes — curator only |
| A7 | Retired xAI slugs in fallbacks | Yes if a fallback still names `grok-code-fast-1` as current |
| A8 | K2.5 / v1 sunset | No — live catalogue, don’t hard-delete |
| A9 | Kimi Responses | Yes — F1 |
| A10 | computer_use / Veo / Maps | No — earmark |
| A11 | xAI collections search | No — earmark |
| A12 | Anthropic dated tool suffixes | No unless a 400 names them |
| A13 | Shared 502 wording + one retry | Yes — B1 |
| A14 | Origin strip on `/openai` | No unless GPT 502s **alone** after B1 |
| A15 | Point `toolCapabilities.ts` at `Research.md` | Yes — one comment line |

---

## 6. Gates (must pass before the zip is called 5.2.8.1)

G1. **Identity.** Kimi footer says Kimi. xAI footer says Grok. GPT footer says GPT. Grep `isGpt` used as identity = 0.

G2. **GPT memory is real.** After “write a core memory and a shared memory” on Terra: work log has Edited paths; `Core_Memories_GPT.md` last-by is GPT; Shared has a GPT-signed line. The empty-reply placeholder does not appear glued to a real sentence.

G3. **Interleave class.** Chat + Code (ChatPage) + at least one of Projects / Roundtable show action → break → prose on a multi-step memory turn for Claude and Kimi (regression) and no longer dump “Save to Gallery” in the middle of Grok/GPT rows. Compare can keep a simpler dump **only if** the handoff says so — default is to use the shared renderer.

G4. **502 copy.** A forced 502 on GPT Responses and Claude Messages reads as a local proxy failure and retries once. A 400 still shows the vendor message and does not retry.

G5. **Spend honesty.** Fable chip either includes cache fields or is labelled estimated. Grok no longer prints $0.00 when usage is missing; it says usage was not returned. OpenAI composer prices use the new list rates.

G6. **Kimi Responses.** Either effort+tools coexist on `/kimi/v1/responses` with a passing memory turn, or the handoff records that Responses was tried and rejected, completions unchanged.

G7. **No blast-radius surprise.** xAI Imagine, Forge, unComfy, Gallery, archive spine untouched unless a grep for a price/identity helper forced a one-line table edit. Say so in the handoff.

G8. **Grep report** in the handoff for every class fix: pattern, count found, count changed.

---

## 7. Smoke tests (run in this order)

Plain language. Ty can do these; the agent should do the same after the build.

1. **Cold start.** Unpack, `npm i`, restart the dev server so proxies register. Account → Test on every key. Models lists must not 502; if they do, stop — that is the tunnel, not this patch.
2. **Identity glance.** Open each chat tab, look at the composer footer before sending anything.
3. **Control prompt, all five chats, tools off.** “Reply with the single word pong.” Confirms the 502 retry is not eating healthy short calls.
4. **Memory prompt, all five, memory on, hosted web/code/image off.** “Write one line to your core memory and one line to shared memory, then stop.”
   - Expect work-log paths, not just prose.
   - Open Account. Each core file last-by matches that tab. Shared has five signatures over time, not one model overwriting others.
5. **GPT specifically.** If the first turn 502s, the retry should either land or explain the proxy. Second turn must still write. Look for the glued placeholder string — it must not appear next to real text.
6. **Claude Fable 5.1.** Same memory prompt. Note chip vs Anthropic console. Screenshot both for the handoff.
7. **Grok 4.6.** Same memory prompt. Bubble usage is not $0.00 if the API sent usage; if it sent none, the label says so.
8. **Kimi effort High + memory.** Work log must not say effort was dropped if F1 shipped. If F1 deferred, the current drop notice is acceptable.
9. **Projects + Roundtable.** One short tool turn each. Activity rows visible, not only in Chat.
10. **Regression.** One xAI t2i, one GPT image if the key allows, Gallery still files under the space that asked.

Do not run the memory self-test button as a substitute for (4). That button does not go through GPT Responses.

---

## 8. Files the builder should open first

| File | Why |
|---|---|
| `src/pages/Chat.tsx` | Footer, `isGpt`, interleave, empty-reply placeholder, reporting-route loop |
| `src/App.tsx` | ChatPage mounts (Kimi `providerLabel`), `runAppTool` memory `activeSpace` |
| `src/utils/api.ts` | Responses usage, 502 copy, Kimi Responses resolver |
| `src/utils/anthropic.ts` | Usage fields, 502, `claudeCost` |
| `src/utils/gemini.ts` | Copy the retry; do not rewrite it |
| `src/utils/toolBridge.ts` | Awaiting-route `by` |
| `src/utils/memoryTool.ts` | Paths, provenance |
| `src/utils/providerNames.ts` | Only display-name table |
| `src/utils/openai.ts` / `kimi.ts` / `costs.ts` | Price tables |
| `src/components/WorkLogPanel.tsx` | Shared interleave |
| `src/components/ProjectWorkspace.tsx` / `RoundtableWorkspace.tsx` / `pages/Compare.tsx` | `setActiveLen` + shared renderer |
| `vite.config.ts` | Read only unless G4 produces a healthy-network repro |

---

## 9. Earmarks (not this zip)

- OpenAI `computer_use`; Anthropic computer / browser / text-editor toolsets.
- Gemini Maps grounding, Veo in the Gemini space, Deep Research / Antigravity agents.
- xAI collections / attachment search; Voice API space.
- Origin/Referer strip on `/openai` (only if GPT 502s alone after B1).
- Proxy keep-alive revisit.
- Merging historical Grok lines out of `Core_Memories_GPT.md`.
- Teaching the composer estimator a real Anthropic/Moonshot tokenizer.

---

## 10. Confidence and what this plan did not check

**Checked:** v5.2.8 source for the strings and control flow in the shots; `Research.md` prices and endpoint matrix; work-log / memory / ChatPage mount sites; usage parsers at the function level.

**Not checked:** a live 502 in this environment; Anthropic console vs the $0.18466 chip; whether Gemini chat (as ChatPage) currently sets `at_len` the same way — assumed yes because it is the same component; Roundtable/Projects pixel output; whether Moonshot `/v1/responses` accepts K3 function tools on this account.

**Assumption:** Ty’s “Gemini interleaved tools look wrong” is the same `ChatPage` + `at_len = 0` class. If Gemini uses a different sender that never calls `setActiveLen`, that is one more call site inside W2, not a new workstream.

---

## 11. Version and packaging

- Version **5.2.8.1** in `package.json`, topbar, zip name, inner folder name.
- Handoff `docs/Project_handoff_v5.2.8.1.txt` with G1–G8 results and the grep counts.
- Point `toolCapabilities.ts` header at `Research.md` instead of only the 15 Aug archive.
- Do not rewrite `Research.md` except to note “audit items A1–A7, A9, A13, A15 addressed in 5.2.8.1” if that is true at ship time.
