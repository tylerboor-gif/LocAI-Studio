// ── memory/observer.ts (v6.8.5 M7; v6.8.7.3 D2) — feeds TAI's memory from live local TAI sessions only ──
// Owner's finished turns (spoken or typed, v6.8.8 Gate M2) in a model-backed local mode. Rehearsals (invented dialogue), notes (no model) and remote
// voices are not learned from, matching the telemetry recorder's rule. Everything is queued off the event path.
//   · "Remember…" is learned at once (learner.ts): a core memory.
//   · When TAI's reply used a recalled memory, the owner's next turn decides: a correction fixes or deletes it on the spot;
//     anything else lets it stand, which reinforces a noticed memory (usage.ts).
//   · When the session ends, its turns go to the Mac-side noticer, which reads the owner's own words once the Mac is idle
//     and keeps the session's summary as an episode. Turns made from a private source are marked and never read.
import type { TaiSessionEvent, TaiSessionMode, TaiSessionV1, TaiVoiceUnsure } from '../sessionProtocol';
import { learnFromTurn, saverRead, saverWaits } from './learner';
import { memoryUsed, memoryCorrect, memorySessionEnded, memorySessionActive, type EndedSession } from './client';
import { takeRecall, usedMemories, correctionOf, correctedMemory, noteUsedForNext, peekWhich, takeWhich } from './usage';
import { effectiveRestrictions } from '../sourcePolicy';
import { deliveredText } from '../brains/appleBrain';
import { scheduleHandoverNote } from './handoverNote';
import { summaryToSave, takeRollingSummary, leftOutTurns, wordless, actionNotDone, cutOffReply, notDoneExchanges } from './rollingSummary';
import { isEchoOfReply, lastReplyBefore, echoStats } from './echo';
import { keptInTurn, keepLive } from './keepTold';

/** v6.8.8.4 A3 (was G3 (b) for a turn the browser's bound closed): any spoken turn may still have the rest of his
 *  sentence joined to it (appleSpeechAdapter.ts CONTINUATION_MS after her reply is audible, or LATE_JOIN_MS after a reply
 *  of which nothing was heard). Its live lesson waits this long and reads the turn as it then stands, so memory learns
 *  from the whole sentence, never a fragment; a turn joined into the one before it is read there. A turn the voice layer
 *  was unsure of (B1: `voiceTiming.unsure`) is not learned from. The noticer reads the ended session's turns. */
export const SPOKEN_TURN_SETTLE_MS = 6000;

export const LEARNING_MODES: ReadonlySet<TaiSessionMode> = new Set(['qwen-apple', 'apple-intelligence', 'qwen-local', 'qwen-text', 'macgpt']);

type EndedTurn = EndedSession['turns'][number] & { /** her words came from LocAI's source: replaced as they are sent (`asKept`) */ fromCode?: true };
/** v6.8.8.13 s5 (Gate A): an answer made from LocAI's own source is not kept word for word: the source is read live, a saved line of it goes stale, and
 *  a brain that may not see the source would be told it from memory. What is kept is that he asked, and that she answered from it.
 *  Put in last: her real words are what an echo of them, and a reply with no words at all, are told by. */
export const CODE_ANSWER_KEPT = "Answered him from LocAI's own source code, read at that moment. It can be read again.";
const asKept = ({ fromCode, ...t }: EndedTurn): EndedSession['turns'][number] => (fromCode ? { ...t, text: CODE_ANSWER_KEPT } : t);
/** Each turn's delivered words, and whether a private source touched it (every turn, echoes included). */
function endedTurns(s: TaiSessionV1): EndedTurn[] {
  const eff = effectiveRestrictions(s.turns);
  return s.turns.map(t => { const unsure = unsureOf(t); return { id: t.id, role: t.role, text: deliveredText(t).slice(0, 4000), ...(t.role === 'assistant' && t.paidSources?.includes('locaiCode') ? { fromCode: true as const } : {}), ...((eff.get(t.id) ?? []).length || (t.role === 'assistant' && t.route?.desktopRead?.ok) /* v6.8.8.10 s2 (Gate A): what he copied or has open is data, never his statement */ ? { restricted: true } : {}), ...(unsure ? { unsure } : {}), ...(t.role === 'user' && keptInTurn(t.id) ? { kept: true as const } : {}) }; }).filter(t => t.text);
}
/** v6.8.8.4 B1: why the voice layer was unsure of a turn of Ty's, from the turn's own record (appleSpeechAdapter sets it
 *  on voiceTiming); such a turn is not noticed on the Mac (noticer.mjs). Never from its words. */
