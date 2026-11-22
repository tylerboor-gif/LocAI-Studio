// ── standing/macTurn.ts (v6.8.7.4 Gate 5, D5) — "why is my Mac slow?" and quitting an app ──
//
// A question about how this Mac is doing is answered from one reading of the Mac sense (standing/client.ts →
// scripts/tai-standing/macSense.mjs), read by LocAI before the model and handed to it as a host read, like the calendar
// (senses/hostFirst.ts). The model answers from that reading only.
//
// Quitting an app is a Commit (house rule 2): TAI asks every time and names the app; the launcher binds the approval to
// that one app for about 15 seconds (Ty's answer 2, the close); only a plain yes on the next turn of the same
// conversation, within that time, quits it, gracefully. Anything else, or a yes after it, drops it. LocAI's own parts and the Finder are never offered. "Quit" is said only when the app is really gone.
import type { TaiResponder, TaiResponderContext } from '../responder';
import type { TaiTurnRoute } from '../sessionProtocol';
import { personaWrittenNamePattern } from '../personaRecord';
import { macReading, quitAsk, quitConfirm, quitDecline } from './client';
import { timedWait } from '../telemetry/turnTimings';

const norm = (t: string) => t.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
/** A question about how this Mac is doing (a request, not a mention). Pure. */
export function macQuestion(text: string): boolean {
  const t = norm(text);
  return /\b(why is|why's|is) (my|the|this) (mac|computer|laptop|macbook)( running| being| so| really)* (so )?(slow|sluggish|laggy|lagging|struggling|hot|busy)\b/.test(t)
    || /\bwhat('s| is) (using|eating|hogging|taking) (up )?(all )?(my |the )?(memory|ram|cpu|processor)\b/.test(t)
    || /\b(which|what) apps? (are|is) (using|taking|eating) (the most|so much|all)\b/.test(t)
    || /\bhow('s| is) (my|the|this) (mac|computer|laptop) (doing|holding up)\b/.test(t);
}
// v6.8.8 Gate T (item 8): her name comes from the persona record (TIA as well as TAI).
const HER = personaWrittenNamePattern();
const QUIT = new RegExp(`^(?:hey (?:${HER}),? )?(?:please |(?:${HER}),? )?(?:can you |could you |would you )?(?:please )?quit ([a-z0-9][\\w .'&+-]{0,40}?)(?: app| for me| now| please)*[.!?]*$`, 'i');
/** "Quit Safari", "can you quit Google Chrome please": the app as said, or null. Pure. */
export function quitRequest(text: string): string | null {
  const m = QUIT.exec(text.trim());
  const app = m?.[1]?.trim();
  return app && !/^(it|that|this|everything|all|now)$/i.test(app) ? app : null;
}
const YES = /^(yes|yeah|yep|yup|sure|ok|okay|do it|go ahead|quit it|please do|yes please)\b[.! ]*$/i;
const NO = /^(no|nope|don't|do not|leave it|never mind|cancel)\b/i;
/** Ty's answer 2 (the close): a spoken yes counts only within about this long of the question that names the app. A "no"
 *  needs no window: it changes nothing. */
export const QUIT_YES_WINDOW_MS = 15_000;

export const MAC_READ_INSTRUCTION = 'Answer from this reading only, in plain spoken sentences, in a few sentences. Name apps only as they are listed here. Say what is probably slowing the Mac and what would help. You may offer to quit one app that is not part of LocAI; never say you quit, closed or changed anything.';

interface PendingQuit { approvalId: string; app: string; sessionId: string | null; until: number }
let pending: PendingQuit | null = null;
export function resetMacTurnForTests() { pending = null; }

export function withMacSense<T extends TaiResponder>(responder: T, deps: { now?: () => number } = {}): T {
  const now = deps.now ?? (() => Date.now());
  const wrapped = Object.create(responder) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const session = context.sessionId ?? null, id = context.currentTurnId;
    const say = (line: string, reason: string, intent = 'mac') => { context.onRoute?.({ answeredBy: 'none', tier: 'rules', intent, reason } as TaiTurnRoute); context.onText?.(line); return line; };
    // ── Ty's answer to "Quit …?" ──
    const p = pending; pending = null;
    if (p && p.sessionId === session && now() >= p.until) {   // after the window: a yes no longer approves anything
      void quitDecline(p.approvalId).catch(() => undefined);
      if (YES.test(text.trim())) return say(`That yes came too late for me to quit ${p.app}. Ask me again if you still want it closed.`, `A yes more than ${Math.round(QUIT_YES_WINDOW_MS / 1000)} s after the question: ${p.app} stayed open; nothing happened.`, 'commit');
      if (NO.test(text.trim())) return say(`Okay, I'll leave ${p.app} open.`, `You said no: ${p.app} was not quit.`, 'commit');
    }
    if (p && p.sessionId === session && now() < p.until) {
      if (YES.test(text.trim())) {
        const r = await quitConfirm(p.approvalId, p.app).catch(() => null);
        if (!r || !r.ok) return say(`I didn't quit ${p.app}: ${r?.code === 'approval-expired' ? 'the yes came too late, so ask me again' : 'LocAI could not do it'}.`, `Quitting ${p.app} was approved but not done (${r?.code ?? 'unreachable'}).`, 'commit');
        return r.quit ? say(`${p.app} has quit.`, `${p.app} quit after your yes (its own Quit; checked that it is gone).`, 'commit')
          : say(`${p.app} is still open. It may be asking you to save something.`, `${p.app} was asked to quit after your yes and is still running.`, 'commit');
      }
      void quitDecline(p.approvalId).catch(() => undefined);
      if (NO.test(text.trim())) return say(`Okay, I'll leave ${p.app} open.`, `You said no: ${p.app} was not quit.`, 'commit');
      context.onRoute?.({ tier: 'rules', reason: `Not a yes: ${p.app} was not quit.` } as TaiTurnRoute);
    }
    // ── "Quit Safari" ──
    const app = quitRequest(text);
    if (app) {
      const a = await quitAsk(app).catch(() => null);
      if (!a) return say('I could not check which apps are running just now.', 'The Mac sense did not answer.');
      if (a.ok) {
        pending = { approvalId: a.approvalId, app: a.app, sessionId: session, until: Math.min(a.expiresAt, now() + QUIT_YES_WINDOW_MS) };
        return say(`Quit ${a.app}? It will close the way its own Quit does, and it may ask you to save first. Say yes to quit it.`, `TIA asked before quitting ${a.app} (a Commit: it needs your yes, for this app only).`, 'commit');
      }
      if (a.code === 'protected') return say(a.app === 'Finder' ? 'I never quit the Finder.' : `I won't quit ${a.app ?? 'that'}: it is part of LocAI.`, 'A protected app is never quit.');
      if (a.code === 'apps-hidden') return say("I can't see which apps are running: that's switched off in Settings.", '"Let TIA see which apps are running" is off.');
      if (a.code === 'which-app') return say(`Which one: ${(a.candidates ?? []).slice(0, 3).join(', ')}?`, 'More than one running app matched; nothing was quit.');
      return say(`${app} isn't running.`, 'No running app matched; nothing was quit.');
    }
    // ── "Why is my Mac slow?" ──
    if (macQuestion(text)) {
      const r = await timedWait(id, 'mac-sense', macReading(context.signal)).catch(e => { if (context.signal?.aborted) throw e; return null; });
      if (!r?.text) return say('I could not read how this Mac is doing just now.', 'The Mac sense did not answer.');
      context.onRoute?.({ read: 'host-first', reason: `Read this Mac first (${r.ms} ms): memory pressure ${r.memoryPressure}${r.seeApps ? `, the top ${r.topByMemory.length} apps by memory` : ', app names hidden'}.` } as TaiTurnRoute);
      return responder.respond(text, { ...context, hostRead: `${r.text}\n${MAC_READ_INSTRUCTION}` });
    }
    return responder.respond(text, context);
  };
  return wrapped;
}
