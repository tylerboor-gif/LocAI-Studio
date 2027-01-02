// ── link/worldsTable.ts (v6.9 S2, Gate B2) — a whole Roundtable for his iPhone, in LocAI's open page ──
//
// The phone chooses who sits, with which model and settings, how they behave, how many turns, and how the money is held. It is checked again here against what this LocAI offers
// today, then it runs as the Roundtable page's own answers run (utils/roundtableRunner.ts) and is kept where they are kept (utils/roundtableStore.ts): the table stands in Roundtable on
// the Mac while it is still speaking, and the table he has open there stays open. A provider's key, its sender and that store live in the page, so it needs LocAI's tab awake (D67).
//
// Each seat's words go to the phone as that seat's (`ask.delta` with `speaker` and `turnIndex`); its end says what it cost, or why it said nothing.
import type { SpeakerRunArgs } from '../../../components/RoundtableWorkspace';
import { usageSpendTruth } from '../../hubSpendTruth';
import { newChat, newProject, MAX_ROUNDTABLES, type ChatProject } from '../../projectChat';
import { STANCE_PRESETS, DEFAULT_RECENT_MESSAGE_WINDOW, stanceById, type RoundtableConfig, type RoundtableMessage, type SeatParams, type Speaker, type SpeakerTools } from '../../roundtable';
import { runRoundtableDebate, type SeatCharge } from '../../roundtableRunner';
import { addRoundtableSpend, appendRoundtableMessage, beginRoundtableRun, ensureRoundtablesLoaded, patchRoundtable, roundtableById, roundtableRun, roundtables, updateRoundtables } from '../../roundtableStore';
import { selectedPosture } from '../../spendPosture';
import type { ComposerModel, ComposerPayload } from './composerContract';
import { fitAsk, quoteTable, type Values } from './composerMath';
import type { LinkTableTurn, MindAnswer } from './protocol';
import type { TellWorld } from './worlds';

export interface TableDeps { contract: () => ComposerPayload; hasKeyFor: (speaker: Speaker) => boolean; speak: (a: SpeakerRunArgs) => Promise<void>; /** as the Roundtable page books a seat (App.tsx onRoundtableSeatSpend) */ seated?: (c: SeatCharge) => string | undefined; running: Map<string, AbortController>; /** Zero-egress */ shut: () => MindAnswer | null; limited: (usd: number | null, r: Record<string, unknown>) => MindAnswer | null }
type Fields = Record<string, unknown>;
interface Seated { speaker: Speaker; model: ComposerModel; values: Values }
interface Admitted { seats: Seated[]; stanceId: string; rounds: number; hard: boolean; target: number; unknownOk: boolean; text: string; at: { projectId: string; chatId: string } | null; /** the phone's own Hard Stop */ own: number | null; usd: number }
/** The room as his phone last left it. A reload forgets it, and then the room is his. */
const asLeft = new Map<string, string>();
const DELTA_MS = 70, UNPRICED_USD = 0.25, no = (code: MindAnswer['code'], reason: string): MindAnswer => ({ ok: false, code, reason });
/** What LocAI wrote into a turn itself (`_[Stopped.]_`), apart from what the seat said. */
export function sayOf(content: string): { text: string; line: string } { const m = /(?:^|\n\n)_\[([\s\S]*)\]_$/.exec(content); return m ? { text: content.slice(0, m.index), line: m[1]!.trim() } : { text: content, line: '' }; }
const firstWords = (text: string) => { const l = text.split('\n')[0]!.trim(); return l.length > 60 ? `${l.slice(0, 57).trimEnd()}…` : l; };

