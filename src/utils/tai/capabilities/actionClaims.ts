// ── capabilities/actionClaims.ts (v6.8.8.6 session 2, Gate A5) — the launcher's claim on an action that changes something ──
//
// What was already covered (read at 0f9c92b5): every consequential action had one stable id and a durable intent record
// in this browser's storage (actionRecords.ts), so a second tab of the same browser, or a reload, read the first record
// and did not run. What was not: the record lived in one browser's storage, so another browser, a cleared storage, or two
// tabs racing between read and write had nothing to agree on. The launcher is the one place every window reaches.
// Now: after approval and immediately before the browser intent, the dispatcher claims the action id at the launcher
// (scripts/tai-standing/claims.mjs). The first claim wins; anyone after gets the first one's record and does not run. A
// claim with no outcome after its claimer is gone reads "uncertain" and is never run again by itself.
// The app registers the launcher transport when TIA's host mounts (TaiAppHost). With none registered (tests that do not
// exercise claims), the dispatcher keeps the browser record alone, as before.
// Session 5's booking calls it the same way: dispatchCapability({ id, actionId: `booking:<errand id>:<step>`, ... }); the
// claim is taken here, before the step that commits, and a retry or a second window reads the first one's record.
import type { ActionRecord } from './actionRecords';
import { sayDate } from '../dateWords';

export type ClaimReading = 'in-progress' | 'completed' | 'failed' | 'uncertain';
export interface ActionClaim { actionId: string; capabilityId: string; title: string; paramsDigest: string; claimedAt: number; outcome: 'completed' | 'failed' | 'uncertain' | null; outcomeAt: number | null; detail: string | null; reading: ClaimReading }
export type ClaimAnswer = { ok: true; claim: ActionClaim } | { ok: false; existing: ActionClaim };
export interface ClaimTransport {
  claim(c: { actionId: string; capabilityId: string; title: string; paramsDigest: string; page?: string }): Promise<ClaimAnswer>;
  finish(actionId: string, outcome: 'completed' | 'failed' | 'uncertain', detail: string | null): Promise<boolean>;
  read(actionId: string): Promise<ActionClaim | null>;
}

let transport: ClaimTransport | null = null;
export const actionClaimTransport = () => transport;
/** TaiAppHost registers the launcher's; tests register a fake or null. */
export function registerActionClaimTransport(t: ClaimTransport | null): void { transport = t; }

const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`/launcher/tai/standing/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: HEADERS, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(String((out as { error?: string })?.error ?? `action claim HTTP ${r.status}`));
  return out as T;
}
export const launcherClaims: ClaimTransport = {
  claim: async c => {
    const r = await call<{ ok: boolean; claim?: ActionClaim; existing?: ActionClaim }>('claim', c);
    if (r.ok && r.claim) return { ok: true, claim: r.claim };
    if (r.existing) return { ok: false, existing: r.existing };
    throw new Error('The launcher answered the claim without a record.');
  },
  finish: async (actionId, outcome, detail) => (await call<{ ok: boolean }>('claim/finish', { actionId, outcome, detail })).ok,
  read: async actionId => (await call<{ claim: ActionClaim | null }>(`claim?id=${encodeURIComponent(actionId)}`)).claim,
};

/** The first one's record, in the browser record's shape, so every reader (the reply, Activity) says the same thing. */
export function claimAsRecord(c: ActionClaim): ActionRecord {
  return { actionId: c.actionId, activityId: '', capabilityId: c.capabilityId, title: c.title || c.capabilityId, paramsDigest: c.paramsDigest, params: '', approval: null,
    attemptedAt: c.claimedAt, pageId: 'launcher', turnId: null, outcome: c.reading === 'in-progress' ? null : c.reading, outcomeAt: c.outcomeAt, detail: c.detail ?? (c.reading === 'uncertain' && !c.outcome ? 'it started and no outcome was recorded' : null) };
}
/** The sentence for an action another window, browser or earlier run already claimed. */
export function claimSentence(c: ActionClaim): string {
  const title = c.title || c.capabilityId;
  if (c.reading === 'completed') return `${title} was already done (${sayDate(c.outcomeAt ?? c.claimedAt, { time: true })}). I didn't do it again.`;
  if (c.reading === 'failed') return `${title} already ran once and failed${c.detail ? `: ${c.detail}` : '.'} Ask me again if you want a new attempt.`;
  if (c.reading === 'in-progress') return `${title} is already being done in another LocAI window. I didn't start it twice.`;
  return `I can't confirm whether ${title} happened (it started ${sayDate(c.claimedAt, { time: true })} and no outcome was recorded), so I won't run it again by myself. Check it first, then tell me what to do.`;
}
