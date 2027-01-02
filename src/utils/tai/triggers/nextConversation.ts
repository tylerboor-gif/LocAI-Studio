// Prepared notices are host data, never prompt instructions. Reminders lead the answer; briefs are retrieved explicitly
// or offered on a greeting. Consumption follows actual text display / reported spoken range, not model generation.
// v6.8.8.6 session 6C (K2): the reminder bridge of session 2 (B5) is gone. It asked the answering brain for a sentence of
// its own and a marker; Apple's light session kept that reply in its own transcript and wrote the same sentence and the
// marker on the next two turns, with no reminder due (tai-mxdntxji). A due reminder is LocAI's line first, word for word,
// marked as LocAI's (`route.host`), then her answer. No brain is asked to write anything for it, and neither the reminder
// nor a marker enters a brain's prompt or transcript.
import { timedWait } from '../telemetry/turnTimings';
import type { TaiResponder, TaiResponderContext } from '../responder';
import { triggerNotices, consumeTriggerNotice, presentTriggerNotice, type TriggerNotice } from './client';
import { heldNotice } from '../standing/startBrief';   // v6.8.8.9 s5 (B1)
import { hostFact } from '../hostText';
import { replayRunning } from '../telemetry/replayGate';
import { personaNamePattern } from '../personaRecord';
/* v6.9 s5 (Gate B3). Cause: this rule knew her by the system's old name alone, so "Good morning, TIA" was no greeting and the morning
   brief stayed unsaid. Her names, as he says or types them and as the recognizer writes them, are the persona record's. */
