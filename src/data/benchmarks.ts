// ── data/benchmarks.ts (v6.6.6.6 Gate C/M3) — ONE BENCHMARK AUTHORITY ────────
//
// A Benchmark is a first-class kind of Hub job: a fixed, repeatable task whose
// outcome says something about LocAI (plumbing) and, when run live, about the
// models (intelligence). Until v6.6.6.5 the "benchmark" facts lived in three
// places — a preset's goal text, a `presetName === '…'` branch in hub.ts that
// attached producer checks, and ad-hoc fixture tests — and drifted.
//
// This file is the ONE definition — CANONICAL, not a metadata mirror. It owns
// each benchmark's launch content (goal, crew, settings), its producer checks
// and its verifier contract. `hub.ts` GENERATES the benchmark Hub presets from
// here and attaches producer checks from here; the Test Bench canary suite
// drives the same definitions through the production engine. There is no
// second copy of any of it anywhere else.
//
// `planned` benchmarks are declared (label + contract) but NOT RUNNABLE: they
// generate no preset, and `runnableBenchmark` refuses them.
//
// A `$0` canary tests LocAI's plumbing with a deterministic fixture worker — the
// same seat a local model once occupied. It never claims to measure model intelligence; `liveIntelligenceRequired`
// marks which benchmarks need a live owner canary for that.

import type { TaskCheck } from '../utils/hub';

import type { JobSettings } from '../utils/hub';
import { manifestCapabilityReport } from '../utils/artifactCapabilities';
import type { ReviewPolicy } from '../utils/hubLifecycle';

export type BenchmarkCrewSelection = 'hard-seeded' | 'owner-selected' | 'decisioning-generated';
export type BenchmarkFileShape = 'svg-seven-beat' | 'interactive-web' | 'tablature' | 'text';

export interface BenchmarkDefinition {
  id: string;
  /** Owner-facing name. Always rendered with the `Benchmark` label. */
  label: string;
  /** `planned` benchmarks are declared so the label and contract exist; never runnable. */
  status: 'active' | 'planned';
  /**
   * The Hub launch content. `hub.ts` builds the built-in preset FROM this; the
   * preset has no fields of its own. Absent = launched as an owner-composed job
   * (Tablature needs the owner's audio clip), or not runnable (planned).
   */
  launch?: {
    presetId: string;
    presetName: string;
    hint: string;
    goal: string;
    /** Role preset names, in lane order. */
    crew: string[];
    settings: Partial<JobSettings>;
    reviewPolicy: ReviewPolicy;
  };
  /** Capabilities the crew must have (checked by the planner's capability gate). */
  requiredCapabilities: string[];
  /** Expected task topology, in plain terms plus a minimum task count. */
  topology: { minTasks: number; shape: string };
  /** Files/artifact shape the job must produce. */
  files: Array<{ path: string; shape: BenchmarkFileShape }>;
  /** Artifact Runtime state/revision expectations (Gate M3). */
  runtime?: { capabilities: string[]; statePersists: boolean; revisionIsolation: boolean;
    /** v6.6.6.9 reissue A1 — the benchmark-OWNED canonical locai.runtime.json (the producer writes exactly this). */
    manifest?: Record<string, unknown> };
  /** Deterministic producer checks attached to the task that writes the deliverable. */
  producer?: { match: RegExp; checks: TaskCheck[] };
  /** Verification rules in words (the checks above are the machine form). */
  verification: string[];
  /** True when only a live provider run can say anything about model quality. */
  liveIntelligenceRequired: boolean;
  /** The `$0` Bench canary that exercises this benchmark's plumbing. */
  canary?: { id: string; covers: string };
  /** Gate J — how the benchmark's initial crew is chosen. */
  crewSelection: BenchmarkCrewSelection;
}

