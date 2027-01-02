// ── typedTurn.ts (v6.8.6.3 Gate S round 2, CORR-03) — an owner's typed turn, from the Universal Composer ──
//
// Typing to TIA is explicit owner engagement. With a conversation running, the turn goes to it. With none running, the
// selected LOCAL option is started for typed conversation only (`capture: false`: no microphone), then the turn is sent.
// Paid and Live options keep their own explicit Start and approval; Notes only records the text as chosen. The composer
// clears its draft only when the outcome is `accepted`. Round 1: typed prompts were silently recorded as notes (no
// session) or lost, while spoken prompts worked.
import { noteUnheardCause } from './telemetry/turnTimings';
import { replySpeaking } from './floor/replySpeaking';
import type { TaiSessionController } from './sessionController';
import type { TaiSessionMode } from './sessionProtocol';
import { bindTurnOrigin, closeTurnOrigin, originPhrase, type TurnOrigin } from './origin/turnOrigin';

export interface TypedTurnOutcome { accepted: boolean; reason?: string; /** v6.8.8.9 s4 (0.2): why it was not taken, as a code */ code?: string; /** v6.8.6.3 Gate D (the remote relay): the recorded turn and when its responder finished. */ turnId?: string; done?: Promise<void> }
/** v6.9 session 6 (B2): `spoken`: he said it into his iPhone. `goesOn`: his turn that these words take the place of, because he went on speaking before her answer to it
 *  had been heard (scripts/remote/link-ears.mjs decides that, by the Mac's own rule). */
export interface TypedMore { spoken?: true; goesOn?: string }
/** The options a typed turn may start by itself: the local brains, and MacGPT (the owner's own selected option, $0). */
export const TYPED_START_MODES: ReadonlySet<TaiSessionMode> = new Set(['qwen-apple', 'apple-intelligence', 'qwen-local', 'qwen-text', 'macgpt']);
const ENDED = ['idle', 'stopped', 'error'];

export async function submitTypedTurn(controller: Pick<TaiSessionController, 'getSnapshot' | 'say' | 'submitTyped'>, text: string, o: {
  preferredMode: TaiSessionMode; label?: string;
  /** Starts `mode` with no microphone (the host's own start, so its errors and settings apply). */
  start: (mode: TaiSessionMode) => Promise<void>;
  /** Shared across calls: a second typed turn while the first is still starting TIA is refused, not doubled. */
  starting: { current: boolean };
  more?: TypedMore;
  /** v6.8.6.3 Stage 3 F0.2: who asked (the remote relay, the Ask TAI endpoint, a trigger); bound to this turn only. */
  origin?: TurnOrigin;
}): Promise<TypedTurnOutcome> {
  if (!text.trim()) return { accepted: false, reason: 'Nothing to send.', code: 'NOTHING_TO_SEND' };
  let s = controller.getSnapshot();
  if (ENDED.includes(s.state) || s.mode === 'text') {
    const mode = o.preferredMode;
    if (mode === 'text') return (await controller.say(text)) ? { accepted: true } : { accepted: false, reason: 'Notes did not record it.', code: 'NOTES_NOT_RECORDED' };   // Notes only, as chosen
    if (!TYPED_START_MODES.has(mode)) return { accepted: false, reason: `${o.label ?? mode} needs its own Start (and approval) first.`, code: 'NEEDS_OWN_START' };
    if (o.starting.current) return { accepted: false, reason: 'TIA is still starting.', code: 'STILL_STARTING' };
    o.starting.current = true;
    try { await o.start(mode); } catch (e) { return { accepted: false, reason: String((e as Error)?.message ?? e), code: typeof (e as { code?: unknown })?.code === 'string' ? (e as { code: string }).code : 'START_FAILED' }; } finally { o.starting.current = false; }
    s = controller.getSnapshot();
    if (ENDED.includes(s.state) || s.mode !== mode) return { accepted: false, reason: s.error?.reason ?? 'TIA could not start.', code: s.error?.code ?? 'START_FAILED' };
  }
  const origin = o.origin ?? { kind: 'local' as const }, from = originPhrase(origin);
  // v6.8.7.4 D0: a newer typed turn, not Ty's Stop. D1.7: a reply already speaking is not stopped by it (the turn waits for
  // the reply to finish), so nothing is noted for it.
  const now = controller.getSnapshot();
  if (now.activeResponseId && !replySpeaking(now)) noteUnheardCause(o.more?.goesOn ? 'late-revision' : 'replaced');
  const out = await controller.submitTyped(text, { ...(from ? { from } : {}), ...(o.more ?? {}), bind: id => bindTurnOrigin(id, origin), release: closeTurnOrigin });
  return out.outcome === 'accepted' ? { accepted: true, turnId: out.turnId, done: out.done } : { accepted: false, reason: out.reason, code: 'NOT_TAKEN' };
}
