// ── telemetry/speedScript.ts (v6.8.7.4 D0; reworked at Owner Checkpoint A, P1/P2) — fixed sentences through the real conversation ──
// The script (scripts/probe/onit-script.json) is typed one sentence after another through the same path as the composer
// (routing, the models, memory, the voice), so each leaves an ordinary turn record. Ty starts a part from Health; the
// probe part then reads those records by the script's exact sentences and posts numbers only. Nothing runs by itself,
// and Stop ends it (house rule 3).
//
// Two parts, run separately (Checkpoint A: one run took 30 minutes and lost three probe steps):
//   · `speed`: fifteen sentences (light, thinking, follow-up, two Apple is known to refuse).
//   · `continuity`: one sentence, then the check ends the conversation, types a second sentence (a typed turn with no
//     conversation open starts one, within four hours, so it should carry the first: memory/thread.ts) and ends that one
//     too, so TIA's handover note is written in idle time.
// Pacing (corrective round 2, Q1; the Checkpoint A pacing typed the next sentence while Qwen's warm read of the last
// one was still running, so every turn of the check was measured back to back): once an answer's first sound has played
// and its text is complete, the check ends that reply (the host marks it `script-ended`, which is not counted as a reply
// that was never heard), waits until the voice has stopped and Qwen's warm read has finished, and then two more seconds.
// The text must be complete first: the warm read is of the finished reply, so a reply ended earlier leaves none to wait
// for. The receipt reports the check's turns (after the pause) beside the week's real back-to-back turns.
//
// v6.8.8.7 session 1 (Gate R, R2): a third kind of part, `replay`: the conversation replay (scripts/probe/replay-script.json,
// TIA › Check-up › Conversation replay). Its sentences carry a `conversation`: a new value ends the conversation open
// before it first (as Ty's Stop does), so each conversation starts fresh; the first sentence ends any conversation already
// open, and the last conversation is ended when the part ends. She speaks each answer whole: the check waits for the reply
// to finish (not only its first sound), then for the voice and the warm read, then two seconds. Its memory window is a
// `replay` window (memory.mjs: his explicit "remember…" is kept inside it and removed when it closes).
import script from '../../../../scripts/probe/onit-script.json';
import replayScript from '../../../../scripts/probe/replay-script.json';
import { openNow } from '../../launcherPool';
import { loadHandoverNote } from '../memory/handoverNote';
import { memoryScriptedClose, memoryScriptedOpen } from '../memory/client';

/** `thinking` (v6.8.7.4, the close): the speed part's light and thinking sentences only, in their order (each thinking
 *  sentence still follows a light one, so it is a fresh question, not a follow-up): about two minutes. */
export type SpeedScriptPart = 'speed' | 'continuity' | 'thinking' | 'replay';
export interface SpeedScriptTurn { id: string; kind: 'light' | 'thinking' | 'follow-up' | 'apple-may-refuse' | 'continuity-lead' | 'second-conversation' | 'replay'; part: SpeedScriptPart; text: string;
  /** v6.8.8.7 (replay): sentences with the same value run in one conversation; a new value starts a new one. */
  conversation?: string }
export const SPEED_SCRIPT: readonly SpeedScriptTurn[] = script.turns as SpeedScriptTurn[];
/** v6.8.8.7 Gate R: the conversation replay's sentences (with their act and expectations, read by the judge). */
export const REPLAY_SCRIPT: readonly SpeedScriptTurn[] = replayScript.turns as SpeedScriptTurn[];
export const speedScriptPart = (part: SpeedScriptPart): readonly SpeedScriptTurn[] => (part === 'replay' ? REPLAY_SCRIPT
  : part === 'thinking' ? SPEED_SCRIPT.filter(t => t.part === 'speed' && (t.kind === 'light' || t.kind === 'thinking'))
  : SPEED_SCRIPT.filter(t => t.part === part));
/** What Ty is told before he presses the button. Not timed on a Mac yet: the first receipt's `durationMs` replaces these. */
export const PART_ESTIMATE: Readonly<Record<SpeedScriptPart, string>> = { speed: 'about five minutes', continuity: 'two to seven minutes: it waits for TIA to write her note between the two conversations', thinking: 'about two minutes', replay: 'about 8 minutes' };

