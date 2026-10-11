// ── v6.4.2 §22 — deterministic, inspectable model recommendations ───────────
// No model is called to choose another model. Hard eligibility comes from
// resolveRoster/capabilityState; scoring only orders survivors and every point
// is explained. A recommendation never executes work.

import type { CloudProviderId } from '../globalNavigation';
import type { ProviderConnection } from './providerConnections';
import {
  capabilityState, unknownProfile, profileFor,
  type ModelPreference, type ModalitySupport, type ModelProfile, type ToolSupport,
} from './modelProfile';
import { priceFor } from './pricing';
import { resolveRoster } from './rosters';
import type { LessonAggregate } from './telemetry';
import { hubModelContract } from './hubModelContract';
import type { Provider } from './modelCapabilities';

export interface RecommendationNeed {
  taskClass: string;
  modality?: keyof ModalitySupport;
  requiredTools?: Array<keyof ToolSupport>;
  requiredCreative?: NonNullable<ModelProfile['creative']>[number];
  minContext?: number;
  /** v6.6.6.4 Gate M — HARD capability requirements, judged by the exact model
   *  contract (hubModelContract). Unknown is not eligible for a hard need. */
  requires?: { workspaceWrite?: boolean; audioInput?: boolean; structuredOutput?: boolean };
}

export interface RecommendationCandidate {
  id: string;
  provider: CloudProviderId;
  model: string;
  label: string;
  eligible: boolean;
  score: number;
  reasons: string[];
  exclusion?: string;
  profile: ModelProfile;
  expectedRate: [number, number] | null;
  observedSamples: number;
  /** v6.6.6.6 Gate J — completed tasks behind this recommendation. 0 = no evidence. */
  evidenceTasks: number;
}

export type RecommendationCatalogs = Partial<Record<CloudProviderId, Array<{ id: string; label?: string }>>>;
export type ModelPreferences = Record<string, ModelPreference>;

/** Read-only projection of the existing Squad preferences; no Lab-owned override store. */
export function readModelPreferences():ModelPreferences {
  try {const raw=JSON.parse(localStorage.getItem('locai:model-preferences:v1')??'{}');return raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};}
  catch {return {};}
}

export const preferenceKey = (provider: CloudProviderId, model: string) => `${provider}::${model}`;

const taskWords = (value: string) => value.toLowerCase().split(/[^a-z0-9]+/).filter(x => x.length > 2);

/* ── §20 — OBSERVED PERFORMANCE, WEIGHTED BY SAMPLE ──────────────────────────
   Confidence rises with completed TASKS (not calls) and saturates at ten, so a
   single success carries about a tenth of the weight of a settled record. */
const OUTCOME_WEIGHT = 24;
const CONFIDENCE_SATURATION = 10;

export function observedConfidence(tasks: number): number {
  if (tasks <= 0) return 0;
  return Math.min(1, tasks / CONFIDENCE_SATURATION);
}

/**
 * A 0–1 performance figure from real outcomes, or null when none is usable.
 *
 * Only fields a task actually produced contribute; an absent verifier or an
 * unrated task is SKIPPED rather than counted as zero, because "nobody checked"
 * is not "it failed".
 */
export function outcomePerformance(e: {
  completionRate?: number | null;
  firstPassRate?: number | null;
  verifierPassRate?: number | null;
  userAcceptanceRate?: number | null;
}): number | null {
  const parts: Array<[number, number]> = [];
  if (e.completionRate != null) parts.push([e.completionRate, 3]);
  if (e.firstPassRate != null) parts.push([e.firstPassRate, 2]);
  if (e.verifierPassRate != null) parts.push([e.verifierPassRate, 3]);
  if (e.userAcceptanceRate != null) parts.push([e.userAcceptanceRate, 2]);
  if (!parts.length) return null;
  const weight = parts.reduce((n, [, w]) => n + w, 0);
  return parts.reduce((n, [v, w]) => n + v * w, 0) / weight;
}

const pct = (v: number | null | undefined): string | null => (v == null ? null : `${Math.round(v * 100)}%`);

/** Says what was measured AND how far to trust it. */
export function describeOutcome(
  e: { tasks: number; completionRate?: number | null; firstPassRate?: number | null; verifierPassRate?: number | null; userAcceptanceRate?: number | null },
  confidence: number,
): string {
  const bits = [
    pct(e.completionRate) && `${pct(e.completionRate)} completion`,
    pct(e.firstPassRate) && `${pct(e.firstPassRate)} first pass`,
    pct(e.verifierPassRate) && `${pct(e.verifierPassRate)} verified`,
    pct(e.userAcceptanceRate) && `${pct(e.userAcceptanceRate)} accepted by you`,
  ].filter(Boolean);
  const strength = confidence >= 1 ? 'settled sample'
    : confidence >= 0.5 ? 'moderate sample'
      : 'low sample — treat as provisional';
  return `${bits.join(' · ')} across ${e.tasks} task${e.tasks === 1 ? '' : 's'} (${strength}).`;
}

