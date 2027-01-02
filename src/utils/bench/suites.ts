// ── bench/suites.ts (v6.6.6.6 Gate B) — PERMANENT SUITES + RELEASE MANIFESTS ──
//
// Until v6.6.6.5 every release grew a new version-named test pile
// (`tests/v6664/`, `tests/v6664-reissue/`, `tests/v6665/`) plus a runner per pile
// plus a hand-listed Bench case per gate. The same contract ended up tested under
// three version numbers and the Bench had to be rewired every release.
//
// The Bench is now:
//
//   stable engine (lanes.ts / runner.ts / report.ts)
//     + permanent NAMED SUITES          ← this file, one folder each under tests/
//     + a small RELEASE MANIFEST        ← this file, one entry per release
//
// A suite is a folder. Adding a regression = dropping a file into the folder of
// the contract it protects. A release manifest only says which suites block
// that release and which regressions are genuinely new in it. Nothing is ever
// duplicated because a version number changed.
//
// Browser-safe data only: the Test Bench UI imports this, and the CLI
// (`scripts/run-suites.mjs`) bundles the same module. One authority, two doors.

import type { BenchLane } from './types';

export type SuiteId =
  | 'hub-execution' | 'planner-routing' | 'provider-wire' | 'model-discovery'
  | 'exact-models' | 'pricing' | 'ui-honesty' | 'surface-parity'
  | 'storage-integrity' | 'artifact-contracts' | 'recovery-review'
  | 'artifact-runtime' | 'work-queue' | 'mounted-ui' | 'benchmark-canaries'
  | 'bench-integrity' | 'live-session';

/**
 * The evidence classes a suite is EXPECTED to produce. Descriptive only — the
 * harness (`tests/support/evidence.ts`) still earns every label by mechanism,
 * and a behavioural claim can never be satisfied by source text alone.
 */
export type SuiteEvidenceClass =
  | 'source-static' | 'deterministic-behavior' | 'mounted-ui' | 'provider-request-shape' | 'live-owner-canary';

export interface PermanentSuite {
  id: SuiteId;
  label: string;
  /** What contract family this suite owns. */
  description: string;
  /** Folder under `tests/` holding the suite's files. Never version-named. */
  dir: string;
  /** Test Bench lane the suite reports under. */
  lane: BenchLane['id'];
  evidence: SuiteEvidenceClass[];
  /** v6.6.6.6 Gate C — a former Hub preset now owned by the Bench. */
  replacesHubPreset?: string;
}

export const PERMANENT_SUITES: PermanentSuite[] = [
  { id: 'hub-execution', label: 'Hub execution / scheduler truth', description: 'Parallel attempts, live burn, handoff, scheduler honesty', dir: 'hub-execution', lane: 'hub', evidence: ['deterministic-behavior', 'mounted-ui'] },
  { id: 'planner-routing', label: 'Planner / capability routing', description: 'Plan normalization, capability gates, decisioning, causal repair routing', dir: 'planner-routing', lane: 'hub', evidence: ['deterministic-behavior'] },
  { id: 'provider-wire', label: 'Provider wire contracts', description: 'Exact outbound request shapes: auth, headers, body fields, transport details', dir: 'provider-wire', lane: 'wire', evidence: ['provider-request-shape'] },
  { id: 'model-discovery', label: 'Model discovery / lifecycle', description: 'Raw catalog before curation, lifecycle registry, tombstones, New Models', dir: 'model-discovery', lane: 'wire', evidence: ['deterministic-behavior', 'provider-request-shape', 'mounted-ui'] },
  { id: 'exact-models', label: 'Exact-model contracts', description: 'Per-exact-id contract authority, census, Unknown semantics', dir: 'exact-models', lane: 'plan', evidence: ['deterministic-behavior'] },
  { id: 'pricing', label: 'Pricing / cost settlement', description: 'Published rates, tiers, coverage vs freshness, spend settlement', dir: 'pricing', lane: 'plan', evidence: ['deterministic-behavior', 'mounted-ui'] },
  { id: 'ui-honesty', label: 'UI / Button Honesty', description: 'Every rendered action is consumed by a real production route', dir: 'ui-honesty', lane: 'ui', evidence: ['mounted-ui', 'deterministic-behavior'], replacesHubPreset: 'Button Honesty' },
  { id: 'surface-parity', label: 'Surface parity / capability matrix', description: 'Provider/surface capability claims match the exact transport', dir: 'surface-parity', lane: 'interact', evidence: ['deterministic-behavior'], replacesHubPreset: 'Parity Audit' },
  { id: 'storage-integrity', label: 'Storage / path / persistence integrity', description: 'Paths, fingerprints, persisted stores survive reload', dir: 'storage-integrity', lane: 'core', evidence: ['deterministic-behavior'], replacesHubPreset: 'Path Check' },
  { id: 'artifact-contracts', label: 'Artifact / file contracts', description: 'Owed files, shapes, lineage, scoped repairs, specialist acceptance', dir: 'artifact-contracts', lane: 'artifact', evidence: ['deterministic-behavior'] },
  { id: 'recovery-review', label: 'Recovery / review / lifecycle semantics', description: 'Closing review, bounded repair, drafts, Mission Control lifecycle truth', dir: 'recovery-review', lane: 'hub', evidence: ['deterministic-behavior', 'mounted-ui'] },
  { id: 'artifact-runtime', label: 'Artifact Runtime', description: 'Sandbox, CSP, state, revision isolation, capability manifest', dir: 'artifact-runtime', lane: 'artifact', evidence: ['deterministic-behavior', 'mounted-ui'] },
  { id: 'work-queue', label: 'Work Queue lifecycle', description: 'Ticket actions, routing, resolution evidence', dir: 'work-queue', lane: 'ui', evidence: ['deterministic-behavior', 'mounted-ui'] },
  { id: 'mounted-ui', label: 'Mounted UI behavior', description: 'Composition invariants of mounted screens', dir: 'mounted-ui', lane: 'ui', evidence: ['mounted-ui', 'source-static'] },
  { id: 'benchmark-canaries', label: 'Benchmark canaries', description: '$0 fixture canaries for first-class Benchmarks (plumbing, not intelligence)', dir: 'benchmark-canaries', lane: 'hub', evidence: ['deterministic-behavior'] },
  { id: 'live-session', label: 'TAI live session / voice / local Governor', description: 'Versioned TAI session contract, voice adapters (fixture, Apple bridge, xAI Realtime wire), interruption truth, local Laya worker and adapter. Fast dev check: npm run test:suite live-session', dir: 'live-session', lane: 'interact', evidence: ['deterministic-behavior', 'provider-request-shape'] },
  { id: 'bench-integrity', label: 'Bench integrity', description: 'Evidence is earned by mechanism; suites are permanent, never version piles', dir: 'bench-integrity', lane: 'plan', evidence: ['deterministic-behavior'] },
];

export function permanentSuite(id: string): PermanentSuite | undefined {
  return PERMANENT_SUITES.find(s => s.id === id);
}

/**
 * An EXECUTABLE test location: a `.ts`/`.tsx` file directly inside a top-level
 * folder of `tests/` — exactly what `scripts/run-suites.mjs` discovers and runs.
 * `tests/support/`, nested `fixtures/` folders and `docs/archive/tests/` are not
 * executable locations; the runner never runs them and the guard ignores them.
 */
export function isExecutableTestPath(path: string): boolean {
  const m = /^tests\/([^/]+)\/[^/]+\.tsx?$/.exec(path.replace(/\\/g, '/'));
  return !!m && m[1] !== 'support';
}

/** A test file belongs to the suite whose folder it sits in (fixtures excluded). */
export function suiteForTestPath(path: string): PermanentSuite | undefined {
  if (!isExecutableTestPath(path)) return undefined;
  const dir = path.replace(/\\/g, '/').split('/')[1];
  return PERMANENT_SUITES.find(s => s.dir === dir);
}

/** Version-named folders are the thing this architecture exists to stop. */
export const VERSION_PILE_DIR = /^v\d/;

/**
 * v6.8.3.2 Gate A — files whose PASS is not reproducible on an unchanged tree.
 * The runner always executes them and never reuses a pass (`--reuse-passes`).
 * HX-502 is the inherited open flake (documented since v6.8.3); listing it here
 * keeps it a real, executed, possibly-failing case — never an auto-green.
 */
export const KNOWN_NONDETERMINISTIC: { file: string; issue: string }[] = [
  { file: 'tests/hub-execution/502-complete-job.tsx', issue: 'HX-502 — root cause found 2026-10-11 (fixed 50 ms sleep raced a delayed successful model reply); replaced by a bounded condition wait. OPEN until the final full grid confirms; never reused until then.' },
];

/** `run-suites.mjs` exit code when every selected suite passed except empty ones. */
export const UNQUALIFIED_EXIT = 3;
/** Verdict text for a permanent suite with no executable files. Never PROVEN. */
export const EMPTY_SUITE_UNQUALIFIED = 'Empty permanent suite — UNQUALIFIED until it is populated.';

// ── Release manifests ────────────────────────────────────────────────────────

export interface ReleaseManifest {
  version: string;
  /** Suites whose failure blocks this release. */
  releaseBlocking: SuiteId[];
  /** Regressions genuinely new in this release (paths under a permanent suite). */
  newRegressions: string[];
  /** Plain-language note for the Bench UI. */
  note?: string;
}

/** v6.8.6.1's focused files. A later development manifest carries them forward (preflight admits only the current
 *  manifest's registrations beyond the protected v6.8.6 baseline), so they stay registered and blocking. */
const V6861_REGRESSIONS: readonly string[] = [
  'tests/live-session/v6861-scribe-capture.ts',
  'tests/live-session/v6861-scribe-session.ts',
  'tests/live-session/v6861-minutes-pipeline.ts',
  'tests/live-session/v6861-minutes-delivery.ts',
  'tests/mounted-ui/v6861-scribe-ui.tsx',
  'tests/live-session/v6861-tts-playback.ts',
  'tests/live-session/v6861-dev-startup.ts',
  'tests/mounted-ui/v6861-voice-engines.tsx',
  'tests/live-session/v6861-closeout.ts',
  'tests/storage-integrity/v6861-tai-library.ts',
];

/** v6.8.6.2's focused files (Track I + Track M), carried forward by later development manifests. */
const V6862_REGRESSIONS: readonly string[] = [
  // v6.8.6.2 Track I (Gate I)
  'tests/model-discovery/batch-integration.tsx',
  'tests/live-session/v6862-persona-truth.ts',
  'tests/live-session/v6862-gate-s-r1.ts',
  'tests/live-session/v6862-gate-s-r2.ts',
  'tests/live-session/v6862-gate-s-r3.ts',
  'tests/live-session/v6862-gate-s-r4.ts',
  'tests/live-session/v6862-closeout.ts',
  'tests/mounted-ui/v6862-capability-surfaces.tsx',
  'tests/storage-integrity/v6862-activity-ledger.ts',
  'tests/live-session/v6862-verification.ts',
  'tests/live-session/v6862-apple-tools.ts',
  'tests/live-session/v6862-tool-cards.tsx',
  'tests/live-session/v6862-dispatch.ts',
  'tests/live-session/v6862-capability-contract.ts',
];

/** v6.8.6.3's focused files, carried forward by the v6.8.6.4 development manifest. */
/** v6.8.6.4 focused files, added gate by gate. */
const V6864_REGRESSIONS: readonly string[] = [
  'tests/live-session/v6864-gate4-corrections.ts',
  'tests/live-session/v6864-gate4-carry-forward.ts',
  'tests/mounted-ui/v6864-design-blocks.tsx',
  'tests/mounted-ui/v6872-insight-blocks.tsx',
  'tests/live-session/v6864-pocket-voice.ts',
  'tests/live-session/v6864-qwen-retired.ts',
  'tests/live-session/v6864-readers.ts',
  'tests/live-session/v6864-mail-containment.ts',
];
/** v6.8.6.5 Knowing II focused files, added gate by gate. */
const V6865_REGRESSIONS: readonly string[] = [
  'tests/storage-integrity/v6865-source-identity.ts',
  'tests/storage-integrity/v6865-restore-integrity.ts',
  'tests/storage-integrity/v6865-memory-integrity.ts',
  'tests/storage-integrity/v6865-search-integrity.ts',
  'tests/storage-integrity/v6865-document-integrity.ts',
  'tests/mounted-ui/v6865-preview-revisions.tsx',
  'tests/live-session/v6865-coverage-truth.ts',
  'tests/live-session/v6865-model-saw.ts',
  'tests/live-session/v6865-privacy-follows-data.ts',
  'tests/live-session/v6865-live-beats-background.ts',
  'tests/mounted-ui/v6865-model-context-link.tsx',
  'tests/storage-integrity/v6865-shelf.ts',
  'tests/mounted-ui/v6865-shelf-panel.tsx',
  'tests/live-session/v6865-keep-ready.ts',
];
/** v6.8.6.6 Ready to Act focused files, added gate by gate. */
const V6866_REGRESSIONS: readonly string[] = [
  'tests/live-session/v6866-desk-look.ts',
  'tests/mounted-ui/v6866-gate5-fixes.tsx',
  'tests/mounted-ui/v6866-mini-navigation.tsx',
  'tests/live-session/v6866-action-records.ts',
  'tests/live-session/v6866-mail-identity.ts',
  'tests/live-session/v6866-background-yield.ts',
  'tests/live-session/v6866-voice-receipts.ts',
  'tests/mounted-ui/v6866-look-sources.tsx',
  'tests/storage-integrity/v6866-shelf-local.ts',
  'tests/storage-integrity/v6866-shelf-scale.ts',
  'tests/storage-integrity/v6866-shelf-meaning.ts',
  'tests/mounted-ui/v6866-desk-lab.tsx',
  'tests/live-session/v6866-mail-summary.ts',
  'tests/live-session/v6866-contacts.ts',
  'tests/live-session/v6866-voice-picker.ts',
  'tests/live-session/v6866-pocket-warmup.ts',
  'tests/live-session/v6866-mail-truth.ts',
  'tests/live-session/v6866-voice-attribution.ts',
];
/** v6.8.7.1 (Show Me / Look It Up / TAI's Browser): new regression files, carried by the development manifest. */
const V6871_REGRESSIONS: readonly string[] = [
  'tests/mounted-ui/v6871-gallery-privacy.tsx',
  'tests/live-session/v6871-browser-open.ts',
  'tests/mounted-ui/v6871-show-me.tsx',
  'tests/live-session/v6871-web-lookup.ts',
  'tests/live-session/v6871-context-budget.ts',
  'tests/live-session/v6872-exact-counts.ts',
  'tests/live-session/v6872-eval-datasets.ts',
  'tests/live-session/v6871-browser-interact.ts',
  'tests/exact-models/v687-fable52-terra-contracts.ts',
  'tests/provider-wire/v687-fable52-terra.ts',
  'tests/provider-wire/v6872-gemini-carbon-hydrogen.ts',
  'tests/live-session/v6872-apple-answers.ts',
  'tests/live-session/v6872-verdicts.ts',
  'tests/live-session/v6872-insights-view.ts',
  'tests/mounted-ui/v6872-insights-lens.tsx',
  'tests/mounted-ui/v6872-insights-health.tsx',
  'tests/mounted-ui/v6872-insights-skills.tsx',
  'tests/mounted-ui/v6872-insights-workbench.tsx',
  'tests/mounted-ui/v6872-insights-turns.tsx',
  'tests/mounted-ui/v6872-new-models.tsx',
  'tests/live-session/v6873-say-automation.ts',
  'tests/live-session/v6873-speech-no-addresses.ts',
  'tests/mounted-ui/v6873-automation-builder.tsx',
  'tests/mounted-ui/v6873-source-pills.tsx',
];

