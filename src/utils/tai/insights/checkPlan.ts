// ── insights/checkPlan.ts (v6.8.8.9 session 9, Gate K1) — the Check-up's three checks and the brains each can run for ──
// Board "Check-up › run a check" (Ty, 12-19): three checks (Quick check-up, Full check-up, Conversation replay); choosing one
// shows the brains it can run for, each with minutes, private-cloud calls and dollars, and All. The brains are the one list
// (brains/brainList.ts); the numbers are the estimates the page printed before: the launcher's per-skill times
// (`/tai/evals/list` skills' quickMs and fullMs, summed as the launcher's own planRun sums them), the private-cloud check's
// calls (`privateCloud.calls`), the replay's calls (telemetry/replay.ts replayCalls) and the paid brain's price record
// (replaySeat's usdEach). Pure: callers pass what they read.
import type { EvalsList } from './client';
import type { BrainEntry } from '../brains/brainList';
import { APPLE_ID, PCC_ID } from '../brains/brainList';

export type CheckId = 'quick' | 'full' | 'replay';
export const CHECK_IDS: readonly CheckId[] = Object.freeze(['quick', 'full', 'replay']);
export const CHECK_LABEL: Readonly<Record<CheckId, string>> = Object.freeze({ quick: 'Quick check-up', full: 'Full check-up', replay: 'Conversation replay' });
/** The pick for every brain the check can run for, one after another. */
export const ALL = 'all';

/** What one check would run for one brain, and what it costs: minutes (null: "a few minutes", the replay's own words),
 *  private-cloud calls and dollars. */
export interface CheckBrain {
  id: string; name: string; tint: BrainEntry['tint']; kind: BrainEntry['kind'];
  /** the launcher subjects a check-up asks for this brain (none for the replay) */ subjects: string[];
  /** a local model's profile key */ localModel?: string;
  ms: number | null; pccCalls: number; usd: number;
}
export interface CheckInputs {
  list: EvalsList | null;
  /** the one list (brainList), already filtered to what is installed and chosen */ brains: readonly BrainEntry[];
  /** the replay's private-cloud calls for one run in the private cloud's seat (replayCalls('as-is', { brain: 'pcc' })) */ replayPccCalls: number;
  /** the paid brain's dollars for one replay (usdEach × its calls), null when its price is not in its record */ replayPaidUsd: number | null;
}

const PCC_SIZES = ['quick', 'probe'];   // as scripts/tai-native/evals.mjs PCC_SIZES: the private cloud is asked the quick set
/** A check-up's minutes for these subjects, summed as the launcher's planRun sums them (scripts/tai-native/evals.mjs). Pure. */
export function checkupMs(list: EvalsList | null, subjects: readonly string[], size: 'quick' | 'full'): number | null {
  if (!list?.skills?.length) return null;
  const want = new Set(subjects);
  let ms = 0;
  for (const s of list.skills as Array<EvalsList['skills'][number] & { runner?: string }>) {
    // v6.8.8.10 s4 (Gate C1): as planRun: the router is Apple's, so a Qwen or Gemma check-up no longer carries it
    const subs = s.subjects.filter(x => x !== 'router-keywords' && (want.has(x) || (x === 'router-apple' && want.has('apple'))));
    for (const subject of subs) {
      if (s.runner === 'launcher-tools' && subject === 'pcc' && size !== 'full') continue;
      const stepSize = subject === 'pcc' && !PCC_SIZES.includes(size) ? 'quick' : size;
      ms += stepSize === 'full' ? s.fullMs : s.quickMs;
    }
  }
  return ms;
}

/** The brains a check can run for, in the one list's order: the two check-ups run Apple on this Mac, the private cloud and
 *  each installed local model; the replay runs the private cloud, each installed local model and the paid brain when one is
 *  chosen. Cloud Pro and the realtime voices are not run by any check (no check-up subject or replay seat holds them); the
 *  paid brain has no check-up subject in the launcher, so it is offered for the replay only. Pure. */
