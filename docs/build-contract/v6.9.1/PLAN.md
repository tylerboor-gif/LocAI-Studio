# v6.9.1 ("TIA Unified Spine & Natural Voice") Master Build Plan

**Locked:** 2027-01-02  
**Base:** `main` at `9b66d5d77157631661474ca18bb4be508045b652` (package `6.9.0`).  
**Version:** stays `6.9.0` until Session 4 Gate Z stamps `6.9.1`.  
**Goal:** one clean, fast, unified tool-calling spine in place of overlapping pre-routers and 26 tools. No band-aids.  
**Swift:** zero Swift changes in all of `v6.9.1`.

---

## Session Map (4 Sessions)

| Session | Focus | Swift? |
|---|---|---|
| **Session 1** | Core Unified Spine & Tier-0 Reflex Trim | No |
| **Session 2** | 4-Tier Free-First Escalation, Background Quota Wall, Negative-Star Feedback & Repeating Timers | No |
| **Session 3** | Natural Voice Over Deterministic Safety | No |
| **Session 4 + Gate Z** | Fair Multi-Brain Eval Harness & `6.9.1` Closeout | No |

---

## Session-by-Session Breakdown

### Session 1: Core Unified Spine & Tier-0 Reflex Trim
Kickoff `SESSION_1.md`. Report `GATE_S1.md`.

- **Gate 0: archive, warm cache, Gemma glue.**
  - Archive the `v6.9` build contracts on `archive/build-contracts-to-v6.9` from `9b66d5d7` (House Rule 16).
  - Background `prime()` waits for an idle turn floor and aborts when any turn begins. `pinAtReady()` and the browser prime no longer race.
  - Gemma worker fixes: explicit `topK: null`, Gemma image-token accounting, clean tool-call parsing for Gemma 4 E4B and Qwen 3.5 4B.
- **Gate A: 26 tools to 8 domain tools.**
  - `web`, `calendar`, `reminders_timers`, `mac_hands`, `memory`, `errand`, `vision`, `files`. Typed action enums.
  - One list for Local, PCC and Paid, pruned only by live Abilities and consent switches. Target 10 tools or fewer on PCC.
  - `runDeepTool` dispatches through the existing capability, consent and safety seams. Legacy tool names stay read-only for old conversations.
- **Gate B: pinned Capability Card.**
  - `buildCapabilityCard()` generates a Markdown-KV card (about 150 to 250 tokens) from `declared.ts` and live switches, with `| limit:` bounds.
  - Pinned in the warm prefix. Duplicated prompt prose is trimmed.
- **Gate C: Tier-0 reflexes only.**
  - New `router/tier0Reflex.ts`: bare transport words, "Good morning, TIA", simple timers. 0 ms, no model.
  - `commandFirst` is off by default (`LIVE_COMMAND_KINDS = []`). Everything else goes to the unified brain.
  - Tests, paperwork, `RESUME.md` smoke, one CI push.

### Session 2: 4-Tier Free-First Escalation, Background Quota Wall, Negative-Star Feedback & Repeating Timers
- Four escalation tiers, free first. Session 1 names Tier 1 Local, Tier 2 PCC and Paid.
- A quota wall for background work.
- Negative-star feedback.
- Repeating timers and nudges.
- The rest: scope set by its own kickoff.

### Session 3: Natural Voice Over Deterministic Safety
Scope set by its own kickoff.

### Session 4 + Gate Z: Fair Multi-Brain Eval Harness & `6.9.1` Closeout
- A fair eval harness across brains. It relies on the Session 1 Gemma glue fixes.
- Gate Z stamps `6.9.1` and closes the build.
- The rest: scope set by its own kickoff.

---

## Standing Rules

1. **Zero Swift changes in `v6.9.1`.** No `.swift` file and no `scripts/tai-native/build.mjs`. All 5 Mac apps stay untouched.
2. **One CI push per session.** Earlier gates and paperwork go up with `[skip ci]`.
3. **No milestone grid and no merge by a builder.** Ty runs the smoke, the grid and the merge.
4. **No 500-file container test sweeps.** Run `npx tsc -b`, `npm run check:design` (no new allowlist entries), `node scripts/check-no-artifacts.mjs`, `node scripts/preflight.mjs --runs-ci`, `node scripts/boot-check.mjs`, and only the new and touched tests.
5. **Never read `src/utils/hub.ts` or `HubWorkspace.tsx` whole.**
6. **No silent scope cuts.** Every item gets `DONE (file:line)` or `NOT DONE (reason)` in its gate report.
7. **Rule 19.** Superseded tests are updated and recorded in `docs/TEST_DISPOSITION.md`.
