// ── link/desktopLink.ts (v6.8.8.13 session 4, Gate C2) — LocAI's own window on TIA Link ──
//
// This window holds TIA while it is open (home/windowHold.ts). Over one local line it says what happens here, does what Home hands it for a
// paired phone, and learns what it missed: what TIA Home said and did while no window was open, a setting changed elsewhere. The older
// long polls (remote/remoteRelay.ts) rest while the line is up and come back when it is not, so a launcher without the link works
// as before.
//
//   · The line is there with Remote access off and with Zero-egress on: it never leaves this Mac.
//   · A page cannot send LocAI's credential on a WebSocket, so it asks for a ticket first (a request that carries it) and shows that.
//   · An open window holds a Web Lock, so Chrome does not freeze it behind others; a request it does not acknowledge within 3 s is told
//     as "LocAI tab isn't awake", never left spinning.
import { APP_VERSION } from '../../../types';
import { taiPrefChangedElsewhere } from '../prefsStore';
import { hubLinkDesk, subscribeHubLinkDesk } from '../controls/seam';
import { askWorlds } from './worlds';
import { createTiaLinkClient, type LinkStatus } from './client';
import { watchComposer } from './composerContract';
import { createLinkMind, type LinkMindDeps } from './mindSide';
import { canonicalJson, LINK, type ChromeStatus, type EventType, type LinkEvent, type LinkNotice, type LinkTurn, type MindAnswer, type TabCapability } from './protocol';
import { startRemoteRelay, type RemoteRelayDeps } from '../remote/remoteRelay';
import { createPhoneSettle, type PhoneSettleDeps } from '../remote/phoneSettle';
import { remotePresence, subscribeRemotePresence } from '../remote/remotePresence';
import { getPendingApprovals, subscribeApprovals } from '../../toolApproval';

const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
const PLACE_KEY = 'locai:tia-link:place:v1', SEEN_KEY = 'locai:tia-link:away-seen:v1';
export const TAB_CAPABILITIES: readonly TabCapability[] = Object.freeze(['generate', 'interact', 'roundtable', 'gallery', 'hub-review']);
export const TAB_LOCK = 'locai-tab-awake';

