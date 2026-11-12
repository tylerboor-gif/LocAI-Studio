// ── browser/browserActivity.ts (v6.8.7.1 D4) — each LocAI Browser step in TAI Activity, with LocAI's own frame ──
//
// Proof of a step is the frame LocAI captured from the page (frame id, SHA-256, time, URL, title), never anything TAI
// wrote. What TAI says about the step is kept as `taiSummary` and shown as "TAI's summary".
import { activityAppend, activityEvent, type ActivityEntryInput } from '../activity/client';
import type { BrowserEvidence } from '../nativeClient';
import { publishExecution, type ExecutionState } from '../hands/events';
import { emitBrowserEvent } from './browserTask';

export interface BrowserStepRecord {
  taskId: string; step: number; capabilityId: string; title: string; taiSummary: string; status: 'ran' | 'failed' | 'refused';
  reason: string; goal: string; turnId?: string; sessionId?: string; frame: BrowserEvidence | null; frameError?: string | null; origin: string; url: string; pageTitle: string;
}

export function browserActivityEntry(r: BrowserStepRecord): ActivityEntryInput {
  const f = r.frame;
  return {
    id: `act-browser-${r.taskId}-${r.step}`, createdAt: Date.now(), capabilityId: r.capabilityId, title: r.title.slice(0, 200), method: 'locai-browser', effect: 'read',
    status: r.status, reason: r.reason.slice(0, 400),
    why: { turnId: r.turnId ?? null, sessionId: r.sessionId ?? null, paraphrase: r.goal.slice(0, 200), requestedBy: 'owner-intent', origin: 'local' },
    where: { app: 'browser', shortcut: null, module: 'browser' },
    approval: { policy: 'auto', by: 'standing consent browser-read', at: null, what: `Read tier · ${r.origin || 'no page'}` },
    inputs: r.url.slice(0, 400), verification: { spec: null, channel: null }, duplicateKey: null, undo: null, money: null, globalLedgerRefs: [],
    evidence: {
      taskId: r.taskId, step: r.step, environment: 'browser', origin: r.origin, url: r.url.slice(0, 500), title: r.pageTitle.slice(0, 200),
      taiSummary: r.taiSummary.slice(0, 300),
      ...(f ? { capturedBy: 'locai', frameId: f.frameId, sha256: f.sha256, capturedAt: f.at, framePurpose: f.purpose, frameUrl: f.url.slice(0, 500), frameTitle: f.title.slice(0, 200) } : { capturedBy: null, frameError: r.frameError ?? 'No frame was captured.' }),
    },
  };
}

const hhmmss = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/**
 * v6.8.7.1.1 (Ty, Checkpoint B: "Opened Apple" stayed "Checking…"). A browser step has no verifier, so its Activity entry
 * waited for an outcome that never came. A step that ran resolves at once: Verified when LocAI itself captured the page
 * (the frame is the proof, deterministic, never TAI's words), otherwise Unverified with the reason.
 */
export function browserStepOutcome(r: Pick<BrowserStepRecord, 'frame' | 'frameError'>): { outcome: 'verified' | 'unverified'; reason: string; evidenceRefs: string[]; basis: 'deterministic' } {
  return r.frame
    ? { outcome: 'verified', reason: `LocAI captured the page itself (frame ${r.frame.frameId}) at ${hhmmss(r.frame.at)}.`, evidenceRefs: [r.frame.frameId], basis: 'deterministic' }
    : { outcome: 'unverified', reason: `LocAI has no frame of this step (${(r.frameError ?? 'none captured').slice(0, 120)}).`, evidenceRefs: [], basis: 'deterministic' };
}

/** Record one step: Activity (durable), the execution view (live), telemetry (numbers only). Never throws. */
export async function recordBrowserActivity(r: BrowserStepRecord, state: ExecutionState): Promise<string | null> {
  publishExecution({ taskId: r.taskId, step: r.step, caption: r.taiSummary, origin: r.origin, title: r.pageTitle, state, environment: 'browser', goal: r.goal, frameId: r.frame?.frameId ?? null, frameAt: r.frame?.at ?? null });
  void emitBrowserEvent('browser.frame', r.taskId, { step: r.step, captured: !!r.frame, bytes: r.frame?.bytes ?? 0 });
  let id: string;
  try { id = (await activityAppend(browserActivityEntry(r), AbortSignal.timeout(3000))).id; }
  catch { return null; }
  if (r.status === 'ran') await activityEvent(id, 'verification', browserStepOutcome(r)).catch(() => null);
  return id;
}
