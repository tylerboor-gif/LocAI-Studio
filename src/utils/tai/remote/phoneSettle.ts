// ── remote/phoneSettle.ts (v6.8.8.14 session 3, Gate 0.2) — a conversation his iPhone began at the Mac ends when he is done ──
//
// Cause: a phone's message is a typed turn in this window, and a typed turn starts a conversation when none is open. Nobody at the Mac had begun it, so nobody ended it:
// it stood there as "Mic off · Waiting" for the rest of the day. It ends now, as Stop ends one (its transcript is kept as any is), when
//   · it was opened by a phone's message, and everything said in it came from a phone: one word of his here, or the microphone once open, and it is his conversation;
//   · nothing goes on: no reply, no card waiting for his yes, no phone's message on its way, no phone talking to her;
//   · and the last phone has gone (after a breath, for one that only changes networks), or it has been quiet for a while.
// Nothing of Remote access or TIA Link is touched: his next message begins a conversation again, which has what was said before as every new one has.
import type { TaiSessionV1 } from '../sessionProtocol';
import { resolveOrigin } from '../origin/turnOrigin';

export const SETTLE_QUIET_MS = 75_000, SETTLE_GONE_MS = 8_000;
export const SETTLED_BY_PHONE = 'settled: your iPhone was done';
const ENDED: readonly string[] = ['idle', 'stopped', 'error'];
export interface PhoneSettleDeps {
  session: () => TaiSessionV1; subscribe: (f: () => void) => () => void;
  /** Ends the conversation, as his Stop button does. */ end: (reason: string) => void | Promise<void>;
  /** He asked for the microphone here: it can take seconds to open, and from the press on it is his. */ microphoneAsked?: () => boolean;
  /** Something of a phone's goes on beside the session: a card that waits, a message on its way. */ busy: () => boolean; subscribeBusy?: (f: () => void) => () => void;
  times?: { quiet?: number; gone?: number }; now?: () => number;
}
export function createPhoneSettle(d: PhoneSettleDeps) {
  const now = d.now ?? (() => Date.now()), quiet = d.times?.quiet ?? SETTLE_QUIET_MS, gone = d.times?.gone ?? SETTLE_GONE_MS;
  let mine: string | null = null, phones = 0, talking = false, hadPhone = false, still: { key: string; since: number } | null = null, leftAt: number | null = null, timer: ReturnType<typeof setTimeout> | null = null;
  const fromPhone = (turnId: string) => resolveOrigin({ turnId }).origin.kind === 'remote';
  /** It is a phone's alone, and still open. Once it is not, it is his for good. */
  function phonesOnly(s: TaiSessionV1): boolean {
    if (!mine || s.sessionId !== mine) return false;
    if (ENDED.includes(s.state) || s.captureActive || d.microphoneAsked?.() || s.turns.some(t => t.role === 'user' && !fromPhone(t.id))) { mine = null; return false; }
    return true;
  }
  function look(): void {
    if (timer) { clearTimeout(timer); timer = null; }
    const s = d.session();
    if (!phonesOnly(s) || s.activeResponseId || talking || d.busy() || !s.turns.length) { still = null; return; }
    const key = `${s.turns.length}:${s.turns.at(-1)?.id ?? ''}`; if (still?.key !== key) still = { key, since: now() };
    const at = Math.min(still.since + quiet, phones === 0 && hadPhone && leftAt !== null ? Math.max(leftAt, still.since) + gone : Infinity), left = at - now();
    if (left <= 0) { mine = null; still = null; void d.end(SETTLED_BY_PHONE); return; }
    timer = setTimeout(look, left); (timer as { unref?: () => void }).unref?.();
  }
  const offs = [d.subscribe(look), d.subscribeBusy?.(look)];
  return {
    /** A phone's message has just started this conversation. */
    opened(sessionId: string): void { mine = sessionId; hadPhone = phones > 0; still = null; look(); },
    phones(count: number): void { if (phones > 0 && count === 0) leftAt = now(); phones = count; if (count > 0) { hadPhone = true; leftAt = null; } look(); },
    /** A phone has her ears. */
    talking(on: boolean): void { talking = on; look(); },
    /** Whose conversation is it now? */ mine: () => mine, stop(): void { if (timer) clearTimeout(timer); timer = null; for (const off of offs) off?.(); },
  };
}