export function recommendModels(
  catalogs: RecommendationCatalogs,
  connections: ProviderConnection[],
  need: RecommendationNeed,
  preferences: ModelPreferences = {},
  observed: LessonAggregate[] = [],
  /** v6.6.6.4 Gate M — evidence scoped to THIS task class (aggregateLessons('model', { taskClass })). */
  scoped: LessonAggregate[] = [],
): RecommendationCandidate[] {
  const lessons = new Map(observed.map(x => [x.key, x]));
  const scopedLessons = new Map(scoped.map(x => [x.key, x]));
  const out: RecommendationCandidate[] = [];

  for (const [provider, models] of Object.entries(catalogs) as Array<[CloudProviderId, Array<{ id: string; label?: string }> | undefined]>) {
    if (!models?.length) continue;
    const connection = connections.find(c => c.id === provider);
    const roster = resolveRoster(provider, models, connection, {
      requiredTools: need.requiredTools,
      requiredCreative: need.requiredCreative,
    });
    for (const entry of roster) {
      /* §4.3 (recovery) — prefer the REGISTERED profile over an unknown one.
         `resolveRoster` may not carry a profile for a Hub-only model; falling
         straight to `unknownProfile` reports every modality as 'unknown' and
         excludes the model from exactly the task it exists for. */
      const profile = entry.profile ?? profileFor(provider, entry.id) ?? unknownProfile(provider, entry.id, entry.label);
      const pref = preferences[preferenceKey(provider, entry.id)] ?? {};
      const classEvidence = scopedLessons.get(`${provider}::${entry.id}`);
      const evidence = classEvidence ?? lessons.get(`${provider}::${entry.id}`);
      /* Cross-task evidence is weaker evidence for THIS task class. */
      const evidenceWeight = classEvidence ? 1 : 0.5;
      const reasons: string[] = [];
      let exclusion = entry.eligible ? undefined : entry.detail ?? 'Not eligible on this connection.';

      if (!exclusion && pref.disabled) exclusion = 'Disabled by you.';
      if (!exclusion && need.modality && profile.modalities[need.modality] !== true) {
        exclusion = profile.modalities[need.modality] === 'unknown'
          ? `${need.modality} input is not verified for this model.`
          : `${need.modality} input is not supported.`;
      }
      if (!exclusion && need.requiredTools?.length) {
        const missing = need.requiredTools.find(tool => capabilityState(provider, entry.id, tool).state !== true);
        if (missing) exclusion = `${missing} is not verified as available.`;
      }
      /* v6.6.6.4 Gate M — 1. HARD CAPABILITY ELIGIBILITY from the exact model
         contract. Evidence never buys back eligibility: a model that cannot do
         the task is excluded however well it scored on other work. */
      if (!exclusion && need.requires) {
        const c = hubModelContract(provider as Provider, entry.id);
        const facts: Array<[string, boolean | undefined, 'supported' | 'unsupported' | 'unknown']> = [
          ['workspace writing', need.requires.workspaceWrite, c.workspaceWrite.value],
          ['audio input', need.requires.audioInput, c.input.audio.value],
          ['structured output on the Hub route', need.requires.structuredOutput, c.structuredOutput.value],
        ];
        const fail = facts.find(([, wanted, v]) => wanted && v !== 'supported');
        if (fail) exclusion = fail[2] === 'unknown' ? `${fail[0]} is not verified for this model.` : `${fail[0]} is not supported.`;
      }
      if (!exclusion && need.minContext && (profile.limits.contextWindow ?? 0) < need.minContext) {
        exclusion = profile.limits.contextWindow
          ? `Context window is below ${need.minContext.toLocaleString()} tokens.`
          : 'Context window is unknown.';
      }

      let score = 0;
      if (!exclusion) {
        score += 50;
        if (pref.pinned) { score += 100; reasons.push('Preferred by you.'); }
        if (profile.lifecycle === 'ga') { score += 4; reasons.push('Generally available.'); }
        else if (profile.lifecycle === 'preview') { score -= 3; reasons.push('Preview lifecycle.'); }

        const positioning = profile.providerPositioning?.toLowerCase() ?? '';
        const matched = taskWords(need.taskClass).filter(w => positioning.includes(w));
        if (matched.length) { score += Math.min(12, matched.length * 4); reasons.push(`Provider positioning matches ${matched.join(', ')}.`); }

        /* ⚠️ v6.4.3 (§20 / RC6) — CALL VOLUME IS NOT QUALITY.
           This used to add up to 20 points for `executions * 2` before any
           outcome existed. A model that had simply been used a lot therefore
           outranked one that had never been tried — and since the top
           recommendation is the one most likely to be used next, the score fed
           itself. Nothing in a raw call count says the work was any good.

           Execution count now affects CONFIDENCE only: how much to trust the
           performance signal, never the performance signal itself. Performance
           moves the score only where real `ExecutionOutcome` records exist, and
           is damped by sample size so one lucky task cannot outrank a proven
           model. */
        const tasks = evidence?.tasks ?? 0;
        const confidence = observedConfidence(tasks) * evidenceWeight;
        if (tasks > 0 && evidence && need.taskClass) {
          reasons.push(classEvidence
            ? `Evidence is from ${need.taskClass} work.`
            : `No ${need.taskClass} evidence yet — using evidence from other work at half weight.`);
        }
        if (evidence?.executions) {
          reasons.push(`${evidence.executions} observed call${evidence.executions === 1 ? '' : 's'} in LocAI — sample size, not a quality signal.`);
        }
        if (tasks > 0 && evidence) {
          const performance = outcomePerformance(evidence);
          if (performance !== null) {
            score += Math.round(performance * OUTCOME_WEIGHT * confidence);
            reasons.push(describeOutcome(evidence, confidence));
          } else {
            reasons.push(`${tasks} task${tasks === 1 ? '' : 's'} recorded, but none carry a usable result yet.`);
          }
        } else {
          reasons.push('No task outcome sample yet — ranked on published facts alone.');
        }

        /* v6.6.6.4 Gate M — 5/6. Cost-to-success and repair history: small,
           confidence-weighted, always explained. Never a ranking by themselves. */
        if (evidence?.costPerSuccessUsd != null && tasks > 0) {
          score += Math.round((12 / (1 + Math.log1p(Math.max(0, evidence.costPerSuccessUsd * 100)))) * confidence * 100) / 100;
          reasons.push(`Observed cost to success: $${evidence.costPerSuccessUsd.toFixed(4)} per succeeded task.`);
        }
        if (evidence && tasks > 0 && evidence.repairRounds / tasks >= 0.5) {
          score -= Math.round(2 * confidence * 100) / 100;
          reasons.push(`Needed ${evidence.repairRounds} repair round${evidence.repairRounds === 1 ? '' : 's'} across ${tasks} task${tasks === 1 ? '' : 's'}.`);
        }
        const price = priceFor(provider === 'openai' ? 'gpt' : provider, entry.id);
        if (price.rate && !(tasks >= 5 && evidence?.costPerSuccessUsd != null)) {
          // Smooth, strictly decreasing price prior: frontier output rates
          // above $8/M must still differ. This is published pricing, not
          // local evidence or a reason to override an owner-selected seat.
          score += 12 / (1 + Math.log1p(Math.max(0, price.rate[1])));
          reasons.push(`Published-price prior (not local evidence): $${price.rate[0]}/M input · $${price.rate[1]}/M output.`);
        } else if (tasks >= 5 && evidence?.costPerSuccessUsd != null) {
          reasons.push('Observed cost per success replaces the published-price prior for this sufficiently sampled model.');
        } else reasons.push('Preflight price is Unknown.');
      }

      const price = priceFor(provider === 'openai' ? 'gpt' : provider, entry.id);
      out.push({
        id: `rec:${need.taskClass || 'general'}:${provider}:${entry.id}`,
        provider, model: entry.id, label: entry.label, eligible: !exclusion,
        score: Math.round(score * 100) / 100, reasons, exclusion,
        profile, expectedRate: price.rate, observedSamples: evidence?.executions ?? 0, evidenceTasks: evidence?.tasks ?? 0,
      });
    }
  }

  return out.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    if (a.score !== b.score) return b.score - a.score;
    return `${a.provider}:${a.model}`.localeCompare(`${b.provider}:${b.model}`);
  });
}

