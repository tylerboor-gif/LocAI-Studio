# v6.8.7.1 close (Gate 6) — Show Me, Look It Up, TAI's Browser

Version 6.8.7.1. Development candidate, not released, not qualified. Owner Checkpoint B pending.
Gates 0–2: [GATES_0_2](GATES_0_2.md). Owner directive of 2026-11-12 (one `ci` probe stage, workflows manual-only,
`sandbox-ci.yml`): see `RESUME.md` and `docs/PROBE_KIT.md`.

## Gate 3 (D3) — search and fetch

- `web.search` / `web.fetch` (Read tier, `browser-read`, one dispatcher): LocAI Browser opens the engine's results page
  and `Browser/page/results.js` reads them (engine selectors, generic fallback; DuckDuckGo → Brave → Bing → Google; a bot
  wall is `engine-blocked`, never attempted). Fetch = open + `extract.js`, 60,000 chars; launcher memory only (30 min, 50
  docs, `browser-web.mjs`); Activity keeps URL, title, text hash, time.
- Answering (`src/utils/tai/browser/webLookup.ts`): ~1,200-char passages ranked with the Shelf's `rankHybrid` (words +
  Apple vectors when they answer within 1.5 s), top 6 as `[W1]…` data, tools off; LocAI appends `Sources: … (fetched HH:MM)`.
- Triggers: "search the web for / look up / google …", or the typed route's `needs_fresh_information` through the new
  `context.freshLookup` hook in `hybridBrain.ts` (web pages off → answered as before). "Looking that up" is said at once.
  A conversation holding Mail/Reminders/Contacts/Shelf/Hands facts asks `Search the web for "<query>"?` first.
- MacGPT (cloud) is not wrapped: page text is answered by a local brain only.

## Gate 4 (D5) — context budget

- One packer, `src/utils/tai/context/budget.ts`: window (Apple runtime-reported or 4K fallback; Qwen 16K), shares (task 8%,
  passages 45%, memory 8%, history 15%, output reserve 15% ≥ 512), overflow order passages → oldest history → memory, never
  instructions/task/reserve; `counting: exact|estimate` (chars ÷ 3 until a native counter is wired). Manifest on the turn
  (`route.contextManifest`; Qwen also on its receipt).
- Moved onto it: memory budgets (`MEMORY_BUDGETS`), Apple's catch-up bound, Qwen's history cap (12,000 → 7,371 chars),
  the Shelf reader's and web reader's passages (packed for Apple's window, the smallest that might answer).
- History: the hybrid's Apple-written rolling summary now keeps the last 2 turns verbatim, is rewritten in the background
  every 4 turns, and inherits the restrictions of the turns it covers. Older verbatim turns are kept only while they fit
  the 15% slice (safer reading of "last 2 turns verbatim plus a summary").
- Web follow-ups re-rank the pages already read (only right after a web answer); "summarize this page / <address>" notes
  up to 12 parts in the background lane, combines them, and says when the page was cut at 60,000 characters.
- `v686-macos27-readiness.ts`: "an OS change rebuilds both apps" counted 2; it is 3 since Gate 1 (stricter: Browser too).
- Not changed, noted: `v686-iphone-senses.ts` needs Swift but is not on the requiresSwift list (fails on Linux at base too).

## Gate 5 (D1/D2) — Interact tier

- `src/utils/tai/browser/commitRules.ts` (the one rule set, host-applied to the observed control; Commit wins):
  excluded fields, uploads, POST submits, submits in forms with sensitive fields, D1's word list (whole words), a submit
  with no form, a disabled control → Commit → "That step needs you." No override. GET text-only search forms → Interact.
- Effect `interact` (`EFFECT_POLICY`: asks, never rememberable, recorded); capability `browser.act` through the dispatcher.
- Consent `browser-interact`: one approval bound to task + https origin, reused within the task, ended by a new task,
  close, Stop, or `/tai/native/browser/end-task` (30 min at most). The app re-checks task and origin before acting.
- LocAI Browser `act` (Swift + twin, shared `act.js`): ring → telegraph delay (700 ms default, 0–2,000 setting) → Stop
  check → staleness check → script-driven press/type/select/scroll; `site-ignored-input`; never types into excluded fields.
- "search this site for X" (`browserInteract.ts`): reads the exact steps back, "go ahead"/"yes" approves the single
  pending approval, "no" ends it; owner input in the window → "You took over. Say 'go ahead' to resume."; "hold on"
  pauses, "stop" ends the task and its approval. Frames before and after are LocAI's; TAI's sentence is the caption.
- Fake parking re-homed as `parking.html`: select and type up to "Pay and reserve", which is refused (POST + "pay").
- Approval is conversational (voice or typed). No on-screen approval card was added in this gate.

## Probes for Owner Checkpoint B (`browse-b`)

`browse-a`'s steps, plus: `browse-live-search` (per engine: results or engine-blocked, time; fixed query "weather
forecast"), `browse-live-fetch` (three fixed public pages: time and characters), `browse-fresh-answer` (search, fetch and
first words on Apple and on Qwen; context counts reported as estimated: no native token counter is wired yet),
`browse-commit-rules` (each Commit rule on what the real app observed, with the app's own rule file),
`browse-stop-telegraph` (Stop during the delay cancels; nothing typed), `browse-takeover` (Ty clicks once; the step stops).
`browser-sim-mac` covers the injection fixture (page text changes nothing). All fixture-tested on Linux.

## Linux verification at close

Typecheck, build, design lint and preflight pass. Probe kit tests 73/73. LocAI Browser twin 29/29 steps. The four
v6.8.7.1 behavior files (web lookup, context budget, browser interact, browser open) pass. The quick lane ran on Linux at
the first push: 147 pass, 0 fail, 5 NOT RUN (needs macOS), ESCALATED (E1, UNCOVERED, E4). Nothing here is Mac proof.