/** v6.8.7.3 (Pick It Up): new regression files, carried by the development manifest. */
const V6873_REGRESSIONS: readonly string[] = [
  'tests/live-session/v6873-conversation.ts',
  'tests/storage-integrity/v6873-memory-tiers.ts',
  'tests/storage-integrity/v6873-mac-store.ts',
  'tests/live-session/v6873-bargein-matrix.ts',
  'tests/live-session/v6873-replica-gestures.ts',
  'tests/live-session/v6873-object-cutout.ts',
  'tests/mounted-ui/v6873-memory-screen.tsx',
  'tests/live-session/v6873-checkup-skills.ts',
  'tests/live-session/v6873-desk-tracker.ts',
  'tests/mounted-ui/v6873-desk-smooth.tsx',
  'tests/live-session/v6873-desk-rate-swift.ts',
  'tests/live-session/v6873-desk-memory.ts',
  'tests/live-session/v6873-desk-senses.ts',
  'tests/live-session/v6873-desk-objects.ts',
  'tests/live-session/v6873-desk-watch.ts',
  'tests/storage-integrity/v6873-kept-objects.ts',
  'tests/live-session/v6873-object-intents.ts',
  'tests/live-session/v6873-object-lift.ts',
  'tests/live-session/v6873-replica-stage.ts',
  'tests/mounted-ui/v6873-replicator.tsx',
  'tests/mounted-ui/v6873-kept-objects-desk.tsx',
  'tests/live-session/v6873-desk-presence.ts',
  'tests/mounted-ui/v6873-desk-presence.tsx',
  'tests/live-session/v6873-desk-sense.ts',
  'tests/live-session/v6873-desk-routing.ts',
  'tests/live-session/v6873-desk-look-senses.ts',
  'tests/mounted-ui/v6873-desk-tai.tsx',
];
/** v6.8.7.4 (On It): new regression files, carried by the development manifest. */
const V6874_REGRESSIONS: readonly string[] = [
  'tests/live-session/v6874-desk-look-floor.ts',
  'tests/live-session/v6874-floor.ts',                 // D1.2/D1.3/D1.4/D1.7/D1.9: acknowledgment, end of turn, early start, unheard replies
  'tests/live-session/v6874-floor-routing.ts',
  'tests/live-session/v6874-prompt-layers.ts',
  'tests/live-session/v6874-continuity.ts',
  'tests/mounted-ui/v6874-continuity-ui.tsx',
  'tests/live-session/v6874-qwen-prime.ts',
  'tests/mounted-ui/v6874-apple-picture-trial.tsx',   // D1.10 trial: Try Apple on a picture (Workbench)
  'tests/live-session/v6874-picks-up-skill.ts',        // D3 check-up skill: picks up where you left off
  'tests/live-session/v6874-speed-check-second-conversation.ts',   // D3: the speed check starts a second conversation
  'tests/live-session/v6874-jobs.ts',                  // D4: the job queue, never mind, no empty promises, delivery
  'tests/mounted-ui/v6874-jobs-board.tsx',             // D4: the jobs board and the Mini TAI badge
  'tests/live-session/v6874-checkpoint-a.ts',          // Checkpoint A correctives C1-C7
  'tests/live-session/v6874-round2.ts',                // corrective round 2 (after Checkpoint A2): R1-R4, Q1, Q2
  'tests/live-session/v6874-round3.ts',                // corrective round 3 (after the c4e3f88 receipts): K1-K4
  'tests/mounted-ui/v6874-transcript-sheet.tsx',      // corrective round 3 K5: the TAI transcript sheet and its export menu
  'tests/live-session/v6874-gate5.ts',                 // Gate 5 (D5): the Mac sense, quitting with a yes, the memory governor
  'tests/live-session/v6874-gate6.ts',                 // Gate 6 (D6): heartbeat, beat, loops, suggestions, speaking up
  'tests/mounted-ui/v6874-whats-running.tsx',
  'tests/mounted-ui/v6874-today.tsx',                 // Gate 6 (D6): Today, mounted on the real beat, board and jobs
  'tests/mounted-ui/v6874-allowed.tsx',               // Gate 6 (D6): What TAI may do without asking, each row on its own existing setting
  'tests/live-session/v6874-close.ts',                 // the close: C1 jobs, C2 voice start, C3/C4 heartbeat, answers 2 and 5, R3
];
/** v6.8.8 Gate 0 (what v6.8.7.5 left behind): new regression files, carried by the development manifest. */
const V688_REGRESSIONS: readonly string[] = [
  'tests/hub-execution/v688-gate0.ts',                 // Gate 0: job names, the Hub's own starting moment, Mini TAI badge, probe numbers, cache-read rate
  'tests/mounted-ui/v688-gate0.tsx',                   // Gate 0: Needs you for the open job only, yellow list marks, spend chip, Checks sheet, no draft flash
  'tests/hub-execution/v688-gate0b.ts',                // Gate 0b: accepted jobs not announced after a restart, Go pressed survives Stop, freeze attribution
  'tests/mounted-ui/v688-gate0b.tsx',                  // Gate 0b: one pill per job, Waiting on you on its own line
  'tests/hub-execution/v688-u1.ts',                    // U1: a rejected Hub job ends on TAI's side
  'tests/mounted-ui/v688-u1.tsx',                      // U1: Mini TAI doing line, ended Hub jobs leave Today, Said in Automations, Apple Cloud three-way, shared toggles
  'tests/live-session/v688-desk-measure.ts',           // D0: the Desk Lab measuring switch: off changes nothing; on records numbers and codes
  'tests/hub-execution/v688-gateS.ts',                 // Gate S: the Hub's job saves: named save callback, save numbers, one record per job
  'tests/live-session/v688-desk-turntable.ts',          // D1: guided capture and the turntable
  'tests/mounted-ui/v688-desk-capture-layout.ts',      // D1 correction: a guided capture is read on the preview (headless Chrome, 1400 x 1100)
  'tests/mounted-ui/v688-gate-c.tsx',                  // Gate C: Apple Cloud card, Conversation style open, Wake phrases card, Listening & minutes in Discover, shared toggles, cancelled jobs leave Today
  'tests/mounted-ui/v688-gate-c-rail-layout.ts',       // Gate C: Apple Cloud's three choices on one line in its card at 270 px, light and dark (headless Chrome)
  'tests/live-session/v688-desk-handling.ts',          // D2: handling a copy: only an open hand lets go, away from the hands, hold-off after a capture
  'tests/live-session/v688-u2-turns.ts',               // U2: joined turns, which turns wait, desk routing from the state, true Hub lines
  'tests/live-session/v688-u3-turns.ts',               // U3: the turn corrective (Activity reads, desk switch, memory header, remark rule, spoken style, where-to-start)
  'tests/live-session/v688-u4-web.ts',                 // U4: the typed hand-up for current facts (Apple and Qwen), the hand-up line, the confirm note
  'tests/mounted-ui/v688-p0-workbench-today.tsx',       // P0: Workbench takes any picture, side-by-side on the last eight desk looks, finished jobs leave Today
  'tests/live-session/v688-p0-picture-exchange.ts',    // P0: a picture of any size reaches Apple through the exchange directory and is deleted
  'tests/mounted-ui/v688-k2-capability-rows.tsx',       // K2: one row per capability on TAI > What TAI can do, none that contradicts itself
  'tests/mounted-ui/v688-k2-capability-rows-layout.ts', // K2: the capability rows' layout at 1440 and 2560 px (headless Chrome)
  'tests/live-session/v688-k2-probe-truth.ts',         // K2: side-by-side cannot pass empty, Apple's error codes as counts, the hand-over size matches one bridge request
  'tests/live-session/v688-gate-m-memory.ts',          // M: scripted runs never feed memory, the forget button forgets all TAI picked up, recall scores line up with ids
  'tests/live-session/v688-gate-m2-recall.ts',         // M2: recall needs a shared word, typed turns are learned, recall says when it gave up, Ty's own memories are his words
  'tests/live-session/v688-gate-m2b-tagger.ts',        // M2b: the shared-word check reads Apple's tagger (nouns, names, adjectives), never a word list; the framing and names never count; the record says which check ran
  'tests/live-session/v688-p1a-turns.ts',              // P1a: the current-facts reason after the lookup, one working line, Auto from state, a remark turn without memory, a hand-up asks the real question
  'tests/live-session/v688-p1b-turns.ts',              // P1b: one typed decision judges every turn the rules do not own, the fresh field, Ty's own things answered honestly
  'tests/live-session/v688-p1b-profiles.ts',           // P1b: one Apple session with a light and a tool profile, each turn names its profile, why it did not run, and the fallback
  'tests/mounted-ui/v688-p1b-working-mode.tsx',        // P1b: the working mode is one segmented control of seven, Auto marks and names the state the last reply ran in
  'tests/live-session/v688-gate-t-voice-wake.ts',       // T (first push): one persona record, all 21 Kyutai presets offered, the wake test counts on screen only, wake phrases saved
  'tests/mounted-ui/v688-gate-t-cards.tsx',            // T (first push): the voice card auditions with no carets, the wake test card and saved wake phrases
  'tests/live-session/v688-gate-t-identity.ts',        // T (items 4 to 9): she is TIA and Ty is the boss in what the models are told, no "checked" in the persona, memory frames, more ways to say one moment, Rewrite now stays silent, what she hears reads the record
  'tests/live-session/v688-gate-t-corrective.ts',      // T corrective: Ty is named (boss is an address), her name is said as a word, her voice outside a conversation, labels out of speech, nothing guessed about Ty, unused Apple replies left out
  'tests/live-session/v688-gate-a-turns.ts',           // A (items 4 and 6): she says who she is (Apple's instructions and its evaluation); the hand-up offer is a line of that turn, never of Apple's history
  'tests/live-session/v6875-gate-a-ty-and-echo.ts',    // A (item 5): Ty in every stored frame, summary and note line; her echo is not his turn
  'tests/live-session/v688-gate-a-turn-taking.ts',     // A (item 7): her reply heard back is dropped, a reopened turn is not answered half way, the decision names what else Apple's model was doing
  'tests/live-session/v688-gate-a-speech-prose.ts',    // A (item 8): numerals, markup and lists are spoken as sentences, a spoken reply stays short
  'tests/live-session/v688-gate-a-web-tables.ts',      // A (item 8 and item 2's tables): a data table reaches the model as one sentence per row, web passages are fewer and shorter
  'tests/mounted-ui/v688-gate-a-setup-card.tsx',       // A (item 9): Speed applies to every voice, and the voice card points to it (v6.8.8.11 s5: the setup card it also proved is removed)
  'tests/live-session/v688-a2-hands-finished.ts',      // A2 (A2-8): a Hands task is just finished for ten minutes, or until dismissed or replaced
  'tests/mounted-ui/v688-a2-mic-start-line.tsx',       // A2 (A2-5): a mic start that cannot start says why in Mini TIA and TIA Activity
  'tests/live-session/v688-gate-a-analyst.ts',         // A (item 2): one look-into-it path, local model only, every answer checked in code, a finding only with evidence, clean-up and model facts
  'tests/mounted-ui/v688-gate-a-proposals.tsx',        // A (item 2): Today's "TIA's proposals" with evidence and only the buttons that fit; "Ask TIA to gather the facts" on a new model's card
  'tests/provider-wire/v688-gate-a-commits.ts',        // A (item 2): the launcher's read of recent commits is git log only, nothing fetched or written
  'tests/live-session/v6881-shape-math.ts',        // v6.8.8.1 Gate A: LocAI Shape's arithmetic against Apple's conventions (Swift; NOT RUN without a toolchain)
  'tests/live-session/v6881-shape-route.ts',       // v6.8.8.1 Gate A: the Shape routes in fixture mode: inputs handed over and deleted, one file name back, grants, refusals
  'tests/live-session/v6881-gate-b.ts',            // v6.8.8.1 Gate B (TypeScript): cloud lines, promised actions, a late about-Ty decision, Qwen's model-facts run
  'tests/live-session/v6881-gate-c.ts',            // v6.8.8.1 Gate C (Scan): the look's hand-over by size, scan by the typed decision, the stage's scan and cancel, the scan run, pointing zones, the store keeping a scan
  'tests/live-session/v6881-gate-d.ts',            // v6.8.8.1 Gate D (Orient): a 3D copy's orientation (clamp, hand turns, no flip, kept through shelf and size), the tickers' places and pointing, no grab from a ticker, the measuring scan's header
  'tests/live-session/v6881-recheck.ts',           // v6.8.8.1 re-check: the 3D copy lands on its photo (shapeFit), the Mini ring's box morph, pinned tickers, the optional-package plugin, the scan's in-mask and trimmed numbers
  'tests/mounted-ui/v6881-gate-d-tickers.tsx',     // v6.8.8.1 Gate D: the three tickers mounted on the stage's state (keys, hands, pointing zones, shelf), and no Flip on a 3D copy's panel
  'tests/mounted-ui/v6881-recheck-ui.tsx',         // v6.8.8.1 re-check: the 3D copy's boundary (renders nothing, says why once) and the Desk Lab's Pin the controls switch
  'tests/live-session/v6882-gate-a.ts',            // v6.8.8.2 Gate A: fm serve lines, Private cloud today, the shortcut lane's usage note
  'tests/live-session/v6882-gate-b.ts',            // v6.8.8.2 Gate B: the private cloud in the deep seat, each fallback, no speculative call, Qwen on demand, MacGPT kept out
  'tests/live-session/v6882-gate-c.ts',            // v6.8.8.2 Gate C: a late decision waited for, today's date everywhere, host text never history, bracketed asides caught, promises recorded not rewritten
  'tests/live-session/v6883-g0-diagnostics.ts',   // v6.8.8.3 Gate 0 (G0.3) page side: Activity retry failure codes, the activity-pending row (counts and codes only), cut-off facts (first cut-off kept)
  'tests/live-session/v6883-gate-a.ts',           // v6.8.8.3 Gate A page side: an Activity record the store refuses as invalid is set aside after three tries (network faults keep retrying), a saved provider home page opens that provider's chat
  'tests/mounted-ui/v6883-gate-b.tsx',            // v6.8.8.3 Gate B: the top-bar chip says the private cloud's quota in words and follows it; a header with no tabs is not a tablist
  'tests/live-session/v6883-gate-c.ts',           // v6.8.8.3 Gate C page side: who answered a reply and a conversation (apple, deep seat by deepBrain, cloud, source fallbacks), titles from a summary, the history index keeps a title and fills in brains
  'tests/mounted-ui/v6883-gate-c.tsx',            // v6.8.8.3 Gate C mounted: reads carry no outcome chip, the day timeline pages seven days, chips only for what is there, Conversation rows (title, brains, Export, Delete), What TIA keeps
  'tests/mounted-ui/v6883-gate-d.tsx',            // v6.8.8.3 Gate D mounted: every provider Account page renders its widgets in the one spine (connection, models, spend, work log, the provider's own, diagnostics, the API console folded); the spine's titles, widths and new board keys; the Hub's session spend
  'tests/live-session/v6883-gate-e.ts',           // v6.8.8.3 Gate E page side: working habits reach the deep seat (after Ty's style) and Apple's light answers only, never the routing decision or the persona; the pill's words for a habit; the private cloud's day split into sleep's calls and live ones
  'tests/mounted-ui/v6883-gate-e.tsx',            // v6.8.8.3 Gate E4 mounted: the sleep history (passLine, proofLine, grouped by day, a closed pass reads nothing, Undo calls the launcher)
  'tests/mounted-ui/v6883-corrective-g1.tsx',     // v6.8.8.3 corrective G1 mounted: on every TIA stage page her settings are portaled into the right rail host, never an in-stage settings column (at 1,440 and 1,100 px)
  'tests/mounted-ui/v6883-corrective-g2.tsx',     // v6.8.8.3 corrective G2 mounted: Activity strip, chips, days and inspector; the scan is not Uncertain; Conversations five + Show all; Abilities cards and Asks first; Memory tabs and habits; session usage by brain; SettingRow beside
  'tests/mounted-ui/v6883-corrective-g2b.tsx',    // v6.8.8.3 corrective G2b mounted: the Companion rail in Ty's order with no fold, every brain card shown, Qwen's pills only with Qwen, the hybrid card's parameters and Local/Deep brain radiogroups, Working on is only running work, the minutes Settings pill and popover, DetailPill (mount on demand, Escape returns focus)
  'tests/live-session/v6883-corrective-g4.ts',    // v6.8.8.3 corrective G4: request and continues_topic leave the routing decision for the turn's facts call (schemas, lessons, deep seat, hold, continues_topic only with an exchange, failed facts, parallel), the unknown-intent keyword fallback (intentFrom)
  'tests/live-session/v6883-gate-f.ts',    // v6.8.8.3 Gate F: the playbook change's announcement (practice sentence, replay as the Why, the watchdog's wording)
  'tests/live-session/v6884-turn-taking.ts',       // v6.8.8.4 Gate A page: LocAI Voice decides the close (HELPER_SILENT_GUARD_MS only guards a silent helper), one rule for words after her reply starts (CONTINUATION_MS: joined or a new turn that continues), a hold keeps the turn open, an unsettled turn gets no ack and no host action; the ported G3 promises (her echo never joined, suppressed and before-audible joins, once)
  'tests/live-session/v6884-host-waits.ts',        // v6.8.8.4 Gate A P4: waiting and save on an unsettled turn are a hold, deeper and qwen are ignored, a resumed hold is recorded on the route
  'tests/live-session/v6884-turn-memory.ts',       // v6.8.8.4 Gate A: user.joined leaves the session, memory waits SPOKEN_TURN_SETTLE_MS, learns the whole sentence, never an unsure turn
  'tests/live-session/v6884-turn-native.ts',       // v6.8.8.4 Gate A native (Swift sim): voiced input defers the close, quiet-mic fallback, the 6 s ceiling, ack is not a reply, a reopened turn carries the whole sentence, LocAI Voice settles a provisional close
  'tests/live-session/v6884-gate-b-truth.ts',      // v6.8.8.4 Gate B: memory never learns an unsure turn (unsureOf, endedTurns), no seat recorded names no brain (whoLabel, the export's label), factsMs reaches the turn record
  'tests/live-session/v6884-a5-echo.ts',           // v6.8.8.4 Gate A5: audio that began inside her playback (no confirmed barge-in) is hers whatever its words and however late its text (rule playback-start; her words in front are trimmed), a turn whose held words LocAI Voice never confirmed is not answered (unsure-not-answered), a confirmed barge-in and a genuine next question are answered
  'tests/live-session/v6884-a6-native.ts',         // v6.8.8.4 Gate A6 native (Swift sim): one rule for her audio in LocAI Voice (fromHer on the recognizer's audio clock): her late words, held playback words and the late final are dropped (her-sound / her-words / her-audio-again), his own speech after hers is a clean turn, genuine answers, a barge-in and a reopened turn stay his, endsHerSpeech, the per-turn recognizer level
  'tests/live-session/v6884-a5-no-qwen.ts',        // v6.8.8.4 Gate A5: a private-cloud hybrid session never says Qwen in a route reason, transcript line, Markdown export or lifecycle detail (the seat from the setting when the route records none); Qwen in the seat still does
  'tests/live-session/v6884-a5-lookup.ts',         // v6.8.8.4 Gate A5: his earlier question is looked up only for a turn that answers her (offer, hand-up); a statement, a one-letter turn or her words heard back is not looked up (no-query)
  'tests/mounted-ui/v6884-gate-b-commands.tsx',    // v6.8.8.4 Gate B (6): the rail's commands are one line and a Commands pill opening a popover; picking fills the composer
  'tests/mounted-ui/v6884-gate-b-preview.tsx',     // v6.8.8.4 Gate B (5): the transcript preview is the top of the Mini composer's stack, never placed from the orb
  'tests/work-queue/v6884-gate-c-publisher.ts',    // v6.8.8.4 Gate C (launcher): the copy is the commit even when the folder is dirty, named refusals (reason) through the publisher and routes, the CI lane (latched at staging, wip checkpoint on locai/job-<id>, the draft PR only on a green run for that commit), the read-only /actions boundary
  'tests/hub-execution/v6884-gate-c-hub.ts',       // v6.8.8.4 Gate C (page): named refusals (refusalSentence, GitHubClientError.reason), the base line (commit, what the folder leaves out), the CI lane (buildLanes, sheetLines, codeJobToolsFor, ciRunLine, ciVerifyCodeChange, draftPrOffer), leadSheet for a repository job, output reservations by task class, remoteCallPreview input/output
  'tests/hub-execution/v6884-gate-c-drive.ts',     // v6.8.8.4 Gate C (page): a ticket-less repository job through hubCommands alone (start plans, base refusal before any planning call, Go, the sheet, the grant on locai/job-<id>, the wip push, the CI run, the checker on another provider), a role's limit never above the job's
  'tests/mounted-ui/v6884-gate-c-box.tsx',         // v6.8.8.4 Gate C (C6): the one box's "LocAI's code" pill, and Start makes a repository job on the root 'self'
  'tests/work-queue/v6884-session5-build-1.ts',    // v6.8.8.4 session 5: probe build-1 run end to end at $0 against the publisher stand-in (two dialogs, one push, one file under the rehearsal folder, a running-then-green CI read, the draft read back; a declined grant, a red run and a 403 on Actions are named).
  'tests/work-queue/v6884-session5-g2.ts',         // v6.8.8.4 session 5 G2: what ran, shown as what ran. A finished sandbox-ci run is judged by the receipt its job printed to its log (markers, trust rules: commit, stage, VALID, hash), each check passed / failed / not run / not applicable; evidence missing is neither green nor red; draft refused CI_EVIDENCE_MISSING / CI_NOT_GREEN; ciVerdict / ciCoverage / recordCiRun
  'tests/hub-execution/v6884-session5-g5.ts',      // v6.8.8.4 session 5 G5: one summary of the candidate. The same commit and CI receipt with a passing, a blocking and a missing review (candidateSummary ready/headline, draftPrOffer summary and caveat), the text names head, writer that ran, CI coverage, checker and spend with basis; the publisher puts it in the PR body and the native dialog, drops "Model/cost: Unknown", refuses SUMMARY_NOT_THIS_HEAD
  'tests/exact-models/v6884-integration-gaps.ts',  // v6.8.8.4 Gate D1 (the completeness test): every Hub model has zero integration gaps (modelIntegration.integrationGaps) or exactly its grandfathered gaps (shrink-only), the request-shape tests exist, name their ids and are registered, Carbon and Hydrogen list their profile disagreement, a bare Neon names what it lacks, Fable 5.2 and Terra have none, the acceptance lines and the registries are derived from the gaps, a generative id says what is unchecked
  'tests/hub-execution/v6884-gate-d-hub.ts',       // v6.8.8.4 Gate D (page): the base line has its own heading ("What the job builds on") beside "Repository copy staged", Go opens the sheet first (SHEET_FIRST_LABEL, opensSheetFirst) until it is approved, repositoryCrew and diffReviewer (another provider reads the diff), the repository crew sentence (CI Mac or provider sandbox, who reads the diff) and the job panel's crewLine
  'tests/hub-execution/v6884-gate-f-path.ts',      // v6.8.8.4 Gate F (F1): the whole no-ticket path through hubCommands with stand-ins: Integrate with the Hub, the sheet at 2,000+ files on the CI lane, the grant, the writer, the push, the CI read, the checker, the draft, the merge, E3's classifier; a red run, a wrong head, a reload during the CI wait (Gate G1, carried)
  'tests/hub-execution/v6885-gate-a-prompt-contract.ts', // v6.8.8.5 Gate A (A2): a repository job started from the one box and from Integrate with the Hub, planned and released; the Lead's, writer's and checker's real assembled turns never say no files are in scope, name only tools the seat is sent and name every file tool it is sent
  'tests/hub-execution/v6885-gate-a-lane.ts',            // v6.8.8.5 Gate A (A4-A8): a writer that changed nothing is said as that and never pushed (EMPTY_CANDIDATE, ci:no-change), a refused read names its reason and reads wait and run beside each other, Start is governed by readiness, required checks (incomplete is not green; counts; CI_REQUIRED_NOT_RUN), a cancelled job never pushes or keeps waiting
  'tests/hub-execution/v6885-gate-l-limits.ts', // v6.8.8.5 Gate L: every limit a repository job can hit, said once (jobLimits, setLimit and the spend stop, limitRows, TurnBudget, judgeTurn, carryText, turnEndOf, taskFit on the real plan's task 1, taskInputChars) and a held task is a stop with choices (stopOf, needsYou, primaryAction resolve-stop), tools an essential intake fact
  'tests/hub-execution/v6885-gate-a-wire.ts', // v6.8.8.5 Gate A (A3): the REAL engine (makeRunRoundtableSpeaker) on a box repository job against a scripted provider at globalThis.fetch (Gemini Lead and checker, OpenAI writer): tools, copy diff, push, CI, checker, draft; no change; unoffered tool; revoked grant; checker FAIL/BLOCKED
  'tests/hub-execution/v6885-gate-l-rehearsal.ts', // v6.8.8.5 Gate L (L7): a rehearsal the size of the real job (job_mx6e5hh4_xgr2, the Lead's real plan and the real files it names; Lead on Anthropic, writer on OpenAI, V&V on Gemini, scripted at the wire) on the REAL engine to the draft, with per-task turns, calls, characters, largest request and estimate against cost; and each limit hit on purpose (calls per turn, the engine's round ceiling, truncation, turns per task and the owner's stop, the spend limit, a plan that cannot fit)
  'tests/hub-execution/v6885-gate-r-ci-words.ts', // v6.8.8.5 session 2 Gate R (R1): CI's words reach the repair, the thread and the popover (ciCheckLines / ciFailures / ciFailureText from a receipt with the TS6133 line and 13 checks not run; ciRepairEvidence and diffByFile give the named file's diff, the other files by path, no workspace_run_check, the 30,000-character cap; BlockerInfo.ciSaid)
  'tests/hub-execution/v6885-gate-r-repair-state.ts', // v6.8.8.5 session 2 Gate R (R2, R3): a queued repair is queued not used (repairsIn), the decision says it has not run and offers allowMore from [0..5], the estimate reads earlier repairs, the ceiling stop offers more-repairs, decisionTask skips a lineage under repair, "Repairing on its own", repairCeiling ignores a helper's copy, updateJobLimit keeps the approval matching, link labels and the delivered-note title
  'tests/hub-execution/v6885-gate-r-tools.ts', // v6.8.8.5 session 2 Gate R (R4): the diagnostics export carries turnTools and writerTurns, and a ledger row keeps toolsOffered through storage
  'tests/hub-execution/v6885-gate-r-old-job.ts', // v6.8.8.5 session 2 Gate R (R5): the saved job job_mx6nj1lw_072l (fixture) loads, and after its publishing grant ended says repair 3 is queued and cannot run, offers no more repair; before, says it has not run yet; publishingEnded is null for a job that never pushed
  'tests/hub-execution/v6885-gate-b-models.ts', // v6.8.8.5 session 2 Gate B (B1-B3, Q3): several models in one job: integrationJob([a, b]), integrationTargets (object and list), requiredChecksFor per model, requiredPassed / modelResultIn (page and publisher.mjs agree), modelOutcomes, ciFailures (failing model first, NO_REQUEST_SHAPE_TEST), candidateSummary Models, ciRepairEvidence scope, earlierTaskNotes, estimateByModel / modelOfTask (whole id), provenOnThisBuild, leadSheet on a repository job
  'tests/hub-execution/v6885-s3-gate0-hidden.ts', // v6.8.8.5 session 3 Gate 0.2-0.4: a repository job runs a model turn, a CI wait and the draft under a clock that fires timers once a minute (no scheduler.stopped, no task aborted, header says it waits on the CI Mac); a second page cannot take a live job (navigator.locks fake) even past expiresAt, and the owner's late renewal succeeds; released, the second takes it and the first's renewal says "another scheduler took this job"; lease-loss abort is not "stopped by owner", stopJob's is
  'tests/hub-execution/v6885-s3-gate0-turns.ts', // v6.8.8.5 session 3 Gate 0.1/0.3/0.5: a REMAINING report (also in markdown forms) is never done even at 15 of 16 calls (judgeTurn, reportsRemaining), the turns stop quotes it and says "Give it N more turns", a paused stop says what Continue does, a grant that ended offers renew-grant, reopenReportedRemaining on load, primaryAction never "Plan" for an approved job, Continue releases every paused-safely task. Fixture: v6885-s3-neon-export-shape.json (job_mx7mlc44_6mv6).
  'tests/hub-execution/v6885-s3-resume-fingerprint.ts', // v6.8.8.5 session 3: a contained CI-lane writer that edited files keeps its ledger workspaceFingerprint (hub.ts worker-reply checkpointTask must not write an absent change.diffHash over it), so Auto-failover and Continue are not refused with "no durable checkpoint fingerprint"
  'tests/hub-execution/v6885-s3-gate0-estimate.ts', // v6.8.8.5 session 3 Gate 0.4: a tool-reading Opus task's re-sent input is priced by Anthropic's cache rules (freshChars from taskInputChars), a model with no published cached rate gets no discount
  'tests/work-queue/v6885-s3-gate0-publisher.ts', // v6.8.8.5 session 3 Gate 0.3/0.5 (launcher): a new gate for the candidate at the branch tip returns that publication (no second push); `renew` extends the same grant after the macOS dialog and is refused when declined, revoked, pending, moved, or the end is not later / too far
  'tests/mounted-ui/v6885-s3-gate-u.tsx', // v6.8.8.5 session 3 Gate U: the sticky row is one line (a stop's or a decision's sentence is in the Needs-you popover, the right rail keeps it), no headline while the Lead plans, the build sheet's spend head, a no-change decision opens at once without ✕, a blocked job's step opens its Blocked section; $0
  'tests/hub-execution/v6885-s4-gate0.ts', // v6.8.8.5 session 4 Gate 0: the real job_mx7mlc44_6mv6 reports and tool log: a REMAINING that names other tasks' work or an unrunnable check is done (remainingItems, FOR LATER, laterNotes carried to later tasks), the carry is the latest report whole and earlier ones in short (under 40%), "No progress" after two idle turns, the turn stop's ways forward (accept what is written, hand to another seat, the Lead, more turns), Accept settles with no model turn and a reload does not reopen it, the spend bound is UTF-8 bytes (an 87,000-character turn at $3.05 of $5 is not refused), one press on the job limit raises the seat wallets, handTaskOver (never back), cost-aware failover; the real engine with an Anthropic tool seat
  'tests/hub-execution/v6885-s4-gate-f1.ts', // v6.8.8.5 session 4 Gate F1: a target that only moved forward does not cancel the draft: draftBaseCheck on job_mx7mlc44_6mv6's shape (34 commits ahead: ok with `moved`; different branch, detached HEAD, rewritten tip, unseen tip refuse; baseCheck stays strict), candidateSummary with a moved target is never ready, TARGET_MOVED has a sentence, and the real publisher: base recordedToTip, previewPR on a moved target (and not computed when the tip is not in the folder), approvePR TARGET_MOVED vs BRANCH_MOVED, pr-state is a read
  'tests/hub-execution/v6885-s4-gate-f2.ts', // v6.8.8.5 session 4 Gate F2: carry onto the new tip: PR #122's shape (36 commits, a ~42,000-character diff over 16 files, 7 criteria): carryOffer and each refusal, carryBrief, carryOntoNewTip starts a new repository job with the diff attached, the thread's one action. $0.
  'tests/mounted-ui/v6885-s4-gate-f2-button.tsx', // v6.8.8.5 session 4 Gate F2: the thread's "Carry onto the new tip" button (data-carry-onto-new-tip) shows when the target moved, starts the job, and is gone once carried. $0.
  'tests/hub-execution/v6885-s4-gate-t.ts', // v6.8.8.5 session 4 Gate T: who checked the change, said once. Ty's export job_mx7mlc44_6mv6 (fixture v6885-gate-t-neon.json): verdicts stored with no revision read as missing on readiness, the summary and checkedStatement; verdicts stamped for cc_mx7n5z4r_fdju r18 / diff 379ce2eb read as passing and name CI (10 passed, 5 not applicable), the reader and what nobody checked; another revision or diff does not count; standingChecks no longer double counts (8, not 15); jobPanel label and crew line; jobReviewRecords names the code change; export checkedBy; the draft's Publications list on the CI lane
  'tests/mounted-ui/v6885-s4-gate0-show-me.tsx', // v6.8.8.5 session 4 Gate 0.5: "Show me" on a turn stop in the Needs-you popover opens the board with that task's card; $0
  'tests/exact-models/v6885-s4-gate-m.ts', // v6.8.8.5 session 4 Gate M: one record per model: a made-up Gemini model and a made-up Anthropic model written once in a bundled COPY of src/ appear on every surface (gaps, selectable, price, thinking row, output cap, roster line, profile, price log, tier notice, registries); the prices that moved to records return the same numbers; a missing sent field blocks Mark ready; the repair prompt leaves out a done model's lines; the brief names the one record file; $0
  'tests/exact-models/v6885-s4-gate-p.tsx', // v6.8.8.5 session 4 Gate P: a Fast, long-context or batch price row is its own mode (rateAsOf and the integration check read standard rows only); Opus 5.5 Fast + Batch refused, grok-4.7 Batch 1.6/4.8; a derived figure says "derived from token counts"; the price-change table shows each row's mode; $0
  'tests/exact-models/v6885-s4-gate-g.ts', // v6.8.8.5 session 4 Gate G: image and video models through the same intake: modelClassFrom (record, then Google's supportedGenerationMethods, then the name; Anthropic is chat), Lite's record exports what it did before and its allowed fields are the record's, a made-up video model written once in a bundled COPY of the generative record file shows up on the intake (kind, price, wire fields, Mark ready, only the gaps the record cannot cover), Lite is Wired in with essentials id, price, kind, a Veo-style id names the fields Veo sends, the brief names the generative record and never a chat record; $0
  'tests/hub-execution/v6885-s4-gate-g-rehearsal.ts', // v6.8.8.5 session 4 Gate G rehearsal: one job integrates one chat model and one video model: discovery from Google's facts, the two-model integrationJob brief carries each model's own instruction (chat record file; generativeModelContracts.ts), each model's acceptance lines, requiredChecksFor names both; $0
  'tests/exact-models/v6885-s4-gate-n.ts', // v6.8.8.5 session 4 Gate N: the Hub's Gemini 4 Neon job merged into one-record-per-model: no integration gap and no grandfather entry; $3 in / $15 out from Vercel dated 2026-12-02 (Unknown before, no cache rate, two price-log rows); roster line, badge, thinking row, temperature sentence, output cap, request-shape entry and curated profile all read the record; fixed dates, $0
  'tests/provider-wire/v6886-gpt-6-2-sol.ts', // v6.8.8.6 wire-in gpt-6.2-sol (OpenAI): its own record (1,050,000 / 128,000, effort low-max default medium, no temperature, ten built-in tools), $2 / $10 / $0.10 cached with dated sources, a price-log row per rate, the Responses request shape per effort level, named in OPENAI_CHAT_FALLBACK, selectable on all six surfaces, zero integration gaps and not grandfathered; fixed dates, $0
  'tests/provider-wire/v6886-gpt-6-2-astra.ts', // v6.8.8.6 wire-in gpt-6.2-astra (OpenAI): its own record (1,050,000 / 128,000, effort low-max default medium, no temperature, ten built-in tools, fine-tuning not supported), $8 / $40 / $0.40 cached from its own model page dated 2026-12-04, a price-log row per rate citing that page, the Responses request shape per effort level, named in OPENAI_CHAT_FALLBACK, selectable on all six surfaces, zero integration gaps and not grandfathered; fixed dates, $0
  'tests/model-discovery/v6885-s4-gate-d.tsx', // v6.8.8.5 session 4 Gate D (D1, baseline): DeepSeek's, Z.ai's (a 404 is "no list", answered not failed) and Alibaba's lists read and recorded; a provider's first list is a baseline (50 ids, 0 fresh), a later new id is fresh; an existing provider is not re-baselined
  'tests/live-session/v6885-s4-gate-d-notice.ts', // v6.8.8.5 session 4 Gate D (D2): a new-model notice is said only once delivered: spoken and board mark it said, a dropped line is offered again at the next look, two looks while a speak is in flight offer it once; the line names each provider's company
  'tests/provider-wire/v6885-s4-gate-d-antigravity.ts', // v6.8.8.5 session 4 Gate D (D3): Antigravity offered to any Gemini seat, its cost label and gaps, a first run refused without unknown-cost approval, the one-time account check (200 cached per key, 403 cached, network failure not), buildLanes lists it switched off and it is never a remote lane
  /* v6.8.8.5 session 5 (X3, X4, X6, Q20): a Lessons Learned entry per job, what Carry spends before it is pressed, the room's findings and price modes, an Antigravity receipt's basis */
  'tests/hub-execution/v6885-s5-lessons.ts', // v6.8.8.5 session 5 X3: a Lessons Learned entry per job from Ty's real export of job_mx7mlc44_6mv6 (fixture v6885-s5-neon-lesson.json): lessonOf names the job's kind, the turn cap (4, 6, 8 turns, accepted as written), CI run 47249206037 red by check and test id with what the repair changed and the next run passing, $5.52 against $1.92, the draft #122 and its moved target, and where to look; jobEndingOf (done, stopped, draft opened, else null); a clean job and a job with no recorded estimate; the store keeps one entry per job under telemetry:lesson:<jobId> and clearTelemetry removes it; the real patchJob writes one once; the Ledger's Lessons view shows each with its three headings; the diagnostics export carries goEstimate and build; $0
  'tests/hub-execution/v6885-s5-sol-astra-lesson.ts', // v6.8.8.5 session 5 close: lessonOf over Ty's real GPT-6.2 Sol and Astra export (fixture v6885-s5-sol-astra-lesson.json; hand-written build block from CI runs 47421832717, 47425541068, 47426986154, 47444777502 and draft #123): a model-integration job for both models checked on the CI Mac, each red run by its failing check and test ids, the repairs after red runs with their files, cost and next run, $5.22 against the estimate at Go, the evidence lists every task, the four runs and #123, no turn cap and no spend hold said, no bodies in the entry; $0
  'tests/hub-execution/v6885-s5-carry-estimate.ts', // v6.8.8.5 session 5 X4: hubCommands.carryEstimate is the planning figure (estimatePlan over the new job's own brief) on the crew it would start with, spends and starts nothing; the thread's Carry button shows "· plan est $…" before the press and the press still starts the job; $0
  'tests/exact-models/v6885-s5-price-modes.tsx', // v6.8.8.5 session 5 X6: the card's "Price modes" group (cache write, long-context tier, Batch, Fast mode): optional, never in PACKET_FIELDS, never blocks Mark ready; a mode entered by hand shows with its source and goes into the brief with the instruction naming cacheWrite, longContext, batch, fastMode; an empty one reads "not entered on the card (optional)"; an exact record's modes read back (Grok 4.7 Batch 80% incl. cached input, Opus 5.5 cache write and Fast); the mounted card; $0
  'tests/mounted-ui/v6885-s5-antigravity-basis.tsx', // v6.8.8.5 session 5 Q20: a receipt with a gemini.antigravity service says ANTIGRAVITY_BASIS in the same line (and no other line does); the service row's note is the same text; $0
  'tests/hub-execution/v6885-s5-estimate-basis.ts', // v6.8.8.5 session 5 (Sol/Astra job): observedWriterCalls (median of finished non-repair writer tasks), estimatedTaskCalls (writer basis vs named files) and jobEstimateDetail: a repository writing task on Opus 5.5 with no history is at least $1.00 (was $0.61 for a $2.04 task) and a 66-call history raises it; sizes only from Ty's export
  'tests/mounted-ui/v6885-s5-sol-astra-items.tsx', // v6.8.8.5 session 5 (Sol/Astra job): integration job name through the box to Start, the job ceiling picker (one press one line; typed applies on Enter or blur; Escape discards), recordUpdates/recordUpdateJob and the card's Update button, Ty's-own-entry wording, and the picked bar's z-index above a focused card
  'tests/live-session/v6885-s3-gate-c1-neon-pages.ts', // v6.8.8.5 session 3 Gate C1: TIA's facts for gemini-4-neon from the recorded pages (Google's docs 301 to a client-rendered page): the real text-form request, liveWeb (provider sites first, price page first, markdown read as the reader's text, requestedUrl) and preparePacket; $3.00 / $15.00 offered, thinking levels and default, temperature, function calling; every other fact found or unknown with a why; the old behaviour proved for each cause
  'tests/live-session/v6885-s3-gate-c23.ts', // v6.8.8.5 session 3 Gate C2/C3: TIA notices a new chat model once (speak-up kind new-model, startStanding), a voice start of a stage-3 model equals the card's start, one start per turn, a Hub action on an unsettled turn is held, a named job beats a wrong number, an answer needs its question named, her status covers Ty's jobs and reads a held job in the Hub's words
  'tests/hub-execution/v6885-gate-b-wire-fields.ts', // v6.8.8.5 session 2 Gate B (B5): every WIRES row held to its real builder, sentFields, parameterRows (Fable 5.2, Hydrogen default thinking high), readinessMissing blocks stage 3, the brief carries 18 fields, the New models card mounted with 18 rows and a select of 18
  'tests/hub-execution/v6884-gate-g-hub.ts',      // v6.8.8.4 Gate G (G3, G4, G6): a CI read that cannot reach the run says why (forbidden, auth, a publisher reason, three passing faults), repositoryCrew keeps a seated reviewer, writerThatRan, the crew sentence per writer, zero repairs means zero and the plan entry says the limit
  'tests/mounted-ui/v6884-gate-d-box.tsx',         // v6.8.8.4 Gate D / D3 mounted: the one box shows its crew seat by seat and changes a seat with the shared chooser (Select, disabled options keep their reason), Start takes the Lead's provider accent and the estimate and onStart follow the crew, a changed seat survives a new pick, Integrate with the Hub opens the box prefilled and starts nothing, both Go buttons say the first press opens the sheet, the job panel's crew line, the Team editor on the shared Select
  'tests/live-session/v6882-verify-fixes.ts',      // v6.8.8.2 verification fixes R1–R7 (looks with Qwen stopped, Ask TIA, camera reader, offer answers, late join, bridge)
  'tests/live-session/v6882-gate-d-learn.ts',      // v6.8.8.2 Gate D (D4–D7) page side: recall and note fit, lessons in the decision, deep pin, learned-change wording
  'tests/live-session/v6882-gate-e-ask.ts',        // v6.8.8.2 Gate E (E2–E4) ask side: router v6 save, what's waiting opens the popover and says the label, Save this (typed read, governed dispatch, never "Saved" unless it ran), conversation as Markdown
  'tests/live-session/v6882-after-b.ts',           // v6.8.8.2 after Gate B: echo, lost beginnings, router v5, hold, pointing ask, bridge line, picture on Apple, retired shortcut
  'tests/mounted-ui/v6882-gate-e-delivery.tsx',    // v6.8.8.2 Gates D and E (page): the open-items pill, the Mini TIA drawer and ribbon, Later, the sleep pass's Undo, Health's Sleep line
  'tests/mounted-ui/v6882-ui-notes.tsx',          // v6.8.8.2 Gate E UI notes U2-U5: the bubble opens the composer conversation, the ideas neuron bus, the hybrid card's deep seat, theme tokens
  'tests/live-session/v6882-gate-f.ts',            // v6.8.8.2 Gate F: router v7 continues_topic and his yes to her offer, a line never said twice, her closing words heard back, a device named by sound and an empty frame taken again, the deep brain named as what sat in it
  /* v6.8.8.6 Gate R (card voice and the settings rail order) */
  'tests/live-session/v6886-gate-r-card-voice-line.ts', // v6.8.8.6 Gate R: cardVoiceLine (src/utils/tai/modelConfig.ts) pure proofs, one voice line per brain card
  'tests/mounted-ui/v6886-gate-r-rail-order.tsx', // v6.8.8.6 Gate R mounted: TIA's settings rail order per brain card (TestLab, TaiCompanion, TaiConversation, TaiModelSettings, TaiAppHost)
  /* v6.8.8.6 Gate V (one working state, two neurons, the notify probe) */
  'tests/live-session/v6886-gate-v-working.ts', // v6.8.8.6 Gate V1: currentWork / whileWorking / settleExecution, dispatcher reads, save this, scribe phases, packet runs, Hub work lines, the sleep watcher
  'tests/mounted-ui/v6886-gate-v-nodes.tsx', // v6.8.8.6 Gate V2 mounted: the changes neuron's place, the per-kind bus, TaiDelivery's two nodes, TaiDoingLine, TaiCompanion's working look
  /* v6.8.8.6 session 2 Gate A (the standing layer tells the truth) */
  'tests/live-session/v6886-s2-gate-a-claims.ts', // v6.8.8.6 s2 Gate A: action claims
  'tests/live-session/v6886-s2-gate-a-records.ts', // v6.8.8.6 s2 Gate A: records
  'tests/live-session/v6886-s2-gate-a-proposals.ts', // v6.8.8.6 s2 Gate A: proposals
  'tests/live-session/v6886-s2-gate-a-standing.ts', // v6.8.8.6 s2 Gate A (A1-A4): loops close with an outcome, Mail counts per account
  'tests/mounted-ui/v6886-s2-today.tsx', // v6.8.8.6 s2 Gate A mounted: Today's closed loops and since-last-time notes
  /* v6.8.8.6 session 2 Gate H (Mini drawer) */
  'tests/mounted-ui/v6886-s2-mini-drawer-hold.tsx', // v6.8.8.6 s2 Gate H (Mini drawer): she holds her spot while her drawer is open (useTaiDock + TaiDelivery mounted), her drawer and nodes are not obstacles, miniDrawer flips to a clear side
  /* v6.8.8.6 session 2 Gate B (ten-minute marks, native notifications, reminders create, the reminder bridge) */
  'tests/live-session/v6886-s2-gate-b-timing.ts', // v6.8.8.6 s2 Gate B (B1, B2): ten-minute marks on time (dueClock, beat), native notifications (live.speakUp/notify), the readiness Notifications item
  'tests/live-session/v6886-s2-gate-b-bridge.ts', // v6.8.8.6 s2 Gate B (B5): her bridge, LocAI's exact reminder, her answer; no history path gives the reminder to a model
  'tests/live-session/v6886-s2-gate-b-reminders.ts', // v6.8.8.6 s2 Gate B3: reminders create (draft, review, grant, write, read back) through the real launcher and fixture broker
  'tests/mounted-ui/v6886-s2-minutes-remind.tsx', // v6.8.8.6 s2 Gate B4 mounted: Make a reminder on a minutes action item
  /* v6.8.8.6 session 2B Gate H2 (Check-up proof lines, Mini's solid nodes, the pink changes node, the rail) */
  'tests/live-session/v6886-s2b-sleep-proof.ts', // v6.8.8.6 2B H2 (1a): sleep/proof.ts proofLine for one record of every kind the launcher writes, and malformed ones (the playbook replay crash)
  'tests/mounted-ui/v6886-s2b-sleep-history.tsx', // v6.8.8.6 2B H2 (1b) mounted: SleepHistory with a change of every kind and malformed records; each proof line, RowGuard
  'tests/live-session/v6886-s2b-delivery-pitch.ts', // v6.8.8.6 2B H2 (1c): TaiDelivery changePitch for a lesson change without sources never throws
  'tests/live-session/v6886-s2b-nodes-colour.ts', // v6.8.8.6 2B H2 (2, 3): Mini's nodes solid and the stage's hollow (78-ui-blocks.css), OPEN_COLOR.changes #ff4fa3, no cyan left in src
  'tests/mounted-ui/v6886-s2b-rail-diagnostics.tsx', // v6.8.8.6 2B H2 (4) mounted: the Diagnostics pill in the usage rail's slot, beside the history link in the stacked view
  /* v6.8.8.6 session 2B Gate A2 (open loops need owed, host app owed) */
  'tests/live-session/v6886-s2b-a2-loops-and-host.ts', // v6.8.8.6 2B A2: open loops and the host app by owed
  'tests/mounted-ui/v6886-s2b-today-owed.tsx', // v6.8.8.6 2B A2 mounted: Today with owed loops
  //
  /* v6.8.8.6 session 2B Gate B2b (a length of time from now is a due time, Mini approvals) */
  'tests/live-session/v6886-s2b-b2b-reminder-length.ts', // v6.8.8.6 2B B2b: lengthFromNow, due now plus the length, the card's Worked out line
  'tests/mounted-ui/v6886-s2b-mini-approvals.tsx', // v6.8.8.6 2B B2b mounted: Mini approvals
  /* v6.8.8.6 session 3 Gate T (Today rebuilt from the locked mock-up) */
  'tests/live-session/v6886-s3-today-rules.ts', // v6.8.8.6 s3 Gate T: standing/today.ts rules (one item once, Next up, Mail count, Your day, Closed this week), the beat's `ahead`, Check now before the layer starts
  'tests/mounted-ui/v6886-s3-today.tsx', // v6.8.8.6 s3 Gate T mounted: the new Today (header, four readouts, brief tiles, Needs you, TIA is working on, Your day, Closed this week, every old action reachable)
  /* v6.8.8.6 session 3 Gate N (timing carries: stale native notifications reconciled, Activity rows, reminders in the capability list, calendar read-back) */
  'tests/live-session/v6886-s3-gate-n-notify.ts', // v6.8.8.6 s3 Gate N: dueClock reconcile (after a reload a deleted event's backup is cancelled; speak-up ids never touched), onNative events, notification Activity rows (ids pass the store, one row per notification, never a consent), recordNativeEvent, capabilityList reminders, calendar read-back (not-found / not-yet / verified)
  /* v6.8.8.6 session 3 Gate C (conversation and voice) */
  'tests/live-session/v6886-s3-gate-c-conversation.ts', // v6.8.8.6 s3 Gate C: resume (resumeReply, the request enum, the hybrid brain), route.silent, the lookup line's timing, deep-seat availability and early Qwen, a web read is not Hands, webAnswerBefore, the adapter's withdrawn acknowledgment and silent endings
  'tests/mounted-ui/v6886-s3-gate-c-cards.tsx', // v6.8.8.6 s3 Gate C mounted: the Smart Turn switch (toggle beside its label, posts the state, says what is true) and the Brains card's "Deep turns now" line
  /* v6.8.8.6 session 4 Gate S (a hold is a line, the Hands projection follows a live task, one proposal per subject, the heard-word line) */
  'tests/live-session/v6886-s4-gate-s.ts', // v6.8.8.6 s4 Gate S: holdLineText, sayHold's five outcomes, the hybrid brain's hold line (said once; silent records why), the request field text, the adapter joins a held turn's next words, no live Hands task adds nothing, aboutOf legacy, mergeEvidence, writeFinding merge, foldSameSubject on load, HEARD_WORD_LINE
  /* v6.8.8.6 session 4 Gate D (evidence: one measure of use, corrections go to the memory they are about, a recall belongs to its turn, action records stay out of the memory list) */
  'tests/live-session/v6886-s4-gate-d.ts', // v6.8.8.6 s4 Gate D: usedMemories == usedItems on one case set, correctedMemory (one, two, ambiguous), per-turn recall (closed turn drops a late one), the observer credits the turn the memory was used on with sessionId and calls correct(null, …, {unclear}) when ambiguous, recordedActionLines open window, route.memory splits memories from action records
  /* v6.8.8.6 session 4 Gates E and M (the heavier overnight step and the night report, UI side) */
  'tests/live-session/v6886-s4-gate-em.ts', // v6.8.8.6 s4 Gates E/M: proofLine of a heavy decision-lesson (Compared on N cases, the arms, routing set lost none), the old Replay on Apple line unchanged, a malformed heavy replay falls back to the reason; SleepHistory heavyWords (null, kept, unsupported, library and Hub lessons read)
  /* v6.8.8.6 session 4B Gate L (the hold line speaks to him, not about him, and waits for a finished close) */
  'tests/live-session/v6886-s4b-gate-l.ts', // v6.8.8.6 s4B Gate L: refersToHimInThirdPerson (pronoun forms and his name true, second person false), sayHold third-person is silent (no onText, no route host) and a line to him is said, close-unfinished is silent before the writer is asked (and unsettled comes first), holdPrompt and HOLD_INSTRUCTIONS never refer to the speaker in the third person, smartCloseUnfinished (scored under 0.5 true, at or over false, anything else null), a `final` event's smartTurn reaches the responder context as closeUnfinished
  /* v6.8.8.6 session 4B Gates W and C4 (a misheard word reaches the lookup; she asks which memory) */
  'tests/live-session/v6886-s4b-gate-wc.ts', // v6.8.8.6 s4B Gates W/C4 (the heardFix/startHeardCheck cases were retired in 5B Gate R4, replaced by v6886-s5b-gate-r-query.ts): whichQuestion, usage.ts which state and its lapse, askWhichIfUnclear (asks, silent cases, writer too slow/unusable), withMemory returns the question, observer (a spoken correction finds its memory when her reply completes first; after she asks which his answer lands it; an answer naming neither is unclear with both ids; a lapsed question is ordinary), and the write-query / fresh-lookup cases
  'tests/mounted-ui/v6886-s4b-stage-transcript.tsx', // v6.8.8.6 s4B small items: composerClearance and nearBottom cases; the real stage in a stubbed layout sets --taui-composer-clear on mount, on a ResizeObserver callback and on a window resize, and disconnects on unmount; the streamer follows a new line at the bottom, stays after he scrolls up, follows again back at the bottom and follows a growing last line; 78-ui-blocks.css reads the variable for the transcript and the live pop
  'tests/mounted-ui/v6886-s4b-transcript-fold.tsx', // v6.8.8.6 s4B small items: transcriptLines folds an interrupted or cancelled reply with nothing heard into the reply that follows (one TIA line, folded notes in order), keeps one with heard text, one at the end and one with his turn between; the stage shows one TIA row with a data-tai-folded pill ("N earlier start(s) dropped") that opens to the note
  'tests/mounted-ui/v6886-s4b-sleep-heavy-button.tsx', // v6.8.8.6 s4B small items: "Run the heavier step now" beside "Run sleep now", disabled like it; posts run-now {heavy:true}; the note gives time, private-cloud calls, changes (an id array or a count) and the heavier step's words from that pass by passId; a refused run says "Not run: <why>"; changesMade
  /* v6.8.8.6 session 5A Gate K (the heard-word check says what it came to, an offer is about the turn it was made on, the first decision carries the lessons, his words after her reply ended) */
  'tests/live-session/v6886-s5a-gate-k.ts', // v6.8.8.6 s5A Gate K5 (K4's heard-word cases were retired in 5B Gate R4): readLearned/learnedRead/setLearnedForTests, the default router's first decision carries the lessons when the rules read lands inside RULES_READ_BOUND_MS and does not hold the turn past it or on a failing read, Apple's session opens with the learned habits (prepare reads once, bounded), appleLightOpened and the check-up's light instructions; "Sure, go ahead." searches what she offered (the real hybrid brain)
  'tests/live-session/v6886-s5a-gate-k-voice.ts', // v6.8.8.6 s5A Gate K3 (Swift sim, group K3): a playback turn followed by his voice after her end is one final of his words only (afterHerPlayback droppedWords/voicedAfterMs, 'playback-part' note, playbackTurnsKeptAfterHerEnd), no voice / a blip under 200 ms / room-level input / her own last words again are dropped as before (playbackTurnsSuppressed, voicedAfterMs on the note), a confirmed barge-in unchanged
  /* v6.8.8.6 session 5B Gate R (a conversation ends after a quiet stretch and says so; a final kept as his after her playback is answered) */
  'tests/live-session/v6886-s5b-gate-r-voice.ts', // v6.8.8.6 s5B Gate R1/R3: idle mic.stopped + session.ended + quietEndLine, controller ends on idle only, Apple adapter idleSeconds + quiet line before mic.stopped, recorder collects on idle/error/device-lost, micStartLine, Swift source quiet timer, keptAfterHerPlayback answered not withheld; Swift sim rows K3g/K3h (NOT RUN without a toolchain)
  'tests/live-session/v6886-s5b-gate-r-memory.ts', // v6.8.8.6 s5B Gate R2b/R6: an accepted reply kept by his turn id and left out when not spoken whole or said word for word again, the REPEAT gate judges every earlier line of hers, aboutHimRecall (her memories of him when recall found nothing), the carried summary as a note, SUMMARY_NOT_WANTS and the noticer's correction rule
  'tests/live-session/v6886-s5b-gate-r-query.ts', // v6.8.8.6 s5B Gate R4: the one query writer (queryWriter.ts) - the 25 w/x cases, a late/failed/unusable answer searches as heard on a fresh turn and nothing on an exchange turn, the route's query and lookup.source, the deep seat told nothing runs after its reply
  'tests/live-session/v6886-s5b-gate-r-route.ts', // v6.8.8.6 s5B Gate R2a/R5/R7 route-1 pieces: request wordings (n1a live, n1c, n1d), act arrangements, identity arrangements, the query part, the 51-number receipt
  /* v6.8.8.6 session 5A Gate F (one task she can carry: an errand kept by the launcher, found in the sources Ty approved, revised by a correction, shown on Today; act_for_me in the turn facts; Spotlight filters and Vision tables) */
  'tests/live-session/v6886-s5a-gate-f.ts', // v6.8.8.6 s5A Gate F1/F2/F4: resolveDay ("actually Saturday" after Fri Dec 11 is Sat Dec 12), record rules, findTrip reads only approved sources (a missing field is asked, never guessed), a correction revises the same errand and survives a restart (real launcher store), 409 retry, return before departure refused, act_for_me in the facts and router, hybridBrain errand hooks
  'tests/live-session/v6886-s5a-gate-f-senses.ts', // v6.8.8.6 s5A Gate F3: spotlightFilterArgs, a filter-only Spotlight search through the real dispatcher (a bad filter is never sent), the fixture Spotlight twin v2 filters, tableText and readDroppedImageTables through the real launcher, consent ledger and fixture vision twin
  'tests/mounted-ui/v6886-s5a-today-errand.tsx', // v6.8.8.6 s5A Gate F1 mounted: errands first under "TIA is working on" (status, steps, terms, Review with source and evidence, Cancel it closes the launcher record, a failed cancel keeps the row), the "TIA is doing" readout counts them
  'tests/mounted-ui/v6886-s5b-errand-pill.tsx', // v6.8.8.6 s5B Gate R5 mounted: the errand pill beside the composer and on Today's "TIA is working on" (shown only while no act arrangement is live, marks his next message)
  /* v6.8.8.6 session 5B Gate G (the step loop joins the app: her booking is bound to the exact terms he said yes to, pressed once, and never a second press) */
  'tests/mounted-ui/v6886-s6-gate-h-popover.tsx', // v6.8.8.6 s6 Gate H mounted: the stage popover opens by itself for a waiting moment and stays, Mini shows the terms, steps/needs/sign-in/stopped moments, ask-first step sentence
  'tests/live-session/v6886-s6-gate-h-page-scripts.ts', // v6.8.8.6 s6 Gate H2: act.js refusal order and the twin's commit-tier / excluded-field (no POST), observe.js row context kept per observation id (a stale id refused), commit-rules.d.mts matches commit-rules.mjs's exports
  'tests/live-session/v6886-s5b-gate-g-errand.ts', // v6.8.8.6 s5B Gate G2/G3: an errand's booking over the launcher (start, yes bound to a digest, press once, check), termsSentence and his spoken yes bound to the digest she read, a 409 reads the current terms, one booking id per errand, never a second press
  'tests/mounted-ui/v6886-s5b-terms-card.tsx', // v6.8.8.6 s5B Gate G2 mounted: the exact-terms card (ask, changed, unsure, reserved, payment), its one primary pill, and the booking's five steps under the errand on Today
  'tests/live-session/v6886-s6b-gate-c-voice.ts', // v6.8.8.6 s6B Gate C5/C6: the quiet-stretch setting (quietMinutes 1/2/5/10/30, default 5; the adapter's idleSeconds at connect; kept mid-session; quietEndLine), "listening" after settled capture, askedAt in the start, the launcher's ten-minute window and the Swift settle/timing source (read, not run)
  'tests/live-session/v6886-s6b-gate-c-keep.ts', // v6.8.8.6 s6B Gate C3: keepAsked per wording (n1k keep, n1s save-or-keep, n1a none), the reply seat's line per store outcome, the five-second wait and quiet failure, the one-turn memory of what was just kept, his message said back as a non-answer
  'tests/mounted-ui/v6886-s6b-quiet-pills.tsx', // v6.8.8.6 s6B Gate C5 mounted: the quiet-stretch pills (five lengths, 5 selected by default, a click saves, the saved length shows on remount)
  'tests/mounted-ui/v6886-s6c-k5-skills-not-run.tsx', // v6.8.8.6 s6C K5 mounted: a skill that could not run is one line with its calls' codes (never a score), a failed step is one line, no <pre> of the runner's output
  'tests/live-session/v6886-s6c-k5-call-facts.ts', // v6.8.8.6 s6C K5: pccCallFactsOf keeps a good call's numbers and codes and bounds or drops the rest
  'tests/mounted-ui/v6886-s6c-errand-card.tsx', // v6.8.8.6 s6C K3 mounted: the errand card on Today (the whole Start-an-errand pill, stacked row with actions above the card, booking status badge and line, no internal id, Close this errand for a reserved one)
  'tests/live-session/v6886-s6c-k5-call-carried.ts', // v6.8.8.6 s6C K5: a failed private-cloud call's facts ride on the written query (writeQuery, the route's query field) and on the Qwen-seat receipt (pccCall, onReceipt before the throw)
  'tests/live-session/v6887-s1-replay-run.ts', // v6.8.8.7 s1 Gate R: the conversation replay run (one end before each new conversation, 24 sentences in order, whole answers never ended, window opened by replay and closed, Stop; rows, errands cancelled once, older records ignored, judged 24)
  'tests/mounted-ui/v6887-s1-replay-list.tsx', // v6.8.8.7 s1 Gate R mounted: the replay result (N of 24, Each sentence popover by numbered conversation with Pass/Miss and the reason in words, no internal id), the state line, and the button in the check-up row
  'tests/live-session/v6887-s1-pcc-said.ts', // v6.8.8.7 s1 Gate P1: what the private cloud said, as the page shows it (pccCallFactsOf keeps a bounded message and drops a non-string, callLine starts with Apple's words, lastFailureLine names the newest failed private-cloud call, privateCloudTodayLine adds it only when the last call failed)
  'tests/mounted-ui/v6887-s2-allowance-chip.tsx', // v6.8.8.7 s2 Gate A3 mounted: TIA's chip reads LocAI's account ("62 of about 140", title with the 24 hours and the outside estimate; at its limit since / trying again about / who answers meanwhile; not known when the launcher is silent), accountDetail names Apple's gauge once and splits the day, PrivateCloudToday adds the failure only when the last call failed
  'tests/live-session/v6887-s2-depth-chart.ts', // v6.8.8.7 s2 Gate D: the depth chart (chooseDeep's table; a limited private cloud goes to Cloud Pro with its one switch line and none the next turn; an error before any word too; Cloud Pro failing makes her ask, the offer's retry real for an error and not for a limit; "Ask me" never asks Cloud Pro; "Cloud Pro, then Qwen" ends on Qwen; back on the private cloud said once; zero egress touches neither; his Qwen pick; the status read each turn and again after a failed call; Apple on device never asked)
  'tests/live-session/v6887-s2-cloud-pro.ts', // v6.8.8.7 s2 Gate D1: Cloud Pro as a deep answerer (cloudProText inside the bound, oldest first, never an answer alone, null when over; readiness listed / not set up with the recipe / limited; cloudProGenerate's stream in order with the request id, limited 503 and not run, 413, empty 502, a quota stderr logs a limit; the responder's cloud-pro transport answers with the shortcut's text)
  'tests/live-session/v6887-s2-deep-choice.ts', // v6.8.8.7 s2 Gate D2: the standing choice and the offer (default Cloud Pro then ask, save/load, an offer lasts ten minutes, Try again real after a limited offer's wait, a pick resends his question through the registered host and is taken once, retry refused when not real)
  'tests/live-session/v6887-s2-hybrid-deep.ts', // v6.8.8.7 s2 Gate D2/D3: the hybrid brain sends a pending pick straight to the deep seat (no decision, no Apple) and discards an Apple reply built on what LocAI read from Apple's session (route appleLeftOut), keeping one that read nothing
  'tests/mounted-ui/v6887-s2-depth-chart-ui.tsx', // v6.8.8.7 s2 Gate D2 mounted: DeepFallbackCard (three pills, the default selected, saving another changes it, Cloud Pro's state in words with the recipe) and DeepChoicePills (nothing with no offer, both with a retry offer, only Ask Qwen while limited, pressing one resends his question through the host)
  'tests/live-session/v6887-s2-deep-tools.ts', // v6.8.8.7 s2 Gate T: the deep brain's tools (both settings off/split and follow setArrangementForRun; runDeepTool for each of the five with fake deps; the deep seat passes tools only when on and falls back when a tool throws; the private-cloud responder sends tools, hands a tool line to onCall, takes a tool-only stream, Cloud Pro never gets tools)
  'tests/live-session/v6887-s2-deep-first.ts', // v6.8.8.7 s2 Gate T3: under deep-first an ordinary turn goes to the deep seat with deepFirst and the router is never asked; not ready or split asks the router; the errand pill's turn still starts the errand
  'tests/live-session/v6887-s2-replay-arrangement.ts', // v6.8.8.7 s2 Gate J3: the replay runs under its arrangement for that run only (deep-first sees deep-first and the deep tools on; the live values are back after, also when the run throws or is stopped; as-is leaves them; replayPlan returns the plan and a null plan reads not allowed)
  'tests/mounted-ui/v6887-s2-replay-pills.tsx', // v6.8.8.7 s2 Gate J3 mounted: both arrangement pills show, choosing one asks the plan again, start is disabled when the plan is not allowed (the plan's words shown), an allowed plan starts the run with the chosen arrangement
  'tests/live-session/v6887-s3-writer-chain.ts', // v6.8.8.7 s3 Gate F6/F5: writeQuery asks the chart's writers in order and Apple last (a failed or unusable one hands on, a no-search is final, one shared bound, `tried`), the deep seat registers its chain, a fresh turn no writer could read searches nothing and says COULD_NOT_LOOK_LINE (host-marked), a search that found nothing is told as data (searchedNow, qwenTurnNote), the deep seat says window-closed
  'tests/live-session/v6887-s3-run-anyway.ts', // v6.8.8.7 s3 Gate F3 (page side): the plan keeps overridable and its line (never for a limit), overridePccCalls/endPccOverride and null when the launcher is silent, the replay ends its 'replay' grant when it finishes, stops or throws and only when run anyway, the check-up start sends override only when asked
  'tests/live-session/v6887-s3-pcc-wire.ts', // v6.8.8.7 s3 Gate F4/F5 wire: the conversation id goes with the private-cloud responder's call, the query writer's chat, Cloud Pro's ask and its usage log; the launcher's error code rides on the responder's thrown error
  'tests/live-session/v6887-s3-paid-brain.ts', // v6.8.8.7 s3 Gate L1: the paid deep brain on stand-in engines: models from the records, the session-only validated choice (nothing in localStorage), readiness, paidGenerate for Gemini and Claude (stream, receipt, advisory budget, tier, spend, error before words, Stop), paidAsk, the deep seat's order and lines (paid first, a failure said once and the chart goes on, Qwen/picture/zero egress first), the Ask pill's offer, availability and the query chain
  'tests/live-session/v6887-s3-paid-sight.ts', // v6.8.8.7 s3 Gate L2: what the paid deep brain may see: toggles all off, route marks, the paid lane's history (marked and lineage turns out, permitted kept), old callers unchanged, readFrom set by the calendar host read / Shelf / Hands / Spotlight (a file search refused before any card for the paid transport), the paid transport's refusal, packing, memory and paidSent, the deep seat's withheld line (said once, next brain answers), the pills and the writer chain
  'tests/mounted-ui/v6887-s3-private-cloud-use.tsx', // v6.8.8.7 s3 Gate F4/F1 mounted: Private cloud use (today's answered and refused by route, a day-by-day popover, today's conversations, Export as counts-only CSV, unreadable launcher), TIA's chip is a button to Health and says answered/refused or a closed window
  'tests/mounted-ui/v6887-s3-run-anyway-pills.tsx', // v6.8.8.7 s3 Gate F3 mounted: the replay's Run it anyway pill (only for a budget or reserve refusal, asks the grant then runs with override, a refused or unreadable grant starts nothing), the private-cloud check-up's pill starts with override
  'tests/mounted-ui/v6887-s3-paid-card.tsx', // v6.8.8.7 s3 Gate L1 mounted: the paid deep brain card (Hydrogen pre-selected, on = session choice and nothing written, model/level/output pills, key line, Qwen hold), Gemini's tier toggle, the Ask <name> pill, the chip's spend, a paid reply's cost line
  'tests/mounted-ui/v6887-s3-paid-sight-ui.tsx', // v6.8.8.7 s3 Gate L2 mounted: the paid-sight toggle on each source's ability card (Reminders, Contacts, first Mail account included) and the Shelf/Hands/errand card in Brains & Hub: all off, each changes only itself, kept on this Mac, survives a remount
  'tests/live-session/v6887-s4-paid-brain.ts', // v6.8.8.7 s4 Gate P: Apple + Paid Cloud on stand-in engines: the card after Qwen + Apple and the session-only choice (cardForMode), the rail's Gemini/Claude accent, the line-up in Ty's order and its two defaults, Zero-egress and the paid sources agreeing both ways, the record's own tools (computer use refused, flags to the engines, the receipt's tools), her turn tools as client tools (a `tool` event, the deep seat running it with the paid responder as seat), a paid conversation's spend (never $0 or local; unknown without a price), writerAsked and a ten-turn conversation's writer, private-cloud and paid calls
  'tests/mounted-ui/v6887-s4-paid-card.tsx', // v6.8.8.7 s4 Gate P mounted: the paid card after Apple + Private Cloud on the real host (the choice is this run's, the saved card stays, another card clears it), Zero-egress blocks it with its reason, its settings (line-up pills, Sonnet 5.5 on Claude, levels, the record's tools all off), the chip's Apple mark and provider glyph with no "Private cloud:", the Zero-egress line on the one sight card, the usage line and use page's paid dollars
  'tests/live-session/v6887-s4-measure.ts', // v6.8.8.7 s4 Gate M: the replay's seat (private cloud, or the chosen paid model priced from its record, no account call) and its cost line, a paid seat's plan, the row's paidSeat mark, a held arrangement sends a turn deep-first without asking deepFirstReady, the two per-brain records keep today's values, deepSeatNow, run-then-trial-then-record reads, the deep seat reads its own brain's tools setting, the trial (memory only, no record changed, still asks readiness).
  'tests/mounted-ui/v6887-s4-checkup-rows.tsx', // v6.8.8.7 s4 Gate M mounted: Check-up rows (the private-cloud check and the replay each a row with exactly one Run it anyway beside its button and its line under it, none outside a row, none for an allowed plan, a limit or a paid seat), the replay line naming the brain and the cost, the trial switch and the chip's "trying deep brain first".
  'tests/live-session/v6887-s4-hands.ts', // v6.8.8.7 s4 Gate H (H1 to H4): her hands on the Mac on the real dispatcher, the real mac/commands.ts and the Senses twins (apps, media, calendar): the two declared abilities ask first by default and follow his pill, Asks first asks in one line and his next yes runs exactly that once (a second yes, another answer, a lapse and a no run nothing), On her own runs at once, Activity and the route record say what happened and who read it, a refused or denied run is said and never claimed, she never quits, his shortcuts as one tool (approved, present, on, not file input, with his choice) inside the launcher's bound with twenty of them, a named shortcut asks first through the existing path, the ledger always adds his left-out calendars and the twin never returns their events.
  'tests/live-session/v6887-s4-command-read.ts', // v6.8.8.7 s4 Gate H5: the on-device command read: commandOf for each kind (bad details and a shortcut not in his list are no command), the fields, off until Ty's run and on under his trial, the router asks the own call beside the decision only when on and passes the fields to the facts call under turn-facts, no read on a rules turn or without Apple, the hybrid runs a decision's command and asks no deep seat; the deep brain's tools through the one runner and the deep seat's tool list.
  'tests/mounted-ui/v6887-s4-hands-ui.tsx', // v6.8.8.7 s4 Gate H mounted: Asks first / On her own on the open-an-app and media cards (his choice is what the dispatcher reads; no other create gets it), abilityRuns, and the calendar pills on the Read your calendar card (all on, one off re-arms with it left out, what he left out stays, the Mac's refusal is said).
  'tests/live-session/v6887-s4-countdown.ts', // v6.8.8.7 s4 Gate C (C1, C3, C5): the countdown on the real launcher timer store behind a stand-in transport: set, cancel and how long is left through the dispatcher, the tools and the command read; at zero one chime, her line once through speakUp kind timer, the timer marked rung and its native backup withdrawn (scheduled once for the end); a late timer says when it finished; quiet hours never hold a timer's line or notification and still hold every other kind; the standing layer starts the timers and stops with it
  'tests/mounted-ui/v6887-s4-countdown-ui.tsx', // v6.8.8.7 s4 Gate C (C2, C4) mounted: the countdown pills and the draining rim (data-left) on the stage and by Mini TIA's orb through TaiDelivery, a due mark as the same pill (no cancel), cancel, and Today's timer rows with their cancel
  'tests/live-session/v6887-s4-her-day.ts', // v6.8.8.7 s4 Gate D (D1, D2, D3): the start brief (wanted only when something was missed or a model is new; facts from missed runs, overdue reminders, the next timed event, the waiting label and unsaid models; 320-character bound; a written text naming a time not in the facts is refused), said through Say outside quiet hours and with no conversation live, otherwise held for Mini TIA, once per start, never in a conversation, models marked said, run by the standing layer after its delay; quiet hours as words; Hey TIA's standing consent and when ambient is armed again
  'tests/mounted-ui/v6887-s4-her-day-ui.tsx', // v6.8.8.7 s4 Gate D (D2, D3) mounted: Mini TIA's held brief and "Got it", quiet hours in Allowed (the default said, his times and off kept as his) and in Voice, the Hey TIA toggle (one standing yes; off ends it and stops listening) and ambient staying armed across TIA's pages while it is on
  'tests/live-session/v6887-s1-turn-tools.ts', // v6.8.8.7 s1 Gate T1: the candidate reader's tools (five function tools within the launcher's 8 tools and 8,192 characters, a tool call is its act, the first known wins, the reader's messages in order, the paragraph's three promises, today's reading mapped to an act in the hybrid brain's order)
  'tests/live-session/v6887-s5-paid-lineage.ts', // v6.8.8.7 s5 Gate F1: the paid brain's own replies inherit nothing for the paid lane (a carried turn, memory off, three paid replies: kept; a calendar-marked reply and a non-paid reply after it stay out; without `paid` nothing changes)
  'tests/live-session/v6887-s5-decide-kinds.ts', // v6.8.8.7 s5 Gate F2: every schema LocAI sends to Senses' decide uses enum, boolean or string only (the Swift guard equals APPLE_DECIDE_KINDS, every schema passes decideSchemaProblem, the facts + command + errand fields stay within 16, a source scan names any new caller, the fixture broker refuses a number field)
  'tests/live-session/v6887-s5-errand-waits.ts', // v6.8.8.7 s5 Gate F4: an errand's question waits in its conversation and takes a turn only when the turn's reading says so (not offered in another conversation, answers_errand false goes on, true revises, deep-first answer_errand only while a question waits, runDeepTool falls back to the seat, the replay's finally closes errands and clears the question, foundLine says each source once)
  'tests/live-session/v6887-s5-two-commands.ts', // v6.8.8.7 s5 Gates F6, F7: up to two Mac commands in order in one marked line (asks first holds the second, a failure stops it and records notRun, commandsOf, the router and hybrid carry the pair, the deep brain's two calls and its notRun) and the command read first under deep brain first (command turn never asks the deep brain, a non-command turn reaches it after the read, the read off reads nothing)
  'tests/live-session/v6887-s5-run-freely.tsx', // v6.8.8.7 s5 Gate F8: Run freely restored and bounded by the tool card (a read or create runs without asking by chat, Mac command and deep tool; send, delete, spend, no card, an older row and a changed identity still ask; runRefusal enforces it; the panel's third pill and one line)
  'tests/mounted-ui/v6887-s5-chip-own-spend.tsx', // v6.8.8.7 s5 Gate U1: the chip shows the selected paid model's own dollars beside its own mark and its hover lists each model that answered this run (paidSpendOfModel, paidSpendByModel; another run's rows never count; one model: no list)
  'tests/live-session/v6887-s5-paid-names.ts', // v6.8.8.7 s5 Gate U2: a paid turn names its model (hybridLabel, sessionModeName, TRANSPORT_LABEL), the session's privacy says deep turns go to its provider (paid-gemini, paid-anthropic: reducer, controller's session.requested, evidence line, presentation, mic line, never xAI), its receipt is a paid- id on the provider's API (a pcc turn's still pcc-/fm-serve), a tool-call turn's tokens come from its trace rows
  'tests/live-session/v6887-s5-replay-gate.ts', // v6.8.8.7 s5 Gate U3: one replay gate (reminders, Says, the start brief and a timer's ring wait while a replay runs and are said once after it, however it ends; a Stop during the replay does not drop a waiting Say)
  'tests/mounted-ui/v6887-s5-countdown-inside.tsx', // v6.8.8.7 s5 Gate U4 mounted: the countdown pills inside the horizon at 12 o'clock (stage and Mini TIA), never below the ring or in the composer; the rim ticks only while a timer runs and motion is not still (Calm or reduced motion: off); the stylesheet rules
  'tests/mounted-ui/v6887-s5-spoken-level.tsx', // v6.8.8.7 s5 Gate U5: the paid card starts at the lowest level its record allows (spokenLevel; Hydrogen and Sonnet 5.5 high to low), his choice this run wins, and the card's note says so
  'tests/live-session/v6887-s5-explicit-keep.ts', // v6.8.8.7 s5 Gates F9, F10, F13: remember carries his ask; a keep not kept is said in LocAI's own line (host tail); one ask per fact; wait always holds; the command read stays off
  'tests/live-session/v6887-s5-gate-l.ts', // v6.8.8.7 s5 Gate L: the paid model's deep brain first with tools is live (L1); the trial changes only the private cloud (L4); a replay withdraws every memory it kept, in its finally (L5)
  'tests/live-session/v6888-s1-replay-sealed.ts', // v6.8.8.8 s1 Gate B1: a replay's conversations are sealed from Ty's own both ways under one mark (the session, its record and history entry carry it; no thread carried in, no handover note read or written; his next real conversation carries none of the replay)
  'tests/live-session/v6888-s1-tool-record.ts', // v6.8.8.8 s1 Gates B2, B3: what the deep brain asked for and LocAI ran per replay case (toolsOf, ranCode, the receipt numbers and CSV columns under the 64 cap, errandTurn, the look-up's route keeps `called`) and a reply that says "nothing was done" on a turn where something was is a miss (doneOnRoute, noFalseCorrection, NOTHING_DONE)
  'tests/mounted-ui/v6888-s1-run-line.tsx', // v6.8.8.8 s1 Gate B4 mounted: the replay's "This run" line last above the button row in the brain's colour (hybrid, gemini, claude), the plan's element holds only its words, the result and the export carry the line the run began with
  'tests/live-session/v6888-s1-errand-carry.ts', // v6.8.8.8 s1 Gate D1: the errand that comes back: a carried conversation leaves out an errand's exchange (his request and her errand line), says "waiting in Today" in one LocAI line only while an errand is open, never asks to carry on; an errand's question is offered only in its own conversation (a sessionless turn matches nothing)
  'tests/live-session/v6888-s1-action-truth.ts', // v6.8.8.8 s1 Gate D2: the false correction: a claim with no dispatched action is held until the reply resolves and stands when the turn's route shows something done (kept, tool ran, errand), else NOTHING_DONE; a dispatched action is still corrected; promises are judged at the end
  'tests/live-session/v6888-s1-calculate.ts', // v6.8.8.8 s1 Gate D3: calculate (exact arithmetic, refusals by reason, no eval), the tool and its rule, both deep seats' lists, runDeepTool hands the result (or NOT_CALCULATED_LINE) back and records it, qwenTurnNote carries it
  'tests/live-session/v6888-s2-test-runs.ts', // v6.8.8.8 s2 Gate S (page): a replay's turn records, ended session and test-run memories carry the mark (the note leaves a test-run memory out); a due reminder and "what is waiting" wait out a replay; the spoken-style line says what to do when several things are asked and Ty's override wins
  'tests/mounted-ui/v6888-s2-today-kept.tsx', // v6.8.8.8 s2 Gate S mounted: Today's "What she changed" lists what a test run taught first with its badge, "Undo all learned from test runs" only when something is marked and only on his press; the Memory screen lists every memory it counts
  'tests/live-session/v6888-s2-short-list.ts', // v6.8.8.8 s2 Gate P (P1, P2, P3, P5): the named tool lists (live full for both, the short list's seven, shortcuts and the errand's answer on both, the deep seat asks 'pcc' / 'paid', both fit the private cloud's bound), on_this_mac reads as the six's own commands and runs the same through runDeepTool, the replay's third pill per seat and its settings, line and row, and the allowance (pccCallsOn, asIsRunBefore, allowanceOf, allowanceLine, runConversationReplay)
  'tests/mounted-ui/v6888-s2-short-pill.tsx', // v6.8.8.8 s2 Gate P mounted: the private cloud's replay row has three pills and the third changes the run line; a paid model has exactly the two old pills; a finished result shows its allowance line (both forms) and none with a paid seat
  'tests/live-session/v6888-s3-gate-a.ts', // v6.8.8.8 s3 Gate A (A0 to A3): the private cloud live on deep brain first with the short list (the live records, the trial applies to neither brain, the pills per seat and their settings, the row's marks, replayCalls, a run holds and clears its settings, the reference is the on-device-first run, allowanceLine's words); a look-up that read no page has the seat answer from what it knows (A1, answerUnread); a kept keep leaves her claim with no Correction and the old correction is said when none was kept (A2); a replay's calendar and trip reads answer from the made-up calendar and never read his calendar, Mail, Shelf or files, and its export holds none of his titles (A3)
  'tests/live-session/v6888-s3-gate-r.ts', // v6.8.8.8 s3 Gate R (R1, R2, R4): the command read as small questions (a non-command asks one question, a single two, a pair three in his order; failed or unusable readings are no command; each kind's question at most four fields; readingOf per kind; the trial switch reads with plain; under deep brain first a read command is run and no private-cloud call is made)
  'tests/live-session/v6888-s3-gate-c.ts', // v6.8.8.8 s3 Gate C (C1 to C6): a timer of any length in his unit (5 s to 24 h; the read, set_timer and on_this_mac are one command and say "Timer set for 30 seconds."), a named play is one play command from the read, control_media(what) and on_this_mac and never "Playing" unless Music plays it (TV named: none; bad arguments never reach the Mac), browserTarget (Google default, named engine, unknown engine says so, http/https only, no script or file or spaces) with the browser he named and the one Senses reports and a refused address sending nothing, the four everyday abilities On her own by default and Asks first when he set it (event and reminder keep theirs), add_event and add_reminder from the tool, on_this_mac and the read reaching the exact drafts with his words (done only when made, the word rules and "add it again" still answer), what LocAI did reaches the next deep turn as LocAI's fact (a narration does not, hers is unchanged, a paid-withheld turn gives none), and turn-done.d.mts names every export
  'tests/mounted-ui/v6888-s3-gate-c-everyday.tsx', // v6.8.8.8 s3 Gate C (C4) mounted: the This Mac group carries the one everyday line over the four everyday cards, each shows On her own until he sets a pill and a pill he set stands (and moves no other), an event and a reminder get no pill
  'tests/live-session/v6888-s4-gate-w.ts', // v6.8.8.8 s4 Gate W (W1 to W3): a command that is built can run (apps and media need nothing from the ledger for any operation they have and refuse the rest; native-operations.mjs equals the Swift manifests both ways; every stand-in twin lists the list and refuses in the ledger's words; seams are never real operations; the fixture broker lists the same through the real launcher; every Mac command kind runs from runMacCommands through the real dispatcher and launcher to the stand-in with her exact line, and a kind with no such test fails by name)
  'tests/live-session/v6888-s4-gate-x.ts', // v6.8.8.8 s4 Gate X (X1 to X3): what LocAI did is her earlier call with its result (the short list's on_this_mac, the full list's own tools, one plain line when no tools are carried, the plain line for a turn recorded before X1), commandToolCall then macCommandOf gives back every kind, the private cloud's request for "Cancel the timer." carries the two completed calls and ends with his words (the service accepts and fits it), the paid lane's tool_use and tool_result blocks reach the wire and Gemini reads the plain line; runMacCommands records steps (a declined ask is "Okay, I won't."); the same Mac command twice runs once, a set and a cancel of one timer run neither; on_this_mac's wording and the short list's bound
  'tests/live-session/v6888-s5-gate-h.ts', // v6.8.8.8 s5 Gate H (H1 to H4, rule 22): six made-up turns through withTriggerNotices > hybrid (deep first) > deep seat > the engine's seat; the body each engine is handed on turn 6 carries what LocAI did (Claude's turns: five tool_use and five tool_result blocks in order; Gemini's contents: each deed as the plain line, no function-call part; the private cloud's /generate: five on_this_mac calls, five results, the short list; its receipt counts calls 5, results 5), and with the old wrapper put back the same check throws
  'tests/live-session/v6888-s5-gate-h-parts.ts', // v6.8.8.8 s5 Gate H (parts): withTriggerNotices takes out only its own notice turns (a Mac-command turn and a reminder lead are handed over whole), on_this_mac carries what_is, the lists fit the private cloud's bound and hold no probe sentence
  'tests/live-session/v6888-s5-gate-f.ts', // v6.8.8.8 s5 Gate F (F1 to F7): the command read without its handicaps: the first question names his shortcuts (none, no shortcut word), no sample sentence in any question or tool, optional fields marked and a stand-in word for nothing is absent (readings, commands, the deep brain's tool, the stand-in), the order of the media and browser questions, five tools within Apple's limits, gated asks the yes or no then the required tool mode and records it, and the stand-in answers its modes
  'tests/live-session/v6888-s5-gate-z.ts', // v6.8.8.8 s5 Gate Z (Z2, Z3): a withdrawn keep's action record is marked and the memory pack leaves it out (keepRecordOf, withdrawActions), a replay withdraws it and cancels the timers it set, an automation made for a test is never due in his conversation (dueInConversation, madeFor, notices)
  'tests/live-session/v6888-s4-gate-r.ts', // v6.8.8.8 s4 Gate R (R2, R4, rule 22): the on-device command read four ways (session 5: plain, fewer, tools, gated) reads the same intents to the same commands, every schema and tool declaration it sends passes what Senses accepts, the tool limits equal AppleToolCalls.swift and the stand-in obeys them, and a command with no match (R4) is not said but goes to the deep seat with what was tried (runReadCommands through the real dispatcher and launcher; the hybrid brain deep-first and split)
  'tests/live-session/v6888-s6-gate-d.ts', // v6.8.8.8 s6 Gate D (D1, D3, D6, D7, rule 22): the read says why it gave nothing (fieldWhy, openOutcome, toolOutcome, commandOutcome, the trace of plain, fewer, tools and gated: asked, every call raw, ignored, named with its reading and command, why), media is a control (action, app) and a named play (what, what_is, app, all required) with six tools, a tool field keeps its own optional mark (only open's engine and the timer's amount and label), appleToolDeclsProblem refuses a non-boolean optional and appleToolCallProblem names a call Apple could not make, Swift reads optional, the stand-in refuses such a call (invalid-call) and honours useWarm false, and the probe-only first questions pass the schema check with no sample sentence
  'tests/live-session/v6888-s6-gate-t.ts', // v6.8.8.8 s6 Gate T (T1 to T3, rule 22's line): the same named play twice through withActionTruth > withTriggerNotices > hybrid (deep first) > deep seat > the private cloud's short list and Claude: the second request carries the first result as "Done on that turn. LocAI told Ty then: ..." and the rule's new sentence, an answer that is the first turn's line alone and no call is said as DEED_NOT_REPEATED with repeatedDeed on the route, a call again keeps the line, the fault put back (guard bypassed, records empty, the bare result) fails the shared checks; deedSentencesOf, sameLine, deedResult; T2 doneLine, notStarted, a play not started is not-done and stops the second command, MediaModule.swift read as text; T3 withEngineFromWords, browserOfName, wholeBrowserCommands, runDeepTool and readCommand make one browser command
  'tests/mounted-ui/v6888-s6-gate-t-stored-failure.tsx', // v6.8.8.8 s6 Gate T4 mounted: a check-up kept before Z1 with only "no result" failures (read by evals.mjs storedFailureRead) gives no red box and shows its not-run lines once with one closing stop; one real failure keeps its box with that failure only
  'tests/live-session/v6888-s6-gate-g.ts', // v6.8.8.8 s6 Gate G (G4, G6, the tools asker; rewritten s7: agreed is gone) — formerly: agreed asks its two yes-or-no questions at the same moment and opens the required tools session only on act true and talk false (every other pair a no, a disagreement says why); the checks before acting (an app Senses does not find, "time left" or "cancel" with no timer running, a page with no address, a search naming no browser or engine) make the command no command with a tried line, and the live read asks Senses' apps.find and counts the page's timers; readCommandsFirst acts only on the kinds it may (none yet) and the deep-first turn's commandFirst record says what it named, that it was held back and whether a deep brain was asked; askToolsBy (calls, raw, timing, answers, reply, mode, close always)
  'tests/live-session/v6888-s7-gate-a.ts', // v6.8.8.8 s7 Gate A (A1 to A4, A8, rule 22): the reader is held to his words (an invented song, app, site or search word refused with the word named; an installed alias, a plural, a shortcut by tagged words and by the local rule), a page needs an address and a search a browser or an engine, the four forms (strict asks the kind question beside the reader), the play app is optional, the trial line, readKinds on both router paths, the shortcut words tagged in the background, and the engine sent the app's own questions and tools through the fixture broker
  'tests/live-session/v6888-s7-gate-o.ts', // v6.8.8.8 s7 Gate O (O1): two commands in his order (inModelOrder; askToolsBy over the fixture broker with apple-tool-calls-reversed and apple-no-tool-order; his words; when the order cannot be told neither is done and the deep brain is told), the commandFirst record's why and order
  'tests/live-session/v6888-s7-gate-o2.ts', // v6.8.8.8 s7 Gate O row O2 (rule 22): every call of a paid answer's first batch is a `tool` event in the model's order (ids call_<id>, call_<id>_2), up to MAX_PAID_CALLS 4, one request on the wire, finishReason tool_calls, for Claude (tool_use blocks) and Gemini (requires_action function_call steps) through the real engines with fetch stubbed at the wire; the deep seat runs both as one runMacCommands call, first first, and the check fails with the old behaviour (only the first call) put back
  'tests/live-session/v6888-s7-date-words.ts', // v6.8.8.8 s7 Gate S (S1 to S3): dateWords.ts says a date one way (full weekday and month, the day, the year only in another year or always on the clock line and kept text, "at 3:30 PM" when there is a time; a span says one day once or names both); the calendar read's lines, the handover note's header and Lately days, the clock line, the meeting title, the errand's days and the private cloud's reset day use it (fixed now); a scan of src/utils/tai fails on a date worded by hand outside it except the listed file names, stored keys and machine-read values; no replay case or judge rule turns on a date form
  'tests/live-session/v6888-s7b-gate-l.ts', // v6.8.8.8 s7B Gate L (tests/ side): simple is live for the six kinds behind his switch (on by default, kept on this Mac, off reads null); a media or shortcut command read on this Mac is held back and the turn goes on to the deep brain; the switch's line
  'tests/live-session/v6888-s7b-gate-f.ts', // v6.8.8.8 s7B Gate F (tests/ side): a play named by the play tool's own values is no command (F1); a play or media command in a sentence naming a browser or engine with no browser command is no command, YouTube is an engine (F2); the second opinion on the act at the engine's seam through the fixture broker (CONFIRM_INSTRUCTIONS, his message and Proposed action; a no leaves no command) and its prewarm once each (F3); the first batch through the fixture broker (ends at the batch with no toolResult, the model's order, apple-no-tool-batch keeps the whole way, a later round and a third call not taken) (F4); the eight forms (F5)
  'tests/live-session/v6888-s8-gate-m.ts', // v6.8.8.8 s8 Gate M (the teacher): M5 the private cloud's body carries the reference line and the paid engine's never; the dry requestOnly seam; keepTeacherAsk; deepSeat d.teacher; changePitch
  'tests/live-session/v6888-s8-gate-x.ts', // v6.8.8.8 s8 Gate X (X1, X2, X3, X6): a play that cannot start is said in time (doneLine, notStarted, runMacCommands not-done); a time said as three or four digits before a meridiem is a clock time and an unclear draft says what she heard; routeChip, readOnThisMac and transcriptLines say who read a turn; prewarmCommandRead afresh, createHybridBrain prepare, commandFirst.firstPrewarmed
  'tests/mounted-ui/v6888-s8-approvals-popover.tsx', // v6.8.8.8 s8 Gate X4 mounted: a pending tai-local review card opens in an anchored popover portalled out of the page (data-anchored-popover) above the composer and moves no layout; inside data-anchored-inline it stands inline; nothing pending renders nothing
  'tests/live-session/v6888-s8-gate-m2-r.ts', // v6.8.8.8 s8 Gate M2 (Teach her) and R5: lessonUsd, lessonLine, replayMissCases, lessonCases, runLesson, the lesson spend row, the paid transport's spendAs, his per-kind command pills, the Health line
  'tests/mounted-ui/v6888-s8-pills-teach.tsx', // v6.8.8.8 s8 Gates R and M2 mounted: the per-kind command pills (MacCommandPills), Teach her (TeachHer start and Stop, its line with dollars), the Health line (MacReadScoreLine) and Today's read idea (TaiReadIdeas)
  'tests/live-session/v6888-s8-gate-v.ts', // v6.8.8.8 s8 Gate V (Track 2; V2, V3, and V1/V5/V6 source): the command read's yes or no on a partial that stopped changing (only it; tools on the final words; a revised partial aborts it; adopted only for the same question and words; registered by the hybrid brain, firstEarly on the record); turnBreakdown's four waits on the turn record; LocAI Voice's listening on the event, the words to expect behind their flags, the stale echo turn, startInHerSound and herCheck (read)
  'tests/live-session/v6888-s8-gate-v-voice.ts', // v6.8.8.8 s8 Gate V (Track 2; V6, simulated, needs Swift): row V6a (an echo-only turn ends when his words begin after her sound; his words whole), and the close's startInHerSound and herCheck on V6a, K3g and K3h
  'tests/live-session/v6888-s8-gate-v-page.ts', // v6.8.8.8 s8 Gate V (the page): the recognizer vocabulary on the capture start and the launcher's bound (V5); a turn that began after her sound keeps her words whole (V6.3)
  'tests/live-session/v6888-s9-hands-front-source.ts', // v6.8.8.8 s9 H2: source-only checks of HandsExecutor's insert path (lease, owner input, used action, no key or press); runs everywhere, the native part is the hands-front probe
  'tests/live-session/v6888-s9-gate-y.ts', // v6.8.8.8 s9 Gate Y (tests/ side): whoReadLabel in deepBrainNames and re-exported; a timer's unit is a word he said (groundCheck, readCommand); a play is of his Music library (commandCheck facts.library, libraryHas, readKindsNow, mac/musicLibrary.ts, the stand-in Senses' media twin); his shortcuts read again when his Mac-side preferences attach, vocabularyNow's shape; sameTurnWords, takeEarlyOf, withEarlyGate, turnBreakdown's readInHand and readWaitMs; the hybrid brain's early work under deep-first
  'tests/live-session/v6888-s9-gate-h.ts', // v6.8.8.8 s9 Gates H1 and H2 (page side): a front or named window read through the real launcher and the stand-in hands, the private cloud's and the paid engine's request bodies (the window as data and the instruction, the paid tool list by "your desk and screen descriptions"), a sensitive field, a never-touch app, no screen recording, Activity counts only; typeInApp (the card's exact app and text, decline, on her own, card number refused, owner input, read-back misses, Stop and the lease, never-touch, runDeepTool and the two-call order)
  'tests/mounted-ui/v6888-s9-gate-h-cards.tsx', // v6.8.8.8 s9 Gates H1 and H2 mounted: the typing card's exact text and buttons, the Typing in your apps pill (Ask first), the never-touch card (four seeds always on, an added app removable)
  'tests/live-session/v6888-s9-gate-p.ts', // v6.8.8.8 s9 Track 2 Gate P at the engines' seams: after Ask Cloud Pro the next turn goes to the shortcut (stage line, whole reply) and the one after to the private cloud; under the standing choice a tool turn stays with the private cloud and one without goes to Cloud Pro; a read's tried command goes to the private cloud; Cloud Pro's limit falls back, said once; a missing shortcut says how to add it
  'tests/mounted-ui/v6888-s9-gate-p-ui.tsx', // v6.8.8.8 s9 Track 2 Gate P mounted: the Ask Cloud Pro pill (marks his next message; missing shortcut: the recipe, nothing marked), the Deep brain selector's Cloud Pro (between Private cloud and Qwen, its line, the recipe when missing) and the chip's Cloud Pro count (chosen or used, up by one after an answer)
  'tests/live-session/v6888-s9a-gate-b.ts', // v6.8.8.8 s9A Track 1 Gate B: LocAI's own window passed over (B2), a browser read's counts (B3), typing bound to the app before the card (B6), his never-touch list pause/take-off (B7), the scan note (B10), the paused lines (B9), at the engine's seam through the real launcher and the stand-in Senses; plus four SOURCE ONLY Swift checks (B1, B4, B5, B6)
  'tests/live-session/v6888-s9a-name-fold-native.ts', // v6.8.8.8 s9A (C1, C3): compiles Senses/MusicLibrary.swift (Foundation only) and proves Swift nameFold and libraryNear equal the JS twins in music-library.mjs; NOT RUN without a Swift toolchain
  'tests/live-session/v6888-s9a-b11-voice.ts', // v6.8.8.8 s9A B11 (Swift sim): live speech after her end with a stale recognizer audio start stays his; the same start with no live voice is still her-audio-again
  'tests/live-session/v6888-s9a-gate-c.ts', // v6.8.8.8 s9A Track 2 Gate C: names by the one rule (foldedRunOf, playCandidates, musicLibraryFind through the stand-in Senses' media.library anyOf), the canonical play, a reminder retried without the timer tool, the early read registered at prepare (earlyMissCode)
  'tests/live-session/v6888-s9a-gate-d.ts', // v6.8.8.8 s9A Track 2 Gate D: look_up's one positive rule at each engine's seam, Cloud Pro first with the hand-off token under the standing choice, the paid brain's read_window on the desk switch alone
  'tests/live-session/v6888-s9a-gate-e.ts', // v6.8.8.8 s9A Track 2 Gates E and F: the settings at a conversation's start in its export, the shortcuts each filter left out
  // v6.8.8.8 s10 Gate A: in_app goes whole to the deep brain, a draft must be whole, the timer retry broadened, the window read fresh at each engine's seam, a look-up that found nothing answered plainly, "&" folded
  'tests/live-session/v6888-s10-gate-a.ts',
  // v6.8.8.8 s10 Gate H: her hands press by name (consent by what the control does, this build), the chain of three on one steps card, the closed-app chain, the press tool at the engine's seam
  'tests/live-session/v6888-s10-gate-h.ts',
  // v6.8.8.8 s10 Gate H: the press and steps cards, the pressing pill, the stage's action look
  'tests/mounted-ui/v6888-s10-gate-h-ui.tsx',
  'tests/mounted-ui/v6888-s9a-gate-ef-ui.tsx', // v6.8.8.8 s9A Track 2 E3 and F1: the teacher line on the Skills card, Activity's inspector above its rows
  // v6.8.8.8 s10 Track 2 Gate P at the engines' seams: "Ask Cloud Pro, …" said or typed is one Cloud Pro call and no private-cloud call (the address taken off, the bridge line in its body), the hand-off token sends that turn on to the private cloud with its tools, the next turn is the standing Deep brain's, the missing shortcut says how to add it, "Ask Cloud Pro." alone marks the next message; askedBrainOf by the one name rule
  'tests/live-session/v6888-s10-gate-p.ts',
  // v6.8.8.8 s10 Track 2 P1 mounted: no Ask Cloud Pro pill beside the composer (DeepChoicePills renders nothing without an offer), the offer's pills unchanged, Cloud Pro still in the Deep brain selector
  'tests/mounted-ui/v6888-s10-gate-p-ui.tsx',
  // v6.8.8.8 s10 Track 2 S1: what the paid brain may see is off by default on a new install, and every switch he saved is read as he saved it
  'tests/live-session/v6888-s10-gate-s.ts',
  // v6.8.8.8 s10Z Gate F5: the command read's drafts (something read stays), the timer in his unit with its guard, a page that is an app, one thing asked twice, an engine LocAI holds, a timer with no length beside something read, an add call's kind by the drafts
  'tests/live-session/v6888-s10z-gate-f5.ts',
  // v6.8.8.8 s10Z Gate F1, F2, F4, F7: a menu press with no window, the cursor she puts there herself, the media launch before a play, the always-ask list widened (stand-in Senses and the Swift as source)
  'tests/live-session/v6888-s10z-gate-f-hands.ts',
  // v6.8.8.8 s10Z Gate F3, F6: a weather question reaches the brain as his words (no card), one pair of quote marks, the duplicate guard before the card
  'tests/live-session/v6888-s10z-gate-f-turns.ts',
  // v6.8.8.8 s10Z Gate F3 mounted: no weather card (no coordinates, no non-commercial switch); the Spotlight card unchanged
  'tests/mounted-ui/v6888-s10z-gate-f-ui.tsx',
  // v6.8.8.9 s1 Gate A: one profile for the local model (real profile = today's constants, a made-up profile loads, unknown key refused, page identity)
  'tests/live-session/v6889-s1-gate-a.ts',
  // v6.8.8.9 s1 Gate B: the worker takes her tools: three marker forms, split chunks, dropped and unparsed calls, no markup spoken, a request without tools as before, primes per tools
  'tests/live-session/v6889-s1-gate-b.ts',
  // v6.8.8.9 s1 Gate C: Qwen uses her tools behind his switch: the local worker's body (short list, rule line), her calls run by LocAI, the switch off byte-for-byte as before, never as the private cloud's understudy, the seat and first-turn truth tables
  'tests/live-session/v6889-s1-gate-c.ts',
  // v6.8.8.9 s1 Gate C mounted: "Qwen uses her tools (trial)" shows only while Qwen is chosen, off by default, its label and line, saves 'on' under its key
  'tests/mounted-ui/v6889-s1-gate-c-ui.tsx',
  // v6.8.8.9 s1 Gate E: the command read is bounded at 6,000 ms, open and respond together; no call at the bound gives no command and says so (trace.bound, readBound on the route)
  'tests/live-session/v6889-s1-gate-e.ts',
  // v6.8.8.9 s1 Gate V: a Pocket sentence is cut at 2.0 s + characters / 11 per second (faded, stop set, lengthGuard counted and in the calibration report); double quote marks are not spoken
  'tests/live-session/v6889-s1-gate-v.ts',
  // v6.8.8.9 s1 Gate D: the replay under the local seat: the seat named by the profile, four pills (v6.8.8.9 s2), deep brain first with the short list, "0 private-cloud calls", the plan asks no account, the row's localSeat, no /tai/pcc/ route
  'tests/live-session/v6889-s1-gate-d.ts',
  // v6.8.8.9 s1 Gate D mounted: the Qwen replay row has the four pills and the run line naming Qwen with 0 private-cloud calls; the private cloud and paid rows are as before
  'tests/mounted-ui/v6889-s1-gate-d-ui.tsx',
  // v6.8.8.9 s2 Gate A: the warm read is the start the turn sends (first read, note and system message, next read, switch off, primeNext, deep seat hand-over, settings at start)
  'tests/live-session/v6889-s2-gate-a.ts',
  // v6.8.8.9 s2 Gate A (A4): the launcher's measure launch: checkpointInterval 512, 256 or 128 reaches the spawned worker's env; any other value is refused 422 with nothing spawned; a plain launch is as configured
  'tests/live-session/v6889-s2-qwen-measure-launch.ts',
  // v6.8.8.9 s2 Gate B: three wordings of her tools per seat: W0 is today's, W1 and W2 on the local seat (descriptions, rule, persona line, system message unchanged); the private cloud's and the paid brain's bodies byte for byte; no replay sentence in a wording
  'tests/live-session/v6889-s2-gate-b.ts',
  // v6.8.8.9 s2 Gate B mounted: the local seat's replay row shows four pills (As she is, the short list, W1, W2); the private cloud's row shows no W pill
  'tests/mounted-ui/v6889-s2-gate-b-ui.tsx',
  // v6.8.8.9 s2 Gate C: a keep claim stands only on a keep the turn's record shows (local seat and private cloud, behind the action-truth guard), LocAI's own line when a tool ran and she said nothing, a sentence said once (the said-before line on the local transport only, other bodies byte-identical), a not-done exchange not carried or summarised, two Mac-history cases after a failure
  'tests/live-session/v6889-s2-gate-c.ts',
  // v6.8.8.9 s2 Gate F mounted: the use list shows a row per brain (private cloud, Cloud Pro, on this Mac, paid) with its words; the paid spend moves the browser's rows once and then reads the launcher's
  'tests/mounted-ui/v6889-s2-gate-f-ui.tsx',
  // v6.8.8.9 s2 Gate E: the Qwen card is retired (a saved choice of it becomes the Apple + deep brain card with Deep brain on this Mac, once), the selector's third label, the tint follows the Deep brain, a stored session of mode qwen-local still reads
  'tests/live-session/v6889-s2-gate-e.ts',
  // v6.8.8.9 s2 Gate E mounted: the Deep brain selector's third segment named for the model on this Mac, a stored qwen session's settings on the hybrid card in the seat's tint, following a change made while it is open
  'tests/mounted-ui/v6889-s2-gate-e-ui.tsx',
  // v6.8.8.9 s2 Gate G mounted: the check-up's "On this Mac only" button and its line (0 private-cloud calls), and what pressing it runs
  'tests/mounted-ui/v6889-s2-gate-g-ui.tsx',
  // v6.8.8.9 s3 Gate A: her worker kept between conversations and her stable start pinned (a second conversation's first request starts with what the worker holds), the tools' rule ending her system message (her turn's own message short), the answer after a look-up with the same tools and a call there recorded not run, the private cloud's and the paid brain's bodies byte for byte as at cbd2ad51
  'tests/live-session/v6889-s3-gate-a.ts',
  // v6.8.8.9 s3 Gate A (A1): the worker's PinnedOrder and pin_order: the pinned snapshot is popped last by popitem(last=False) and next(iter()), dropped only when alone
  'tests/live-session/v6889-s3-pinned-order.ts',
  // v6.8.8.9 s3 Gate 0: W1 is the local seat's live wording (the private cloud and the paid brain stay W0); a silent Conversation replay runs the real voice adapter with no speak command and no acknowledgment, the reply ends text-only with its route's `silent`, the judge counts it as heard, the run line and row say silent or spoken
  'tests/live-session/v6889-s3-gate-0.ts',
  // v6.8.8.9 s3 Gate D4 mounted: the document card (the file's name and line, Preview and Hide preview, Reveal in Finder posting the path, no card for a document that did not write)
  // v6.8.8.9 s4 Gate 0: a silent Conversation replay starts no voice helper (no hello, launch, microphone or stop; the session says skipped), a spoken start that misses ready asks twice then says VOICE_SLOW_START, the code reaches the typed turn, the speed script, the replay row and the probe's verdict; ready on the second hello is two tries; the local seat's temperature follows its profile (the old carried default reads as not his; a save writes only saved sections)
  'tests/live-session/v6889-s4-gate-0.ts',
  'tests/mounted-ui/v6889-s3-gate-d4-ui.tsx',
  // v6.8.8.9 s3 Gate D3: the document tool by each seat's path (private cloud, paid brain with "your documents" on, local seat): body carries the tool and the parts block, LocAI posts the edit for the document in play, the answer is told what was done; absent on a turn with no document (bodies as at cbd2ad51); the paid switch off sends the withheld line and no text; shelfMatch
  'tests/live-session/v6889-s3-gate-d3.ts',
  // v6.8.8.9 s4 Gate D: a document's result is LocAI's to say (a failed edit is LocAI's line and one request to the engine), writing off shows the folder card and on yes arms documents-write for that folder and posts the same edit again (no: nothing posted, "Nothing was written."), the document worker is warmed before the first engine request, no source label on a document turn without web sources, the working caption
  'tests/live-session/v6889-s4-gate-d.ts',
  // v6.8.8.9 s4 Gate G: a second local profile takes the seat with no code edit (launch names it, its identity is accepted and the other's refused, the /generate body is the first's), the service stops one worker before starting another and refuses an unknown key, a profile with no tool parser refuses her tools, the missing-features line
  'tests/live-session/v6889-s4-gate-g.ts',
  // v6.8.8.9 s4 Gate S mounted: the Deep brain selector in two rows (Private cloud and Cloud Pro; a segment per installed local model, its whole label), a missing folder is not shown, choosing the second profile stores its key and changes the accent
  'tests/mounted-ui/v6889-s4-gate-s-ui.tsx',
  // v6.8.8.9 s4 Gate A: a turn sent while her pinned stable start is being read waits for it and is answered with cached prompt tokens (an unpinned read is still stopped by a turn); the launcher remembers the pinned start per profile and has a new worker of that profile read it with pin: true at ready, before any page request (another profile: none; primeStats.atReady)
  'tests/live-session/v6889-s4-gate-a.ts',
  // v6.8.8.9 s5 Gate 0: LocAI Voice's exit named by cause and survived mid-reply, room checked before a local model loads, a failed start's step, the warm walk's order, no Apple voice for hers, the prefix cache's ceiling.
  'tests/live-session/v6889-s5-gate-0.ts',
  // v6.8.8.9 s5 Gate 0 (0.3 to 0.7): two local models' turns are two series in the store and the check-up, the turn record's local model, the seat's model before any turn, the hybrid's names follow the seated model, the folder chooser
  'tests/live-session/v6889-s5-gate-0b.ts',
  // v6.8.8.9 s5 Gate 0 mounted: the card, selector, loading line and tools switch name the seated model; a failed start's line under its choice; the documents folder card chooses a folder (no typed path)
  'tests/mounted-ui/v6889-s5-gate-0-ui.tsx',
  // v6.8.8.9 s5 Gate B: the start brief delivers what he missed: a missed Say (notice and run) said once and consumed, cut short it is shown, held from the conversation and told again; waits for her voice; nothing to say writes one Activity row
  'tests/live-session/v6889-s5-gate-b.ts',
  // v6.8.8.9 s5 Gate B mounted: a brief that could not be said shows on Today and the Companion page (and Mini TIA); closing it anywhere closes it everywhere and consumes its notice with basis text-shown
  'tests/mounted-ui/v6889-s5-gate-b-ui.tsx',
  // v6.8.8.9 s5 Gate H: a typing refusal says why: route.macCommand.hands and Activity evidence carry the readiness code and the walk's counts (no place, out of time, many places); a typing that works carries none
  'tests/live-session/v6889-s5-gate-h.ts',
  // v6.8.8.9 s6 Gate 0: a busy main thread is answered and not ended, a stuck one is ended as stuck with its lag, no pong is heartbeat; BrokerCore.swift's tick equals heartbeat.mjs; a warm part ends at its limit and the walk goes on; a switch starts the second model only after the first process is gone; a launch with far less memory than the need starts at every pressure (note only at warning and critical); an exit with no crash and no Jetsam report is unknown; a turn open when Voice is lost is closed and she asks him to say it again; a stopped helper's late exit never reaches the next conversation
  'tests/live-session/v6889-s6-gate-0.ts',
  // v6.8.8.9 s6 Gate 0 mounted: the Diagnostics card's worker lines are a popover pill, its room and main-thread lag rows, and the lost-voice line in the transcript
  'tests/mounted-ui/v6889-s6-gate-0-ui.tsx',
  // v6.8.8.9 s6 Gate 0b: two profiles' parameters are saved and read apart (an old `qwen` record is Qwen's; a made-up third profile gets its own defaults, basis and Top-K with no code change; the fingerprint names the profile); the worker passes top_k only when set and the page's body carries topK only when set; every tint a profile names has one colour rule; seat-facing names follow the seat; a Skills column and a use row per local model; the Deep brain change's time
  'tests/live-session/v6889-s6-gate-0b.ts',
  // v6.8.8.9 s6 Gate 0b mounted: her parameters wear the seated model's tint with its own defaults and a Top-K control, each model's sliders are its own, a failure of the other model is not under the selector, the error line clears when he changes the Deep brain
  'tests/mounted-ui/v6889-s6-gate-0b-ui.tsx',
  // v6.8.8.9 s6 Gate H: an open then a type with no app types in the opened app; a no-document refusal gives the brain one more round (its words not said, at most three commands done, a second failure says what she tried and never tells him to do it; sensitive-field, dialog and places-many never go back; the on-device read's hand-off returns `tried`); a dropped call's reason is on the route; a page that discards the insertion gets one value write and the read-back decides; the stand-in obeys the same codes
  'tests/live-session/v6889-s6-gate-h.ts',
  // v6.8.8.9 s7 Gate V: silence is a kill only at the one bound (30 s) and a shorter one is recorded with its lengths; a launcher tick 5 s late ends nothing and is kept as loop lag; an app that exits is restarted at once; a sentence spoken to a restarted LocAI Voice is a new numbered turn and is answered; voiceSilenceOf and the last ten silences in the export
  'tests/live-session/v6889-s7-gate-v.ts',
  // v6.8.8.9 s7 Gate H: the private cloud's and the paid brain's seats are asked again with turnTools and tried after a no-document refusal (the cure is on the route); a play that landed paused is sent again and the step says how many plays were sent
  'tests/live-session/v6889-s7-gate-h.ts',
  // v6.8.8.9 s7 Gate A: a stand-in worker (the production serve() with a fixture runtime, LOCAI_LOCAL_MODEL set) takes one clip for a profile with audio and refuses it audio-unsupported for one without, with its codes for a malformed or 31-second clip; the launcher's generate takes a 1.4 MB body and every other route keeps 256 KB
  'tests/live-session/v6889-s7-gate-a.ts',
  // v6.8.8.9 s7 Gate A and G2: no conversation request to /launcher/tai/local/generate carries `audio`; MlxRuntime.pinned_shared counts the shared prefix and names the first difference; the turn's receipt keeps pinnedStart
  'tests/live-session/v6889-s7-gate-a-seat.ts',
  // v6.8.8.9 s7 Gate G: a refused warm read keeps its code (the turn's warmRead.code, the launcher's primeStats.codes); her pinned start is proven at its real size (a cache that holds 2,048 and not 3,500 turns the prefix cache off with both numbers, a later prime is refused prime-unsupported; one that holds it all stays on); the composer reads Loading <model> then Resting, did not load with its reason; Top-K is one slider reading Off at its first stop and each sampling control has its line
  'tests/live-session/v6889-s7-gate-g.ts',
  // v6.8.8.9 s7 Gate Q: the seat's body carries look_up's rule (anything that may have changed since she was trained) and wait's (not for a correction) with today's date line; mac7 to mac10 and c61, n41 in the probe's sets; no word-matched Governor advice in the conversation (retrieval.governor-advice gone); the source tool is read for a named path, else search
  'tests/live-session/v6889-s7-gate-q.ts',
  'tests/mounted-ui/v6889-s7-gate-g-ui.tsx',
  // v6.8.8.9 s7 Gate N: a done command is said in the seat's own words (held, checked against LocAI's receipt: numbers, days, names, two sentences; within 1.5 s past the receipt) with the receipt on the route and one ask carrying didThis and no tools; a refusal, a late or empty sentence is LocAI's line and her request is stopped; Apple's on-device model phrases the read's command with the private cloud in the seat, the local model with the local seat; the deep brain that made the call says it
  'tests/live-session/v6889-s7-gate-n.ts',
  'tests/mounted-ui/v6889-s7-gate-n-ui.tsx',
  // v6.8.8.9 s6 Gate M: Music closed and slow to start plays on the first ask with the longer wait and the play's numbers on the route; closeUncertainPlay writes the player's real outcome (verified or failed with its reason, nothing when the read fails); the store's fold gives an uncertain entry its later outcome; media.state is in the one list and the stand-in obeys it
  'tests/live-session/v6889-s6-gate-m.ts',
  // v6.8.8.9 s6 Gate M mounted: a play closed after its turn shows its real outcome in Activity, not "Its check was due"
  'tests/mounted-ui/v6889-s6-gate-m-ui.tsx',
  // v6.8.8.9 s6 Gate R: Ty's recorded answers of 12-14 replayed through today's code give 47 of 60 and 53 of 60 (c16, h-c07, h-c28, h-c44 now right, nothing that was right is wrong); the yes or no's question lists what the tools do and calls a story no ask; resume is a media choice and runs as play; a timer with no amount takes the one number he said (not two); an app he did not say is Music, open and a play in one app is one command, a second call is dropped only after an event; media is live and shortcuts are not
  'tests/live-session/v6889-s6-gate-r.ts',
  // v6.8.8.9 s6 Gate E: an event or a reminder drafted from the brain's title, day and time equals the draft from his sentence; word times (at ten tomorrow, three thirty on Friday, tonight at eight) read through the time field and a morning with no hour stays a question; a field that is not his word is refused with its reason and read from his sentence; the deep brain's add calls and the read's add tool carry the three optional fields
  'tests/live-session/v6889-s6-gate-e.ts',
  // v6.8.8.9 s8 item 0.1: on a turn read as acting in an app her words are held; with no call she is asked once more with her tools, then LocAI says nothing was done (route actRan false); a typed or paused claim with nothing done becomes LocAI's correction; actionNotDone is true for actRan false
  'tests/live-session/v6889-s8-gate-0-act.ts',
  // v6.8.8.9 s8 item 0.2: her one sentence is asked with the seat's tools and the same stable start as a turn (only the note differs); a call in it is dropped and LocAI's line is said (tool-call); herShared reaches the route
  'tests/live-session/v6889-s8-gate-0-her-words.ts',
  // v6.8.8.9 s8 (0.3): the replay measures her as she is (her tools by his switch) and never writes; the local seat's no-words line
  'tests/live-session/v6889-s8-gate-0-replay.ts',
  // v6.8.8.9 s8 (0.4): the on-device read: a fact to keep is not a reminder (the add tool, the yes or no), the last-did line (off), n42 to n44
  'tests/live-session/v6889-s8-gate-0-read.ts',
  // v6.8.8.9 s8 (0.5): a file LocAI cannot change is refused first in its words with an offer of a new Word file; writing off says its line once; every document code is LocAI's to say; a look at the folders leaves the ledger as it was; an attached file stays in play; an attach re-warms the seat with the document turn's tools
  'tests/live-session/v6889-s8-gate-0-docs.ts',
  // v6.8.8.9 s8 (0.5) mounted: the new Word file card shows the name and her lines; Make the new file answers yes, Decline no, and a yes with other lines than shown is not approved
  'tests/mounted-ui/v6889-s8-gate-0-docs-ui.tsx',
  // v6.8.8.9 s8 (0.6): a spoken reply's voiceStart carries five stamps in order (first sentence whole, speech asked, audio received, playback started; text whole present); the speech path reads no build check; the build hash and platform stamp are kept; Gemma's sampling is 0.6 / 0.95 / 64
  'tests/live-session/v6889-s8-gate-0-sound.ts',
  // v6.8.8.9 s8 Gate T: a paid turn keeps the local student's request too (built dry, nothing loaded); a local habit reaches only the local seat's request body; a realtime reply he heard becomes an example and a cancelled one does not; stars kept through the trim and removed on the second press; examples per student, Teach her for the seat in use
  'tests/live-session/v6889-s8-gate-t.ts',
  // v6.8.8.9 s8 Gate A: a clip leaves only for a local model that hears, with his switch on, on a spoken unsure turn, never in a replay, by reference (the launcher fetches it from LocAI Voice); dropped at the reply's end; the stable start is kept; the confidence spelling is typechecked before LocAI Voice builds
  'tests/live-session/v6889-s8-gate-a.ts',
  // v6.8.8.9 s8 Gate T mounted: the star on her reply (not his turn) reads off and on without colour alone, keeps and removes the example through the real favorites path; Health › Sleep shows one line per student
  'tests/mounted-ui/v6889-s8-gate-t-ui.tsx',
  // v6.8.8.9 s9 item 0.2: the local loads record (a load row at a worker's first ready health, an off row with the worker's reason, the kept check, the last 50), GET /tai/local/loads, and warmRead.why beside warmRead.code on a refused warm read
  'tests/live-session/v6889-s9-gate-0-loads.ts',
  // v6.8.8.9 s9 items 0.3 and 0.4: the read's in_app carries the app he named (checked against his words) to the deep seat; a type or press with no app takes it, never the front app; after a cure step the stopped command runs once more; a yes right after her question skips the on-device read
  'tests/live-session/v6889-s9-gate-0-act.ts',
  // v6.8.8.9 s9 item 0.5: a PDF edit says PDF_OFFER_LINE, asks the one PDF card, makes a Word copy with the changes then a new PDF (create, export; at most one folder card); a header, footer and text box are parts; a reply cut at its limit is not carried or summarised
  'tests/live-session/v6889-s9-gate-0-docs.ts',
  // v6.8.8.9 s9 item 0.5 mounted: Preview opens the slide-out pane and renders nothing in the transcript; the PDF card shows both names and every change and his yes is bound to them
  'tests/mounted-ui/v6889-s9-gate-0-docs-ui.tsx',
  // v6.8.8.9 s9 item 0.6: a pass he started says by you (also when it resumed the open pass, listed at the time he started it); each student taught in a pass is kept
  'tests/live-session/v6889-s9-gate-0-sleep.ts',
  // v6.8.8.9 s9 item 0.6 mounted: every history row says who started it; "Run sleep now" makes the list re-read
  'tests/mounted-ui/v6889-s9-gate-0-sleep-ui.tsx',
  // v6.8.8.9 s9 item 0.7 mounted: the star is on her reply in the transcript sheet only, not on the stage
  'tests/mounted-ui/v6889-s9-gate-0-star-ui.tsx',
  // v6.8.8.9 s9 item 0.8 mounted: the top bar's chip shows the realtime voices' running estimate (est.), the snapshot is kept and a crash is written at the next start once, Gemini Live writes its receipt
  'tests/mounted-ui/v6889-s9-gate-0-realtime-ui.tsx',
  // v6.8.8.9 s9 item 0.10: the probe's request body equals the live local seat's for five sentences (messages, tools, sampling); the probe library holds no copy of her wording
  'tests/live-session/v6889-s9-gate-0-live-request.ts',
  // v6.8.8.9 s9 the contract: one list of brains (order, numbers, tint, a new profile, installed, who answered, never Qwen on a Gemma row) and the Controls masters over the switches that exist (remember what was on, Zero-egress inverted, Acts on her own, count, subscribe)
  'tests/live-session/v6889-s9-contract.ts',
  // v6.8.8.9 s9 Gate K (Lane K) mounted: three checks and the brains each runs for with minutes, private-cloud calls and dollars (from the real evals list), All in turn, a replay seats each brain and puts his choice back, a local replay makes no /tai/pcc/ call, nothing appears or greys out while a run goes, the pills on Workbench
  'tests/mounted-ui/v6889-s9-gate-k-ui.tsx',
  // v6.8.8.9 s9 Gate K3/K4 (Lane K) mounted: every element of the old Check-up (K3_OLD_TO_NEW.md) mounted in its new place, results in each tab, Teach her its own card in Health
  'tests/mounted-ui/v6889-s9-gate-k3-ui.tsx',
  // v6.8.8.9 s9 Gate B (Lane K) mounted: five stand-in brains listed on every Check-up screen, the use pane and the shared rows; picking one filters; the use pane's bars by who answered in each brain's tint; a Gemma row never reads Qwen
  'tests/mounted-ui/v6889-s9-gate-b-ui.tsx',
  // v6.8.8.9 s9 Gate S (S8): an event and a reminder ask first by default and take the pill; on her own no card, a field not in his words is refused (his own words used), she reads it back; an automation or his phone still asks; the event keeps its Undo and its delete is its own card
  'tests/live-session/v6889-s9-gate-s-own.ts',
  // v6.8.8.9 s9 Gate S mounted: "All" is "Controls" (four readouts, eight masters, the cloud group); each master throws and restores; a pill and its ability card are one state; Zero-egress dims the cloud group and still overrides; the brain in the seat; "Hey TIA" only on the Microphone card; the Governor tool absent while off; the private cloud's card reads fm serve
  'tests/mounted-ui/v6889-s9-gate-s-controls-ui.tsx',
  // v6.8.8.9 s9 Gate C mounted: the composer has neither Start an errand nor Check Readiness and an errand still starts from his sentence (start_errand); readiness is one This Mac card the rail points at; an attached file's line with Remove in the place of "Ask TIA something"; "Mic off · Loading Gemma 4 E4B"; Today shows today only and What she changed is beside the sleep pane; the sleep pane folds each earlier day into one line, his pass stays listed; wide rows; the Activity card beside its rows; the scan look on a window read
  'tests/mounted-ui/v6889-s9-gate-c-ui.tsx',
  // v6.8.8.9 s9 Gate B follow-ups mounted: Today's "Who answered today" lists every brain (a brain with nothing today by name alone); Activity › Conversations' brain chips filter by who answered and each dot wears its brain's own tint (Gemma never Qwen's purple, a paid brain its provider's)
  'tests/mounted-ui/v6889-s9-gate-b2-ui.tsx',
  // v6.8.8.9 s9 Gate S (S9) at the seam: model_advice is in the local seat's tools and the request body only while his switch is on; runDeepTool says the Governor's line or has the seat answer told its note; no call, nothing runs
  'tests/live-session/v6889-s9-gate-s9-seam.ts',
  // v6.8.8.9 s10 Z3 the contract: the seat hold (open, close, the owner's calls kept alive, another owner refused with seat-held, idle and longest bounds); on the real launcher service the probe's hold refuses the page's launch and stop, a profile switch and an automatic restart, and the page is served once it closes or goes idle
  'tests/live-session/v6889-s10-seat-hold.ts',
  // v6.8.8.9 s10 Z3 the page: readiness against the real launcher reads a held seat as a check running (quiet, nothing to prepare again, nothing switched); the replay holds the seat and names its hold; a turn names the model its worker says answered; the replay leaves a sentence another model answered unscored
  'tests/live-session/v6889-s10-z3-page.ts',
  // v6.8.8.9 s10 Z1/Z2 (Lane U) in headless Chrome at 1440 and 2560 px: Controls fills its page (its own root, four readouts in one row, every grid the page's width, masters 4 across), the Mac commands card stacks with This Mac's cards
  'tests/mounted-ui/v6889-s10-lane-u-controls-layout.ts',
  // v6.8.8.9 s10 Z1/Z2 (Lane U) mounted: the Mac commands card is one of This Mac's stacked cards (the shared Card, in no other card, one row of pills); Controls has its own root name and the board's order
  'tests/mounted-ui/v6889-s10-lane-u-this-mac-stack.tsx',
  // v6.8.8.9 s10 Z7 (Lane H): the clip asked runs from his first word's start to the turn's close on LocAI Voice's clock (Voice's half second lies before his first word), else as before; hear-me asks by the same rule and reports the clip against the turn
  'tests/live-session/v6889-s10-lane-h-clip.ts',
  // v6.8.8.9 s10 Z5 (Lane W): her thinking (<|channel> … <channel|>) is never spoken, closed, open or before a tool call (the call still parsed); spoken thought measured from the raw text; a thought-only reply goes the empty-reply way and says thoughtOnly; a model without the marks is byte for byte as before
  'tests/live-session/v6889-s10-lane-w-thought.ts',
  // v6.8.8.9 s10 Z6 (Lane W): a kept check that errs or is cut short leaves the cache on and is asked again at the next pin; only a completed reading below the bar turns it off; a load without a kept start is recorded and reloaded once, never twice, never under a turn in flight; the reload and warm-refused rows
  'tests/live-session/v6889-s10-lane-w-kept.ts',
  // v6.8.8.9 s10 Z3 (Lane W): every worker answer names the profile that answered and the sampling it resolved; the launcher's prime and askOnce pass it on
  'tests/live-session/v6889-s10-lane-w-profile.ts',
  // v6.8.8.10 s1 Gate 0 (0.1): a question about a plan or a "type ... in notes" the reader called an event or a reminder is no command and tells the deep brain nothing; asked-for events and reminders stay commands; Ty's fixture replays as before (47 and 53, false starts 0 and 2); a turn with a document in play is not read for a command
  'tests/live-session/v68810-s1-gate-0-read.ts',
  // v6.8.8.10 s1 Gate 0 (0.2): a turn the store found no content words in that speaks of him (I, me, my, his name) is given her memories of him; a greeting, a simple turn and a turn with content words are not
  'tests/live-session/v68810-s1-gate-0-about-him.ts',
  // v6.8.8.10 s1 Gate 0 (0.3, 0.4): two warm reads of one start reach the worker once (shared) and a different one is refused; a top-k of none is sent as null; a busy warm read is asked once more; the worker takes a prime ending on a tool result and reads topK none; a Mac call LocAI cannot read never ends silent; an image costs its model's stated tokens
  'tests/live-session/v68810-s1-gate-0-prime.ts',
  // v6.8.8.10 s1 Gate 0 (0.4): a document edit sent as aliases or JSON text is read as meant and equals the worker's reading (rule 22); a failed edit keeps the service's sentence on the route; the tool's change items require a part
  'tests/live-session/v68810-s1-gate-0-docs.ts',
  // v6.8.8.10 s1 Gate 0 (0.5 lane): several transcription snapshots of one Grok Realtime item give one full user.final
  'tests/live-session/v68810-s1-grok-transcript.ts',
  // v6.8.8.10 s1 Gate 0 (0.5 lane) mounted: Check-up > Skills shows each brain's latest Conversation replay with its own Export CSV, named by the brain; the run card's finish line names the brains that ran
  'tests/mounted-ui/v68810-s1-skills-export.tsx',
  // v6.8.8.10 s1 Gate 0 (0.5 lane) mounted: the preview pane tells the void lattice to measure again whenever it opens, closes or finishes a resize drag, now and on the next frame
  'tests/mounted-ui/v68810-s1-preview-lattice.tsx',
  // v6.8.8.10 s1 Gate A1: the acknowledgment row is larger, never one of the last four lines, never the same twice running; a fired line records what it said it was doing; the look-up bridge says nothing after her own words or a looking-up acknowledgment
  'tests/live-session/v68810-s1-a1-acks.ts',
  // v6.8.8.10 s1 Gate A2: the on-device yes or no is asked with what LocAI last did only after a play or a media command, and a command of another kind read with the line is not run; his fixture replays to the same sets
  'tests/live-session/v68810-s1-a2-last-did.ts',
  // v6.8.8.10 s1 Gate A3: her thinking is split from the reply by the worker, kept apart by the reducer and the responder, sent by the paid brain as thought frames, never spoken and never in the next turn's history
  'tests/live-session/v68810-s1-a3-thought.ts',
  // v6.8.8.10 s1 Gate A3 mounted: a Thought pill under a reply with thinking only, its words only in the popover after a click
  'tests/mounted-ui/v68810-s1-a3-thought-ui.tsx',
  // v6.8.8.10 s1 Gate A4: his starred replies ride in the local seat's slow layer only (never the private cloud or a paid brain), under 200 tokens, and her start is read again only when a star changed
  'tests/live-session/v68810-s1-a4-style-examples.ts',
  // v6.8.8.10 s1 Gate B: pressTrust (10 clean earned, 9 not, an undo or a failed check undoes, an uncertain press breaks the run); pressInApp with his send and delete pills (a freed send has no card, relaxed in the press args, "On her own (sending)"; a delete still carded; pay never offered); a stand-in Senses deciding by hands-acts.mjs; the hands master off and on over hands:send and hands:delete
  'tests/live-session/v68810-s1-b-earned.ts',
  // v6.8.8.10 s1 Gate B mounted: the pressing card's trust line and its Sending and Deleting rows, each stored at once with 0 presses; an earned count changes no pill
  'tests/mounted-ui/v68810-s1-b-relax-ui.tsx',
  // v6.8.8.10 s2 Gate 0 (0.1): a turn the store found no content words in that speaks of him is given her memories of him even when LocAI's own action records were recalled; the records ride along beside the memories (route.memory aboutHim, recalled the memories, actionRecords the records); a recall holding a real memory never asks
  'tests/live-session/v68810-s2-gate-0-about-him.ts',
  // v6.8.8.10 s2 Gate 0 (0.2): the launcher's one bound on acknowledgment lines (scripts/tai-native/ack-limits.mjs) accepts all of the page's lines and refuses more; the warm order (One moment. first, then each row's first), batches, the bank's refusal, a ready line said on a slow turn, and the real launcher taking every line and refusing 49 with 422
  'tests/live-session/v68810-s2-gate-0-acks.ts',
  // v6.8.8.10 s2 Gate 0 (0.3): a document edit read from `changes`, another list name or one flat edit (equal to the worker's call_changes); an edit naming no change is never sent and the record names the call's key names, never values; a worker BAD_CHANGE gains the keys; the BAD_CHANGE line is never the same twice running and always says nothing changed
  'tests/live-session/v68810-s2-gate-0-docs.ts',
  // v6.8.8.10 s2 Gate 0 (0.3): the warm start never ends on his message (primeMessagesOf, primeNext), waits a bounded time for his starred examples (styleExamplesReady), and a start refused busy and then a different one each get their own second ask
  'tests/live-session/v68810-s2-gate-0-prime.ts',
  // v6.8.8.10 s2 Gate 0 (0.4) mounted: each finished check-up row in Latest results has its own Export CSV for that run, named locai-tia-checkup-<brain>-<local time>.csv; a failed row has none
  'tests/mounted-ui/v68810-s2-checkup-export.tsx',
  // v6.8.8.10 s2 Gate A: the Desktop Bridge on the page: desktopKindsOn (switch set and consent armed), each read's data text (labelled data, never his words), readDesktop and the three executors (counts only in the evidence, nothing asked while off), desktop_context (only the kinds on), runDeepTool handing the read back (route keeps counts only; an off kind never read), the paid brain's 'desktop' source, the noticer's restricted mark, the camera master's three off switches, the declared reads under This Mac
  'tests/live-session/v68810-s2-gate-a-bridge.ts',
  // v6.8.8.10 s2 Gate A (rule 22): Senses/DesktopBridgeRules.swift (desktopClipboardRefusal, desktopWebUrl, desktopLine) answers as desktop-bridge.mjs does over a list of made-up strings; compiled with swiftc where there is one, NOT RUN without
  'tests/live-session/v68810-s2-gate-a-swift.ts',
  // v6.8.8.10 s2 Gate B1: a timer's unit has one reading in the app and the check-up's judge ("second", "Seconds", "sec" are seconds; a unit LocAI does not hold still reads minutes)
  'tests/live-session/v68810-s2-gate-b-timer-unit.ts',
  // v6.8.8.10 s2 Gate B2 mounted: TIA > Memory > What she learned > Prune test-era memories (count first from GET /tai/memory/test-era, Keep them posts nothing, Remove them posts once and says how many; own and imported memories stay)
  'tests/mounted-ui/v68810-s2-test-era-prune.tsx',
  // v6.8.8.10 s3 Gate 0 (0.1): desktop_context names the plain question of each kind that is on (none of a kind off); toolRuleFor is the old rule without it and ends with DESKTOP_RULE_LINE with it (W0, W1, W2); offersDesktop; liveSeatTools's rule matches its tools
  'tests/live-session/v68810-s3-gate-0-desktop.ts',
  // v6.8.8.10 s3 Gate 0 (0.1): speaksOfHim reads him only as the subject of the question (who am I, about me, my name), never a request he makes (what I just copied, what file do I have selected, what am I holding)
  'tests/live-session/v68810-s3-gate-0-about-him.ts',
  // v6.8.8.10 s3 Gate 0 (0.2): with a document in play a claim to have changed it is DOCUMENT_NOT_CHANGED (route actRan false, documentClaim replaced) unless the route records an edit that succeeded; a read does not make it true; no document, no rule; actionNotDone for actRan false
  'tests/live-session/v68810-s3-gate-0-doc-claims.ts',
  // v6.8.8.10 s3 Gate 0 (0.3): each reply's note names the model its own route records whatever is seated now (turnModeName, transcriptLines); "Loading <model>" takes the place of Resting, Waiting and Listening, not of thinking
  'tests/live-session/v68810-s3-gate-0-stage.ts',
  // v6.8.8.10 s3 Gate 0 (0.4) mounted: the "Folders TIA may search" and documents sheets open on the app shell (body without one), outside the capability card, and still arm
  'tests/mounted-ui/v68810-s3-folders-sheet.tsx',
  // v6.8.8.10 s3 Gate A1: gemini-live-1's request shape: geminiLiveSetup model and thinking levels, the broker's setup and 422, the minter's body, its price records and zero gaps
  'tests/provider-wire/v68810-gemini-live-1.ts',
  // v6.8.8.10 s3 Gate A2: geminiLiveUsageEstimate and geminiLiveRatesLabel at the session model's own rates (Live 1 text and audio, cached, image and video, tool-use prompt, thinking tokens; 3.8 Live borrows no rate it does not publish; counts that do not add up are Unknown)
  'tests/live-session/v68810-s3-gate-a-live-usage.ts',
  // v6.8.8.10 s3 Gate A3: the Gemini sections' model and thinking controls, liveCardFor, a section saved before them, a resumption handle bound to its model, realtimePrefs, the Controls rows and Zero-egress round trip, the controller's egressBlocked(egress), host's rule
  'tests/live-session/v68810-s3-gate-a-controls.ts',
  // v6.8.8.10 s3 Gate A3 mounted: no per-session approval toggles; Start follows his standing Realtime cloud voices switch and builds the same consent; the Model pills and the disabled Thinking pills on both Gemini cards
  'tests/mounted-ui/v68810-s3-gate-a-ui.tsx',
  // v6.8.8.10 s3 Gate B: her tools for a realtime voice: realtimeToolList by his switches and sources (look_camera Gemini only), runRealtimeTool (not offered / web_errand never run, look_up, remember, desktop_context), the Gemini setup's tools (Live 1 only, NON_BLOCKING above minimal, system line), the xAI session update and event table, consent, the controller, realtimeConsentTools, liveCardFor
  'tests/live-session/v68810-s3-gate-b-realtime-tools.ts',
  // v6.8.8.10 s3 Gate B: the Gemini Live 1 and Grok adapters over stand-in sockets: declared = consented, toolCall run once and answered (no scheduling), cancellation and stop, not-offered, usage observation
  'tests/live-session/v68810-s3-gate-b-adapters.ts',
  // v6.8.8.10 s3 Gate C: cloudPictureOf (hash-bound, preview-mismatch / preview-missing / too-large), the single-use handover, pictureFacts without bytes, LOOK_BRAINS cloud, lookUnsupportedReason for Gemini Live and Grok, and paidGenerate with a frame (Gemini inlineData on the last user content, Claude image block first, receipt counts only, switch off or hash mismatch sends nothing and discards)
  'tests/live-session/v68810-s3-gate-c-cloud-picture.ts',
  // v6.8.8.10 s3 Gate C1: look_camera through the Gemini Live 1 adapter with the real runRealtimeTool: one look, the video frame before the toolResponse, discard, liveLook counts only; a failed look sends no frame; a look finishing after stop is discarded
  'tests/live-session/v68810-s3-gate-c-look-camera.ts',
  // v6.8.8.10 s4 Gate 0: Live 1's spoken turns (two turns with no finished flag are two user finals; a tool call gets his words; turnComplete and stop end his turn; empty emits nothing), the disclosure's rate date and what the model takes, the two realtime switches under Zero-egress and Spending (no model names, a stored camera ignored), the one picture policy, look_camera iff tools and look and vision, Live 1's card
  'tests/live-session/v68810-s4-gate-0.ts',
  // v6.8.8.10 s4 Gate A: whyWords says every host code in plain words (prefixes, unknown codes), outcomeLine and alreadyLine never show the code, termSource says read from the page and what it was matched to
  'tests/live-session/v68810-s4-gate-a.ts',
  // v6.8.8.10 s4 Gate B: computer use inside LocAI Browser over a stand-in BrowserOps (pageTree, pagePoint, hitTest, the wall at sign-in/payment/commit, run() limits and pauses), runWebErrand on the Claude and Gemini paths (halt text, two pictures, provider-confirm), the anthropic.ts toolset_name echo and tool entry, web_errand in the realtime list/run/consent, siteInWords and the errand route, the controls row and the paid start_errand wording
  'tests/live-session/v68810-s4-gate-b.ts',
  // v6.8.8.10 s5 Gate 0: the Paid brain permission (off by default, on selects no card, off leaves it, Zero-egress turns it off and back), seatWarmNeeded, where a picture went, the run score words, the realtime chip's day totals and words, the Grok receipt's tools, one session spend figure, a realtime card's own voices
  'tests/live-session/v68810-s5-gate-0.ts',
  // v6.8.8.10 s5 Gate 0 mounted: the ability card's title line (title, status, one switch; Change folders in the body; the paid tag under the title), the vision evidence for a paid look, the run card's score and Export CSV
  'tests/mounted-ui/v68810-s5-gate-0-ui.tsx',
  // v6.8.8.10 s5 Gate A: where the Visuals drawer sits under the readout (drawerPlace), the Visual-State Previewer's twelve states in Ty's order, what each draws (previewLook), the one-preview store (choose, Play, Stop, subscribers) and that a live session ends it
  'tests/live-session/v68810-s5-gate-a.ts',
  // v6.8.8.10 s5 Gate A mounted: no left pane, the readout's Visuals handle, the drawer opens pinned on the shell, Unpin and leave closes it after the grace, Escape (not from a popover or list) and the handle close it, no Minimize or Close, one Motion card, the three sliders on one Look card, the previewer's Play/Stop on the scene's state and a live session taking over
  'tests/mounted-ui/v68810-s5-gate-a-ui.tsx',
  // v6.8.8.10 s5 Gate B: galleryShuffle (a seeded permutation, new entries pinned first newest first, the view and order kept across reads), buildFlatRowModel (headers only when entries are pinned), shootPlace and the shootout hook (140 ms intent, 200 ms grace, focus, Open and Redo)
  'tests/live-session/v68810-s5-gate-b.tsx',
  // v6.8.8.10 s5 Gate B mounted: Gallery's Timeline by default with the action pills, Randomize reshuffles and recedes the spine, the toggle back, a new entry pinned until the next shuffle, the view kept across a remount, the card shootout on hover and focus
  'tests/mounted-ui/v68810-s5-gate-b-ui.tsx',
  // v6.8.8.10 s5 Gate C: Document work (Ty 12-21): the dot-font words, the 2.6 s word / 2.8 s cascade clock, a fresh word each cycle, the horizon's document-edit state, the docWorkSignal bracket and a real runDeepTool edit and read being document work (on during the service call, off after a throw).
  'tests/live-session/v68810-s5-gate-c.ts',
  // v6.8.8.10 s5 Gate C mounted: the real TaiScene draws Document work for six seconds, flies into the word and returns to the sphere (reduced motion does not fly); TaiCompanion draws document-edit over rest, keeps speaking, the previewer plays it and real document work ends a preview.
  'tests/mounted-ui/v68810-s5-gate-c-ui.tsx',
  // v6.8.8.10 Gate Z0: deep brain first stays on with Hub jobs on (Z0.1); the paid card is chosen with Paid brain off and does not answer (Z0.2)
  'tests/live-session/v68810-z0-hub-paid.ts',
  // v6.8.8.10 Gate Z0.5/Z0.6: a Say waits about as long as its sentence; the start brief said once (an unreported end counts); the stage's corner takes foreground work only
  'tests/live-session/v68810-z0-stage-brief.ts',
  // v6.8.8.10 Gate Z0.5/Z0.6 mounted: the Companion's brief floats and the stage keeps its order; the stage corner shows foreground work, never the board's queued line
  'tests/mounted-ui/v68810-z0-stage-ui.tsx',
  // v6.8.8.11 s2 Gate A: the Dreaming loop, the sweep and pulse, the three work neurons, labels that never cover each other, the background marks, the sleep watcher, a check-up whose launcher is gone, an old saved look, no background work in the stage's corner
  'tests/live-session/v68811-s2-gate-a.ts',
  // v6.8.8.11 s2 Gate A mounted: Dreaming on the stage and Mini TIA and every live state before it, the three Dreaming sliders, the previewer's Play over it, the stage's work node and popover, the scene's three looks
  'tests/mounted-ui/v68811-s2-gate-a-ui.tsx',
  // v6.8.8.11 s2 Gate A mounted: the Check-up page's run marked and ended however it ends, each work node's actions and the look's order, a conversation's start ending Dreaming in the real host
  'tests/mounted-ui/v68811-s2-gate-a-host-ui.tsx',
  // v6.8.8.11 s2 Gate B: the preview rosters and prices, a paid clip as one ledger row, which Google key, one clip playing, the Grok card's model
  'tests/live-session/v68811-s2-gate-b.ts',
  // v6.8.8.11 s2 Gate B mounted: the voice lists, one Preview and the saved badge, Zero-egress, a late clip that must not play, the sample text, Clear cache, the alert
  'tests/mounted-ui/v68811-s2-gate-b-ui.tsx',
  // v6.8.8.11 s2 Gate C: Test permission through the dispatcher and the stand-in, firstGrant only on his press, an unanswered question never uncertain, Stop ends the web errand's tab read
  'tests/live-session/v68811-s2-gate-c.ts',
  // v6.8.8.11 s2 Gate C mounted: the Test permission button on the Finder and browser cards only, what it says while asking and after, unmount ends it
  'tests/mounted-ui/v68811-s2-gate-c-ui.tsx',
  // v6.8.8.11 s3 Gate 0: the 28 Grok voices and grok-voice-3.0, the Check-up band and the work looks' own nodes, her size under reduced motion, a question beside a day
  'tests/live-session/v68811-s3-gate-0.ts',
  // v6.8.8.11 s3 Gate A: look_camera and look_screen (who is offered them, the one look, each brain's picture path, the teacher), and her start after a document or a look
  'tests/live-session/v68811-s3-gate-a-look.ts',
  'tests/live-session/v68811-s3-gate-a-prefix.ts',
  // v6.8.8.11 s3 Gate B: one transcript, one projection per deep brain, on the body each engine is sent
  'tests/live-session/v68811-s3-gate-b.ts',
  // v6.8.8.11 s3 Gate C: the deep-first audit's matrix, the host's own rule through a typed turn, and each trap's turn
  'tests/live-session/v68811-s3-deep-first-audit.ts',
  // v6.8.8.11 s4 Gate B: the Briefing Card within its budget and at the end of each brain's system message, the same all conversation long; past conversations beside the facts; the record's basis and counts
  'tests/live-session/v68811-s4-gate-b-card.ts',
  // v6.8.8.11 s4 Gate C: recall_past (who is offered it, the look through the real store, what each brain may be given, the replay's seal, the bounds)
  'tests/live-session/v68811-s4-gate-c-recall-past.ts',
  // v6.8.8.11 s5 Gate 0: the pill of a marked neuron, the read answered with another call, his own tab, thanks for an event, a new paid contract
  'tests/live-session/v68811-s5-gate-0.ts',
  // v6.8.8.11 s5 Gate A: her thinking on the web (thoughtNow, the kept transcript, the neuron and its pathways); mounted: the pill, the inspector, one home
  'tests/live-session/v68811-s5-gate-a.ts',
  'tests/mounted-ui/v68811-s5-gate-a-ui.tsx',
  // v6.8.8.11 s5 Gate B: the Local brain preference retired and the paid pins; mounted: the streamlined rail, More brains, the folds and links, the paid picker
  'tests/live-session/v68811-s5-gate-b.ts',
  'tests/mounted-ui/v68811-s5-gate-b-ui.tsx',
  // v6.8.8.11 s5 Gate C4: every old Check-up name's view, a check and a trial never at once, silent unless Spoken, six families always
  'tests/live-session/v68811-s5-gate-c4.ts',
  // v6.8.8.11 s5 Gate C4 mounted: a run outlives its page and views, the strip, Spoken, the Scoreboard's cards and exports, the Lab's areas and memory settings
  'tests/mounted-ui/v68811-s5-gate-c4-ui.tsx',
  // v6.8.8.11 s5 and Gate Z.0: her pages on the whole canvas (headless Chrome), the clear stretch she takes, her one look after a route, and the pinned rail
  'tests/mounted-ui/v68811-s5-layout.tsx',
  // v6.8.8.11 s5 Gates C1 to C3: nothing lost in four rooms, every old tab name resolves, the memory list's rules, no line points at a page that is gone, the reading width
  'tests/live-session/v68811-s5-gate-c.ts',
  // v6.8.8.11 s5 Gates C2 and C3, mounted: the four rooms and one row per source; the memory page against the real store
  'tests/mounted-ui/v68811-s5-gate-c-ui.tsx',
  // v6.8.8.11 Gate Z.0, mounted: the memory page: something always open, receipts apart, Confirm only when unconfirmed, the card beside, Export on a conversation
  'tests/mounted-ui/v68811-z0-memory-ui.tsx',
  // v6.8.8.11 Gate Z.0, mounted on the real host: Where TIA looks in Permissions & Sources; Automations & Retention in two sides
  'tests/mounted-ui/v68811-z0-abilities-ui.tsx',
  // v6.8.8.11 Gate Z.0 mounted: the compact rail (Paid Cloud's own settings, the deep brain's sliders, the Apple pill, the cost line)
  'tests/mounted-ui/v68811-z0-rail-ui.tsx',
  // v6.8.8.11 Gate Z.0 mounted: the run card in every state, the conversation read beside the ledger on a wide page, Today's side column
  'tests/mounted-ui/v68811-z0-pages-ui.tsx',
  // v6.8.8.12 s1 Gate 0: adaptive thinking asks for its summary on every model that takes it, the effort left out only at the model's own default, her Thought from a real stream
  'tests/provider-wire/v68812-thinking-display.ts',
  // v6.8.8.12 s1 Gate 0 mounted: a read shorter than 350 ms never shows on the stage, two in a row don't blink, Mini TIA's line at once, the readout's named figures
  'tests/mounted-ui/v68812-stage-line.tsx',
  // v6.8.8.12 s1 Gate A1: her mind's bundle reaches no Hub engine, model names matched by a leaf (short names too), job history through the seam
  'tests/live-session/v68812-a1-mind-without-hub.ts',
  // v6.8.8.12 s1 Gate A2: one review card per finished result, from the job's own record; an answer to a result that moved on is refused
  'tests/hub-execution/v68812-a2-review-card.ts',
  // v6.8.8.12 s1 Gate A3: the "Needs Ty" list and each of its sources, the notice, and a click that opens the exact job
  'tests/live-session/v68812-a3-needs.ts',
  // v6.8.8.12 s1 Gate A4: Opus 5.6 and GPT-6.3 Astra walked from detected to one Hub job, their records rehearsed in a copy of src/
  'tests/exact-models/v68812-intake-preflight.ts',
  // v6.8.8.12 s1 Gate B: the New job page's four figures and what still needs Ty; pictures and held files, the goal's sentence about them
  'tests/hub-execution/v68812-b-new-job.ts',
  // v6.8.8.12 s1 Gate B mounted: the New job page on the real Hub and stores: strip, seats, how it runs, Full Send, files, audio, a plan, a kept team, a seed
  'tests/mounted-ui/v68812-b-new-job-ui.tsx',
  // v6.8.8.12 s1 Gate B layout (headless Chrome): two columns and one, nothing clipped, light and dark; the stage's readout never changes width
  'tests/mounted-ui/v68812-b-layout.tsx',
  // v6.8.8.12 s2A Gate 0 (0.1-0.3): every Discard draft leaves the hand set-up; one Needs-you pill; the state pill's answer is refused when the result moved; LocAI's menus inside popovers
  'tests/hub-execution/v68812-s2a-decide.ts',
  'tests/mounted-ui/v68812-s2a-mission.tsx',
  // v6.8.8.12 s2A Gate 0 (0.4): the branch a repository job is made from: publisher base and baseCheck, the stage body, the box's and the Repository source's Branch control
  'tests/hub-execution/v68812-s2a-branches.tsx',
  // v6.8.8.12 s2A Gate 0 (0.5): mounting the Thought pill reads no layout in its commit
  'tests/mounted-ui/v68812-s2a-thought-mount.tsx',
  // v6.8.8.12 s2A Gate A1: Grok's effort on the request body, from the record or registry; none for 4.20 and undocumented ids
  'tests/provider-wire/v68812-s2a-grok-effort.ts',
  // v6.8.8.12 s2A Gate A2: fast mode per exact model on the request body, billed by what the provider says ran; its rates; its switch
  'tests/provider-wire/v68812-s2a-fast-mode-wire.ts',
  'tests/pricing/v68812-s2a-fast-mode-pricing.ts',
  'tests/mounted-ui/v68812-s2a-fast-mode-ui.tsx',
  // v6.8.8.12 s2A Gate B1: Gemini Decision 2 on the wire and in the Lab, beside GPT-6 Luna, whose own call is unchanged
  'tests/provider-wire/v68812-s2a-gemini-decision.ts',
  'tests/live-session/v68812-s2a-decision-lab.tsx',
  // v6.8.8.12 s2A Gate B2: the Decision check of a new model's card and of a plan before Go
  'tests/live-session/v68812-s2a-decision-check.ts',
  'tests/hub-execution/v68812-s2a-plan-check.tsx',
  // v6.8.8.12 s2A Gate B3: New models: one primary per card, picking redraws one card; columns and the foot bar in headless Chrome
  'tests/mounted-ui/v68812-s2a-new-models.tsx',
  'tests/mounted-ui/v68812-s2a-new-models-layout.tsx',
  // v6.8.8.12 s2B Gate 0 (0.1): GPT-6.2 fast and Grok 4.7 Priority on the request body and the bill, Priority only when the reply says so; reserved at its price
  'tests/provider-wire/v68812-s2b-speed-tiers.ts',
  // v6.8.8.12 s2B Gate 0 mounted (0.2): Quick box keeps the draft; the Decision check switch and its judge in the box; one notice on an open job
  'tests/mounted-ui/v68812-s2b-mission.tsx',
  // v6.8.8.12 s2B Gate 0 (0.3): New models draws one card per change (79 models, renders counted), opens on 12, filters all, keeps untouched parameters closed
  'tests/mounted-ui/v68812-s2b-new-models.tsx',
  // v6.8.8.12 s2B Gate 0 (0.3): a model's pages are read by her active deep brain (bodies at each brain's seam), under his settings; documentation first; fields take their answer's shape
  'tests/live-session/v68812-s2b-deep-facts.ts',
  // v6.8.8.12 s2B Gate 0 (0.3): Mini TIA says which model she is looking up, how far it is, and stops saying it when the run ends
  'tests/mounted-ui/v68812-s2b-research-pill.tsx',
  // v6.8.8.12 s2B Gate A (A1, A2): Designer and Researcher, older names, seats and preset crews kept, the party in the one box
  'tests/hub-execution/v68812-s2b-seats.tsx',
  // v6.8.8.12 s2B Gate A (A2): Squad's party, a job preset's seats, today's models first, a model's sheet
  'tests/mounted-ui/v68812-s2b-squad.tsx',
  // v6.8.8.12 s2B Gate A (A2): a model's figures and skills from its record, "Proven" from LocAI's own runs, the bench split
  'tests/exact-models/v68812-s2b-model-sheet.ts',
  // v6.8.8.12 s2B Gate A (A2): Squad in headless Chrome: party on top, nothing too wide, four skill states that read
  'tests/mounted-ui/v68812-s2b-squad-layout.tsx',
  // v6.8.8.12 s2B Gate B: GitHub Actions for Test Bench: the service's path allowlist, starts and cancels, named faults, projections, the failure tail
  'tests/provider-wire/v68812-s2b-actions-service.ts',
  // v6.8.8.12 s2B Gate B: the /github/actions routes (client header, loopback, capability) and githubClient's wrappers
  'tests/work-queue/v68812-s2b-actions-routes.ts',
  // v6.8.8.12 s2B Gate B mounted: Test Bench › GitHub Actions: menus, inputs, one start, looks, logs on ask, polling; nothing under node:* reachable
  'tests/mounted-ui/v68812-s2b-actions-runner.tsx',
  // v6.8.8.12 s2B Gate B layout (headless Chrome): two columns from 1440, nothing wider than the page, light and dark
  'tests/mounted-ui/v68812-s2b-actions-layout.tsx',
  // v6.8.8.12 s3 Gate 0 (0.1): one notice per Hub job; none for what already waited, or while a Save dialog has the keyboard
  'tests/live-session/v68812-s3-notices.ts',
  // v6.8.8.12 s3 Gate 0 (0.2): the "Hub session" chip: its parts, sub-cent figures, a real Decision check's cost
  'tests/mounted-ui/v68812-s3-hub-session-chip.tsx',
  // v6.8.8.12 s3 Gate A (A1): a new model's own pages read whole and held against their words; the free path reads them first
  'tests/live-session/v68812-s3-whole-read.ts',
  // v6.8.8.12 s3 Gate A (A1): the reader of a new model's pages on the request body; one paid call on his choice, never on a free run
  'tests/provider-wire/v68812-s3-fact-reader.ts',
  // v6.8.8.12 s3 Gate A (A3): a New models card is one strip and one table; two presses and no typing to ready
  'tests/mounted-ui/v68812-s3-new-models-card.tsx',
  // v6.8.8.12 s3 Gate B (B1): Squad in three pages; roles and job presets made where they are used; click a seat, then a model
  'tests/mounted-ui/v68812-s3-squad.tsx',
  // v6.8.8.12 s3 Gate B (B2): Test Bench's live CI monitor: 20 s idle, 5 s live, nothing behind another page; step names and folds; logs
  'tests/mounted-ui/v68812-s3-ci-monitor.tsx',
  // v6.8.8.12 Gate Z.0.1: Claude Opus 5.6 and Claude Sonnet 5.6: each record, its prices, and the request body its real sender puts on the wire
  'tests/exact-models/claude-opus-5-6-contract.ts',
  'tests/exact-models/claude-sonnet-5-6-contract.ts',
  // v6.8.8.12 Gate Z.0.2 (1): a workspace search is at most 6,000 characters: file:line: snippet, the total and how to narrow it
  'tests/hub-execution/v68812-z0-search.ts',
  // v6.8.8.12 Gate Z.0.2 (2): a Gemini tool loop's middle steps send and reserve their own output cap, and count what Google already counted
  'tests/provider-wire/v68812-z0-tool-loop-reserve.ts',
  // v6.8.8.12 Gate Z.0.2 (4): a Grok 4.7 seat under Hard stop is reserved at its whole context window, dispatched, and settled at what it cost
  'tests/provider-wire/v68812-z0-grok-hub-seat.ts',
  // v6.8.8.12 Gate Z.0.2 (3, 5): one model is one writing task; an unknown cost is not a spend ceiling; another model on a blocked seat keeps the plan
  'tests/hub-execution/v68812-z0-recovery.tsx',
  // v6.8.8.13 s1 Gate 0.2: no page LocAI serves or builds runs a script from another machine; the typefaces are LocAI's own
  'tests/storage-integrity/v68813-no-external-scripts.ts',
  // v6.8.8.13 s1 Gate 0.3: Zero-egress at the page's one door, provider calls, model lists, her abilities, both copies of the setting (the launcher's half: scripts/zero-egress.test.mjs)
  'tests/provider-wire/v68813-zero-egress.ts',
  // v6.8.8.13 s1 A4 (Swift sim): a silent microphone or her own recent words never stop her; his words and a voice past the gate still do; Swift and the twin answer alike
  'tests/live-session/v68813-s1-self-echo.ts',
  // v6.8.8.13 s1 A4 (fixture twin, no Swift): the same two refusals through the page, under both interruption settings
  'tests/live-session/v68813-s1-self-echo-twin.ts',
  // v6.8.8.13 s1 A2, A3: the page's side over the stand-in: the page behind LocAI's own, macOS's media question on his line, the media page deadlines
  'tests/live-session/v68813-s1-desktop-media.ts',
  // v6.8.8.13 s1 A1 (Swift sim): LocAI Vault's rules equal in Swift and JS; the shipped program and its stand-in keep a key and send it only to its provider
  'tests/live-session/v68813-s1-vault-sim.ts',
  // v6.8.8.13 s1 A5 (Swift sim): one pair of ears (D56): the voice-input simulation's D56 rows and parity with remote-ears.mjs (the stand-in: scripts/tai-native/native-operations.test.mjs)
  'tests/live-session/v68813-s1-one-pair-of-ears.ts',
  // v6.8.8.13 s2 Gate 0.2: an automation that must stay on this Mac, or Zero-egress, opens no outside page or search; an address edited on its card is checked again
  'tests/live-session/v68813-s2-automation-web-pages.ts',
  // v6.8.8.13 s2 Gate A: Compare is retired; every way in opens the Roundtable, whose stored conversations are untouched
  'tests/mounted-ui/v68813-s2-compare-retired.tsx',
  // v6.8.8.13 s2 Gate B: every switch and effort level a surface shows reaches the provider's request body, read from the registry
  'tests/surface-parity/v68813-s2-visible-switches-sent.ts',
  // v6.8.8.13 s2 Gate B: the composer's image control starts at Off, and no picture tool is sent until he picks one
  'tests/mounted-ui/v68813-s2-image-off.tsx',
  // v6.8.8.13 s2 C1: what he deletes or wipes in the Gallery stays gone after a reload; saved notes download and open whole
  'tests/storage-integrity/v68813-s2-gallery-deletes-stay.tsx',
  'tests/mounted-ui/v68813-s2-gallery-notes-ui.tsx',
  // v6.8.8.13 s2 C2: a request stopped after it left is settled and booked once, never as $0.00 (the wire; then Interact, Roundtable, Projects)
  'tests/provider-wire/v68813-s2-stop-is-booked-wire.ts',
  'tests/provider-wire/v68813-s2-stop-is-booked.tsx',
  // v6.8.8.13 s2 C3: Claude's output cap follows effort and fits a strict budget; the cut is said; the prompt cache is on and its turns are priced whole
  'tests/provider-wire/v68813-s2-claude-chats.ts',
  // v6.8.8.13 s2 C2, C3: a reply that broke off is not a finished one; running totals; the last round, a page read, a pause and a card for Claude; a seat its budget cut short
  'tests/provider-wire/v68813-s2-broken-replies.tsx',
  // v6.8.8.13 s2 Gate B: OpenAI's computer, file edits, shell, skills and tool search, asked and answered in OpenAI's own shapes; what a dollar ceiling takes out is said
  'tests/provider-wire/v68813-s2-openai-tool-answers.ts',
  // v6.8.8.13 s2 C4: archived chats are listed, read without being written to, restored and deleted
  'tests/mounted-ui/v68813-s2-archived-chats.tsx',
  // v6.8.8.13 s2 C5: nothing in the top bar covers anything, 1100 to 1920 px (real Chrome); the Hub box's words go to the hand set-up; Log out removes every key and nothing else
  'tests/mounted-ui/v68813-s2-topbar-layout.tsx',
  'tests/mounted-ui/v68813-s2-by-hand-carries-text.tsx',
  'tests/mounted-ui/v68813-s2-logout-clears-keys.tsx',
  // v6.8.8.13 s3 Gate 0.2 (wire): TIA's web errand really sends Claude's browser toolset, and Run code its code tool; a Gemini model without computer use is not sent an errand
  'tests/live-session/v68813-s3-tia-web-errand-tools.ts',
  // v6.8.8.13 s3 Gate 0.2: every paid call of TIA's is booked once, stopped or broken off too, on the chip and in the Global Ledger
  'tests/live-session/v68813-s3-tia-spend-tracked.ts',
  // v6.8.8.13 s3 Gate 0.3, 0.4: Close on Thought closes the card only; a tab read's record says why in codes, never an address or a title
  'tests/mounted-ui/v68813-s3-thought-close.tsx',
  'tests/live-session/v68813-s3-desktop-why.ts',
  // v6.8.8.13 s3 A1: findings, minutes and five choices copied to the Mac once and verified; two writers lose nothing (TIA Home itself: scripts/tai-home/*.test.mjs)
  'tests/storage-integrity/v68813-s3-mac-stores.ts',
  // v6.8.8.13 s3 A2: with no window: the launcher's address, Zero-egress at that door, a card nobody can answer, a Project that is not there; the card and a window's claim
  'tests/live-session/v68813-s3-no-window.ts',
  'tests/mounted-ui/v68813-s3-home-card.tsx',
  // v6.8.8.13 s3 Gate B: his keys into the Mac's Keychain, each browser copy removed only once confirmed; calls through LocAI Vault, streamed, stopped and booked as before (the launcher's half: scripts/locai-vault-service.test.mjs)
  'tests/storage-integrity/v68813-s3-vault-migration.ts',
  'tests/provider-wire/v68813-s3-vault-door.ts',
  'tests/mounted-ui/v68813-s3-vault-keys-ui.tsx',
  // v6.8.8.13 s4 Gate 0.1 (wire, money): a conversation with TIA on a paid Claude model is cached from its second turn; one-shot asks are not
  'tests/provider-wire/v68813-s4-paid-tia-cache.ts',
  // v6.8.8.13 s4 B1: the composer contract is LocAI's own registries, whole and hashed; a model added there is in it by itself
  'tests/live-session/v68813-s4-composer-contract.ts',
  // v6.8.8.13 s4 B2, C1, C2: LocAI's window on TIA Link against the real launcher and TIA Home: handoff, needs, approvals, one reply's Stop, the sleeping tab (the server's own: scripts/remote/tia-link.test.mjs)
  'tests/live-session/v68813-s4-desktop-link.ts',
  // v6.8.8.13 s4 C2: System & Remote's link status, three words and daily limit; what was said while LocAI was closed
  'tests/mounted-ui/v68813-s4-link-panel.tsx',
  // v6.8.8.13 s5 Gate 0 (money): a phone's own paid brain answers the phone's messages only; this Mac's choice is never changed by it (the launcher's half: scripts/remote/tia-link.test.mjs)
  'tests/live-session/v68813-s5-phone-brain.ts',
  // v6.8.8.13 s5 Gate A (privacy): locai_code reads LocAI's own source, read only, off by default; a cloud brain has it only with "LocAI's own source code" on
  'tests/live-session/v68813-s5-locai-code.ts',
  // v6.8.8.13 s5 B1 (wire, money): GPT-6.3 Astra's request shape: no temperature, no Pro mode, Fast and never Ultrafast, long-context price
  'tests/provider-wire/v68813-gpt-6-3-astra.ts',
  // v6.8.8.13 s5 B2 (wire, money, egress): GPT Live 1.2: its session made by the launcher, eagerness, tools, per-minute cost, Zero-egress (the broker's own: scripts/locai-openai-live-broker.test.mjs)
  'tests/provider-wire/v68813-s5-gpt-live.ts',
  // v6.8.8.13 s5 Gate C: System & Remote's two columns, the More brains fold, the stage header without its title, Mini-TIA in a page header's open space, New models without what is wired in
  'tests/mounted-ui/v68813-s5-ui-polish.tsx',
  'tests/mounted-ui/v68813-s5-dock-header.tsx',
  // v6.8.8.13 Gate Z.0.1: what was said while LocAI was closed is a neuron: Close keeps it lit, Got it puts it out, nothing in the transcript; its own place and colour on her network
  'tests/mounted-ui/v68813-z0-away-neuron.tsx',
  'tests/live-session/v68813-z0-away-scene.ts',
  // v6.8.8.13 Gate Z.0.2: one ability reads LocAI's source, and the older one's id is refused
  'tests/mounted-ui/v68813-z0-one-source-ability.tsx',
  // v6.8.8.13 Gate Z.0.3: a cloud voice he picked is checked by itself: picked during a conversation, already picked at start, back on the page, its key named later
  'tests/mounted-ui/v68813-z0-gpt-live-first-pick.tsx',
  // v6.8.8.14 s1 A2, B1, C (security, privacy): TIA's Home Screen app against the real launcher: its key, three words and their abort, say, Stop, brains, tightening only, one pair of ears, a Mute that shuts the microphone (the launcher’s half: scripts/remote/pocket-serve.test.mjs, phone-voice.test.mjs, phone-chain.test.mjs)
  'tests/live-session/v68814-s1-pocket-link.ts',
  // v6.8.8.14 s1: the app in a real browser at iPhone sizes, night and day: the install guide, every screen, talking, one yes with and without a hold, the five checks
  'tests/mounted-ui/v68814-s1-pocket-ui.tsx',
  // v6.8.8.14 s2 Gate 0: a conversation's whole row opens it, Mini TIA keeps off its head, and her web is four signal bars while she answers his iPhone
  'tests/mounted-ui/v68814-s2-activity-and-mobile-state.tsx',
  // v6.8.8.14 s2 Gate B: make, ask, the Gallery and the camera from his iPhone, over the real TIA Link and LocAI's real desk: contract, limits, Zero-egress, one picture once
  'tests/live-session/v68814-s2-pocket-worlds.ts',
  // v6.8.8.14 s2 Gate A: Generate, Interact, a table's rim, the Gallery and the camera on the phone, in a real browser at iPhone sizes, drawn from the real composer contract
  'tests/mounted-ui/v68814-s2-pocket-composer.tsx',
  // v6.8.8.14 s3 Gates 0, A (security, privacy): his Shelf's files and the Hub's results from his iPhone, over the real TIA Link and the Hub's real commands: no path, two-minute tickets, a verdict only on what he saw, code and rejection at the Mac; a conversation only a phone began ends by itself, his own never (the launcher's half: scripts/remote/link-push.test.mjs, tia-link.test.mjs)
  'tests/live-session/v68814-s3-files-review-push.ts',
  // v6.8.8.14 s3: Files, results, the sealed page, notices, the swipe back and the app's update on the phone, in a real browser at iPhone sizes
  'tests/mounted-ui/v68814-s3-pocket-files-review.tsx',
  // v6.9 s1 A1: words that come 3.5 s after his sound still interrupt her; a cough or her own echo does not (swiftc)
  'tests/live-session/v69-s1-late-words.ts',
  // v6.9 s1 Gate B, C1: what waits for him is one count on Today, in what her Mac sends and on his iPhone; a Hub job can leave that list; a phone revises nothing
  'tests/live-session/v69-s1-today-and-files.ts',
  // v6.9 s1 Gate B: Today on the Mac holds what waits for a decision, counted once; a Hub job opens or is cleared there; the watch line follows TIA Home
  'tests/mounted-ui/v69-s1-today-ui.tsx',
  // v6.9 s2 Gate A (money, privacy): what Generate does with his pictures, the full Redo and his own pictures into the Gallery from his iPhone, over the real TIA Link and LocAI's real desk
  'tests/live-session/v69-s2-mobile-gen-and-gallery.ts',
  // v6.9 s2 Gates B, C (money, privacy, security, Stop): a whole Roundtable answered live on his iPhone, one store for the Mac's tables and the phone's; a conversation distilled into a frozen build plan, a private turn kept on the Mac
  'tests/live-session/v69-s2-roundtable-and-distill.ts',
  // v6.9 s2: the phone's composer, Add and a table as it answers, at iPhone sizes, night and day; "Distill to Build Plan" on the Mac, light and dark, in a real browser
  'tests/mounted-ui/v69-s2-pocket-and-distill-ui.tsx',
  // v6.9 s3: Test Bench's views in the page header, light-theme contrast and the code block's buttons
  'tests/mounted-ui/v69-s3-header-and-contrast.tsx',
  // v6.9 s3: how long a GitHub run takes, from finished runs of its size (launcher, plan, estimate)
  'tests/live-session/v69-s3-ci-benchmarks.ts',
  // v6.9 s4: a phone never turns Apple Cloud on again after his switch turned it off
  'tests/live-session/v69-s4-apple-cloud-lock.ts',
  'tests/mounted-ui/v69-s4-desktop-first-light-and-front-door.tsx',
  'tests/mounted-ui/v69-s4-pocket-first-light.tsx',
  // v6.9 s5 (money, consent, privacy): steps that move money are never pressed and "Complete booking" needs his yes; a yes from a phone presses no booking and brings the step up there; a repeating reminder is refused; what a mail summary covers; "Good morning, TIA"; one Mac notice for a waiting card; no reminder claimed that was not made
  'tests/live-session/v69-s5-safety-and-daily-use.ts',
  'tests/mounted-ui/v69-s5-pocket-face-id.tsx',
  // v6.9 s6 (money, consent, memory, action truth): a control is judged by what is written on it and by its label; one errand tool, his days on the first turn, what waits for his answer kept by the launcher, a yes from another conversation presses nothing; LocAI Voice gets his calibration each time it starts, what he goes on to say into his iPhone is one message, a breath is none; no errand, booking or keep is said to be done that is not on the turn's record
  'tests/live-session/v69-s6-substrate-errands-voice-truth.ts',
  // v6.9 s7 (money, action truth): a site is only his own word for it; a detail she asked for goes to the booking; a message grown while the browser opens joins, changes or stops it; a booking only promised is not left standing; what an errand waits on rides in the turn's note
  'tests/live-session/v69-s7-errands-needs-cache-and-working.ts',
  'tests/mounted-ui/v69-s7-stage-cards-hud-and-badge.tsx',
  // v6.9.1 s1 (privacy, consent, action truth): a warm read never runs beside a turn and stops in the worker when one begins (the worker's half: scripts/locai-qwen-worker-spine.test.mjs); one list of nine tools in the same words for every brain, read into the operations LocAI governs; the Capability Card in the kept start; whole sentences done with no model, and the command read off by default
  'tests/live-session/v691-s1-gate-0-prime.ts',
  'tests/live-session/v691-s1-unified-spine.ts',
];
/** v6.8.7.5 (Bring It Home): new regression files, carried by the development manifest. */
const V6875_REGRESSIONS: readonly string[] = [
  'tests/provider-wire/v6875-gateway-retry.ts',        // F3: the gateway retry sends at most twice
  'tests/hub-execution/v6875-hub-edge.ts',             // Gate 0: the Hub bottom-edge measurement and its telemetry row
  'tests/hub-execution/v6875-conversation-engine.ts',  // Gate 1: steer, queued note, ask_owner, Stop, commands, derived thread
  'tests/mounted-ui/v6875-hub-thread.tsx',             // Gate 2: the conversation on screen (Job tab, send modes, Waiting on you, peek/dock/room)
  'tests/hub-execution/v6875-hub-shell.ts',            // Gate 3: the shell's words, one next step, More, Needs you, Host line, probe rows
  'tests/mounted-ui/v6875-hub-shell.tsx',              // Gate 3: the shell in the real Hub (no rail, one primary, More, Needs you, Ledger tab, Host line)
  'tests/hub-execution/v6875-hub-next-step.ts',        // Gate 3b: one next step, the Job panel rows, the thread's shape, talk row end state
  'tests/mounted-ui/v6875-hub-next-step.tsx',          // Gate 3b: the corrective in the real Hub with the rail
  'tests/artifact-runtime/v6875-artifact-stage.tsx',   // Gate 3b: full-window Expand, permission over the artifact, one frame load per open
  'tests/hub-execution/v6875-say-it.ts',               // Gate 4: the brief, two questions, size, the crew, the capability sheet, the plan check
  'tests/mounted-ui/v6875-say-it.tsx',                 // Gate 4: one sticky row, the brief box, the plan as one reply, Team as a sheet, Decide in place
  'tests/artifact-runtime/v6875-prove-it.ts',          // Gate 5: rehearsed or proven live, consent, the manifest, host records, the patient driver, check_my_work
  'tests/hub-execution/v6875-gate6a.ts',               // Gate 6a: checks isolated, one-turn reviewer, one time limit, viewer cost row, selectable ids, uncalled model, run the checks again
  'tests/mounted-ui/v6875-gate6a.tsx',                 // Gate 6a: reply to the plan, Expand, box first, box defaults
  'tests/hub-execution/v6875-gate6b.ts',               // Gate 6b: one writing seat at a time in a code job
  'tests/mounted-ui/v6875-gate6b.tsx',                 // Gate 6b: what a remote check receives, folder toggles
  'tests/provider-wire/v6875-provider-copy.ts',        // Gate 6b: provider copy deleted after the result; a failed delete shows
  'tests/hub-execution/v6875-gate6c.ts',               // Gate 6c: a Hub provider stream crowds; each Hub request counted from send to settle; launcher wait numbers only
  'tests/hub-execution/v6875-gate7.ts',                // Gate 7: issue to draft PR as one conversation; Stop ends the provider run
  'tests/hub-execution/v6875-gate7-planning.ts',
  'tests/provider-wire/v6875-hub-cache.ts',
  'tests/mounted-ui/v6875-gate7.tsx',                  // Gate 7: the consent sheet on screen
  'tests/mounted-ui/v6875-gate7-tabs.tsx',             // Gate 7: tabs answer after Plan; a code job's Team sheet is the crew
  'tests/exact-models/v6875-effort-levels.tsx',        // Gate 8 item 0: every effort level has copy; Gemini still sends thinking_level "xhigh"
  'tests/hub-execution/v6875-gate8.ts',                // Gate 8: TAI at the controls: the switch, the two limits, start, Go, the never list, questions, one job two views
  'tests/live-session/v6875-gate8-router.ts',          // Gate 8: size decides: the routing decision, not the wording; rules only guard
  'tests/mounted-ui/v6875-gate8.tsx',                  // Gate 8: the Hub switch, the two limits and the Hub job row, on screen
  'tests/hub-execution/v6875-gate9.ts',                // Gate 9: files on a job, second opinion, saved procedures
  'tests/mounted-ui/v6875-gate9.tsx',                  // Gate 9: Attach files, second opinion and Save how this was done, on screen
  'tests/surface-parity/v6875-roundtable-brief.tsx',   // Gate 9: the Roundtable writes the brief for the Hub
  'tests/model-discovery/v6875-gate10-model-check.tsx', // Gate 10 items 1-2: model lists checked at launch and every 4 hours; the pill stays quiet with its last check
  'tests/pricing/v6875-gate10-cache-rates.ts',         // Gate 10 item 3: claude-sonnet-5 exact cache rates; estimate never under a first cache write
  'tests/mounted-ui/v6875-gate10-candidate-speeds.tsx', // Gate 10 item 5: reading and writing speed per model in Decision Lab › Governor › Candidates
];