/* ── what the screens read ── */
export interface DesktopLinkView {
  status: LinkStatus; chrome: ChromeStatus | null;
  /** What TIA Home and he said to each other while no window was open, until he has seen it. */
  away: LinkTurn[]; awayNotices: LinkNotice[];
}
const OFF: LinkStatus = { state: 'off', why: null, since: 0, resumed: null, home: null };
let view: DesktopLinkView = { status: OFF, chrome: null, away: [], awayNotices: [] };
const listeners = new Set<() => void>();
export const desktopLink = (): DesktopLinkView => view;
export const subscribeDesktopLink = (f: () => void): (() => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const show = (next: Partial<DesktopLinkView>) => { view = { ...view, ...next }; for (const f of [...listeners]) { try { f(); } catch { /* one reader never stops the others */ } } };
const store = { get: (k: string) => { try { return globalThis.localStorage?.getItem(k) ?? null; } catch { return null; } }, set: (k: string, v: string) => { try { globalThis.localStorage?.setItem(k, v); } catch { /* the whole picture next time */ } } };
/** The place on the line is kept for the next page only once what came before it has been read: a reload before that asks for it again. */
let place: string | null = null;
const unread = () => view.away.length > 0 || view.awayNotices.length > 0;
const keepPlace = (v: string | null = place) => { place = v; if (v && !unread()) store.set(PLACE_KEY, v); };
/** He has seen what happened while LocAI was closed. */
export function dismissAway(): void { const last = Math.max(0, ...view.away.map(t => t.at), ...view.awayNotices.map(n => n.at)); if (last) store.set(SEEN_KEY, String(last)); show({ away: [], awayNotices: [] }); keepPlace(); }

/** What happened in TIA Home, gathered from events as they come. A turn from this or another window is not news here. Pure over its map. */
export function gatherAway(turns: Map<string, LinkTurn>, e: LinkEvent, seenAt: number): boolean {
  const reply = (id: string) => `reply:${id}`, change = (id: string, patch: Partial<LinkTurn>) => { const t = turns.get(id); if (!t) return false; turns.set(id, { ...t, ...patch }); return true; };
  switch (e.type) {
    case 'snapshot': turns.clear(); for (const t of e.body.turns) if (t.where === 'home' && t.at > seenAt) turns.set(t.id, t); return true;
    case 'turn.user': { const at = e.body.startedAt ?? e.at; if (e.body.where !== 'home' || at <= seenAt) return false; turns.set(e.body.turnId, { id: e.body.turnId, role: 'user', text: e.body.text, at, where: 'home', done: true, ...(e.body.from ? { from: e.body.from } : {}) }); return true; }
    case 'response.started': { const at = e.body.startedAt ?? e.at; if (e.body.where !== 'home' || at <= seenAt) return false; turns.set(reply(e.body.responseId), { id: reply(e.body.responseId), role: 'assistant', text: '', at, where: 'home', done: false }); return true; }
    case 'response.delta': { const id = reply(e.body.responseId); return change(id, { text: e.body.replace ? e.body.text : (turns.get(id)?.text ?? '') + e.body.text }); }
    case 'response.route': return change(reply(e.body.responseId), { label: e.body.label });
    case 'response.completed': return change(reply(e.body.responseId), { text: e.body.text, done: true });
    case 'response.cancelled': return change(reply(e.body.responseId), { done: true, cancelled: true, ...(e.body.text !== undefined ? { text: e.body.text } : {}) });
    default: return false;
  }
}

export interface DesktopLinkDeps extends RemoteRelayDeps { subscribe: (f: () => void) => () => void; mode?: () => string;
  /** v6.8.8.14 s3 (0.2): ends the conversation, for one that only a phone began (remote/phoneSettle.ts). */ end?: (reason: string) => void | Promise<void>; microphoneAsked?: () => boolean; settleTimes?: PhoneSettleDeps['times'] }
/** Starts this window's line, and the older relay behind it. Returns its end. */
export function startDesktopLink(d: DesktopLinkDeps, o: Partial<Pick<Parameters<typeof createTiaLinkClient>[0], 'WebSocketImpl' | 'times' | 'where'>> & { composer?: boolean } = {}): () => void {
  const f = d.fetchImpl ?? ((...a: Parameters<typeof fetch>) => fetch(...a)), windowId = `tab-${(globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2).padEnd(12, '0')).slice(0, 48)}`;
  const away = new Map<string, LinkTurn>(), offs: Array<() => void> = [];
  let on = true;
  const visible = () => globalThis.document?.visibilityState !== 'hidden';
  const where = o.where ?? (async () => {
    const r = await f('/launcher/tai/link/ticket', { method: 'POST', headers: HEADERS, body: '{}' }); if (!r.ok) return null;
    const { ticket, subprotocol } = await r.json() as { ticket?: string; subprotocol?: string }; if (typeof ticket !== 'string' || subprotocol !== LINK.subprotocol) return null;
    const at = globalThis.location; return { url: `${at.protocol === 'https:' ? 'wss' : 'ws'}://${at.host}/launcher${LINK.path.local}`, protocols: [LINK.subprotocol, `${LINK.ticketPrefix}${ticket}`] };
  });
  const page: LinkMindDeps['page'] = (kind, b) => {
    const desk = hubLinkDesk();
    if (kind === 'verdict') return desk ? desk.verdict(b as never) as Promise<MindAnswer> : null;
    if (kind === 'run') return desk ? desk.open(b as never).then((r): MindAnswer => ('html' in r ? { ok: true, result: { html: r.html, title: r.title } } : 'base64' in r ? { ok: true, result: { base64: r.base64, name: r.name } } : { ok: false, code: r.code ?? 'refused', reason: r.reason })) : null;
    return askWorlds(kind, b, (type, body) => { if (/\.done$/.test(type)) { ends.push({ type, body, at: Date.now() }); if (ends.length > 12) ends.shift(); } publish(type, body); });   // v6.8.8.14 s2 (Gate B1): a make, an ask, the Gallery
  };
  /** How the last ones ended, said again after the line broke: Home takes each once. */
  const ends: Array<{ type: EventType; body: unknown; at: number }> = [];
  const composer = o.composer === false ? null : watchComposer(() => composerChanged?.());
  let composerChanged: (() => void) | null = null;
  const publish = <T extends EventType>(type: T, body: unknown) => { client.tell('tab.publish', { type, body: body as Record<string, unknown> }); };
  /* v6.8.8.14 s3 (0.2). A conversation that a phone's message starts here is known by it: none was open before, and its first words are the phone's. */
  const settle = d.end ? createPhoneSettle({ session: d.session, subscribe: d.subscribe, end: d.end, ...(d.microphoneAsked ? { microphoneAsked: d.microphoneAsked } : {}), busy: () => getPendingApprovals().length > 0 || remotePresence().phase !== 'idle', subscribeBusy: g => { const a = subscribeApprovals(g), p = subscribeRemotePresence(g); return () => { a(); p(); }; }, ...(d.settleTimes ? { times: d.settleTimes } : {}) }) : null;
  const openNow = () => { const s = d.session(); return s.mode !== 'text' && !['idle', 'stopped', 'error'].includes(s.state) ? s.sessionId : null; };
  const submit: RemoteRelayDeps['submit'] = async (text, origin, more) => { const was = openNow(), out = await d.submit(text, origin, more), is = openNow(); if (out.accepted && origin?.kind === 'remote' && is && is !== was) settle?.opened(is); return out; };
  if (settle) offs.push(() => settle.stop());
  const mind = createLinkMind({ where: 'window', publish: publish as LinkMindDeps['publish'], session: d.session, subscribe: d.subscribe, submit, stop: d.stop, ...(d.capabilities ? { capabilities: d.capabilities } : {}), ...(d.mode ? { mode: d.mode } : {}), page, ...(d.fetchImpl ? { fetchImpl: d.fetchImpl } : {}),
    composer: () => composer?.now() ?? null, subscribeComposer: g => { composerChanged = g; return () => { composerChanged = null; }; } });

  /* The Hub's result cards, as Mission Control shows them. */
  let cardsTold = '', cardsTimer: ReturnType<typeof setTimeout> | null = null, offDesk: (() => void) | null = null;
  const tellCards = (again = false) => { cardsTimer = null; const cards = hubLinkDesk()?.cards(); if (!cards) return; /* the Hub is not here yet, or not read: not "none" */ const now = canonicalJson(cards); if (!again && now === cardsTold) return; cardsTold = now; publish('review', { cards }); };
  const cardsSoon = () => { cardsTimer ??= setTimeout(tellCards, 500); };
  const watchDesk = () => { offDesk?.(); offDesk = hubLinkDesk()?.subscribe(cardsSoon) ?? null; cardsSoon(); readDesk(); };
  /** v6.8.8.14 Z.1: a phone is there, so the Hub's saved jobs are read, once. LocAI opened with no phone and no Hub on screen reads none, as before. */
  let phones = 0; const readDesk = () => { const desk = hubLinkDesk(); if (phones && desk?.load && !desk.cards()) void desk.load().then(cardsSoon, e => console.warn('[link] the Hub’s results could not be read', e)); };
  offs.push(subscribeHubLinkDesk(watchDesk), () => offDesk?.(), () => { if (cardsTimer) clearTimeout(cardsTimer); });

  const seenAt = () => Number(store.get(SEEN_KEY)) || 0;
  function heard(e: LinkEvent) {
    if (e.type === 'tab.request') {
      const { requestId, kind, body, until } = e.body;
      if (until !== undefined && Date.now() > until) return;   // he was told already that this did not happen
      client.tell('tab.ack', { requestId });
      void mind.handle(kind, body).then(r => { client.tell('tab.result', { requestId, ok: r.ok, ...(r.code ? { code: r.code } : {}), ...(r.reason ? { reason: r.reason.slice(0, 400) } : {}), ...(r.result ? { result: r.result } : {}) }); });
      if (kind === 'state') tellCards(true);
      return;
    }
    if (e.type === 'tab.phones') { phones = e.body.count; readDesk(); settle?.phones(e.body.count); return; }
    if (e.type === 'snapshot' || e.type === 'floor') settle?.talking((e.type === 'floor' ? e.body : e.body.floor).holder === 'phone');
    if (e.type === 'tab.pref') { taiPrefChangedElsewhere(e.body.key, e.body.value); return; }
    if (e.type === 'snapshot') show({ chrome: e.body.chrome, awayNotices: (e.body.notices ?? []).filter(n => n.at > seenAt()) });
    else if (e.type === 'chrome.status') show({ chrome: e.body });
    else if (e.type === 'notice' && e.body.at > seenAt()) show({ awayNotices: [...view.awayNotices.filter(n => n.id !== e.body.id), e.body].slice(-20) });
    if (gatherAway(away, e, seenAt())) { for (const [id, t] of away) if (t.at <= seenAt()) away.delete(id); show({ away: [...away.values()].sort((a, b) => a.at - b.at) }); }
  }
  place = null;
  const client = createTiaLinkClient({ where, app: { name: 'LocAI', version: APP_VERSION }, device: 'mac', window: () => ({ id: windowId, mind: true, visible: visible(), capabilities: [...TAB_CAPABILITIES] }),
    kept: { get: () => store.get(PLACE_KEY), set: keepPlace }, composer: () => composer?.now()?.contract ?? null, onEvent: heard,
    onStatus: s => { const was = view.status.state; show({ status: s }); if (s.state === 'ready' && was !== 'ready') { mind.start(); mind.everything(); watchDesk(); tellCards(true); for (const e of ends) if (Date.now() - e.at < 120_000) publish(e.type, e.body); } }, ...(o.WebSocketImpl ? { WebSocketImpl: o.WebSocketImpl } : {}), ...(o.times ? { times: o.times } : {}) });

  const seen = () => { client.tell('tab.visible', { visible: visible() }); };
  globalThis.document?.addEventListener?.('visibilitychange', seen); globalThis.document?.addEventListener?.('resume', client.wake);
  offs.push(() => { globalThis.document?.removeEventListener?.('visibilitychange', seen); globalThis.document?.removeEventListener?.('resume', client.wake); });
  const locks = (globalThis.navigator as Navigator | undefined)?.locks;
  if (locks?.request) { const let_go = new AbortController(); void locks.request(TAB_LOCK, { mode: 'shared' }, () => new Promise<void>(done => { if (let_go.signal.aborted) return done(); let_go.signal.addEventListener('abort', () => done(), { once: true }); })).catch(() => undefined); offs.push(() => let_go.abort()); }
  offs.push(startRemoteRelay({ ...d, submit, resting: () => client.status().state === 'ready' }));
  client.start();
  return () => { if (!on) return; on = false; mind.stop(); composer?.stop(); client.stop(); for (const g of offs) g(); show({ status: OFF, chrome: null }); };
}
