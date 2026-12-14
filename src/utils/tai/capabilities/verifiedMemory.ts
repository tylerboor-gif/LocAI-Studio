// ── capabilities/verifiedMemory.ts (v6.8.6.2 Gate E) — verified-outcome memories, written ONLY by the verifier ──────
// The one module in LocAI that writes a memory with source `tai-verified`. It is called only by the phase-2 pipeline
// (phase2.ts), after `verifyAfterAct` returned `verified`. The launcher's memory store enforces it too: a `tai-verified`
// memory is accepted only `by: 'verifier'` and only when it cites an Activity Ledger entry whose current outcome is
// verified. No model output, conductor, cloud lane or tool-call result can reach this path
// (tests/live-session/v6862-verification.ts proves it statically and behaviorally).
import type { Phase2Record } from './dispatch';
import type { VerificationResult } from './verify';
import { memoryPut } from '../memory/client';
import type { TaiMemory } from '../contracts';
import { loadShortcutPrefs, saveVerifiedMemorySwitch } from '../shortcutPrefs';
import { sayDate } from '../dateWords';

// Gate S R2: with the year, and calendar memories say they describe the past (Round 2: a deleted event was recalled as current).
// v6.8.8.8 s7 Gate S: in the one way she says a date (dateWords.ts); a memory is kept, so it always carries its year.
const when = (ms: number) => sayDate(ms, { time: true, year: 'always' });

/** The memory's sentence: what LocAI did, verified, in plain words. */
export function verifiedMemoryText(r: Phase2Record): string {
  const a = r.request.args ?? {}, c = r.capability, at = when(r.at);
  const title = String(a.title ?? '').trim() || (typeof a.body === 'string' ? a.body.split('\n').map(l => l.replace(/^#+\s*/, '').trim()).find(Boolean) ?? '' : '');
  if (c.id === 'minutes.notes-send') return `Saved “${title.slice(0, 120)}” to Apple Notes on ${at}.`;
  if (c.id === 'sense.calendar.create') return `Added “${title.slice(0, 120)}” to the calendar for ${when(Date.parse(String(a.start)))} (on ${at}; a past action: read the calendar for whether it is still there).`;
  if (c.id === 'minutes.project-save') return `Saved the minutes of “${title.slice(0, 120)}” to the ${String(r.result?.evidence?.projectName ?? a.project ?? 'Meetings')} project on ${at}.`;
  return `${c.title} ran and was verified on ${at}.`;
}

/** Per-capability opt-out (default on for create/send; reads never write one). Kept with TAI's other action settings. */
export const verifiedMemoryOn = (capabilityId: string) => !(loadShortcutPrefs().verifiedMemoryOff ?? []).includes(capabilityId);
export const setVerifiedMemoryOn = (capabilityId: string, on: boolean) => saveVerifiedMemorySwitch(capabilityId, on);

export async function putVerifiedMemory(r: Phase2Record, result: VerificationResult, put: typeof memoryPut = memoryPut): Promise<TaiMemory | null> {
  if (result.outcome !== 'verified') return null;
  const ids = Object.entries(r.result?.evidence ?? {}).filter(([k, v]) => /id$/i.test(k) && typeof v === 'string' && v).map(([k, v]) => `${k}:${String(v).slice(0, 80)}`);
  const out = await put({ text: verifiedMemoryText(r), kind: 'event', source: 'tai-verified', sourceRefs: [`activity:${r.activityId}`, ...result.evidenceRefs, ...ids].slice(0, 12) }, { by: 'verifier', turnRef: r.request.turnId });
  return out.duplicate ? null : out.memory;
}