const V6863_REGRESSIONS: readonly string[] = [
      // v6.8.6.3 Stage 1
      'tests/live-session/v6863-hardening.ts',
      'tests/live-session/v6863-qwen-cancel.ts',
      'tests/live-session/v6863-latency.ts',
      'tests/live-session/v6863-reads.ts',
      // v6.8.6.3 Gate S round 2 (corrective reissue)
      'tests/live-session/v6863-r2-corrections.tsx',
      // v6.8.6.3 Gate S round 3 (corrective reissue)
      'tests/live-session/v6863-r3-corrections.tsx',
      // v6.8.6.3 Stage 2 (owner authorization with documented Stage 1 exceptions)
      'tests/mounted-ui/v6863-test-lab-nav.tsx',
      'tests/storage-integrity/v6863-launcher-boundary.ts',
      'tests/live-session/v6863-remote-tai.ts',
      'tests/live-session/v6863-f0-actions.ts',
      'tests/live-session/v6863-ask-tai.ts',
      'tests/live-session/v6863-triggers.ts',
      'tests/live-session/v6863-u-corrections.tsx',
      // Bounded Stage 3 corrective: existing claims, focused evidence only; no additional full-grid authorization.
      'tests/live-session/v6863-corrective-authority.ts',
      'tests/live-session/v6863-corrective-scheduling.ts',
      'tests/live-session/v6863-corrective-delivery.ts',
      'tests/mounted-ui/v6863-corrective-workspaces.tsx',
];

