// ── pocket/state.ts (v6.8.8.14 session 1, Gate B) — what this phone knows of her, made from TIA Link's events ──
//
// One pure step per event. The whole picture comes with `snapshot`; everything after it changes one part. The phone keeps none of it: it is
// gone when the app closes, and Home gives it again.
import type { EventBodies, LinkApproval, LinkBookingDetail, LinkBrains, LinkControls, LinkEvent, LinkNotice, LinkTableTurn, LinkToday, LinkTurn, ChromeStatus, Floor } from '../utils/tai/link/protocol';
import type { LinkPicture } from '../utils/tai/link/protocol';
import type { ComposerContract } from '../utils/tai/link/composerContract';
import type { Need } from '../utils/needsTy';
import type { ReviewCard } from '../utils/hubReviewCard';

export interface PocketTurn extends LinkTurn { thought?: string; /** this phone's message (`asked`) */ asked?: string }
/** A message of his that is on its way, or did not arrive. */
export interface Sending { id: string; text: string; at: number; state: 'sending' | 'sent' | 'failed'; asked?: string; why?: string }
export interface SleepChangeLine { id: string; at: number; kind: string; text: string; reason: string; undoneAt?: number }
/** v6.8.8.14 s2: something he had made or asked, by the id it was sent with. `lost`: Home started again meanwhile, so nobody will say how it ended. */
export interface Work { id: string; /** v6.9 S2: something he should know while they answer (they are past his target) */ note?: string; /** Home has not answered yet */ asking?: boolean; /** Home never answered: it may have begun or not, until it says so */ unsure?: boolean; line?: string; percent?: number; text: string; done: boolean; ok?: boolean; stopped?: boolean; lost?: boolean; label?: string; spentUsd?: number | null; pictures?: LinkPicture[]; conversation?: string; /** v6.9 S2 (B2): whose words these are, in a Roundtable's answer; one without a `status` is still speaking */ turns?: SeatSay[] }
export type SeatSay = Omit<LinkTableTurn, 'text' | 'status'> & { text: string; status?: LinkTableTurn['status'] };
export interface PocketState {
  /** v6.8.8.14 s2 (D37): what can be made and asked, as the Mac says it now; nothing of it is kept on the phone */ composer: ComposerContract | null; works: Record<string, Work>;
  epoch: string | null; seq: number; /** events Home numbered that never came (0 unless something is wrong) */ missed: number;
  device: string | null; home: string | null; features: string[]; /** Home speaks another version of the link */ upgrade: 'client' | 'home' | null;
  turns: PocketTurn[]; sending: Sending[];
  visual: string; /** v6.9 s7 (B2): what she is doing, until her words begin */ working: { label: string; doing: string; responseId?: string } | null; /** v6.9 s7 (0.2): bookings that wait for a detail of his */ details: LinkBookingDetail[]; needs: Need[]; approvals: LinkApproval[]; /** how each was answered, for one that was open when it ended */ settled: Record<string, { outcome: string; by?: string; /** v6.9 s5: how a booking's step went, in her words */ line?: string }>;
  notices: LinkNotice[]; chrome: ChromeStatus; floor: Floor;
  today: LinkToday['items']; /** v6.9 S1: how many there are of each part of his day, as the Mac counts them */ counts: LinkToday['counts'] | null; errands: EventBodies['errand']['errands']; sleep: { at: number | null; changes: SleepChangeLine[]; looked?: { turns: number; memories: number } } | null; memory: { count: number } | null;
  brains: LinkBrains | null; controls: LinkControls | null;
  /** v6.8.8.14 s3 (A2): what the Hub finished, as Mission Control shows it */ reviews: ReviewCard[]; /** Z.1: the Mac has said so; before that, nothing here is not "none" */ reviewsTold: boolean;
}
export const EMPTY: PocketState = Object.freeze({
  composer: null, works: {},
  epoch: null, seq: 0, missed: 0, device: null, home: null, features: [], upgrade: null, turns: [], sending: [], visual: 'rest', working: null, details: [], needs: [], approvals: [], settled: {}, notices: [],
  chrome: { awake: false, capabilities: [] }, floor: { holder: 'mac' }, today: [], counts: null, errands: [], sleep: null, memory: null, brains: null, controls: null, reviews: [], reviewsTold: false,
}) as PocketState;
const TURNS = 200, replyId = (id: string) => `reply:${id}`;
const sleepOf = (b: EventBodies['sleep']): PocketState['sleep'] => ({ at: b.at, changes: ((b.changes ?? []) as unknown as SleepChangeLine[]).filter(c => c && typeof c.id === 'string'), ...((b as { looked?: { turns: number; memories: number } }).looked ? { looked: (b as { looked?: { turns: number; memories: number } }).looked! } : {}) });

