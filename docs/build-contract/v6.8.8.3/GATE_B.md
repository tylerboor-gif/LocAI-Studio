# v6.8.8.3 Gate B - TIA's own tab

**Status: built on Linux, not proven on Ty's Mac.** Builder's commit `0ad209b2` (on top of Gate A). The candidate is the branch tip, named in the builder's report (house rule 14). Gate B moves TIA out of the Hub's Test Lab into a top-bar tab of her own, with her own sidebar. No page was added that did not exist; the pages that were Test Lab's header tabs are now sidebar items, and two of them (Memory, Check-up) were carved out of other pages.

## Ty's steps (about 15 min)

1. **Pull and restart (about 3 min).** Pull the branch tip in GitHub Desktop and restart LocAI. `package.json` and the lock did not change, so no `npm install`.
2. **The new tab.** TIA is the first tab in the top bar. Her sidebar lists, in order: Companion, Today, Activity, Memory (under "TIA"); Abilities, Voice, This Mac (under "Settings"); Desk Lab, Check-up (under "Labs").
3. **Companion.** Open it at your usual window size, and maximised. The big stage should not show a page scrollbar; the conversation and the rails scroll inside themselves.
4. **Mini TIA.** Go to another tab with the stage open, then press Mini TIA's expand. It should take you to TIA › Companion (it no longer opens a big overlay).
5. **Top bar.** On TIA's tab the right-hand chip should read "Private cloud:" and one of "plenty left", "approaching the limit", "limit reached" (or "used N times today" when Apple's own figure cannot be read). Other tabs show session spend as before.
6. **Memory.** Her note to herself is the first thing on the page.

## 1. The nine pages (ids are stable: `tia-…`)

| Page | Id | What it holds |
|---|---|---|
| Companion | `tia-companion` | The stage: the orb, the conversation, the composer, and the left and right rails. Keeps its own header row with the rotating greeting. |
| Today | `tia-today` | Today's brief, what is still open, suggestions, what TIA is working on, what happened since last time. |
| Activity | `tia-activity` | Conversations and what TIA did, with its receipts. No memory panel and no parking simulation any more (Gate C reworks the page itself). |
| Memory | `tia-memory` | What TIA remembers about Ty, with her note to herself first, then the memory list. It was the third panel of Activity. |
| Abilities | `tia-abilities` | What TIA can do, what she may do without asking, her automations and the files she can read. ("What TIA may do without asking" used to be a tab of its own; Gate C merges the two lists.) |
| Voice | `tia-voice` | Calibration, voice engines, how she speaks, the voice studio, voice reliability, rehearsal sessions. |
| This Mac | `tia-mac` | Senses and permissions, remote access, folders. (Gate C moves the model tests out and the desk and Vision settings in.) |
| Desk Lab | `tia-desk-lab` | The hand-tracking workbench. Unchanged. |
| Check-up | `tia-checkup` | The Decision Lab's former "TIA's models" lens: Overview, Health, Skills, Routing, Turns, Workbench. Opens on the tab Ty last used. |

Companion, Today, Activity, Memory, Abilities, Voice, This Mac and Desk Lab share one mount (her stage is never rebuilt when Ty moves between them). Check-up is the models lens on its own mount. A new destination `tia` is first in `GLOBAL_DESTINATIONS` (`src/globalNavigation.ts`); `destinationFor` sends every `tia-…` page to it.

## 2. The Hub after the move

- **Labs** are now Test Bench and Decision Lab. Test Lab is no longer in the Hub's sidebar.
- **Decision Lab is the Governor only.** The lens control is gone; "TIA's models" is TIA › Check-up. Its hover line now reads "The Governor's decisions and their history."
- The Hub's other groups (Work, Global, Manage) are unchanged.

## 3. The builder's call on the retired items

**Out of the UI, not a Retired fold: the experiment lifecycle (owner evaluation, promote, bundle experiments, archive) and the Universal Composer and Radial Send To records are no longer shown; their saved records are untouched.**

Why: TIA is no longer an experiment, and the lifecycle did harm. An archived `tai-companion` record used to unmount her (`TaiAppHost` read it), and with Test Lab gone from the Hub nothing would have been left to restore her. TIA is now always mounted; the records stay in storage exactly as they were saved (a test saves an archived record, opens TIA, and reads the same bytes back). The store code (`utils/testLab/experiments.ts`) is kept.