// ── v6.8.6.4 Gate 3 — test tiers, retirements and holds (docs/TEST_DISPOSITION.md, owner-approved 2026-11-07) ──
//
// A test's DISPOSITION (keep / rewrite / hold / delete) is separate from its EXECUTION TIER (when it runs):
//   always-on      every build, automatically (the quick lane's critical preflight)
//   change-impact  automatically, only when the build touches something the test imports directly (the default)
//   milestone      only in the milestone lane (before a merge, after an escalated quick lane, or on request)

/** The release this branch is developing. `npm test` (--release current) and preflight use this manifest. */
export const DEVELOPMENT_RELEASE = '6.9.0';   // v6.8.8.8 s10Z (Z3); v6.8.8.9 s10 (Z10); v6.8.8.10 Gate Z (Z1); v6.8.8.11 Gate Z; v6.8.8.12 Gate Z; v6.8.8.13 Gate Z; v6.8.8.14 Gate Z; v6.9 Gate Z: the release this branch develops

export type TestTier = 'always-on' | 'change-impact' | 'milestone';

/** Always-on critical preflight: 25 files, ~8.5 s of test time on the Linux runner. Keep it small and fast. */
export const ALWAYS_ON_TESTS: readonly string[] = [
  'tests/artifact-contracts/sim-not-run-fails-the-file.ts',
  'tests/bench-integrity/evidence-integrity.ts',
  'tests/bench-integrity/permanent-suites.ts',
  'tests/live-session/session-contract.ts',
  'tests/live-session/tai-ended-by.ts',
  'tests/live-session/v686-shortcuts-boundary.ts',
  'tests/live-session/v6862-capability-contract.ts',
  'tests/live-session/v6862-dispatch.ts',
  'tests/live-session/v6863-corrective-authority.ts',
  'tests/live-session/v6863-corrective-scheduling.ts',
  'tests/live-session/v6863-f0-actions.ts',
  'tests/live-session/v6863-hardening.ts',
  'tests/live-session/v6863-reads.ts',
  'tests/live-session/v6863-triggers.ts',
  'tests/pricing/frontier-pricing.ts',
  'tests/provider-wire/billing-allowance.ts',
  'tests/provider-wire/canonical-cost-authority.ts',
  'tests/provider-wire/github-service.ts',
  'tests/provider-wire/shared-spend-admission.tsx',
  'tests/provider-wire/v6822-spend-posture.ts',
  'tests/storage-integrity/tai-memory-store.ts',
  'tests/storage-integrity/v684-tai-transcripts.ts',
  'tests/storage-integrity/v6863-launcher-boundary.ts',
  'tests/ui-honesty/lifecycle-actions.tsx',
  'tests/work-queue/github-mutations.ts',
];

