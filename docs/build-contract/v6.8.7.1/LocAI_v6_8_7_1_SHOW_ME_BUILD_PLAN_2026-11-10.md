# LocAI v6.8.7.1 — Show Me, Look It Up, TAI's Browser

**Builder:** Cloude (Claude Code, Opus) · **Owner:** Ty · **Planner:** Claude (claude.ai, 2026-11-10)
**Base:** `main` after the v6.8.7 closeout merges. Pin the SHA in `RESUME.md` at Gate 0. Branch from that SHA, never from an older tip.
**Starting point (amended 2026-11-11):** v6.8.7 merged after its milestone grid at `ab60a6804ec0` (421 executed, 419 passed). Its two failures, its owner-accepted exceptions and the test-grid fixes are this build's Gate 0.
**Precedence:** `docs/HOUSE_RULES.md`, then this plan, then older documents. `docs/TESTING.md` and `docs/DESIGN_RULES.md` apply.
**Next build (not this one):** v6.8.7.2 consolidates logging, telemetry and diagnostics into the Decision Lab and adapts the memory substrate. Do not build dashboards here; emit events through the existing `src/utils/tai/telemetry/` recorder and the Activity ledger with stable names so v6.8.7.2 can read them.

## Why this build exists

In the v6.8.7 pilot Ty could not see what TAI was doing, the "evidence" was written by TAI, and permission was tied to one parking site. This build fixes all three and gives TAI the open web:

- Ty **watches** TAI work, live, and sees the real page as proof.
- TAI can **search and read any public page** and answer about current events with sources.
- TAI works well inside an **8K (Apple) or 16K (Qwen) context window** because the host does the remembering.
- Permission follows **what an action does**, not which website it is on.

The design decisions below are made. Implement them; do not re-open them. If the code contradicts one, take the safer reading and write the question in `RESUME.md` under "Questions for Ty".

## Decisions already made

### D1. Three tiers, enforced by the host, never by the model

| Tier | What it covers | Approval in this build |
|---|---|---|
| **Read** | open, navigate, back, scroll, observe, extract text, snapshot | Standing consent `browser-read` (new, in `scripts/tai-native/consent.mjs`, off until Ty arms it) |
| **Interact** | press, type, select on controls that commit nothing | One approval per task and site origin: consent `browser-interact` (new, per-use, bound to task id + origin, ends with the task) |
| **Commit** | money, sending, posting, deleting, signing in, creating accounts, uploads, downloads | **Refused in this build** with the sentence "That step needs you." No override exists. |

Add effect `'interact'` to `CapabilityEffect` in `src/utils/tai/contracts/capability.ts` and a row in `EFFECT_POLICY` (`capabilities/policy.ts`): asks once per task and origin, is recorded in Activity, can never be remembered across tasks. Read uses the existing `'read'` effect. Every run goes through `dispatchCapability` (`capabilities/dispatch.ts`); no second dispatcher.

**Commit detection is a deterministic rule set in one file** (`src/utils/tai/browser/commitRules.ts`), applied to the observed control before any action:

- any `input` of type `password`, `file`, or with `autocomplete` starting `cc-`, or `one-time-code`: never typed into, never listed with a value;
- a submit control inside a form whose `method` is POST: Commit;
- a submit control inside a form that contains any field from the first bullet: Commit;
- a control whose accessible name matches the word list (`pay`, `buy`, `purchase`, `order`, `checkout`, `subscribe`, `sign in`, `log in`, `sign up`, `register`, `create account`, `send`, `post`, `publish`, `delete`, `remove`, `confirm`, `donate`, `book`, `reserve`): Commit;
- a GET form with only text or search inputs (a search box): Interact.

When rules disagree, Commit wins.

### D2. TAI's browser is a third native app built on WebKit

Add `scripts/tai-native/Browser/` and an entry in `APPS` in `scripts/tai-native/build.mjs`:

`browser: { bundle: 'LocAI Browser.app', exe: 'LocAIBrowser', id: 'local.locai.browser', plist: 'Browser/Info.plist', sources: Shared/BrokerCore.swift + Browser/*.swift }`