export function unsureOf(t: TaiSessionV1['turns'][number]): TaiVoiceUnsure | null {
  return t.role === 'user' ? t.transcriptionReceipt?.voiceTiming?.unsure ?? null : null;
}
/** What a summary, the noticer and the handover leave out: echoes and wordless turns, and (C4) exchanges not done. */
const leftOutOf = (s: TaiSessionV1, turns: EndedTurn[]) => new Set([...leftOutTurns(turns, t => t.text), ...notDoneExchanges(s.turns, t => t.role === 'assistant' && (actionNotDone(t.route) || cutOffReply(t)))]);   // s9 (0.5)
/** v6.8.7.5 Gate A (item 5): the user turns that are TIA's previous reply heard back (echo.ts), by id. */
export function echoTurnIds(turns: ReadonlyArray<Pick<EndedTurn, 'id' | 'role' | 'text'>>): Set<string> {
  const out = new Set<string>();
  let reply: string | null = null;
  for (const t of turns) { if (t.role === 'assistant') reply = t.text; else if (isEchoOfReply(t.text, reply)) out.add(t.id); }
  return out;
}
/** What the noticer is given: each turn's delivered words, and whether a private source touched it. A user turn that is
 *  her own reply heard back (an echo) is left out: it is not Ty's, so nothing is noticed from it (Gate A, item 5).
 *  v6.8.8 close (F16, F13): so is a wordless user turn, and every reply that answered either (rollingSummary.ts
 *  leftOutTurns): the episode summary is made from what is given here, so it never holds them either. */
/** v6.8.8.9 s2 (C4): the replies of a session whose action was not done (rollingSummary.ts actionNotDone), by id. */
export const notDoneIds = (s: TaiSessionV1): Set<string> => new Set(s.turns.filter(t => t.role === 'assistant' && actionNotDone(t.route)).map(t => t.id));
export function endedSession(s: TaiSessionV1, turns: EndedTurn[] = endedTurns(s), leftOut: ReadonlySet<string> = leftOutOf(s, turns)): EndedSession {
  return { sessionId: s.sessionId, mode: s.mode, startedAt: s.startedAt ?? Date.now(), ...(s.replay ? { replay: true as const } : {}), turns: turns.filter(t => !leftOut.has(t.id)).map(asKept) };   // S1: the noticer skips a replay by its mark
}

export interface MemoryObserverDeps { learn?: typeof learnFromTurn; used?: typeof memoryUsed; correct?: typeof memoryCorrect; ended?: typeof memorySessionEnded; active?: typeof memorySessionActive;
  /** v6.8.7.4 D3: rewrite TAI's handover note in idle time once the conversation's summary is saved. */
  handover?: () => Promise<unknown> }
