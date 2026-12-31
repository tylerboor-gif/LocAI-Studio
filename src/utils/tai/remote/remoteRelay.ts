// ── remoteRelay.ts (v6.8.6.3 Stage 2 Gate D) — remote turns run through TAI's normal typed path, on the Mac ───────────
// TAI's controller, brains and governed dispatcher live in this LocAI window on the Mac. The launcher's Remote TAI
// listener (scripts/remote/remote-tai.mjs) queues what a paired phone sends; this relay long-polls that queue through the
// LOCAL launcher (behind the D0 boundary), and for each item:
//   · turn: submits the text exactly like a typed turn, with the remote ORIGIN BOUND TO THAT TURN (Stage 3 F0.2:
//     provenance, Mac look-senses off unless allowed, approvals asked on the phone; nothing module-global),  (the host's submitTypedTurn: the selected LOCAL option may start with
//     no microphone; paid/Live options keep their own Start), waits for TIA's reply to finish, and returns its text;
//   · Stop (its own channel, watched while a turn runs): interrupts TIA's current reply at once (the host's Stop control).
// One item at a time. Nothing here grants authority: every action is the dispatcher's, under the capability contract.
//
// v6.8.8.13 session 4 (Gate C2): the part that runs one item (`createRemoteRunner`) stands by itself. TIA Link hands items to it as they
// come, in this window (link/desktopLink.ts) and in TIA Home (home/homeMind.ts), and the long polls below rest while it does (`resting`);
// they are what is left for a launcher without the link, or a line that is down.
import { pollHoldMs, whileOpen, QUICK_POLL_GAP_MS } from '../../launcherPool';
import type { TaiSessionV1 } from '../sessionProtocol';
import type { TypedMore, TypedTurnOutcome } from '../typedTurn';
import type { RemoteTurnContext } from './remoteContext';
import { approvalSummary } from '../origin/approvalSummary';
import { setRemotePresence } from './remotePresence';
import { requestToolApproval } from '../../toolApproval';
import { paidSpendRows } from '../brains/paidSpend';
import { admitPaidChoice, paidChoice, paidChoiceFor, type PaidChoice } from '../brains/paidChoice';
import { canonicalJson } from '../../../../scripts/remote/tia-link-protocol.mjs';

type Fetch = typeof fetch;
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
export interface RemoteRelayDeps {
  /** Submit a typed turn whose origin is bound to that turn alone (F0.2). */
  submit: (text: string, origin: RemoteTurnContext, more?: TypedMore) => Promise<TypedTurnOutcome>;
  session: () => TaiSessionV1;
  stop: () => void | Promise<void>;
  /** A short capability summary for the phone's "What TIA can do" (no words, no data). */
  capabilities?: () => Promise<Array<{ id: string; title: string; effect: string; enabled: boolean; readiness: string }>>;
  fetchImpl?: Fetch;
  /** v6.8.8.14 s2 (Gate B2): puts his picture into LocAI's single-use look slot, for exactly this message (senses/look.ts); gives what lets it go. */
  show?: (picture: NonNullable<RemoteItem['picture']>, text: string) => Promise<() => void>;
  /** v6.8.8.13 s4: TIA Link is handing this window its items, so nothing is polled for. */
  resting?: () => boolean;
  /** Test seams. */
  replyTimeoutMs?: number; idleRetryMs?: number; approvalMs?: number;
}
export type RemoteItem = { kind: 'turn'; id: string; text: string; deviceId: string; deviceName: string; lookSenses: boolean; via?: 'page' | 'ask' | 'link'; /** v6.8.8.13 s5 (Gate 0): the paid brain this phone chose, for its own messages */ paid?: PaidChoice; /** v6.8.8.14 s2 (Gate B2): what he shows her with it, taken from Home's slot for this message alone */ picture?: { dataUri: string; sha256: string; width: number; height: number };
  /** v6.9 s6 (B2): said into the phone; and the message of his that this one takes the place of, because he went on speaking (scripts/remote/link-ears.mjs). */ spoken?: true; goesOn?: string };