/** What the TAI host offers: the composer's own typed turn, and what the reply under way has done so far. */
export interface SpeedScriptHost {
  say(text: string): Promise<{ accepted: boolean; reason?: string; /** v6.8.8.9 s4 (0.2) */ code?: string; done?: Promise<void> }>;
  replyActive(): boolean;
  /** v6.8.7.4 Gate 3: end the current conversation (as Ty's Stop does), so the next typed turn starts a new one. */
  endConversation?(): Promise<void>;
  /** Checkpoint A (P2): the reply under way: has its answer's first sound played, and is its text complete? */
  answerState?(): { firstSound: boolean; textDone: boolean };
  /** Checkpoint A (P2): end the reply under way, marked as ended by the script (not a reply Ty never heard). */
  endReply?(): Promise<void>;
  /** v6.8.8.7 (replay): is a conversation open now? (Absent: the replay ends one before its first sentence anyway.) */
  conversationLive?(): boolean;
}
let host: SpeedScriptHost | null = null;
export function registerSpeedScriptHost(h: SpeedScriptHost | null): void { host = h; }
export const speedScriptAvailable = () => host != null;

export interface SpeedScriptProgress { done: number; total: number; state: 'running' | 'finished' | 'stopped' | 'failed'; reason?: string; /** v6.8.8.9 s4 (0.2): why a failed run failed, as a code (the replay's row and receipt keep it) */ code?: string; part?: SpeedScriptPart; /** how long the part has run, or took (ms) */ elapsedMs?: number }
const pause = (ms: number, signal?: AbortSignal) => new Promise<void>(res => { const t = setTimeout(res, ms); signal?.addEventListener('abort', () => { clearTimeout(t); res(); }, { once: true }); });

