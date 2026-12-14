// ── brains/cloudPro.ts (v6.8.8.7 session 2, Gate D1) — Cloud Pro as a deep answerer ──
// Session 1's replay-1 on 4039c6ca, right after the private cloud's limit tripped: fm serve answered 429, the "TAI Cloud"
// shortcut failed (the same allowance), and a "TAI Cloud Pro" shortcut (the same shortcut with Use Model set to Cloud Pro)
// answered in 1,163 ms. Apple's `fm` tool has no Cloud Pro model; Shortcuts' Use Model action is the only way to it.
// Here: the private-cloud responder's own prompt (qwenResponder.ts, transport `cloud-pro`: the same persona, memory,
// history, turn note and what LocAI read, as the deep seat gets) is sent to that shortcut through LocAI Senses, as one
// text inside the shortcut's input bound (the oldest earlier turns go first). A shortcut gives a whole reply: no stream,
// text only, no tools. Each call is logged in the launcher's account as Cloud Pro's own route (A1); a refusal for its
// limit (Apple's quota error in the shortcut's error output) makes that route limited, and a limited route is not run.
import { runShortcut, listTaiShortcuts, LANE_SHORTCUTS, SHORTCUT_LIMITS, ShortcutRunError } from '../senses/shortcuts';
import { looksLikeQuotaError } from './pccQuota';
import { SHORTCUT_REACHED_CLOUD } from './pccServe';
import { readPccAccount, invalidatePccAccount, type PccAccount } from './pccAccount';

export const CLOUD_PRO_SHORTCUT = LANE_SHORTCUTS['cloud-pro'];
/** What the stream's `started` line names, and what the responder checks (a shortcut, not fm serve). */
export const CLOUD_PRO_IDENTITY = Object.freeze({ id: 'apple-cloud-pro', configSha256: 'shortcut', runtime: 'shortcut', runtimeVersion: 'macos-27', fixture: false, contextTokens: 0 });
/** How to add it, for Abilities (Ty builds it; LocAI never does). */
export const CLOUD_PRO_RECIPE = 'In Shortcuts, duplicate “TAI Cloud”, name the copy “TAI Cloud Pro”, and set its Use Model action to Cloud Pro.';
/** A whole reply can take a while: the shortcut's own bound. */
export const CLOUD_PRO_DEADLINE_MS = 120_000;

type Message = { role: string; content: string };
const turnLabel = (role: string) => (role === 'assistant' ? 'TIA' : 'Ty');
/** The deep seat's messages as one text inside `bound`: the instructions first, then the earlier turns (the oldest dropped
 *  first, an answer never left without the turn it answered), then his turn as the deep seat words it. Null when the
 *  instructions and his turn alone are over the bound. Pure. */
export function cloudProText(messages: readonly Message[], bound = SHORTCUT_LIMITS.maxInputChars): { text: string; dropped: number } | null {
  if (!messages.length) return null;
  const system = messages[0]?.role === 'system' ? messages[0].content : '';
  const last = messages.at(-1)!, middle = messages.slice(system ? 1 : 0, -1).filter(m => m.role === 'user' || m.role === 'assistant');
  const render = (turns: readonly Message[]) => [system, turns.length ? `Earlier in this conversation:\n${turns.map(m => `${turnLabel(m.role)}: ${m.content}`).join('\n')}` : '', last.content].filter(Boolean).join('\n\n');
  let kept = middle.slice(), dropped = 0;
  while (kept.length && [...render(kept)].length > bound) { kept.shift(); dropped++; while (kept[0]?.role === 'assistant') { kept.shift(); dropped++; } }
  const text = render(kept);
  return [...text].length > bound ? null : { text, dropped };
}