type Item = RemoteItem;
type RunnerDeps = Pick<RemoteRelayDeps, 'submit' | 'session' | 'fetchImpl' | 'replyTimeoutMs' | 'approvalMs' | 'show'> & Partial<Pick<RemoteRelayDeps, 'stop'>>;
/** A live cloud voice is billed by the minute, with no figure for one reply. */
const BY_THE_MINUTE: ReadonlySet<string> = new Set(['xai-realtime', 'gemini-live-paid', 'openai-live']);
/** What a reply cost him: dollars, null when it was billed and nobody knows how much, undefined when nothing was billed. Pure. */
export function spentOfReply(t: { route?: { paidSpend?: { costUsd: number | null } | null } | null; generationReceipt?: { paid?: { costUsd: number | null } | null } | null } | undefined, mode?: string): number | null | undefined {
  const paid = t?.route?.paidSpend ?? t?.generationReceipt?.paid;
  if (!paid && mode && BY_THE_MINUTE.has(mode)) return null;
  return paid ? (typeof paid.costUsd === 'number' && Number.isFinite(paid.costUsd) ? paid.costUsd : null) : undefined;
}

/** Everything a phone's message was billed for: her answer, and what she looked up for it. Its rows in her spend, by its turn; a row that names no
 *  turn, by its time and conversation. v6.8.8.13 s5: by time alone a message was charged for the one before it, whose call ended after it began. */
function spentOn(turnId: string, from: number, conversation: string | null, reply: number | null | undefined, /** v6.9 s6: this turn answered another message of his before: only what was billed since is this one's */ since = false): { spentUsd?: number | null; unpriced?: number } {
  const rows = paidSpendRows().filter(r => (r.turn ? r.turn === turnId && (!since || r.at >= from) : !!conversation && r.at >= from && r.conversation === conversation));
  if (!rows.length) return reply === undefined ? {} : { spentUsd: reply };
  const known = rows.filter(r => typeof r.usd === 'number' && Number.isFinite(r.usd));
  return { spentUsd: known.reduce((n, r) => n + r.usd!, 0), unpriced: rows.length - known.length };
}
/* The number of the last Stop that came over TIA Link. Cause: the long poll forgot what it had seen while it rested, so a Stop sent in the
   second after the line broke was taken for an old one and stopped nothing. */
let stopSeen = 0;
export const noteStopSeen = (seq: unknown): void => { if (typeof seq === 'number' && seq > stopSeen) stopSeen = seq; };

/** Gate 0: the brain the phone chose, as LocAI's records allow it now. One they no longer allow is no choice: the Mac's own brain answers. */
/** Its web search and its fast price are only what is on at the Mac now: turned off here, they are off for the phone's next message too. */
const phonesBrain = (item: Item): { paid?: PaidChoice } => {
  if (!item.paid) return {};
  const mac = paidChoice(), { fast, tools, ...chosen } = item.paid;
  try { return { paid: admitPaidChoice({ ...chosen, tools: (tools ?? []).filter(t => mac?.tools?.includes(t)), ...(fast && mac?.fast ? { fast: true } : {}) }) }; } catch { return {}; }
};

/** v6.9 s6 (B2): the message he went on from may still be starting her conversation: its turn is waited for this long. */
const BEGIN_WAIT_MS = 20_000;
/** How long the cost of a reply that outlived its phone is waited for (the launcher forgets a message after ten minutes), and how often it is looked at. */
const COST_WAIT_MS = 7 * 60_000, COST_LOOK_MS = 500;
/** v6.8.8.14 s2 (Gate B2): his picture takes the way of one he drops on her: the same slot, the same hash check, one turn (senses/look.ts giveLook). The
 *  phone has drawn and sized it already, so it is not drawn again (TIA Home could not). Its bytes are compared with what the phone said first. */