export function checkBrains(check: CheckId, i: CheckInputs): CheckBrain[] {
  const out: CheckBrain[] = [];
  const installed = i.list?.localModels ? new Set(i.list.localModels.map(m => m.key)) : null;
  for (const b of i.brains) {
    const base = { id: b.id, name: b.name, tint: b.tint, kind: b.kind };
    if (check === 'replay') {
      if (b.id === PCC_ID) out.push({ ...base, subjects: [], ms: null, pccCalls: i.replayPccCalls, usd: 0 });
      else if (b.kind === 'local' && b.key && (!installed || installed.has(b.key))) out.push({ ...base, subjects: [], localModel: b.key, ms: null, pccCalls: 0, usd: 0 });
      else if (b.kind === 'paid' && b.key) out.push({ ...base, subjects: [], ms: null, pccCalls: 0, usd: i.replayPaidUsd ?? 0 });
      continue;
    }
    if (b.id === APPLE_ID) out.push({ ...base, subjects: ['apple'], ms: checkupMs(i.list, ['apple'], check), pccCalls: 0, usd: 0 });
    else if (b.id === PCC_ID && (i.list?.privateCloud || i.list?.skills?.some(s => s.subjects.includes('pcc')))) out.push({ ...base, subjects: ['pcc'], ms: checkupMs(i.list, ['pcc'], check), pccCalls: i.list?.privateCloud?.calls ?? 0, usd: 0 });
    else if (b.kind === 'local' && b.key && (!installed || installed.has(b.key))) out.push({ ...base, subjects: ['qwen'], localModel: b.key, ms: checkupMs(i.list, ['qwen'], check), pccCalls: 0, usd: 0 });
  }
  return out;
}

/** All of them, in turn: the sum of their minutes (null when any is "a few minutes"), calls and dollars. Pure. */
export function allOf(brains: readonly CheckBrain[]): { ms: number | null; pccCalls: number; usd: number; count: number } {
  return { ms: brains.some(b => b.ms == null) ? null : brains.reduce((n, b) => n + (b.ms ?? 0), 0), pccCalls: brains.reduce((n, b) => n + b.pccCalls, 0), usd: brains.reduce((n, b) => n + b.usd, 0), count: brains.length };
}

/** "about 11 minutes", or the replay's "a few minutes" (`each` for All). Pure. */
export const minutesWords = (ms: number | null, each = false) => (ms == null ? `a few minutes${each ? ' each' : ''}` : `about ${Math.max(1, Math.round(ms / 60_000))} minute${Math.max(1, Math.round(ms / 60_000)) === 1 ? '' : 's'}`);
/** One brain's cost in words: "about 11 minutes · 0 private-cloud calls · $0". Pure. */
export function costWords(c: { ms: number | null; pccCalls: number; usd: number }, each = false): string {
  return `${minutesWords(c.ms, each)} · ${c.pccCalls ? `about ${c.pccCalls}` : '0'} private-cloud call${c.pccCalls === 1 ? '' : 's'} · ${c.usd ? `about $${c.usd.toFixed(2)}` : '$0'}`;
}
/** The line beside Start: the check, the brain (or every brain one after another) and what it costs. Pure. */
export function runLine(check: CheckId, picked: string, brains: readonly CheckBrain[]): string {
  if (picked === ALL) { const a = allOf(brains); return `${CHECK_LABEL[check]} · every brain, one after another (${a.count}) · ${costWords(a, true)}`; }
  const b = brains.find(x => x.id === picked);
  return b ? `${CHECK_LABEL[check]} · ${b.name} · ${costWords(b)}` : `${CHECK_LABEL[check]} · choose a brain`;
}
/** The brain a pick stands for after the check changed: kept when the check runs it, else the first it runs. Pure. */
export const pickFor = (picked: string, brains: readonly CheckBrain[]): string => (picked === ALL || brains.some(b => b.id === picked) ? picked : brains[0]?.id ?? ALL);
