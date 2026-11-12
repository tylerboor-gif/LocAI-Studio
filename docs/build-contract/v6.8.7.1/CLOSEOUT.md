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

## v6.8.7.1.1 — fixes after Owner Checkpoint B

Read first: ci `8be699ae` 8 pass / 2 fail (browser-sim dialogs; quick lane: apple-bridge, tai-companion), browse-b 10 / 1 /
1 (dialogs; takeover NOT RUN, `ownerInputs 0`, `refusedAfterMs 3`), sandbox-ci run 43158273094 on the `locai-sandbox`
runner (the same two plus four failures seen only there: three Qwen-fixture tests with a Python traceback or "Qwen ready"
timeouts, and `v6862-gate-s-r2` date text empty — environment on that runner; apple-bridge passed there).

| # | Item | Result |
|---|---|---|
| 1 | Mini Stop | FIXED. Cause: Pause / Stop / Take over in `BrowserLiveView` only republished the view's state; the stop listeners (abort the step, end the task's approval) ran only from voice. Now one path (`pauseBrowserTaskForOwner`). Web lookups also stop between and during stages. Mounted test `v68711.mini_stop_stops_the_browser_task` (fails on the old button). |
| 2 | Takeover | FIXED in two places, plus reporting. Probe: the look was taken before "press Enter", expired (10 s) and the step was refused in 3 ms before Ty clicked; the app caps the delay at 2 s (probe asked for 6); the probe's LocAI Browser opened exactly over the launcher's own window. Product: TAI re-looks before each step, so a click between steps was absorbed. Now the probe quits the launcher's browser first, looks after Enter, retries with the real delay for 10 s and reports `monitorEventsSeen`, `monitorEventsOtherWindow`, `ownerInputs`, `ownerEventsSent`, `launcherReceived`, `takeover`; the host pauses when the app's owner-input count moved between steps. Mac proof: browse-b. |
| 3 | browser-sim dialogs | FIXED (test). Judged on the title polled for up to 3 s after the page script ran; `DIALOG_TITLE_NOT_SET` when empty; empty detail strings written "(empty)". `BrowserModule.swift` dialog handlers unchanged. |
| 4 | tai-companion plan.35.18 | FIXED. `ContextManifest` and its parts are defined in `sessionProtocol.ts`; `context/budget.ts` imports and re-exports them. Test unchanged. |
| 5 | apple-bridge | REPORTING ONLY. On every OS the reply comes from the fixture responder and speech from the fixture helper; no darwin branch. A timed-out wait now names the session state, turn count and last 5 events; the ci receipt carries it as `failNWaiting`. |
| 6 | `ollamaUp` | FIXED (removed). |
| 7 | Mini preview | FIXED. Close button; a finished task keeps its last frame and says Done (frames stop); a closed preview stays closed for that task across MiniTAI and the full stage. Mounted test. |
| 8 | Activity "Checking…" | FIXED. A browser step that ran writes its outcome at once (Verified with LocAI's frame, else Unverified with the reason); web-page reads too. No entry reads "Checking…" after 2 minutes ("Uncertain · check it", "No outcome was recorded within two minutes."). Mounted test. |
| 9 | Gallery lock | FIXED. Always-visible "Lock" button in the Gallery's header bar; with no PIN it opens the PIN settings. Mounted test. |
| 10 | Icon buttons | FIXED. The shared `IconButton` has a visible padded surface in both themes (theme tokens) and at least a 28 px hit area. |
| 11 | Idle quit | FIXED. The launcher quits LocAI Browser after 60 s with no browser call, no watched frame and no owner input (`browser-idle.mjs`); it starts again on demand. Every browse-b probe quits it at the end; `browserColdStartMs` reported. |
| 12 | Parallel fetch | FIXED (Mac proof pending). `fetchPages`: up to 3 hidden WKWebViews (`BrowserReader.swift`, no window) sharing the task's non-persistent store and the same rules and refusals; one 20 s budget; `fetchMs`, `pages`, `fetchParallel` reported. browser-sim step `fetch-pages-parallel`. Older app: in turn, as before. |
| 13 | Zero results | FIXED. An engine with 0 results that isn't walled reports `zeroReason` (LANDED_ELSEWHERE, NO_RESULT_MARKUP, RESULTS_UNREADABLE, RESULTS_REFUSED, LOAD_<code>); in the receipt as `<engine>Why_<CODE>: true` (passing receipts keep no text). |
| 14 | Grid runner | FIXED. `milestone-full-grid.yml` input `runner`: ubuntu-24.04 (default) or locai-sandbox. Steps unchanged. |
| 15 | RESUME | Checkpoint B steps for Ty. |

New Swift (`BrowserReader.swift`, counters in `BrowserModule.swift`) is compiled only on a Mac: the ci stage's native build
and browser-sim are its first check.

## v6.8.7.1.2 — closeout fixes (planner, 2026-11-12)

Read first: Ty's ci (8 / 2) and browse-b (11 / 1) receipts for `1da9d7eb` in #101; sandbox-ci run 43251987284 on
`1da9d7eb` ended at 16:05 with its probe step still running and left no log or artifact (runner lost); run 43158273094
on `8be699ae` is the last with detail.

| # | Item | Result |
|---|---|---|
| 1 | prompt() answered | FIXED. Receipt: `answered:"null":string`, so the page got the string "null". The three JavaScript dialog handlers (LocAI Browser's view and the hidden readers) are now the completion-handler forms with explicit selectors: `completionHandler(nil)` / `(false)` / `()`. The fixture writes `prompt=<value>:<typeof>`; browser-sim passes only on `cancelled prompt=null:object`. Twin 30/30. Mac proof: browser-sim on the sandbox Mac and Ty's Mac. |
| 2 | Keychain ("LocAI Browser WebCrypto Master Key") | STOPPED: no public API. WebKit's public headers (WKWebsiteDataStore, WKNavigationDelegate, WKUIDelegate, WKWebViewConfiguration) have nothing for the WebCrypto master key; the only hooks are SPI: `_WKWebsiteDataStoreDelegate -webCryptoMasterKey:` (macOS 15+, set through the private `_delegate`) and `WKNavigationDelegatePrivate -_webCryptoMasterKeyForWebView:(completionHandler:)`. Without one, WebKit uses its default: an item in the login keychain. Options for Ty in RESUME (Q1). Added now: browse-b probe `browse-keychain` (Ty answers y/n; `keychainPrompted`, false expected). No WebCrypto fixture page yet: it belongs with the chosen fix. |
| 3 | Parallel fetch 1 of 3 | REPORTING (house rule 15). From the receipt: `fetchMs` 12,825 with a 20 s budget means all three readers reported, one with text; the other two ended at about 12 s, the per-page load deadline (`load-timeout`). The receipt had no per-page outcome, so whether the keychain request explains it cannot be told from it. Now each page reports loaded / timed out (site never answered) / stalled (page arrived but never finished, or reading hung) / failed, and `lateMs` (how late LocAI Browser's own timer ran; ≥ 1 s = the app's main thread was held, which a keychain dialog does: `mainThreadBlocked`). No speculative fix. |
| 4a | Qwen fixture tests on the sandbox Mac | ENVIRONMENT. They spawn `python3` from PATH and need Pillow. `sandbox-ci.yml` now provisions a venv with `Pillow==11.3.0`, exactly as `milestone-full-grid.yml` does. A failing file's Python traceback last line is now in the receipt (`fail<N>Traceback`). |
| 4b | `v6862-gate-s-r2` dates_grounded | ENVIRONMENT. The date lines read the host's zone and locale (`calendarRangeText` uses the default locale: fails under en_GB on Linux at the old file). The file now sets its own zone (America/New_York, as `v6863-reads` and `v6862-gate-s-r3` do) and formats dates with no locale in en-US. Assertions unchanged; the nowLine message now carries the line it got. |
| 6 | Paperwork | apple-bridge `v683.b.apple_end_to_end`: owner-accepted exception (8), carried to v6.8.7.2. The five Linux script failures fail identically on main `cbb2507a` (brand-check 3, check-auth-invariant 1, grok-pwa-plugin 1, with-app-env 3, write-atomic 1): inherited; they need template/skill files absent from this checkout. |

Changed Swift (`BrowserModule.swift`, `BrowserReader.swift`) is compiled only on a Mac: sandbox-ci is its first check.

## v6.8.7.1.3 — final candidate (Ty's receipts and notes, 2026-11-12)

Read first: Ty's browse-b for `b0ddf101` (#101: 11 pass / 2 fail, `dialogs-refused` and `keychainPrompted: true`), the
sandbox-ci run 43265247548 on `b0ddf101` (picked up after Ty restarted the VM; failed in the new Python step), and
Ty's hands-on notes 1–7. Q1: Ty chose option A.

| # | Item | Result |
|---|---|---|
| R1 | prompt "answered" | CAUSE FOUND: the fixture, not LocAI Browser. Its script declared a global `var name`, which is `window.name`, so null became the string "null" whatever the app answered (the completion-handler change of v6.8.7.1.2 did not move it). The script now runs in a function with its own variable. v6.8.7.1.2's completion-handler delegates stay (they record and answer the same). |
| R2 | Keychain (option A) | FIXED. `BrowserCryptoKey.swift`: 16 random bytes made at launch, in memory only, handed to WebKit through the private data-store delegate (`webCryptoMasterKey:`, attached to every store by `browserNewDataStore`) and the private navigation-delegate route. No keychain call anywhere in LocAI Browser (test). Status reports `cryptoKeyHook`, `cryptoKeyRequests`. browser-sim step `webcrypto-in-memory-key` (fixture `webcrypto.html`: wrapKey, then a CryptoKey saved in IndexedDB) passes only when the key was stored AND LocAI Browser's key was asked for; `WEBCRYPTO_HOOK_MISSING` / `WEBCRYPTO_KEY_NOT_ASKED` name a macOS change. NOT RUN on the Linux twin. |
| R3 | Parallel fetch | FIXED from the receipt: page 3 "stalled after page arrived", main thread not blocked. A page that arrived but never finished loading is now read as it is at the deadline (`partial`); reading itself is capped at 4 s. |
| R4 | sandbox-ci Python | FIXED. The VM's `python3` is a 3.15 pre-release with no ready-made Pillow (build needs libjpeg). The step takes the first installed Python, 3.13 down to macOS's own, that installs Pillow 11.3.0 from a wheel. The three Qwen-fixture tests pass on 3.9 and 3.13 (Linux). |
| T1 | Thumbnail did not show the window | FIXED. `orderFrontRegardless` (macOS 14+ may refuse activation to an app that is not frontmost), restores a minimized window; when LocAI Browser already quit, MiniTAI says so. Mounted test. |
| T2 | "search within the page for a specific reference to a bridge" not recognised | FIXED. More wordings ("within / in / on this page", "search for X on this site", "look for X …"); lead-in words are not typed. |
| T3 | Pause should become Play | DONE. Paused Interact task → Play, which sends "go ahead" as Ty's turn (the voice path). A takeover pause also offers Play. Mounted test (Ty's wording, Pause → Play → search finished). |
| T5 | Full stage summary display | DONE. A popover on the stage just above the running transcript, the same view and buttons as MiniTAI (no longer in the rail). Mounted test. |
| T6 | Typed session → voice | DONE. In a live local session started by typing, with the message box empty, the composer's primary slot (empty until now) shows the microphone, "Talk instead"; it turns the microphone on in the same session (`TaiSessionController.startCapture`). No new button in either composer. Tests: composer slot (mini and full) and the controller (same session, one capture). |
| T7 | News questions not searched | DONE (narrow). A news / release / announcement cue (`freshNewsQuery`) is looked up before routing when web pages are on; questions about the owner's own things never are. A broader "fresh?" judgement is earmarked for v6.8.7.2. |