async function showPicture(p: NonNullable<RemoteItem['picture']>, text: string): Promise<() => void> {
  const look = await import('../senses/look');
  if (await look.previewSha256(p.dataUri) !== p.sha256) throw new Error('The picture that arrived is not the one you took. Nothing was shown to her.');
  const armed = await look.giveLook({ dataUri: p.dataUri, name: 'from your iPhone', fit: async dataUri => ({ dataUri, width: p.width, height: p.height }), accept: t => t.trim() === text.trim() });
  return () => { if (look.lookFor(text) === armed) look.discardLook('owner'); };
}
/** Runs one phone's message through TIA's normal typed path and posts what came of it. */
export function createRemoteRunner(d: RunnerDeps) {
  const f: Fetch = d.fetchImpl ?? ((...a) => fetch(...a));
  let stopped = false;
  /** The launcher's name of a message → her turn, while it is hers. */
  const mine = new Map<string, string>();
  /** Messages being run now, and those he stopped before their reply had begun: such a reply is stopped as it begins. */
  const running = new Set<string>(), stopSoon = new Set<string>();
  /** v6.9 s6 (B2): messages he went on from: the longer one is answered, and these end without a word. */
  const joined = new Set<string>();
  /** Her replies to this turn of his, before he says anything else. */
  const repliesTo = (turnId: string) => { const turns = d.session().turns, i = turns.findIndex(t => t.id === turnId), next = turns.findIndex((t, k) => k > i && t.role === 'user'); return i < 0 ? [] : turns.slice(i + 1, next < 0 ? undefined : next).filter((t): t is Extract<typeof t, { role: 'assistant' }> => t.role === 'assistant'); };
  const post = (path: string, body: unknown) => f(`/launcher/tai/remote/${path}`, { method: 'POST', headers: HEADERS, body: JSON.stringify(body) });
  // Never keeps a process alive by itself (Node tests), and never spins: an answer that is not a real long-poll reply
  // (no `enabled` flag, or back sooner than a second with nothing in it) waits before asking again.
  const pause = (ms: number) => new Promise<void>(r => { const t = setTimeout(r, ms) as unknown as { unref?: () => void }; t.unref?.(); });

  /* v6.8.8.13 s4 (A3.5): over TIA Link the ask is her own card, here, and the same one goes to his phone (link/mindSide.ts): Home writes
     what it shows from its fields, and the first answer wins. What sends, deletes or spends can be answered only on this card. */
  const cardFor = (deviceName: string): RemoteTurnContext['approve'] => async (capability, args) => {
    setRemotePresence('waiting', deviceName);
    const late = new AbortController(), timer = setTimeout(() => late.abort(), d.approvalMs ?? 5 * 60_000);
    const a = await requestToolApproval({ name: capability.id, args: structuredClone(args ?? {}), provider: 'tai-local', providerLabel: `Asked from ${deviceName}`, effect: capability.effect, from: deviceName, elsewhere: true, signal: late.signal });
    clearTimeout(timer); setRemotePresence('responding', deviceName);
    if (late.signal.aborted) return { approved: false, by: 'no answer' };
    return a.by ? { approved: a.approved && canonicalJson(a.args) === canonicalJson(args ?? {}), by: a.by } : { approved: a.approved, atMac: true, by: 'owner on this Mac', args: a.args };
  };
  const approverFor = (deviceId: string, turnId: string): RemoteTurnContext['approve'] => async (capability, args) => {
    if (['send', 'delete', 'spend'].includes(capability.effect)) return cardFor(deviceName(deviceId) ?? 'your phone')!(capability, args);   // from the older page too: approved at the Mac (A3.5)
    // F0.1: the phone shows exactly what would run, in words (a calendar event's title, day and times), plus the exact
    // arguments; it cannot edit them. The launcher binds the answer to this request id.
    const { text: summary, fields } = approvalSummary(capability, args ?? {});
    setRemotePresence('waiting', deviceName(deviceId));   // U.4: TIA waits on the phone's answer
    const r = await post('approval', { deviceId, turnId, capabilityId: capability.id, args, title: capability.title, effect: capability.effect, summary, fields });
    if (!r.ok) return { approved: false, by: 'no answer' };
    const { id } = await r.json() as { id: string };
    for (let i = 0; i < 20 && !stopped; i++) {
      const a = await (await f(`/launcher/tai/remote/approval?id=${encodeURIComponent(id)}&wait=20000`, { headers: HEADERS })).json().catch(() => ({})) as { decision?: string | null; by?: string | null };
      const by = typeof a.by === 'string' && a.by.startsWith('owner on ') ? { by: a.by.slice(0, 80) } : a.by?.startsWith('no answer') ? { by: 'no answer' } : {};
      if (a.decision === 'approved') { setRemotePresence('responding', deviceName(deviceId)); return { approved: true, ...by, validate: async () => { const r = await post('approval/claim', { id }); if (!r.ok) throw new Error('That remote approval expired, was revoked or was already used.'); } }; }
      if (a.decision === 'declined') { setRemotePresence('responding', deviceName(deviceId)); return { approved: false, ...by }; }
    }
    return { approved: false, by: 'no answer' };
  };

  /* v6.8.6.4 Gate 4 (TAI05): the phone gets TIA's final text as soon as the responder has finished it (textCompletedAt),
   * or the reply ended (heard, shown, interrupted, cancelled). It no longer waits for the Mac to finish SPEAKING it:
   * `done` and activeResponseId both last until the speech ends, so they are only the fallback. */
  async function replyFor(turnId: string, done: Promise<void> | undefined, itemId: string, before: ReadonlySet<string>): Promise<string | null> {
    let finished = false; void done?.then(() => { finished = true; }, () => { finished = true; });
    const end = Date.now() + (d.replyTimeoutMs ?? 120_000);
    for (;;) {
      if (joined.has(itemId)) return null;
      const s = d.session(), i = s.turns.findIndex(t => t.id === turnId);
      const reply = repliesTo(turnId).filter(t => !before.has(t.responseId)).at(-1) ?? (i >= 0 && s.turns.slice(i + 1).some(t => t.role === 'user') ? s.turns.slice(i + 1).find(t => t.role === 'assistant' && !before.has(t.responseId)) : undefined);
      if (stopSoon.has(itemId) && reply?.role === 'assistant' && reply.responseId === s.activeResponseId) { stopSoon.delete(itemId); await d.stop?.(); continue; }
      if (reply && reply.role === 'assistant' && (reply.textCompletedAt != null || ['heard', 'text-only', 'interrupted', 'cancelled'].includes(reply.delivery) || (finished && !s.activeResponseId))) return reply.generatedText || reply.heardText || '';
      if (Date.now() > end || stopped) return reply && reply.role === 'assistant' ? reply.generatedText || null : null;
      await pause(150);
    }
  }

  const replyTo = (turnId: string) => { const own = repliesTo(turnId).at(-1); if (own) return own; const s = d.session(), i = s.turns.findIndex(t => t.id === turnId), r = i >= 0 ? s.turns.slice(i + 1).find(t => t.role === 'assistant') : undefined; return r?.role === 'assistant' ? r : undefined; };
  const names = new Map<string, string>();
  const deviceName = (id: string) => names.get(id) ?? null;
  async function handle(item: Item) {
    running.add(item.id); names.set(item.deviceId, item.deviceName); setRemotePresence('responding', item.deviceName);   // U.4: from the real remote turn
    const origin: RemoteTurnContext = { kind: 'remote', deviceId: item.deviceId, deviceName: item.deviceName, via: item.via === 'ask' || item.via === 'link' ? item.via : 'page', item: item.id, lookSenses: item.lookSenses === true, ...phonesBrain(item), approve: item.via === 'link' ? cardFor(item.deviceName) : approverFor(item.deviceId, item.id), validate: async c => { const r = await post('validate', { turnId: item.id, capabilityId: c?.id }); if (!r.ok) { const why = await r.json().catch(() => null) as { code?: string; error?: string } | null; throw new Error(why?.code === 'spend-cap' && why.error ? why.error : 'That remote request was stopped, expired or revoked.'); } } };
    const from = Date.now(); let letGo: (() => void) | null = null;
    try {
      await origin.validate!();
      if (item.picture) letGo = await (d.show ?? showPicture)(item.picture, item.text);
      let goesOn: string | undefined, before: ReadonlySet<string> = new Set();
      if (item.goesOn) {
        for (const until = Date.now() + BEGIN_WAIT_MS; running.has(item.goesOn) && !mine.has(item.goesOn) && !stopped && Date.now() < until;) await pause(40);
        goesOn = mine.get(item.goesOn);
        if (running.has(item.goesOn)) joined.add(item.goesOn);
        if (goesOn) before = new Set(repliesTo(goesOn).map(t => t.responseId));
      }
      const out = await d.submit(item.text, origin, { ...(item.spoken ? { spoken: true as const } : {}), ...(goesOn ? { goesOn } : {}) });
      if (!out.accepted || !out.turnId) { letGo?.(); await post('outbox', { id: item.id, status: 'refused', reason: out.reason ?? 'TIA did not take the message.' }); return; }
      mine.set(item.id, out.turnId); while (mine.size > 50) mine.delete(mine.keys().next().value!);
      // asked now: the Mac's paid brain may be put away while it writes; and a message dropped before it began (Stop, while she was still speaking) has ended
      const turnId = out.turnId, paid = !!paidChoiceFor({ turnId });
      let ended = false; void out.done?.then(() => { ended = true; }, () => { ended = true; });
      const same = turnId === goesOn, reply = await replyFor(turnId, out.done, item.id, same ? before : new Set()), conversation = d.session().sessionId ?? null;
      const cost = () => spentOn(turnId, from, conversation, spentOfReply(replyTo(turnId), d.session().mode), same);
      if (joined.has(item.id)) { await post('outbox', { id: item.id, status: 'joined', ...cost() }); return; }   // v6.9 s6 (B2): he went on speaking
      /* v6.8.8.13 s5. Cause: after two minutes the phone is told she did not finish, and the $0.25 held for the message was given back, while the
         paid call went on and was billed: a phone could pass its daily limit with slow answers. The hold now stays (`open`) until the reply is
         over, and what it cost is sent then. A line that ends first leaves the hold to the launcher, which counts it. */
      const over = () => { const s = d.session(), r = replyTo(turnId); return (s.sessionId ?? null) !== conversation || (!!r && (r.textCompletedAt != null || r.responseId !== s.activeResponseId)) || (!r && ended); };
      const open = (paid || !!paidChoiceFor({ turnId })) && !over(), told = open ? { open: true } : cost();
      await post('outbox', reply != null ? { id: item.id, status: 'answered', reply, ...told } : { id: item.id, status: 'failed', reason: 'TIA did not finish a reply in time.', ...told });
      if (open) void (async () => {
        const until = Date.now() + COST_WAIT_MS;
        while (!stopped && !over() && Date.now() < until) await pause(COST_LOOK_MS);
        await pause(COST_LOOK_MS);   // its row is written as the call ends, beside its last words
        if (over()) await post('outbox', { id: item.id, cost: true, ...cost() });
      })().catch(() => undefined);
    } catch (e) {
      letGo?.();
      await post('outbox', { id: item.id, status: 'failed', reason: String((e as Error)?.message ?? e).slice(0, 200) }).catch(() => undefined);
    } finally { running.delete(item.id); stopSoon.delete(item.id); joined.delete(item.id); if (!running.size) setRemotePresence('idle'); }   // U.4: cleared when the remote interaction ends
  }

  return { handle, replyTo, /** her turn for a phone's message, while it is known */ turnOf: (id: string) => mine.get(id) ?? null,
    /** He stopped this message before her reply began: true when it is still being run, and its reply will not go on. */
    stopAsItBegins: (id: string) => { if (!running.has(id)) return false; stopSoon.add(id); return true; }, stop: () => { stopped = true; setRemotePresence('idle'); } };
}