/** Milestone-only: held, end-to-end canaries, slow-and-unprotected, or unprotected presentation tests. */
export const MILESTONE_ONLY_TESTS: readonly string[] = [
  'tests/benchmark-canaries/chess-vs-grok.ts',
  'tests/hub-execution/v6821-contained-profile.ts',
  'tests/live-session/tai-perf.ts',
  'tests/mounted-ui/about-locai.tsx',
  'tests/mounted-ui/code-setup.tsx',
  'tests/mounted-ui/cohesion-polish.tsx',
  'tests/mounted-ui/decision-lab-apple-candidate.tsx',
  'tests/mounted-ui/draft-header-pill.tsx',
  'tests/mounted-ui/governor-apple-preferences.tsx',
  'tests/mounted-ui/hub-toolbar-consolidation.tsx',
  'tests/mounted-ui/mission-crew-waveform.tsx',
  'tests/mounted-ui/provider-store-popover.tsx',
  'tests/mounted-ui/radial-slot-closure.tsx',
  'tests/mounted-ui/radial-wheel.tsx',
  'tests/mounted-ui/roundtable-notes.tsx',
  'tests/mounted-ui/tai-always-on-panel.tsx',
  'tests/mounted-ui/tai-appearance-save.tsx',
  'tests/mounted-ui/tai-native-rail.tsx',
  'tests/mounted-ui/tai-rail-rehome.tsx',
  'tests/mounted-ui/tai-vision-evidence.tsx',
  'tests/mounted-ui/tai-vision-turn-evidence.tsx',
  'tests/mounted-ui/tai-void-composer.tsx',
  'tests/mounted-ui/v6821-preview-quality.tsx',
  'tests/mounted-ui/v6831-controls.tsx',
  'tests/mounted-ui/v6834-gallery-production.tsx',
  'tests/mounted-ui/v684-tai-stage.tsx',
  'tests/mounted-ui/v6842-r1-transaction-rows.tsx',
  'tests/mounted-ui/v6853-composer-fidelity.tsx',
  'tests/mounted-ui/v6853-dock-placement.tsx',
  'tests/mounted-ui/v6853-horizon-phase-continuity.ts',
  'tests/mounted-ui/v6854-test-lab-header.tsx',
  'tests/mounted-ui/v6854-ticket-context.tsx',
  'tests/mounted-ui/v6861-voice-engines.tsx',
  'tests/mounted-ui/v6863-test-lab-nav.tsx',
  'tests/surface-parity/gemini-defaults.ts',
];