export const BENCHMARKS: BenchmarkDefinition[] = [
  {
    id: 'behold-seven-beat', label: 'behold · seven-beat SVG', status: 'active',
    launch: {
      presetId: 'lowercase-behold', presetName: 'lowercase behold · seven-beat SVG',
      hint: 'Bounded multi-role artifact benchmark. Owner-run; provider calls are never automatic.',
      crew: ['Lead', 'Implementer', 'Reviewer', 'Scribe'],
      settings: { maxParallel: 2, jobCeilingUsd: 2, output: 'project', sourcePolicy: 'none' }, reviewPolicy: 'final-output',
      goal: 'Create a clear visual reference for a seven-beat meter grouped 2+2+3. Write SEVEN_BEAT.svg with exactly seven visibly marked beat elements carrying data-beat="1" through data-beat="7", visibly show the 2+2+3 grouping and accents, use no external assets, and include a short accessible explanation. The Builder creates it, the Reviewer checks the structure and visual brief, and the Scribe records the handback. Do not use external resources.',
    },
    requiredCapabilities: ['write-files'],
    topology: { minTasks: 2, shape: 'build SVG → review → scribe handback' },
    files: [{ path: 'SEVEN_BEAT.svg', shape: 'svg-seven-beat' }],
    producer: {
      match: /SEVEN_BEAT\.svg|seven.beat|svg/i,
      checks: [
        { kind: 'project-file', path: 'SEVEN_BEAT.svg' },
        { kind: 'project-file', path: 'SEVEN_BEAT.svg', regex: '<svg\\b' },
        { kind: 'project-file', path: 'SEVEN_BEAT.svg', notRegex: '(?:href|src)\\s*=\\s*["\'](?:https?:|//)' },
        { kind: 'project-file', path: 'SEVEN_BEAT.svg', countRegex: 'data-beat\\s*=', count: 7 },
      ],
    },
    verification: ['file exists', 'is SVG', 'no external resources', 'exactly seven data-beat markers'],
    liveIntelligenceRequired: true,
    canary: { id: 'benchmark-canaries/behold-svg', covers: 'producer checks attach, file lands, 7-beat verifier passes/fails honestly' },
    crewSelection: 'hard-seeded',
  },
  {
    id: 'odd-meter', label: 'Odd-time visualizer / metronome', status: 'active',
    launch: {
      presetId: 'odd-meter', presetName: 'Odd-time visualizer / metronome',
      hint: 'Interactive-web benchmark. Plan, build, check, repair, open inside LocAI.',
      crew: ['Lead', 'Implementer', 'V&V / QA'],
      settings: { maxParallel: 2, jobCeilingUsd: 2, output: 'project', sourcePolicy: 'none', maxRepairs: 2 }, reviewPolicy: 'final-output',
      goal: 'Build an interactive odd-time-signature visualizer/metronome as a self-contained web artifact. The user must be able to select meters such as 5/8, 7/8, 9/8 and 11/8; enter groupings such as 2+2+3; adjust tempo; start and stop playback; see the current beat and grouping boundaries; and hear an accent at the start of each group. Write index.html (and optional app.js / styles.css) in the Project. Do not use a framework, npm, ES module imports or external resources; load scripts with a classic <script src> at the end of <body>. Every element id the JavaScript looks up must exist in index.html. Declare the artifact entry as index.html.',
    },
    producer: {
      match: /index\.html|visuali[sz]er|metronome|build/i,
      /* v6.6.1 — benchmark markers (5/8 … 11/8, tempo, start, stop, group) are
         checked across the ASSEMBLED artifact, not pinned to index.html. */
      checks: [
        { kind: 'interactive-web', entry: 'index.html', benchmark: 'odd-meter' },
        { kind: 'project-file', path: 'index.html' },
      ],
    },
    requiredCapabilities: ['write-files'],
    topology: { minTasks: 1, shape: 'plan → build interactive web artifact → check → bounded repair' },
    files: [{ path: 'index.html', shape: 'interactive-web' }],
    runtime: { capabilities: [], statePersists: false, revisionIsolation: true },
    verification: ['interactive-web entry index.html', 'meter/tempo/start/stop/group markers across the assembled artifact'],
    liveIntelligenceRequired: true,
    crewSelection: 'hard-seeded',
  },
  {
    id: 'tiny-stateful-website', label: 'Tiny stateful website', status: 'active',
    launch: {
      presetId: 'runtime-ii-website', presetName: 'Tiny stateful website (Artifact Runtime II smoke)',
      hint: 'Hub builds a 3-file site → exact revision → Open preview in the sandbox → state persists per revision. $ cheap; no deployment.',
      crew: ['Lead', 'Implementer'],
      settings: { maxParallel: 1, jobCeilingUsd: 0.5, output: 'job', sourcePolicy: 'none', maxRepairs: 1 }, reviewPolicy: 'final-output',
      goal: 'Build a tiny self-contained website as an interactive web artifact in this job\'s workspace: index.html, styles.css and app.js (write each with write_file). Classic <script src="app.js"> at the end of <body>; <link rel="stylesheet" href="styles.css"> in <head>; no framework, no modules, no network, no external resources. The page has a counter with − and + buttons, a text note field, and a theme toggle. Persist ALL state ONLY through the LocAI host — never localStorage or cookies: on load await window.locai.state.read() (it resolves to the saved object or null) and after every change call window.locai.state.write(state). Also write locai.runtime.json EXACTLY as LocAI gives it in the task brief (it lists "state.read" and "state.write" under "capabilities"; without it the host refuses to save). Show a status line that says whether state was restored or this revision is starting clean. Mark the task that writes the finished site with verify {"kind":"interactive-web"}.',
    },
    requiredCapabilities: ['write-files'],
    topology: { minTasks: 1, shape: 'build 3-file site → exact revision → sandbox preview' },
    files: [{ path: 'index.html', shape: 'interactive-web' }, { path: 'styles.css', shape: 'text' }, { path: 'app.js', shape: 'text' }],
    /* v6.8.7.5 Gate 5 (C3) — the goal names the one current page API; the producer is handed this manifest as exact text. */
    runtime: { capabilities: ['state.read', 'state.write'], statePersists: true, revisionIsolation: true, manifest: { capabilities: ['state.read', 'state.write'] } },
    verification: ['interactive-web check passes on the job workspace', 'revision pinned', 'state persists per revision, clean on a new revision'],
    liveIntelligenceRequired: false,
    canary: { id: 'benchmark-canaries/website', covers: 'files, preview entry, state, revisions' },
    crewSelection: 'hard-seeded',
  },
  {
    id: 'tablature', label: 'Tablature (audio specialist)', status: 'active',
    /* v6.6.6.9 WS-A — a launch preset so the Tablature benchmark identity is
       HOST-OWNED (chosen by the owner), never inferred from goal text. */
    launch: {
      presetId: 'tablature', presetName: 'Tablature (audio specialist)',
      hint: 'Attach the guitar clip under Sources → Audio clip. The listener transcribes; a writer produces tablature.md; an optional proof-listen corrects the same file.',
      crew: ['Lead', 'Implementer'],
      settings: { maxParallel: 1, jobCeilingUsd: 1, output: 'job', sourcePolicy: 'none', maxRepairs: 2 }, reviewPolicy: 'final-output',
      goal: 'Transcribe the selected guitar clip into tablature.md: a listening task returns the transcription evidence (tuning, string/fret candidates, bars/phrases, rhythm, techniques, explicit uncertainty); a writer materializes tablature.md in standard six-string tab from exactly that evidence; optionally proof-listen and correct the same file.',
    },
    requiredCapabilities: ['audio-input', 'write-files'],
    topology: { minTasks: 3, shape: 'audio listen → writer materializes tablature.md → audio proof-listen → writer edits same file' },
    files: [{ path: 'tablature.md', shape: 'tablature' }],
    verification: ['audio evidence is substantive (Gate A2)', 'writer owns tablature.md', 'same-file lineage', 'causal repair routes upstream'],
    liveIntelligenceRequired: true,
    canary: { id: 'benchmark-canaries/tablature', covers: 'fixture transcript → writer → proof → correction contract' },
    crewSelection: 'owner-selected',
  },
  /* Declared so the label and the contract exist before the jobs do. */
  {
    id: 'real-website', label: 'Real Website', status: 'planned', requiredCapabilities: ['write-files'],
    topology: { minTasks: 3, shape: 'multi-page site with runtime state' }, files: [{ path: 'index.html', shape: 'interactive-web' }],
    runtime: { capabilities: ['state.read', 'state.write'], statePersists: true, revisionIsolation: true },
    verification: ['defined when the benchmark ships'], liveIntelligenceRequired: true, crewSelection: 'decisioning-generated',
  },
  {
    /* v6.6.6.8 AR2-08 — ACTIVE: the Runtime II proof benchmark. Two proofs:
       (1) the reference artifact (data/chessArtifact.ts) through the real bridge
       on the $0 stub host (benchmark-canaries/chess-vs-grok); (2) owner smoke:
       THIS preset → the Hub builds its own Chess artifact → saved Runtime II
       revision → one legal live Grok move through the host. Legality is judged
       by utils/chessValidator.ts, never by the artifact's own code. */
    id: 'chess-vs-grok', label: 'Chess vs Grok', status: 'active',
    launch: {
      presetId: 'chess-vs-grok', presetName: 'Chess vs Grok (Artifact Runtime II)',
      hint: 'The Hub builds a chess artifact that asks Grok for moves through the LocAI host (your permission, your ceiling). Building is cheap; each live move is one small Grok call.',
      crew: ['Lead', 'Implementer'],
      settings: { maxParallel: 1, jobCeilingUsd: 1, output: 'job', sourcePolicy: 'none', maxRepairs: 1 }, reviewPolicy: 'final-output',
      goal: 'Build "Chess vs Grok" as an interactive web artifact in this job\'s workspace: index.html, chess.js, styles.css and locai.runtime.json (write each with write_file). The owner plays White with from/to inputs and a Move button. After each legal owner move, ask Grok for Black\'s move with window.locai.invokeModel({ model: "grok-4.7", prompt, schema: { type: "object", required: ["from","to"], properties: { from:{type:"string",pattern:"^[a-h][1-8]$"}, to:{type:"string",pattern:"^[a-h][1-8]$"}, promotion:{type:["string","null"]} } }, maxOutputTokens: 120 }). Check the returned move is legal before applying it; an illegal move leaves the board unchanged and says so. Persist board, move history and whose turn with window.locai.state.read()/write(). locai.runtime.json must be EXACTLY the canonical Runtime-II manifest LocAI gives in the task brief (capability-keyed; never a "requests" array). Define window.locaiSelfTest that plays e2e4, asks for one move and returns { exercised: ["state.read","state.write","model.invoke"] }. No fetch, no keys, no external resources. Mark the producing task verify {"kind":"interactive-web"}.',
    },
    requiredCapabilities: ['write-files'],
    topology: { minTasks: 1, shape: 'build Runtime II artifact → saved revision → owner opens → host-mediated Grok move' },
    files: [{ path: 'index.html', shape: 'interactive-web' }, { path: 'locai.runtime.json', shape: 'text' }],
    runtime: { capabilities: ['state.read', 'state.write', 'model.invoke'], statePersists: true, revisionIsolation: true,
      manifest: { capabilities: ['state.read', 'state.write', 'model.invoke'], 'model.invoke': { models: ['grok-4.7'], maxCallsPerSession: 40, maxSpendUsd: 0.25, maxOutputTokens: 120, structuredOutput: true, purpose: "Ask Grok for Black's next move." } } },
    verification: ['runtime bridge exercised on the deterministic stub host', 'returned move judged by the independent LocAI oracle (utils/chessValidator.ts)', 'illegal move leaves the board unchanged', 'a new revision starts with a fresh game and no permissions'],
    liveIntelligenceRequired: true,
    canary: { id: 'benchmark-canaries/chess-vs-grok', covers: 'reference artifact → window.locai → host bridge → schema → independent legality → state → receipts' },
    crewSelection: 'hard-seeded',
  },
];