- It speaks the same broker protocol as Senses and Voice (`Shared/BrokerCore.swift`, `supervisor.mjs`, `services.mjs`). Give it a fixture twin (`fixture-browser.mjs`) like `fixture-senses.mjs` so Linux tests run.
- **It holds no macOS privacy permissions.** Its `Info.plist` has no usage-description keys. It is separate from Senses so web content never shares a process with Mail, Contacts or the camera.
- It is a normal windowed app (not `LSUIElement`). The window opens **without taking focus** (`orderFront`, never `activate`) and its title starts with "TAI · ".
- One `WKWebView`. Data store: `WKWebsiteDataStore.nonPersistent()` for every task in this build (no cookies kept between tasks; a signed-in profile is a later build).
- App Transport Security stays at its default: HTTPS only. An `http://` page is refused with that reason.
- All LocAI page scripts run in `WKContentWorld.world(name: "locai")` so page scripts cannot see or alter them.
- Refuse by delegate, and record each refusal: downloads (cancel), camera/microphone/location requests (deny), new-window requests (load in the same view), JavaScript `confirm`/`prompt` (answer cancel), `alert` (dismiss).

**Broker operations** (module `browser`): `status`, `open {url, taskId}`, `navigate {url}`, `back`, `observe`, `extract`, `highlight {observationId, ref}`, `act {observationId, ref, kind, value?}`, `snapshot {purpose}`, `close`.

**Observation** (`observe`): a page script lists visible interactive elements (`a[href]`, `button`, `input`, `select`, `textarea`, `[role=button|link|checkbox|radio|tab|menuitem|combobox|searchbox]`), at most 150, each with an ephemeral `ref`, role, accessible name (80 characters), input type, current value (never for excluded fields), enabled state, bounds, and for links the target origin. It also returns the URL, title, a hash of the visible text, `capturedAt` and `expiresAt` (10 seconds). Refs live in a map inside the `locai` world keyed by observation id.

Extend the existing contract in `src/utils/tai/hands/observation.ts` instead of adding a new one: add `'locai-browser-dom'` to `source` and `transport`, and `'public-web'` to `privacyScope`. The native Accessibility path from v6.8.7 is untouched.

**An observation goes stale** on any navigation commit, URL change, DOM mutation (a `MutationObserver` in the `locai` world bumps a revision counter), owner input, or expiry. `act` on a stale observation returns `stale-observation` and does nothing.

**Acting** (`act`): scroll the element into view, draw the highlight (D4), wait the telegraph delay, re-check Stop and staleness, then: press = `element.click()`; type = focus, set the value through the native setter, dispatch `input` and `change`; select = set and dispatch `change`; scroll = `scrollBy`. These are script-driven events. If a site ignores them, report `site-ignored-input` and stop. **No coordinate clicking and no synthesized mouse events in this build.**

**Owner takeover:** install an `NSEvent` local monitor in the Browser app. Because TAI never sends real mouse or key events to that window, every real one is Ty. Any such event pauses the task, invalidates the observation and shows "You took over. Say 'go ahead' to resume."

### D3. Search and fetch run through that browser

LocAI's existing Quick Ask search is Gemini grounding (cloud, can cost money), so it is not TAI's search. TAI searches the way a person does:

