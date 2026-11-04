// ── triggers/nextConversation.ts (v6.8.6.3 Stage 3 Gate G) — a delivered brief, said when the owner next talks to TAI ──
// §9.2: "spoken by TAI when the owner first addresses him that day (one line plus 'Want the rest?')". When a trigger
// delivered a notice to the next conversation (the launcher keeps it until it is said):
//   · a greeting ("good morning", "hey TAI") is answered with the notice's one line + "Want the rest?";
//   · "yes" / "the rest" / "go on" right after it says the whole notice;
//   · "morning brief" / "read my brief" says it whole at any time;
//   · any other first message is answered as usual, with one short line after it saying the brief is ready.
// The notice is marked said once its line was spoken or shown. Nothing here reads anything new.
import type { TaiResponder, TaiResponderContext } from '../responder';
import { triggerNotices, consumeTriggerNotice, type TriggerNotice } from './client';

const GREETING = /^\s*(?:(?:hey|hi|hello|good (?:morning|afternoon|evening)|morning|yo)\b[\s,!.]*(?:tai\b)?|tai)[\s,!.?]*$/i;
const REST = /^\s*(?:yes|yeah|yep|sure|ok(?:ay)?|please|go on|tell me(?: the rest| more)?|the rest|what else|read (?:it|the rest)|more)\b[\s,!.?]*(?:please)?[\s!.?]*$/i;
const ASK = /\b(?:morning brief|my brief|read (?:me )?(?:my|the) brief|what'?s my brief)\b/i;

export function withTriggerNotices<T extends TaiResponder>(responder: T, deps: { notices?: () => Promise<TriggerNotice[]>; consume?: (id: string) => Promise<unknown>; refreshMs?: number } = {}): T {
  const wrapped = Object.create(responder) as T;
  let cache: { at: number; list: TriggerNotice[] } | null = null, offered: TriggerNotice | null = null;
  const reminded = new Set<string>();
  const load = async () => {
    if (cache && Date.now() - cache.at < (deps.refreshMs ?? 5 * 60_000)) return cache.list;
    try { cache = { at: Date.now(), list: await (deps.notices ?? (() => triggerNotices('next')))() }; } catch { cache = { at: Date.now(), list: [] }; }
    return cache.list;
  };
  const said = (n: TriggerNotice) => { if (cache) cache.list = cache.list.filter(x => x.id !== n.id); void (deps.consume ?? consumeTriggerNotice)(n.id).catch(() => undefined); };
  const say = (context: TaiResponderContext, text: string) => { context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: 'A trigger’s delivered notice (host rule).' }); context.onText?.(text); return text; };
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    if (offered && REST.test(text)) { const n = offered; offered = null; return say(context, n.text); }
    offered = null;
    const list = await load(); const n = list[0];
    if (n && ASK.test(text)) { said(n); return say(context, n.text); }
    if (!n || (reminded.has(n.id) && !GREETING.test(text))) return responder.respond(text, context);
    if (GREETING.test(text)) { said(n); offered = n; return say(context, `${n.headline} Want the rest?`); }
    const reply = await responder.respond(text, context);
    const line = ` (Your ${n.name.toLowerCase()} is ready: say “morning brief” to hear it.)`;
    context.onText?.(line); reminded.add(n.id);   // kept until it is actually heard ("morning brief" or a greeting)
    return `${reply}${line}`;
  };
  return wrapped;
}