/**
 * v6.6.6.6 Gate M3 — a benchmark's declared artifact capabilities, classified
 * by the ONE registry. An ACTIVE benchmark may only require enabled ones; a
 * planned benchmark may name reserved future ones (Chess vs Grok → model.invoke),
 * which is exactly why it stays non-runnable. Unknown ids are always a problem.
 */
export function benchmarkCapabilityProblems(b: BenchmarkDefinition): string[] {
  const rep = manifestCapabilityReport(b.runtime?.capabilities);
  const out = rep.unknown.map(c => `${b.id}: "${c}" is not a LocAI artifact capability`);
  if (b.status === 'active') out.push(...rep['reserved-unimplemented'].map(c => `${b.id}: active benchmark requires reserved, unimplemented "${c}"`));
  return out;
}

export function benchmarkById(id: string | undefined): BenchmarkDefinition | undefined {
  return id ? BENCHMARKS.find(b => b.id === id) : undefined;
}
/** Only `active` benchmarks run. A planned id resolves to its definition but is refused here. */
export function isRunnableBenchmark(b: BenchmarkDefinition | undefined): b is BenchmarkDefinition {
  return !!b && b.status === 'active' && benchmarkCapabilityProblems(b).length === 0;
}
export function runnableBenchmark(id: string | undefined): BenchmarkDefinition | undefined {
  const b = benchmarkById(id);
  return isRunnableBenchmark(b) ? b : undefined;
}
/** Benchmarks the Hub offers as built-in presets: active AND launchable. */
export function launchableBenchmarks(): Array<BenchmarkDefinition & { launch: NonNullable<BenchmarkDefinition['launch']> }> {
  return BENCHMARKS.filter((b): b is BenchmarkDefinition & { launch: NonNullable<BenchmarkDefinition['launch']> } => isRunnableBenchmark(b) && !!b.launch);
}
/**
 * The benchmark a job runs. `benchmarkId` is stamped at creation; a job created
 * before v6.6.6.6 resolves by its preset name. Planned benchmarks never resolve.
 */
