// ── benchmarkAdapters.ts (v6.6.6.9 reissue B1) — THE BENCHMARK BOUNDARY ───────
//
// "Benchmarks exercise the Hub; they do not define the Hub." Generic Hub code
// knows NO benchmark by name. It asks the ACTIVE benchmark's adapter — found
// only through host-owned identity (job.benchmarkId / preset) — for:
//   planner guidance · task obligations (plan normalization) · producer rule /
//   producer vocabulary / producer checks · interactive-web verifier ·
//   specialist-evidence policy · repair wording · artifact title.
// Adapters live in ./benchmarkAdapters/*. Generic helpers are INJECTED so an
// adapter never imports the Hub at runtime (no cycles). This module is pure.
import type { HubJob, HubTask, TaskCheck } from './hub';
import type { ArtifactFile } from './artifactChecks';
import type { CheckResult } from './hub';

export interface AdapterHelpers {
  isAudioAnalysisTask(task: Pick<HubTask, 'title' | 'detail' | 'requiresAudio' | 'listenOnly'>): boolean;
  taskDisclaimsFileWrites(task: Pick<HubTask, 'title' | 'detail'>): boolean;
  listenerCanWrite(job: Pick<HubJob, 'roles'>, task: Pick<HubTask, 'roleId'>): boolean;
  outputAuthorityFor(job: HubJob): 'project' | 'job';
  alignChecksToOutputAuthority(job: HubJob, checks: TaskCheck[]): TaskCheck[];
}

export interface BenchmarkAdapter {
  id: string;
  /** Extra planner guidance for THIS benchmark (null → the generic rule applies). */
  plannerGuidance?(ctx: { listenerWrites: boolean }): string;
  /** Benchmark-owned task obligations, applied before approval. */
  normalizePlan?(job: HubJob, tasks: HubTask[], h: AdapterHelpers): { tasks: HubTask[]; warnings: string[] };
  /** 'deepest-writer' — exactly one producer: the deepest writable build task. */
  producerRule?: 'deepest-writer';
  /** Vocabulary that marks a build task as the producer (adapter-owned words). */
  producerMatch?: RegExp;
  /** Deterministic checks the producer carries. */
  producerChecks?(): TaskCheck[];
  /** Benchmark verifier for an interactive-web deliverable (runs only for THIS benchmark). */
  verifyInteractive?(files: ArtifactFile[]): CheckResult[];
  /** Listen-only audio tasks are judged by this benchmark's specialist evidence rules. */
  specialistEvidence?: boolean;
  /** Repair wording for a specialist-evidence task (null → generic wording). */
  repairDetail?(task: HubTask, failures: Array<{ detail?: string }>): string | null;
  artifactTitle?: string;
}

const registry = new Map<string, BenchmarkAdapter>();
export function registerBenchmarkAdapter(a: BenchmarkAdapter): void { registry.set(a.id, a); }
export function benchmarkAdapterById(id: string | undefined): BenchmarkAdapter | undefined { return id ? registry.get(id) : undefined; }
export function registeredBenchmarkAdapters(): string[] { return [...registry.keys()].sort(); }