export function testTier(path: string): TestTier {
  const p = path.replace(/\\/g, '/');
  return ALWAYS_ON_TESTS.includes(p) ? 'always-on' : MILESTONE_ONLY_TESTS.includes(p) ? 'milestone' : 'change-impact';
}

export interface RetiredTest { file: string; retiredIn: string; authorization: string; reason: string }
/** Deleted from the tree under the owner-approved disposition table. Git history keeps them. Older manifests that
 *  list them stay as written; validation accepts a retired path only while it is absent from the tree. */
export const RETIRED_TESTS: readonly RetiredTest[] = [
  { file: 'tests/bench-integrity/owner-plan-authority.ts', retiredIn: '6.8.6.4', authorization: 'Owner Stop A, 2026-11-07: TEST_DISPOSITION.md approved incl. the 13 deletions', reason: "Paperwork: old build-plan and BUILD_STATE wording" },
  { file: 'tests/bench-integrity/plan-intent.ts', retiredIn: '6.8.6.4', authorization: 'Owner Stop A, 2026-11-07: TEST_DISPOSITION.md approved incl. the 13 deletions', reason: "Paperwork: claim IDs vs. historical v6.7.x plans (planIntent.ts data stays; preflight still uses it)" },
  { file: 'tests/bench-integrity/v6842-engineering-handoff.ts', retiredIn: '6.8.6.4', authorization: 'Owner Stop A, 2026-11-07: TEST_DISPOSITION.md approved incl. the 13 deletions', reason: "Paperwork: v6.8.4.2 handoff receipts" },
  { file: 'tests/bench-integrity/v6842-r1-engineering-handoff.ts', retiredIn: '6.8.6.4', authorization: 'Owner Stop A, 2026-11-07: TEST_DISPOSITION.md approved incl. the 13 deletions', reason: "Paperwork: v6.8.4.2 R1 handoff receipts" },
  { file: 'tests/bench-integrity/amended-authoring-claims.ts', retiredIn: '6.8.6.4', authorization: 'Owner Stop A, 2026-11-07: TEST_DISPOSITION.md approved incl. the 13 deletions', reason: "Paperwork: frozen v6.7.9.1 plan claims" },
  { file: 'tests/bench-integrity/v681-claim-traceability.ts', retiredIn: '6.8.6.4', authorization: 'Owner Stop A, 2026-11-07: TEST_DISPOSITION.md approved incl. the 13 deletions', reason: "Paperwork: v6.8.1 plan-to-test traceability" },
  { file: 'tests/bench-integrity/v6821-claim-traceability.ts', retiredIn: '6.8.6.4', authorization: 'Owner Stop A, 2026-11-07: TEST_DISPOSITION.md approved incl. the 13 deletions', reason: "Paperwork: v6.8.2.1 traceability wording" },
  { file: 'tests/bench-integrity/v684-engineering-handoff.ts', retiredIn: '6.8.6.4', authorization: 'Owner Stop A, 2026-11-07: TEST_DISPOSITION.md approved incl. the 13 deletions', reason: "Paperwork: v6.8.4 handoff manifest wording" },
  { file: 'tests/live-session/v686-closeout.ts', retiredIn: '6.8.6.4', authorization: 'Owner Stop A, 2026-11-07: TEST_DISPOSITION.md approved incl. the 13 deletions', reason: "Paperwork: v6.8.6 temporary smoke panel removed" },
  { file: 'tests/live-session/v6861-closeout.ts', retiredIn: '6.8.6.4', authorization: 'Owner Stop A, 2026-11-07: TEST_DISPOSITION.md approved incl. the 13 deletions', reason: "Paperwork: v6.8.6.1 temporary smoke panel removed" },
  { file: 'tests/live-session/v6862-closeout.ts', retiredIn: '6.8.6.4', authorization: 'Owner Stop A, 2026-11-07: TEST_DISPOSITION.md approved incl. the 13 deletions', reason: "Paperwork: v6.8.6.2 temporary smoke panel removed" },
  { file: 'tests/live-session/laya-governor.ts', retiredIn: '6.8.6.4', authorization: 'Owner Stop A, 2026-11-07: TEST_DISPOSITION.md approved incl. the 13 deletions', reason: "Laya is retired and removed (owner, 2026-11-07)" },
  { file: 'tests/live-session/laya-result-truth.tsx', retiredIn: '6.8.6.4', authorization: 'Owner Stop A, 2026-11-07: TEST_DISPOSITION.md approved incl. the 13 deletions', reason: "Laya is retired and removed (owner, 2026-11-07)" },
  { file: 'tests/work-queue/remote-lane-ui.tsx', retiredIn: '6.8.8.5', authorization: 'House rule 19 (v6.8.8.5 session 2 Gate B): a build that deletes code retires the tests pinned to it in the same gate', reason: "Pinned to src/components/IssueJobPublishing.tsx, deleted in Gate B (the provider-lane publication panel); the CI lane is the one path" },
];
/** v6.8.6.5 Gate 1b: claims whose feature was removed. A baseline test may stop proving one, and a suite may stop declaring
 *  it, only while it is listed here with the owner's authorization (preflight checks both).
 *  v6.8.7.3: with `file`, the claim is retired for that one test file only (the part of it that file proved is gone);
 *  other files still make it, and no suite may stop declaring it. */