export function benchmarkForJob(job: { presetName?: string; benchmarkId?: string }): BenchmarkDefinition | undefined {
  return runnableBenchmark(job.benchmarkId)
    ?? launchableBenchmarks().find(b => !!job.presetName && b.launch.presetName === job.presetName);
}

/** Built-in presets removed from the Hub in v6.6.6.6 (user presets are never touched). */
export const RETIRED_BUILT_IN_PRESETS: Array<{ id: string; name: string; disposition: string }> = [
  { id: 'parity', name: 'Parity audit', disposition: 'Test Bench suite: Surface parity / capability matrix' },
  { id: 'honesty', name: 'Button honesty check', disposition: 'Test Bench suite: UI / Button Honesty' },
  { id: 'paths', name: 'Path check', disposition: 'Test Bench suite: Storage / path / persistence integrity' },
  { id: 'changelog', name: 'Changelog + digest', disposition: 'Removed' },
  { id: 'smoke-project', name: 'Smoke test — project files (cheap)', disposition: 'Removed (the $0 Bench canaries prove the loop)' },
];

/** v6.6.6.9 reissue A1/A2 — what the ACTIVE benchmark requires of a Runtime-II artifact (adapter-owned). */
export function benchmarkRuntimeRequirement(b: BenchmarkDefinition | undefined): { capabilities: Array<'state.read' | 'state.write' | 'model.invoke' | 'tool.invoke' | 'file.read'>; models?: string[]; manifest?: Record<string, unknown> } {
  const caps = (b?.runtime?.capabilities ?? []).filter((c): c is 'state.read' | 'state.write' | 'model.invoke' | 'tool.invoke' | 'file.read' => ['state.read', 'state.write', 'model.invoke', 'tool.invoke', 'file.read'].includes(c));
  const mi = (b?.runtime?.manifest?.['model.invoke'] as { models?: string[] } | undefined);
  return { capabilities: caps, models: mi?.models, manifest: b?.runtime?.manifest };
}