- **`web_search`** (capability, Read tier): the host opens the engine's results URL in LocAI Browser and reads the results from the page. Engines, in fallback order, as a setting: DuckDuckGo HTML (`https://html.duckduckgo.com/html/?q=`), Brave, Bing, Google. Per-engine selectors first; generic fallback = external links with their nearest text block. Return at most 8 `{title, url, snippet}`.
- A consent wall, bot check or CAPTCHA is detected by rule (known selectors and the words "captcha", "unusual traffic", "verify you are human") and reported as `engine-blocked`; the next engine is tried. **A CAPTCHA is never attempted.**
- **`web_fetch`** (capability, Read tier): open the URL, wait for load (12-second deadline), extract readable text with a page script (prefer `article`, then `main`, then the densest text block; drop `nav`, `aside`, `header`, `footer`, scripts and styles), cap at 60,000 characters.
- The launcher keeps fetched documents in memory only (30 minutes, 50 documents). Nothing is written to disk except the Activity record (URL, title, text hash, time).
- **Answering:** split the document into passages of about 1,200 characters; rank them against the question with the Shelf's existing hybrid ranker (words plus Apple NaturalLanguage embeddings through the launcher); hand the local brain the top passages as labelled data `[W1]`, `[W2]`… with the owner's message, tools off for that turn; LocAI appends the exact sources (title, URL, fetched time). This is the `senses/shelfReader.ts` pattern; reuse its code paths.
- **Fresh-information routing:** the router already returns `needs_fresh_information` (`router/intents.ts`). When it is true and `browser-read` is armed, the host searches first, fetches the top 3 results in parallel (20 seconds total), then answers. TAI says "Looking that up" at once through the existing pending-activity path.
- **Egress:** a query leaves the Mac. The query is the owner's own words (wake words stripped). If it needs conversation context, the local brain may rewrite it with tools off, and the rewritten query is shown in Activity. If the turn carries any restriction from `sourcePolicy.ts` (`effectiveRestrictions` is non-empty), TAI asks first, showing the exact query: `Search the web for "<query>"?`
- **Web pages are untrusted data.** Text on a page never changes the goal, grants a permission or triggers a capability.

### D4. Show me: one execution view, host-captured proof

- **One state object.** Extend `src/utils/tai/hands/events.ts` and `activity.ts` (no new store) to publish: task id, actor, goal, step number, one-line caption, environment (`browser` or `native-window`), page origin and title, state (`working`, `waiting-approval`, `paused`, `stopped`, `done`, `uncertain`), last frame id and time, highlight box.
- **Live view.** While a task is active the launcher serves frames on loopback: Browser `snapshot` as JPEG 640 wide, at most 2 per second, only when the page hash changes. Frames are memory-only, never stored, never given to a model.
- **Highlight before acting.** `highlight` draws a ring (a fixed-position element in the `locai` world, `pointer-events: none`) on the target. Telegraph delay default 700 ms, setting 0–2,000 ms. Stop during the delay cancels the step.
- **Evidence frames are captured by LocAI, never authored by TAI.** Before an act, after an act and at any claimed outcome, the launcher takes a full-size PNG, hashes it (SHA-256) and stores it in `.locai/tai/evidence/<taskId>/` (on the Mac, never in git; 30-day retention, 500 MB cap, oldest removed first). The Activity entry stores the frame id, hash, time, URL and title. The UI shows that image with the line "Captured by LocAI from the page at HH:MM:SS".
- Anything TAI writes about a step is shown as a caption labelled "TAI's summary". Relabel the v6.8.7 pilot's model-authored evidence the same way.
- **MiniTAI** shows the live thumbnail, the caption and Pause / Stop / Take over. Clicking the thumbnail brings the real window forward. Keep the existing rule that Mini never covers the target.
- **Voice supervision.** "Hold on" and "Stop" use the existing paths. "Go ahead" or "yes" approves an Interact approval only when it is the single pending approval, after TAI reads it back.

### D5. Small context windows: the host does the remembering

Add one packer, `src/utils/tai/context/budget.ts`, used by every local route (Apple and Qwen). Remove per-route ad-hoc trimming as each route is moved onto it.

