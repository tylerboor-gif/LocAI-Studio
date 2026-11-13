# LocAI v6.8.6.3 — Reach: Hardening, Latency & Voice, Remote TAI, Triggers
## PLACEHOLDER Build Plan (scope draft) for a Claude Code Session

**Planning date:** November 1, 2026
**Status:** ⚠️ **PLACEHOLDER — NOT AUTHORIZED FOR IMPLEMENTATION** (amended Nov 2: v6.8.6.2 Round 3 results, the independent audit's checkpoint 1, owner voice notes; App Intents moved to v6.8.6.4). Scope is drafted, not frozen. It is finalized after v6.8.6.2 is qualified and merged, using its final records (§0.2). Do not start from this version.
**Builder (Phase 1):** Claude Opus, Claude Code **cloud session** (Linux container). Builds through Gate S, **STOPS for owner smoke**, finishes Gate H, then **STOPS** before any test grid.
**Qualifier (Phase 2):** lower-tier Claude, fresh session. Records only, fixes nothing.
**Target version:** 6.8.6.3 (bumped at Gate 0, as v6.8.6.2 did)
**Repository:** `tylerboor-gif/LocAI-Studio`
**Owner OS:** macOS 26.5.2, M2 Pro Mac mini, 16 GB. Always-on host. iPhone and Apple Watch are remote clients.
**Companion build:** v6.8.6.4 "Knowing" (App Intents, Mail/Reminders/Contacts readers, trip resolver, library retrieval, shortcut file outputs, model-callable creates). Not in this build.

### Record placeholders (filled when the plan is finalized, then confirmed at Gate 0)

| Field | Value |
|---|---|
| Baseline commit (`main` after the v6.8.6.2 merge) | `{{BASELINE_SHA}}` |
| v6.8.6.2 qualification report / disposition | `{{V6862_QUAL}}` / `{{V6862_DISPOSITION}}` |
| v6.8.6.2 Gate S final round and results | `{{V6862_SMOKE_FINAL}}` |
| Apple tool calling proven on the owner's Mac (check 4) | `{{AFM_TOOLS_PROVEN}}` |
| Notes verification ("TAI Read Note") proven (check 5) | `{{NOTES_VERIFY_PROVEN}}` |
| Qwen cancellation records from smoke (`status.cancels`) | `{{QWEN_CANCEL_EVIDENCE}}` |
| Saved-voice bug: fixed in a v6.8.6.2 corrective? | `{{VOICE_BUG_STATUS}}` |
| Owner decision register: standing read consents (row id and wording) | `{{STANDING_CONSENT_DECISION}}` |
| Exceptions carried from the v6.8.6.2 merge | `{{V6862_EXCEPTIONS}}` |
| v6.8.6.2 Round 4 results (after CORR-01…05) | `{{V6862_R4}}` |
| Independent audit, final report and any updates to A01–A05 | `{{AUDIT_FINAL}}` (checkpoint 1 is the source for §3.4) |
| Temporary smoke panel retained at v6.8.6.2 closeout (owner decision) | `{{SMOKE_PANEL_RETAINED}}` |

---

# 0. Read this first

## 0.1 What this build is
TAI becomes reachable away from the desk (from the iPhone and Watch over Tailscale), reachable through Apple's own entry points (Siri, Spotlight, Shortcuts, the Action button), and able to start useful work on his own schedule (triggers and a morning brief). It also fixes the foundations Round 1 of v6.8.6.2 exposed (Qwen cancellation, calendar latency, temporary consents) and reorganizes TAI's settings into first-class Test Lab spaces.

## 0.2 What must be settled before this plan is frozen
1. **v6.8.6.2 merged**, with its disposition and exceptions known.
2. **Apple tool calling on the Mac:** did check 4 pass? If not, §4.2 (host-first reads) becomes the primary calendar path rather than an optimization, and the planner revises Gate B.
3. **Notes verification:** did "TAI Read Note" verify? The answer tells us whether the trigger and brief follow-ups can rely on it.
4. **Qwen cancellation evidence** (the new per-cancel records): this shapes Gate A's fix.
5. **The saved-voice bug:** fixed in v6.8.6.2, or still open (then it's Gate A).
6. **Owner walkthrough of the Tailscale setup** (§13), done before Gate S.

**Already done in v6.8.6.2 (don't rebuild):** today's date, time and time zone on every turn for every brain (`now.ts`); half-open calendar ranges ([start, end), CORR-04); calendar answers while reading is unavailable come from LocAI's own sentence with no model (CORR-03).

## 0.3 Lessons from v6.8.6.1 and v6.8.6.2 (binding)
1. **Smoke checks drive the real user path.** No check may call an internal shortcut that skips the governance it tests (v6.8.6.2 check 6 bypassed the calendar preview).
2. **Dry-run every scripted smoke check** end to end against the fixture launcher before stopping at Gate S. A scripted turn waits for a terminal reply and an idle session; a check that reports Pass on partial data is a defect.
3. **Freshness is specified.** Anything computed when a session or connection opens (tool lists, capability snapshots, remote session grants) states when it refreshes, and has a test.
4. **Readiness names what is missing:** macOS permission, LocAI consent (and its expiry), a missing shortcut, the wrong mode, remote access off.
5. **Prerequisites are machine-checked.** The app verifies owner-built shortcuts, Tailscale state and permissions; the smoke panel reports **Blocked**, never Pass, when one is missing. Planner-written Shortcuts recipes are **VERIFY** and must be checked against the Shortcuts app's real action names (v6.8.6.2's "Get Body of Note" did not exist).
6. **Generated model-facing text** (persona, capability facts, briefs) is checked for repeated sentences.
7. **Check for existing names** before creating a component or file (v6.8.6.2 briefly overwrote `TaiActivityPanel.tsx`).
8. **Keep v6.8.6.2's good habits:** version bump and release manifest at Gate 0, green preflight at every gate, dependency-aware test sweeps, every rewritten test recorded, and every new prompt justified.
9. **Repo rules** (modernization) override plan habits: short rewritten handoffs, versioned claim IDs (`v6863.*`) in `SUITE_INTENT` and `CLAIM_MATRIX.md`, no committed raw logs or forbidden evidence, and no test that requires historical files.
10. **Verifiers must match how the target app actually stores data.** Apple Notes keeps the title apart from the body (CORR-01). Each new verifier gets a fixture built from a real read-back of the target app, recorded on the owner's Mac.
11. **A capability being off must stop answers about it, not just reads.** When a capability is off or unavailable, TAI's answer about that domain comes from LocAI's fixed sentence, never from a model drawing on memory or history (CORR-03 pattern; apply it to every new reader and to remote).
12. **Existence checks distinguish "gone because we deleted it" from "unknown"** (CORR-02).
13. **Cloud environment:** session-pinned `claude/...` branch, no rebase or force-push, pinned Swift 6.2 with the GPG check, `npm ci` with postinstall.

---

# 1. Executive intent

**Product thesis: first make TAI's everyday path fast and trustworthy (the audit's message: a smaller, exceptionally reliable everyday path), then make him available wherever the owner is: from the iPhone or Watch over the owner's private Tailscale network, and on his own schedule through owner-approved triggers and a free, on-device morning brief, all under the v6.8.6.2 capability contract, with nothing exposed to the public internet. Underneath, TAI gets sturdier: Qwen survives cancellations, recognized questions are answered at full speed, read consents persist until revoked, and TAI's settings become first-class spaces.**

## Locked direction (to be detailed at freeze)
1. **Foundations and hardening** (Gate A): Qwen cancellation hardening; the audit's A01, A03 and A04 fixes; everyday latency; TAI's voice (warm start, no mid-reply voice switching, a speed slider, the saved-voice fix); mic choice reclassified with a `configure` effect class.
2. **Host-first reads and standing read consents** (Gate B).
3. **Test Lab navigation restructure**, with Native capabilities moved into Test Lab (Gate C).
4. **Remote TAI over Tailscale** (Gate D), preceded by the audit's A02 launcher boundary.
5. ~~App Intents~~: **moved to v6.8.6.4** (Gate E is now a stub). The iPhone/Watch shortcut covers presence for the trip, and the audit's hardening takes App Intents' place in this build.
6. **iPhone and Watch presence through owner-built shortcuts** that call Remote TAI (Gate F).
7. **Triggers and the morning brief** (Gate G).
8. Smoke panel grouped by section (Gate S), closeout (Gate H), qualifier runbook.

## Not in scope
App Intents (v6.8.6.4); Mail, Reminders and Contacts readers; the trip resolver; library retrieval; routing shortcut file outputs; model-callable create tools (all v6.8.6.4) · browser or desktop hands, the agent node (v6.8.7) · missions, Home Assistant (v6.8.8) · any spend · a native iOS app · public internet exposure (Tailscale Funnel or similar) · macOS 27 features · TAI's own email alias (an owner decision, later).

---

# 2. Gate 0 — Baseline, inventory, decisions

1. Confirm `main` is the v6.8.6.2 merge; fill every placeholder; branch from it; bump to 6.8.6.3 and create the release manifest (keep preflight green).
2. **Inventory** (`GATE_0_INVENTORY.md`):

| Area | Find |
|---|---|
| Qwen worker | cancellation path, the 2 s grace stop, `status.cancels` records, prefill vs decode cancellation, worker restart |
| Voice | the "Use as TAI's voice" path, voice-engine selection, saved Qwen voice storage, and what falls back to the Apple default |
| Capabilities | v6.8.6.2 `contracts/capability.ts`, `capabilities/{policy,declared,resolve,dispatch,phase2,verify,appleTools,personaFacts}.ts`; the `mic.choose` record |
| Calendar routing | `calendarReadRequest`, `calendarRange`, D-19 (held Apple calendar answers), `offeredToolNames()` |
| Consent | launcher consent ledger (`consent.mjs`): `calendar-read` expiry rules; every sense's consent kind and lifetime; the owner decision on standing consents |
| Test Lab | header pills (TAI Companion, TAI Tuning), TAI Tuning areas (Voice calibration, Personality, What TAI can do, TAI Activity, Diagnostics, Appearance, Senses PLANNED, Intelligence PLANNED), the TAI Experiment left pane's visual settings, the saved-appearance store |
| Decision Lab | the Native capabilities space: components, consumers and links |
| Network | launcher bind addresses, the **loopback guard** (where, what it checks, which routes), CORS, the dev server and production serving, every service port |
| Background | Background Presence, timers, launchd usage, what runs when no window is open |
| Senses app | bundle layout, build script (`swiftc`), signing, `Info.plist`, notification permission |
| Activity Ledger | `scripts/tai-store/activity.mjs`: origin fields for recording remote, trigger and intent sources |
| Audit A01 | `capabilities/dispatch.ts` per-capability serialization (around L245–252) and the duplicate check's position relative to the wait |
| Audit A02 | `scripts/dev-local.mjs` route table (around L945): which routes have ingress checks; `/bench/input` reads |
| Audit A03 | `capabilities/phase2.ts` ledger append retry (around L100) and what happens after three failures |
| Audit A04 | `cloudPrefs.ts` defaults and parse-failure behavior; `brains/cloudPrompt.ts` (memory and sense text in the cloud lane) |
| Latency | per-turn routing ms, Qwen prompt tokens and prefill ms, the hybrid path's Apple summary wait (`hybridBrain.ts` around L167), TTS start ms |
| Voice | TTS engine warm-up and model load timing; the fallback-to-Apple path; `speechSegments.ts` (sentence queue); `ttsClient.ts` (per-segment WAV); the Qwen `instruct` field; playback path |
| Smoke panel | the retained v6.8.6.2 panel: its structure, checks and export, to repurpose (§10) |

3. **Decisions to record** (`PROGRESS.md`, plus the owner register where binding): the remote transport (§6.1); the App Intents spike outcome (§7.1); where trigger schedules live; the morning-brief delivery channels.

---

# 3. Gate A — Foundations

## 3.1 Qwen cancellation hardening
- **Problem (v6.8.6.2 Round 1):** a cancelled generation that outlives the 2 s grace stops the owned worker, so Qwen becomes "unavailable" mid-session. Overlapping cancels (barge-in, scripted turns) made this frequent. Triggers will multiply generations.
- **Direction, finalized from `{{QWEN_CANCEL_EVIDENCE}}`:**
  - cancellation that is cooperative at the next token in decode, and bounded during prefill (the worker finishes or aborts the prefill chunk rather than being killed);
  - at most one in-flight generation per session; a new request supersedes the old one cleanly instead of stacking cancels;
  - the worker stop stays as a last resort, but a stopped worker restarts automatically and quietly, and TAI says one plain line only if a reply was lost.
- **Acceptance:** 20 rapid barge-in cancels across prefill and decode with zero worker losses (fixture plus owner smoke); records name every cause.

## 3.2 The saved-voice bug (if `{{VOICE_BUG_STATUS}}` is open)
- **Reported:** in Voice Calibration's design studio, a saved Qwen voice → **Use as TAI's voice** → TAI's voice resets to the Apple system default.
- Find where the selection is lost (engine selection, voice-id persistence, validation fallback, or the engine being unavailable at apply time). Fix the cause. If the Qwen engine is unavailable, TAI says so and keeps the chosen voice pending; it never silently swaps to a different voice.
- **Acceptance:** apply a saved voice → TAI speaks in it in conversation, after reload, and after a LocAI restart. This also closes v6.8.6.1's pending owner item "generated Qwen voice in conversation."

## 3.2b TAI's voice (owner reports, v6.8.6.2 era)
1. **No more Apple-then-Qwen.** Today a Qwen voice loads lazily, so TAI starts in the Apple system voice and switches halfway through the first or second reply.
   - **Warm start:** when a Qwen voice is selected, and at LocAI start when it already is, load and prewarm the Qwen TTS model before the first reply.
   - **Never switch voices inside a reply.** If the chosen voice isn't ready when TAI speaks, LocAI shows the text with a "TAI's voice is warming up" chip and waits at most an owner-set limit (default 3 s); TAI then speaks in the chosen voice, or stays silent with the text shown. The Apple voice is never used as a stand-in unless the owner explicitly picks "Use the Apple voice while warming up".
   - Readiness shows in TAI Voice and in Diagnostics.
2. **A speed slider** in TAI Voice: 0.75× to 1.5×, default 1.0×, applying to every engine.
   - Apple voices use their native rate.
   - Qwen audio is time-stretched at playback with pitch kept (VERIFY: AVAudioUnitTimePitch or the playback path's equivalent).
   - Where the Qwen model honors pace instructions, the `instruct` field may also carry the pace; measured, not assumed.
   - Applies live to the next sentence; persisted.
3. **Shorter gaps between sentences.** Speech is already queued sentence by sentence as text streams; with Qwen, each sentence waits for its whole clip to be generated.
   - Measure the gap between sentences, then reduce it: synthesize sentence N+1 while N plays (pipelining), and stream audio chunks if the Qwen TTS runtime supports it (VERIFY).
   - Target: no gap over 400 ms between sentences on the owner's Mac.
4. **Accents:** no build work. The owner can make a British voice today with the v6.8.6.1 clone flow and a clean clip of a British speaker he has the rights to use (§13). A second engine (for example Kokoro, which ships British English voices) stays a carry-forward option, decided by owner listening.

## 3.3 A `configure` effect class
- Add `configure` to the effect classes: it changes LocAI's own settings only (TAI's mic, voice, switches), never the outside world. Policy: free. **Not recorded in TAI Activity** (reconsider if the owner wants a settings history). Not verified; no chip.
- Reclassify `mic.choose` and any similar code-declared capability from create to configure (Gate 0 lists them).
- Update the policy table, persona facts and the "What TAI can do" view.

## 3.4 Audit hardening (from the independent audit's checkpoint 1; required before remote access and triggers)
- **A01, dispatcher serialization.** Today two or more waiters on the same capability can all start together when the first finishes, and the duplicate check runs before the wait.
  - **Fix:** a properly chained queue per capability id (strict one-at-a-time where declared), with the policy, readiness and duplicate checks re-run immediately before each queued run executes.
  - **Test:** three controlled executors (hold A, queue B and C, release A); maximum concurrency is exactly 1; a duplicate queued behind its original is stopped. No real calendar writes.
- **A03, the Activity Ledger guarantee.** Today, after three failed appends, phase 2 can continue with no durable activity entry.
  - **Fix:** write a durable **pending action** record before execution and complete it afterwards; on restart, LocAI recovers pending records without repeating the action; a recording failure is visible (a chip on the turn and an Activity banner), never silent.
  - **Test:** a successful fixture action with three failed appends, then restored storage, recovers the entry with no re-execution.
- **A04, cloud settings fail closed.** Today Apple Cloud and automatic escalation default to on, including when settings can't be read.
  - **Fix:** keep intentional saved choices; unreadable or corrupt settings disable cloud escalation until the owner resolves them (plain banner).
  - **Add an explicit Zero-egress mode:** one switch that guarantees no cloud lane runs, shown in "What TAI can do" and in Diagnostics.
  - **Test:** cloud disabled plus simulated storage failure produces no cloud request.
- **A02** is fixed at the start of Gate D (§6.0), and **A05** in Gate B (§4.2).

## 3.5 Everyday latency
The audit's reading of v6.8.6.2 records, confirmed by Round 3's own measurements:
- Qwen turns spend about 5.3 s in prompt processing plus about 1.5 s in routing.
- First audio: small talk 9.9 s, a calendar question 8.5 s (Apple, then Qwen), Apple calendar answers 3.8–4.5 s.
- The dispatcher adds under 1 ms, so the delay is elsewhere.

**Work:**
1. **Trim and reuse Qwen's prompt.** Measure prompt tokens per section; reuse a stable cached prefix (persona and capability facts) across turns if the Qwen runtime supports prefix caching (VERIFY); cap history by tokens, not turns.
2. **Cut routing time.** Recognized intents take the deterministic fast path; the router model runs only when needed; the decision can start while speech is still being finalized.
3. **The hybrid path's Apple summary** (`hybridBrain.ts`): reuse it across turns instead of awaiting a fresh one; measure net benefit.
4. **Speech start:** covered by §3.2b's warm start and pipelining.

**Targets** (owner Mac, recorded per turn):
- first audio at or under 2.5 s for Apple-answered and host-rule turns;
- at or under 4.5 s for typical Qwen turns;
- no regression on any v6.8.6.2 row.

The owner's existing exports (benchmark record, stall report) are the baseline.

---

# 4. Gate B — Standing read consents and host-first reads

## 4.1 Standing read consents (owner decision `{{STANDING_CONSENT_DECISION}}`)
- Each read sense (calendar read, Spotlight folders, and future readers) gets a **persistent** LocAI consent: on until the owner turns it off. It survives restarts and new days.
- **Always visible:** per sense, macOS permission (granted / denied / not asked), LocAI consent (on / off / since when), last used.
- **One-tap revoke** in Native capabilities (§5.2) and in "What TAI can do".
- **Unchanged:** create, send and delete consents keep their current per-use or bound grants. Persistence applies to reads only.
- **Migration:** existing temporary read grants convert only by explicit owner action (one "Keep this on" tap), never automatically.

## 4.2 Host-first reads
- When LocAI deterministically recognizes a read request (today: `calendarReadRequest`; the pattern is general), the **host** performs the governed read through the dispatcher **before** the model runs, and hands the brain a compact result.
- The Apple brain then answers from data it already has: **streaming restored** for these turns, and v6.8.6.2's D-19 hold no longer applies to them.
- The model's own tool calling remains for requests LocAI does not recognize (only if `{{AFM_TOOLS_PROVEN}}`; otherwise those fall back to Qwen exactly as in v6.8.6.2).
- Receipts show `read: host-first` versus `read: model-tool`.
- **Audit A05, exact date scope:** for recognized date questions, the host supplies the exact interval and the answer is held to it. A reply guard checks every date and weekday the answer states against the read's interval and each event's own day, beyond today's month and year checks. A mismatch corrects the reply or re-asks, and is recorded. Fixture: distinct events on adjacent days; "tomorrow" excludes the next day in both the read and the reply.
- **Acceptance:** a calendar question's time to first audio is at least as fast as v6.8.6.1's Qwen path, and faster than v6.8.6.2's held Apple answer (smoke measures both).

---

# 5. Gate C — Test Lab navigation restructure (owner request)

## 5.1 Header pills
The Test Lab header row becomes TAI's settings home:

> **TAI Companion** · **TAI Voice** · **What TAI can do** · **TAI Activity** · **TAI Diagnostics** · **Native capabilities**

- **TAI Voice** is today's Voice calibration, and is the landing view of what used to be TAI Tuning (the "TAI Tuning" pill is retired).
- **Removed:**
  - **Personality** (redundant: personality is chosen from the siderail);
  - **Appearance** (saved appearances move to the TAI Experiment left pane, under visual settings);
  - the **Senses PLANNED** and **Intelligence PLANNED** placeholder pills (pills that lead nowhere are fake controls).
- Existing deep links and saved navigation state map to the new pills; nothing 404s.
- The pills follow the design system's pill hierarchy: no wrapping, one selected state, and responsive behavior at 1440, 800 and 390 px (the row scrolls inside itself; it never overflows the page).

## 5.2 Native capabilities moves to Test Lab
- Moved from Decision Lab, not copied: one component, one consent source. Decision Lab keeps a small link to the new home.
- It becomes the **senses and permissions** home, showing for each sense: macOS permission, LocAI consent (standing or per-use), last used, and one-tap revoke. Remote-access state (§6) shows here too.

## 5.3 Saved appearances
They move into the TAI Experiment left pane's visual settings, with no data loss (migrate the existing store; test it).

**Design rules:** as in v6.8.6.2 §14 (no orphaned text, no big white cards, pill hierarchy, disciplined glass, both themes, three widths, reduced motion), with real browser screenshots of every changed surface.

---

# 6. Gate D — Remote TAI over Tailscale

## 6.0 First: one launcher ingress boundary (audit A02)
Today newer TAI routes have their own guards and older routes have no common ingress check; `/bench/input` reads any qualifying text file inside the source root. Before any remote work:
- one common request boundary for **every** launcher route (origin, Host and Origin header checks, client credentials), keeping each route's stricter checks;
- `/bench/input` limited to approved inputs;
- fixture tests: a harmless canary file outside the approved inputs is unreachable; foreign Host and Origin headers are refused; missing client credentials are refused.

Gate D's remote work starts only when §6.0 passes.

## 6.1 Transport (decided at Gate 0; preference stated)
**Preference: `tailscale serve`** on the Mac mini, proxying HTTPS on the tailnet to LocAI's local port.
- **Why:** LocAI keeps listening on loopback only (the guard stays); Tailscale provides HTTPS with a real `*.ts.net` certificate, which iPhone Safari needs for microphone access and secure contexts; and only devices on the owner's tailnet can reach it.
- **VERIFY:** how `serve` presents requests (they arrive from loopback) and which identity headers it sets (`Tailscale-User-Login` and similar), and whether serve strips client-supplied copies.

**Never:** Funnel or any public exposure; binding LocAI to `0.0.0.0`; trusting a header a client could forge.

## 6.2 Loopback guard redesign
Because serve-proxied requests arrive from loopback, "from loopback" alone can no longer mean "the owner at the Mac." The guard distinguishes three origins:

1. **local:** a direct loopback request with no Tailscale proxy markers. Unchanged.
2. **remote:** a serve-proxied request, accepted only when Tailscale's identity matches the owner's tailnet login (configured) **and** it carries a valid LocAI **device pairing** credential (§6.4).
3. **rejected:** everything else.

Remote requests can reach only the **remote surface** (§6.3) and its APIs. Every other route (Hub, spending, model accounts, Settings, Self-Build, file system) is refused remotely. The route allowlist is code-declared and tested.

## 6.3 Remote surface (v1)
A focused TAI page for the phone, not the whole of LocAI:
- the TAI conversation, by text or iOS dictation, with spoken replies played in the phone's browser when the owner turns that on (VERIFY audio playback from Mac-generated TTS; otherwise text only, and say so);
- pending approvals (send and delete ask exactly as at home);
- TAI Activity and "What TAI can do" (read-only, except switches, which need the pairing);
- **Stop**: halt TAI's current work at once.
- **Senses that look at the Mac** (screen, camera) are off remotely by default. An owner switch can allow them; when on, every such reply is labeled "on your Mac".
- Remote origin is recorded on every turn receipt and Activity entry.

## 6.4 Pairing and control
- **Pair a device:** on the Mac, Native capabilities → Remote access → "Pair a device" shows a short code or QR. The phone enters it once and receives a device credential, stored in the phone browser's storage and revocable per device.
- **Remote access is off by default.** A master switch on the Mac, plus "Turn off remote access" on the remote page itself (the owner can kill it from the phone).
- Rate limits; device list with last seen; revoke.
- **Acceptance:** with remote off, nothing is reachable. A non-owner tailnet identity is rejected. A forged identity header from a local process doesn't count as remote auth. A revoked device is refused at once.

---

# 7. Gate E — App Intents: MOVED TO v6.8.6.4
Moved to make room for the audit hardening (§3.4) and latency work (§3.5) without growing the build. The spike-first design below carries over unchanged to v6.8.6.4.

# 7-archived. App Intents design (for v6.8.6.4)

## 7.1 Spike: can a `swiftc`-built bundle publish intents?
App Intents normally rely on metadata that Xcode generates at build time. LocAI Senses is built with `swiftc`.

1. Build a minimal intent into a test bundle using the build script plus whatever metadata step is available without Xcode (VERIFY: whether `appintentsmetadataprocessor` or an equivalent ships with the Command Line Tools).
2. On the owner's Mac, check whether Shortcuts and Spotlight list the intent.

**STOP and report** if discovery fails. The planner and owner decide between installing Xcode for builds, deferring App Intents, or another route. Do not hack around it.

## 7.2 Intents (if the spike passes)
In LocAI Senses:

| Intent | Effect |
|---|---|
| **Ask TAI** (text parameter) | Returns TAI's reply; spoken by Siri where the system does that |
| **Take minutes** / **Stop minutes** | Starts or stops scribe |
| **Open TAI** | Brings LocAI's TAI to the front |
| **What's next** | A host-first read of the next calendar items (if calendar read consent is on) |

- Every intent executes through the same dispatcher and policy. An intent never bypasses approval; a create, send or delete requested through an intent asks in LocAI, never auto-confirms.
- Intent origin is recorded on receipts and Activity entries.
- Available from Mac Siri, Spotlight, Shortcuts on the Mac, and any key or Action-style trigger the Mac supports.

---

# 8. Gate F — iPhone and Watch presence (no iOS app)

- An owner-built iPhone shortcut, **"Ask TAI"**, takes dictated or typed text, sends it with **Get Contents of URL** to Remote TAI's ask endpoint over Tailscale (with the device credential), and speaks or shows the reply. It runs from Siri on the iPhone, the Action button, the Watch and widgets.
- **Endpoint:** a remote-surface route returning a short text reply plus a link to the full turn. It is governed exactly like the remote page. Anything needing approval returns "Waiting for your approval in TAI" with a link, never auto-approved.
- **VERIFY:** that iPhone Shortcuts can reach the tailnet host while Tailscale is connected; the credential header approach; Watch support for the shortcut.
- The plan ships the recipe (VERIFY against real action names, with an owner screenshot check before freeze), and the app checks the shortcut works through a test ping visible in Native capabilities → Remote access.

---

# 9. Gate G — Triggers and the morning brief

## 9.1 Triggers
- **Kinds (v1):**
  - **schedule** (time of day, weekdays);
  - **calendar-relative** ("30 minutes before an event with X", using the standing calendar read);
  - **external**: an authenticated call from an owner shortcut or App Intent, sharing the pairing credential model.
- **Each trigger is an owner-created record:** what starts it; what TAI does (a capability, or a short instruction to TAI); quiet hours; and the delivery channel (Mac notification, a spoken line when the owner next speaks to TAI, remote page badge).
- **Requires §3.4 first.** Triggers act unattended, so A01 (queueing), A03 (durable recording) and A04 (fail-closed cloud) must pass before any trigger runs.
- **Triggers are zero-egress by default:** no cloud lane runs from a trigger unless the owner turns it on for that trigger.
- **What triggers may do:** read capabilities, plus create capabilities the owner set to "run freely". Send and delete never run unattended; they become pending approvals. Spend is impossible.
- Everything runs through the dispatcher with origin `trigger:<id>` on receipts and Activity entries; verification and memory as usual.
- **Requires LocAI running.** The Mac mini is always on; Background Presence status is shown on each trigger. If LocAI was down at a scheduled time, the trigger reports "missed" on the next start; it never stacks catch-up runs.
- **UI:** a Triggers section in "What TAI can do" (create, pause, delete, last run, next run).

## 9.2 Morning brief (a built-in trigger, off until the owner enables it)
- **At the owner's chosen time:** the host gathers (all host-first, all reads): today's calendar, weather for the owner's location, TAI Activity follow-ups (unverified items, pending approvals), and anything carried from yesterday's verified outcomes that has a date today.
- **Written by the on-device Apple model,** free. Bounded input; if it would exceed the context, the host summarizes per section first. No cloud unless the owner explicitly turns on "Think harder" for the brief.
- **Delivered:** a Mac notification (VERIFY: notification permission for LocAI Senses), the remote page, and spoken by TAI when the owner first addresses him that day (one line plus "Want the rest?").
- **v6.8.6.4 extends it** with Mail, Reminders and trip items; the brief's structure is designed to accept sections from new readers without a rewrite.

---

# 10. Gate S — Smoke panel (grouped), then STOP

**Repurpose the retained v6.8.6.2 smoke panel** (the owner kept it through v6.8.6.2's closeout for punch-list items); don't build a new one.
- Retitle it "v6.8.6.3 Smoke (temporary)".
- Keep its runner, export, Copy/Save, owner-answer and dependency-blocking machinery.
- Retire the v6.8.6.2 checks once any closeout punch-list items are resolved and recorded (record their final state in `PROGRESS.md` first).
- Add the sections below, **grouped** so a failure in one section doesn't force re-running others:

- **A. Foundations:** Qwen rapid-cancel endurance; saved voice applied and surviving a restart; mic choice absent from Activity.
- **A2. Hardening:** A01 three-waiter concurrency (fixture, run on the Mac); A03 recording-failure recovery with no re-execution; A04 corrupt cloud settings produce zero cloud requests; Zero-egress mode on means no cloud lane under any prompt.
- **A3. Latency:** the five-turn set from v6.8.6.2 plus two Qwen turns; first audio against §3.5's targets, with routing, prefill and TTS-start broken out.
- **A4. Voice:** first reply in the chosen Qwen voice from a cold start (no Apple voice); no mid-reply switching; the speed slider at 0.75×, 1.0× and 1.5×; the longest gap between sentences.
- **B. Reads:** standing consent survives a restart; revoke works at once; host-first calendar answer streams; time-to-first-audio comparison; the model-tool path (if proven) unchanged.
- **C. Navigation:** each pill; Personality and Appearance gone; saved appearances in the left pane; Native capabilities in Test Lab; deep links map.
- **D0. Launcher boundary (A02):** the canary file, foreign headers and missing credentials are all refused.
- **D. Remote** (on the iPhone, over **cellular**, Wi-Fi off): pair; converse; an approval round trip; Stop; remote kill switch; revoke a device; a non-owner and a forged-header request are rejected (scripted on the Mac); look-senses off remotely.
- **F. iPhone and Watch:** the Ask TAI shortcut from iPhone Siri, the Action button and the Watch.
- **G. Triggers:** a schedule trigger fires; quiet hours hold; a missed run is reported; a send-class trigger becomes a pending approval; the morning brief arrives in all three channels.
- **Z. Leftovers:** nothing in flight, no pending trigger runs, no paired test devices left.

Each check is dry-run against the fixture launcher first (§0.3). Prerequisites are checked by the app and reported as Blocked. Each section is re-run on its own.

**STOP** after Gates A–G; the owner runs sections in any order and pastes results back. Correctives may at most twice re-run only the failed sections.

---

# 11. Gate H — Closeout

As in v6.8.6.2: remove the panel; rewrite the handoffs (not append); changelog; the owner decision register (remote transport, standing consents implemented, `configure` class, trigger rules); typecheck, build and focused tests only; record the frozen SHA, tree and fingerprint; qualifier runbook. **STOP.**

---

# 12. Phase 2 — Qualifier

v6.8.6.2's runbook carries over unchanged: literal steps, NOT RUN = FAIL, BLOCKED is never PASS, preflight first, full uncached grid, per-suite timing, failure register, records only. Corrective protocol unchanged.

---

# 13. Owner prerequisites (before Gate S; the planner walks the owner through these)

1. **Tailscale** on the Mac mini, iPhone and laptop, all signed in to one tailnet. Enable MagicDNS and HTTPS certificates in the Tailscale admin console.
2. **Mac mini always reachable:** no sleep, wake for network access, restart after power failure; Screen Sharing on (the manual fallback).
3. **Test over cellular** before the trip.
4. **Build the iPhone "Ask TAI" shortcut** from the frozen plan's recipe, after it has been verified against real action names.
5. **Optional British voice:** find a clean 10–30 second clip of a British male speaker you have the rights to use, such as a friend who agrees, your own recording, or a public-domain reading (LibriVox recordings are public domain; pick a reader whose voice you like). Never clone a real public figure or celebrity. Then run it through the v6.8.6.1 voice clone flow; no build is needed.
6. **Send the auditor's requested records** (benchmark export, a stall report, a Hub/Roundtable usage export) if you want the audit's final report before this plan freezes.

---

# 14. Risks

| Risk | Guardrail |
|---|---|
| Remote or triggers built on unhardened foundations | §3.4 is a hard prerequisite for Gate D's remote work and Gate G; §6.0 (A02) before any remote route |
| Latency work regresses correctness | Targets are measured per turn; every v6.8.6.2 parity and smoke check stays green |
| Remote access exposes LocAI | Tailscale only, no Funnel, loopback bind kept; owner identity plus device pairing; remote route allowlist; off by default; kill switch on both ends; forged-header test |
| App Intents won't publish without Xcode | Spike first; STOP on failure; no hacks |
| Triggers act unattended | Only reads and run-freely creates; send and delete become pending approvals; spend impossible; quiet hours; missed runs never stacked |
| Standing consents feel invisible | Always shown per sense, with last used and one-tap revoke; migration only by explicit owner tap |
| Qwen instability under triggers | Gate A first; endurance smoke |
| Navigation restructure breaks links or loses data | Link mapping and appearance-store migration tests; screenshots |
| Smoke rounds drag on | Grouped sections re-run independently; fixture dry-runs; machine-checked prerequisites |

---

# 15. Carry-forward

**v6.8.6.4 Knowing:** **App Intents** (spike-first design in §7-archived) · Mail, Reminders and Contacts readers (standing read consents) · trip resolver · library retrieval reusing Projects and Roundtable indexing · routing shortcut file outputs onward · model-callable create tools (if tool calling proved reliable) · new brief sections · optional TAI email alias.
**v6.8.7 Hands · v6.8.8 Missions and Home · v6.9 TAI is the front door.** Unchanged in shape.

---

# 16. Finalization checklist (planner, after v6.8.6.2 merges)

- [ ] Fill §0 placeholders from v6.8.6.2's final records.
- [ ] Revise Gate B if Apple tool calling did not prove out.
- [ ] Specify Gate A's Qwen fix from the cancellation evidence; drop §3.2 if the voice bug was fixed.
- [ ] Confirm the standing-consent wording from the decision register.
- [ ] Verify the iPhone shortcut recipe and any Mac shortcut steps against the owner's screenshots.
- [ ] Complete the Tailscale walkthrough with the owner.
- [ ] Fold in the audit's final report (any changes to A01–A05, new findings) and the owner's latency exports.
- [ ] Confirm the retained smoke panel's state at v6.8.6.2 closeout.
- [ ] Re-estimate size; confirm with the owner that nothing beyond this scope crept in.
- [ ] Change status to **FROZEN — implementation authorized**.