function put(s: PocketState, id: string, patch: Partial<PocketTurn>, fresh?: PocketTurn): PocketTurn[] {
  const i = s.turns.findIndex(t => t.id === id);
  if (i < 0) return fresh ? [...s.turns, { ...fresh, ...patch }].slice(-TURNS) : s.turns;
  const turns = [...s.turns]; turns[i] = { ...turns[i]!, ...patch }; return turns;
}
/** Her answer to his message at `i`: the last one before he says something else. v6.9 s6 (B2): he may have gone on speaking, and what she had begun was taken back. */
export const answerTo = (turns: readonly PocketTurn[], i: number): PocketTurn | undefined => { if (i < 0) return undefined; const next = turns.findIndex((t, k) => k > i && t.role === 'user'); return turns.slice(i + 1, next < 0 ? undefined : next).filter(t => t.role === 'assistant').at(-1); };
/** His message `id` was sent again, longer: an answer to the shorter one that never became whole goes with it. */
const retold = (turns: PocketTurn[], id: string): PocketTurn[] => { const i = turns.findIndex(t => t.id === id), next = turns.findIndex((t, k) => k > i && t.role === 'user'); return i < 0 ? turns : turns.filter((t, k) => !(k > i && (next < 0 || k < next) && t.role === 'assistant' && (!t.done || t.cancelled))); };
/** Her words have begun, or it is over: that reply is not being worked on any more, also when nobody says so. */
const begun = (s: PocketState, id: string): PocketState => (s.working && (!s.working.responseId || s.working.responseId === id) ? { ...s, working: null } : s);
const grow = (was: string | undefined, text: string, replace?: boolean) => (replace ? text : (was ?? '') + text);