/* ── readiness: the shortcut is on this Mac (any folder), read at most every 30 s ── */
export type CloudProReady = { ready: true } | { ready: false; why: 'not-set-up' | 'unavailable' | 'limited'; reason: string; until?: number };
let readyCache: { at: number; value: CloudProReady } | null = null;
export async function cloudProReadiness(o: { fresh?: boolean; now?: () => number; list?: typeof listTaiShortcuts } = {}): Promise<CloudProReady> {
  const now = (o.now ?? Date.now)();
  const a = await readPccAccount().catch(() => null);
  const limited = a?.routes['cloud-pro']?.limited;
  if (limited) return { ready: false, why: 'limited', reason: 'Cloud Pro is at its limit.', until: limited.until };
  if (!o.fresh && readyCache && now - readyCache.at < 30_000) return readyCache.value;
  let value: CloudProReady;
  try { value = (await (o.list ?? listTaiShortcuts)({ all: true })).names.includes(CLOUD_PRO_SHORTCUT) ? { ready: true } : { ready: false, why: 'not-set-up', reason: `“${CLOUD_PRO_SHORTCUT}” is not on this Mac. ${CLOUD_PRO_RECIPE}` }; }
  catch (e) { value = { ready: false, why: 'unavailable', reason: `LocAI Senses could not list Shortcuts: ${String((e as Error)?.message ?? e).slice(0, 120)}` }; }
  readyCache = { at: now, value };
  return value;
}
export function resetCloudProForTests(): void { readyCache = null; }