export function startRemoteRelay(d: RemoteRelayDeps): () => void {
  const f: Fetch = d.fetchImpl ?? ((...a) => fetch(...a)), runner = createRemoteRunner(d);
  let stopped = false, lastSnapshot = 0;
  const post = (path: string, body: unknown) => f(`/launcher/tai/remote/${path}`, { method: 'POST', headers: HEADERS, body: JSON.stringify(body) });
  const pause = (ms: number) => new Promise<void>(r => { const t = setTimeout(r, ms) as unknown as { unref?: () => void }; t.unref?.(); });
  /** While the link is up nothing is asked for; it is looked at again this often. */
  const rest = async () => { let rested = false; while (!stopped && d.resting?.()) { rested = true; await pause(1000); } return rested; };
  // Stop: its own long poll, independent of the turn loop, so it interrupts the turn in progress at once.
  void (async () => {
    let seen: number | null = null;
    while (!stopped) {
      await rest();
      if (stopped) return;
      try {
        const hold: number = seen == null ? 0 : pollHoldMs(20000);   // R4: no held connection while a conversation or the Desk Lab holds a stream
        type StopAnswer = { seq?: number; enabled?: boolean };
        const { r, b } = await whileOpen('poll', async (): Promise<{ r: Response; b: StopAnswer }> => { const r = await f(`/launcher/tai/remote/stop?after=${seen ?? 0}&wait=${hold}`, { headers: HEADERS }); return { r, b: await r.json().catch(() => ({})) as StopAnswer }; });
        if (!r.ok || typeof b.seq !== 'number' || typeof b.enabled !== 'boolean') { await pause(d.idleRetryMs ?? 15_000); continue; }
        if (stopped) return;   // this window's relay ended while the poll was held: another one has it
        // Once, whichever way it came: over the link meanwhile, or by this poll. A second one could cut off another reply.
        if (seen != null && b.seq > Math.max(seen, stopSeen)) { noteStopSeen(b.seq); await d.stop(); }
        if (b.seq < stopSeen) stopSeen = b.seq;   // the launcher started again, and counts from the beginning
        seen = b.seq;
        if (b.enabled === false) await pause(d.idleRetryMs ?? 15_000);
        else if (seen != null && b.seq === seen) await pause(hold ? 250 : Math.min(400, QUICK_POLL_GAP_MS));   // a phone's Stop is still seen within half a second   // a long poll that returned early with nothing new
      } catch { await pause(d.idleRetryMs ?? 15_000); }
    }
  })();
  void (async () => {
    while (!stopped) {
      await rest(); if (stopped) return;
      try {
        const asked = Date.now();
        type InboxAnswer = { item?: Item | null; enabled?: boolean };
        const { r, b } = await whileOpen('poll', async (): Promise<{ r: Response; b: InboxAnswer }> => { const r = await f(`/launcher/tai/remote/inbox?wait=${pollHoldMs(20000)}`, { headers: HEADERS }); return { r, b: await r.json().catch(() => ({})) as InboxAnswer }; });
        if (!r.ok || b.enabled !== true) { await pause(d.idleRetryMs ?? 15_000); continue; }
        // Stage 3 (TEST-S2-01): the capability snapshot for the phone is read only once Remote access is known to be on,
        // so a LocAI with Remote access off makes no native reads for it.
        if (d.capabilities && Date.now() - lastSnapshot > 120_000) { lastSnapshot = Date.now(); void d.capabilities().then(items => post('snapshot', { items })).catch(() => undefined); }
        if (b.item) await runner.handle(b.item);
        else if (Date.now() - asked < 1000) await pause(1000);
      } catch { await pause(d.idleRetryMs ?? 15_000); }
    }
  })();
  return () => { stopped = true; runner.stop(); };
}