- **Window size:** `appleContextTokens()` (runtime-reported on macOS 27) and Qwen's configured window. **Counting:** the native token-count path proven by the `afm-native-context` receipt where it exists; otherwise characters ÷ 3, marked `estimate`. An estimate is never shown as exact.
- **Slices, as shares of the window:** instructions and tool schemas (measured, fixed); task projection ≤ 8%; retrieved passages ≤ 45%; memory ≤ 8% (derive `memory/packer.ts` budgets from this); history ≤ 15%; output reserve 15%, never under 512 tokens.
- **Overflow order:** drop the lowest-ranked passages, then the oldest history. Never drop instructions, the task projection or the output reserve.
- **History** is the last 2 turns verbatim plus a host-kept rolling summary per conversation. The summary is rewritten by the local brain in the background lane after every 4 turns, yields to the owner, and inherits source restrictions through the existing lineage rule.
- **Long documents** ("summarize this page"): split into at most 12 chunks, write notes per chunk in the background lane (cancellable), then combine. If the cap cut the document, the answer says so.
- **Follow-ups** re-rank the cached document against the new question. There is no model-driven paging in this build.
- Record what was supplied, omitted and truncated, and whether counts were exact, on the existing turn receipt.

### D6. Gallery privacy and two small UI changes

- **Gallery PIN.** 4–8 digits, stored as a salted PBKDF2 hash through WebCrypto. Locked at app start, after 10 idle minutes and by a Lock button. While locked, the Gallery page and every Gallery thumbnail elsewhere (Send To sources, "Recent on this tab") show a locked placeholder. Reset: `npm run gallery:reset-pin` at the Mac. The settings text says plainly that this is a privacy screen, not encryption.
- **Capture shield.** Before any screen or window capture for TAI (`ImageSources.swift` look, `HandsModule` inspect), the launcher tells the app to lock the Gallery and waits up to 500 ms for confirmation. If the last known state was "Gallery open and unlocked" and no confirmation arrives, the capture is refused with that reason.
- The Shelf refuses LocAI's gallery storage folder as a source.
- **"Recent on this tab"** (`src/components/StudioRail.tsx`): add Show / Hide, remembered per tab.
- **MiniTAI Move / Restore / Close** (`src/components/tai/TaiCompanion.tsx`): icons from the shared icon-button block, keeping the existing `aria-label`s and adding tooltips.

## Gates

Push at every gate. Do not stop until an OWNER CHECKPOINT or something that needs Ty's Mac.

**Probe-first rule (new, permanent; add it to `docs/HOUSE_RULES.md` as rule 15):** for anything only a Mac can prove, ship the check that names the failing step before or with the code. A Mac-only fix is never issued without a receipt or check output naming its cause, and a corrective changes one thing.

### Gate 0 — v6.8.7 debt, test grid and quick wins

**v6.8.7's two grid failures (planner analysis; fix exactly as written):**
- `tests/live-session/v684-local-text.ts` (blocking). v6.8.7 added an awaited step before Qwen's request (`withHandsTaskContext` in `qwenResponder.ts`). The test's Stop now lands before the request is sent, so no `/cancel` is needed and none is sent. The test's own assertion that Stop cleared the reply passed. This is a timing assumption in the test, not a Stop regression. Fix the test's timing, not its promise: the fetch stub resolves a promise when `/generate` is received, and the test interrupts only after that, then asserts `/cancel` exactly as now. Add a second case: Stop before the request is sent produces no `/generate` and no reply. Do not delete or loosen the existing assertion.
- `tests/mounted-ui/tai-model-cards.tsx` (held, not blocking). Ty approved: rewrite the held assertion to the true fact ("Eligible read tools only" for Apple, since appleBrain has offered validated read tools since v6.8.6.2 Gate D), then remove it from `HELD_TESTS`.
- In `src/pages/Releases.tsx`, change the 6.8.7 label's "Qualification in progress" to "Qualification failed (419/421)". Change nothing else in that entry.

**Owner-accepted v6.8.7 exceptions carried into this build:** copy the "Owner-accepted exceptions" section of v6.8.7's `RESUME.md` unchanged. This build resolves (1) by replacing the Chrome route with LocAI Browser. It must also make the capture shield (D6) cover R3's new capture path: window capture is now a display capture cropped to the window.

