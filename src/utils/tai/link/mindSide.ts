// ── link/mindSide.ts (v6.8.8.13 session 4, Gates A2 and B2) — TIA's mind on TIA Link: what it says, and what it does when asked ──
//
// The same code wherever her mind is: this LocAI window (desktopLink.ts) or TIA Home (home/homeMind.ts). It tells Home (the launcher,
// scripts/remote/tia-link.mjs) what happens, and does what Home hands it for a paired phone: run a message as a typed turn, stop one
// reply, answer a card, turn something off. Home has already checked who asks and whether a phone may; what is checked again here is what only
// the mind knows: that the reply is the one he meant, that the card still holds the same action, that a switch really ends up off.
import type { TaiSessionV1 } from '../sessionProtocol';
import { activeNeeds, subscribeNeeds } from '../../needsTy';
import { approvalWaits, getPendingApprovals, onApprovalSettled, settleApproval, subscribeApprovals } from '../../toolApproval';
import { canonicalJson, LINK, type EventBodies, type LinkBrains, type LinkControls, type LinkToday, type MindAnswer, type Publish, type Where } from './protocol';
import { createTurnSpeaker } from './mindEvents';
import { createRemoteRunner, noteStopSeen, type RemoteItem, type RemoteRelayDeps } from '../remote/remoteRelay';
import { CONTROL_MASTERS, masterOf, masterOn, setMaster, subscribeControls, type ControlSwitch, type MasterId } from '../capabilities/controls';
import { cloudBlockedReason, loadCloudPrefs, subscribeCloudPrefs, zeroEgressBlocks } from '../cloudPrefs';
import { brainList, brainName, paidBrainId, localBrainId, GROK_ID, GEMINI_LIVE_ID, OPENAI_LIVE_ID, APPLE_ID, PCC_ID, CLOUD_PRO_ID } from '../brains/brainList';
import { admitPaidChoice, paidChoice, paidModelOf, paidModels, setPaidChoice, spokenLevel, subscribePaidChoice, PAID_DEFAULT_OUTPUT, type PaidChoice } from '../brains/paidChoice';
import { paidReadinessOf } from '../brains/paidBrain';
import { paidBrainAllowed } from '../brains/paidBrainPrefs';
import { paidMaySee, subscribePaidSight } from '../brains/paidSight';
import { lookUnsupportedReason } from '../senses/look';
import type { TaiSessionMode } from '../sessionProtocol';
import { appleCloudOffAtMac, loadDeepBrainChoice, saveDeepBrain, subscribeDeepBrain } from '../brains/deepSeat';
import { localModelOf } from '../localModels';
import { memoryRemove, memoryStatus, memoryUpdate } from '../memory/client';
import { sleepChanges, sleepStatus, sleepUndo } from '../sleep/client';
import { resolveOrigin } from '../origin/turnOrigin';
import { personaVoice } from '../personaRecord';
import { loadVoicePrefs } from '../voicePrefs';
import { fetchPocketRoster, resolveEffectiveVoice, type PocketRoster } from '../effectiveVoice';
import { bookingMoved } from '../errands/errand';
import { DOING_WORDS, subscribeTurnFloor, turnFloor } from '../floor/turnFloor';   // v6.9 s7 (B2)
import { chooseAckLine } from '../floor/acknowledgment';
import { foregroundWork, subscribeExecution } from '../hands/events';
import { bookingLook, bookingsList, errandClose, errandsList, standingStateGet, subscribeErrands } from '../standing/client';
import { cardsNow, needsNow, proposalsNow, subscribeToday, suggestionsNow } from '../standing/todayNow';   // v6.9 S1 (Gate B)
import { tiaLoops, todayTruth } from '../standing/today';
import { loadAnalyst } from '../analyst/store';
import { taiJobs } from '../jobs/client';