export interface RetiredClaim { claim: string; retiredIn: string; authorization: string; reason: string; file?: string }
export const RETIRED_CLAIMS: readonly RetiredClaim[] = [
  { claim: 'v685.always_on_background', retiredIn: '6.8.6.5', authorization: "Ty, 2026-11-07 (v6.8.6.5 build plan, Gate 1b): tests that only cover Background presence may be retired, reason \"feature removed\"", reason: 'Feature removed: Background presence is replaced by calendar-relative triggers (v6.8.6.3 Gate G).' },
  { claim: 'v6833.ollama.hub_unavailable_honest', retiredIn: '6.8.7.3', authorization: "Ty, 2026-11-14 (v6.8.7.3 Owner Checkpoint B, RESUME question 2): yes, mark the five old Ollama claims retired", reason: 'Feature removed: Ollama was taken out in v6.8.7.2 Gate 0 (no local Ollama worker, seat or install list is left to prove).' },
  { claim: 'v6833.ollama.late_install_listed', retiredIn: '6.8.7.3', authorization: "Ty, 2026-11-14 (v6.8.7.3 Owner Checkpoint B, RESUME question 2): yes, mark the five old Ollama claims retired", reason: 'Feature removed: Ollama was taken out in v6.8.7.2 Gate 0 (no local Ollama worker, seat or install list is left to prove).' },
  { claim: 'v6833.ollama.stale_seat_never_dispatched', retiredIn: '6.8.7.3', authorization: "Ty, 2026-11-14 (v6.8.7.3 Owner Checkpoint B, RESUME question 2): yes, mark the five old Ollama claims retired", reason: 'Feature removed: Ollama was taken out in v6.8.7.2 Gate 0 (no local Ollama worker, seat or install list is left to prove).' },
  { claim: 'v6833.ollama.text_capability_required', retiredIn: '6.8.7.3', authorization: "Ty, 2026-11-14 (v6.8.7.3 Owner Checkpoint B, RESUME question 2): yes, mark the five old Ollama claims retired", reason: 'Feature removed: Ollama was taken out in v6.8.7.2 Gate 0 (no local Ollama worker, seat or install list is left to prove).' },
  { claim: 'governor.evidence', file: 'tests/provider-wire/governor-decisions.ts', retiredIn: '6.8.7.3', authorization: "Ty, 2026-11-14 (v6.8.7.3 Owner Checkpoint B, RESUME question 2): yes, mark the five old Ollama claims retired", reason: "Feature removed: this file's one governor.evidence check was Ollama's text readiness (v6.8.7.2 Gate 0). tests/storage-integrity/governor-evidence.ts still makes the claim." },
  { claim: 'gemini.surface.compare_preserved', retiredIn: '6.8.8.13', authorization: "Ty, 2026-12-24 (v6.8.8.13 session 2 kickoff, 0.2 and Gate A): the Compare space is permanently retired", reason: 'Feature removed: the Compare space and its Gemini sender are gone (v6.8.8.13 session 2, Gate A). Gemini on the Roundtable, Interact, Projects and the Hub keeps its own claims.' },
];
export const isRetiredClaim = (claim: string, file?: string) => RETIRED_CLAIMS.some(r => r.claim === claim && (!r.file || r.file === file?.replace(/\\/g, '/')));
export const isRetiredTest = (path: string) => RETIRED_TESTS.some(r => r.file === path.replace(/\\/g, '/'));

/**
 * v6.8.7.1 Gate 0 — Swift-only tests (the eight named in docs/build-contract/v6.8.7/CLOSEOUT.md, seven files). Where no
 * Swift toolchain exists, a file here whose ONLY failures are "NOT RUN: Swift toolchain missing" is reported
 * NOT RUN (needs macOS): neither a pass nor a failure, and never an exit failure by itself. Any other failure in the
 * file still fails it. Where Swift is present, a toolchain error is an ordinary error. GitHub's Mac runs them too
 * (native-preflight-macos.yml).
 */
export const REQUIRES_SWIFT_TESTS: readonly string[] = [
  'tests/live-session/tai-senses.ts',
  'tests/live-session/v686-mic.ts',
  'tests/live-session/v6861-tts-playback.ts',
  'tests/live-session/tai-ambient.ts',
  'tests/live-session/v6862-apple-tools.ts',
  'tests/live-session/v6861-scribe-capture.ts',
  'tests/live-session/v686-shortcuts.ts',
  'tests/live-session/v6873-object-cutout.ts',
  'tests/live-session/v6873-desk-rate-swift.ts',
  'tests/live-session/v6873-desk-memory.ts',
  // Grid modernization (2026-11-17, Ty's answer 1): these compile a Swift simulation too. Without Swift they now report
  // NOT RUN (needs macOS) instead of failing, and the CI Mac's quick lane runs them all when Swift changes (screen-geometry reached the grid
  // unseen because v686-iphone-senses was not listed).
  'tests/live-session/v686-iphone-senses.ts',
  'tests/live-session/tai-voice-yield.ts',
  'tests/live-session/v687-hands-rules.ts',
  'tests/live-session/tai-voice-bargein.ts',
  'tests/live-session/v6884-turn-native.ts',
  'tests/live-session/v6884-a6-native.ts',
  'tests/live-session/v6886-s5a-gate-k-voice.ts',
  'tests/live-session/v6886-s5b-gate-r-voice.ts',
  'tests/live-session/v6886-s6b-gate-c-voice.ts',
  'tests/live-session/v6888-s8-gate-v-voice.ts',   // v6.8.8.8 s8 Gate V (V6): the barge-in simulation's V6a row
  'tests/live-session/v6888-s9a-name-fold-native.ts',   // v6.8.8.8 s9A C1, C3: Swift nameFold and libraryNear equal the JS twins
  'tests/live-session/v6888-s9a-b11-voice.ts',   // v6.8.8.8 s9A B11: the barge-in simulation's B11a and B11b rows
  'tests/live-session/v6881-shape-math.ts',   // v6.8.8.8 s10Z (Z3): compiles Shape/ShapeMath.swift with spawnSync(swiftc); NOT RUN without a toolchain, so it was missing here
  'tests/live-session/v68810-s2-gate-a-swift.ts',   // v6.8.8.10 s2 Gate A: Senses/DesktopBridgeRules.swift equals desktop-bridge.mjs (swiftc)
  'tests/live-session/v68813-s1-self-echo.ts',   // v6.8.8.13 s1 A4: the barge-in simulation's SE rows
  'tests/live-session/v68813-s1-vault-sim.ts',   // v6.8.8.13 s1 A1: compiles LocAI Vault's Swift (vault-sim.mjs)
  'tests/live-session/v68813-s1-one-pair-of-ears.ts',   // v6.8.8.13 s1 A5: the voice-input simulation's D56 rows
  'tests/live-session/v69-s1-late-words.ts',   // v6.9 s1 A1: compiles the interruption policy and the barge-in simulation's L rows
];
export const requiresSwift = (path: string) => REQUIRES_SWIFT_TESTS.includes(path.replace(/\\/g, '/'));

/** Held: kept in the tree, run in the milestone lane, reported but NOT release-blocking while held. */
export const HELD_TESTS: readonly { file: string; issue: number | null; reason: string }[] = [
  // v6.8.7.1 Gate 0: tai-model-cards.tsx released from hold after Ty approved the truthful assertion.
];
export const isHeldTest = (path: string) => HELD_TESTS.some(h => h.file === path.replace(/\\/g, '/'));

/** Kept and expected to fail until a named fix lands. Reported as FAIL, never skipped or counted as a pass. */
export const KNOWN_FAILING: readonly { file: string; until: string; reason: string }[] = [
  /* v6.8.6.4 Gate 4 fixed v6834-behavior-runtime (speaking held through a detected barge-in). */
  /* v6.8.8 U2 (item 3) fixed v6873-desk-routing: with the Desk Lab live every unrecognised turn takes the desk decision (hybridBrain.ts). */
  /* v6.8.8.4 Gate C (rule 19): the list is empty. Its last two files were rewritten, not excused: v6875-gate8's planning-limit proof now pins today's limit
     (twice the shown estimate, never above 25% of the job's ceiling), and v6821-contained-profile stages a small temporary repository from its commit. */
];

/** v6.8.8.8 s10Z (Z3): the regressions the development manifests carry, from v6.8.6.1 on (one list, read by the 6.8.7
 *  manifest, by 6.8.8.8's and by 6.8.8.9's, the release this branch develops; v6.8.8.9's own files are in V688_REGRESSIONS). */
const DEVELOPMENT_REGRESSIONS = (): string[] => [
      ...V6861_REGRESSIONS, ...V6862_REGRESSIONS, ...V6863_REGRESSIONS,
      ...V6864_REGRESSIONS, ...V6865_REGRESSIONS, ...V6866_REGRESSIONS, ...V6871_REGRESSIONS, ...V6873_REGRESSIONS, ...V6874_REGRESSIONS, ...V6875_REGRESSIONS, ...V688_REGRESSIONS,
      'tests/mounted-ui/v687-desk-gestures.tsx',
      'tests/live-session/v687-hands-pilot.ts',
      'tests/live-session/v687-window-observation.ts',
      'tests/live-session/v687-native-rehearsal.ts',
      'tests/live-session/v687-working-mode.ts',
      'tests/live-session/v687-local-brain.ts',
      'tests/mounted-ui/v687-dummy-page-flow.tsx',
      'tests/live-session/v687-hands-rules.ts',
      'tests/live-session/v687-trip-preparation.ts',
      'tests/mounted-ui/v687-hands-activity.tsx',
      'tests/mounted-ui/tai-vision-evidence.tsx',
      'tests/mounted-ui/tai-vision-turn-evidence.tsx',
      'tests/provider-wire/v6886-gemini-neon.ts',          // Gemini 4 Neon: exact contract, real Interactions body, refusals, tools, dated price, six surfaces
].filter(f => !isRetiredTest(f));

