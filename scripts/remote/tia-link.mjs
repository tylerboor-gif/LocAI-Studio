// ── scripts/remote/tia-link.mjs (v6.8.8.13 session 4, Gate A) — TIA Link: the one live line to TIA, kept by the launcher ──
//
// TIA's mind is in an open LocAI window, or in TIA Home when none is open (tai-home/service.mjs). Whoever looks at her speaks to neither
// of them but to this, "Home" in the contract (contracts/tia-link/schema.json), which is there as long as the launcher runs:
//
//   the Chrome window     ws 127.0.0.1:8890/tai/link/v1    always; it holds her while it is open and says here what happens
//   TIA Home              the launcher's private channel to its child; it says here what happens while no window is open
//   a paired phone        ws 127.0.0.1:8891/link/v1        through Tailscale Serve, only while Remote access is on and Zero-egress is off
//
// Home numbers every event (`seq`) for as long as it runs (`epoch`) and keeps the last of them, so one that was away gets what it missed,
// or the whole picture when that is gone. What a client asks is checked against the contract, then against the rules for a phone (keys,
// tightening only, the daily limit, approvals), and only then handed to her mind. Nothing here trusts what a phone says of itself.
import { createHash, randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { LINK, canonicalJson, commonVersion, parseMessage, proofText, readBody, readIntent } from './tia-link-protocol.mjs';
import { acceptUpgrade, refuseUpgrade, upgradeProblem } from './ws-frame.mjs';
import { signedBy } from './link-identity.mjs';
import { brainsFor, classifyControl, phoneBrain, pickApplies, SHELF_GROUP, SHELF_SWITCHES } from './link-rules.mjs';
import { createIntentTable } from './link-intents.mjs';
import { createLinkApprovals } from './link-approvals.mjs';
import { createBookingApprovals } from './link-bookings.mjs';
import { createTickets, kindOfFile, typeOfFile, TICKET_PATH } from './link-tickets.mjs';
import { createLinkVoice } from './link-voice.mjs';
import { createPhoneEars } from './link-ears.mjs';
import { createLinkSpeech } from './link-speech.mjs';
import { CHECK_PAGE } from './link-check-page.mjs';
import { createLookSlots, LOOK_PATH } from './link-look.mjs';
import { createAlerts } from './link-push.mjs';

const CLOSE = LINK.close, WHY = LINK.closeReasons;
const PUBLISHED = new Set(LINK.published), STATE = new Set(LINK.state), LOCAL_ONLY = new Set(LINK.localOnly.intents);
/** What a client loses when its version cannot be spoken any more (the `upgrade` answer). */
const FEATURES = Object.freeze(['say', 'stop', 'approvals', 'needs', 'today', 'brains', 'controls', 'composer', 'review', 'voice', 'files', 'resume', 'spend', 'voice-words', 'voice-aloud', 'make', 'ask', 'gallery', 'look', 'notices', 'files-recent', 'review-files', 'gallery-add', 'table', 'booking-approval', 'booking-details', 'working']);
/** In the contract for v6.8.8.14's phone and answered honestly until then: nothing is started for them. */
export const NOT_YET = Object.freeze(['voice.token', 'voice.tool', 'handover']);
/** v6.9 session 6 (B2): how long her answer may have sounded, and how long ago it may have ended, for his next words to belong to the message before. The Mac's own two numbers
 *  (src/utils/tai/appleSpeechAdapter.ts CONTINUATION_MS, LATE_JOIN_MS; a test holds them equal). */
export const GOES_ON_MS = 1500, GOES_ON_LATE_MS = 4000;

/** A hello and a proof are small; nothing larger is read from someone who has not said who they are. */
const FIRST_BYTES = 8192;
const TAB_ASLEEP = 'LocAI tab isn’t awake on your Mac';
const no = (code, reason) => ({ ok: false, code, reason });
export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const loopbackHost = (h) => /^(?:localhost|127\.0\.0\.1|\[::1\])$/i.test(h);

export function createTiaLink({ dir, version = '0', now = () => Date.now(), random = randomBytes, log = () => {}, times = {},
  egress = () => null, setZeroEgress = async () => { throw new Error('Zero-egress cannot be set here.'); }, invokeVoice = async () => { throw Object.assign(new Error('LocAI Voice is not available.'), { code: 'unavailable' }); },
  home = null, shelf = null, macListening = undefined, synthesize = null, activity = async () => {}, guard = () => ({ ok: true }), ring = { events: 2000, bytes: 8 * 1024 * 1024 } }) {
  const T = { work: 20 * 60_000, pingEvery: LINK.pingEveryMs, pongWithin: LINK.pongWithinMs, handshake: LINK.handshakeWithinMs, tabAck: LINK.tabAckWithinMs, voice: LINK.voiceTimeoutMs, egressLook: 1000, approval: undefined, answer: 60_000, windowBack: 5000, ...times };
  const epoch = random(9).toString('base64url');
  let seq = 0, kept = [], keptBytes = 0, asked = 0, closed = false, remote = null, watch = null;
  const conns = new Set(), localTickets = new Map(), waitingFor = new Map();
  const state = new Map(), turns = new Map(), notices = [], files = new Map();
  const startedAt = now();
  let needs = [], floor = { holder: 'mac' }, chrome = { awake: false, capabilities: [], at: now(), why: TAB_ASLEEP }, intents = null, intentsError = null;
  try { intents = createIntentTable({ file: join(dir, 'link-intents.jsonl'), now, log }); } catch (e) { intentsError = `The list of what your phone asked could not be read, so TIA Link is off for phones: ${e.message}`; log(`[link] ${intentsError}`); }

  /* ── events ── */
  const wrap = (type, body, n = seq, at = now()) => ({ v: LINK.version, seq: n, epoch, type, at, body });
  const isRemote = (c) => !c.local;
  /** One thing that happened, to everyone who is looking. `from`: the window it came from already knows. */
  function emit(type, body, from = null) {
    const at = now(), text = JSON.stringify(wrap(type, body, ++seq, at));
    kept.push({ seq, text, type, at }); keptBytes += text.length;
    while (kept.length > ring.events || (keptBytes > ring.bytes && kept.length > 1)) keptBytes -= kept.shift().text.length;
    if ([...conns].some((c) => c.ready && isRemote(c)) && !remoteAllowed()) enforceRemote();   // asked before anything goes out, not after
    for (const c of conns) if (c.ready && c !== from) c.ws.send(asToldTo(c, type, body, seq, at) ?? text);
  }
  /** v6.8.8.13 s5 (Gate 0): a phone that chose its own brain is told that one answers it. Null: the same words as everyone. */
  const pickOf = (c) => (isRemote(c) ? remote?.pickOf(c.deviceId) ?? null : null);
  const asToldTo = (c, type, body, n, at) => {
    // Pictures of the Gallery go to the phone that asked for them: another of his phones hears that something was made, not what.
    if (type === 'make.done') return isRemote(c) && body.pictures?.length && ended.get(body.makeId)?.device !== c.deviceId ? JSON.stringify(wrap(type, { ...body, pictures: [] }, n, at)) : null;
    if (type !== 'brains') return null; const mine = brainsFor(body, pickOf(c)); return mine === body ? null : JSON.stringify(wrap(type, mine, n, at)); };
  /** Said to one client only: it carries the number of the last event and takes none of its own. A phone is told nothing it may not hear
   *  now, however long the answer took; `last`: the one answer that says Zero-egress is on. */
  const tell = (c, type, body, { last = false } = {}) => { if (isRemote(c) && !last && !remoteAllowed()) { enforceRemote(); return false; } return c.ws.send(JSON.stringify(wrap(type, body))); };

  const approvals = createLinkApprovals({ now, random, emit: (t, b) => emit(t, b), clearNeed: (id) => { for (const k of ['window', 'home']) needsOf[k] = needsOf[k].filter((n) => n.id !== id); tellNeeds(); }, passkeyUsed: (d, count) => remote?.passkey.used(d.id, count), ...(T.approval ? { ttlMs: T.approval } : {}) });
  /* v6.8.8.14 s1: his spoken words are that phone's message, by the same rules as one he typed there, and her answer is said where he spoke. */
  const speech = createLinkSpeech({ synthesize, log, now });
  const ears = createPhoneEars({ ...(T.settle ? { settleMs: T.settle } : {}), ...(T.lastWords ? { lastWordsMs: T.lastWords, firstWordMs: T.lastWords } : {}), now,
    /* v6.9 s6 (B2): the Mac's one rule (appleSpeechAdapter.ts continuesTurn, CONTINUATION_MS and LATE_JOIN_MS), by what is known here: until her answer has sounded on his phone for that long, what he
       goes on to say belongs to the message he began; so it does while she is still working it out. Once her whole answer is there and nothing of it is to be heard, only the
       very sentence LocAI Voice opened again does, for a moment: he may be reading the answer, and asking the next thing. */
    mayGoOn: (c, turn, { same }) => { const t = remote?.messageOf(turn), ms = speech.soundedMs(turn); return !!t && t.deviceId === c.deviceId && (ms === null || ms < GOES_ON_MS) && (t.live || (t.answeredMsAgo !== null && t.answeredMsAgo <= GOES_ON_LATE_MS && (same || ms !== null || speech.awaited(turn)))); },
    submit: (c, text, { aloud, goesOn = null }) => {
    speech.hush(c);   // he went on talking: she does not talk on over him
    const d = liveDevice(c.deviceId); if (!d || !remoteAllowed()) return no('refused', 'Your phone’s line to your Mac ended.');
    if (!mindReady()) return nobodyHome();
    const r = remote.say(d, text, { paid: paidNow(), spoken: true, goesOn }); if (r.ok && aloud) speech.expect(r.turn, c); return r;
  } });
  const voice = createLinkVoice({ invoke: invokeVoice, timeoutMs: T.voice, log, ears, ...(macListening ? { macListening: async () => { const m = await macListening(); return m ? { ambient: m.ambient === true, input: ears.mac.input } : null; } } : {}), floor: (holder, device) => { floor = { holder, ...(device ? { device } : {}) }; emit('floor', floor); } });
  const tickets = createTickets({ now, readFile: (id, rel) => shelf.read(id, rel), deviceOk: (id) => !!remote && remoteAllowed() && !!liveDevice(id),
    opened: (t) => t.check || void Promise.resolve(activity({ kind: t.kind, name: t.name, device: remote?.device(t.deviceId)?.name ?? 'phone' })).catch((e) => log(`[link] the Activity row was not written: ${e?.message ?? e}`)) });

  /* v6.8.8.14 s2 (Gate B2): the pictures phones show her, each held once. */
  const looks = createLookSlots({ now, random, deviceOk: (id) => !!remote && remoteAllowed() && !!liveDevice(id) });
  /* v6.8.8.14 s3 (Gate B): what waits for him, to a phone that is not showing TIA now. The phone's address for notices is Remote access's (remote-tai.mjs);
     here is only when: a card of hers, a result of the Hub's, or something that waits for him now. */
  const alerts = createAlerts({ now, times: T.alerts, phones: () => (remote && remoteAllowed() ? remote.push?.phones() ?? [] : []), looking: (id) => [...conns].some((c) => isRemote(c) && c.ready && c.deviceId === id && c.visible),
    waits: (id) => approvals.pending().some((a) => a.requestId === id) || needs.some((n) => n.id === id), send: (id, what) => (remoteAllowed() ? remote.push.send(id, what) : null) });
  const alertOf = (n) => (n.old || n.kind === 'approval' || n.at < startedAt ? null : n.kind === 'hub-finished' ? 'review' : n.urgency === 'now' ? 'need' : null);
  /* v6.8.8.14 s2 (Gate B1): what a phone has being made or answered now, by the id it asked with: which window does it, and what is held for it. It
     ends with that window's word, or with the window. */
  const work = new Map();   // id → { hold, conn, window, device, type, timer }
  /** How each ended, for a phone that was away when it did, and so that nothing ends twice. The newest forty. */
  const ended = new Map(), ID_OF = { 'make.done': 'makeId', 'ask.done': 'askId' };   // id → { type, body, device, lost }
  function noteEnd(type, body, lost = false) { const id = body[ID_OF[type]], device = work.get(id)?.device ?? ended.get(id)?.device ?? null; ended.delete(id); ended.set(id, { type, body, device, lost }); while (ended.size > 40) ended.delete(ended.keys().next().value); }
  /** Stopped before they had begun. */
  const halted = new Set();
  function workEnds(id, usd) { const w = work.get(id); if (!w) return; clearTimeout(w.timer); work.delete(id); if (w.hold) remote?.spend.settle(w.hold, usd); }
  function workLost(id, line) { const w = work.get(id); if (!w) return; const type = `${w.type}.done`, body = w.type === 'make' ? { makeId: id, ok: false, line, spentUsd: null } : { askId: id, ok: false, text: '', line, spentUsd: null }; noteEnd(type, body, true); workEnds(id, null); emit(type, body); }
  const worksOf = (c, ids) => ids.map((id) => { const w = work.get(id), e = ended.get(id); return w && w.device === c.deviceId ? { id, state: 'running' } : e && e.device === c.deviceId ? { id, state: 'ended', type: e.type, body: e.body } : { id, state: 'unknown' }; });

  /* What needs him, as each mind says it. A closed window can answer nothing, so its cards are gone with it; but a Hub job that waited for
     him still waits, so it stays in the list until a window says otherwise. */
  const needsOf = { window: [], home: [] };
  function tellNeeds() {
    const next = mindWindow() ? needsOf.window : [...needsOf.window.filter((n) => n.kind.startsWith('hub-')), ...needsOf.home];
    const before = new Set(needs.map((n) => n.id)), here = new Set(next.map((n) => n.id)), gone = [...before].filter((id) => !here.has(id));
    if (canonicalJson(needs) === canonicalJson(next)) return;
    needs = next; emit('needs', { needs });
    if (gone.length) { alerts.cleared(gone); emit('needs.cleared', { ids: gone }); }
    for (const n of next) { const kind = before.has(n.id) ? null : alertOf(n); if (kind) alerts.raise(n.id, kind); }
  }
  const TURNS = 40;
  function noteTurn(id, patch) { const t = { ...(turns.get(id) ?? { id, role: 'assistant', text: '', at: now(), where: 'window' }), ...patch }; turns.set(id, t); while (turns.size > TURNS) turns.delete(turns.keys().next().value); return t; }
  const replyId = (responseId) => `reply:${responseId}`;

  /* v6.9 S1 (C2): the Shelf's two switches for phones are the launcher's own, so they are added to the ones her mind says. */
  let mindControls = null;
  const shelfMay = () => shelf?.phone?.() ?? { pictures: false, spotlight: false };
  function tellControls(b, but) {
    mindControls = b; const may = shelfMay(), all = shelf?.phone ? { ...b, switches: [...b.switches, ...Object.entries(SHELF_SWITCHES).map(([id, s]) => ({ id, label: s.label, on: may[s.key] === true, group: SHELF_GROUP }))] } : b;
    if (state.has('controls') && canonicalJson(state.get('controls')) === canonicalJson(all)) return;
    state.set('controls', all); emit('controls', all, but);
  }

  /** What a mind says happened. `who`: {id, primary, conn, live, settle}. Checked against the contract like anything else. */
  function published(who, type, raw) {
    if (!PUBLISHED.has(type)) return `${String(type).slice(0, 40)} is not said by a mind`;
    const r = readBody(type, raw); if (!r.ok) return r.error;
    const b = r.body;
    if (type === 'approval.asked') { approvals.ask({ ...b, effect: raw.effect }, who); if (b.at >= startedAt) alerts.raise(b.requestId, 'approval'); return null; }
    if (type === 'approval.settled') { approvals.settled(b.requestId, b.outcome, b.by, who.id); return null; }
    if (STATE.has(type)) {
      if (!who.primary()) return null;   // several windows: the one he looks at says how things stand
      if (type === 'needs') { needsOf[who.id === 'home' ? 'home' : 'window'] = b.needs; tellNeeds(); return null; }
      if (type === 'controls') { tellControls(b, who.conn); return null; }
      if (type === 'mind.working') { const { voice: _voice, cue: _cue, ...shown } = b; speech.event(type, b); if (canonicalJson(state.get(type) ?? { label: null }) !== canonicalJson(shown)) { state.set(type, shown); emit(type, shown, who.conn); } return null; }   // v6.9 s7 (B2): her line for a phone is Home's alone
      if (type === 'composer') { const { contract, ...rest } = b; if (sha256(canonicalJson(rest)) !== contract) return 'the composer contract is not what its hash says'; }
      if (state.has(type) && canonicalJson(state.get(type)) === canonicalJson(b)) return null;
      state.set(type, b); emit(type, b, who.conn); return null;
    }
    { // Said again after a broken line (mindEvents.ts `again`): only what is new goes on, so nobody hears a thing twice.
      const t = turns.get(type === 'turn.user' ? b.turnId : b.responseId ? replyId(b.responseId) : '');
      if (t && ((type === 'turn.user' && t.text === b.text) || type === 'response.started' || (t.role === 'assistant' && t.done) || (type === 'response.delta' && b.replace && t.text === b.text) || (type === 'response.route' && t.label === b.label))) return null; }
    if (type === 'turn.user') noteTurn(b.turnId, { role: 'user', text: b.text, at: b.startedAt ?? now(), where: b.where, sessionId: b.sessionId ?? null, done: true, ...(b.from ? { from: b.from } : {}) });
    else if (type === 'response.started') noteTurn(replyId(b.responseId), { responseId: b.responseId, at: b.startedAt ?? now(), where: b.where, sessionId: b.sessionId ?? null, done: false });
    else if (type === 'response.delta') { const t = turns.get(replyId(b.responseId)); if (t) noteTurn(t.id, { text: b.replace ? b.text : t.text + b.text }); }
    else if (type === 'response.route') { if (turns.has(replyId(b.responseId))) noteTurn(replyId(b.responseId), { label: b.label }); }
    else if (type === 'response.completed') noteTurn(replyId(b.responseId), { responseId: b.responseId, text: b.text, done: true, ...(b.spentUsd !== undefined ? { spentUsd: b.spentUsd } : {}) });
    else if (type === 'response.cancelled') noteTurn(replyId(b.responseId), { responseId: b.responseId, done: true, cancelled: true, ...(b.text !== undefined ? { text: b.text } : {}) });
    else if (type === 'notice') { if (notices.some((n) => n.id === b.id && n.text === b.text)) return null; notices.push(b); if (notices.length > 50) notices.shift(); }
    if (ID_OF[type]) { const was = ended.get(b[ID_OF[type]]); if (was && !was.lost) return null; noteEnd(type, b); }   // said again after a broken line
    emit(type, b, who.conn);
    if (type === 'make.done') workEnds(b.makeId, 'spentUsd' in b ? b.spentUsd : b.ok ? null : undefined); else if (type === 'ask.done') workEnds(b.askId, 'spentUsd' in b ? b.spentUsd : b.ok ? null : undefined);
    speech.event(type, b);
    return null;
  }
  /** v6.9 s5: a booking's step is in the picture of the one phone that can answer it. An app from before it cannot read one, and would read nothing else of the picture either. */
  const pendingFor = (c) => approvals.pending().filter((a) => a.tier !== 'booking' || (isRemote(c) && a.device === c.deviceId));
  /** v6.9 s7 (B2): the mind that said what she is doing is gone: nobody will say that it is over. */
  const notWorking = () => { if (state.get('mind.working')?.label) { state.set('mind.working', { label: null }); emit('mind.working', { label: null }); } };
  const snapshot = (c) => ({ ...(isRemote(c) && booked ? { details: booked.details() } : {}), turns: [...turns.values()], needs, approvals: pendingFor(c), notices: notices.slice(-20), chrome, floor, composer: state.get('composer')?.contract ?? null, state: Object.fromEntries([...state].filter(([k]) => k !== 'composer')) });

  /* ── her mind: the window he looks at, else TIA Home ── */
  const windows = () => [...conns].filter((c) => c.local && c.ready && c.window && !c.asleep);
  const mindWindow = () => windows().filter((c) => c.window.mind).sort((a, b) => Number(b.window.visible) - Number(a.window.visible) || b.seenVisible - a.seenVisible)[0] ?? null;
  const mindReady = () => !!mindWindow() || !!home?.available();
  /** null: it cannot be told (a window that has not said). */
  const paidNow = () => { if (!mindWindow()) return home?.available() ? false : null; const b = state.get('brains'); return b ? b.chosen.paid : null; };
  function chromeIs(why = null) {
    const ws = windows(), awake = ws.length > 0, capabilities = [...new Set(ws.flatMap((c) => c.window.capabilities))].sort();
    if (chrome.awake === awake && canonicalJson(chrome.capabilities) === canonicalJson(capabilities)) return;
    chrome = { awake, capabilities, at: now(), ...(awake ? {} : { why: why ?? TAB_ASLEEP }) };
    emit('chrome.status', chrome);
  }
  /** Asks a window to do something. It says it heard within 3 s, or it counts as asleep (Chrome froze it) and he is told, not left waiting.
   *  `until`: a window that wakes later than that does not begin (desktopLink.ts), so what he was told did not happen does not happen. */
  function askWindow(c, kind, body, withinMs = T.answer) {
    if (!c) return Promise.resolve(no('tab-not-awake', TAB_ASLEEP));
    return new Promise((resolve) => {
      const requestId = `ask-${++asked}`; let ackTimer = null, endTimer = null;
      const done = (r) => { clearTimeout(ackTimer); clearTimeout(endTimer); waitingFor.delete(requestId); resolve(r); };
      const w = { c, begun: false, heard: () => { w.begun = true; clearTimeout(ackTimer); }, done }; waitingFor.set(requestId, w);
      ackTimer = setTimeout(() => { done(no('tab-not-awake', TAB_ASLEEP)); if (!c.asleep) { c.asleep = true; chromeIs(); } }, T.tabAck);
      endTimer = setTimeout(() => done(no('failed', 'LocAI did not finish that in time.')), withinMs);
      ackTimer.unref?.(); endTimer.unref?.();
      if (!tell(c, 'tab.request', { requestId, kind, body, until: Date.now() + Math.max(0, T.tabAck - Math.min(500, T.tabAck / 4)) })) done(no('tab-not-awake', TAB_ASLEEP));
    });
  }
  /** Why there is nobody to hand it to: a tab Chrome put to sleep still holds her, or she is not running at all. */
  const nobodyHome = () => ([...conns].some((c) => c.local && c.window?.mind && c.asleep) ? no('tab-not-awake', TAB_ASLEEP) : no('tia-not-available', 'TIA is not running on your Mac now.'));
  async function askMind(kind, body, withinMs = T.answer) {
    const c = mindWindow();
    if (c) return askWindow(c, kind, body, withinMs);
    if (!home?.available()) return nobodyHome();
    const r = await home.ask(kind, body, withinMs);
    // A window took her back while this waited (a reload, a launcher that started again): it is asked, once its line is up.
    if (r?.code === 'tia-not-available' && !home.available()) { for (const until = Date.now() + T.windowBack; !mindWindow() && Date.now() < until;) await new Promise((f) => setTimeout(f, 100)); const w = mindWindow(); if (w) return askWindow(w, kind, body, withinMs); }
    return r && typeof r.ok === 'boolean' ? r : no('failed', String(r?.error ?? 'TIA Home did not answer.').slice(0, 300));
  }
  /** Did the mind take his answer? true; false: it certainly did not; null: it began and nobody knows. */
  const took = (r) => (r?.ok === true ? true : r?.code === 'failed' || !r ? null : false);
  const windowMind = (c) => ({ id: c.key, conn: c, primary: () => mindWindow() === c,
    live: async (requestId) => { const r = await askWindow(c, 'approval.check', { requestId }, 5000); return r.ok ? r.result : null; },
    settle: async (requestId, approved, fields, by) => took(await askWindow(c, 'approval.settle', { requestId, approved, by, ...fields }, 10_000)) });
  const homeMind = { id: 'home', conn: null, primary: () => !mindWindow(),
    live: async (requestId) => { const r = await home.ask('approval.check', { requestId }, 5000); return r?.ok ? r.result : null; },
    settle: async (requestId, approved, fields, by) => took(await home.ask('approval.settle', { requestId, approved, by, ...fields }, 10_000)) };

  /* ── who may be here ── */
  const remoteAllowed = () => !!remote && !intentsError && remote.enabled() && egress() === null;
  const liveDevice = (id) => { const d = remote?.device(id); return d && !d.revokedAt && d.publicKey && !d.unconfirmed ? d : null; };
  /** Ends every phone's line the moment it may not be there. Zero-egress on, or settings that cannot be read, are the same. */
  function enforceRemote() {
    const phones = [...conns].filter(isRemote), code = egress() !== null ? CLOSE.zeroEgress : !remote?.enabled() ? CLOSE.off : null;
    for (const c of phones) { const why = code ?? (c.ready && !liveDevice(c.deviceId) ? CLOSE.revoked : null); if (why) shut(c, why); }
    if (code) { tickets.dropDevice(null); looks.dropDevice(null); booked?.cancel(); remote?.cut(); }
  }
  /** `cut`: what is still waiting to go out to it does not go (Zero-egress, a removed phone, access turned off). */
  const CUT = new Set([CLOSE.zeroEgress, CLOSE.revoked, CLOSE.off]);
  function shut(c, code) { c.ready = false; if (CUT.has(code)) c.ws.cut(code, WHY[code] ?? ''); else c.ws.close(code, WHY[code] ?? ''); gone(c); }
  function gone(c) {
    if (!conns.delete(c)) return;
    for (const t of [c.pingTimer, c.pongTimer, c.helloTimer]) clearTimeout(t);
    void voice.release(c, 'its line ended'); speech.gone(c);
    for (const w of [...waitingFor.values()]) if (w.c === c) w.done(w.begun ? no('failed', 'LocAI’s window closed before it said how that ended.') : no('tab-not-awake', TAB_ASLEEP));
    // A line that only broke is back in a moment, with the same window at its end, which went on meanwhile (`welcome` gives it its works back).
    for (const [id, w] of [...work]) if (w.conn === c) { w.conn = null; const t = setTimeout(() => { if (!w.conn) workLost(id, 'LocAI’s window on your Mac closed before this was finished. What was made may still be billed; look in the Gallery there.'); }, T.windowBack); t.unref?.(); }
    if (c.local && c.window) { if (c.window.mind) { approvals.dropMind(c.key); if (c.ready === false || !mindWindow()) notWorking(); } chromeIs(); if (mindWindow()) askNextToSay(); else tellNeeds(); }
    if (isRemote(c)) { if (c.wasReady) { if (![...conns].some((o) => isRemote(o) && o.ready && o.deviceId === c.deviceId)) alerts.lost(c.deviceId); tellPhones(); } approvals.dropDevice(c.deviceId); for (const [k, f] of files) if (f.deviceId === c.deviceId) files.delete(k); }
  }
  /** v6.8.8.14 s3 (0.2): the windows know whether a phone is there: what a phone alone began at the Mac settles once it has gone (remote/phoneSettle.ts). */
  const phonesNow = () => [...conns].filter((c) => isRemote(c) && c.ready).length;
  function tellPhones() { for (const c of windows()) tell(c, 'tab.phones', { count: phonesNow() }); }
  /** Another window became the one that speaks for her: it says how things stand. */
  const askNextToSay = () => { const c = mindWindow(); if (c) void askWindow(c, 'state', {}); };

  /* ── a connection ── */
  function open(ws, extra) {
    const c = { ws, key: `c-${++asked}`, ready: false, asleep: false, seenVisible: 0, name: 'LocAI', deviceId: null, ...extra };
    c.send = (type, body) => tell(c, type, body);
    conns.add(c);
    ws.onClose = () => gone(c);
    ws.onText = (text) => { c.heardAt = now(); if (c.pongTimer) { clearTimeout(c.pongTimer); c.pongTimer = null; } void take(c, text).catch((e) => { log(`[link] ${e?.message ?? e}`); }); };
    c.helloTimer = setTimeout(() => shut(c, CLOSE.handshake), T.handshake); c.helloTimer.unref?.();
    if (isRemote(c) && !watch) { watch = setInterval(() => { enforceRemote(); if (![...conns].some(isRemote)) { clearInterval(watch); watch = null; } }, T.egressLook); watch.unref?.(); }
    return c;
  }
  /** Both sides look after the line: every 15 s Home asks, and 5 s of silence after that ends it. */
  function keepPinging(c) {
    clearTimeout(c.pingTimer);
    c.pingTimer = setTimeout(() => {
      if (!conns.has(c)) return;
      tell(c, 'ping', {});
      c.pongTimer = setTimeout(() => { if (c.local && c.window) { c.asleep = true; chromeIs(); } shut(c, CLOSE.silent); c.ws.terminate(); }, T.pongWithin); c.pongTimer.unref?.();
      keepPinging(c);
    }, T.pingEvery); c.pingTimer.unref?.();
  }
  function welcome(c, hello) {
    clearTimeout(c.helloTimer); c.ready = c.wasReady = true; c.visible = true; c.ws.trust();
    const first = kept.length ? kept[0].seq : seq + 1, delta = hello.epoch === epoch && hello.lastSeq !== null && hello.lastSeq <= seq && hello.lastSeq >= first - 1;
    if (c.window) for (const w of work.values()) if (!w.conn && w.window === c.window.id) w.conn = c;
    tell(c, 'welcome', { ...(isRemote(c) && hello.works?.length ? { works: worksOf(c, hello.works) } : {}), protocol: LINK.version, home: { version, epoch }, features: [...FEATURES], resume: delta ? 'delta' : 'snapshot', device: c.name, pingEveryMs: T.pingEvery, pongWithinMs: T.pongWithin });
    if (delta) { for (const e of kept) if (e.seq > hello.lastSeq) c.ws.send((e.type === 'brains' && pickOf(c)) || e.type === 'make.done' ? asToldTo(c, e.type, JSON.parse(e.text).body, e.seq, e.at) ?? e.text : e.text); } else { const s = snapshot(c); tell(c, 'snapshot', s.state.brains ? { ...s, state: { ...s.state, brains: brainsFor(s.state.brains, pickOf(c)) } } : s); }
    // A phone's own brain is told with no number, so what it missed of it is not among the kept events: it is told again.
    if (delta && isRemote(c) && state.get('brains')) tell(c, 'brains', brainsFor(state.get('brains'), pickOf(c)));
    const composer = state.get('composer'); if (composer && hello.composer !== composer.contract) tell(c, 'composer', composer);
    keepPinging(c);
    if (isRemote(c)) tellPhones(); else if (c.window) tell(c, 'tab.phones', { count: phonesNow() });
  }

  const RATE = { windowMs: 60_000, messages: 600, sound: 3000 };
  function tooFast(c, type) { const at = now(), of = type === 'voice.sound' ? 'soundRate' : 'rate', r = c[of] ??= { from: at, n: 0 }; if (at - r.from > RATE.windowMs) { r.from = at; r.n = 0; } return ++r.n > (type === 'voice.sound' ? RATE.sound : RATE.messages); }

  async function take(c, text) {
    if (!conns.has(c)) return;
    // A3.1: asked at every message, not only when the line opened.
    if (isRemote(c)) { enforceRemote(); if (!conns.has(c)) return; }
    const m = readIntent(parseMessage(text));
    if (isRemote(c) && tooFast(c, m.ok ? m.message.type : '')) return shut(c, CLOSE.rate);
    if (!m.ok) { if (!c.ready) return shut(c, CLOSE.protocol); if (m.id) tell(c, 'ack', { id: m.id, ...no('invalid', String(m.error).slice(0, 300)) }); return; }
    const { type, body, id } = m.message;
    if (!c.ready) return handshake(c, m.message);
    if (type === 'ping') return void tell(c, 'pong', {});
    if (type === 'pong') return;
    if (type === 'hello' || type === 'proof') return;
    if (LOCAL_ONLY.has(type)) { if (c.local) fromWindow(c, type, body); else shut(c, CLOSE.protocol); return; }
    if (type === 'voice.sound') return void voice.sound(c, body);
    if (type === 'voice.keepalive') return void voice.keepalive(c);
    const whose = c.local ? 'mac' : c.deviceId;
    let ack; try { ack = intents ? await intents.once(whose, m.message, () => act(c, m.message)) : c.local ? await act(c, m.message) : no('failed', intentsError); }
    catch (e) { log(`[link] ${type} was not done: ${e?.message ?? e}`); ack = no('failed', 'Your Mac could not write down what you asked, so it was not done.'); }   // `once` writes before it acts
    const { ok, code, reason, result, again } = ack;
    const itsLast = type === 'control.set' && body.control === 'zero-egress' && ok;
    if (conns.has(c)) tell(c, 'ack', { id, ok, ...(code ? { code } : {}), ...(reason ? { reason } : {}), ...(result ? { result } : {}), ...(again ? { again: true } : {}) }, { last: itsLast });
  }

  async function handshake(c, { type, body }) {
    if (type === 'hello' && !c.hello) {
      const v = commonVersion(body.protocol);
      if (v === null) { tell(c, 'upgrade', { who: body.protocol.max < LINK.min ? 'client' : 'home', losing: [...FEATURES], min: LINK.min, max: LINK.max }); return shut(c, CLOSE.protocol); }
      c.hello = body;
      if (c.local) {
        c.name = body.app.name.slice(0, 40) || 'LocAI';
        if (body.window) { for (const o of [...conns]) if (o !== c && o.local && o.window?.id === body.window.id) shut(o, CLOSE.replaced); c.window = { ...body.window }; if (c.window.visible) c.seenVisible = now(); }
        welcome(c, body); if (c.window) chromeIs(); return;
      }
      c.deviceId = body.device; c.nonce = random(32).toString('base64url'); c.nonceUntil = now() + T.handshake;
      return void tell(c, 'challenge', { nonce: c.nonce, expiresAt: c.nonceUntil });
    }
    if (type === 'proof' && !c.local && c.nonce) {
      const nonce = c.nonce; c.nonce = null;   // one try
      const d = liveDevice(c.deviceId);
      // The same answer for a device that is not paired, one that was removed and a signature that does not match.
      if (!d || now() >= c.nonceUntil || !signedBy(d.publicKey, proofText(nonce, c.deviceId, epoch), body.signature)) { remote?.refused('proof'); return shut(c, CLOSE.auth); }
      if (!remoteAllowed()) return enforceRemote();
      for (const o of [...conns]) if (o !== c && !o.local && o.ready && o.deviceId === d.id) shut(o, CLOSE.replaced);
      c.name = d.name; remote.seen(d.id); return welcome(c, c.hello);
    }
    shut(c, CLOSE.protocol);
  }

  function fromWindow(c, type, body) {
    if (type === 'tab.publish') { if (c.window?.mind) { const wrong = published(windowMind(c), body.type, body.body); if (wrong) log(`[link] not passed on: ${wrong}`); } return; }
    if (type === 'tab.visible') { if (!c.window) return; const was = mindWindow(); c.window.visible = body.visible; if (body.visible) c.seenVisible = now(); if (body.mind !== undefined) c.window.mind = body.mind; if (c.asleep) c.asleep = false; chromeIs(); if (mindWindow() !== was) askNextToSay(); return; }
    const w = waitingFor.get(body.requestId); if (!w || w.c !== c) return;
    if (c.asleep) { c.asleep = false; chromeIs(); }
    if (type === 'tab.ack') w.heard(); else w.done({ ok: body.ok, ...(body.code ? { code: body.code } : {}), ...(body.reason ? { reason: body.reason } : {}), ...(body.result ? { result: body.result } : {}) });
  }

  /* ── what a client asks ── */
  const says = new Map();   // `${device}:${intent id}` → the turn it became
  async function act(c, { type, id, body }) {
    const d = isRemote(c) ? liveDevice(c.deviceId) : null;
    if (isRemote(c) && !d) return no('refused', 'This phone was removed.');
    switch (type) {
      case 'say': {
        if (c.local) return c.window ? no('refused', 'This window holds her: type to her here.') : askMind('say', { text: body.text });
        if (!mindReady()) return nobodyHome();
        const r = remote.say(d, body.text, { paid: paidNow() });
        if (!r.ok) return r;
        says.set(`${d.id}:${id}`, r.turn); while (says.size > 200) says.delete(says.keys().next().value);
        return { ok: true, result: { turn: r.turn } };
      }
      case 'stop': {
        // One reply, never "whatever is running": a phone's Stop must not cut off what he asked her at the Mac.
        if (body.say) { const turn = says.get(`${d?.id ?? 'mac'}:${body.say}`); if (!turn) return no('not-found', 'That message is not here any more.'); if (remote.cancelQueued(turn)) return { ok: true, result: { stopped: 'before it began' } }; return askMind('stop', { remoteTurn: turn }, 10_000); }
        if (body.responseId) {
          // Her words may be whole while she is still saying them on this phone: then there is nothing left to stop but her voice.
          const hushed = speech.hush(c, body.responseId), r = await askMind('stop', { responseId: body.responseId }, 10_000);
          return !r.ok && hushed ? { ok: true, result: { stopped: body.responseId } } : r;
        }
        // v6.8.8.14 s1: by the name Home gave his message, typed or spoken (its `turn`), also before she has begun to answer it.
        if (body.asked) { if (!d || !remote.owns(body.asked, d.id)) return no('not-found', 'That message is not here any more.'); speech.hush(c); return remote.cancelQueued(body.asked) ? { ok: true, result: { stopped: 'before it began' } } : askMind('stop', { remoteTurn: body.asked }, 10_000); }
        // v6.8.8.14 s2: something being made, or an answer of Interact's: the window that does it stops it, and says how it ended.
        if (body.make) {
          const w = work.get(body.make); if (w) return askWindow(w.conn, 'work.stop', { id: body.make }, 10_000);
          if (ended.has(body.make)) return no('not-found', 'That is over already.');
          halted.add(body.make); if (halted.size > 100) halted.delete(halted.values().next().value); return { ok: true, result: { stopped: 'before it began' } };   // still being priced: it will not begin
        }
        return no('invalid', 'Name the reply to stop.');
      }
      case 'heard': return { ok: true };
      case 'here': c.visible = body.visible; if (!body.visible && d) alerts.seen(d.id); return { ok: true };
      case 'floor.take': { const o = voice.owner; if (o && o !== c) { o.send('voice.busy', { owner: c.local ? 'mac' : c.name, input: c.local ? 'microphone' : 'phone', code: 'taken', why: c.local ? 'Your Mac took her ears back.' : `${c.name} took her ears.` }); await voice.release(o, 'taken'); } return { ok: true, result: { ...floor } }; }
      case 'approval.challenge': return d ? approvals.challenge(d, body.requestId) : no('refused', 'Answer her card in LocAI.');
      case 'approve': return d ? approvals.approve(d, body) : no('refused', 'Answer her card in LocAI.');
      case 'decline': return approvals.decline(d ?? { name: 'your Mac' }, body.requestId);
      case 'booking.provide': return d ? booked?.provide(body, d.id) ?? no('not-found', 'Bookings run on a Mac launcher only.') : no('refused', 'Give it on its card in LocAI.');   // v6.9 s7 (0.2)
      case 'booking.stop': return d ? await booked?.stop(body.bookingId) ?? no('not-found', 'Bookings run on a Mac launcher only.') : no('refused', 'Stop it on its card in LocAI.');
      case 'passkey': return d ? remote.passkey.ask(d, body, c.origin) : no('refused', 'A passkey is a phone’s.');   // v6.9 s5
      case 'control.set': return control(c, body);
      case 'brain.pick': return d ? pickForPhone(c, d, body) : askMind('brain.pick', { ...body, remote: false });
      case 'memory.edit': case 'memory.remove': case 'sleep.undo': case 'errand.close': return askMind(type, body);
      case 'verdict': return askWindow(windows().find((w) => w.window.capabilities.includes('hub-review')) ?? null, 'verdict', { ...body, remote: !c.local });
      case 'make': case 'ask': return spending(c, d, type, id, body);
      case 'gallery.days': case 'gallery.thumbs': case 'gallery.redo': case 'gallery.find': case 'gallery.unlock': return askWindow(galleryWindow(), type, { ...body, device: d?.id ?? null }, type === 'gallery.find' ? 30_000 : 15_000);
      case 'gallery.add': return d ? addPicture(c, d, body) : no('refused', 'Add it in LocAI’s Gallery here.');
      case 'gallery.open': return d ? openPicture(c, d, body) : no('refused', 'Open it on this Mac.');
      case 'look': return d ? lookAt(c, d, body) : no('refused', 'Show her that here.');
      case 'voice.start': return d ? voice.start(c, body) : no('refused', 'The Mac has its own microphone.');
      case 'voice.end': speech.hush(c); return voice.end(c);
      case 'spend': return d ? { ok: true, result: { ...remote.spend.view() } } : no('refused', 'This is a phone’s.');
      case 'file.find': return d ? find(d, body) : no('refused', 'Open it on this Mac.');
      case 'file.open': return d ? openFile(c, d, body) : no('refused', 'Open it on this Mac.');
      default: return no('not-in-this-build', 'Your Mac’s LocAI cannot do that yet.');
    }
  }
  /* v6.8.8.13 s5 (Gate 0) [Ty, 24 December]. A phone may choose a paid brain for its own messages, also while the Mac is on a free one. Her mind
     says whether it may be (his switch, Zero-egress, her card, the key) and changes nothing; the choice is kept here by phone, goes with each of
     its messages, and every one of them is held against the phone's daily limit. The Mac's own choice is never made or changed by it. */
  async function pickForPhone(c, d, body) {
    if (body.brain.startsWith('paid:')) { const over = remote.room(); if (over) { remote.refused('spend-cap'); return no('spend-cap', over); } }
    const r = await askMind('brain.pick', { ...body, remote: true });
    if (!r.ok) return r;
    const { phone, ...result } = r.result ?? {}, pick = phoneBrain(phone);
    if (phone && !pick) return no('failed', 'Your Mac could not keep that choice.');
    // While her mind was asked: the phone was removed, Remote access went off (which takes every pick along), or its line ended.
    if (!conns.has(c) || !remoteAllowed() || !liveDevice(d.id)) return no('refused', 'Your phone’s line to your Mac ended meanwhile. Choose again.');
    remote.pick(d.id, pick);
    if (state.get('brains')) tell(c, 'brains', brainsFor(state.get('brains'), pick));
    return { ok: true, result: { ...result, ...(pick ? { yours: true } : {}) } };
  }
  /** A3.3: checked here, whatever the phone's own screen allowed. */
  async function control(c, { control: name, value }) {
    if (c.local) return no('refused', 'Change it in LocAI’s own settings.');
    const r = classifyControl(name, value, { capUsd: remote.spend.view().capUsd });
    if (!r.ok) { remote.refused(`control:${r.code}`); return no(r.code, r.reason); }
    if (r.by === 'mind') return askMind('control', { control: name, value });
    if (Object.hasOwn(SHELF_SWITCHES, name)) { if (!shelf?.turnOff || shelf.turnOff(SHELF_SWITCHES[name].key).code !== 200) return no('failed', 'That could not be turned off.'); return { ok: true, result: { control: name, value: false } }; }
    if (name === 'zero-egress') { await setZeroEgress(); return { ok: true, result: { control: name, value: true } }; }   // `prefChanged` then ends every phone's line
    if (name === 'phone-spend-cap') { if (!remote.spend.setCap(r.value)) return no('invalid', 'That limit cannot be set.'); return { ok: true, result: { control: name, value: r.value } }; }
    if (name === 'remote-look') remote.stopLooking();
    else if (name.startsWith('device:') && !remote.device(name.slice('device:'.length))) return no('not-found', 'That phone is not paired.');
    // After the answer has gone out: these end the line it goes out on.
    else setImmediate(() => { if (name === 'remote-access') void remote.kill(); else remote.revoke(name.slice('device:'.length), c.deviceId); });
    return { ok: true, result: { control: name, value } };
  }
  const galleryWindow = () => windows().find((w) => w.window.capabilities.includes('gallery')) ?? null;
  /** A paid thing for a phone, in this order: an awake tab that does it, the composer he saw is still the one here, what it costs by LocAI's own prices
   *  (and his Hard Stop), today's limit with exactly that held, and only then it begins. The answer says that it began; what comes of it follows as
   *  events (`make.done`, `ask.done`), and what it cost is counted then. */
  async function spending(c, d, type, id, body) {
    const needsCap = type === 'make' ? 'generate' : body.surface, w = windows().find((x) => x.window.capabilities.includes(needsCap)) ?? null;
    if (!w) return no('tab-not-awake', TAB_ASLEEP);
    if (state.get('composer')?.contract !== body.contract) { if (state.get('composer')) tell(c, 'composer', state.get('composer')); return no('stale', 'The models or prices on your Mac changed since you opened this. Look again.'); }
    const quoted = await askWindow(w, 'work.quote', { type, ...body }, 10_000); if (!quoted.ok) return quoted;
    const usd = typeof quoted.result?.usd === 'number' ? quoted.result.usd : null, hold = d ? `${d.id}:${id}` : null;
    if (d && (!conns.has(c) || !remoteAllowed() || !liveDevice(d.id))) return no('refused', 'Your phone’s line to your Mac ended meanwhile. Nothing was sent.');
    // His pictures are taken out of their slots now: once, and only for something that is about to begin.
    const sources = []; for (const s of Array.isArray(body.request?.sources) ? body.request.sources.slice(0, 16) : []) { if (typeof s?.picture !== 'string') { sources.push(s); continue; } const p = d && looks.take(s.picture, d.id, 'composer'); if (!p) return no('gone', 'A picture did not arrive in time. Send it again.'); sources.push({ dataUri: p.dataUri, width: p.width, height: p.height }); }
    if (halted.delete(id)) return no('refused', 'Stopped. Nothing was sent.');
    if (hold) { const over = remote.spend.admit(hold, usd); if (over) { remote.refused('spend-cap'); return no('spend-cap', over); } }
    const timer = setTimeout(() => workLost(id, 'That took too long, so nobody waits for it any more. Look in LocAI on your Mac.'), T.work * (type === 'ask' && body.surface === 'roundtable' ? 3 : 1)); timer.unref?.();   // a table answers in turn
    work.set(id, { hold, conn: w, window: w.window.id, device: d?.id ?? null, type, timer });
    const r = await askWindow(w, type, { ...body, request: { ...body.request, ...(sources.length ? { sources } : {}) }, id, device: d?.id ?? null });
    // Refused before it began: nothing was billed. One whose window did not say (it never answered after it had begun) is counted as held; one whose
    // window's line broke is waited for a moment longer.
    if (!r.ok) { if (r.code !== 'failed') workEnds(id, undefined); else if (work.get(id)?.conn) workLost(id, 'LocAI on your Mac did not say whether it began. Look in LocAI there: it may be done, and it may be billed.'); }
    return r;
  }
  /** One picture of the Gallery for this phone: the window gives its bytes, and the phone an address for them, for two minutes. */
  async function openPicture(c, d, body) {
    const r = await askWindow(galleryWindow(), 'gallery.open', { ...body, device: d.id }, 30_000); if (!r.ok) return r;
    const { dataUri, ...rest } = r.result ?? {}, m = /^data:((?:image|video)\/[a-z0-9.+-]{2,20});base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUri ?? '')); if (!m) return no('not-found', 'That picture is not here any more.');
    if (!conns.has(c) || !remoteAllowed() || !liveDevice(d.id)) return no('refused', 'Your phone’s line to your Mac ended meanwhile.');
    return { ok: true, result: { ...rest, type: m[1], ...tickets.bytes({ deviceId: d.id, address: c.address, data: Buffer.from(m[2], 'base64'), type: m[1], name: String(rest.name ?? 'picture').slice(0, 120), check: true }) } };
  }
  /** v6.9 S2 (A3): a picture of his own for the Gallery. Its bytes are here already, in the slot they were announced for (hash, size, kind, no EXIF); it is taken out of it once, and only
   *  while the Gallery is open to this phone: a refusal leaves it there, so that after his PIN he need not send it again. "Added" is the window's word, once the record is there. */
  async function addPicture(c, d, { picture, prompt = '' }) {
    const w = galleryWindow(); if (!w) return no('tab-not-awake', TAB_ASLEEP);
    const open = await askWindow(w, 'gallery.may', { device: d.id }, 10_000); if (!open.ok) return open;
    if (!conns.has(c) || !remoteAllowed() || !liveDevice(d.id)) return no('refused', 'Your phone’s line to your Mac ended meanwhile. Nothing was added.');
    const p = looks.take(picture, d.id, 'gallery'); if (!p) return no('gone', 'That picture did not arrive in time. Add it again.');
    return askWindow(w, 'gallery.add', { device: d.id, prompt, dataUri: p.dataUri, width: p.width, height: p.height }, 30_000);
  }
  /** Gate B2: he pressed the shutter. Home says where exactly that picture may be written, once. */
  function lookAt(c, d, body) {
    if (body.source !== 'phone') return no('not-in-this-build', 'Ask her to look, and she uses your Mac’s own screen or camera if you let her.');
    const to = body.for ?? 'her'; if (!body.sha256 || !body.bytes || !body.type || !body.width || !body.height) return no('invalid', 'That picture did not say what it is.');
    if (to === 'her') { if (!mindReady()) return nobodyHome(); const sees = brainsFor(state.get('brains'), pickOf(c))?.sees; if (sees && !sees.ready) return no('refused', sees.why ?? 'She cannot see pictures now.'); }
    if (to === 'gallery' && !galleryWindow()) return no('tab-not-awake', TAB_ASLEEP);   // before he sends it for nothing
    const r = looks.issue({ deviceId: d.id, address: c.address, sha256: body.sha256, bytes: body.bytes, type: body.type, width: body.width, height: body.height, text: body.text ?? '', to });
    return r.ok ? { ok: true, result: { id: r.id, url: r.url, expiresAt: r.expiresAt } } : no(r.code, r.reason);
  }
  /** The picture itself, written to that address (remote-tai.mjs has read it and judged who asks). For her: it becomes that phone's message, with the picture. */
  function pictureCame(id, data, address) {
    const got = looks.receive(id, data, address); if (!got.ok) return got;
    const { deviceId, to } = got.slot; if (to !== 'her') return { ok: true, result: { picture: id } };
    const d = liveDevice(deviceId), p = looks.take(id, deviceId, 'her'); if (!d || !p) return { ...no('refused', 'Your phone’s line to your Mac ended.'), status: 409 };
    if (!mindReady()) return { ...nobodyHome(), status: 503 };
    const r = remote.say(d, p.text.trim() || 'What is this?', { paid: paidNow(), picture: { dataUri: p.dataUri, sha256: p.sha256, width: p.width, height: p.height } });
    return r.ok ? { ok: true, result: { turn: r.turn } } : { ...r, status: r.code === 'spend-cap' ? 402 : 429 };
  }
  async function find(d, { query, limit = 20 }) {
    if (!shelf) return no('not-found', 'No Shelf folder is set up on your Mac.');
    const words = query.toLowerCase().split(/\s+/).filter(Boolean), found = [], may = shelfMay(), ask = may.spotlight && words.length > 0; let missed = false;
    /* v6.9 S1 (C2): with his standing yes, Spotlight looks in each of the same folders too. What it names is only ever a file the scan lists, and a file whose name
       has his words is found by its name, as before. */
    await Promise.all(shelf.folders().map(async (f) => {
      const [s, hits] = await Promise.all([shelf.scan(f.id), ask ? shelf.search(f.id, words) : null]); if (s.code !== 200) return;
      if (hits && hits.code !== 200) missed = true;
      const inside = new Set(hits?.code === 200 ? hits.body.rels : []);
      for (const x of s.body.files) { const named = words.every((w) => x.rel.toLowerCase().includes(w)); if (named || inside.has(x.rel.normalize('NFC'))) found.push({ shelfId: f.id, rel: x.rel, name: x.rel.split('/').pop(), folder: f.name, size: x.size, mtimeMs: x.mtimeMs, matchedBy: named ? 'name' : 'spotlight' }); }
    }));
    const out = found.sort((a, b) => Number(a.matchedBy === 'spotlight') - Number(b.matchedBy === 'spotlight') || b.mtimeMs - a.mtimeMs).slice(0, limit).map(({ shelfId, rel, mtimeMs, ...x }) => { const fileId = `file-${random(12).toString('hex')}`; files.set(fileId, { deviceId: d.id, shelfId, rel, name: x.name }); return { fileId, ...x, modifiedAt: mtimeMs, kind: kindOfFile(x.name) }; });
    while (files.size > 1000) files.delete(files.keys().next().value);
    return { ok: true, result: { files: out, folders: shelf.folders().length, may, ...(missed ? { spotlightMissed: true } : {}), ...(found.length > out.length ? { more: found.length - out.length } : {}) } };   // names and ids of this device's own, never a path
  }
  async function openFile(c, d, { fileId, run, check }) {
    if (check) return { ok: true, result: { ...tickets.run({ deviceId: d.id, address: c.address, html: CHECK_PAGE, name: 'Phone check', check: true }), kind: 'run' } };
    if (run) {
      const w = windows().find((x) => x.window.capabilities.includes('hub-review')) ?? null, r = await askWindow(w, 'run', run);
      if (!r.ok) return r;
      if (!conns.has(c) || !remoteAllowed() || !liveDevice(d.id)) return no('refused', 'Your phone’s line to your Mac ended meanwhile.');
      // v6.8.8.14 s3 (A2): one of a result's own files. Its type is read from its name here, so a page among them is words, never a page.
      if (run.file) {
        if (typeof r.result?.base64 !== 'string' || r.result.name !== run.file) return no('failed', 'That file could not be opened.');
        const name = run.file.split('/').pop();
        return { ok: true, result: { ...tickets.bytes({ deviceId: d.id, address: c.address, data: Buffer.from(r.result.base64, 'base64'), type: typeOfFile(name), name }), kind: 'file', name, as: kindOfFile(name) } };
      }
      if (typeof r.result?.html !== 'string') return no('failed', 'That result could not be opened.');
      return { ok: true, result: { ...tickets.run({ deviceId: d.id, address: c.address, html: r.result.html, name: String(r.result.title ?? 'Result').slice(0, 200) }), kind: 'run' } };
    }
    const f = fileId ? files.get(fileId) : null;
    if (!f || f.deviceId !== d.id) return no('not-found', 'Look for that file again.');
    return { ok: true, result: { ...tickets.file({ deviceId: d.id, address: c.address, shelfId: f.shelfId, rel: f.rel, name: f.name, ...(kindOfFile(f.name) === 'image' ? { still: () => shelfMay().pictures } : {}) }), kind: 'file', name: f.name, as: kindOfFile(f.name) } };
  }

  /* ── the two doors ── */
  const subprotocols = (req) => String(req.headers['sec-websocket-protocol'] ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  /** 127.0.0.1:8890. A page cannot send LocAI's credential on a WebSocket, so it asks for a ticket first (a request that must carry it,
   *  and that no other site's page can make), and shows it here once. Host, Origin and forwarding are judged as for every request. */
  function handleLocalUpgrade(req, socket, head) {
    socket.on('error', () => socket.destroy());
    let path = ''; try { path = new URL(req.url || '/', 'http://127.0.0.1').pathname; } catch { /* no such address */ }
    if (closed || path !== LINK.path.local) return refuseUpgrade(socket, 404, { error: 'unknown' });
    const offered = subprotocols(req), ticket = offered.find((x) => x.startsWith(LINK.ticketPrefix))?.slice(LINK.ticketPrefix.length), held = ticket ? localTickets.get(ticket) : undefined;
    if (ticket) localTickets.delete(ticket);
    const good = !!held && now() < held.until && (held.origin === null || held.origin === String(req.headers.origin));   // used from the page it was given to
    const g = guard({ method: req.method, headers: { ...req.headers, ...(good ? { 'x-locai-client': 'locai-app' } : { 'x-locai-client': undefined }) } });
    if (!g.ok) return refuseUpgrade(socket, g.code ?? 403, { error: g.error });
    let origin = null; try { origin = new URL(String(req.headers.origin)); } catch { /* none, or not one */ }
    if (!origin || !loopbackHost(origin.hostname)) return refuseUpgrade(socket, 403, { error: 'A LocAI page opens this.', boundary: 'origin' });
    const wrong = upgradeProblem(req); if (wrong) return refuseUpgrade(socket, wrong.code, { error: wrong.why });
    if (!offered.includes(LINK.subprotocol)) return refuseUpgrade(socket, 400, { error: 'Speak TIA Link.' });
    open(acceptUpgrade(req, socket, head, { subprotocol: LINK.subprotocol, maxMessageBytes: LINK.maxLocalMessageBytes, firstMessageBytes: FIRST_BYTES }), { local: true });
  }
  /** 127.0.0.1:8891, what Tailscale Serve forwards. `authorize` (remote-tai.mjs) has judged login, funnel, Zero-egress and that access is on. */
  function handleRemoteUpgrade(req, socket, head, address, origin = null) {
    const wrong = upgradeProblem(req); if (wrong) return refuseUpgrade(socket, wrong.code, { error: wrong.why });
    if (intentsError) return refuseUpgrade(socket, 503, { error: intentsError });
    if ([...conns].filter(isRemote).length >= 16) return refuseUpgrade(socket, 429, { error: 'Too many lines are open.' });
    if (!subprotocols(req).includes(LINK.subprotocol)) return refuseUpgrade(socket, 400, { error: 'Speak TIA Link.' });
    open(acceptUpgrade(req, socket, head, { subprotocol: LINK.subprotocol, maxMessageBytes: LINK.maxRemoteMessageBytes, firstMessageBytes: FIRST_BYTES }), { local: false, address, origin });
  }
  function handleLocal(url, req, json) {
    if (!url.pathname.startsWith('/tai/link/')) return false;
    const g = guard(req); if (!g.ok) { json(g.code ?? 403, { error: g.error }); return true; }
    const op = url.pathname.slice('/tai/link/'.length);
    if (op === 'ticket' && req.method === 'POST') {
      // A page LocAI did not serve is refused even if it could make this request: a browser says itself where one comes from.
      const site = req.headers['sec-fetch-site']; if (site !== undefined && site !== 'same-origin' && site !== 'none') { json(403, { error: 'Only LocAI’s own page opens this.', boundary: 'site' }); return true; }
      for (const [k, t] of localTickets) if (now() >= t.until) localTickets.delete(k); while (localTickets.size > 50) localTickets.delete(localTickets.keys().next().value); const ticket = random(32).toString('base64url'); localTickets.set(ticket, { until: now() + 30_000, origin: req.headers.origin === undefined ? null : String(req.headers.origin) }); json(200, { ticket, subprotocol: LINK.subprotocol }); return true; }
    if (op === 'composer' && req.method === 'GET') { const c = state.get('composer'); json(c ? 200 : 503, c ?? { error: 'Open LocAI, or let TIA Home start: neither has said yet which models are here.' }); return true; }
    if (op === 'status' && req.method === 'GET') { json(200, view()); return true; }
    json(op === 'v1' ? 426 : 404, { error: op === 'v1' ? 'This is a WebSocket.' : 'unknown TIA Link route' }); return true;
  }
  const view = () => ({ protocol: LINK.version, epoch, seq, windows: windows().length, holder: mindWindow() ? 'window' : home?.available() ? 'home' : 'none', chrome,
    phones: [...conns].filter((c) => isRemote(c) && c.ready).map((c) => c.deviceId), composer: state.get('composer')?.contract ?? null, error: intentsError });

  /* v6.9 session 5: a booking's step comes up on his iPhone, and is done on his yes there (link-bookings.mjs says how). `desk`: the launcher's booking service. */
  let booked = null;
  const attachBookings = (desk) => (booked = createBookingApprovals({ bookings: desk, approvals, now, random, log, moved: (id) => bookingMoved(id),
    may: (id) => remoteAllowed() && !!liveDevice(id)?.passkey, raised: (requestId) => alerts.raise(requestId, 'approval'),
    told: ({ requestId, bookingId, device, state: how, line, did, control: button, site }) => {
      emit('approval.result', { requestId, state: how, line });
      const note = { id: `${requestId}:done`, text: line, at: now() }; notices.push(note); if (notices.length > 50) notices.shift(); emit('notice', note);   // for a phone that was put away meanwhile
      if (did) void Promise.resolve(activity({ kind: 'booking', name: [button, site].filter(Boolean).join(' · '), device: remote?.device(device)?.name ?? 'phone', reason: line })).catch((e) => log(`[link] the Activity row was not written: ${e?.message ?? e}`));
      bookingMoved(bookingId);
    },
    /* v6.9 s7 (0.2): what waits for a detail of his, to everyone who is looking; and what came of one he gave from his phone. */
    waiting: (details) => emit('booking.details', { details }),
    given: ({ bookingId, device, line, did, site }) => {
      const note = { id: `detail-${random(9).toString('hex')}`, text: line, at: now() }; notices.push(note); if (notices.length > 50) notices.shift(); emit('notice', note);
      if (did) void Promise.resolve(activity({ kind: 'booking', name: site ?? 'booking', device: remote?.device(device)?.name ?? 'phone', reason: line })).catch((e) => log(`[link] the Activity row was not written: ${e?.message ?? e}`));
      bookingMoved(bookingId);
    } }));
  /** Her card and her next question follow. */
  const bookingMoved = (id) => { if (mindReady()) void askMind('booking.moved', { id }, 10_000); };

  return {
    attachBookings, attachRemote(r) { remote = r; }, handleLocalUpgrade, handleRemoteUpgrade, handleLocal, view, enforceRemote, mindReady, paidNow, askMind, epoch, pickCounts: (pick) => pickApplies(state.get('brains'), pick),
    /** What TIA Home says happened; and that it ended. */
    fromHome(type, body) { const wrong = published(homeMind, type, body); if (wrong) log(`[link] not passed on from TIA Home: ${wrong}`); },
    homeEnded() { approvals.dropMind('home'); if (!mindWindow()) notWorking(); needsOf.home = []; tellNeeds(); },
    /** One event of LocAI Voice. True: it was a phone's, and the window is not told (link-ears.mjs). */
    voiceEvent: (e) => ears.event(e),
    /** A phone's message got no answer: its lines are told, or it would wait for ever. */
    turnFailed(deviceId, asked, reason, cancelled = false) { for (const c of conns) if (isRemote(c) && c.ready && c.deviceId === deviceId) tell(c, 'turn.failed', { asked, reason: String(reason ?? 'TIA did not answer that.').slice(0, 400), ...(cancelled ? { cancelled: true } : {}) }); },
    /** A preference changed anywhere: the windows follow at once, and Zero-egress ends every phone's line. */
    /** v6.9 S1 (C2): one of the Shelf's switches for phones moved, here or from a phone. */
    shelfChanged() { if (mindControls) tellControls(mindControls); },
    prefChanged(key, value) { for (const c of windows()) tell(c, 'tab.pref', { key: String(key), value: value ?? null }); setImmediate(() => { enforceRemote(); if (remoteAllowed()) alerts.allowed(); }); },
    /** Remote access was turned on. */ remoteOpened() { alerts.allowed(); },
    closeRemote(code = CLOSE.off) { for (const c of [...conns]) if (isRemote(c)) shut(c, code); tickets.dropDevice(null); looks.dropDevice(null); booked?.cancel(); },
    /** v6.9 s5: that phone's passkey does not count any more: neither does a yes given with it that is still on its way. */
    passkeyEnded(id) { booked?.cancel(id); },
    closeDevice(id) { alerts.forget(id); looks.dropDevice(id); booked?.cancel(id); for (const c of [...conns]) if (isRemote(c) && c.deviceId === id) shut(c, CLOSE.revoked); tickets.dropDevice(id); },
    serveTicket(req, res, path, address) { const m = TICKET_PATH.exec(path); return m ? tickets.serve(req, res, m[1], m[2], address) : null; },
    /** An address for one picture: is it waiting for one now, and here it is. */
    lookWaits: (path, address) => { const m = LOOK_PATH.exec(path); return m ? looks.waits(m[1], address) : null; }, pictureCame: (path, data, address) => pictureCame(LOOK_PATH.exec(path)?.[1] ?? '', data, address),
    shutdown() { closed = true; alerts.stop(); looks.stop(); for (const w of work.values()) clearTimeout(w.timer); if (watch) clearInterval(watch); for (const c of [...conns]) shut(c, CLOSE.closing); },
  };
}