type Fields = Record<string, unknown>;
export interface LinkMindDeps {
  where: Where; publish: Publish;
  session: () => TaiSessionV1; subscribe: (f: () => void) => () => void;
  submit: RemoteRelayDeps['submit'];
  /** His Stop, as the button does it. */
  stop: RemoteRelayDeps['stop'];
  capabilities?: RemoteRelayDeps['capabilities'];
  /** The mode she would answer in now (a realtime voice is paid by the minute). */
  mode?: () => string;
  /** The composer contract (composerContract.ts), when this mind can make one. */
  composer?: () => EventBodies['composer'] | null; subscribeComposer?: (f: () => void) => () => void;
  /** What only LocAI's own page can do: judge a result, open one, make something. Not there in TIA Home. */
  page?: (kind: string, body: Fields) => Promise<MindAnswer> | null;
  fetchImpl?: typeof fetch;
}
const no = (code: MindAnswer['code'], reason: string): MindAnswer => ({ ok: false, code, reason });
const REALTIME: Readonly<Record<string, { id: string; paid: boolean }>> = { 'xai-realtime': { id: GROK_ID, paid: true }, 'gemini-live-paid': { id: GEMINI_LIVE_ID, paid: true }, 'gemini-live-free': { id: GEMINI_LIVE_ID, paid: false }, 'openai-live': { id: OPENAI_LIVE_ID, paid: true } };
/** Events of one kind are told at most this often while things change fast (a reply streams, a switch moves others). */
const SOON_MS = 40, STATE_SOON_MS = 150;

/** Every switch of Abilities as it stands, each once. */
export function controlsNow(): LinkControls {
  const seen = new Set<string>(), switches: LinkControls['switches'] = [];
  for (const m of CONTROL_MASTERS) for (const s of m.switches) { if (seen.has(s.id)) continue; seen.add(s.id); let on = false; try { on = s.on(); } catch { /* unreadable reads as off, as its card does */ } switches.push({ id: s.id, label: s.label, on, group: m.title }); }
  return { zeroEgress: zeroEgressBlocks() !== null || loadCloudPrefs().zeroEgress === true, switches };
}
/** v6.8.8.14 s2 (Gate B2, D11): where a picture he shows her goes, by the same rule her turn uses (qwenResponder.ts `lookBrain`, host.ts `pictureToCloud`), so the
 *  words over the shutter are true. `paid`: the paid model that answers, his phone's own or the Mac's. */
export function picturesGoTo(mode: string | undefined, paid: string | null): NonNullable<LinkBrains['sees']> {
  const m = (mode ?? 'qwen-apple') as TaiSessionMode, cannot = lookUnsupportedReason(m); if (cannot) return { to: 'nobody now', ready: false, why: cannot };
  if (paid && paidMaySee('look')) { const label = paidModelOf(paid)?.label ?? paid; return { to: label, ready: true, model: paid }; }
  const local = m !== 'qwen-apple' || (!paid && !!localModelOf(loadDeepBrainChoice())); if (local) return { to: `${brainName(localBrainId(loadDeepBrainChoice())) ?? 'Qwen'} on your Mac`, ready: true };
  return cloudBlockedReason(loadCloudPrefs()) ? { to: 'Apple’s model on your Mac', ready: true } : { to: 'Apple’s private cloud', ready: true };
}
/** Who answers her deep turns now, and who could. `mode`: the card or the live session. */
export function brainsNow(mode?: string): LinkBrains {
  const live = mode ? REALTIME[mode] : undefined, paid = paidChoice(), deep = loadDeepBrainChoice();
  const id = live ? live.id : paid ? paidBrainId(paid.model) : mode === 'apple-intelligence' || mode === 'apple-local' ? APPLE_ID : deep === 'pcc' ? PCC_ID : deep === 'cloud-pro' ? CLOUD_PRO_ID : localModelOf(deep) ? localBrainId(deep) : PCC_ID;
  const list: LinkBrains['list'] = brainList({ cloudPro: true }).map(({ id, name, kind, tint }) => ({ id, name, kind, tint, paid: kind === 'paid', ...(kind === 'paid' ? { sees: picturesGoTo(mode, id.replace(/^paid:/, '')) } : {}) }));
  if (paidBrainAllowed()) for (const m of paidModels()) if (!list.some(b => b.id === paidBrainId(m.id))) list.push({ id: paidBrainId(m.id), name: m.label, kind: 'paid', tint: m.provider === 'anthropic' ? 'claude' : 'gemini', paid: true, sees: picturesGoTo(mode, m.id) });
  return { chosen: { id, name: brainName(id) ?? id, paid: live ? live.paid : !!paid, ...(paid && !live ? { settings: { level: paid.level, maxOutput: paid.maxOutput, ...(paid.fast ? { fast: true } : {}), ...(paid.tools?.length ? { tools: paid.tools } : {}) } } : {}) }, ...(mode !== undefined && mode !== 'qwen-apple' ? { fixed: true } : {}), sees: picturesGoTo(mode, live ? null : paid?.model ?? null), list };
}
/** Today, in one line a thing: what is owed, what she offers and thinks of, and what she noted. v6.9 S1 (Gate B): sorted and counted by the same reading as Today
 *  on the Mac (standing/today.ts `todayTruth`), so his phone's list is that list. What waits for his decision is not here: it goes as `needs`, the moment it changes. */
