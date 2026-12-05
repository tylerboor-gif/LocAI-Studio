// Prepared notices are host data, never prompt instructions. Reminders lead the answer; briefs are retrieved explicitly
// or offered on a greeting. Consumption follows actual text display / reported spoken range, not model generation.
// v6.8.8.6 session 2 (Gate B5): a reminder no longer cuts in before she has said a word. She acknowledges Ty and bridges in
// her own words (her brain writes it: the turn's `leadIn` line asks for one short sentence and a marker, and carries no
// reminder text), then LocAI gives the reminder exactly, marked as LocAI's (`route.host` with `leadAt`), then she answers.
// The reminder text never reaches a model. A brain that writes no marker within LEAD_MAX_CHARS (or one with no leadIn,
// such as a cloud lane) gets the reminder first, as before: the reminder is never lost or reworded.
import { timedWait } from '../telemetry/turnTimings';
import type { TaiResponder, TaiResponderContext } from '../responder';
import { triggerNotices, consumeTriggerNotice, presentTriggerNotice, type TriggerNotice } from './client';
import { hostFact, modelHistory } from '../hostText';
const GREETING = /^\s*(?:(?:hey|hi|hello|good (?:morning|afternoon|evening)|morning|yo)\b[\s,!.]*(?:tai\b)?|tai)[\s,!.?]*$/i;
const REST = /^\s*(?:yes|yeah|yep|sure|ok(?:ay)?|please|go on|tell me(?: the rest| more)?|the rest|what else|read (?:it|the rest)|more)\b[\s,!.?]*(?:please)?[\s!.?]*$/i;
const ASK = /\b(?:morning brief|my brief|read (?:me )?(?:my|the) brief|what'?s my brief)\b/i;
/* v6.8.6.4 Gate 4 (#96): an automation's outcome is spoken only when the owner asks for it or greets TIA. */
const UPDATES = /\b(?:any (?:updates|news)|what(?:'?s| is) (?:waiting|pending)|anything (?:waiting|pending|new)|what did my (?:automations?|triggers?) do|automation (?:updates|status))\b/i;
/** v6.8.8.6 B5: where LocAI puts the reminder in her reply, and the turn's line that asks her for the bridge. */
export const REMINDER_MARK = '[[reminder]]';
export const REMINDER_LEAD_LINE = `A reminder Ty set is due now. LocAI shows it to him word for word where you write ${REMINDER_MARK}. Begin with one short sentence of your own that acknowledges what Ty just said and tells him you have a reminder for him first; then write ${REMINDER_MARK} on its own; then answer Ty. Do not repeat or reword the reminder.`;
/** Her bridge is short: no marker within this many characters means none is coming, and the reminder leads as before. */
export const LEAD_MAX_CHARS = 280;
/** The reminder as LocAI shows it inside her reply. Pure. */
export const reminderBlock = (text: string) => `Reminder: ${text.trim()}`;
/** The longest a turn waits for the list of prepared notices (ms). */
export const NOTICE_WAIT_MS = 150;
export function withTriggerNotices<T extends TaiResponder>(responder: T, deps: { notices?: () => Promise<TriggerNotice[]>; consume?: (id: string, basis?: string) => Promise<unknown>; present?: (id: string) => Promise<unknown>; refreshMs?: number; now?: () => number; waitMs?: number } = {}): T {
  const wrapped = Object.create(responder) as T;
  let cache: { at: number; list: TriggerNotice[] } | null = null, offered: TriggerNotice | null = null;
  const consumed = new Set<string>(), presentedTexts: string[] = [];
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
    presentedTexts.push(text); if (presentedTexts.length > 30) presentedTexts.shift();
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
     gives it to a model as something said. `presentedTexts` alone lived in this responder's memory and ended with it. */
  const kindOf = (n: TriggerNotice): 'brief' | 'status' | 'reminder' => (brief(n) ? 'brief' : status(n) ? 'status' : 'reminder');
  const say = (n: TriggerNotice, text: string, context: TaiResponderContext) => {
    present(n, text, context); context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason: 'A prepared automation notice (host rule; no inference).', host: { kind: kindOf(n), whole: true } }); context.onText?.(text); return text;
  };
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    if (offered && REST.test(text)) { const n = offered; offered = null; return say(n, full(n), context); }
    offered = null;
    // C1: a look at the desk takes the list as last read and never waits for a fresh one.
    const list = (context.lookFirst ? (void fetchNow(), cache?.list ?? []) : await timedWait(context.currentTurnId, 'automation-notices', load())).filter(n => !consumed.has(n.id) && (!n.expiresAt || n.expiresAt > (deps.now?.() ?? Date.now())));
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
    // A consumed host brief must not become conversational memory for an unrelated read. Remove only known notice
    // content from this responder's own history; ordinary conversation and other memory contracts stay intact.
    const history = modelHistory(context.history).filter(t => t.role !== 'assistant' || !t.route?.reason?.includes('prepared automation notice')).map(t => {
      if (t.role !== 'assistant') return t;
      let generatedText = t.generatedText; for (const prefix of presentedTexts) if (generatedText.startsWith(prefix)) generatedText = generatedText.slice(prefix.length).trim();
      return { ...t, generatedText, heardText: generatedText ? t.heardText : '' };
    }).filter(t => t.role !== 'assistant' || !!t.generatedText);
    if (!n || brief(n) || status(n)) return responder.respond(text, { ...context, history });
    // B5: her bridge, then the reminder (exact, LocAI's), then her answer. Her text is held only until the marker or
    // LEAD_MAX_CHARS, so a brain without a bridge still has the reminder first.
    const block = `${reminderBlock(n.text)}\n\n`;
    let held = '', placed: { bridge: string } | null = null, fresh = false;   // fresh: nothing of her answer shown since the block
    const emit = context.onText;
    const place = (bridge: string) => {
      placed = { bridge };
      const lead = bridge ? `${bridge} ` : '';
      present(n, block.trim(), context);
      context.onRoute?.(hostFact({ kind: kindOf(n), leadChars: block.length, ...(lead ? { leadAt: lead.length } : {}) }));   // C2: only the reminder is LocAI's
      emit?.(`${lead}${block}`); fresh = true;
    };
    const clean = (t: string) => t.split(REMINDER_MARK).join('');
    const take = (delta: string) => {
      if (placed) { let d = clean(delta); if (fresh) d = d.replace(/^\s+/, ''); if (d) { fresh = false; emit?.(d); } return; }
      held += delta;
      const i = held.indexOf(REMINDER_MARK);
      if (i >= 0) { const rest = clean(held.slice(i + REMINDER_MARK.length)).replace(/^\s+/, ''); place(held.slice(0, i).trim()); if (rest) { fresh = false; emit?.(rest); } return; }
      if (held.length > LEAD_MAX_CHARS) { const all = clean(held).replace(/^\s+/, ''); place(''); if (all) { fresh = false; emit?.(all); } }
    };
    const answer = await responder.respond(text, { ...context, history, leadIn: REMINDER_LEAD_LINE, onText: take });
    // The reply as a whole, the same way (a brain that did not stream, or ended before the marker).
    // A bridge is only what came before a marker within LEAD_MAX_CHARS; otherwise her whole reply follows the reminder.
    const i = answer.indexOf(REMINDER_MARK);
    const streamed = placed as { bridge: string } | null;
    const bridge = streamed ? streamed.bridge : i >= 0 && i <= LEAD_MAX_CHARS ? answer.slice(0, i).trim() : '';
    const after = clean(bridge && i >= 0 ? answer.slice(i + REMINDER_MARK.length) : answer).trim();
    if (!streamed) { place(bridge); if (after) emit?.(after); }
    return `${bridge ? `${bridge} ` : ''}${block}${after}`;
  };
  return wrapped;
}