/** The parts of the picture her mind says as states, from a snapshot or one at a time. */
function stateOf(s: PocketState, type: string, b: unknown): PocketState {
  switch (type) {
    case 'visual': return { ...s, visual: (b as EventBodies['visual']).state };
    case 'mind.working': { const w = b as EventBodies['mind.working']; return { ...s, working: w.label ? { label: w.label, doing: w.doing ?? 'thinking', ...(w.responseId ? { responseId: w.responseId } : {}) } : null }; }
    case 'today': return { ...s, today: (b as EventBodies['today']).items, counts: (b as EventBodies['today']).counts ?? null };
    case 'errand': return { ...s, errands: (b as EventBodies['errand']).errands };
    case 'sleep': return { ...s, sleep: sleepOf(b as EventBodies['sleep']) };
    case 'memory': return { ...s, memory: { count: (b as EventBodies['memory']).count } };
    case 'brains': return { ...s, brains: b as LinkBrains };
    case 'controls': return { ...s, controls: b as LinkControls };
    case 'composer': return { ...s, composer: b as ComposerContract };
    case 'review': return { ...s, reviews: (b as EventBodies['review']).cards, reviewsTold: true };
    default: return s;
  }
}
/** He asked for something: it stands here from then on (link.ts `begin`). `patch` null: it was refused, and never was. */
export const asked = (s: PocketState, id: string, patch: Partial<Work> | null): PocketState => { if (patch) return work(s, id, () => patch); if (s.works[id]?.done) return s; const { [id]: _never, ...works } = s.works; return { ...s, works }; };
export function reduce(s: PocketState, e: LinkEvent): PocketState {
  const next = step(s, e);
  if (e.type === 'welcome' || e.type === 'snapshot' || e.type === 'upgrade') return next;
  // Home numbers what it tells everyone. A number passed over is something this phone was never told.
  return e.epoch === s.epoch && e.seq > s.seq ? { ...next, seq: e.seq, missed: s.missed + (s.seq > 0 ? e.seq - s.seq - 1 : 0) } : next;
}
/** One part of a work. The newest sixty are remembered; one that is not over is never forgotten. */
function work(s: PocketState, id: string, patch: (w: Work) => Partial<Work>): PocketState { const was = s.works[id] ?? { id, text: '', done: false }, next = { ...s.works, [id]: { ...was, ...patch(was) } }, old = Object.keys(next).length > 60 ? Object.keys(next).find(k => next[k]!.done && k !== id) : undefined; if (old) delete next[old]; return { ...s, works: next }; }
/** What Home says became of the works this phone named. One it does not know never began, or is lost to it. */
const reconciled = (s: PocketState, list: NonNullable<EventBodies['welcome']['works']>): PocketState => list.reduce((x, w) => {
  const had = x.works[w.id]; if (!had || had.done) return x; if (w.state === 'running') return had.unsure ? work(x, w.id, () => ({ unsure: false, line: undefined })) : x;
  if (w.state === 'ended' && w.type && w.body) return step(x, { type: w.type, body: w.body } as unknown as LinkEvent);
  return work(x, w.id, () => ({ done: true, ok: false, lost: true, line: had.unsure ? 'It did not reach your Mac. Nothing was sent.' : 'Your Mac lost sight of this one. Look there: it may be done, and it may be billed.' }));
}, s);
/** Home is another one now: what was under way there will never be told here. */
const abandoned = (w: PocketState['works']): PocketState['works'] => Object.fromEntries(Object.entries(w).map(([k, v]) => [k, v.done || v.asking ? v : { ...v, done: true, ok: false, lost: true, line: 'LocAI on your Mac started again before this was finished. Look there: it may be done, and it may be billed.' }]));
function step(s: PocketState, e: LinkEvent): PocketState {
  switch (e.type) {
    case 'make.progress': return work(s, e.body.makeId, () => ({ ...(e.body.line ? { line: e.body.line } : {}), ...(e.body.percent !== undefined ? { percent: e.body.percent } : {}) }));
    case 'make.done': return work(s, e.body.makeId, () => ({ done: true, ok: e.body.ok, line: e.body.line, stopped: e.body.stopped, spentUsd: e.body.spentUsd, pictures: e.body.pictures ?? [] }));
    case 'ask.delta': return work(s, e.body.askId, w => {
      const b = e.body; if (b.turnIndex === undefined || !b.speaker) return { text: grow(w.text, b.text, b.replace), ...(b.line ? { note: b.line } : {}) };
      const { turnIndex, speaker, label, model, ended } = b, turns = [...(w.turns ?? [])], i = turns.findIndex(t => t.turnIndex === turnIndex), had = turns[i], next: SeatSay = { ...(had ?? { turnIndex, speaker }), label, model, ...(ended ?? {}), text: grow(had?.text, b.text, b.replace) };
      if (i < 0) turns.push(next); else turns[i] = next; return { turns, line: ended ? undefined : `${label ?? speaker} is answering` };
    });
    case 'ask.done': return work(s, e.body.askId, () => ({ done: true, ok: e.body.ok, text: e.body.text, line: e.body.line, label: e.body.label, stopped: e.body.stopped, spentUsd: e.body.spentUsd, conversation: e.body.conversation, ...(e.body.turns ? { turns: e.body.turns.map(t => ({ ...t, text: t.text ?? '' })) } : {}) }));
    case 'upgrade': return { ...s, upgrade: e.body.who };
    case 'welcome': return reconciled({ ...s, upgrade: null, device: e.body.device ?? s.device, home: e.body.home.version, features: e.body.features, ...(e.body.resume === 'snapshot' || s.epoch !== e.epoch ? { epoch: e.epoch, seq: e.seq } : {}), ...(s.epoch && s.epoch !== e.epoch ? { works: abandoned(s.works) } : {}) }, e.body.works ?? []);
    case 'snapshot': {
      const b = e.body, had = new Map(s.turns.map(t => [t.id, t]));
      const base: PocketState = { ...s, epoch: e.epoch, seq: e.seq, turns: b.turns.map(t => ({ ...(had.get(t.id)?.asked ? { asked: had.get(t.id)!.asked } : {}), ...t })), working: null, details: b.details ?? [], needs: b.needs, approvals: b.approvals, notices: b.notices ?? [], chrome: b.chrome, floor: b.floor, brains: null, controls: null, today: [], counts: null, errands: [], sleep: null, memory: null, reviews: [], reviewsTold: false };
      // A message Home has in the picture has arrived.
      const here = new Set(b.turns.filter(t => t.role === 'user').map(t => t.text.trim()));
      return Object.entries(b.state).reduce((x, [k, v]) => stateOf(x, k, v), { ...base, sending: s.sending.filter(m => m.state !== 'sent' || !here.has(m.text.trim())) });
    }
    case 'turn.user': {
      const b = e.body, asked = b.asked;
      return { ...s, sending: asked ? s.sending.filter(m => m.asked !== asked && !(m.asked === undefined && m.state !== 'failed' && m.text.trim() === b.text.trim())) : s.sending,
        turns: put(s.turns.some(t => t.id === b.turnId && t.text !== b.text) ? { ...s, turns: retold(s.turns, b.turnId) } : s, b.turnId, { text: b.text, ...(asked ? { asked } : {}) }, { id: b.turnId, role: 'user', text: b.text, at: b.startedAt ?? e.at, where: b.where, sessionId: b.sessionId ?? null, done: true, ...(b.from ? { from: b.from } : {}), ...(asked ? { asked } : {}) }) };
    }
    case 'turn.failed': return { ...s, sending: s.sending.map(m => (m.asked === e.body.asked ? { ...m, state: 'failed', why: e.body.reason } : m)) };
    case 'response.started': return { ...s, turns: put(s, replyId(e.body.responseId), {}, { id: replyId(e.body.responseId), role: 'assistant', text: '', at: e.body.startedAt ?? e.at, where: e.body.where, responseId: e.body.responseId, sessionId: e.body.sessionId ?? null, done: false }) };
    case 'response.delta': { const t = s.turns.find(x => x.id === replyId(e.body.responseId)); return { ...begun(s, e.body.responseId), turns: put(s, replyId(e.body.responseId), { text: grow(t?.text, e.body.text, e.body.replace) }) }; }
    case 'response.thought': { const t = s.turns.find(x => x.id === replyId(e.body.responseId)); return { ...s, turns: put(s, replyId(e.body.responseId), { thought: grow(t?.thought, e.body.text, e.body.replace) }) }; }
    case 'response.route': return { ...s, turns: put(s, replyId(e.body.responseId), { label: e.body.label }) };
    case 'response.completed': return { ...begun(s, e.body.responseId), turns: put(s, replyId(e.body.responseId), { text: e.body.text, done: true, ...(e.body.spentUsd !== undefined ? { spentUsd: e.body.spentUsd } : {}) }, { id: replyId(e.body.responseId), role: 'assistant', text: e.body.text, at: e.at, where: 'window', responseId: e.body.responseId, done: true }) };
    case 'response.cancelled': return { ...begun(s, e.body.responseId), turns: put(s, replyId(e.body.responseId), { done: true, cancelled: true, ...(e.body.text !== undefined ? { text: e.body.text } : {}) }) };
    case 'booking.details': return { ...s, details: e.body.details };
    case 'needs': return { ...s, needs: e.body.needs };
    case 'needs.cleared': return { ...s, needs: s.needs.filter(n => !e.body.ids.includes(n.id)) };
    case 'approval.asked': return { ...s, approvals: [...s.approvals.filter(a => a.requestId !== e.body.requestId), e.body] };
    case 'approval.result': return { ...s, settled: { ...s.settled, [e.body.requestId]: { ...(s.settled[e.body.requestId] ?? { outcome: 'approved' }), line: e.body.line } } };
    case 'approval.settled': return { ...s, approvals: s.approvals.filter(a => a.requestId !== e.body.requestId), settled: Object.fromEntries([...Object.entries(s.settled).slice(-20), [e.body.requestId, { outcome: e.body.outcome, ...(e.body.by ? { by: e.body.by } : {}) }]]) };
    case 'notice': return s.notices.some(n => n.id === e.body.id) ? s : { ...s, notices: [...s.notices, e.body].slice(-20) };
    case 'chrome.status': return { ...s, chrome: e.body };
    case 'floor': return { ...s, floor: e.body };
    default: return stateOf(s, e.type, e.body);
  }
}

