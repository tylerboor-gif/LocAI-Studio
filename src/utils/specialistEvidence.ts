// ── specialistEvidence.ts (v6.6.6.6 Gate A) — A REPLY IS NOT EVIDENCE ────────
//
// v6.6.6.5 Tablature smoke: the audio specialist returned a preamble ("I'll
// transcribe this passage…") with no musical content. The task SETTLED because
// the provider returned non-empty text; the writer then had nothing to write
// from, correctly refused to hallucinate, failed its shape check — and the Hub
// repaired the WRITER, repeatedly, instead of the empty upstream source.
//
// Two rules live here, both pure and deterministic:
//
//   A2 · Specialist acceptance. A listen-only audio specialist's reply must carry
//        at least one SUBSTANTIVE category (tuning, string/fret candidates,
//        note/chord candidates, phrase/measure mapping, rhythm/tempo/technique,
//        a proof-listen verdict) or an explicit bounded inability tied to the
//        clip. A generic preamble is not success.
//
//   A1 · Causal upstream. When a downstream task fails verification, inspect its
//        dependency results. A dependency that is empty or non-substantive
//        causally blocks success: repair THAT, and rerun only the downstream work
//        it invalidated — never retry the writer that lacked the evidence.

import type { HubJob, HubTask } from './hub';
import { benchmarkForJob } from '../data/benchmarks';
import { benchmarkAdapterById } from './benchmarkAdapters';

export type SpecialistCategory =
  | 'tuning' | 'string-fret' | 'note-chord' | 'phrase-measure' | 'rhythm-technique' | 'proof-verdict' | 'bounded-inability';

const CATEGORY_RULES: Array<[SpecialistCategory, RegExp]> = [
  ['tuning', /\b(?:standard tuning|drop[- ]?[a-g]\b|open [a-g] tuning|dadgad|e ?a ?d ?g ?b ?e\b|capo(?: on)? (?:fret )?\d+|half[- ]step down|tuned (?:down|to)\b)/i],
  ['string-fret', /(?:^|\n)\s*[eBGDAE]\s?\|[-\d hpbrx/\\~|().]{4,}|\b[eBGDAE]\d{1,2}\b|\bfrets? \d{1,2}\b|\b\d{1,2}(?:st|nd|rd|th) fret\b|\b(?:low|high) [eE] string\b|\bstring [1-6]\b/],
  ['note-chord', /\b[A-G](?:#|♯|b|♭)?[0-8]\b|\b[A-G](?:#|♯|b|♭)?(?:m|maj7?|min|dim|aug|sus[24]|7|add9|5)\b|\b[A-G](?:#|♯|b|♭)? (?:major|minor|power chord)\b/],
  ['phrase-measure', /\b(?:bar|measure|phrase)s? ?\d+\b|\bm\. ?\d+\b/i],
  ['rhythm-technique', /\b\d{2,3} ?bpm\b|\btempo\b|\b(?:eighth|quarter|sixteenth|half|whole|dotted)[- ]notes?\b|\btriplets?\b|\b(?:hammer[- ]ons?|pull[- ]offs?|slides?|bends?|vibrato|palm[- ]mut\w*|harmonics?|let ring|tremolo|syncopat\w+)\b|\b\d{1,2}\/\d{1,2} (?:time|meter)\b/i],
  ['proof-verdict', /\bno corrections? (?:needed|required)\b|\bCORRECTIONS?: *\S|\bmatches the clip (?:in|at|for) (?:bar|measure|phrase)/i],
  ['bounded-inability', /\b(?:cannot|can(?:'|’)t|could not|couldn(?:'|’)t|unable to|not able to)\b[^.\n]{0,80}\b(?:hear|identify|determine|distinguish|make out|transcribe|resolve|isolate)\b[^.\n]{0,120}\b(?:clip|passage|recording|selection|excerpt|audio|seconds?|bar|phrase)\b/i],
];

export interface SpecialistVerdict {
  substantive: boolean;
  categories: SpecialistCategory[];
  /** Plain-language reason, shown in the check result and the repair brief. */
  detail: string;
}

/** A2 — does this audio-specialist reply carry evidence, or only a preamble? */
export function audioSpecialistEvidence(text: string | undefined): SpecialistVerdict {
  const body = (text ?? '').trim();
  if (!body) return { substantive: false, categories: [], detail: 'The specialist returned no text.' };
  const categories = CATEGORY_RULES.filter(([, re]) => re.test(body)).map(([c]) => c);
  return categories.length
    ? { substantive: true, categories, detail: `Substantive specialist evidence: ${categories.join(', ')}.` }
    : { substantive: false, categories, detail: 'The specialist reply has no tuning, string/fret, note/chord, phrase/measure, rhythm/technique or proof evidence and no bounded inability tied to the clip — a preamble is not a result.' };
}

/** The tasks whose reply IS their deliverable: listen-only audio specialists. */
export function isSpecialistEvidenceTask(task: Pick<HubTask, 'requiresAudio' | 'listenOnly'>): boolean {
  return task.requiresAudio === true && task.listenOnly === true;
}

export interface CausalUpstream {
  taskId: string;
  title: string;
  detail: string;
}

/**
 * A1 — the dependency that causally blocks a failed downstream task, if any.
 * `lineageRoot` maps a repair helper to its root so a dependency is judged by
 * its settled lineage result. Returns null when every dependency delivered
 * substantive input — then the failure really is the downstream task's own.
 */
export function causalUpstreamFor(job: Pick<HubJob, 'tasks'> & { benchmarkId?: string; presetName?: string }, failedTaskId: string): CausalUpstream | null {
  /* v6.6.6.9 WS-A — the guitar-evidence judgment is the Tablature benchmark's;
     generic jobs only treat an EMPTY dependency as causally blocking. */
  const tablature = !!benchmarkAdapterById(benchmarkForJob(job)?.id)?.specialistEvidence;
  const failed = job.tasks.find(t => t.id === failedTaskId);
  if (!failed) return null;
  const rootOf = (t: HubTask) => t.repairRootTaskId ?? t.repairOfTaskId ?? t.id;
  const root = job.tasks.find(t => t.id === rootOf(failed)) ?? failed;
  for (const depId of root.dependsOn ?? []) {
    const dep = job.tasks.find(t => t.id === depId);
    if (!dep) continue;
    const result = (dep.result ?? '').trim();
    if (tablature && isSpecialistEvidenceTask(dep)) {
      const v = audioSpecialistEvidence(result);
      if (!v.substantive) return { taskId: dep.id, title: dep.title, detail: v.detail };
    } else if (!result && !(dep.producedFiles?.length)) {
      return { taskId: dep.id, title: dep.title, detail: 'The dependency produced neither a result nor a file.' };
    }
  }
  return null;
}

/** Tasks downstream of `taskId` (transitively), in the same job. */
export function downstreamOf(job: Pick<HubJob, 'tasks'>, taskId: string): string[] {
  const out = new Set<string>();
  const frontier = [taskId];
  while (frontier.length) {
    const cur = frontier.pop()!;
    for (const t of job.tasks) if (t.dependsOn?.includes(cur) && !out.has(t.id)) { out.add(t.id); frontier.push(t.id); }
  }
  return [...out];
}
