// ── triggers/client.ts (v6.8.6.3 Stage 3 Gate G) — the launcher's trigger store, from the LocAI window ──────────────────
// Types and calls for scripts/tai-store/triggers.mjs (behind the D0 boundary; the credential header is added here and by
// the global launcher credential).
import { noteTriggerPendings, settleTriggerNeed } from '../standing/needs';

export type TriggerKind = 'schedule' | 'calendar' | 'external';
/** v6.8.7.3 D4: `say` — TIA speaks the owner's own words aloud at the set time (no model, no capability). */
export type TriggerAction = { kind: 'brief' } | { kind: 'instruction'; text: string } | { kind: 'say'; text: string } | { kind: 'capability'; capabilityId: string; args: Record<string, unknown> };
export interface TaiTrigger {
  id: string; name: string; kind: TriggerKind; enabled: boolean; builtin: string | null;
  schedule: { time: string; days: number[] } | null; calendar: { minutesBefore: number; match: string } | null;
  action: TriggerAction; quietHours: { start: string; end: string } | null;
  delivery: { mac: boolean; remote: boolean; nextConversation: boolean };
  allowEgress: boolean; standing: Array<{ capabilityId: string; args: Record<string, unknown> }>;
  createdAt: number; updatedAt: number; lastRun: { at: number; status: string; summary: string | null } | null; nextRunAt?: number | null; running?: boolean;
}
export interface TriggerRun { id: string; triggerId: string; name: string; at: number; scheduledFor: number | null; status: string; summary: string | null; actions: Array<{ capabilityId: string; title: string; state: string; detail?: string }>; delivered: { mac: string | null; remote: boolean; nextConversation: boolean } | null; finishedAt: number | null; by?: string; composedBy?: string | null }
export interface TriggerPending { id: string; runId: string; triggerId: string; name: string; capabilityId: string; title: string; effect: string; args: Record<string, unknown>; summary: string; fields: Array<{ label: string; value: string }>; at: number; expiresAt: number; status: string; outcome?: string | null }
export interface TriggersView { triggers: TaiTrigger[]; runs: TriggerRun[]; pending: TriggerPending[]; loadError: string | null; now: number }
export interface TriggerNotice { id: string; triggerId: string; name: string; at: number; headline: string; text: string; kind?: string; expiresAt?: number }

const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
let f: typeof fetch = (...a) => fetch(...a);
export function setTriggersTransportForTests(x: typeof fetch | null): void { f = x ?? ((...a) => fetch(...a)); }
async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await f(`/launcher/tai/triggers${path}`, body === undefined ? { headers: H } : { method: 'POST', headers: H, body: JSON.stringify(body) });
  const b = await r.json().catch(() => ({})) as T & { error?: string };
  if (!r.ok) throw new Error(b.error ?? `HTTP ${r.status}`);
  return b;
}
/** The launcher's trigger state, shape-checked: an older or foreign answer is an error, never a crash. */
export const triggersView = () => call<TriggersView>('').then(v => {
  if (!v || !Array.isArray(v.triggers) || !Array.isArray(v.runs) || !Array.isArray(v.pending)) throw new Error('the launcher does not know triggers yet (restart LocAI after updating)');
  noteTriggerPendings(v.pending, v.now);   // v6.8.8.12 s1 (A3): what an automation holds for him
  return v;
});
export const saveTrigger = (t: Partial<TaiTrigger>) => call<TriggersView>('/save', t);
export const enableTrigger = (id: string, enabled: boolean) => call<TriggersView>('/enable', { id, enabled });
export const deleteTrigger = (id: string) => call<TriggersView>('/delete', { id });
export const runTriggerNow = (id: string) => call<TriggersView & { runId: string }>('/run-now', { id });
const defaultRunnerId = `window-${Math.random().toString(36).slice(2)}`;
export const heartbeatTriggerRunner = (id: string) => call<{ ok: true }>('/runner', { id });
export const stopTriggerRunner = (id: string) => call<{ ok: true }>('/runner/stop', { id });
export const nextTriggerRun = (waitMs: number, runnerId = defaultRunnerId) => call<{ run: TriggerRun | null; trigger?: TaiTrigger }>(`/next?wait=${waitMs}&runnerId=${encodeURIComponent(runnerId)}`);
export const postTriggerOutcome = (o: { runId: string; status: 'done' | 'failed' | 'waiting-approval' | 'refused' | 'stopped'; summary: string; actions: TriggerRun['actions']; text?: string | null; headline?: string; delivered?: { mac?: string; permission?: string }; composedBy?: string }) => call<{ ok: true }>('/outcome', o);
export const fileTriggerPending = (p: { runId: string; capabilityId: string; title: string; effect: string; args: Record<string, unknown>; summary: string; fields: Array<{ label: string; value: string }> }) => call<{ id: string }>('/pending', p);
export const claimTriggerPending = (id: string, decision: 'approved' | 'declined') => call<{ ok: true; pending: TriggerPending; claim?: string }>('/pending/claim', { id, decision }).then(r => { settleTriggerNeed(id); return r; });
export const authorizeTriggerPending = (id: string, claim: string) => call<{ ok: true }>('/pending/authorize', { id, claim });
export const completeTriggerPending = (id: string, claim: string, status: string, outcome: string, activityId?: string) => call<{ ok: true }>('/pending/complete', { id, claim, status, outcome, activityId });
export const validateTriggerRun = (runId: string, egress = false) => call<{ ok: true }>('/run/validate', { runId, egress });
export const resolveTriggerPending = (id: string, decision: 'approved' | 'declined', outcome?: string) => call<{ ok: true }>('/pending/resolve', { id, decision, outcome }).then(r => { settleTriggerNeed(id); return r; });
export const fireCalendarTrigger = (triggerId: string, key: string, scheduledFor: number) => call<{ status: string }>('/fire', { triggerId, key, scheduledFor });
export const triggerNotices = (channel: 'next' | 'remote') => call<{ notices: TriggerNotice[] }>(`/notices?channel=${channel}`).then(r => r.notices);
export const presentTriggerNotice = (id: string) => call<{ ok: true }>('/notices/present', { id });
export const consumeTriggerNotice = (id: string, basis?: string) => call<{ ok: true }>('/notices/consume', { id, basis });
