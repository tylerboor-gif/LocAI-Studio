// ── telemetry/speedScript.ts (v6.8.7.4 D0) — the speed check: fixed questions through the real conversation ──
// Five light turns, five thinking turns, three follow-ups and (Gate 1) two questions Apple's model is known to refuse
// harmlessly, typed one after another through the same path as the
// composer (routing, the models, memory, the voice), so each leaves an ordinary turn record with its stage times and
// named waits. Ty starts it from Health; the `onit-0` probe then reads those records by the script's exact sentences
// and posts numbers only. The script never runs by itself, and Stop ends it (house rule 3).
import script from '../../../../scripts/probe/onit-script.json';
import { armFollowUpShadow } from '../localBrain';

export interface SpeedScriptTurn { id: string; kind: 'light' | 'thinking' | 'follow-up' | 'apple-may-refuse' | 'thinking-shadow-lead' | 'follow-up-shadow'; text: string }
export const SPEED_SCRIPT: readonly SpeedScriptTurn[] = script.turns as SpeedScriptTurn[];

/** What the TAI host offers: the composer's own typed turn, and whether a reply is still under way. */
export interface SpeedScriptHost {
  say(text: string): Promise<{ accepted: boolean; reason?: string; done?: Promise<void> }>;
  replyActive(): boolean;
}
let host: SpeedScriptHost | null = null;
export function registerSpeedScriptHost(h: SpeedScriptHost | null): void { host = h; }
export const speedScriptAvailable = () => host != null;

export interface SpeedScriptProgress { done: number; total: number; state: 'running' | 'finished' | 'stopped' | 'failed'; reason?: string }
const pause = (ms: number, signal?: AbortSignal) => new Promise<void>(res => { const t = setTimeout(res, ms); signal?.addEventListener('abort', () => { clearTimeout(t); res(); }, { once: true }); });

/** Type the script, one turn at a time: the next is sent only when the reply before it has finished (spoken to the end). */
export async function runSpeedScript(o: { onProgress?: (p: SpeedScriptProgress) => void; signal?: AbortSignal; turnTimeoutMs?: number; settleMs?: number; turns?: readonly SpeedScriptTurn[] } = {}): Promise<SpeedScriptProgress> {
  const turns = o.turns ?? SPEED_SCRIPT, total = turns.length, timeout = o.turnTimeoutMs ?? 120_000, settle = o.settleMs ?? 1200;
  const report = (p: SpeedScriptProgress) => { o.onProgress?.(p); return p; };
  const h = host;
  if (!h) return report({ done: 0, total, state: 'failed', reason: 'TAI is not open in this window.' });
  let done = 0;
  for (const turn of turns) {
    if (o.signal?.aborted) return report({ done, total, state: 'stopped' });
    report({ done, total, state: 'running' });
    // v6.8.7.4 Gate 2 (report only): the routing decision runs alongside this follow-up, unused, so its cost is measured.
    if (turn.kind === 'follow-up-shadow') armFollowUpShadow();
    const out = await h.say(turn.text).catch(e => ({ accepted: false, reason: String((e as Error)?.message ?? e) }) as Awaited<ReturnType<SpeedScriptHost['say']>>);
    if (!out.accepted) return report({ done, total, state: 'failed', reason: out.reason ?? 'TAI did not take the question.' });
    const t0 = Date.now();
    await Promise.race([out.done?.catch(() => undefined) ?? Promise.resolve(), pause(timeout, o.signal)]);
    while (h.replyActive() && Date.now() - t0 < timeout && !o.signal?.aborted) await pause(250, o.signal);   // spoken to the end
    await pause(settle, o.signal);   // the record is queued, and the next turn does not cut this one off
    done++;
  }
  return report({ done, total, state: o.signal?.aborted ? 'stopped' : 'finished' });
}
