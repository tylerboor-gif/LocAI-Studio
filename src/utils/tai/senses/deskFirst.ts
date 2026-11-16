// ── senses/deskFirst.ts (v6.8.7.4 Checkpoint A, C1) — a desk look comes first ──
//
// Ty's desk session: he pointed and asked "What's this?" and the turn waited 9.4 s for the notices list, then 7.6 s for
// memory, before anything looked at the desk; the acknowledgment had already said a thinking line, because the turn
// only learned it was a look after those waits. Everything a turn does is wrapped around the brain (host.ts), and the
// desk was the innermost thing.
//
// This is the outermost thing a turn of Ty's reaches. With the Desk Lab live and his switch on, a sentence LocAI's own
// rule reads as "look at what I am indicating" (deskPreScreen, the same rule the brain uses) does three things at once,
// before any wait:
//   · the turn says it is looking (the acknowledgment says a looking line, the composer says "Looking at the desk");
//   · the picture is taken now and kept for the look (`prepare`: not a look yet; unused, it is dropped);
//   · the turn is marked `lookFirst`, and the steps that only gather words (prepared notices, memory) do not hold it.
// It decides nothing about who answers and takes no look itself: the brain does both, as before.
import type { TaiResponder, TaiResponderContext } from '../responder';
import { noteTurnDoing, noteTurnPath } from '../floor/turnFloor';
import { lookClarifying, lookFor, lookRequest } from './look';
import { deskPreScreen, deskSense, type DeskSense } from './deskSense';
import { deskTurnIsMine } from './withDesk';

export function withDeskFirst<T extends TaiResponder>(responder: T, desk: Pick<DeskSense, 'fact'> & Partial<Pick<DeskSense, 'prepare'>> = deskSense): T {
  const wrapped = Object.create(responder) as T;
  wrapped.respond = (text: string, context: TaiResponderContext) => {
    let lookFirst = false;
    try {
      const fact = !deskTurnIsMine(context) || lookFor(text) || lookRequest(text) || lookClarifying() ? null : desk.fact();
      const want = fact ? deskPreScreen(text, fact) : 'none';
      if (want !== 'none') {
        lookFirst = true;
        noteTurnDoing(context.currentTurnId, 'looking');
        noteTurnPath(context.currentTurnId, 'slow');
        desk.prepare?.(want);
      }
    } catch { /* getting ready never breaks a turn */ }
    return responder.respond(text, lookFirst ? { ...context, lookFirst: true } : context);
  };
  return wrapped;
}