const LISTED = { yours: 20, hers: 10, suggestion: 5, idea: 10, noted: 15 };   // together the contract's sixty
export async function todayNow(): Promise<LinkToday> {
  const [s, unseen] = await Promise.all([standingStateGet(), sleepChanges({ unseen: true }).catch(() => []), loadAnalyst().catch(() => undefined)]);
  const loops = s.loops ?? [], jobs = taiJobs.jobs(), t = todayTruth({ needs: needsNow(), cards: cardsNow(), loops, suggestions: suggestionsNow(), proposals: proposalsNow(), jobs, away: unseen.length, now: Date.now() });
  const of = (kind: 'yours' | 'suggestion' | 'idea') => t.items.filter(i => i.kind === kind).slice(0, LISTED[kind]).map(i => ({ id: i.loop?.id ?? i.id, kind, line: i.title.slice(0, 400), ...(i.loop ? { at: i.loop.createdAt } : i.finding ? { at: i.finding.createdAt } : {}) }));
  return { items: [...of('yours'), ...tiaLoops(loops, jobs).slice(0, LISTED.hers).map(l => ({ id: l.id, kind: 'hers', line: l.what.slice(0, 400), at: l.createdAt })), ...of('suggestion'), ...of('idea'),
    ...(s.board ?? []).slice(-LISTED.noted).reverse().map(n => ({ id: n.id, kind: n.kind, line: n.text.slice(0, 400), at: n.at }))], counts: t.counts };
}
async function errandsNow(): Promise<EventBodies['errand']> {
  // With what is booked for them: an errand whose booking goes on does not wait itself (standing/needs.ts), also when no window ever read the bookings.
  const [{ errands }] = await Promise.all([errandsList(), bookingsList().catch(() => null)]);
  return { errands: errands.filter(e => e.state !== 'closed').slice(0, 60).map(e => ({ id: e.id, line: e.goal.slice(0, 400), state: e.state })) };
}
/** v6.8.8.14 s1: when she last slept, and what she changed then, so a phone can show it and undo it. A change is said in the words his Mac shows. */
export async function sleepNow(): Promise<EventBodies['sleep']> {
  const [s, changes] = await Promise.all([sleepStatus(), sleepChanges({ limit: 12 })]);
  return { at: s.lastFinishedAt ?? null, changes: changes.slice(0, 12).map(c => ({ id: c.id, at: c.at, kind: c.kind, text: (c.text ?? c.habit?.text ?? c.lesson?.text ?? '').slice(0, 400), reason: c.reason.slice(0, 400), ...(c.undoneAt ? { undoneAt: c.undoneAt } : {}) })), ...(s.lastPass?.looked ? { looked: { turns: s.lastPass.looked.turns, memories: s.lastPass.looked.memories } } : {}) };
}
async function memoryNow(): Promise<EventBodies['memory']> { const m = await memoryStatus(); return { count: Math.max(0, Math.round(m.memories) || 0) }; }

/** v6.9 session 7 (B2): what she is doing for this turn, in LocAI's words: the step it is at, else the job she is on (a document being written), else what the turn waits on. The line she would
 *  say comes from the Mac's own table, so she never says one thing in two places (floor/acknowledgment.ts). */