export const RELEASE_MANIFESTS: ReleaseManifest[] = [
  {
    version: '6.9.0',
    note: 'v6.9.0 "First Light": the close (Gate Z). First Light opens LocAI and TIA on his iPhone, onto TIA\'s stage; Cmd+K; one count of what waits for him; Generate, the Gallery and a whole Roundtable on the iPhone; Distill to Build Plan; page headers and CI times; steps that move money are always his, and a booking is pressed on a yes at the Mac or Face ID on his iPhone over exactly that step; five honesty fixes. Swift changed in session 1 (LocAI Voice, LocAI Senses); session 5 changes a page rule of LocAI Browser. NOT RELEASED until Ty\'s acceptance and the milestone grid on the candidate.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: DEVELOPMENT_REGRESSIONS(),
  },
  {
    version: '6.8.8.14',
    note: 'v6.8.8.14: the close (Gate Z). TIA on his iPhone as a free Home Screen app: her body, conversation, talking and approvals; Generate, Interact, the Gallery and the camera; his Mac\'s Shelf files, the Hub\'s results in a sealed frame, and notices sent by the Mac itself. No Swift changed. NOT RELEASED until Ty\'s acceptance and the milestone grid on the candidate.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: DEVELOPMENT_REGRESSIONS(),
  },
  {
    version: '6.8.8.13',
    note: 'v6.8.8.13: the close (Gate Z). TIA Home (her mind with no window open), LocAI Vault (provider keys in the Keychain), TIA Link for the window, TIA Home and a paired phone, a phone\'s own paid brain, locai_code, GPT-6.3 Astra, GPT Live 1.2, Zero-egress for all of LocAI, Compare retired. NOT RELEASED until Ty\'s acceptance and the milestone grid on the candidate.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: DEVELOPMENT_REGRESSIONS(),
  },
  {
    version: '6.8.8.12',
    note: 'v6.8.8.12: the close (Gate Z). The New job page, Squad as a party, the Decision check with Gemini Decision 2 beside GPT-6 Luna, fast mode per exact model, a new model\'s own pages read whole, Test Bench GitHub Actions with a live monitor, Claude Opus 5.6 and Sonnet 5.6, and five Hub cost and recovery fixes. NOT RELEASED until Ty\'s acceptance and the milestone grid on the candidate.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: DEVELOPMENT_REGRESSIONS(),
  },
  {
    version: '6.8.8.11',
    note: 'v6.8.8.11: the close (Gate Z). Background work and her Thought on the stage, cloud voice previews and Grok Voice 3.0, her look tools for every deep brain, one context window per brain, labels, links and the Briefing Card in her memory, her supporting pages on the whole canvas, the paid model picker, a faster CI lane. NOT RELEASED until Ty\'s acceptance and the milestone grid on the candidate.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: DEVELOPMENT_REGRESSIONS(),
  },
  {
    version: '6.8.8.10',
    note: 'v6.8.8.10: the close (Gate Z). Everyday local assistant feel, the Desktop Bridge, Gemini Live 1 and realtime tools, live and paid vision, web errands and computer use inside LocAI Browser, the stage drawer, Gallery Timeline and Randomize, the Document work look. NOT RELEASED until Ty\'s acceptance and the milestone grid on the candidate.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: DEVELOPMENT_REGRESSIONS(),
  },
  {
    version: '6.8.8.9',
    note: 'v6.8.8.9: the close (session 10). A model on this Mac in the deep seat with her tools (Qwen 3.5 4B, Gemma 4 E4B), documents in the conversation, one model at a time, her thinking never spoken. NOT RELEASED until Ty\'s acceptance and the milestone grid on the candidate.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: DEVELOPMENT_REGRESSIONS(),
  },
  {
    version: '6.8.8.8',
    note: 'v6.8.8.8: the close (session 10Z). Her hands press by name and type where she can find the place; the command read on this Mac from his replay; Cloud Pro by asking. NOT RELEASED until Ty\'s run and the milestone grid on the candidate.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: DEVELOPMENT_REGRESSIONS(),
  },
  {
    version: '6.8.7',
    note: 'Hands pilot in progress on the owner-accepted v6.8.6.6 development baseline. Gesture acceptance correction, seven inherited focused recoveries and bounded fake-parking rehearsal; native/model and owner capability gates remain pending. NOT RELEASED / NOT QUALIFIED. hands-a reports these gaps explicitly; no live execution is enabled.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: DEVELOPMENT_REGRESSIONS(),
  },
  {
    version: '6.8.6.6',
    note: 'Ready to Act (development build on the merged v6.8.6.5 baseline; not released, not qualified). One voice in charge, durable action records, stable identities, the Shelf by meaning, Contacts, bound Shortcut runs, local Mail summaries, the Desk Lab; Qwen3-TTS removed. Every kept permanent suite blocks; held tests are reported, not blocking.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: [
      ...V6861_REGRESSIONS,
      ...V6862_REGRESSIONS,
      ...V6863_REGRESSIONS,
      ...V6864_REGRESSIONS,
      ...V6865_REGRESSIONS,
      ...V6866_REGRESSIONS,
    ].filter(f => !isRetiredTest(f)),
  },
  {
    version: '6.8.6.5',
    note: 'Knowing II: Integrity and the Shelf (development build on the merged v6.8.6.4 baseline; not released, not qualified). Every kept permanent suite blocks; held tests are reported, not blocking.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: [
      ...V6861_REGRESSIONS,
      ...V6862_REGRESSIONS,
      ...V6863_REGRESSIONS,
      ...V6864_REGRESSIONS,
      ...V6865_REGRESSIONS,
      ...V6866_REGRESSIONS,
    ].filter(f => !isRetiredTest(f)),
  },
  {
    version: '6.8.6.4',
    note: 'Foundations (development build on the owner-accepted v6.8.6.3 baseline with exceptions). Probe kit and exact-SHA receipts; owner-approved test disposition: 13 paperwork/retired tests deleted, 12 rewritten, 2 held; tiers always-on / change-impact / milestone. Release-blocking = every kept or rewritten file in the permanent suites; held files are reported but do not block while held; retired files are gone.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: [
      ...V6861_REGRESSIONS,
      ...V6862_REGRESSIONS,
      ...V6863_REGRESSIONS,
      ...V6864_REGRESSIONS,
    ].filter(f => !isRetiredTest(f)),
  },
  {
    version: '6.8.6.3',
    note: 'Reach: Hardening, Latency & Voice (staged development build on the owner-accepted v6.8.6.2 baseline with exceptions). Stage 1: dispatcher queueing, durable activity recording, fail-closed cloud settings and Zero-egress mode, Qwen cancellation hardening, the configure effect class, TAI voice warm start and speed, everyday latency, standing read consents, host-first reads and the reply date guard. Remote access, navigation, iPhone presence and triggers follow in later stages. All permanent suites remain blocking; the focused v6.8.6.3 files are listed below as they are added.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: [
      ...V6861_REGRESSIONS,
      ...V6862_REGRESSIONS,
      ...V6863_REGRESSIONS,
    ],
  },
  {
    version: '6.8.6.2',
    note: 'Capability Contract, Verification, Activity Ledger & Batch Model Integration (development build on the owner-accepted v6.8.6.1 baseline with exceptions). Every TAI capability under one contract and one governed dispatcher; shortcut tool cards; read-only Apple-model tool calling; post-reply verification with verified-outcome memory; the TAI Activity Ledger; the persona truth fix; New Models batch integration. All permanent suites remain blocking; the focused v6.8.6.2 files are listed below as they are added.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: [
      ...V6861_REGRESSIONS,
      ...V6862_REGRESSIONS,
    ],
  },
  {
    version: '6.8.6.1',
    note: 'Scribe Mode, Minutes Delivery & TAI Voice Pilot. LocAI Voice scribe mode (listen-only capture, spoken start/stop/cancel/status), TAI\'s own transcript storage with retention, rolling notes and grounded final minutes (Apple on-device, local Qwen, optional Apple Cloud polish), delivery to a Project, Apple Notes and Markdown, a local Qwen3-TTS sibling worker with a voice studio, generated-speech playback with Apple fallback, and the engine selector. All permanent suites remain blocking; the focused v6.8.6.1 files are listed below.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: [...V6861_REGRESSIONS],
  },
  {
    version: '6.8.6',
    note: 'Apple Cloud, Shortcuts & Senses Parity. TAI reaches Apple Private Cloud Compute and ChatGPT through the owner\'s Shortcuts (LocAI Senses runner), escalates on request with a deliberating state and a spoken bridge line, runs the owner\'s approved shortcuts, offers a microphone picker with an echo-cancellation test, adds Desk View and iPhone Mirroring as look sources, and is ready for macOS 27. Owner-Mac smoke (Gate S, three rounds) committed under docs/build-contract/v6.8.6/smoke; iPhone Mirroring capture and the iPhone-microphone conversation fixes from round 3 are owner-Mac VERIFY. All 17 permanent suites block. Grid and independent qualification NOT RUN; no release designation.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: [
      'tests/live-session/v686-shortcuts.ts',
      'tests/live-session/v686-shortcuts-boundary.ts',
      'tests/live-session/v686-cloud-lanes.ts',
      'tests/mounted-ui/v686-deliberating.tsx',
      'tests/live-session/v686-owner-shortcuts.ts',
      'tests/live-session/v686-mic.ts',
      'tests/live-session/v686-iphone-senses.ts',
      'tests/live-session/v686-macos27-readiness.ts',
      'tests/live-session/v686-closeout.ts',
    ],
  },
  {
    version: '6.8.5.4',
    note: 'Refinement Pass development candidate. Bounded wake continuation, stage-aligned 15-second header, composer Stop and route discovery, compact linked-ticket context, bounded lint repair. Hub populated-profile RCA deferred pending owner evidence. All 17 suites remain blocking. Grid and independent qualification NOT RUN; no release designation.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: [
      'tests/live-session/v6854-ambient-continuation.ts',
      'tests/mounted-ui/v6854-test-lab-header.tsx',
      'tests/mounted-ui/v6854-composer-safety.tsx',
      'tests/mounted-ui/v6854-ticket-context.tsx',
      'tests/storage-integrity/v6854-sanitizers.ts',
      'tests/model-discovery/research-target-turns.tsx',
      'tests/model-discovery/research-target-hub.tsx',
      'tests/model-discovery/research-findings.tsx',
      'tests/mounted-ui/v6854-composer-status.tsx',
      'tests/mounted-ui/v6854-lint-preservation.tsx',
    ],
  },
  {
    version:'6.8.5.3',
    note:'The First Walk engineering candidate. Persistent Mini TAI, shared conversation/composer, governed local conversational vision and evidence, communication profiles, Hex Tunnel, and visual/stability refinements. All 17 permanent suites block. Owner smoke evidence is limited to the recorded screen-geometry, camera/ambient visual, and composer-navigation outcomes; native speech-turn reliability and other owner-Mac/provider-live acceptance remain pending. #71 cleanup is deferred. Not released.',
    releaseBlocking:PERMANENT_SUITES.map(s=>s.id),
    newRegressions:[
      'tests/live-session/tai-look-intents.ts',
      'tests/live-session/tai-qwen-vision.ts',
      'tests/live-session/tai-voice-bargein.ts',
      'tests/live-session/v684-qwen-conversation.ts',
      'tests/live-session/v6853-direct-look.ts',
      'tests/live-session/v6853-look-choice-recovery.ts',
      'tests/live-session/v6853-personality.ts',
      'tests/live-session/v6853-reissue-truth.ts',
      'tests/live-session/v6853-screen-geometry.ts',
      'tests/live-session/v6853-speech-turn-integrity.ts',
      'tests/mounted-ui/tai-always-on-panel.tsx',
      'tests/mounted-ui/tai-companion.tsx',
      'tests/mounted-ui/tai-composer.tsx',
      'tests/mounted-ui/tai-model-cards.tsx',
      'tests/mounted-ui/tai-rail-legibility.tsx',
      'tests/mounted-ui/tai-tuning-workspace.tsx',
      'tests/mounted-ui/tai-vision-evidence.tsx',
      'tests/mounted-ui/tai-vision-turn-evidence.tsx',
      'tests/mounted-ui/tai-void-composer.tsx',
      'tests/mounted-ui/taui-stage.tsx',
      'tests/mounted-ui/v6835-horizon-lifecycle.tsx',
      'tests/mounted-ui/v6853-composer-action.tsx',
      'tests/mounted-ui/v6853-composer-fidelity.tsx',
      'tests/mounted-ui/v6853-d2-navigation.tsx',
      'tests/mounted-ui/v6853-dock-placement.tsx',
      'tests/mounted-ui/v6853-hex-tunnel.ts',
      'tests/mounted-ui/v6853-horizon-phase-continuity.ts',
      'tests/mounted-ui/v6853-horizon-reissue.ts',
      'tests/mounted-ui/v6853-tai-host-lifecycle.tsx',
    ],
  },
  {version:'6.8.5.2',note:'Owner-accepted with documented visual exceptions; independent qualification candidate. TAI conversational vision and turn-linked evidence, bounded local image retention, configurable Apple/Qwen intelligence settings, local interruption/yield, and the Full/Mini Void Composer. All 17 permanent suites block. No owner-Mac visual/GPU or provider-live acceptance is claimed; deferred native checks remain tracked.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/live-session/tai-apple-brain.ts','tests/live-session/tai-look-intents.ts','tests/live-session/tai-model-config-wire.ts','tests/live-session/tai-voice-yield.ts','tests/mounted-ui/tai-composer.tsx','tests/mounted-ui/tai-model-cards.tsx','tests/mounted-ui/tai-provider-lifecycle.tsx','tests/mounted-ui/tai-rail-legibility.tsx','tests/mounted-ui/tai-tuning-workspace.tsx','tests/mounted-ui/tai-vision-evidence.tsx','tests/mounted-ui/tai-vision-turn-evidence.tsx','tests/mounted-ui/tai-void-composer.tsx','tests/mounted-ui/taui-stage.tsx','tests/storage-integrity/tai-look-media.ts','tests/storage-integrity/tai-model-config.ts']},
  {version:'6.8.4.2',note:'Engineering candidate: persisted Ledger history, idempotent Hub projection, Financial Observatory, temporary left TAI controls, composer/retention refinement and contextual artifact actions. All permanent suites block; owner smoke and separate Luna qualification pending. Archive migration not authorized; financial authority unchanged.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/storage-integrity/v6842-r1-wallet-hydration.ts','tests/provider-wire/v6842-r1-creative-receipts.ts','tests/mounted-ui/v6842-r1-transaction-rows.tsx','tests/bench-integrity/v6842-r1-engineering-handoff.ts','tests/storage-integrity/v6842-ledger-history.ts', 'tests/hub-execution/v6842-cold-hydration.ts', 'tests/mounted-ui/v6842-financial-observatory.tsx', 'tests/mounted-ui/v684-tai-stage.tsx', 'tests/mounted-ui/tai-composer.tsx', 'tests/mounted-ui/hub-artifact-presentation.tsx', 'tests/bench-integrity/v6842-evidence-packaging.ts', 'tests/bench-integrity/v6842-engineering-handoff.ts']},
  {version:'6.8.4.1',note:'Bounded TAI stability/discovery/interruption, profile-isolated Gemini workflow, exact Paid Argon synchronous Interactions intake, and scoped Hub presentation. Engineering candidate only; owner Mac/provider acceptance and independent full qualification pending. Argon background long decode remains explicitly gated.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/bench-integrity/v684-engineering-handoff.ts','tests/mounted-ui/hub-artifact-presentation.tsx','tests/mounted-ui/tai-stabilization.tsx','tests/live-session/apple-interruption-boundary.ts','tests/mounted-ui/tai-provider-lifecycle.tsx','tests/provider-wire/gemini-argon-contract.ts','tests/pricing/gemini-argon.ts','tests/surface-parity/gemini-argon-surfaces.tsx','tests/live-session/v6841-r3-gemini-start-freeze.ts','tests/mounted-ui/v6841-r3-gemini-rail.tsx']},
  {version:'6.8.4',note:'TAI Qwen/MLX-VLM local intelligence, canonical Governor integration, Gemini Live profile-isolated sessions and stage history. Gate B core is owner accepted; Gate D checkpoint continues E/F per the owner supplement; implementation/targeted receipts do not imply full qualification or owner hardware/provider-live acceptance.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/live-session/v684-qwen-runtime.ts','tests/live-session/v684-qwen-conversation.ts','tests/live-session/v684-qwen-governor-tools.ts','tests/live-session/v684-gemini-live.ts','tests/mounted-ui/v684-live-accounts.tsx','tests/live-session/v684-local-text.ts','tests/storage-integrity/v684-tai-transcripts.ts','tests/mounted-ui/v684-tai-stage.tsx','tests/bench-integrity/v684-engineering-handoff.ts']},
  {version:'6.8.3.5',note:'Test Lab TAI local image-drop through the shared radial/unsent handlers and isolated Event Horizon. Full qualification and owner visual/Mac GPU acceptance pending; no RELEASE claim.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/mounted-ui/v6835-tai-image-drop.tsx','tests/mounted-ui/v6835-horizon-lifecycle.tsx','tests/mounted-ui/v6835-r11-presentation.tsx','tests/mounted-ui/app-root.tsx']},
  {version:'6.8.3.4',note:'Bounded exact Haiku 5.5/basic Imagine Video Lite intake, local Test Lab TAI behavior and capture/playback truth, production Gallery radial drafts and preserved management, exclusive Hub task/artifact inspectors. All permanent suites block. Deterministic gates separate from pending owner Mac/provider-live acceptance; no RELEASE claim.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/pricing/v6834-model-intake.ts','tests/provider-wire/v6834-haiku55.ts','tests/provider-wire/v6834-lite-basic.ts','tests/surface-parity/v6834-model-intake.tsx','tests/live-session/v6834-behavior-runtime.tsx','tests/mounted-ui/v6834-gallery-production.tsx','tests/mounted-ui/v6834-inspector-ownership.tsx','tests/mounted-ui/conversation-navigation.tsx']},
  {version:'6.8.3.3',note:'GitHub-native debt closure: Hub height/toolbar/status/pinned-rail fixes, named owner-exception guards with a read-only diagnostic, TAI Grok rail and bloom legibility, Laya/Llama retired from active use with history intact, Gallery entry radial PREVIEW (not promoted). All permanent suites block; owner visual, owner-live (retained Tesseract) and Gallery promotion remain pending.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/artifact-contracts/owner-exception-eligibility.tsx','tests/mounted-ui/hub-toolbar-consolidation.tsx','tests/mounted-ui/tai-rail-legibility.tsx','tests/live-session/local-model-retirement.tsx','tests/mounted-ui/gallery-radial-preview.tsx']},
  {version:'6.8.3.2',note:'Efficiency/economics and evidence/TAI continuation. All permanent suites block; asynchronous Batch and savings are not promoted as user-facing claims. Browser geometry, provider-live and owner acceptance remain pending.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/artifact-runtime/acceptance-condition-wait.ts','tests/bench-integrity/qualification-efficiency.ts','tests/mounted-ui/batch-offer.tsx','tests/mounted-ui/economics-readouts.tsx','tests/mounted-ui/hub-batch-work.tsx','tests/mounted-ui/taui-stage.tsx','tests/provider-wire/anthropic-cache-wire.ts','tests/provider-wire/batch-lifecycle.ts','tests/provider-wire/economics-optimization-off.ts','tests/surface-parity/gemini-search-widget.tsx','tests/surface-parity/provider-evidence-v6832.tsx']},
  {version:'6.8.3.1',note:'Stabilization, lifecycle closure & UI debt: TAI stage as a Test Lab home-screen prototype, launcher stream lifecycle, Laya result truth, Hub inspector/popover, Gemini evidence inside turns (Compare deferred by owner). All permanent suites block; owner live/visual gates separate.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/mounted-ui/taui-stage.tsx','tests/live-session/launcher-resilience.ts','tests/live-session/grok-broker-taxonomy.ts','tests/live-session/laya-result-truth.tsx','tests/hub-execution/gate-b-lifecycle.tsx','tests/surface-parity/gemini-evidence-in-turn.tsx','tests/artifact-contracts/verification-evidence-compat.tsx']},
  {version:'6.8.3',note:'TAI Intelligence, Live Voice, Companion & Radial qualification: versioned TAI session contract, local Laya Governor audition, Apple/xAI voice adapters, Composer inside TAI, responsive radial. All 17 permanent suites block (new: live-session). Owner live/visual gates separate; paid Luna/Grok only with owner authorization.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/live-session/session-contract.ts','tests/live-session/laya-governor.ts','tests/live-session/apple-bridge.ts','tests/live-session/xai-realtime.ts','tests/mounted-ui/tai-composer.tsx','tests/mounted-ui/radial-wheel.tsx','tests/mounted-ui/radial-slot-closure.tsx','tests/mounted-ui/tai-companion.tsx','tests/mounted-ui/test-lab.tsx','tests/storage-integrity/governor-evidence-integrity.tsx']},
  {version:'6.8.2.3',note:'Verification truth, owner exceptions, interaction closure, Test Lab Radial and visible qualification drafts. Owner live/visual acceptance remains separate.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/mounted-ui/radial-slot-closure.tsx','tests/model-discovery/qualification-drafts.tsx','tests/mounted-ui/app-root.tsx','tests/hub-execution/typed-estimates.tsx','tests/mounted-ui/roundtable-presentation-scope.tsx','tests/mounted-ui/stabilization-controls.tsx','tests/artifact-contracts/owner-verification-exceptions.ts','tests/artifact-contracts/verification-truth.ts','tests/artifact-contracts/stabilization-baseline.ts']},
  {version:'6.8.2.2',note:'Explicit Advisory/Hard Stop spending posture, independent Roundtable seats, Kimi per-hop usage and chronological tool evidence. Fresh permanent grid required; original owner gates and unidentified live billing hop remain BLOCKED.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/mounted-ui/v6822-roundtable-continuity.tsx','tests/provider-wire/v6822-spend-posture.ts','tests/mounted-ui/v6822-spend-controls.tsx']},
  {version:'6.8.2',note:'32 verbatim owner plan claims; Lab interaction, canonical shell/pricing, TAI liveness and honest Hosted Shell qualification. All permanent suites block; owner visual/live pending.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/mounted-ui/tai-companion.tsx','tests/mounted-ui/app-root.tsx','tests/mounted-ui/decision-lab.tsx','tests/mounted-ui/test-lab.tsx','tests/provider-wire/v682-pricing-economics.tsx','tests/hub-execution/hosted-shell-export.tsx','tests/hub-execution/owner-revision-reconciliation.tsx','tests/bench-integrity/v681-claim-traceability.ts']},
  {version:'6.8.2.1',note:'34 verbatim owner plan claims (31 implemented, 1 partial, 2 owner-pending — disposition BLOCKED). Same-version Moonshot standalone Search Basic/Pro/Fetch through canonical registries and broker; deterministic qualification, owner live smoke pending. Surgical guided Draft, native execution provenance, contained npm build, immutable delivery and authority/lifecycle gaps. Shipped passing evidence carried; targeted corrective checks only. All permanent suites block; owner smokes pending.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/provider-wire/moonshot-standalone-tools.ts','tests/surface-parity/moonshot-surface-integration.tsx','tests/mounted-ui/v6821-roundtable-kimi-web.tsx','tests/mounted-ui/v6821-roundtable-conversation.tsx','tests/artifact-contracts/v6821-canary-closeout.ts','tests/provider-wire/v6821-canary-lifecycle.tsx','tests/provider-wire/v6821-full-send.tsx','tests/provider-wire/v6821-workflow-rehearsals.ts','tests/mounted-ui/v6821-spending-posture.tsx','tests/bench-integrity/v6821-claim-traceability.ts','tests/mounted-ui/v6821-guided-draft.tsx','tests/mounted-ui/v6821-preview-quality.tsx','tests/provider-wire/v6821-execution-provenance.ts','tests/provider-wire/v6821-authority-lifecycle.tsx','tests/hub-execution/v6821-contained-large-build.ts','tests/hub-execution/v6821-contained-profile.ts']},
  {version:'6.8.1',note:'Frozen 23-claim owner-plan projection; evidence integrity/provenance, owner Lab UX, Test Plans/radial, isolated TAI, guide/shells. Owner visual/live pending.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/storage-integrity/governor-evidence-integrity.tsx','tests/bench-integrity/v681-claim-traceability.ts','tests/mounted-ui/decision-lab.tsx','tests/mounted-ui/test-lab.tsx','tests/mounted-ui/about-locai.tsx','tests/mounted-ui/tai-companion.tsx','tests/mounted-ui/app-root.tsx']},
  {version:'6.8.0',note:'Frozen Hub protocol repair; audition-only Governor/Decision Lab; Test Lab draft navigation; About/local policy/safe retirement. Owner visual/live pending.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/hub-execution/structured-protocol-boundary.tsx','tests/provider-wire/governor-decisions.ts','tests/storage-integrity/governor-evidence.ts','tests/mounted-ui/decision-lab.tsx','tests/mounted-ui/test-lab.tsx','tests/mounted-ui/about-locai.tsx']},
  {
    version: '6.6.6.6',
    note: 'First release on permanent suites. Every suite blocks; v6.6.6.4/.5 contracts are retained inside their families, not re-run as version piles.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: [
      'tests/bench-integrity/permanent-suites.ts',
      'tests/bench-integrity/full-release-execution.ts',
      'tests/benchmark-canaries/website.tsx',
      'tests/benchmark-canaries/behold-svg.ts',
      'tests/artifact-contracts/causal-repair.ts',
      'tests/benchmark-canaries/tablature.ts',
      'tests/provider-wire/xai-discovery-auth.ts',
      'tests/model-discovery/lifecycle-registry.tsx',
      'tests/mounted-ui/app-root.tsx',
      'tests/provider-wire/opus-fast-mode.ts',
      'tests/pricing/frontier-pricing.ts',
      'tests/surface-parity/exact-contract-parity.ts',
      'tests/pricing/gemini-pricing.tsx',
      'tests/ui-honesty/lifecycle-actions.tsx',
      'tests/work-queue/actions-and-resolution.tsx',
      'tests/recovery-review/discard-draft.tsx',
      'tests/planner-routing/decisioning-provenance.tsx',
      'tests/recovery-review/creative-closing-review.ts',
      'tests/ui-honesty/mission-surfaces.tsx',
      'tests/mounted-ui/ledger-visuals.tsx',
      'tests/artifact-runtime/capability-substrate.ts',
    ],
  },
  {
    version: '6.6.6.7',
    note: 'Owner-smoke corrective build from v6.6.6.6. All 16 permanent suites block; no paid provider calls.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: [
      'tests/planner-routing/native-json-and-recovery.ts',
      'tests/provider-wire/deepseek-control-normalization.ts',
      'tests/work-queue/owner-smoke-ticket.tsx',
      'tests/recovery-review/return-to-plan-owner.ts',
      'tests/model-discovery/supported-catalog-reconciliation.ts',
      'tests/provider-wire/gemini-planning-json.ts',
      'tests/mounted-ui/ledger-visuals.tsx',
      'tests/pricing/published-exact-667.ts',
      'tests/mounted-ui/roundtable-notes.tsx',
      'tests/mounted-ui/code-setup.tsx',
      'tests/bench-integrity/permanent-suites.ts',
    ],
  },  {
    version: '6.6.6.8',
    note: 'Pricing truth, Release Bench UX, cohesion polish and Artifact Runtime II (+ corrective addendum 1). Every permanent suite blocks.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: [
      'tests/ui-honesty/layer-contract.ts',
      'tests/mounted-ui/cohesion-polish.tsx',
      'tests/provider-wire/gemini-estimate-budget.ts',
      'tests/pricing/canonical-registry.ts',
      'tests/hub-execution/typed-estimates.tsx',
      'tests/bench-integrity/build-contract.ts',
      'tests/ui-honesty/test-bench-ux.tsx',
      'tests/artifact-runtime/runtime-ii-host.ts',
      'tests/benchmark-canaries/chess-vs-grok.ts',
      'tests/artifact-runtime/runtime-ii-live-wiring.tsx',
    ],
  },  {
    version: '6.6.6.9',
    note: 'De-benchmarked Hub, Repository Intelligence, Self-Heal/Self-Build handoffs, memory provenance. Every permanent suite blocks.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: [
      'tests/planner-routing/benchmark-isolation.ts',
      'tests/ui-honesty/test-bench-lifecycle.tsx',
      'tests/ui-honesty/new-models-containment.ts',
      'tests/storage-integrity/repository-intelligence.ts',
      'tests/surface-parity/locai-source-surfaces.tsx',
      'tests/storage-integrity/memory-provenance.ts',
      'tests/work-queue/surface-handoffs.ts',
      'tests/bench-integrity/self-build-manifest.tsx',
      'tests/artifact-runtime/runtime-ii-reissue.ts',
      'tests/mounted-ui/draft-header-pill.tsx',
      'tests/surface-parity/roundtable-stances.ts',
      'tests/bench-integrity/reissue-flow.ts',
      'tests/benchmark-canaries/chess-owner-path.ts',
      'tests/recovery-review/owner-decision.tsx',
      'tests/bench-integrity/candidate-download.tsx',
      'tests/hub-execution/job-level-live.tsx',
      'tests/provider-wire/openai-settlement.ts',
      'tests/artifact-runtime/viewer-stage.tsx',
    ],
  },  {
    version: '6.7.0',
    note: 'Gemini Interactions transport authority, Gemini 3.8 / Omni 1.1 / Veo refresh, frontier-model discovery lifecycle + Claude Sonnet 5.5 exact contract, and Self-Build verification/repair evidence closure. Every permanent suite blocks; no paid provider calls.',
    releaseBlocking: PERMANENT_SUITES.map(s => s.id),
    newRegressions: [
      'tests/provider-wire/gemini-transport-resolver.ts',
      'tests/provider-wire/gemini-interactions-engine.ts',
      'tests/exact-models/gemini-capability-authority.tsx',
      'tests/surface-parity/gemini-defaults.ts',
      'tests/surface-parity/gemini-surfaces-transport.ts',
      'tests/exact-models/gemini-profile-authority.ts',
      'tests/surface-parity/gemini-surfaces-projects-ledger.tsx',
      'tests/surface-parity/gemini-search-widget.tsx',
      'tests/surface-parity/gemini-turn-identity.ts',
      'tests/surface-parity/gemini-creative.tsx',
      'tests/surface-parity/gemini-image-ui.tsx',
      'tests/exact-models/sonnet-5-5-contract.ts',
      'tests/model-discovery/v67-discovery-truth.tsx',
      'tests/benchmark-canaries/runtime-verifier-truth.tsx',
      'tests/surface-parity/gemini-plan-closure.ts',
      'tests/bench-integrity/plan-intent.ts',
      'tests/bench-integrity/package-hygiene.ts',
      'tests/surface-parity/gemini-creative-closure.tsx',
      'tests/surface-parity/gemini-projects-roundtable-integration.ts',
    ],
  },
  { version: '6.7.1', note: 'Billing/cache and ceiling integrity, GPT-6.1 Sol exact integration, Runtime-II verifier/review provenance, artifact package export and Interact coherence. No paid/browser smokes.', releaseBlocking: PERMANENT_SUITES.map(s => s.id), newRegressions: ['tests/provider-wire/openai-settlement.ts', 'tests/exact-models/frontier-contracts.ts', 'tests/benchmark-canaries/runtime-verifier-truth.tsx', 'tests/recovery-review/owner-decision.tsx', 'tests/surface-parity/gemini-image-ui.tsx', 'tests/mounted-ui/conversation-navigation.tsx', 'tests/artifact-runtime/package-export.ts', 'tests/surface-parity/control-coherence.tsx', 'tests/provider-wire/gemini-interactions-engine.ts', 'tests/artifact-runtime/website-preview.tsx'] },
  { version: '6.7.2', note: 'Shared provider execution, durable binary artifacts, exact service prices/tool wires, opt-in cost-aware recovery and corrective shared UI/cache closure. No paid or browser smokes.', releaseBlocking: PERMANENT_SUITES.map(s => s.id), newRegressions: ['tests/pricing/service-prices.ts', 'tests/provider-wire/billing-allowance.ts', 'tests/provider-wire/execution-environments.ts', 'tests/provider-wire/current-native-tools.ts', 'tests/provider-wire/kimi-native-search.ts', 'tests/provider-wire/cache-production-paths.ts', 'tests/artifact-contracts/execution-binary-roundtrip.ts', 'tests/recovery-review/cost-aware-failover.ts', 'tests/mounted-ui/conversation-navigation.tsx', 'tests/surface-parity/control-coherence.tsx'] },
  { version: '6.7.3', note: 'Enforceable execution bounds, partial cost truth, checkpoint replacement wallet, iterative source authority and Roundtable/shared UI closure. No paid/browser smokes.', releaseBlocking: PERMANENT_SUITES.map(s=>s.id), newRegressions: ['tests/provider-wire/execution-cost-composition.ts','tests/recovery-review/cost-aware-failover.ts','tests/surface-parity/source-iterative-authority.tsx','tests/surface-parity/control-coherence.tsx','tests/mounted-ui/app-root.tsx','tests/mounted-ui/conversation-navigation.tsx','tests/mounted-ui/provider-store-popover.tsx','tests/mounted-ui/ledger-visuals.tsx'] },

  { version: '6.7.4', note: 'Frozen owner cost/execution/source/Hub/navigation closure; all permanent suites block. No paid/browser smokes.', releaseBlocking: PERMANENT_SUITES.map(s=>s.id), newRegressions: ['tests/provider-wire/canonical-cost-authority.ts','tests/provider-wire/execution-delivery.ts','tests/storage-integrity/source-production-contract.ts','tests/planner-routing/corrective-lifecycle.ts','tests/mounted-ui/workspace-recovery.tsx','tests/mounted-ui/app-root.tsx','tests/bench-integrity/owner-plan-authority.ts'] },
  {version:'6.7.5',note:'Frozen owner navigation and Hub spend authority corrective closure. All 16 permanent suites block; no paid/browser calls.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/mounted-ui/conversation-navigation.tsx','tests/mounted-ui/workspace-recovery.tsx','tests/provider-wire/hub-spend-authority.tsx','tests/provider-wire/canonical-cost-authority.ts','tests/surface-parity/source-iterative-authority.tsx']},
  {version:'6.7.6',note:'Frozen owner execution spend/resilience/UI/balance closure; all 16 permanent suites; no paid/browser smoke.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/provider-wire/execution-environments.ts','tests/recovery-review/cost-aware-failover.ts','tests/planner-routing/tool-recommendations.ts','tests/mounted-ui/mission-control-composition.tsx','tests/mounted-ui/workspace-recovery.tsx','tests/artifact-runtime/website-preview.tsx','tests/provider-wire/account-balances.tsx']},
  {version:'6.7.7',note:'Frozen owner autonomy/provider/Accounts corrective closure; all 16 permanent suites; owner visual/live promotion pending.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/provider-wire/execution-environments.ts','tests/recovery-review/cost-aware-failover.ts','tests/mounted-ui/mission-control-composition.tsx','tests/mounted-ui/workspace-recovery.tsx','tests/mounted-ui/app-root.tsx','tests/provider-wire/account-balances.tsx','tests/pricing/canonical-registry.ts','tests/bench-integrity/owner-plan-authority.ts']},
  {version:'6.7.8',note:'Frozen Hub/Alibaba closure plus surgical financial-truth, executor economics, Account glass, management and capability corrections; same 16 permanent suites; no paid/browser calls.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/provider-wire/hub-spend-truth.tsx','tests/hub-execution/composed-recovery.tsx','tests/provider-wire/execution-recovery.tsx','tests/provider-wire/alibaba-request-contracts.tsx','tests/recovery-review/execution-seats.ts','tests/recovery-review/cost-aware-failover.ts','tests/provider-wire/execution-environments.ts','tests/mounted-ui/mission-control-composition.tsx','tests/mounted-ui/workspace-recovery.tsx','tests/mounted-ui/app-root.tsx','tests/provider-wire/account-balances.tsx','tests/storage-integrity/memory-provenance.ts','tests/pricing/canonical-registry.ts','tests/bench-integrity/owner-plan-authority.ts']},
  {version:'6.7.9',note:'Frozen Hub product-truth / Sterling closure; real native action and task wire proofs, Account/Alibaba/finance/Squad/3D production seams. All 16 permanent suites; owner live/browser smokes pending.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/ui-honesty/approval-resolvers.tsx','tests/mounted-ui/hub-product-truth.tsx','tests/mounted-ui/product-truth.tsx','tests/provider-wire/task-scoped-execution.tsx','tests/recovery-review/owner-decision.tsx','tests/bench-integrity/candidate-download.tsx','tests/bench-integrity/evidence-integrity.ts','tests/bench-integrity/owner-plan-authority.ts']},

  {version:'6.7.9.1',note:'Frozen Hub economic recovery / product polish corrective closure (59 claims): durable single economic authority, bounded persistent recovery, goal-derived blind acceptance, Runtime II network-edge typed faults, truncation never complete. All 16 permanent suites; owner A0 → A1 → Self-Build live smokes pending.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/provider-wire/runtime-ii-network-edge.tsx', 'tests/provider-wire/durable-hub-economics.ts', 'tests/provider-wire/interrupted-hub-economics.ts', 'tests/provider-wire/blind-acceptance-hub.ts', 'tests/provider-wire/contained-source-acceptance.ts', 'tests/provider-wire/managed-provisioning-recovery.ts', 'tests/provider-wire/hub-adapter-recovery.ts', 'tests/hub-execution/502-complete-job.tsx', 'tests/hub-execution/output-coverage.tsx', 'tests/hub-execution/recovery-bounds.ts', 'tests/hub-execution/durable-ownership.ts', 'tests/mounted-ui/dependency-readiness.tsx', 'tests/artifact-runtime/blind-acceptance.ts', 'tests/bench-integrity/amended-authoring-claims.ts']},
  {version:'6.7.9.2',note:'Hub owner revision reconciliation and provider-neutral conversational evidence; 21 new claims + all 60 accepted v6.7.9.1 invariants. All 16 permanent suites; owner live/visual smokes pending.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/hub-execution/owner-revision-reconciliation.tsx','tests/surface-parity/conversation-presentation-parity.tsx','tests/surface-parity/conversation-workspace-lifecycle.tsx','tests/mounted-ui/workspace-recovery.tsx']},
  {version:'6.8.4.3',note:'Engineering candidate: GitHub-native issues, remote-verified checkpoint publisher (owner live smoke pending), strict qualification hygiene and bounded debt/UX clearance. Owner smoke and separate independent qualification pending.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/work-queue/remote-lane.ts','tests/provider-wire/remote-lane-hosted.ts','tests/provider-wire/github-service.ts','tests/work-queue/github-mutations.ts','tests/work-queue/github-workqueue.tsx','tests/work-queue/github-publisher.ts','tests/bench-integrity/v6843-evidence-hygiene.ts','tests/planner-routing/v6843-interface-quality.ts']},
  {version:'6.8.5',note:'Engineering candidate: TAI native nervous system (signed native broker, Apple Intelligence brain/hybrid/Governor candidate, typed recorded decisions, telemetry and senses). Owner Mac loops, owner acceptance and separate independent qualification pending.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/work-queue/gate-d4-adversarial.ts','tests/live-session/tai-native-broker.ts','tests/live-session/tai-native-launcher.ts','tests/live-session/tai-native-build-stall.ts','tests/mounted-ui/tai-native-rail.tsx','tests/live-session/tai-ended-by.ts','tests/live-session/tai-persona-registry.tsx','tests/live-session/tai-apple-brain.ts','tests/live-session/tai-telemetry-router.tsx','tests/live-session/tai-acceptance-loop-b.ts','tests/live-session/tai-voice-bargein.ts','tests/live-session/tai-senses.ts','tests/mounted-ui/native-capabilities-lab.tsx','tests/storage-integrity/tai-memory-store.ts','tests/live-session/tai-memory.ts','tests/mounted-ui/tai-memory-panel.tsx','tests/live-session/tai-apple-governor.ts','tests/mounted-ui/governor-apple-preferences.tsx','tests/live-session/tai-ambient.ts','tests/mounted-ui/tai-always-on-panel.tsx','tests/mounted-ui/decision-lab-apple-candidate.tsx','tests/live-session/tai-perf.ts','tests/mounted-ui/tai-perf-panel.tsx','tests/live-session/tai-voice-tuning.ts','tests/mounted-ui/tai-tuning-workspace.tsx']},
  {version:'6.8.5.1',note:'Engineering candidate: owner-confirmed one-image Qwen vision (exact preview + SHA-256 binding, Vision Evidence, Event Horizon vision states), Spotlight as an app-directed conversation route, and product cleanup (export menu, Roundtable seat receipts and per-turn tool calls, TAI session evidence, rail rehome into TAI Tuning, Save appearance). Owner Mac smoke, owner acceptance and separate independent qualification pending; not released.',releaseBlocking:PERMANENT_SUITES.map(s=>s.id),newRegressions:['tests/live-session/tai-qwen-vision.ts','tests/mounted-ui/tai-vision-evidence.tsx','tests/live-session/tai-spotlight-conductor.ts','tests/mounted-ui/tai-retrieval-approvals.tsx','tests/mounted-ui/export-button-portal.tsx','tests/provider-wire/roundtable-seat-receipts.ts','tests/provider-wire/roundtable-tool-call-isolation.ts','tests/storage-integrity/tai-session-evidence.ts','tests/mounted-ui/tai-rail-rehome.tsx','tests/storage-integrity/tai-appearance-store.ts','tests/mounted-ui/tai-appearance-save.tsx']},
];

export function releaseManifest(version: string): ReleaseManifest | undefined {
  return RELEASE_MANIFESTS.find(m => m.version === version);
}

/** Problems with a manifest against the suites on disk (paths are `tests/...`). */
export function releaseManifestProblems(m: ReleaseManifest, testFiles: string[]): string[] {
  const problems: string[] = [];
  const onDisk = new Set(testFiles.map(f => f.replace(/\\/g, '/')));
  for (const id of m.releaseBlocking) if (!permanentSuite(id)) problems.push(`release-blocking suite "${id}" is not a permanent suite`);
  for (const r of m.newRegressions) {
    if (!onDisk.has(r)) { if (!isRetiredTest(r)) problems.push(`new regression ${r} does not exist`); }
    else if (!suiteForTestPath(r)) problems.push(`new regression ${r} is not inside a permanent suite folder`);
  }
  for (const r of RETIRED_TESTS) if (onDisk.has(r.file)) problems.push(`retired test ${r.file} is still in the tree`);
  /* Scoped to EXECUTABLE test locations only: an archived pile under
     docs/archive/tests, or a fixture folder that happens to be version-named,
     is not something the runner executes and is not a version pile. */
  for (const f of onDisk) {
    if (!isExecutableTestPath(f)) continue;
    const top = f.split('/')[1] ?? '';
    if (VERSION_PILE_DIR.test(top)) problems.push(`${f} lives in a version-named pile; move it into its permanent suite`);
  }
  return problems;
}