## 4. Routes and saved navigation (the redirect table)

Nothing 404s. The existing maps were extended (`hostBridge.ts`, `insights/labNav.ts`), plus `retiredLabNavigation` in `App.tsx` for a page restored from a previous session.

| Old | Opens |
|---|---|
| Saved page `hub-test-lab`, or navigating to it | The page for the saved view (`test-lab:view:v1`), by the rows below |
| View `tai-companion`, `tai-today`, `tai-activity`, `tai-memory` | `tia-companion`, `tia-today`, `tia-activity`, `tia-memory` |
| View `tai-capabilities` and `tai-allowed` | `tia-abilities` (`tai-allowed` now resolves to `tai-capabilities`) |
| View `tai-voice`; retired `tai-tuning`, `tai-personality`, `tai-appearance` | `tia-voice` |
| View `tai-native`; `tai-desk-lab` | `tia-mac`; `tia-desk-lab` |
| `tai-diagnostics` (the retired view) | `tia-checkup` |
| Saved page `hub-decision-lab` with the saved lens on TIA's models (the default) | `tia-checkup` |
| Saved page `hub-decision-lab` with the lens on the Governor (`locai:decision-lab:view:v1`) | stays `hub-decision-lab` |
| A request for one of her model tabs (`requestLabView`) | `tia-checkup`, on that tab |
| A Governor request | `hub-decision-lab` (Check-up leaves it waiting) |
| A request for a Test Lab view (`requestTestLabView`) | that view's page |
| An unknown or empty id | `tia-companion` (fixed in `eb83ea15`; see "Found, not changed" 1) |

## 5. Headers

- **Companion** keeps its own header row with the rotating greeting (`TestLabGreeting`, from `welcomeLines.ts`), exactly as before.
- **Every other page** uses the shared `LocalSurfaceHeader`; the in-body `ttune-head` blocks and their "Test Lab · TIA settings" eyebrows are gone. Her pages are chosen in the sidebar, so the header has no tabs, and an empty tab slot is no longer a `tablist` (it is hidden from assistive technology).

## 6. Mini TIA's expand

The "expanded" overlay (`TaiCompanion` `mode === 'expanded'`, its Expand and Collapse buttons, its Escape key) is gone. Mini's restore button puts her back on her stage when the Companion page is showing; when it is not, it asks the app to open TIA › Companion (`onOpenCompanion`), and she returns to the stage when the page shows. Mini's placement did not change.

## 7. The big stage no longer scrolls

**Cause (measured, not guessed).** The conversation is positioned `bottom: -8px` in `71-v6852-void.css`, a deliberate overhang. The stage's pane (`main.tl-workspace.tl-stage-host[data-tl-scroll]`) was therefore 8 px shorter than its content at 1440 × 770, 1440 × 900, 1920 × 950 and 2560 × 1310, and the pane was a scroller, so it scrolled by 8 px. The 560 px floor in `76-tai-workspaces.css` that the plan suspected never applied: the panel is portaled through a `display: contents` slot, so the floor was not in the layout chain.

**Fix.** The pane is no longer a scroller in the bounded layout (`76-tai-workspaces.css`), so the overhang is clipped instead of scrolled. Her conversation and rails still scroll inside themselves. The boot check (`scripts/boot-check.mjs`) now measures the stage at four sizes and fails on a scrollbar at any of them. The four measured lines from this gate's run (the `--pre-push` boot check, Linux, headless Chromium):

```
ok   TIA › ◉ Companion · stage at 1440 × 900 screen (1440×770): pane 569px, stage 569px, no scrollbar
ok   TIA › ◉ Companion · stage at 1440 × 900 window (1440×900): pane 699px, stage 699px, no scrollbar
ok   TIA › ◉ Companion · stage at 1920 × 1080 screen (1920×950): pane 749px, stage 749px, no scrollbar
ok   TIA › ◉ Companion · stage at 2560 × 1440 screen (2560×1310): pane 1109px, stage 1109px, no scrollbar
```

The whole boot check: 63 views visited, 0 failed, 0 problems.

## 8. The top-bar chip

On TIA's tab the spend chip is replaced by `TiaQuotaChip`: "Private cloud: plenty left", "approaching the limit", or "limit reached"; when Apple's own figure cannot be read it falls back to LocAI's count ("used once today", "used N times today"). It reads the same quota as the rail's line (`brains/pccQuota.ts`) and follows it without a reload. She costs nothing in money, so no dollar figure is shown.