export function createMemoryObserver(learnOrDeps: typeof learnFromTurn | MemoryObserverDeps = learnFromTurn) {
  const d: MemoryObserverDeps = typeof learnOrDeps === 'function' ? { learn: learnOrDeps } : learnOrDeps;
  const learn = d.learn ?? learnFromTurn, used = d.used ?? memoryUsed, correct = d.correct ?? memoryCorrect, ended = d.ended ?? memorySessionEnded, active = d.active ?? memorySessionActive, handover = d.handover ?? (() => scheduleHandoverNote());
  const seen = new Set<string>(), sent = new Set<string>();
  /** v6.8.8.4 A3: turns of his joined into the turn before them (user.joined): their words are learned with that turn. */
  const joinedAway = new Set<string>();
  /** v6.9 s6: his turns read before their seconds were over. */
  const early = new Set<string>();
  /** Memories each reply used, under the reply's turn id, waiting for the owner's next turn.
   *  v6.8.8.6 session 4B: was one slot, the last reply's. A spoken turn is read SPOKEN_TURN_SETTLE_MS (6 s) after it, and
   *  her reply to it usually completes sooner and overwrote the slot (with nothing, when it recalled nothing), so his
   *  spoken correction found no used memory and changed nothing. Now his turn takes what the reply just before it used. */
  type Pending = { ids: string[]; items: Array<{ id: string; text: string }>; turnId: string };
  const pendingByReply = new Map<string, Pending>();
  const takePending = (s: TaiSessionV1, userTurnId: string): Pending | null => {
    const at = s.turns.findIndex(t => t.id === userTurnId);
    const reply = (at > 0 ? s.turns.slice(0, at) : at === -1 ? s.turns : []).filter(t => t.role === 'assistant').at(-1);
    const p = reply ? pendingByReply.get(reply.id) ?? null : null;
    if (reply) pendingByReply.delete(reply.id);
    return p;
  };
  /** G3 (b): the session as of the latest event (a capped turn's lesson reads its text from here once the join window ends). */
  let latest: TaiSessionV1 | null = null;
  /* v6.8.8.6 session 6B (C3): while a keep wording is live (memory/keepTold.ts keepLive), she may keep his turn herself
     before her reply to it, so its lesson waits for that reply (or his next turn, or the end of the conversation) and is
     skipped when she kept it (keptInTurn): never kept twice. Under n1a (live) every lesson runs at once, as before. */
  const answeredTurns = new Set<string>(), afterReply = new Map<string, () => void>();
  const runWaiting = (only?: string) => { for (const [id, f] of [...afterReply]) if (!only || id === only) { afterReply.delete(id); f(); } };
  const later = (f: () => Promise<unknown>) => { setTimeout(() => { void f().catch(() => undefined); }, 0); };   // never on the event path; a failure loses only that lesson
  return {
    observe(e: TaiSessionEvent, s: TaiSessionV1): void {
      latest = s;
      if (!LEARNING_MODES.has(s.mode)) return;
      if (e.type === 'session.connected') { later(() => active(true)); return; }
      if (e.type === 'session.stopped') {
        runWaiting();
        pendingByReply.clear();
        if (sent.has(s.sessionId)) return;
        sent.add(s.sessionId); if (sent.size > 50) sent.delete(sent.values().next().value!);
        // Decision J (Checkpoint A): the rolling summary made during the conversation is what gets saved, when it may be.
        const all = endedTurns(s), echo = echoTurnIds(all), leftOut = leftOutOf(s, all);   // C4: a not-done exchange is left out of the summary too
        echoStats.ended += echo.size;
        const closed = endedSession(s, all, leftOut), rolling = summaryToSave(takeRollingSummary(), all.map(t => (t.fromCode ? { ...t, restricted: true } : t)), undefined, leftOut);   // nor a summary made over such an answer
        const session: EndedSession = rolling ? { ...closed, summary: rolling } : closed;
        /* v6.8.8.8 s1 (B1): no handover note is written from a conversation of the replay (its session's mark). The
           noticer is still told it ended: the launcher's replay window skips it and counts the skip. */
        later(async () => { await active(false); if (session.turns.some(t => t.role === 'user')) { await ended(session); if (!s.replay) void handover().catch(() => undefined); } });
        return;
      }
      if (e.type === 'response.completed') {
        /* v6.8.8.6 session 4 (D2): the reply takes its own turn's recall only (the user turn it answers: the last one of
           his before it), never whichever recall came last. */
        const at = s.turns.findIndex(t => t.role === 'assistant' && t.responseId === e.responseId), reply = at >= 0 ? s.turns[at] : undefined;
        const asked = at > 0 ? [...s.turns.slice(0, at)].reverse().find(t => t.role === 'user') : undefined;
        if (asked) { answeredTurns.add(asked.id); if (answeredTurns.size > 500) answeredTurns.delete(answeredTurns.values().next().value!); runWaiting(asked.id); }   // 6B C3
        const recall = takeRecall(asked?.id);
        if (!recall || !reply || reply.role !== 'assistant') { noteUsedForNext(s.sessionId, null); return; }
        // v6.8.8 close (F16): a reply to an echo or a wordless turn leaves nothing for his next turn to reinforce or correct.
        if (leftOutTurns(s.turns, deliveredText).has(reply.id)) { noteUsedForNext(s.sessionId, null); return; }
        const usedNow = usedMemories(reply.generatedText, recall.items);
        const confirmed = usedNow.find(m => m.confirm);
        if (confirmed) later(() => used([confirmed.id], { confirmed: true, turnRef: recall.turnId, sessionStartedAt: s.startedAt, sessionId: s.sessionId }));
        const open = usedNow.filter(m => m.tier !== 'core');
        // D2: the use, its reinforcement or its correction belongs to the turn the memory was used on (recall.turnId).
        const pending = open.length ? { ids: open.map(m => m.id), items: open, turnId: recall.turnId } : null;
        if (pending) { pendingByReply.set(reply.id, pending); while (pendingByReply.size > 20) pendingByReply.delete(pendingByReply.keys().next().value!); }
        noteUsedForNext(s.sessionId, pending ? { turnId: pending.turnId, items: pending.items.map(m => ({ id: m.id, text: m.text })) } : null);   // 4B C4: for askWhich.ts
        return;
      }
      /* v6.8.8 Gate M2 (item 2): a typed turn counts like a spoken one. Cause (Ty's typed "Remember that my studio
         monitors are Mackie Thump Pro XLs" made no memory): only `user.final` (voice) was handled, and typed turns emit
         `user.typed`, so nothing typed was ever learned, reinforced or corrected. A paired device's turns reach the
         conversation typed (origin/turnOrigin.ts; it has no spoken path of its own), so they are handled the same.
         Scripted runs (the speed check types through the composer) stay skipped by the launcher's windows: TAI's own put,
         reinforcement, and now a correction (sessionStartedAt) from a scripted conversation are refused there. */
      if (e.type === 'user.joined') { joinedAway.add(e.turnId); if (joinedAway.size > 200) joinedAway.delete(joinedAway.values().next().value!); return; }
      if (e.type === 'user.final' && e.revision && early.has(e.turnId)) { later(() => learn(e.turnId, e.text)); return; }   // v6.9 s6: saved at once for her reply, and he went on: saved again as it is now, in its place
      if ((e.type !== 'user.final' && e.type !== 'user.typed') || seen.has(e.turnId)) return;
      seen.add(e.turnId); if (seen.size > 500) seen.delete(seen.values().next().value!);
      if (e.type === 'user.final' || e.spoken) {   // v6.9 s6 (B2): a sentence said into his iPhone may still go on, as one at the Mac may: learned from once it is whole
        const turnId = e.turnId;
        /* v6.9 s6 (C1.3): her reply may say that it is kept long before these seconds are over; then it is read there and then (learner.ts savedOnTurn), by the same rules. */
        let done = false;
        const read = () => {
          if (done) return; done = true; clearTimeout(timer); saverRead(turnId);
          if (joinedAway.has(turnId)) return;   // joined into the turn before it (user.joined): learned there
          const now = Array.isArray(latest?.turns) ? latest!.turns.find(t => t.id === turnId) : undefined;
          const turn = now?.role === 'user' ? now : null;
          if ((turn?.transcriptionReceipt?.voiceTiming ?? (e.type === 'user.final' ? e.voiceTiming : undefined))?.unsure) return;
          heard(turnId, turn?.text ?? e.text, latest ?? s);
        };
        const timer = setTimeout(read, SPOKEN_TURN_SETTLE_MS);
        saverWaits(turnId, () => { early.add(turnId); if (early.size > 100) early.delete(early.values().next().value!); read(); });
        return;
      }
      heard(e.turnId, e.text, s);
    },
  };
  /** One finished turn of his: an echo or a wordless turn is skipped; a used memory waiting on it is reinforced or corrected; then it is learned from. */
  function heard(turnId: string, turnText: string, s: TaiSessionV1) {
      const e = { turnId, text: turnText };
      /* v6.8.7.5 Gate A (item 5): her own reply heard back is not Ty's turn. Cause (Ty's check, echo cancellation off):
         the reply came back as his turn 1.6 s after it played and was noticed as his commitment. An echo of her last
         reply (echo.ts: measured word-order overlap, not a word list) is not learned from and does not decide a used
         memory; that waits for his own next turn. Counted, never kept as text. */
      if (isEchoOfReply(e.text, lastReplyBefore(s.turns, e.turnId, deliveredText))) { echoStats.live++; return; }
      // v6.8.8 close (F13): a turn with no words ("." from the recognizer) is never learned from, and decides no used memory.
      if (wordless(e.text)) return;
      // 6B C3: under a keep wording, the rest waits for her reply to this turn; a turn she kept herself is not learned again.
      if (!keepLive() || answeredTurns.has(e.turnId)) { if (!keptInTurn(e.turnId)) lesson(e, s); return; }
      runWaiting();   // an earlier turn of his that got no reply: its lesson runs now
      afterReply.set(e.turnId, () => { if (!keptInTurn(e.turnId)) lesson(e, s); });
  }
  /** His turn's lesson: a used memory waiting on it is reinforced or corrected; then it is learned from. */
  function lesson(e: { turnId: string; text: string }, s: TaiSessionV1) {
      const text = e.text, was = takePending(s, e.turnId);
      /* v6.8.8.6 session 4B (Gate C4): she asked which memory his correction meant (askWhich.ts). His next turn answers:
         the memory his words single out gets the correction; when they still single out none, nothing changes and the
         store records "Not sure which" as before. His answer is not something to remember. */
      const which = peekWhich(s.sessionId);
      if (which && which.askedOn !== e.turnId) {
        takeWhich(s.sessionId);
        const target = correctedMemory(text, which.items);
        if (target) later(() => correct(target.id, which.replacement, which.usedOn, s.startedAt, { sessionId: s.sessionId, heardOn: e.turnId }));
        else later(() => correct(null, null, which.usedOn, s.startedAt, { sessionId: s.sessionId, heardOn: e.turnId, unclear: which.items.map(m => m.id) }));
        return;
      }
      if (was) {
        const c = correctionOf(text);
        /* v6.8.8.6 session 4 (D3). Before: a correction went to the first memory the reply used (or the one confirmed in
           passing), whatever his words were about. Now it goes to the one his words are about (memoryUse.mjs
           correctionTarget); when they do not single one out, none is changed and the store records that it was unclear
           which (`correctionUnclear`), with the candidates. Never all of them, never the first. */
        if (c) {
          const target = correctedMemory(c.kind === 'replace' ? `${c.replacement} ${text}` : text, was.items);
          if (target) later(() => correct(target.id, c.kind === 'replace' ? c.replacement : null, was.turnId, s.startedAt, { sessionId: s.sessionId, heardOn: e.turnId }));
          else if (peekWhich(s.sessionId)?.askedOn !== e.turnId) later(() => correct(null, null, was.turnId, s.startedAt, { sessionId: s.sessionId, heardOn: e.turnId, unclear: was.ids }));   // 4B C4: she asked which; his answer decides
          return;   // a correction is not also something to remember
        }
        later(() => used(was.ids, { reinforce: true, turnRef: was.turnId, sessionStartedAt: s.startedAt, sessionId: s.sessionId }));   // v6.8.8 Gate M: a scripted conversation reinforces nothing
      }
      later(() => learn(e.turnId, text));
  }
}
