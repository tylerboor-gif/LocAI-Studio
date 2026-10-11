# Build plan — LocAI Studio v5.2.8.2

**Status:** built as v5.2.8.2 on 3 Sep 2026. See `docs/Project_handoff_v5.2.8.2.txt`.

**Base:** v5.2.8.1 as running on 3 Sep 2026, plus the rails and chats Ty just photographed (xAI, GPT, Gemini, Kimi, Claude).

**Who this is for:** the next agent. Read this whole file. Then `docs/Research.md` for anything that goes on the wire. Then the rails Ty attached — they are the source of truth for what the UI currently offers.

**Tone of the work:** one helper, every interactive surface. Chat, Code, Projects, Roundtable. All five spaces. Not the Generate tabs (Text → Image, video, Forge, unComfy).

If a gate fails, stop and say so. Do not ship a half-version.

---

## What “done” looks like (plain language)

1. You pick a model. The right-hand rail only offers knobs that model will actually accept. Illegal pairs cannot be clicked.
2. GPT can write memory in two hops without a red error. The “Add to tab note” card goes away after it runs.
3. If a tab is waiting on you and you are looking at another space, that space’s name in the top bar bounces and ripples until you open it.
4. While a reply is still in flight — including while tools are running — the provider’s icon pulses under that bubble. You can tell it is still working.
5. Tool rows stay interleaved the way they are now (that part landed). “Holding…” does not appear in the bubble.
6. Codex is a **model you pick**, not a new tool. We do not invent a Codex tool.

---

## What Ty’s new shots proved

**Grok (4.6) is the control.** Memory read + write + sticky note all fired, interleaved correctly, stamped Grok. Hosted tools were **off**, so “server-side” in the reply meant this app’s tools, not xAI’s code interpreter. Rail incorrectly says “This model does not expose a reasoning-effort control.” Research.md: Grok 4.6 takes low / medium / high / extra (xhigh). Usage chip: “usage not returned” — honest, keep that wording.

**GPT is still broken on the second hop.** First hop can run memory / add_note. Every “write to core memory” then dies with `Could not continue after the action: …reasoning_effort… moved to reasoning.effort`. One later retry hit Completions instead: “Function tools with reasoning_effort are not supported … use /v1/responses or set reasoning_effort to none.” Same class, two doors. Effort in the rail was **Off**; the continuation still sent Medium from the first mount. The Add-to-tab-note card stayed on screen after “Done”. “Holding — the reply is still asking for tools” sat in the bubble. MCP listing (GitHub wiki tools) was a **plain-text answer**, not a tool row — the Deep Wiki / Context7 / Semgrep switches were off.

**Gemini is the other control.** Listed `/memories`, then wrote core + shared in one turn, interleaved, with copy/download blocks. Hosted Google Search / code / URL were off. Flash Latest. Notes about 2.x vs 3.x and “no remote MCP” match the rail.

**Kimi’s rail disagrees with itself.** Header: “Kimi K3 thinks on every turn; there is no effort setting.” Notes below: “Effort on K3 is low / high / max.” Temperature shows **0.7** while the line under the slider says it only accepts the default (1). Web search toggle **is showing** (vendor: not for production). “This app’s tools” still lists Generate image — Kimi has no image API. Responses-API how-to notes are present and should stay.

**Claude Sonnet 5 rail is the closest to honest.** Thinking effort + Extended thinking as two controls. Temperature locked at 1 with the reason. Computer use and Browser use are on the list (off). Tool rounds sat at 13. Generate image is still listed under this app’s tools — Claude has no image API.

---

## Standing rules

- Fix the class, not one chat tab. Grep `src/` and report N of M.
- Interactive surfaces only: Chat, Code, Projects, Roundtable. Per space, then per model.
- Model IDs still come from the live catalogue. `docs/Research.md` is the wire/price authority.
- Do not invent a Codex tool. `gpt-5.3-codex` is already a model in the GPT picker.
- Do not restyle the UI. Behaviour and honesty only.
- First request and continuation must send the same legal body.

---

## The work (eight jobs)

### Job 1 — GPT must survive a tool then a second hop

**Wrong now.** Hop 1 can work. Hop 2 sends the old field name `reasoning_effort` on Responses, or falls through to Completions with tools + effort and 400s the other way. Continuation reads the config from **first page load** (Medium), not what the rail says now (Off).

