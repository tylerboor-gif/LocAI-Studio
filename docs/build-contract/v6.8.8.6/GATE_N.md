# Gate N (session 3): the timing carries from session 2

Kickoff: [SESSION_3](SESSION_3.md), section "Gate N". Branch `claude/exciting-lovelace-bouhrn`. Commit `9b9165cc`, pushed with `[skip ci]`.

**Nothing in this gate has run on the CI Mac yet.** Everything below was run in the container only. The Swift change (`NotifyModule.swift`) was not compiled: no Swift on Linux. Cost for Ty: $0; 0 private-cloud calls.

## N1: clicking a notification opens Today
How it travels:
1. **Senses** (`scripts/tai-native/Senses/NotifyModule.swift`, notify module version 3): the notification centre delegate (`didReceive`) sends a `clicked` broker event with the notification id. It is set at module init; before, only `willPresent` was handled, so macOS brought Senses forward and it has no window.
2. **Launcher** (`scripts/tai-standing/notifyClicks.mjs`, wired in `locai-tai-services.mjs` and `scripts/tai-standing/service.mjs`): keeps the click; brings the page's browser forward (`open -a <browser>`) when a page is alive and has named its browser; with no page alive, opens LocAI's page at `?open=tia-today`. The route is `GET notify/clicks` (guarded).
3. **Page** (`src/utils/tai/standing/client.ts` `notifyClicksPoll`, `live.ts`, `src/App.tsx`): the standing layer polls at start-up and on focus / visibility, and calls `openToday`; `App.tsx` reads `?open=tia-today` once per page load and starts on Today. Each click opens Today once.

## N2: a deleted or moved event's old notification never fires
`dueClock.createDueClock.sync` reconciles what macOS still holds (the notify module's new `pending` operation) with what the read finds, at start-up and at each read (`staleNative`). Only this source's `cal:` / `rem:` backups are touched; never `speakup-` lines. A moved one is shown again under the same id (replaced); a listing that failed changes nothing. This closes GATE_B's question 2.

## N3: every notification is a row in TIA Activity
`src/utils/tai/standing/notifyActivity.ts`: what, when, why she spoke; one row per notification (deterministic ids that pass the Activity store's `^act-[a-z0-9-]{4,80}$`, so a reload makes no second row); a withdrawn backup is a note on its row. They stay outside the consent ledger. A down store never fails a notification. A Mail row is a count only.

## N4: her brains know she can make reminders
`src/utils/tai/capabilities/capabilityList.ts` gains `sense.reminders.read` and `sense.reminders.create` (and their short words for when they are off).

**This changes every brain's fixed instructions.** Character counts, before and after:

| Where | Before | After |
|---|---|---|
| `lc.can` (the "she can" line) | 1,547 | 1,703 |
| Deep-seat fixed system prompt | 3,352 | 3,508 |
| Prompt-layer fixture, everything-on fixed layer | not recorded as a number (bound 3,000) | 3,086 |
| Prompt-layer fixture, fixed + slow | not recorded as a number (bound 3,400) | 3,526 |

Each rise is 156 characters (the two new phrases). The two prompt-layer bounds in `tests/live-session/v6874-prompt-layers.ts` were raised from 3,000 / 3,400 to **3,200 / 3,600** (the bound still guards against growth; the layer was 4,900 before Gate 2 of v6.8.8.4).

## N5: the calendar read-back's "not found"
`src/utils/tai/senses/calendarIntent.ts` has the fix session 2 made for reminders: once the check finished within the wait, the Activity entry's own outcome decides (verified, not found, not yet); "unverified" with a "Not found" reason is said as not found, not as "I haven't confirmed it yet".

## Tests
See `docs/TEST_DISPOSITION.md`, section "v6.8.8.6 session 3, Gate N".

| File | Proves | Result |
|---|---|---|
| `tests/live-session/v6886-s3-gate-n-notify.ts` | Reconcile (also after a reload), `onNative` events, Activity rows, `recordNativeEvent`, `capabilityList` reminders, the calendar read-back | Written in this gate; run by the CI Mac |
| `scripts/tai-standing/notifyClicks.test.mjs` | Click routing with an injected clock and `open`; the standing route | Written in this gate; run by the CI Mac |
| `scripts/probe/notify-0.test.mjs`, `scripts/tai-native/reminders-create.test.mjs`, `tests/live-session/v6886-s2-gate-b-reminders.ts`, `tests/live-session/v6874-prompt-layers.ts` | Rewritten (rule 19): notify manifest version 3 with `pending`; prompt-layer bounds | Written in this gate; run by the CI Mac |

## Not covered here, and why
The Swift side of the click (`didReceive`, `pending`); the `clicked` event's route in `locai-tai-services.mjs` (no fixture broker sends it); `App.tsx`'s `openRequest` (only `app-root.tsx` can mount `App` in the test runner). All three are for the Mac probe.

## Found while testing Gate C, fixed there
`live.ts` `pollClicks` threw on a clicks body with no `clicks` (an unhandled rejection that ended three mounted tests). It now reads `r?.clicks?.length` and catches; a proof was added to `v6886-s3-gate-n-notify.ts`. See GATE_C.md, "Found and fixed in this gate".

The CI Mac run 47597877795 on 07972bed failed `v6853-tai-host-lifecycle.tsx`, `test-lab.tsx`, `tai-composer.tsx` and `tai-rail-legibility.tsx` because these fixtures counted the click poll (`GET /launcher/tai/standing/notify/clicks`) as a send. The fixtures now list it as a loopback poll, like `remote`, `triggers` and `pocket`. No product code changed.

## Questions for Ty
| # | Question | Default taken |
|---|---|---|
| 1 | The prompt-layer bounds moved from 3,000 / 3,400 to 3,200 / 3,600 for the 156 characters of reminders. Keep the raise? | Keep it |
| 2 | A click with no page open starts LocAI at Today in the browser the launcher chooses. Is that right when two browsers are in use? | Yes: the page's own browser if it named one, else the system default |