export function createWorldsTable(d: TableDeps) {
  /** The conversation a phone goes on with, if it is still here. */
  function found(ref: unknown): { project: ChatProject; chatId: string } | null { const [projectId, chatId] = typeof ref === 'string' ? ref.split(':') : [], p = projectId ? roundtableById(projectId) : null; return p && p.chats.some(c => c.id === chatId && !c.archived) ? { project: p, chatId: chatId! } : null; }
  function admit(b: Fields): Admitted | MindAnswer {
    const closed = d.shut(); if (closed) return closed;
    const r = (b.request && typeof b.request === 'object' ? b.request : {}) as Fields, text = String(r.text ?? '').trim(), c = d.contract(), room = c.roundtable; if (!text) return no('invalid', 'Say something first.');
    const seats: Seated[] = [];
    for (const x of Array.isArray(r.seats) ? r.seats.slice(0, room.seats.length) as Fields[] : []) {
      const s = room.seats.find(y => y.provider === x?.provider), m = s?.models.find(y => y.model === x.model); if (!s || !m) return no('retired', `${s?.label ?? 'One of them'} cannot sit with that model any more. Look at the table again.`);
      if (seats.some(y => y.speaker === s.seat)) return no('invalid', `${s.label} is at the table twice.`); if (!d.hasKeyFor(s.seat)) return no('no-key', `Your Mac holds no ${m.providerName} key yet. Add it there, on its Account page, or let ${s.label} sit this one out.`);
      seats.push({ speaker: s.seat, model: m, values: fitAsk(m as never, x.values) });
    }
    if (seats.length < 2) return no('invalid', 'A table needs at least two of them.');
    const way = room.presets.find(p => p.id === r.preset); if (!way) return no('retired', 'That way to behave is not in LocAI any more. Pick another.');
    if (way.needs.producer || way.needs.files) return no('refused', `“${way.name}” needs a Producer and files, which a table from the iPhone does not have. Pick another way, or run it on your Mac.`);
    const n = Math.floor(Number(r.rounds)), rounds = Number.isFinite(n) ? Math.min(room.room.rounds.max, Math.max(room.room.rounds.min, n)) : room.room.rounds.min, L = c.limits.hardStopUsd, hard = r.hard !== false, wanted = Number(r.target), target = Number.isFinite(wanted) && wanted > 0 ? Math.min(L.max, Math.max(L.min, wanted)) : room.room.spendCeilingUsd;
    const on = found(r.conversation), before = (on?.project.chats.find(x => x.id === on.chatId)?.messages ?? []).slice(-DEFAULT_RECENT_MESSAGE_WINDOW).reduce((k, m) => k + m.content.length, 0);
    const q = quoteTable(seats.map(s => ({ id: s.speaker, model: s.model, values: s.values })), rounds, text.length + before), unknownOk = r.unknownOk === true, priced = !q.unpriced.length;
    /* His own ceiling for one send holds a table that only warns; a Hard Stop of the room holds it whatever the phone's own is. */
    const over = d.limited(priced ? q.usd : unknownOk ? q.usd : null, hard ? { ...r, hardStopUsd: Math.min(target, typeof r.hardStopUsd === 'number' && r.hardStopUsd > 0 ? r.hardStopUsd : target) } : r); if (over) return over;
    // Home holds this against the phone's day. Whoever has no price is held at what an unknown one always is.
    return { seats, stanceId: way.id, rounds, hard, target, unknownOk, text, at: on ? { projectId: on.project.id, chatId: on.chatId } : null, own: typeof r.hardStopUsd === 'number' && r.hardStopUsd > 0 ? r.hardStopUsd : null, usd: q.usd + q.unpriced.length * UNPRICED_USD };
  }
  /** What the Roundtable page would have saved for the same choices, so that he can go on with it there. */
  function settings(a: Admitted): { cfg: RoundtableConfig; saved: NonNullable<ChatProject['roundtable']> } {
    const of = <T,>(f: (s: Seated) => T | undefined) => Object.fromEntries(a.seats.map(s => [s.speaker, f(s)] as const).filter(x => x[1] !== undefined)) as Partial<Record<Speaker, T>>;
    const participants = a.seats.map(s => s.speaker), models = of(s => s.model.model), spendPosture = selectedPosture(a.hard ? 'hard' : 'advisory', a.target);
    const tools = of(s => ((s.values.tools as string[] | undefined)?.length ? Object.fromEntries((s.values.tools as string[]).map(t => [t, true])) as SpeakerTools : undefined));
    const params = of((s): SeatParams | undefined => { const p: SeatParams = { ...(typeof s.values.temperature === 'number' ? { temperature: s.values.temperature } : {}), ...(s.values.effort ? { effort: s.values.effort as SeatParams['effort'] } : {}), ...(s.values.thinking === false ? { thinkingMode: 'off' as const } : {}) }; return Object.keys(p).length ? p : undefined; });
    /* `locaiSource` off: from the phone nothing of LocAI's own source goes along unless he asks for it at the Mac. */
    const room = { rounds: a.rounds, transcriptMode: 'recent' as const, recentWindow: DEFAULT_RECENT_MESSAGE_WINDOW, fileContextMode: 'index' as const, locaiSource: 'off' as const, tools, params, spendCeiling: a.target, spendPosture };
    return { cfg: { ...room, participants, models, systemPrompt: stanceById(a.stanceId)!.prompt, builder: null, allowUnknownPrice: a.unknownOk }, saved: { ...room, participants, models, stanceId: a.stanceId } as NonNullable<ChatProject['roundtable']> };
  }
  /** Null: it cannot be told. */
  const cost = (known: number, unknown: boolean, held: number | null) => (unknown && known <= (held ?? UNPRICED_USD) ? null : known);

  async function ask(id: string, b: Fields, tell: TellWorld): Promise<MindAnswer> {
    await ensureRoundtablesLoaded();
    const a = admit(b); if (!('seats' in a)) return a;
    if (a.at && roundtableRun(a.at.projectId, a.at.chatId)) return no('busy', 'That table is still answering. Let it finish, or stop it.');
    if (!a.at && roundtables().length >= MAX_ROUNDTABLES) return no('refused', `Your Mac holds ${MAX_ROUNDTABLES} Roundtables, which is as many as it keeps. Delete one there first.`);
    const { cfg, saved } = settings(a), stance = stanceById(a.stanceId)!; let at = a.at;
    /* A table he has changed at the Mac since keeps what he set there: this answer runs with the phone's choices, and the room stays his. */
    const room = (p: Pick<ChatProject, 'roundtable' | 'systemPrompt'> | null) => JSON.stringify([p?.roundtable, p?.systemPrompt]), mine = { roundtable: saved, systemPrompt: stance.prompt };
    if (at) { const free = asLeft.get(at.projectId) === room(roundtableById(at.projectId)); patchRoundtable(at.projectId, { ...(free ? mine : {}), lastActiveChatId: at.chatId }); if (free) asLeft.set(at.projectId, room(mine)); }
    else { const p: ChatProject = { ...newProject(firstWords(a.text)), systemPrompt: stance.prompt, roundtable: saved, chats: [newChat('From your iPhone')] }; p.lastActiveChatId = p.chats[0]!.id; asLeft.set(p.id, room(mine)); at = { projectId: p.id, chatId: p.chats[0]!.id }; updateRoundtables(now => [...now, p]); }
    const { projectId, chatId } = at, conversation = `${projectId}:${chatId}`, stop = new AbortController(), run = beginRoundtableRun(projectId, chatId, 'your iPhone', () => stop.abort()); if (!run) return no('busy', 'That table is still answering. Let it finish, or stop it.');
    /* This answer behaves as the phone says: the words of another way to behave go, and his own for this table stay. */
    const kept = roundtableById(projectId)!, project: ChatProject = { ...kept, roundtable: { ...kept.roundtable!, stanceId: a.stanceId }, systemPrompt: !kept.systemPrompt || STANCE_PRESETS.some(p => p.prompt === kept.systemPrompt) ? stance.prompt : kept.systemPrompt }, transcript = (project.chats.find(c => c.id === chatId)?.messages ?? []) as RoundtableMessage[], label = (s: Speaker) => a.seats.find(x => x.speaker === s)?.model.label ?? s, seatName = (s: Speaker) => d.contract().roundtable.seats.find(x => x.seat === s)?.label ?? s, provider = (s: Speaker) => a.seats.find(x => x.speaker === s)?.model.provider ?? s;
    const fast = new Set(a.seats.filter(s => s.values.fast === true).map(s => s.speaker)), turns: LinkTableTurn[] = []; let sent = 0, whole = '', timer: ReturnType<typeof setTimeout> | null = null, now: Fields = {};
    d.running.set(id, stop);
    let passed = '';
    const flush = () => { if (timer) clearTimeout(timer); timer = null; if (whole.length > sent) { tell('ask.delta', { askId: id, text: whole.slice(sent), ...now } as never); sent = whole.length; } };
    void (async () => {
      let out: Awaited<ReturnType<typeof runRoundtableDebate>> | null = null, failed = '';
      try {
        out = await runRoundtableDebate({ project, chatId, cfg, transcript, seed: { role: 'user', content: a.text, ts: Date.now() }, signal: stop.signal, limitUsd: a.own },
          { speak: x => d.speak(fast.has(x.speaker) ? { ...x, speed: 'fast' } : x), drafts: false }, {
            // `speaker` is the seat's provider, by which the phone colours it; `label` its name at the table.
            onSeatStart: s => { sent = 0; whole = ''; now = { turnIndex: s.index, speaker: provider(s.speaker), label: seatName(s.speaker), model: label(s.speaker) }; tell('ask.delta', { askId: id, text: '', ...now } as never); run.tell(s.speaker, ''); },
            onChunk: (_piece, s, text) => { whole = text; run.tell(s.speaker, text); timer ??= setTimeout(flush, DELTA_MS); },
            onMessage: (m, s) => {
              appendRoundtableMessage(projectId, chatId, m); if (!s) return; flush();
              const { text, line } = sayOf(m.content), truth = m.receipt ? usageSpendTruth(m.receipt) : null, was = m.participation?.status ?? 'completed', left = m.toolEvents?.find(e => e.status === 'unavailable' && /^withheld/.test(e.id ?? ''))?.title /* a search he had chosen that a spending limit kept out */, why = (was === 'completed' ? line || left : m.participation?.reason || line) || m.participation?.reason;
              // A seat that cost something was asked, whatever came of it; one that was asked and said nothing of its cost is not told as free.
              const spentUsd = truth ? (truth.unresolved ? truth.knownUsd || m.cost || null : m.cost ?? truth.knownUsd) : m.cost ?? (was === 'skipped' ? 0 : null), status = was === 'skipped' && spentUsd !== 0 ? 'failed' as const : was;
              const turn: LinkTableTurn = { turnIndex: s.index, speaker: provider(s.speaker), label: seatName(s.speaker), model: label(s.speaker), status, ...(why ? { line: why.slice(0, 380) } : {}), spentUsd };
              turns.push({ ...turn, text }); tell('ask.delta', { askId: id, text, replace: true, turnIndex: turn.turnIndex, speaker: turn.speaker, label: turn.label, model: turn.model, ended: turn }); run.tell(null, '');
            },
            onNotice: l => { if (l) { passed = `Past the $${a.target.toFixed(2)} you set as the target; they keep going.`; tell('ask.delta', { askId: id, text: '', line: passed }); } },
            onSpend: c => { addRoundtableSpend(projectId, c.speaker, c.usd); return d.seated?.(c); },
          });
      } catch (e) { failed = String((e as Error)?.message ?? e).slice(0, 380); }
      finally { flush(); d.running.delete(id); run.end(); }
      const ok = turns.some(t => t.status === 'completed'), line = failed || out?.refused || out?.stop || (out?.stopped ? 'Stopped' : ok ? passed.replace('; they keep going', '') : 'None of them could answer.');
      tell('ask.done', { askId: id, ok: ok && !out?.stopped, text: '', label: `${a.seats.length} at the table`, ...(out?.stopped ? { stopped: true } : {}), ...(line ? { line: line.slice(0, 380) } : {}), spentUsd: out ? cost(out.spentUsd, out.unknownSpend, a.usd) : null, conversation, turns });
    })();
    return { ok: true, result: { askId: id, conversation, usd: a.usd } };
  }
  return { admit, ask, async quote(b: Fields): Promise<MindAnswer> { await ensureRoundtablesLoaded(); const a = admit(b); return 'seats' in a ? { ok: true, result: { usd: a.usd } } : a; } };
}