function workingNow(turnId: string): { doing: string; label: string; cue: () => string } {
  const f = turnFloor(turnId), at = f?.doing ?? 'thinking', job = at === 'thinking' && !f?.step ? foregroundWork() : null, doing = job ? 'working' as const : at;
  return { doing, label: f?.step ?? (job ? `${job.caption.replace(/[….]+$/, '')}…` : DOING_WORDS[doing]), cue: () => chooseAckLine(doing).text };
}
export function createLinkMind(d: LinkMindDeps) {
  const runner = createRemoteRunner({ submit: d.submit, session: d.session, stop: d.stop, ...(d.fetchImpl ? { fetchImpl: d.fetchImpl } : {}) });
let roster: PocketRoster | null = null, asking = false;
  const readRoster = () => { if (roster || asking) return; asking = true; void fetchPocketRoster(d.fetchImpl).then(r => { roster = r; }, () => undefined).finally(() => { asking = false; }); };
  const speaker = createTurnSpeaker(d.publish, d.where, { askedOf: id => { const o = resolveOrigin({ turnId: id }).origin; return o.kind === 'remote' && o.via === 'link' ? o.item : undefined; },
    // The voice his local conversations use; one of the paid Live voices is not hers to lend (it is that provider's).
    voice: () => { readRoster(); return personaVoice() ?? resolveEffectiveVoice({ saved: loadVoicePrefs()['qwen-apple'], roster }); }, working: workingNow }), told = new Map<string, string>(), timers = new Map<string, ReturnType<typeof setTimeout>>(), offs: Array<() => void> = [];
  let on = false;
  const soon = (key: string, ms: number, f: () => void) => { if (!on || timers.has(key)) return; const t = setTimeout(() => { timers.delete(key); if (on) f(); }, ms); (t as { unref?: () => void }).unref?.(); timers.set(key, t); };
  const state = <T extends 'needs' | 'brains' | 'controls' | 'today' | 'errand' | 'composer' | 'sleep' | 'memory'>(type: T, body: EventBodies[T] | null, again = false) => { if (!body) return; const now = canonicalJson(body); if (!again && told.get(type) === now) return; told.set(type, now); d.publish(type, body as never); };
  const quietly = (f: () => Promise<void>) => void f().catch(() => undefined);

  const needs = (again = false) => state('needs', { needs: activeNeeds().map(n => ({ ...n, target: { ...n.target } })) }, again);
  const brains = (again = false) => state('brains', brainsNow(d.mode?.()), again);
  const controls = (again = false) => state('controls', controlsNow(), again);
  const composer = (again = false) => state('composer', d.composer?.() ?? null, again);
  const today = (again = false) => { quietly(async () => state('today', await todayNow(), again)); quietly(async () => state('errand', await errandsNow(), again)); quietly(async () => state('sleep', await sleepNow(), again)); quietly(async () => state('memory', await memoryNow(), again)); };

  /* Cards: each one that is up, and each one's end. */
  const up = new Set<string>();
  const cards = (again = false) => {
    for (const a of getPendingApprovals()) {
      if (up.has(a.id) && !again) continue; up.add(a.id);
      d.publish('approval.asked', { requestId: a.id, capabilityId: a.name, arguments: a.args, at: a.at, expiresAt: a.at, shown: '', tier: 'unknown', macOnly: true, ...(a.effect ? { effect: a.effect } : {}), ...(a.from ? { from: a.from } : {}) });   // Home writes `shown`, `tier` and the times itself
    }
  };
  function everything(): void { needs(true); brains(true); controls(true); composer(true); today(true); cards(true); const s = d.session(); speaker.again(s); speaker.look(s); }

  /* ── what Home asks ── */
  async function stop(b: Fields): Promise<MindAnswer> {
    if (b.everything === true) { noteStopSeen(b.seq); await d.stop(); return { ok: true }; }
    const s = d.session(), active = s.activeResponseId;
    if (typeof b.responseId === 'string') { if (active !== b.responseId) return no('not-that-reply', 'That reply is not the one she is giving now.'); await d.stop(); return { ok: true, result: { stopped: b.responseId } }; }
    const id = String(b.remoteTurn ?? ''), turn = runner.turnOf(id), reply = turn ? runner.replyTo(turn) : undefined;
    if (reply && active === reply.responseId) { await d.stop(); return { ok: true, result: { stopped: active } }; }
    if (!reply && runner.stopAsItBegins(id)) return { ok: true, result: { stopped: 'as it begins' } };
    return no('not-that-reply', 'She is not answering that message now.');
  }
  function answerCard(b: Fields): MindAnswer {
    const a = getPendingApprovals().find(x => x.id === b.requestId);
    if (!a || !approvalWaits(a.id)) return no('already-settled', 'That was already answered.');
    // A3.5: his yes is for the action he was shown. A card edited since is another action.
    if (b.approved === true && (a.name !== b.capabilityId || canonicalJson(a.args) !== canonicalJson(b.arguments ?? {}))) return no('stale', 'That has changed since it was shown.');
    settleApproval(a.id, { approved: b.approved === true, args: a.args, by: String(b.by ?? 'owner on a paired phone').slice(0, 80) });
    return { ok: true };
  }
  async function turnOff(b: Fields): Promise<MindAnswer> {
    if (b.value !== false) return no('mac-only-loosen', 'That would let more happen, so it is done at your Mac.');   // Home refused it already; nothing here turns a thing on for a phone
    const id = String(b.control ?? '');
    if (id.startsWith('master:')) {
      const m = CONTROL_MASTERS.find(x => x.id === id.slice('master:'.length)); if (!m || m.inverted) return no('unknown-control', 'LocAI does not know that setting.');
      await setMaster(m.id as MasterId, false);
      if (masterOn(m.id)) return no('failed', `${masterOf(m.id).title} could not be turned off completely.`);
    } else {
      let s: ControlSwitch | undefined; for (const m of CONTROL_MASTERS) s ??= m.switches.find(x => x.id === id);
      if (!s) return no('unknown-control', 'LocAI does not know that setting.');
      await s.set(false); if (s.on()) return no('failed', `${s.label} could not be turned off.`);
    }
    controls(); return { ok: true, result: { control: id, value: false } };
  }
  function pickBrain(b: Fields): MindAnswer {
    const id = String(b.brain ?? ''), settings = (b.settings ?? {}) as { level?: unknown; maxOutput?: unknown; fast?: unknown; tools?: unknown };
    try {
      if (id.startsWith('paid:')) {
        const m = paidModelOf(id.slice('paid:'.length)); if (!m) return no('not-found', 'LocAI holds no record for that model.');
        // His own switch says whether a paid brain may be used at all; choosing one from a phone never turns it on.
        if (!paidBrainAllowed() || zeroEgressBlocks()) return no('mac-only-loosen', 'Paid brains are off. Turn them on at your Mac.');
        const c: PaidChoice = { model: m.id, level: typeof settings.level === 'string' ? settings.level : spokenLevel(m), maxOutput: typeof settings.maxOutput === 'number' ? settings.maxOutput : Math.min(PAID_DEFAULT_OUTPUT, m.maxOutput), ...(settings.fast === true ? { fast: true } : {}), tools: Array.isArray(settings.tools) ? settings.tools.map(String) : [] };
        /* v6.8.8.13 s5 (Gate 0) [Ty, 24 December]. A phone may choose a paid brain, also while the Mac is on a free one, for its own messages only:
           nothing here changes. The launcher keeps the choice by phone and sends it with that phone's messages (remoteRelay.ts `phonesBrain`),
           under that day's limit. The Mac's own choice has no limit, so a phone never makes it, nor another in its place. As before a phone adds
           no tool and no faster price that is not on at the Mac already (A3.3). */
        if (b.remote === true) {
          const mode = d.mode?.(), now = paidChoice();
          if (mode !== undefined && mode !== 'qwen-apple') return no('refused', `She answers with ${brainsNow(mode).chosen.name} on your Mac now, and that card has no deep brain to change. Choose another card there first.`);
          if (c.tools!.some(t => !now?.tools?.includes(t)) || (c.fast && !now?.fast)) return no('mac-only-loosen', 'A tool or a faster price is turned on at your Mac.');
          const admitted = admitPaidChoice(c), ready = paidReadinessOf(admitted);
          if (!ready.ready) return no('refused', ready.reason);
          return { ok: true, result: { brain: id, phone: { id, name: m.label, choice: admitted } } };
        }
        if (d.where === 'home') return no('refused', 'A paid model is chosen while LocAI is open on your Mac.');
        setPaidChoice(c);
      } else {
        // v6.9 s4 (Gate 0): he turned Apple cloud off with its switch, so no phone turns it on again by picking a brain in it; also
        // when that brain is the Mac's own choice, which cannot answer while the lane is off.
        if (b.remote === true && (id === PCC_ID || id === CLOUD_PRO_ID) && appleCloudOffAtMac()) return no('mac-only-loosen', 'Apple cloud is off. Turn it on at your Mac.');
        // Back to the brain the Mac is on: the phone's own choice ends (the launcher's), and here nothing changes.
        if (b.remote === true && id === brainsNow(d.mode?.()).chosen.id) return { ok: true, result: { brain: id } };
        const v = id === PCC_ID ? 'pcc' as const : id === CLOUD_PRO_ID ? 'cloud-pro' as const : id.startsWith('local:') ? localModelOf(id.slice('local:'.length))?.key : undefined;
        if (!v) return no('refused', 'Choose that one on your Mac.');
        setPaidChoice(null); saveDeepBrain(v, { remote: b.remote === true });
      }
    } catch (e) { return no('invalid', String((e as Error)?.message ?? e).slice(0, 300)); }
    brains(); return { ok: true, result: { brain: id } };
  }
  async function handle(kind: string, b: Fields): Promise<MindAnswer> {
    try {
      switch (kind) {
        case 'state': everything(); return { ok: true };
        case 'turn': await runner.handle(b as unknown as RemoteItem); return { ok: true };
        case 'say': { const out = await d.submit(String(b.text ?? ''), undefined as never); return out.accepted ? { ok: true, result: { turnId: out.turnId ?? null } } : no('refused', out.reason ?? 'TIA did not take the message.'); }
        case 'stop': return await stop(b);
        case 'approval.check': { const a = getPendingApprovals().find(x => x.id === b.requestId); return a && approvalWaits(a.id) ? { ok: true, result: { capabilityId: a.name, arguments: a.args } } : no('gone', 'That is no longer waiting.'); }
        case 'approval.settle': return answerCard(b);
        case 'control': return await turnOff(b);
        case 'brain.pick': return pickBrain(b);
        case 'memory.edit': await memoryUpdate(String(b.memoryId), { text: String(b.text) }); today(); return { ok: true };
        case 'memory.remove': return await memoryRemove(String(b.memoryId)) ? { ok: true } : no('not-found', 'That memory is not there any more.');
        case 'sleep.undo': { const r = await sleepUndo(String(b.changeId)); if (r.ok) today(); return r.ok ? { ok: true, ...(r.already ? { result: { already: true } } : {}) } : no('failed', 'That change could not be undone.'); }
        case 'errand.close': await errandClose(String(b.errandId), 'cancelled', 'ty'); today(); return { ok: true };
        case 'booking.moved': bookingMoved((await bookingLook(String(b.id))).booking); return { ok: true };   // v6.9 s5: done or stopped from his iPhone
        case 'capabilities': return { ok: true, result: { items: (await d.capabilities?.()) ?? [] } };
        default: return await (d.page?.(kind, b) ?? no('not-in-this-build', 'Your Mac’s LocAI cannot do that yet.'));
      }
    } catch (e) { return no('failed', String((e as Error)?.message ?? e).slice(0, 300)); }
  }

  return { handle, everything,
    /** Tells what happens from now on. `everything` says how things stand when Home first listens. */
    start(): void {
      if (on) return; on = true;
      readRoster();
      const turns = () => soon('turns', SOON_MS, () => { speaker.look(d.session()); brains(); });
      offs.push(d.subscribe(turns), subscribeTurnFloor(turns), subscribeExecution(turns), subscribeNeeds(() => soon('needs', SOON_MS, needs)), subscribeApprovals(() => cards()),
        onApprovalSettled((id, o) => { if (up.delete(id)) d.publish('approval.settled', { requestId: id, outcome: o.approved ? 'approved' : 'declined', by: o.by ?? 'owner on this Mac' }); }),
        subscribeControls(() => soon('controls', STATE_SOON_MS, controls)), subscribePaidChoice(() => soon('brains', STATE_SOON_MS, brains)), subscribePaidSight(() => soon('brains', STATE_SOON_MS, brains)), subscribeCloudPrefs(() => soon('brains', STATE_SOON_MS, brains)), subscribeDeepBrain(() => soon('brains', STATE_SOON_MS, brains)),
        subscribeErrands(() => soon('today', STATE_SOON_MS, today)), subscribeToday(() => soon('today', STATE_SOON_MS, today)));
      if (d.subscribeComposer) offs.push(d.subscribeComposer(() => soon('composer', STATE_SOON_MS, composer)));
    },
    /** Something of hers that is said to him as a notice (a heartbeat's line, an automation's result). */
    notice(n: EventBodies['notice']): void { if (on) d.publish('notice', { ...n, text: n.text.slice(0, 4000) }); },
    stop(): void { on = false; for (const f of offs.splice(0)) f(); for (const t of timers.values()) clearTimeout(t); timers.clear(); up.clear(); told.clear(); runner.stop(); },
  };
}
export type LinkMind = ReturnType<typeof createLinkMind>;
export const LINK_PUBLISHES: readonly string[] = LINK.published;