const HER = personaNamePattern();
const GREETING = new RegExp(`^\\s*(?:(?:hey|hi|hello|good (?:morning|afternoon|evening)|morning|yo)\\b[\\s,!.]*(?:(?:${HER})\\b)?|${HER})[\\s,!.?]*$`, 'i');
const REST = /^\s*(?:yes|yeah|yep|sure|ok(?:ay)?|please|go on|tell me(?: the rest| more)?|the rest|what else|read (?:it|the rest)|more)\b[\s,!.?]*(?:please)?[\s!.?]*$/i;
const ASK = /\b(?:morning brief|my brief|read (?:me )?(?:my|the) brief|what'?s my brief)\b/i;
/* v6.8.6.4 Gate 4 (#96): an automation's outcome is spoken only when the owner asks for it or greets TIA. */
const UPDATES = /\b(?:any (?:updates|news)|what(?:'?s| is) (?:waiting|pending)|anything (?:waiting|pending|new)|what did my (?:automations?|triggers?) do|automation (?:updates|status))\b/i;
/** The reminder as LocAI shows it inside her reply. Pure. */
export const reminderBlock = (text: string) => `Reminder: ${text.trim()}`;
/** The record a notice this wrapper says whole carries (route.reason): how it knows its own turns. */
export const NOTICE_REASON = 'A prepared automation notice (host rule; no inference).';
/** The longest a turn waits for the list of prepared notices (ms). */
export const NOTICE_WAIT_MS = 150;
/* v6.8.8.8 s2 (S4). Cause (Ty's 22:19 replay, a1): "Reminder: Boss, you said: 'Stretch your legs.' …" led the replay's
   first answer. Session 5's U3 held her speak-ups (telemetry/replayGate.ts), but a reminder due "in the next
   conversation" is not a speak-up: it leads her first answer of a conversation, here, and the replay's first sentence
   was that answer. While the replay runs this wrapper offers nothing of his (no reminder, status or brief is presented
   or consumed), so each stays pending and leads his next real conversation after the replay. The replay's one mark is
   read here, as it is everywhere else. */
export function withTriggerNotices<T extends TaiResponder>(responder: T, deps: { notices?: () => Promise<TriggerNotice[]>; consume?: (id: string, basis?: string) => Promise<unknown>; present?: (id: string) => Promise<unknown>; refreshMs?: number; now?: () => number; waitMs?: number; /** S4 */ replay?: () => boolean } = {}): T {
  const wrapped = Object.create(responder) as T;
  let cache: { at: number; list: TriggerNotice[] } | null = null, offered: TriggerNotice | null = null;
  const consumed = new Set<string>();
  let loading: Promise<TriggerNotice[]> | null = null;
  const fetchNow = (): Promise<TriggerNotice[]> => loading ??= (async () => {
    try { cache = { at: Date.now(), list: await (deps.notices ?? (() => triggerNotices('next')))() }; } catch { cache ??= { at: Date.now(), list: [] }; }
    return cache.list;
  })().finally(() => { loading = null; });
  /* Checkpoint A (C4): the list was fetched from the launcher on every turn and the turn waited for it (9.4 s once, with
     the Desk Lab running). A turn now waits at most NOTICE_WAIT_MS: it takes the list as last read (read when the
     conversation was prepared and after every turn) and the fresh read finishes behind it. A notice that arrives late
     leads the next turn instead of this one; it is never lost (only a durable consume removes it). */
  const load = async () => {
    if (cache && Date.now() - cache.at < (deps.refreshMs ?? 0)) return cache.list;
    const fresh = fetchNow(), kept = cache?.list ?? [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const got = await Promise.race([fresh, new Promise<null>(r => { timer = setTimeout(() => r(null), deps.waitMs ?? NOTICE_WAIT_MS); })]);
    clearTimeout(timer);
    return got ?? kept;
  };
  const inner = responder.prepare?.bind(responder);
  if (inner) wrapped.prepare = async (signal: AbortSignal) => { void fetchNow(); return inner(signal); };   // read once before the first turn, never awaited
  const brief = (n: TriggerNotice) => n.kind === 'brief' || n.triggerId === 'trg-morning-brief';
  /* Only an owner reminder (or a legacy notice with no kind) leads an unrelated answer. A `status` notice never does. */
  const status = (n: TriggerNotice) => n.kind === 'status';
  const full = (n: TriggerNotice) => brief(n) ? n.text.replace(/^Good (?:morning|afternoon|evening)[.!]\s*/i, 'Here is your prepared brief. ') : n.text;
  function present(n: TriggerNotice, text: string, context: TaiResponderContext) {
    void (deps.present ?? presentTriggerNotice)(n.id).catch(() => undefined);
    const delivered = (basis: 'spoken' | 'text-shown') => {
      if (context.signal?.aborted || consumed.has(n.id)) return;
      // Only a successful durable consume suppresses later delivery. A failed write stays pending.
      void (deps.consume ?? consumeTriggerNotice)(n.id, basis).then(() => { consumed.add(n.id); if (cache) cache.list = cache.list.filter(x => x.id !== n.id); }).catch(() => undefined);
    };
    if (context.onDelivery) context.onDelivery(text, delivered);
    else delivered('text-shown'); // direct text responder (no audio transport)
  }
  /* v6.8.8.2 Gate C (C2): the stored turn says this text is LocAI's (route.host), so no later history path (another
     conversation's carried turns, Apple's catch-up, Qwen's history, the cloud prompt, the noticer and the handover note)
     gives it to a model as something said. (`presentedTexts`, a list in this responder's memory, is gone: v6.8.8.8 s5 H2.) */
  const kindOf = (n: TriggerNotice): 'brief' | 'status' | 'reminder' => (brief(n) ? 'brief' : status(n) ? 'status' : 'reminder');
  const say = (n: TriggerNotice, text: string, context: TaiResponderContext) => {
    present(n, text, context); context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: NOTICE_REASON, host: { kind: kindOf(n), whole: true } }); context.onText?.(text); return text;
  };
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    if ((deps.replay ?? replayRunning)()) { offered = null; return responder.respond(text, context); }   // S4: nothing of his during a replay
    if (offered && REST.test(text)) { const n = offered; offered = null; return say(n, full(n), context); }
    offered = null;
    // C1: a look at the desk takes the list as last read and never waits for a fresh one.
    const list = (context.lookFirst ? (void fetchNow(), cache?.list ?? []) : await timedWait(context.currentTurnId, 'automation-notices', load())).filter(n => !consumed.has(n.id) && !heldNotice(n.id) /* s5 (B1): the start brief shows it */ && (!n.expiresAt || n.expiresAt > (deps.now?.() ?? Date.now())));
    const greeting = GREETING.test(text);
    const n = ASK.test(text) ? list.find(brief)
      : UPDATES.test(text) ? list.find(status) ?? list.find(n => !brief(n))
      : list.find(n => !brief(n) && !status(n)) ?? (greeting ? list.find(status) ?? list.find(brief) : undefined);
    if (context.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (n && ASK.test(text)) return say(n, full(n), context);
    if (n && status(n) && UPDATES.test(text)) return say(n, n.text, context);
    if (n && GREETING.test(text)) {
      if (brief(n)) { offered = n; return say(n, `${n.headline.replace(/^Good (?:morning|afternoon|evening)[.!]\s*/i, '')} Want the rest?`, context); }
      return say(n, n.text, context);
    }
    /* v6.8.8.8 s5 (H1, H2). Cause (Ty's conversation of 12-11 on Claude: every request carried his messages only, and
       "Open Chrome and Google projectors." made Claude set a timer): this wrapper, outside every brain, handed the turn a
       history rendered for models (hostText.modelHistory), which leaves out every reply that is wholly LocAI's line. A Mac
       command the deep brain ran is exactly such a reply (mac/commands.ts: `host` whole, `macCommand.steps`), so the deep
       history (turn/deepHistory.ts), the one place that writes it as her earlier call with its result, never saw it; the
       request carried his sentences and none of her turns. Rendering a history for a model is each reader's own work
       (deepHistory.ts, Apple's catch-up and the exchange readers through appleBrain.deliveredText, the cloud prompt, the
       carried thread: all read through modelTurn). This wrapper now leaves the history whole and takes out only its own
       notices, by its own record of them (NOTICE_REASON); a reminder said before her answer keeps its mark (`leadChars`),
       which every reader cuts. */
    const history = (context.history ?? []).filter(t => t.role !== 'assistant' || t.route?.reason !== NOTICE_REASON);
    if (!n || brief(n) || status(n)) return responder.respond(text, { ...context, history });
    // K2: LocAI's line first (before the model runs, so a long answer cannot bury it), then her answer as she writes it.
    const block = `${reminderBlock(n.text)}\n\n`;
    present(n, block.trim(), context);
    context.onRoute?.(hostFact({ kind: kindOf(n), leadChars: block.length }));   // C2: the lead is LocAI's, the rest hers
    context.onText?.(block);
    const answer = await responder.respond(text, { ...context, history });
    return `${block}${answer}`;
  };
  return wrapped;
}