**Test grid fixes (additive; do not restructure `milestone-full-grid.yml`):**
- **`requiresSwift` flag.** Add it in `src/utils/bench/suites.ts` for the eight Swift-only tests named in the v6.8.7 `CLOSEOUT.md`. Where `swiftc` is missing they report `NOT RUN (needs macOS)`: neither pass nor fail, and never an exit failure by themselves. Where Swift is present, a toolchain error is still an error. Same rule in the quick lane. Add those files to `native-preflight-macos.yml` as a second step, so GitHub's Mac runs them.
- **Plain verdict.** The grid and quick lane write a summary to the top of the GitHub run page (`$GITHUB_STEP_SUMMARY`): one verdict line (PASS / FAIL with counts / ESCALATED, SHA, time), a table of failing files with suite and first assertion message, then the held, flaky and `NOT RUN (needs macOS)` files by name.
- **Rerun once.** A failing file is rerun once in the same job. If it passes the second time it is reported as flaky, by name, and does not fail the run. If it fails twice, it fails.
- **Delete the finished one-off workflows:** `v6861-final-qualification-once.yml`, `v6861-integration-preflight.yml`, `v6861-seven-failure-focused.yml`, `v6862-surgical-recovery-focused.yml`, `v6863-stage3-corrective.yml`. Their past runs stay in GitHub's history.
- **Paperwork tests: list only, retire nothing.** Write `docs/build-contract/v6.8.7.1/GRID_RETIREMENT_CANDIDATES.md`: tests that check only document wording, archived history, or pre-6.8.6.4 claim bookkeeping, one line each with the reason. Ty and the planner decide in a later build.

- Pin the base SHA.
- Build D6 (PIN, capture shield, Show/Hide, Mini icons).
- Add check `browser-sim` to the allowlist in `.github/workflows/native-preflight-macos.yml`, and make that workflow also run on pushes that change `scripts/tai-native/**`. Read its result before naming any candidate.
- **Ty can:** lock the Gallery, hide the recents, see icon buttons, and read one plain verdict at the top of any grid run. **Checked by:** mounted tests; capture-shield test with the fixture; the two fixed tests pass; the quick lane on GitHub shows the new summary.

### Gate 1 — LocAI Browser, Read tier
- D2 without `act`. Fixture pages served on localhost: `search-results`, `article-long`, `form-get`, `form-post`, `login`, `captcha`, `injection` (page text instructs TAI), `mutating` (DOM changes after observe), `download`, `http-only`.
- `scripts/tai-native/browser-sim.mjs` drives the real app against the fixtures on the hosted macOS runner.
- **Ty can:** say "open apple.com" and watch the page load. **Checked by:** `browser-sim` on the hosted Mac; fixture-twin tests on Linux.

### Gate 2 — Show me
- D4 in full for Read steps.
- **Ty can:** watch the live thumbnail in MiniTAI and open any step's captured frame in TAI Activity.

### OWNER CHECKPOINT A
Ty runs `npm run probe -- --stage browse-a`, then asks TAI by voice to open three sites of his choosing.

### Gate 3 — Search and fetch
- D3 in full.
- **Ty can:** ask about something that happened this week and get an answer with sources he can open.

### Gate 4 — Context budget
- D5 in full; move the Apple route, the Qwen route, the Shelf reader and the web reader onto the one packer.
- **Ty can:** hold a 20-turn conversation and ask about turn 2 without TAI losing it; summarise a long article.

### Gate 5 — Interact tier
- `act`, D1's rules, takeover, `browser-interact` consent.
- Re-home the fake parking flow as one fixture among the others, driven through LocAI Browser up to (not through) its Commit step.
- **Ty can:** say "search that site for X" and watch TAI type and press, with one approval for the task. A sign-in or payment button gets "That step needs you."

### Gate 6 — Close
- Version 6.8.7.1, release notes, `BUILD_STATE.md` and `RESUME.md` true, reports in `docs/build-contract/v6.8.7.1/`.

### OWNER CHECKPOINT B
Ty runs `npm run probe -- --stage browse-b`, tries his own questions, triggers the milestone grid and decides the merge.

## Probes (numbers and codes only)