/* ── what the screens ask of it ── */
/** The reply she is writing now, if any. */
export const liveReply = (s: PocketState): PocketTurn | null => { for (let i = s.turns.length - 1; i >= 0; i--) { const t = s.turns[i]!; if (t.role === 'assistant') return t.done ? null : t; } return null; };
/** v6.9 s7 (B2): what she is doing, in two parts: a word for it, and what it is. Null: nothing he waits for. */
export const workWords = (s: Pick<PocketState, 'working'>): { head: string; line: string } | null => (!s.working ? null : s.working.doing === 'thinking' ? { head: 'Thinking', line: '' } : { head: 'Working', line: s.working.label });
/** One asking of a booking for a detail: the same booking asks again under another name. */
export const detailKey = (d: LinkBookingDetail): string => `${d.bookingId}|${d.at}|${d.needs.map(n => n.key).join()}`;
/** Her look: one of her states (tiaBody.ts), from what her mind says and what this phone knows. */
export function lookOf(s: PocketState, line: 'ready' | 'none', waiting: boolean): string {
  if (line !== 'ready') return 'alone';
  if (s.working) return 'working';
  const v = s.visual;
  if (v === 'listening' || v === 'transcribing') return s.floor.holder === 'phone' ? 'listening' : 'rest';   // the Mac's own microphone is not this phone's news
  if (['deciding', 'connecting', 'recovering', 'responding', 'processing'].includes(v) || liveReply(s)) return liveReply(s)?.text ? 'speaking' : 'processing';
  if (v === 'interrupted') return 'interrupted';
  return waiting ? 'needs' : 'rest';
}
/** Who a message of his came from, in words. `mine`: this phone's own name. */
export function fromWords(t: PocketTurn, mine: string | null): { place: 'phone' | 'mac'; words: string } {
  if (!t.from) return { place: 'mac', words: 'From your Mac' };
  return t.asked || (mine && t.from === `from ${mine}`.slice(0, 50)) ? { place: 'phone', words: 'From this iPhone' } : { place: 'phone', words: `F${t.from.slice(1)}` };
}