## 9. Screenshots

**Not in git (house rule 8).** The "after" sets are on the build machine only and will be remade for the pull request at Gate Z. **No "before" set was made:** the container could not hold two builds (it was killed once by parallel builds), and a "before" would have needed a build of the old commit.

## 10. Tests

New (behaviour only; no test reads a document):
- `tests/mounted-ui/v6883-gate-b.tsx` (3, registered in `src/utils/bench/suites.ts`): `tiaQuotaWords` for every level and for LocAI's count; the chip names the private cloud, shows no money, and follows a "limit reached"; `LocalSurfaceHeader` with no children is not a `tablist` and with tabs it is.
- In `tests/mounted-ui/v6863-test-lab-nav.tsx` (rewritten for the new navigation): the nine pages in order with their ids and labels; `destinationFor` for each; every current and retired view id to its page (`tai-allowed` to Abilities, `tai-diagnostics` to Check-up); the sidebar mounted with `destination="tia"` lists the nine pages in order, marks the open one and opens each by its id; Test Lab is not in the Hub's Labs.
- In `tests/mounted-ui/app-root.tsx` (the only test that can mount `App`): saved `hub-test-lab` with each saved view key, saved `hub-decision-lab` on each lens, and requests from other pages (`requestTestLabView`, `requestLabView`) open the right page.
- In `tests/mounted-ui/v6872-insights-lens.tsx`: Check-up has no lens control and takes a pending request for her tabs (and one made before she mounts); a Governor request is left waiting; `labPageFor`; the Decision Lab is the Governor with no lens control.
- In `tests/mounted-ui/test-lab.tsx`: an archived `tai-companion` record does not unmount TIA, the lifecycle controls are absent, and the saved record is read back byte for byte; a corrupt record neither blocks her nor is overwritten.
- In `tests/mounted-ui/tai-companion.tsx`: no Expand button, no overlay, Escape changes nothing; Mini's restore calls `onOpenCompanion` when the Companion page is not showing.
- In `tests/mounted-ui/tai-memory-panel.tsx`: her note to herself is the first block, before the list.

Changed because the behaviour changed: `tai-composer`, `tai-rail-rehome`, `tai-tuning-workspace`, `tai-vision-evidence`, `taui-stage`, `decision-lab`, `v6854-composer-safety`, `v6854-test-lab-header` (the header test now drives the shell without tabs), `v687-hands-activity`, `test-lab` (the three lifecycle and plan proofs).

## Checks

All on Linux, in the container, from this branch's tip with the Gate B and C test changes. Nothing here is a claim about Ty's Mac. The commands and counts are in GATE_C.md ("Checks"), which covers both gates; the boot check's stage lines are above.

## Found, not changed

1. **An unknown, empty or unsaved id opens Check-up, not the Companion.** `src/utils/tai/hostBridge.ts:60` (`tiaPageForView`): `resolveTestLabView` returns `null` for an unknown id, and Check-up's entry in `TIA_PAGES` has `view: null`, so `find(p => p.view === view)` matches Check-up. Effect: a saved `hub-test-lab` page with no saved view (`test-lab:view:v1` empty, e.g. a fresh browser) and the first click on the TIA tab in a fresh browser (`App.tsx:1826`, `lastTiaPage.current ?? tiaPageForView(loadTestLabView())`) both open Check-up. Ty's own browser has the key saved, so he is unlikely to see it. **FIXED in `eb83ea15`** (a one-line guard: `view === null` returns `TIA_HOME`). The proof `v6883.b.an_unknown_or_empty_id_opens_the_companion` in `v6863-test-lab-nav.tsx`, which failed on it by design, now passes (`node scripts/run-suites.mjs v6863-test-lab-nav`: 3 of 3).
2. **`tests/hub-execution/v6875-gate8.ts` is not this gate's.** The Hub planning proof is in `KNOWN_FAILING` in `suites.ts` and fails here as it does on `main`.

## Questions for Ty

1. **Screenshots.** The kickoff asks for before and after screenshots in the gate reports; house rule 8 keeps images out of git. **Default taken:** not committed; the "after" sets are on the build machine and are attached at the pull request.