/** Type one part of the script, one sentence at a time. */
export async function runSpeedScript(o: { part?: SpeedScriptPart; onProgress?: (p: SpeedScriptProgress) => void; signal?: AbortSignal; turnTimeoutMs?: number; settleMs?: number; restartSettleMs?: number;
  /** Q1: the pause after the voice has stopped and the warm read has finished; the longest that wait may take; and whether a warm read is running */ quietMs?: number; quietTimeoutMs?: number; warmReading?: () => boolean;
  /** Q2: when TIA's handover note was last written (ms), how long the continuity check waits for a new one, and how often it looks */ noteWrittenAt?: () => Promise<number | null>; noteWaitMs?: number; notePollMs?: number;
  turns?: readonly SpeedScriptTurn[]; now?: () => number;
  /** v6.8.8 Gate M: the scripted window this part opens on the launcher (its id) and closes when it ends or is stopped */
  scripted?: { open: () => Promise<string | null>; close: (id: string) => Promise<unknown> } } = {}): Promise<SpeedScriptProgress> {
  const part = o.part ?? 'speed', turns = o.turns ?? speedScriptPart(part), total = turns.length, timeout = o.turnTimeoutMs ?? 90_000, settle = o.settleMs ?? 1200, quiet = o.quietMs ?? 2000, quietTimeout = o.quietTimeoutMs ?? 30_000;
  const warmReading = o.warmReading ?? (() => (openNow().kinds.warm ?? 0) > 0);
  const now = o.now ?? (() => Date.now()), began = now();
  // After ending a conversation: its transcript is saved and the Mac-side noticer told before the next one starts.
  const restartSettle = o.restartSettleMs ?? 4000;
  let secondStarted = false;
  const report = (p: Omit<SpeedScriptProgress, 'part' | 'elapsedMs'>) => { const full = { ...p, part, elapsedMs: now() - began }; o.onProgress?.(full); return full; };
  const h = host;
  if (!h) return report({ done: 0, total, state: 'failed', reason: 'TIA is not open in this window.', code: 'TIA_NOT_OPEN' });
  /* v6.8.8 Gate M (item 1): the check's sentences are LocAI's, not Ty's. Cause: TIA's memory kept them as Ty's words
     (sentence 16 came back to Ty on 2026-11-21). A scripted window is open from before the first sentence (so the
     conversation it starts begins inside it) until the part ends or is stopped; the launcher then learns nothing from
     that conversation. The thread carry and the handover note do not go through the noticer and still run. An
     unreachable launcher never stops the check. */
  const scripted = o.scripted ?? { open: () => memoryScriptedOpen(part === 'replay' ? 'replay' : 'speed-check').then(w => w.id), close: memoryScriptedClose };
  const windowId = await scripted.open().catch(() => null);
  try { return await typeAll(h); }
  finally { if (windowId) await scripted.close(windowId).catch(() => undefined); }

  async function typeAll(h: SpeedScriptHost): Promise<SpeedScriptProgress> {
  let done = 0, conversation: string | undefined;
  // v6.8.8.7 (replay): a part whose sentences name their conversation speaks each answer whole.
  const whole = turns.some(t => t.conversation !== undefined);
  for (const turn of turns) {
    if (o.signal?.aborted) return report({ done, total, state: 'stopped' });
    report({ done, total, state: 'running' });
    // v6.8.8.7 (replay): a new conversation value ends the one open before it (the first ends any already open).
    if (turn.conversation !== undefined && turn.conversation !== conversation && h.endConversation) {
      if (conversation !== undefined || (h.conversationLive?.() ?? true)) {
        await h.endConversation().catch(() => undefined);
        await pause(restartSettle, o.signal);
        if (o.signal?.aborted) return report({ done, total, state: 'stopped' });
      }
      conversation = turn.conversation; secondStarted = true;
    }
    // v6.8.7.4 Gate 3: a second conversation within four hours of the first.
    if (turn.kind === 'second-conversation' && h.endConversation) {
      const endedAt = now();
      await h.endConversation().catch(() => undefined);
      await pause(restartSettle, o.signal);
      // Q2: the second conversation starts only once TIA's note about the first has been written (in idle time after it
      // ended), so the thread and the note it should load both exist. Without a note after `noteWaitMs` it starts anyway.
      const noteAt = o.noteWrittenAt ?? (async () => (await loadHandoverNote().catch(() => null))?.writtenAt ?? null);
      const w0 = now(); let noted = false;
      while (!o.signal?.aborted && now() - w0 < (o.noteWaitMs ?? 300_000)) {
        report({ done, total, state: 'running', reason: 'Waiting for TIA to write her note about the first conversation (up to five minutes).' });
        const at = await noteAt().catch(() => null);
        if (at != null && at >= endedAt) { noted = true; break; }
        await pause(o.notePollMs ?? 2000, o.signal);
      }
      if (noted) await pause(Math.min(1000, restartSettle), o.signal);
      if (o.signal?.aborted) return report({ done, total, state: 'stopped' });
      secondStarted = true;
    }
    const out = await h.say(turn.text).catch(e => ({ accepted: false, reason: String((e as Error)?.message ?? e), code: 'SAY_THREW' }) as Awaited<ReturnType<SpeedScriptHost['say']>>);
    if (!out.accepted) return report({ done, total, state: 'failed', reason: out.reason ?? 'TIA did not take the question.', code: out.code ?? 'NOT_TAKEN' });
    const t0 = now();
    let finished = false; void (out.done?.catch(() => undefined) ?? Promise.resolve()).then(() => { finished = true; });
    await pause(50, o.signal);
    if (h.answerState) {
      // v6.8.8.7 (replay): she speaks the whole answer; the reply's own end is awaited first.
      if (whole) while (!finished && !o.signal?.aborted && now() - t0 < timeout) await pause(100, o.signal);
      // Q1: first sound recorded and text complete: end the reply, then wait for the voice to stop and the warm read to finish.
      while (!o.signal?.aborted && now() - t0 < timeout && h.replyActive()) { const s = h.answerState(); if (!whole && s.firstSound && s.textDone) break; await pause(100, o.signal); }
      if (!whole && !o.signal?.aborted && h.replyActive()) await h.endReply?.().catch(() => undefined);
      await pause(Math.min(200, quiet), o.signal);   // the warm read begins as the reply ends
      const q0 = now();
      while (!o.signal?.aborted && now() - q0 < quietTimeout && (h.replyActive() || warmReading())) await pause(100, o.signal);
      await pause(quiet, o.signal);
      done++; continue;
    } else {
      while (!finished && now() - t0 < timeout && !o.signal?.aborted) await pause(100, o.signal);
      while (h.replyActive() && now() - t0 < timeout && !o.signal?.aborted) await pause(250, o.signal);   // spoken to the end
    }
    await pause(settle, o.signal);   // the record is queued, and the next turn does not cut this one off
    done++;
  }
  // The second conversation ends with the script, so the handover note is written after it (in idle time).
  if (secondStarted && !o.signal?.aborted) await h.endConversation?.().catch(() => undefined);
  return report({ done, total, state: o.signal?.aborted ? 'stopped' : 'finished' });
  }
}