const ndjson = (lines: readonly object[]) => new Response(lines.map(l => JSON.stringify(l)).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
const refusal = (status: number, code: string, error: string) => new Response(JSON.stringify({ error, code }), { status, headers: { 'Content-Type': 'application/json' } });
/** The launcher's account hears of each call that may have reached Apple (best effort, never awaited by the reply). */
function logCall(ok: boolean, limit: boolean, code: string | null, conversation?: string): void {
  void fetch('/launcher/tai/pcc/usage', { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' },
    body: JSON.stringify({ via: 'shortcut', route: 'cloud-pro', ok, purpose: 'turn', ...(limit ? { limit: true } : {}), ...(code ? { code } : {}), ...(conversation ? { conversation } : {}) }) }).catch(() => undefined).finally(() => invalidatePccAccount());
}

export interface CloudProDeps { run?: typeof runShortcut; log?: typeof logCall; limited?: () => Promise<boolean> }
/** The responder's `generate` call for Cloud Pro: the deep seat's request in, the deep seat's stream out (started, text,
 *  metrics, completed), or a refusal the responder reads as any failed request. Never throws but for Stop. */
export async function cloudProGenerate(body: { requestId: string; messages: Message[]; /** v6.8.8.7 s3 (F4) */ conversation?: string }, signal: AbortSignal | undefined, deps: CloudProDeps = {}): Promise<Response> {
  const limited = deps.limited ?? (async () => !!(await readPccAccount().catch(() => null))?.routes['cloud-pro']?.limited);
  if (await limited()) return refusal(503, 'limited', 'Cloud Pro is at its limit; nothing was sent.');
  const fit = cloudProText(body.messages);
  if (!fit) return refusal(413, 'too-long', `This request is over the ${SHORTCUT_LIMITS.maxInputChars.toLocaleString('en-US')}-character bound of a shortcut even without earlier turns.`);
  const started = Date.now();
  try {
    const r = await (deps.run ?? runShortcut)(CLOUD_PRO_SHORTCUT, fit.text, { auth: { kind: 'lane', lane: 'cloud-pro' }, signal, deadlineMs: CLOUD_PRO_DEADLINE_MS });
    const text = r.outcome === 'ok' && typeof r.text === 'string' ? r.text.trim() : '';
    (deps.log ?? logCall)(!!text, false, text ? null : r.outcome, body.conversation);
    if (!text) return refusal(502, r.outcome === 'non-text' ? 'non-text' : 'empty', 'Cloud Pro answered with nothing LocAI can say.');
    const ms = Date.now() - started;
    return ndjson([{ requestId: body.requestId, type: 'started', identity: CLOUD_PRO_IDENTITY, droppedTurns: fit.dropped, promptChars: fit.text.length },
      { requestId: body.requestId, type: 'text', text }, { requestId: body.requestId, type: 'metrics', firstVisibleTextMs: ms, completionMs: ms },
      { requestId: body.requestId, type: 'completed', metrics: { finishReason: 'stop' } }]);
  } catch (e) {
    if (signal?.aborted) throw new DOMException('Cloud Pro cancelled', 'AbortError');
    const lost = e instanceof ShortcutRunError ? e : null, outcome = lost?.outcome ?? 'unavailable';
    // A refusal for its limit is read from Apple's own error output (the "TAI Cloud" lane's reading, pccQuota.ts).
    const limit = looksLikeQuotaError(lost?.result.stderr);
    // Every run that may have reached Apple is counted: the shortcut ran (an error exit included), not one refused before it.
    if (limit || outcome === 'nonzero-exit' || (SHORTCUT_REACHED_CLOUD as readonly string[]).includes(outcome)) (deps.log ?? logCall)(false, limit, limit ? 'quota' : outcome, body.conversation);
    return refusal(502, limit ? 'limited' : outcome, limit ? 'Cloud Pro refused for its limit.' : `Cloud Pro did not answer (${outcome}).`);
  }
}

/** v6.8.8.7 s3 (F6): a short one-text ask of Cloud Pro (the query writer's line), counted on its own route. Throws when it
 *  is limited, not set up, or answers nothing; the caller hands on to the next writer. */
export async function cloudProAsk(text: string, signal: AbortSignal, conversation?: string, deps: CloudProDeps = {}): Promise<string> {
  const limited = deps.limited ?? (async () => !!(await readPccAccount().catch(() => null))?.routes['cloud-pro']?.limited);
  if (await limited()) throw new Error('Cloud Pro is at its limit.');
  const ready = await cloudProReadiness();
  if (!ready.ready) throw new Error(ready.reason);
  try {
    const r = await (deps.run ?? runShortcut)(CLOUD_PRO_SHORTCUT, text, { auth: { kind: 'lane', lane: 'cloud-pro' }, signal, deadlineMs: CLOUD_PRO_DEADLINE_MS });
    const out = r.outcome === 'ok' && typeof r.text === 'string' ? r.text.trim() : '';
    (deps.log ?? logCall)(!!out, false, out ? null : r.outcome, conversation);
    if (!out) throw new Error(`Cloud Pro answered with nothing (${r.outcome}).`);
    return out;
  } catch (e) {
    if (signal.aborted) throw new DOMException('Cloud Pro cancelled', 'AbortError');
    const lost = e instanceof ShortcutRunError ? e : null;
    if (lost) { const limit = looksLikeQuotaError(lost.result.stderr); if (limit || lost.outcome === 'nonzero-exit' || (SHORTCUT_REACHED_CLOUD as readonly string[]).includes(lost.outcome)) (deps.log ?? logCall)(false, limit, limit ? 'quota' : lost.outcome, conversation); }
    throw e;
  }
}

/* ── v6.8.8.8 s9 (Track 2, P3): Cloud Pro on the chip on TIA's tab, from the launcher's account ── */
/** Whether the chip shows Cloud Pro: it is his standing choice, or it was asked in the account's last 24 hours. Pure. */
export function cloudProOnChip(a: PccAccount | null, chosen: boolean): boolean {
  const r = a?.routes?.['cloud-pro'];
  return !!a && (chosen || !!r && (r.answered + (r.refused ?? 0) > 0 || !!r.limited));
}
/** Its words on the chip: its answered calls of about its limit ("3 of about 50"), or that it is at its limit. Pure. */
export function cloudProChipWords(a: PccAccount | null): string {
  const r = a?.routes?.['cloud-pro'];
  if (!r) return 'not known';
  return r.limited ? 'at its limit' : `${r.answered} of about ${r.limit.value}${r.refused ? ` · ${r.refused} refused` : ''}`;
}
