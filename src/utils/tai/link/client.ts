// ── link/client.ts (v6.8.8.13 session 4, Gate C1) — the client's half of TIA Link ──
//
// One client for every page that looks at her: LocAI's own window now (desktopLink.ts), the Home Screen app in v6.8.8.14 (`pocket/`). It
// imports nothing of LocAI's screens or stores, so a small page can carry it.
//
//   · It connects, says hello with the last event it holds, and gets what it missed, or the whole picture (`onEvent` 'snapshot').
//   · Both sides look after the line: it asks every 15 s and ends a line that is silent for 5 s, and comes back by itself, at once when
//     the page is shown again.
//   · What he asks (`send`) has an id for good. It is kept until Home answered it and sent again on the next line under the same id;
//     Home does each id once, so nothing is done twice. What only holds for this line (a ping, sound) is not kept.
import { LINK, envelopeOf, eventOf, parseMessage, proofText, type EventBodies, type IntentBodies, type IntentType, type LinkEvent } from './protocol';

export type LinkState = 'off' | 'connecting' | 'ready' | 'waiting' | 'refused';
export interface LinkStatus { state: LinkState; /** why it is not there, in a word of the contract (`zero-egress`, `revoked`, `auth`, …) */ why: string | null; since: number; resumed: 'delta' | 'snapshot' | null; home: string | null }
export type Ack = EventBodies['ack'];
interface Kept { get(): string | null; set(v: string): void }
interface Socket { send(s: string): void; close(code?: number, reason?: string): void; onopen: unknown; onmessage: unknown; onclose: unknown; onerror: unknown; readyState: number }
export interface LinkClientOptions {
  /** Where to connect and what to offer, asked for each line (a local ticket is good once). Null: not now, ask again later. */
  where: () => Promise<{ url: string; protocols: string[] } | null>;
  app: { name: string; version: string }; device: string;
  window?: () => IntentBodies['hello']['window'];
  /** Signs the challenge with this device's own key (a phone). Without it the line is LocAI's own window's. */
  sign?: (text: string) => Promise<string>;
  onEvent: (e: LinkEvent) => void;
  onStatus?: (s: LinkStatus) => void;
  /** Where {epoch, lastSeq} is kept between lines and pages. */
  kept?: Kept;
  /** The hash of the composer contract already held, so it is not sent again. */
  composer?: () => string | null;
  /** Makes and asks this phone has not heard the end of: Home says what became of each. */
  works?: () => string[];
  /* tests */
  WebSocketImpl?: new (url: string, protocols: string[]) => Socket; now?: () => number; times?: Partial<typeof TIMES>; tz?: () => string; newId?: () => string;
}
const TIMES = { pingEvery: LINK.pingEveryMs, pongWithin: LINK.pongWithinMs, openWithin: LINK.handshakeWithinMs, backFirst: 500, backMost: 30_000, answer: 90_000 };
/** Closed for a reason that trying again at once cannot change: it is tried seldom, and at once when he comes back to the page. */
const SETTLED: ReadonlySet<number> = new Set([LINK.close.auth, LINK.close.zeroEgress, LINK.close.revoked, LINK.close.off, LINK.close.protocol]);
/** Another page of this device took the line: this one waits until he comes back to it, or the two would take it from each other for ever. */
const YIELDED = LINK.close.replaced;
const NOT_QUEUED: ReadonlySet<string> = new Set(['hello', 'proof', 'ping', 'pong', 'voice.start', 'voice.sound', 'voice.keepalive', 'voice.end', 'heard', 'here', 'tab.publish', 'tab.ack', 'tab.result', 'tab.visible']);
export const newIntentId = (): string => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`).padEnd(16, '0').slice(0, 64);

export function createTiaLinkClient(o: LinkClientOptions) {
  const T = { ...TIMES, ...o.times }, now = o.now ?? (() => Date.now()), newId = o.newId ?? newIntentId;
  const tz = o.tz ?? (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } });
  let status: LinkStatus = { state: 'off', why: null, since: now(), resumed: null, home: null };
  let ws: Socket | null = null, line = 0, wanted = false, tries = 0, helloSent = false;
  let pingTimer: ReturnType<typeof setTimeout> | undefined, pongTimer: ReturnType<typeof setTimeout> | undefined, backTimer: ReturnType<typeof setTimeout> | undefined, openTimer: ReturnType<typeof setTimeout> | undefined;
  let place: { epoch: string; lastSeq: number } | null = null;
  try { const v = JSON.parse(o.kept?.get() ?? 'null') as { epoch?: unknown; lastSeq?: unknown } | null; if (typeof v?.epoch === 'string' && Number.isInteger(v.lastSeq)) place = { epoch: v.epoch, lastSeq: v.lastSeq as number }; } catch { /* the whole picture then */ }
  const waiting = new Map<string, { text: string; type: string; done: (a: Ack) => void; timer: ReturnType<typeof setTimeout> }>();

  const set = (state: LinkState, more: Partial<LinkStatus> = {}) => { status = { ...status, why: null, ...more, state, since: state === status.state ? status.since : now() }; o.onStatus?.(status); };
  const put = (text: string) => { try { if (ws && ws.readyState === 1) { ws.send(text); return true; } } catch { /* it is closing */ } return false; };
  const write = <X extends IntentType>(type: X, body: IntentBodies[X], id = newId()) => put(JSON.stringify(envelopeOf(id, type, body, now(), tz())));
  const quiet = () => { for (const t of [pingTimer, pongTimer, openTimer]) clearTimeout(t); pingTimer = pongTimer = openTimer = undefined; };

  function ping() {
    clearTimeout(pingTimer);
    pingTimer = setTimeout(() => { if (!write('ping', {})) return; pongTimer ??= setTimeout(() => drop('silent'), T.pongWithin); ping(); }, T.pingEvery);
  }
  /** This line is over, whatever the socket still thinks. */
  function drop(why: string) { const old = ws; if (!old) return; ws = null; line++; quiet(); old.onopen = old.onmessage = old.onclose = old.onerror = null; try { old.close(); } catch { /* gone */ } again(why); }
  function again(why: string | null, code = 0) {
    quiet();
    for (const [id, w] of waiting) if (NOT_QUEUED.has(w.type)) { clearTimeout(w.timer); waiting.delete(id); w.done({ id, ok: false, code: 'gone', reason: 'The line broke before your Mac answered.' }); }   // it held for that line only
    if (!wanted) { set('off'); return; }
    if (code === YIELDED) { set('refused', { why }); return; }
    const settled = SETTLED.has(code);
    set(settled ? 'refused' : 'waiting', { why });
    clearTimeout(backTimer);
    const wait = settled ? T.backMost : Math.min(T.backMost, T.backFirst * 2 ** Math.min(tries, 8)); tries++;
    backTimer = setTimeout(() => void connect(), wait * (0.75 + Math.random() * 0.5));
  }
  async function connect() {
    if (!wanted || ws) return;
    clearTimeout(backTimer); const mine = ++line; helloSent = false;
    if (status.state !== 'refused') set('connecting', { why: status.why });
    let to: { url: string; protocols: string[] } | null = null; try { to = await o.where(); } catch { /* not there */ }
    if (mine !== line || !wanted) return;
    if (!to) return again('no-launcher');
    let s: Socket; try { s = new (o.WebSocketImpl ?? (globalThis.WebSocket as never))(to.url, to.protocols); } catch { return again('blocked'); }
    ws = s;
    openTimer = setTimeout(() => { if (mine === line) drop('slow'); }, T.openWithin);
    s.onopen = () => { if (mine !== line) return; helloSent = write('hello', { protocol: { min: LINK.min, max: LINK.max }, app: o.app, device: o.device, tz: tz(), lastSeq: place?.lastSeq ?? null, epoch: place?.epoch ?? null, composer: o.composer?.() ?? null, ...(o.works?.().length ? { works: o.works().slice(-20) } : {}), ...(o.window ? { window: o.window() } : {}) }); };
    s.onmessage = (m: { data?: unknown }) => { if (mine === line) void take(String(m.data ?? ''), mine); };
    s.onclose = (e: { code?: number; reason?: string }) => { if (mine !== line) return; ws = null; line++; again(LINK.closeReasons[String(e.code)] ?? e.reason ?? null, e.code); };
    s.onerror = () => { /* its close follows */ };
  }
  async function take(text: string, mine: number) {
    const e = eventOf(parseMessage(text));
    clearTimeout(pongTimer); pongTimer = undefined;   // anything at all is a sign of life
    if (!e) return;   // a newer Home may say more than this page knows
    switch (e.type) {
      case 'challenge': {
        if (!o.sign || !helloSent) return drop('auth');
        const signature = await o.sign(proofText(e.body.nonce, o.device, e.epoch)).catch(() => null);
        if (mine !== line) return;
        if (signature === null) return drop('auth');
        write('proof', { signature }); return;
      }
      case 'upgrade': o.onEvent(e); return;
      case 'welcome': {
        clearTimeout(openTimer); tries = 0;
        if (place?.epoch !== e.epoch || e.body.resume === 'snapshot') place = { epoch: e.epoch, lastSeq: e.seq };
        o.onEvent(e); set('ready', { resumed: e.body.resume, home: e.body.home.version }); ping();
        for (const w of waiting.values()) put(w.text);   // asked before, not known to have arrived: Home does each id once
        return;
      }
      case 'ping': write('pong', {}); return;
      case 'pong': return;
      case 'ack': { const w = waiting.get(e.body.id); if (w) { clearTimeout(w.timer); waiting.delete(e.body.id); w.done(e.body); } return; }
      default:
        o.onEvent(e);
        if (place && e.epoch === place.epoch && e.seq > place.lastSeq) { place.lastSeq = e.seq; keep(); }
        else if (e.type === 'snapshot') keep();
    }
  }
  const keep = () => { try { if (place) o.kept?.set(JSON.stringify(place)); } catch { /* the whole picture next time */ } };
  /** He is back at the page: no waiting out a pause that was meant for a page nobody sees. */
  function wake() { if (!wanted) return; if (!ws) { tries = 0; void connect(); } else if (status.state === 'ready' && !pongTimer) { if (write('ping', {})) pongTimer = setTimeout(() => drop('silent'), T.pongWithin); } }
  const seen = () => { if (globalThis.document?.visibilityState !== 'hidden') wake(); };

  return {
    start() { if (wanted) return; wanted = true; tries = 0; globalThis.document?.addEventListener?.('visibilitychange', seen); globalThis.addEventListener?.('online', wake); globalThis.addEventListener?.('pageshow', wake); void connect(); },
    stop() {
      wanted = false; globalThis.document?.removeEventListener?.('visibilitychange', seen); globalThis.removeEventListener?.('online', wake); globalThis.removeEventListener?.('pageshow', wake);
      clearTimeout(backTimer); quiet(); const old = ws; ws = null; line++; if (old) { old.onopen = old.onmessage = old.onclose = old.onerror = null; try { old.close(1000, 'closing'); } catch { /* gone */ } }
      for (const [id, w] of waiting) { clearTimeout(w.timer); w.done({ id, ok: false, code: 'gone', reason: 'This page closed the line.' }); } waiting.clear(); set('off');
    },
    wake, status: () => status, lastSeq: () => place?.lastSeq ?? null,
    /** Something for this line only: false when there is none. */
    tell: <X extends IntentType>(type: X, body: IntentBodies[X]) => status.state === 'ready' && write(type, body),
    /** Something he asks. Resolves with Home's answer; it survives a lost line, and an answer that never comes is said as one. */
    send<X extends IntentType>(type: X, body: IntentBodies[X], id = newId()): Promise<Ack> {
      return new Promise(resolve => {
        const text = JSON.stringify(envelopeOf(id, type, body, now(), tz())), ready = status.state === 'ready';
        if (NOT_QUEUED.has(type) && !ready) return resolve({ id, ok: false, code: 'gone', reason: 'The line is not open.' });
        const timer = setTimeout(() => { waiting.delete(id); resolve({ id, ok: false, code: 'failed', reason: 'Your Mac did not answer.' }); }, T.answer);
        waiting.set(id, { text, type, done: resolve, timer });
        if (ready) put(text);
      });
    },
  };
}
export type TiaLinkClient = ReturnType<typeof createTiaLinkClient>;