**Do this.**
- Responses body is always `{ reasoning: { effort } }`. Completions keeps the flat `reasoning_effort` name. Never mix.
- If the turn started on Responses, the continuation stays on Responses (`previous_response_id`). No hop over to Completions mid-turn.
- `continueAfterBatch` / `runProposal` take the **current** config as arguments. Empty `useCallback(..., [])` that sends a request is the class — grep every Chat / Code / Projects / Roundtable continuation.
- Effort Off means omit the field, not send `"none"` unless that model documents `"none"`.

**Smoke.** GPT-5.6 Sol, Effort Off, Memory on, Code interpreter off. “Write one line to your core memory, then one line to shared.” Two hops, two file rows, no red banner. Repeat with Effort Medium and Code interpreter on.

---

### Job 2 — The approval card must leave

**Wrong now.** GPT’s “Add to tab note” card stays after “Done — Added to this tab’s note.” That is the popup Ty means.

**Do this.** Show a card only while status is `proposed` or `running`. On `done` / `failed` / `cancelled`, remove it from the list after a short beat (or immediately). The work-log row in the bubble is the record; the card is the ask. Same component, every surface that mounts `ToolProposalCard`.

**Smoke.** Ask GPT to add a tab note. Press Run. Card vanishes. Sticky note still has the text.

---

### Job 3 — Top bar bounce when a tab needs you

**Wrong now.** The bounce CSS exists on `.space-tab.needs-you` — the **old** Ty-mode tabs. LocAI Studio uses `StudioTopBar` (`.studio-dest`). Nobody passes `attention` into it. That is why it has never moved.

**Do this.**
- Pass the attention list into `StudioTopBar`.
- A waiting space gets the same bounce (`chipBounce`) plus a small amber dot on `.studio-dest`.
- Keep the bus: raise on a pending approval card, clear when you open that space.
- Reduced-motion: amber tint and dot, no bounce.

**Smoke.** On GPT, get a card waiting. Switch to xAI. GPT’s top-bar chip bounces. Open GPT; bounce stops.

---

### Job 4 — Pulse under the bubble until the turn is actually finished

**Wrong now.** “Grok is thinking…” and the bouncing dots only show while `isStreaming && no text yet`. The first tool row ends the first stream, `isStreaming` flips false, and the indicator dies even though the turn is still going. Header “is answering…” dies with it.

**Do this.** One “turn live” flag: true from send until the **last** hop has either written the reply or failed. While live:
- The provider’s existing letter/logo under (or just below) **that bubble** pulses. Not a pane overlay. Same idea as the generative-tab spinner, smaller, on the bubble.
- Rotating one-liner stays (“Thinking…”, “Working it through…”) with the three-dot animation.
- Tool rows can appear **above** that pulse; the pulse stays until the turn seals.

Grep Chat, Code, Projects, Roundtable, Compare chat panes. One component, e.g. `TurnPulse`, so five spaces cannot drift.

**Smoke.** Grok, Memory on, hosted tools off. Ask for a core-memory write. Pulse is visible before the first row, stays through the write, stops when “Yes, I appended…” is on screen.

---

### Job 5 — Rail honesty, per space then per model

Changing the model must **snap** stored settings to a legal set, not only restyle the buttons. One helper, something like `railFor(provider, model, config)`, used by Chat, Code, Projects, Compare, Roundtable.

**xAI**
- Grok 4.6 / 4.5 / 4.3: show Effort (4.6 includes Extra = xhigh). Default high.
- Grok 4.20: no effort dial (always on). Do not offer Low/Medium/High.
- Grok Build: no effort.
- Hosted: Web search, X search, Code interpreter, Image generation — all real for 4.x chat. Off unless Ty turns them on.
- This app’s tools: Generate image **yes** (xAI Imagine). Save prompt, Add to tab note, Memory.

**OpenAI / GPT**
- GPT-5.6: Off / Low / Medium / High / Extra / Max. Extra wires as `xhigh`.
- Older GPT-5 / o-series: Low / Medium / High only. Switching down from Extra snaps to High.
- Temperature stays hidden (they reject it).
- Hosted: Code interpreter, Image generation, File search (blocked until a store id), Computer use (5.6 family only).
- `gpt-5.3-codex` is a **model**. Picking it uses Responses. It does not add a “Codex” tool. If that id rejects Code interpreter, disable the switch with the reason.
- This app’s tools: Generate image **yes**. Save prompt, Add to tab note, Memory.

**Gemini**
- No effort control.
- Hosted: Google Search, Code execution, Read a URL, File search (blocked until store).
- On 2.x, this app’s tools and Google Search cannot share a turn — disable the pair that would 400, with the note you already have.
- No remote MCP (rail already says so).
- This app’s tools: Generate image **yes**. Save prompt, Add to tab note, Memory.

