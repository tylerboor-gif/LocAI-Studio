// ── telemetry/speedScript.ts (v6.8.7.4 D0) — the speed check: fixed questions through the real conversation ──
// Five light turns, five thinking turns, three follow-ups and (Gate 1) two questions Apple's model is known to refuse
// harmlessly, typed one after another through the same path as the
// composer (routing, the models, memory, the voice), so each leaves an ordinary turn record with its stage times and
// named waits. Ty starts it from Health; the `onit-0` probe then reads those records by the script's exact sentences
// and posts numbers only. The script never runs by itself, and Stop ends it (house rule 3).
// v6.8.7.4 Gate 3: the last sentence ('second-conversation') starts a second conversation: the speed check ends the
// conversation first (the host's own end, as Ty's Stop), types the sentence (a typed turn with no conversation open
// starts one, within four hours, so it should carry the first: memory/thread.ts), and ends that one when it finishes, so
// TAI's handover note is written in idle time. Ty does nothing extra. A host that cannot end a conversation types the
// sentence in the same one (the onit-a-thread probe then says there was no second conversation).
import script from '../../../../scripts/probe/onit-script.json';
import { armFollowUpShadow } from '../localBrain';

export interface SpeedScriptTurn { id: string; kind: 'light' | 'thinking' | 'follow-up' | 'apple-may-refuse' | 'thinking-shadow-lead' | 'follow-up-shadow' | 'second-conversation'; text: string }
export const SPEED_SCRIPT: readonly SpeedScriptTurn[] = script.turns as SpeedScriptTurn[];

/** What the TAI host offers: the composer's own typed turn, and whether a reply is still under way. */
export interface SpeedScriptHost {
  say(text: string): Promise<{ accepted: boolean; reason?: string; done?: Promise<void> }>;
  replyActive(): boolean;
  /** v6.8.7.4 Gate 3: end the current conversation (as Ty's Stop does), so the next typed turn starts a new one. */
  endConversation?(): Promise<void>;
}
let host: SpeedScriptHost | null = null;
export function registerSpeedScriptHost(h: SpeedScriptHost | null): void { host = h; }
export const speedScriptAvailable = () => host != null;

export interface SpeedScriptProgress { done: number; total: number; state: 'running' | 'finished' | 'stopped' | 'failed'; reason?: string }
const pause = (ms: number, signal?: AbortSignal) => new Promise<void>(res => { const t = setTimeout(res, ms); signal?.addEventListener('abort', () => { clearTimeout(t); res(); }, { once: true }); });

/** Type the script, one turn at a time: the next is sent only when the reply before it has finished (spoken to the end). */
export async function runSpeedScript(o: { onProgress?: (p: SpeedScriptProgress) => void; signal?: AbortSignal; turnTimeoutMs?: number; settleMs?: number; restartSettleMs?: number; turns?: readonly SpeedScriptTurn[] } = {}): Promise<SpeedScriptProgress> {
  const turns = o.turns ?? SPEED_SCRIPT, total = turns.length, timeout = o.turnTimeoutMs ?? 120_000, settle = o.settleMs ?? 1200;
  // After ending a conversation: its transcript is saved and the Mac-side noticer told before the next one starts.
  const restartSettle = o.restartSettleMs ?? 4000;
  let secondStarted = false;
  const report = (p: SpeedScriptProgress) => { o.onProgress?.(p); return p; };
  const h = host;
  if (!h) return report({ done: 0, total, state: 'failed', reason: 'TAI is not open in this window.' });
  let done = 0;
  for (const turn of turns) {
    if (o.signal?.aborted) return report({ done, total, state: 'stopped' });
    report({ done, total, state: 'running' });
    // v6.8.7.4 Gate 2 (report only): the routing decision runs alongside this follow-up, unused, so its cost is measured.
    if (turn.kind === 'follow-up-shadow') armFollowUpShadow();
    // v6.8.7.4 Gate 3: a second conversation within four hours of the first.
    if (turn.kind === 'second-conversation' && h.endConversation) {
      await h.endConversation().catch(() => undefined);
      await pause(restartSettle, o.signal);
      if (o.signal?.aborted) return report({ done, total, state: 'stopped' });
      secondStarted = true;
    }
    const out = await h.say(turn.text).catch(e => ({ accepted: false, reason: String((e as Error)?.message ?? e) }) as Awaited<ReturnType<SpeedScriptHost['say']>>);
    if (!out.accepted) return report({ done, total, state: 'failed', reason: out.reason ?? 'TAI did not take the question.' });
    const t0 = Date.now();
    await Promise.race([out.done?.catch(() => undefined) ?? Promise.resolve(), pause(timeout, o.signal)]);
    while (h.replyActive() && Date.now() - t0 < timeout && !o.signal?.aborted) await pause(250, o.signal);   // spoken to the end
    await pause(settle, o.signal);   // the record is queued, and the next turn does not cut this one off
    done++;
  }
  // The second conversation ends with the script, so the handover note is written after it (in idle time).
  if (secondStarted && !o.signal?.aborted) await h.endConversation?.().catch(() => undefined);
  return report({ done, total, state: o.signal?.aborted ? 'stopped' : 'finished' });
}