export function selectRecommendation(
  ranked: RecommendationCandidate[],
  selectedId?: string,
): { candidate: RecommendationCandidate | null; recommendationId?: string; userOverrode: boolean } {
  const recommended = ranked.find(x => x.eligible) ?? null;
  const selected = (selectedId ? ranked.find(x => x.id === selectedId && x.eligible) : recommended) ?? null;
  return {
    candidate: selected,
    recommendationId: recommended?.id,
    userOverrode: !!selected && !!recommended && selected.id !== recommended.id,
  };
}

/* ── v6.6.6.4 Gate M — LEADERBOARD EVIDENCE (a visualization, not a verdict) ──
   One row per model within a SCOPE (task class / role / provider / window).
   Every dimension is reported separately; the one sortable composite —
   `evidenceScore` — is inspectable (performance × confidence, both shown) and
   sample-adjusted, so a model with two lucky tasks cannot outrank a proven one.
   Calls are traffic, never quality. Capability eligibility is NOT evidence: it
   is reported beside the row as a hard gate for a chosen need. */
export type SampleStrength = 'none' | 'provisional' | 'moderate' | 'settled';
export function sampleStrength(tasks: number): SampleStrength {
  const c = observedConfidence(tasks);
  return tasks <= 0 ? 'none' : c >= 1 ? 'settled' : c >= 0.5 ? 'moderate' : 'provisional';
}
export interface LeaderboardRow {
  key: string; provider: string; model: string;
  tasks: number; calls: number;
  completionRate: number | null; firstPassRate: number | null; verifierPassRate: number | null;
  userAcceptanceRate: number | null; artifactSuccessRate: number | null;
  repairRounds: number; retries: number; fallbacks: number;
  timePerSuccessMs: number | null; costPerSuccessUsd: number | null; totalSpendUsd: number; unpricedCalls: number;
  performance: number | null; confidence: number; strength: SampleStrength;
  /** performance × confidence — null when no quality-bearing outcome exists. */
  evidenceScore: number | null;
  explanation: string;
  eligibility?: { eligible: boolean; reason?: string };
}
export function leaderboardRows(aggregates: LessonAggregate[], need?: RecommendationNeed['requires']): LeaderboardRow[] {
  return aggregates.map(a => {
    const [provider, ...rest] = a.key.split('::');
    const model = rest.join('::');
    const performance = a.tasks > 0 ? outcomePerformance(a) : null;
    const confidence = observedConfidence(a.tasks);
    const strength = sampleStrength(a.tasks);
    let eligibility: LeaderboardRow['eligibility'];
    if (need && Object.values(need).some(Boolean)) {
      const c = hubModelContract(provider as Provider, model);
      const miss = ([['workspace writing', need.workspaceWrite, c.workspaceWrite.value], ['audio input', need.audioInput, c.input.audio.value], ['structured output', need.structuredOutput, c.structuredOutput.value]] as const)
        .find(([, w, v]) => w && v !== 'supported');
      eligibility = miss ? { eligible: false, reason: `${miss[0]} is ${miss[2] === 'unknown' ? 'not verified' : 'not supported'}` } : { eligible: true };
    }
    const explanation = a.tasks === 0
      ? `${a.executions} call${a.executions === 1 ? '' : 's'} but no task outcome yet — no quality signal.`
      : performance === null
        ? `${a.tasks} task${a.tasks === 1 ? '' : 's'} recorded, none with a usable result yet.`
        : `${describeOutcome(a, confidence)}${strength === 'provisional' ? ' Promising, not proven.' : ''}`;
    return {
      key: a.key, provider, model, tasks: a.tasks, calls: a.executions,
      completionRate: a.completionRate, firstPassRate: a.firstPassRate, verifierPassRate: a.verifierPassRate,
      userAcceptanceRate: a.userAcceptanceRate, artifactSuccessRate: a.artifactSuccessRate,
      repairRounds: a.repairRounds, retries: a.retries, fallbacks: a.fallbacks,
      timePerSuccessMs: a.timePerSuccessMs, costPerSuccessUsd: a.costPerSuccessUsd, totalSpendUsd: a.totalSpendUsd, unpricedCalls: a.unpricedExecutions,
      performance, confidence, strength,
      evidenceScore: performance === null ? null : Math.round(performance * confidence * 1000) / 1000,
      explanation, eligibility,
    };
  });
}
export type LeaderboardSort = 'evidence' | 'completion' | 'firstPass' | 'costToSuccess' | 'timeToSuccess' | 'tasks';
/** Sort by ONE declared dimension. Rows without that measurement sort last — never as zero. */
export function sortLeaderboard(rows: LeaderboardRow[], by: LeaderboardSort): LeaderboardRow[] {
  const v = (r: LeaderboardRow): number | null => by === 'evidence' ? r.evidenceScore : by === 'completion' ? r.completionRate
    : by === 'firstPass' ? r.firstPassRate : by === 'costToSuccess' ? r.costPerSuccessUsd : by === 'timeToSuccess' ? r.timePerSuccessMs : r.tasks;
  const ascending = by === 'costToSuccess' || by === 'timeToSuccess';
  return [...rows].sort((a, b) => {
    const va = v(a), vb = v(b);
    if (va === null && vb === null) return b.tasks - a.tasks;
    if (va === null) return 1;
    if (vb === null) return -1;
    return ascending ? va - vb : vb - va;
  });
}