**Kimi**
- K3: Effort **Low / High / Max** (no Off, no Medium). Map Medium→High, Extra→Max if anything still sends them. The “no effort setting” line is wrong; replace it with those three rungs and the existing how-to note.
- Temperature: show **1**, disabled, with the reason. Stop displaying 0.7.
- Web search: keep the toggle but mark it **not for production** (vendor). If on, Completions cannot carry thinking + search; Responses path is the attempt, completions the fallback (already noted).
- This app’s tools: **no Generate image**. Save prompt, Add to tab note, Memory.

**Claude**
- Keep two controls: Thinking effort + Extended thinking. Extra/Max stay disabled while thinking is Off.
- Fable: thinking always on; hide or lock the Off button with the current reason.
- Temperature locked at 1 while thinking is on (already).
- Hosted: Web search, Read a URL, Code interpreter, Computer use, Browser use. Computer/browser only on models the toolset page lists (Fable 5/5.1, Opus 5, Sonnet 5, Opus 4.8). Haiku: no computer/browser.
- This app’s tools: **no Generate image**. Save prompt, Add to tab note, Memory (native copy is fine).

**All spaces**
- “This app’s tools” is a list, not switches. Filter the list per provider so Kimi/Claude never advertise Generate image.
- Holding / “Tools sent with this request” stay in the work-log rail, never in the bubble.
- Tool-round default stays 4 (Claude 6) unless the user moved it; 13 on Claude in the shot is user-set, leave it.

---

### Job 6 — Bubble rows stay operations only

Keep the 5.2.8.1 interleave. Add to the bubble filter: `kind: round` titles that start with “Holding”. Telemetry belongs in the rail.

---

### Job 7 — Docs and version

- `APP_VERSION = 5.2.8.2`
- Releases entry in the same plain language as above.
- Handoff: what was verified, what was not (live MCP call, live computer-use screenshot).
- Update `docs/Research.md` project-state lines that still say computer use / Kimi effort are unwired.

---

### Job 8 — What we are not doing

- No new Codex tool, no Codex MCP.
- No Generate-tab work.
- No proxy rewrite.
- No Veo.
- No taking over the desktop (computer use stays a card: skip or paste a screenshot).
- No drive-by restyle.

---

## Order of work (gates)

| Gate | Must pass before the next job |
|---|---|
| G0 | Nested `reasoning.effort` on Responses + live config on continuation. GPT two-hop memory smoke. |
| G1 | Done cards dismiss. |
| G2 | Studio top-bar bounce on a waiting GPT card while you sit on xAI. |
| G3 | `TurnPulse` on Chat, then the same import on Code / Projects / Roundtable. |
| G4 | `railFor()` snaps model changes on all five Chat rails. Spot-check Code + Projects + one Roundtable seat. |
| G5 | Bubble has no Holding row. Kimi/Claude rails do not list Generate image. |
| G6 | `npm run typecheck` (or the project’s equivalent) + a note of what was not live-called. |

---

## Smoke list (Ty can run this)

1. **GPT** — Effort Off, Memory on. “Write one line to core, then one to shared.” Two file rows, no 400, no leftover card, pulse dies when the sentence lands.
2. **GPT** — Same, then switch to xAI while a note card is waiting. GPT chip bounces. Return; it stops.
3. **Grok 4.6** — Effort rungs visible. Memory write. Pulse under the bubble. Hosted tools stay off unless you flip them; then code interpreter actually runs Python, not memory.
4. **Gemini Flash Latest** — Core then shared. Already works; must still work.
5. **Kimi K3** — Three effort rungs. Temperature reads 1. No Generate image in the list. “Write one line to core and one to shared.”
6. **Claude Sonnet 5** — Computer/browser still on the list, off. No Generate image. Memory write.
7. **Claude Fable 5.1** — Effort only; Off thinking not offered.
8. **Roundtable** — One seat calls a tool; pulse is on that seat; approval bounce is on that space’s chip.
9. **Projects** (any space with it) — same memory prompt; same card dismissal.

---

## Confidence / not checked live

- Did not live-call OpenAI after the nested-field source patch; Ty’s shots are the authority that hop 2 still 400s.
- Did not live-call computer use or an MCP server with the switch on.
- Codex-as-model vs Code interpreter: confirm on first live `gpt-5.3-codex` send whether the container tool 400s; if it does, disable in `railFor`, do not guess now.
- xAI “usage not returned” on those Grok turns is a separate honesty item already shipped; do not “fix” it into $0.00.