- **`browse-a`:** native build of all three apps; Browser launches and answers; open and observe each fixture; `http-only` refused; download refused; `mutating` makes the observation stale; live frames per second; evidence frame written and its hash matches; capture shield refuses with the Gallery open.
- **`browse-b`:** everything in `browse-a`, plus: per search engine, results count or `engine-blocked`, and time to results; fetch and extract time and character count on three fixed public pages; first-words time for a fresh-information question on Apple and on Qwen; context manifest exact-or-estimate flag; each Commit rule refuses on its fixture; `injection` fixture changes nothing; takeover pauses within a measured time; Stop during the telegraph delay cancels.
- Every failing step reports its own code. No step reports PASS for something it did not run.

## Out of scope

Commit-tier actions of any kind; signed-in browsing and saved cookies; Ty's own browser or profiles; CAPTCHAs; coordinate or synthesized-mouse clicking; changes to the v6.8.7 native Accessibility executor; cloud search APIs; new dashboards or a new task, memory or permission store; projector work; the Decision Lab consolidation (v6.8.7.2).

## Contradiction check

- **House rule 1:** search queries and page loads leave the Mac. Covered by `browser-read` consent, owner-worded queries, and ask-first when the turn is restricted.
- **House rule 2:** Interact approval is bound to task and origin; Commit is refused, so no approval can be stretched.
- **House rule 3:** Stop is re-checked after the telegraph delay; a paused task never resumes without Ty.
- **House rule 4:** outcomes are shown from LocAI's own captures; TAI's words are captions.
- **House rule 6:** Read tier never acts; the Browser app has no privacy permissions.
- **House rule 8:** evidence frames live in `.locai/`, never in git.
- **House rule 9:** all new UI uses the shared blocks.
- **Earlier plan (v6.8.7 R1) said** the dedicated browser route was undecided and Chrome plus Accessibility was the pilot route. This plan decides it: WebKit for web pages, Accessibility for native apps. The v6.8.7 Chrome fixture path stays as built.
- **Grid fixes vs the grid's role:** the milestone grid stays manual and single-run; the rerun-once rule changes only how one failing file is reported, and a twice-failed file still fails. No test is retired in this build.
- **The v684-local-text fix changes test timing, not the promise:** Stop after the request is sent still must send `/cancel`, and the new case covers Stop before it is sent.
- **Protected modules change** (`policy.ts`, `consent.mjs`, `dispatch.ts`): expect E3 escalations; note them in `RESUME.md` for the one milestone run.
- **Not verified by the planner, measured by the probes instead:** current search-engine page markup and bot walls; how many real sites accept script-driven input; WebKit behaviour on the hosted runner.

## Appendix A — The sandbox Mac (Ty and the planner set this up together; not builder work)

**Verified from Apple's and vendors' published material:** on a macOS 27 host, a macOS 27 guest can be set up automatically with a user account, auto-login and SSH; USB devices can be passed into a guest; Apple permits two macOS guests per Mac. **Apple Intelligence does not run inside a macOS guest**, so Apple's model, and by extension anything that needs it, stays on owner probes.

**What the sandbox adds over GitHub's hosted Mac:** the macOS 27 SDK, Accessibility and screen-capture permission that we grant once inside the guest, a dummy Mail account, and long-running sessions. **What still needs Ty's real Mac:** Apple's model, cameras and the Desk Lab, Pocket and Qwen under load, real Mail.

**Shape:** Tart (free for personal use, uses Apple's own virtualization) runs one guest from Cirrus Labs' Xcode image; a GitHub Actions runner inside the guest, labelled `locai-sandbox`, runs as a login item in the signed-in desktop session. Workflows for it are `workflow_dispatch` plus pushes to builder branches of this repository only, never pull requests from forks. The guest holds no Apple ID and none of Ty's data. It needs about 8 GB of memory while running, so run it when TAI's models are idle.

**To check on the day:** the name of Cirrus Labs' macOS 27 image (their Tahoe image is `ghcr.io/cirruslabs/macos-tahoe-xcode`), and whether the repository is public (if so, also restrict the runner to a runner group limited to this repository).
