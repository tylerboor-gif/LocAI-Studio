/**
 * v6.8.6.1 Gate C — the production brains behind the minutes pipeline.
 *
 *   apple  LocAI Senses appleModel.decide (on-device; four string fields, temperature 0).
 *   qwen   the launcher's local Qwen worker (/tai/local/generate), one system + one user message. This calls the worker
 *          directly rather than through the conversational Qwen responder: a transcript must never be read as an owner
 *          turn (that responder interprets "look at the screen" and similar as requests).
 *   cloud  the owner's "TAI Cloud" shortcut (Apple Private Cloud Compute), through the reserved lane authorization.
 * None of these logs prompt or answer text.
 */
import { nativeInvoke } from '../nativeClient';
import { LANE_SHORTCUTS, runShortcut } from '../senses/shortcuts';
import { ROLLING_INSTRUCTIONS, type MinutesBrains, type RollingFields } from './minutesPipeline';

const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };

export async function appleRollingNote(prompt: string, signal: AbortSignal): Promise<RollingFields> {
  const field = (name: string, description: string) => ({ name, kind: 'string', description });
  const { result } = await nativeInvoke<{ values: Record<string, unknown> }>('senses', 'appleModel', 'decide', {
    prompt, instructions: ROLLING_INSTRUCTIONS, temperature: 0,
    schema: { name: 'MeetingNote', fields: [field('key_points', 'Key points, one per line.'), field('decisions', 'Decisions made, one per line, or none.'),
      field('action_items', 'Action items, one per line; a person only if their name was said for it.'), field('open_questions', 'Open questions, one per line, or none.')] },
  }, { signal, deadlineMs: 45000, trace: false });
  const v = result.values;
  return { keyPoints: String(v.key_points ?? ''), decisions: String(v.decisions ?? ''), actionItems: String(v.action_items ?? ''), openQuestions: String(v.open_questions ?? '') };
}

export function createQwenCompletion(fetchImpl: typeof fetch = (...a) => fetch(...a), readyTimeoutMs = 120_000, /** v6.8.8.12 s2B (0.3): the local model that must answer (its profile's key); absent, whichever the launcher holds */ profile?: string) {
  const call = (path: string, body?: unknown, signal?: AbortSignal) => fetchImpl(`/launcher/tai/local/${path}`, { headers: HEADERS, method: body === undefined ? 'GET' : 'POST', ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal });
  async function ready(signal: AbortSignal) {
    const s = await (await call('status', undefined, signal)).json().catch(() => ({}));
    const here = (st: { state?: string; configured?: { profile?: string } }) => st.state === 'ready' && (!profile || !st.configured?.profile || st.configured.profile === profile);
    if (here(s)) return;
    const r = await call('launch', profile ? { profile } : {}, signal);
    if (!r.ok) throw new Error(`Qwen could not start (HTTP ${r.status}).`);
    for (const end = Date.now() + readyTimeoutMs; Date.now() < end;) {
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      const st = await (await call('status', undefined, signal)).json().catch(() => ({}));
      if (here(st)) return;
      if (st.state === 'failed') throw new Error('Qwen failed its readiness check.');
      await new Promise(r2 => setTimeout(r2, 300));
    }
    throw new Error('Qwen readiness timed out.');
  }
  return async (system: string, user: string, opts: { maxTokens: number; signal: AbortSignal; /** each piece as it comes */ onText?: (piece: string) => void; /** why it ended: 'length' is out of room */ onFinish?: (reason: string) => void }): Promise<string> => {
    await ready(opts.signal);
    const body = { requestId: `minutes-${globalThis.crypto.randomUUID()}`, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], maxTokens: opts.maxTokens, temperature: 0.2, topP: 0.9 };
    let r = await call('generate', body, opts.signal);
    for (let i = 0; r.status === 409 && i < 20; i++) { await new Promise(x => setTimeout(x, 500)); r = await call('generate', body, opts.signal); }   // the worker runs one request at a time
    if (!r.ok || !r.body) { const why = await r.json().then((j: { error?: unknown }) => String(j.error ?? '')).catch(() => ''); throw new Error(`Qwen refused the request (HTTP ${r.status})${why ? `: ${why.slice(0, 120)}` : '.'}`); }
    const reader = r.body.getReader(), dec = new TextDecoder();
    let buf = '', text = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (!line.trim()) continue;
        const e = JSON.parse(line);
        if (e.type === 'text') { const piece = String(e.text ?? ''); text += piece; if (piece) opts.onText?.(piece); }
        else if (e.type === 'metrics') { if (typeof e.finishReason === 'string') opts.onFinish?.(e.finishReason); }
        else if (e.type === 'error') throw new Error(String(e.message ?? 'Qwen failed.'));
        else if (e.type === 'cancelled') throw new DOMException('Cancelled', 'AbortError');
      }
    }
    return text;
  };
}

export async function appleCloudPolish(prompt: string, signal: AbortSignal): Promise<string> {
  const r = await runShortcut(LANE_SHORTCUTS['apple-cloud'], prompt, { auth: { kind: 'lane', lane: 'apple-cloud' }, signal });
  if (r.text == null) throw new Error('Apple Cloud returned no text.');
  return r.text;
}

/** The production brains. Apple Cloud only when the owner turned polish on (the caller decides). */
export function productionMinutesBrains(opts: { cloud: boolean }): MinutesBrains {
  return { apple: appleRollingNote, qwen: createQwenCompletion(), ...(opts.cloud ? { cloud: appleCloudPolish } : {}) };
}
