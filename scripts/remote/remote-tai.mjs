/**
 * LocAI v6.8.6.3 Stage 2 Gate D — Remote TAI over the owner's private tailnet (Tailscale Serve), launcher side.
 *
 * Transport: the owner runs `tailscale serve --bg --https=443 http://127.0.0.1:8891`. LocAI never binds anything but
 * loopback, never uses Funnel, and never treats a forwarded request as "the owner at the Mac".
 *
 * Two surfaces:
 *  · LOCAL control (on the main launcher, behind the D0 boundary): /tai/remote/{state,settings,pair/start,
 *    devices/revoke,inbox,outbox,approval,snapshot}. The Mac's LocAI tab uses them: the owner's settings, pairing, and
 *    the RELAY that runs remote turns through TAI's normal typed path (src/utils/tai/remote/remoteRelay.ts).
 *  · The REMOTE listener, 127.0.0.1:8891, which exists only while Remote access is ON. It answers only the code-declared
 *    REMOTE_ROUTES. Every request must carry the owner's Tailscale login (`Tailscale-User-Login`, matched to the owner's
 *    configured login) AND a paired device credential (`Authorization: Bearer …`, stored only as a SHA-256 hash),
 *    except the page itself and the one-time pairing call (which needs the owner login and a short code shown on the Mac).
 *    The Tailscale header is a second factor only: LocAI does not rely on Serve stripping a forged copy (unverified,
 *    TAILSCALE_PROBE.md), because a forged header without a paired credential opens nothing.
 *
 * Remote v1 can: converse by text (iOS dictation is the keyboard's), see and answer pending approvals, read recent TAI
 * Activity and a capability summary, Stop, list and revoke devices, and turn Remote access off (kill switch). It cannot
 * reach Hub, spending, model accounts, Settings, Self-Build, the file system or any other launcher route.
 * Off by default. State: .locai/tai/remote/state.json (no plaintext credentials).
 *
 * v6.8.8.13 session 4: this listener also carries TIA Link (`GET /link/v1`, tia-link.mjs), the one live line. Zero-egress is the Mac's own
 * switch, so it shuts this whole listener's door too: asked at every request, every opening and every message. A phone's paid calls have a
 * daily limit of their own (link-rules.mjs), kept here.
 *
 * v6.8.8.14 session 1: `/remote/` is TIA's Home Screen app (src/pocket/, packed by pocket-assets.mjs). The page that was there stays at
 * `/remote/legacy`: the Ask TAI shortcut is paired there, and the app sends the links in its answers on to it. Every /remote/api route is as it was. A phone's message goes to her wherever she is: over the link to the window
 * or to TIA Home, and only when neither is on the link into the older queue that a window polls.
 */
import { createServer } from 'node:http';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REMOTE_PAGE } from './remote-page.mjs';
import { zeroEgressLine } from '../zero-egress.mjs';
import { homeKey, pairingSeal, pairingWords, publicKeyOf, signedBy } from './link-identity.mjs';
import { newPasskey, siteOf } from './link-passkey.mjs';
import { PHONE_HOLD_USD, approvalTier, createPhoneSpend } from './link-rules.mjs';
import { refuseUpgrade } from './ws-frame.mjs';
import { LINK, requestText } from './tia-link-protocol.mjs';
import { TICKET_PATH } from './link-tickets.mjs';
import { LOOK_MAX_BYTES, LOOK_PATH } from './link-look.mjs';
import { POCKET_FILES, createPocket } from './pocket-assets.mjs';
import { createPushSender, subscriptionOf, validVapidSubject, vapidSubjectOf } from './link-push.mjs';

export const REMOTE_PORT = 8891;
export const REMOTE_ROUTES = Object.freeze([
  // v6.8.8.14 s1: the Home Screen app's own files, each by name, and the older page.
  ...Object.keys(POCKET_FILES).map((path) => `GET ${path}`), 'GET /remote/legacy',
  'POST /remote/api/pair', 'GET /remote/api/state', 'POST /remote/api/say', 'GET /remote/api/turn',
  'GET /remote/api/approvals', 'POST /remote/api/approve', 'GET /remote/api/activity', 'GET /remote/api/capabilities',
  'POST /remote/api/stop', 'GET /remote/api/devices', 'POST /remote/api/devices/revoke', 'POST /remote/api/kill',
  // Stage 3 Gate F: the Ask TAI endpoint for the owner's iPhone Shortcut (same identity + paired credential rules).
  'POST /remote/api/ask',
  // Stage 3 Gate G: start an owner-created "from your shortcut" trigger; read delivered notices (the morning brief).
  'POST /remote/api/trigger', 'GET /remote/api/notices',
  // v6.8.8.13 s4: TIA Link. The line itself proves its device by signature; pairing and its answer need his login and a code or an
  // unguessable id; a ticket is one file or one finished page for one device, for two minutes.
  'GET /link/v1', 'POST /link/v1/pair', 'GET /link/v1/pair', 'GET /link/v1/file/<ticket>', 'GET /link/v1/run/<ticket>', 'POST /link/v1/look/<id>',
  // v6.8.8.14 s3 (Gate B): notices. Each request is signed by the paired phone's own key.
  'GET /link/v1/push/key', 'POST /link/v1/push/subscribe', 'POST /link/v1/push/unsubscribe', 'POST /link/v1/push/test',
]);
const SIGNED_ROUTES = new Set(['GET /link/v1/push/key', 'POST /link/v1/push/subscribe', 'POST /link/v1/push/unsubscribe', 'POST /link/v1/push/test']), SIGNED_FOR_MS = 5 * 60_000;
/** He asks for a test notice and puts the phone away: it is sent this much later. */
export const TEST_NOTICE_MS = 8000;
const NO_DEVICE_ROUTES = new Set([...Object.keys(POCKET_FILES).map((path) => `GET ${path}`), 'GET /remote/legacy', 'POST /remote/api/pair', 'GET /link/v1', 'POST /link/v1/pair', 'GET /link/v1/pair', 'GET /link/v1/file/<ticket>', 'GET /link/v1/run/<ticket>', 'POST /link/v1/look/<id>']);
const PAIR_TTL_MS = 5 * 60_000, TURN_TTL_MS = 10 * 60_000, APPROVAL_TTL_MS = 5 * 60_000, RELAY_FRESH_MS = 45_000;
const MAX_BODY = 16 * 1024, MAX_TEXT = 4000, MAX_DEVICES = 8, ASK_WAIT_MS = 25_000, ASK_REPLY_CHARS = 420, NONCE_TTL_MS = 10 * 60_000;
const sha = (s) => createHash('sha256').update(String(s)).digest('hex');
const sameHash = (a, b) => { try { return a.length === b.length && timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex')); } catch { return false; } };
// eslint-disable-next-line no-control-regex -- strip control characters from owner/device-supplied labels
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const NONCE = /^[A-Za-z0-9_-]{43}$/;   // 32 bytes, base64url
const sameText = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const MAC_ONLY = new Set(['send', 'delete', 'spend']);
const LOGIN = /^[^\s@]{1,64}@[^\s@]{1,190}$/;

/** The app could not be packed (the log says why): said plainly, with the page that needs no packing. */
const NO_APP_PAGE = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TIA</title><body style="font:18px/1.5 -apple-system,system-ui,sans-serif;margin:3rem 1.5rem"><h1>TIA’s app did not start</h1><p>Your Mac could not pack it. Restart LocAI there, and look at the lines marked [remote] in its window.</p><p><a href="/remote/legacy">Open the older page</a></p></body></html>';

export const remoteDirFor = (selfRoot) => join(selfRoot, '.locai', 'tai', 'remote');
const DEFAULT_STATE = Object.freeze({ schema: 'locai-remote/1', enabled: false, ownerLogin: null, publicHost: null, lookSenses: false, devices: [], killedAt: null, changedAt: null });

export function createRemoteTai({ dir, now = () => Date.now(), port = REMOTE_PORT, activity = () => [], log = () => {}, triggers = null, link = null, egress = () => null, /** what he set as this Mac's contact for notices (LOCAI_VAPID_SUBJECT), read when one goes */ vapidSubject = () => process.env.LOCAI_VAPID_SUBJECT, /** tests: the push service, and how long a test notice waits */ pushFetch, testNoticeMs = TEST_NOTICE_MS, pocket = createPocket({ selfRoot: join(import.meta.dirname, '..', '..'), log }) }) {
  const file = join(dir, 'state.json');
  let state = load();
  let pairing = null;                           // { codeHash, expiresAt, tries }
  const turns = new Map();                      // id → { id, deviceId, deviceName, text, at, status, reply?, reason? }
  const inbox = [];                             // items for the Mac relay: { kind: 'turn'|'stop', id, ... }
  const inboxWaiters = new Set();
  // Stop has its own channel: the relay watches it independently of the turn queue, so a Stop is never stuck behind the
  // very turn it is meant to stop.
  let stopSeq = 0; const stopWaiters = new Set();
  const approvals = new Map();                  // id → { id, deviceId, turnId, anyDevice, title, effect, summary, fields, at, expiresAt, decision?, by?, waiters }
  let relaySeenAt = 0, capabilitySnapshot = { at: null, items: [] };
  let lastPing = null;                          // Gate F: { at, device } — the Ask TAI shortcut's last test ping
  const nonces = new Map();                     // Gate F: `${deviceId}:${requestId}` → { turnId, at } (replay → same turn, never a second run)
  let server = null, listening = false;
  const rate = new Map();                       // key → { windowStart, count }
  const events = [];                            // bounded audit trail (no words): { at, kind, device?, route?, reason? }
  const audit = (kind, extra = {}) => { events.push({ at: now(), kind, ...extra }); if (events.length > 100) events.shift(); };

  function load() {
    try { if (!existsSync(file)) return { ...DEFAULT_STATE, devices: [] }; const s = JSON.parse(readFileSync(file, 'utf8')); return { ...DEFAULT_STATE, ...s, devices: Array.isArray(s.devices) ? s.devices : [] }; }
    catch { return { ...DEFAULT_STATE, devices: [], loadError: 'The remote access file could not be read, so remote access stays off.' }; }
  }
  function save() { mkdirSync(dir, { recursive: true }); const tmp = `${file}.${process.pid}.tmp`; writeFileSync(tmp, JSON.stringify({ ...state, loadError: undefined }, null, 2), { mode: 0o600 }); renameSync(tmp, file); }
  const publicDevice = (d) => ({ id: d.id, name: d.name, pairedAt: d.pairedAt, lastSeenAt: d.lastSeenAt ?? null, revokedAt: d.revokedAt ?? null, ...(d.publicKey ? { keyed: true } : {}), ...(d.push && !d.revokedAt ? { notices: true } : {}), ...(d.passkey && !d.revokedAt ? { faceId: d.passkey.at } : {}) });
  /** She can take a phone's message: a window or TIA Home on the link, or a window that polls as before. */
  const relayOnline = () => !!link?.mindReady() || now() - relaySeenAt < RELAY_FRESH_MS;
  /* A3.4: what phones' own paid calls cost today, beside the devices they came from. */
  const spend = createPhoneSpend({ now, load: () => ({ ...(state.remoteSpend ?? {}), capUsd: state.remoteDailySpendCapUsd }), save: ({ capUsd, ...rest }) => { state = { ...state, remoteDailySpendCapUsd: capUsd, remoteSpend: rest }; save(); } });
  /* v6.8.8.13 s5 (Gate 0): the paid brain a phone chose for its own messages (link-rules.mjs `phoneBrain`), by phone. For this run of LocAI only, as
     the Mac's own paid choice is; a phone that is removed, or access turned off, takes it along. */
  const picks = new Map();
  /** The one that answers this phone's messages now, or null (link-rules.mjs `pickApplies`). */
  const pickFor = (d) => { const p = picks.get(d.id); return p && link?.pickCounts(p) ? p : null; };
  /* v6.8.8.14 s3 (Gate B): each phone's address for notices is kept with that phone (state.json), and goes with it. */
  /** v6.8.8.14 Z.1: this Mac's name on his tailnet, as his own phone asked for it. A push service is told it as the contact for notices (link-push.mjs). */
  function noteHost(req) {
    const at = validVapidSubject(`https://${String(req.headers.host ?? '')}`), host = at?.slice('https://'.length) ?? null; if (!host || host === state.publicHost) return;
    state.publicHost = host; try { save(); } catch (e) { log(`[remote] this Mac's address could not be written down: ${e.message}`); }
  }
  const pusher = createPushSender({ dir, now, log, subject: () => vapidSubjectOf({ set: vapidSubject(), host: state.publicHost, ownerLogin: state.ownerLogin }), ...(pushFetch ? { fetchImpl: pushFetch } : {}), blocked: () => { const why = egress(); return why ? zeroEgressLine(why) : !state.enabled || state.loadError ? 'Remote access is off.' : null; } });
  const lastNotice = new Map(), testTimers = new Set(), usedSignatures = new Map();   // phone → { at, ok, reason? }
  const phonesWithNotices = () => state.devices.filter((x) => !x.revokedAt && x.publicKey && x.push);
  async function sendNotice(id, what) {
    const dev = state.devices.find((x) => x.id === id && !x.revokedAt), to = dev?.push; if (!to) return { ok: false, code: 'off', reason: 'Notices are off for that phone.' };
    const r = await pusher.send(to, what);
    lastNotice.set(id, { at: now(), ok: r.ok, kind: what.kind, ...(r.ok ? {} : { reason: r.reason }) }); audit('notice', { device: id, reason: r.ok ? what.kind : r.code });
    if (r.code === 'gone' && dev.push === to) { delete dev.push; save(); }   // the push service let that address go: it is not asked again
    return r;
  }
  /** Who signed this request, or why nobody did. A signature is good once, for five minutes, for exactly this route and body. */
  function signer(req, route, raw) {
    const id = clean(req.headers['x-tia-device'], 60), at = Number(req.headers['x-tia-at']), signature = String(req.headers['x-tia-signature'] ?? ''), dev = state.devices.find((x) => x.id === id && !x.revokedAt && x.publicKey);
    for (const [k, t] of usedSignatures) if (now() - t > 2 * SIGNED_FOR_MS) usedSignatures.delete(k);
    const asked = requestText(id, at, route, sha(raw)), once = Buffer.from(signature, 'base64url').subarray(0, 32).toString('hex');   // by its first half: the same signature can be written with two second halves
    if (!dev || !Number.isInteger(at) || Math.abs(now() - at) > SIGNED_FOR_MS || usedSignatures.has(once) || !signedBy(dev.publicKey, asked, signature)) return null;
    usedSignatures.set(once, now()); return dev;
  }
  async function noticeRoute(req, route, raw, body, send) {
    if (limited(`push:${addressOf(req)}`, 40)) return send(429, { error: 'Too many requests; wait a minute.', reason: 'rate' });
    const dev = signer(req, route, raw);
    if (!dev) { audit('refused', { route, reason: 'signature' }); return send(401, { error: 'This phone could not prove that it is paired with your Mac.', reason: 'device' }); }
    let key; try { key = pusher.publicKey(); } catch (e) { return send(503, { error: String(e?.message ?? e), reason: 'key' }); }
    const view = () => ({ key, on: !!dev.push, ...(dev.push ? { endpoint: sha(dev.push.endpoint).slice(0, 16) } : {}), last: lastNotice.get(dev.id) ?? null });
    if (route === 'GET /link/v1/push/key') return send(200, view());
    if (route === 'POST /link/v1/push/subscribe') {
      const to = subscriptionOf(body.subscription); if (!to) return send(422, { error: 'That is not the address of a push service LocAI knows.', reason: 'address' });
      dev.push = { ...to, at: now() }; save(); audit('notices-on', { device: dev.id }); return send(200, view());
    }
    if (route === 'POST /link/v1/push/unsubscribe') { delete dev.push; save(); audit('notices-off', { device: dev.id }); return send(200, view()); }
    if (!dev.push) return send(409, { error: 'Turn notices on first.', reason: 'off' });
    if (limited(`push-test:${dev.id}`, 5)) return send(429, { error: 'Five test notices a minute are enough. Wait a moment.', reason: 'rate' });
    const t = setTimeout(() => { testTimers.delete(t); void sendNotice(dev.id, { id: 'mac-test', kind: 'check' }); }, testNoticeMs); testTimers.add(t); t.unref?.();
    return send(202, { ok: true, inMs: testNoticeMs });
  }
  /* v6.9 session 5: a passkey of a paired phone's, for his yes to a booking step (link-passkey.mjs). The phone asks for a number, makes the passkey over it, and
     shows it on its own line; it is kept with that phone only after his yes here, and goes with the phone. */
  const passkeyAsks = new Map(), passkeyWaits = new Map(), passkeyNo = new Set();   // phone → { challenge, site, until } · { ask, passkey, until } · he said no here
  const passkeyLive = (m, id) => { const x = m.get(id); if (x && now() < x.until) return x; m.delete(id); return null; };
  const passkeyState = (d) => ({ state: passkeyLive(passkeyWaits, d.id) ? 'waiting' : d.passkey ? 'on' : 'off', ...(d.passkey ? { since: d.passkey.at } : {}), ...(passkeyNo.has(d.id) ? { refused: true } : {}) });
  function passkeyForget(id) { passkeyAsks.delete(id); passkeyWaits.delete(id); passkeyNo.delete(id); }
  function passkeyOff(d, by) { passkeyForget(d.id); if (!d.passkey) return; delete d.passkey; link?.passkeyEnded(d.id); save(); audit('passkey-off', { device: d.id, by }); }
  function askPasskey(d, body, origin) {
    const site = siteOf(origin), said = (code, reason) => ({ ok: false, code, reason });
    if (body.op === 'state') return { ok: true, result: passkeyState(d) };
    if (body.op === 'off') { passkeyOff(d, 'phone'); return { ok: true, result: passkeyState(d) }; }   // tighter: always
    if (!site) return said('refused', 'Face ID works only at this Mac’s own ts.net address.');
    if (body.op === 'begin') {
      const challenge = randomBytes(32).toString('base64url'); passkeyNo.delete(d.id); passkeyAsks.set(d.id, { challenge, site, until: now() + LINK.passkeyMs });
      return { ok: true, result: { challenge, rpId: site.rpId, user: Buffer.from(sha(`tia-passkey:${d.id}`), 'hex').subarray(0, 16).toString('base64url'), name: `TIA · ${d.name}` } };
    }
    const asked = passkeyLive(passkeyAsks, d.id); passkeyAsks.delete(d.id);   // one try
    if (!asked) return said('bad-challenge', 'That took too long. Start again.');
    const made = newPasskey(body, { challenge: asked.challenge, origin: asked.site.origin, rpId: asked.site.rpId });
    if (!made.ok || site.origin !== asked.site.origin) { audit('refused', { route: 'passkey', reason: made.why ?? 'origin', device: d.id }); return said('bad-passkey', 'Your Mac could not use that passkey. Start again.'); }
    passkeyWaits.set(d.id, { ask: randomBytes(9).toString('hex'), passkey: made.passkey, until: now() + LINK.passkeyMs }); audit('passkey-asked', { device: d.id });
    return { ok: true, result: passkeyState(d) };
  }
  const waitingPairs = new Map();               // A3.2: id → { id, name, commit, code, homeNonce, expiresAt, publicKey?, words? }: once it has words they wait for his yes at the Mac
  const pairOutcomes = new Map();               // id → 'paired' | 'refused' (what the phone is told when it asks)

  /* ── the remote listener: exists only while enabled ── */
  /** The lines of what is being answered and was asked while the door was open. Zero-egress cuts these; whoever asks after it is told why, and that answer goes out whole. */
  const answering = new Set();
  async function syncListener() {
    if (state.enabled && !state.loadError && !server) {
      // One request that goes wrong is answered as that; it never takes the launcher down with it.
      server = createServer((req, res) => { if (!egress()) { const line = req.socket; answering.add(line); res.once('close', () => answering.delete(line)); } void handleRemote(req, res).catch((e) => { log(`[remote] a request failed: ${e?.message ?? e}`); try { if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json', ...SECURITY_HEADERS }); res.end(JSON.stringify({ error: 'Your Mac could not do that.' })); } catch { /* gone */ } }); });
      server.on('upgrade', (req, socket, head) => { socket.on('error', () => socket.destroy()); try { handleRemoteUpgrade(req, socket, head); } catch (e) { log(`[remote] an opening failed: ${e?.message ?? e}`); socket.destroy(); } });
      await new Promise((resolve) => { server.once('error', (e) => { log(`[remote] could not listen on 127.0.0.1:${port}: ${e.message}`); server = null; listening = false; resolve(); }); server.listen(port, '127.0.0.1', () => { listening = true; log(`[remote] Remote TIA listening on 127.0.0.1:${port} (tailnet only, through Tailscale Serve)`); resolve(); }); });
    } else if ((!state.enabled || state.loadError) && server) {
      const s = server; server = null; listening = false;
      link?.closeRemote();   // its lines are no longer the server's own: they are ended by name
      await new Promise((resolve) => { s.close(() => resolve()); s.closeAllConnections?.(); });
      for (const w of [...inboxWaiters]) w(null); for (const w of [...stopWaiters]) w();
      log('[remote] Remote TIA stopped listening');
    }
  }
  async function setEnabled(on, why) {
    state = { ...state, enabled: !!on, ...(on ? { killedAt: null } : why === 'kill' ? { killedAt: now() } : {}), changedAt: now() };
    if (!on) { cancelDeviceWork(null, 'Remote access was turned off.'); pairing = null; picks.clear(); waitingPairs.clear(); passkeyAsks.clear(); passkeyWaits.clear(); for (const t of turns.values()) if (t.status === 'queued') Object.assign(t, { status: 'refused', reason: 'Remote access was turned off.' }); inbox.length = 0; for (const a of approvals.values()) if (!a.decision) settleApproval(a, false, 'remote access turned off'); }
    if (on) save(); else { try { save(); } catch (e) { log(`[remote] turned off, but that could not be written down: ${e.message}`); } }   // off is off, a full disk or not
    audit(on ? 'enabled' : why === 'kill' ? 'killed' : 'disabled'); await syncListener(); if (on) link?.remoteOpened?.();
  }

  /* ── remote request authorization ── */
  function limited(key, max, windowMs = 60_000) {
    const r = rate.get(key) ?? { windowStart: now(), count: 0 };
    if (now() - r.windowStart > windowMs) { r.windowStart = now(); r.count = 0; }
    r.count++; rate.set(key, r); if (rate.size > 500) rate.delete(rate.keys().next().value);
    return r.count > max;
  }
  /** One decision per remote request. Returns { ok, device } or { ok:false, code, error, reason }. */
  function authorize(req, route) {
    const h = req.headers;
    if (!state.enabled) return no(503, 'off', 'Remote access is off.');
    // v6.8.8.13 s4 (A3.1; Ty, 24 December): Zero-egress is this Mac's switch and shuts the phone out too, before anything else is looked at.
    { const why = egress(); if (why) return no(503, 'zero-egress', `${zeroEgressLine(why)} It can only be turned off at your Mac.`); }
    if (!REMOTE_ROUTES.includes(route)) return no(404, 'not-allowed', 'Not part of Remote TIA.');
    const login = String(h['tailscale-user-login'] ?? '').toLowerCase();
    if (!state.ownerLogin || !login || login !== state.ownerLogin) return no(403, 'identity', 'Only the owner’s tailnet identity can use Remote TIA.');
    if (h['tailscale-funnel-request'] !== undefined) return no(403, 'funnel', 'Public (Funnel) requests are refused.');
    if (h.origin !== undefined) { let o; try { o = new URL(String(h.origin)); } catch { return no(403, 'origin', 'Malformed Origin.'); } if (o.host.toLowerCase() !== String(h.host ?? '').toLowerCase()) return no(403, 'origin', 'Cross-site request refused.'); }
    noteHost(req);
    if (NO_DEVICE_ROUTES.has(route) || SIGNED_ROUTES.has(route)) return { ok: true, device: null };   // a signed one is judged with its body (`signer`)
    const m = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(String(h.authorization ?? ''));
    if (!m) return no(401, 'device', 'This device is not paired.');
    const hash = sha(m[1]), d = state.devices.find((x) => sameHash(x.tokenHash, hash));
    if (!d) return no(401, 'device', 'This device is not paired.');
    if (d.revokedAt) return no(401, 'revoked', 'This device was removed from Remote TIA.');
    if (limited(`d:${d.id}`, 120)) return no(429, 'rate', 'Too many requests; wait a minute.');
    if (now() - (d.lastSeenAt ?? 0) > 30_000) { d.lastSeenAt = now(); save(); }
    return { ok: true, device: d };
  }
  const no = (code, reason, error) => ({ ok: false, code, reason, error });

  function readBody(req) {
    return new Promise((resolve) => { let size = 0, over = false; const chunks = [];
      req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { over = true; return; } chunks.push(c); });
      req.on('end', () => { if (over) return resolve({ error: 'too-large' }); try { const raw = Buffer.concat(chunks).toString('utf8'); resolve({ raw, body: JSON.parse(raw || '{}') }); } catch { resolve({ error: 'invalid-json' }); } });
      req.on('error', () => resolve({ error: 'read-failed' })); });
  }
  const SECURITY_HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' };

  async function handleRemote(req, res) {
    const send = (code, body, type = 'application/json') => {
      // An answer that waited (a long poll) is looked at once more as it leaves: Zero-egress may have gone on meanwhile.
      const why = egress(); if (why && body?.reason !== 'zero-egress') { code = 503; type = 'application/json'; body = { error: zeroEgressLine(why), reason: 'zero-egress' }; }
      res.writeHead(code, { 'Content-Type': type, ...SECURITY_HEADERS, ...(type.startsWith('text/html') ? { 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } : {}) });
      res.end(type === 'application/json' ? JSON.stringify(body) : body);
    };
    let url; try { url = new URL(req.url || '/', 'http://remote.invalid'); } catch { return send(400, { error: 'Bad request.' }); }
    const path = url.pathname.replace(/\/{2,}/g, '/'), ticket = TICKET_PATH.exec(path), route = `${req.method} ${ticket ? `/link/v1/${ticket[1]}/<ticket>` : LOOK_PATH.test(path) ? '/link/v1/look/<id>' : path}`;
    if (url.pathname !== path || path.includes('..') || path.includes('%')) { audit('refused', { route: 'malformed', reason: 'path' }); return send(404, { error: 'Not part of Remote TIA.' }); }
    const gate = authorize(req, route);
    if (!gate.ok) { audit('refused', { route: REMOTE_ROUTES.includes(route) ? route : 'other', reason: gate.reason }); return send(gate.code, { error: gate.error, reason: gate.reason }); }
    const d = gate.device;
    if (Object.hasOwn(POCKET_FILES, path)) {
      let f; try { f = await pocket.file(path, { host: String(req.headers.host ?? ''), accepts: String(req.headers['accept-encoding'] ?? ''), has: String(req.headers['if-none-match'] ?? '') }); }
      catch { return send(503, POCKET_FILES[path] === 'page' ? NO_APP_PAGE : { error: 'TIA’s app could not be packed on your Mac.' }, POCKET_FILES[path] === 'page' ? 'text/html; charset=utf-8' : 'application/json'); }
      if (egress()) return send(503, { error: zeroEgressLine(egress()), reason: 'zero-egress' });   // looked at once more as it leaves, like every answer here
      res.writeHead(f.unchanged ? 304 : 200, { ...SECURITY_HEADERS, ...f.headers }); res.end(f.body); return;
    }
    if (ticket) { if (!link || limited(`ticket:${addressOf(req)}`, 240)) return send(link ? 429 : 404, { error: 'That link has ended. Open it again from TIA.' }); return link.serveTicket(req, res, path, addressOf(req)); }
    if (route === 'POST /link/v1/look/<id>') return takePicture(req, send, path);
    let body = {}, raw = '';
    if (req.method === 'POST') { const b = await readBody(req); if (b.error) return send(400, { error: 'Bad or oversized request.' }); body = b.body ?? {}; raw = b.raw; }
    // The request body is awaited: revalidate revocation/kill after it arrives, too.
    if (egress()) return send(503, { error: zeroEgressLine(egress()), reason: 'zero-egress' });
    if (d && (!state.enabled || d.revokedAt)) return send(401, { error: 'Remote authority was removed.', reason: 'revoked' });
    if (SIGNED_ROUTES.has(route)) return state.enabled ? noticeRoute(req, route, raw, body, send) : send(503, { error: 'Remote access is off.', reason: 'off' });
    switch (route) {
      case 'GET /remote/legacy': return send(200, REMOTE_PAGE, 'text/html; charset=utf-8');
      case 'GET /link/v1': return send(426, { error: 'This is a WebSocket.' });
      case 'POST /link/v1/pair': case 'POST /remote/api/pair': {
        if (route === 'POST /link/v1/pair' && body.cancel === true) {   // he saw other words on the phone
          const id = clean(body.id, 60), p = waitingPairs.get(id);
          if (p) { settlePair(p, false); audit('pair-mismatch', { reason: 'phone' }); }
          // He had said "They match" at the Mac already. The words were different, so the key that was let in is not this phone's: it goes.
          else if (state.devices.some((x) => x.id === id && !x.revokedAt)) { revoke(id, 'words'); pairOutcomes.set(id, 'refused'); audit('pair-mismatch', { reason: 'phone, after yes' }); }
          return send(200, { status: 'refused' });
        }
        if (route === 'POST /link/v1/pair' && body.id !== undefined) {   // the second half: the device shows the key it had sealed
          const p = pairWaiting(clean(body.id, 60)), publicKey = publicKeyOf(body.publicKey), nonce = String(body.nonce ?? '');
          if (!p || p.words) return send(409, { error: 'That pairing is not waiting for this. Start again with a new code.' });
          if (!publicKey || !NONCE.test(nonce) || !sameText(pairingSeal(publicKey, nonce), p.commit)) { settlePair(p, false); audit('pair-mismatch', { reason: 'seal' }); return send(403, { error: 'That is not the key this phone sealed. Start again with a new code.' }); }
          Object.assign(p, { publicKey, words: pairingWords({ code: p.code, homeKey: homeKey(dir), deviceKey: publicKey, homeNonce: p.homeNonce, deviceNonce: nonce }), code: null }); audit('pair-words', { device: p.id });
          return send(200, { ok: true, pending: true, id: p.id });   // the words are not sent: the phone makes them itself, so a changed key shows
        }
        if (limited('pair', 5, 10 * 60_000)) return send(429, { error: 'Too many pairing attempts; start a new code on the Mac in ten minutes.' });
        const code = clean(body.code, 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!pairing || now() > pairing.expiresAt) return send(403, { error: 'No pairing code is active. Start one on the Mac: Native capabilities → Remote access → Pair a device.' });
        if (!sameHash(sha(code), pairing.codeHash)) { if (++pairing.tries >= 5) pairing = null; audit('pair-failed'); return send(403, { error: 'That code is not right.' }); }
        // A3.2: a device with a key of its own. TIA Link always needs one; the older page and the shortcut pair with a credential, as before.
        // It seals its key first (link-identity.mjs says why); what it sealed comes with the second request.
        const wantsKey = route === 'POST /link/v1/pair' || body.commit !== undefined, commit = String(body.commit ?? '');
        if (wantsKey && !NONCE.test(commit)) return send(422, { error: 'Pairing needs a seal over this device’s own P-256 key.' });
        pairing = null; for (const id of [...waitingPairs.keys()]) pairWaiting(id);   // one that ran out holds no place
        if (state.devices.filter((x) => !x.revokedAt).length + waitingPairs.size >= MAX_DEVICES) return send(409, { error: 'Eight devices are paired already; remove one on the Mac first.' });
        if (wantsKey) {
          const p = { id: `dev-${randomBytes(16).toString('hex')}`, name: clean(body.name, 40) || 'Phone', commit, code, homeNonce: randomBytes(32).toString('base64url'), expiresAt: now() + LINK.pairingMs };
          waitingPairs.set(p.id, p); audit('pair-sealed', { device: p.id });
          return send(200, { ok: true, id: p.id, homePublicKey: homeKey(dir), homeNonce: p.homeNonce, expiresAt: p.expiresAt });
        }
        const token = randomBytes(32).toString('base64url'), dev = { id: `dev-${randomBytes(6).toString('hex')}`, name: clean(body.name, 40) || 'Phone', tokenHash: sha(token), pairedAt: now(), lastSeenAt: now(), revokedAt: null };
        state.devices.push(dev); save(); audit('paired', { device: dev.id });
        return send(200, { ok: true, token, device: publicDevice(dev) });
      }
      case 'GET /link/v1/pair': {
        if (limited('pair-look', 120)) return send(429, { error: 'Too many requests; wait a minute.' });
        const id = String(url.searchParams.get('id') ?? '').slice(0, 60), p = pairWaiting(id);
        return send(200, { status: p ? 'waiting' : pairOutcomes.get(id) ?? (state.devices.some((x) => x.id === id && !x.revokedAt) ? 'paired' : 'refused') });   // also after LocAI was started again
      }
      case 'GET /remote/api/state': return send(200, { enabled: state.enabled, device: publicDevice(d), macReady: relayOnline(), lookSenses: state.lookSenses, pendingApprovals: [...approvals.values()].filter((a) => !a.decision && visibleTo(a, d)).length });
      case 'POST /remote/api/say': {
        const text = clean(body.text, MAX_TEXT);
        if (!text) return send(422, { error: 'Nothing to send.' });
        if (!relayOnline()) return send(503, { error: 'LocAI is not open on the Mac, so TIA cannot answer. Open LocAI there (the Mac mini keeps it running).', reason: 'mac-offline' });
        if (tooMany()) return send(429, { error: 'TIA is still working on your earlier messages.' });
        const over = paidGate(d); if (over) return send(402, { error: over, reason: 'spend-cap' });
        const t = queueTurn(d, text, 'page', link?.paidNow());
        return send(202, { id: t.id, status: t.status });
      }
      case 'GET /remote/api/turn': {
        const t = turns.get(String(url.searchParams.get('id') ?? ''));
        if (!t || !(t.deviceId === d.id || t.via === 'ask')) return send(404, { error: 'No such message.' });
        const wait = Math.min(25_000, Math.max(0, Number(url.searchParams.get('wait')) || 0)), end = now() + wait;
        while ((t.status === 'queued' || t.status === 'running') && now() < end && state.enabled && !egress()) await new Promise((r) => setTimeout(r, 200));
        return send(200, { id: t.id, status: t.status, reply: t.reply ?? null, reason: t.reason ?? null, origin: `remote:${t.deviceName}`, via: t.via ?? 'page', ...(t.deviceId !== d.id ? { text: t.text } : {}) });
      }
      case 'GET /remote/api/approvals': return send(200, { approvals: [...approvals.values()].filter((a) => !a.decision && visibleTo(a, d) && now() < a.expiresAt).map(({ waiters, deviceId, ...a }) => ({ ...a, fromThisDevice: deviceId === d.id })) });
      case 'POST /remote/api/approve': {
        const a = approvals.get(clean(body.id, 40));
        if (!a || !visibleTo(a, d) || a.decision || now() > a.expiresAt) return send(404, { error: 'That approval is no longer waiting.' });
        // A3.5: what sends, deletes or spends is his to approve at the Mac, whichever page asks (its card is up there: remoteRelay.ts).
        if (body.approved === true && MAC_ONLY.has(approvalTier(a.capabilityId, a.effect))) { audit('refused', { device: d.id, reason: 'mac-only' }); return send(403, { error: 'Something that sends, deletes or spends is approved at your Mac.', reason: 'mac-only' }); }
        settleApproval(a, body.approved === true, `owner on ${d.name}`, d.id); audit(body.approved === true ? 'approved' : 'declined', { device: d.id });
        return send(200, { ok: true, decision: a.decision });
      }
      case 'GET /remote/api/activity': {
        let list; try { list = (await activity()) ?? []; } catch { list = []; }
        return send(200, { entries: list.slice(0, 30).map((e) => ({ id: e.id, at: e.createdAt, title: e.title, effect: e.effect, status: e.status, origin: e.why?.origin ?? 'local', verification: e.verification?.outcome ?? e.outcome ?? null, approvedBy: e.approval?.by ?? null })) });
      }
      case 'GET /remote/api/capabilities':
        if (link?.mindReady() && now() - (capabilitySnapshot.at ?? 0) > 120_000) { const r = await link.askMind('capabilities', {}, 10_000); if (r.ok) keepSnapshot(r.result?.items); }
        return send(200, { at: capabilitySnapshot.at, items: capabilitySnapshot.items, lookSenses: state.lookSenses });
      case 'POST /remote/api/stop': {
        for (const t of turns.values()) if (t.deviceId === d.id && t.status === 'queued') Object.assign(t, { status: 'cancelled', reason: 'Stopped from your phone.' });
        for (let i = inbox.length - 1; i >= 0; i--) if (inbox[i].kind === 'turn' && turns.get(inbox[i].id)?.status === 'cancelled') inbox.splice(i, 1);
        signalStop(); audit('stop', { device: d.id });
        return send(202, { ok: true });
      }
      case 'GET /remote/api/devices': return send(200, { devices: state.devices.map(publicDevice), you: d.id });
      case 'POST /remote/api/devices/revoke': return send(...revoke(clean(body.id, 40), d.id));
      case 'POST /remote/api/ask': {
        // Gate F: the owner's "Ask TAI" iPhone Shortcut. Same identity and paired-credential rules as the page (above),
        // its own rate limit, optional replay key, a short reply plus a link to the full turn. Anything needing approval
        // answers "Waiting for your approval in TAI" with a link to the Remote TAI page: never approved here.
        const link0 = linkFor(req, null);
        if (limited(`ask:${d.id}`, 20, 10 * 60_000)) return send(429, { status: 'rate', reply: 'Too many Ask TAI requests in ten minutes; try again shortly.', link: link0 });
        if (body.ping === true) { lastPing = { at: now(), device: d.name }; audit('ask-ping', { device: d.id }); return send(200, { status: 'ping', reply: relayOnline() ? 'TIA here. Your Ask TAI shortcut reached your Mac.' : 'Your Ask TAI shortcut reached your Mac, but LocAI is not open there, so TIA cannot answer yet.', macReady: relayOnline(), link: link0 }); }
        const text = clean(body.text ?? body.question ?? body.input, MAX_TEXT);
        if (!text) return send(422, { status: 'empty', reply: 'Ask TAI got no words. Dictate or type a question.', link: link0 });
        const key = typeof body.requestId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(body.requestId) ? `${d.id}:${body.requestId}` : null;
        for (const [k, v] of nonces) if (now() - v.at > NONCE_TTL_MS) nonces.delete(k);
        let t = key && nonces.has(key) ? turns.get(nonces.get(key).turnId) : null;
        if (!t) {
          if (!relayOnline()) return send(503, { status: 'mac-offline', reply: 'LocAI is not open on your Mac, so TIA cannot answer. Open LocAI there and ask again.', link: link0 });
          if (tooMany()) return send(429, { status: 'busy', reply: 'TIA is still working on earlier messages. Ask again in a moment.', link: link0 });
          const over = paidGate(d); if (over) return send(402, { status: 'spend-cap', reply: over, link: link0 });
          t = queueTurn(d, text, 'ask', link?.paidNow()); if (key) nonces.set(key, { turnId: t.id, at: now() });
        }
        const end = now() + Math.min(ASK_WAIT_MS, Math.max(1000, Number(body.waitMs) || ASK_WAIT_MS));
        while ((t.status === 'queued' || t.status === 'running') && !pendingApprovalFor(t.id) && now() < end && state.enabled && !egress()) await new Promise((r) => setTimeout(r, 200));
        const page = linkFor(req, t.id), pend = pendingApprovalFor(t.id);
        if (pend) return send(200, { status: 'waiting-approval', reply: `Waiting for your approval in TIA: ${pend.title}. Open the link to approve or decline.`, link: page, approval: { title: pend.title, summary: pend.summary } });
        if (t.status === 'queued' || t.status === 'running') return send(200, { status: 'working', reply: 'TIA is still working on it. Open the link for the full answer.', link: page });
        if (t.status !== 'answered') return send(200, { status: t.status, reply: t.reason || 'TIA could not answer that.', link: page });
        const short = shortReply(t.reply);
        return send(200, { status: 'answered', reply: short.text + (short.cut ? ' (The full answer is in the link.)' : ''), full: short.cut, link: page });
      }
      case 'POST /remote/api/trigger': {
        if (!triggers) return send(503, { status: 'unavailable', reply: 'Triggers are not available in this LocAI.' });
        if (!relayOnline()) return send(503, { status: 'mac-offline', reply: 'LocAI is not open on your Mac, so the trigger cannot run.' });
        const o = triggers.fireExternal(body.trigger ?? body.name ?? body.id, d.name, d.id); audit('trigger', { device: d.id, reason: o.body.status });
        return send(o.code, o.body);
      }
      case 'GET /remote/api/notices': return send(200, { notices: triggers ? triggers.notices('remote').map(({ id, name, at, headline, text }) => ({ id, name, at, headline, text })) : [] });
      case 'POST /remote/api/kill': send(200, { ok: true, enabled: false }); await setEnabled(false, 'kill'); return;
      default: return send(404, { error: 'Not part of Remote TIA.' });
    }
  }
  /** v6.8.8.14 s2 (Gate B2): one picture of his, to the address the line gave this phone for it. Its size and kind are looked at before a byte is read, the rest
   *  after the last. Zero-egress, his login and whether access is on were asked first and are asked again as it lands. */
  async function takePicture(req, send, path) {
    const address = addressOf(req), waits = link && !limited(`look:${address}`, 60) ? link.lookWaits(path, address) : null, type = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase(), said = Number(req.headers['content-length']);
    const refuse = (code, error, reason) => { req.resume(); return send(code, { error, reason }); };
    if (!waits) return refuse(404, 'That picture’s address has ended. Take it again.', 'gone');
    if (type !== waits.type) return refuse(415, 'Only a JPEG or PNG picture can be sent from here.', 'invalid');
    if (Number.isFinite(said) && said > LOOK_MAX_BYTES) return refuse(413, 'That picture is too large (6 MB at most).', 'too-large');
    const data = await new Promise((resolve) => { let size = 0; const parts = []; req.on('data', (b) => { size += b.length; if (size > waits.bytes) { for (const p of parts) p.fill(0); parts.length = 0; return; } parts.push(b); }); req.on('end', () => { const whole = size === waits.bytes ? Buffer.concat(parts) : null; for (const p of parts) p.fill(0); resolve(whole); }); req.on('error', () => resolve(null)); });
    if (!state.enabled || egress()) { data?.fill(0); return send(503, { error: egress() ? zeroEgressLine(egress()) : 'Remote access is off.', reason: egress() ? 'zero-egress' : 'off' }); }
    if (!data) return send(422, { error: 'The picture did not arrive whole. It was not used.', reason: 'invalid' });
    const r = link.pictureCame(path, data, address); audit('look', { device: waits.deviceId, reason: r.ok ? 'taken' : r.code });
    return send(r.ok ? 202 : r.status ?? 409, r.ok ? r.result : { error: r.reason, reason: r.code });
  }
  /* A3.4. `paid`: what is known of her brain now: true, false (nothing is billed), or null (it cannot be told, so it is held like a paid one). */
  const GATE = 'gate';
  /** Is there room under today's limit for one more paid turn? Null: yes, or it is not a paid one. */
  function paidGate(d) { return !link || (!pickFor(d) && link.paidNow() === false) ? null : room(); }
  function room() { const over = spend.admit(GATE); if (!over) spend.settle(GATE); else audit('refused', { reason: 'spend-cap' }); return over; }
  /** Queue one remote turn for her mind (the page's Send, the Ask TAI shortcut and TIA Link's `say` share this). */
  /** v6.9 s6 (B2): `goesOn`: the message of his that this one takes the place of, because he went on speaking. One that had not begun never does; one that has, her mind takes
   *  back and answers as one with this (remoteRelay.ts). `spoken`: said into the phone, not typed. */
  function queueTurn(d, text, via, paid = false, picture = null, { spoken = false, goesOn = null } = {}) {
    const t = { id: `rt-${randomBytes(6).toString('hex')}`, deviceId: d.id, deviceName: d.name, text, at: now(), status: 'queued', via }, pick = pickFor(d);
    if (link && (pick || paid !== false)) { spend.admit(t.id); t.held = true; }
    turns.set(t.id, t); prune(); push({ kind: 'turn', id: t.id, text, deviceId: d.id, deviceName: d.name, lookSenses: state.lookSenses, via, ...(pick ? { paid: pick.choice } : {}), ...(picture ? { picture } : {}), ...(spoken ? { spoken: true } : {}), ...(goesOn ? { goesOn } : {}) });
    audit(via === 'ask' ? 'ask' : 'turn', { device: d.id }); return t;
  }
  /** The turn is over: what it cost is counted, once, held or not (her brain can change between his ask and her answer). Never begun:
   *  nothing was. */
  function settleHeld(t, usd) { if (!t || t.counted || (!t.held && usd === undefined)) return; t.counted = true; t.held = false; spend.settle(t.id, usd); }
  /** Three at a time. One whose answer never came is given up after its time first, so it cannot hold a place for ever. */
  function tooMany(but = null) { prune(); return [...turns.values()].filter((t) => t.id !== but && (t.status === 'queued' || t.status === 'running')).length >= 3; }
  const pendingApprovalFor = (turnId) => [...approvals.values()].find((a) => a.turnId === turnId && !a.decision && now() < a.expiresAt) ?? null;
  /** A short spoken-length reply: whole sentences up to ~420 characters. */
  function shortReply(text) {
    const t = String(text ?? '').replace(/\s+/g, ' ').trim();
    if (t.length <= ASK_REPLY_CHARS) return { text: t, cut: false };
    let out = ''; for (const sentence of t.match(/[^.!?]+[.!?]+["”’)]*\s*|[^.!?]+$/g) ?? [t]) { if ((out + sentence).length > ASK_REPLY_CHARS) break; out += sentence; }
    return { text: (out || t.slice(0, ASK_REPLY_CHARS)).trim(), cut: true };
  }
  const linkFor = (req, turnId) => { const host = String(req.headers.host ?? ''); return /^[a-z0-9.-]{1,253}(?::\d{1,5})?$/i.test(host) ? `https://${host}/remote/${turnId ? `#turn=${turnId}` : ''}` : '/remote/'; };   // v6.8.8.14 s1: as it was; the app sends such a link on to the older page, where the shortcut is paired (src/pocket/main.tsx)
  /** May this device see / answer something that belongs to another of the owner's devices? Only Ask TAI turns, whose
   *  shortcut cannot show an approval itself (the owner opens the Remote TAI page, a paired device, to answer). */
  const visibleTo = (rec, d) => rec.deviceId === d.id || rec.anyDevice === true;

  function revoke(id, by = 'mac') {
    const dev = state.devices.find((x) => x.id === id);
    if (!dev) return [404, { error: 'No such device.' }];
    if (!dev.revokedAt) { dev.revokedAt = now(); audit('revoked', { device: id, by }); }
    passkeyForget(id); delete dev.passkey; picks.delete(id); delete dev.push; lastNotice.delete(id); link?.closeDevice(id);
    try { save(); } catch (e) { log(`[remote] a phone was removed, but that could not be written down: ${e.message}`); }
    cancelDeviceWork(id, 'This device was removed from Remote TIA.');
    for (const a of approvals.values()) if (a.deviceId === id && !a.decision) settleApproval(a, false, 'device removed');
    return [200, { ok: true, device: publicDevice(dev) }];
  }
  function cancelDeviceWork(deviceId, reason) {
    for (const t of turns.values()) if ((!deviceId || t.deviceId === deviceId) && ['queued', 'running'].includes(t.status)) { settleHeld(t, t.status === 'queued' || !t.held ? undefined : null); Object.assign(t, { status: 'cancelled', reason, doneAt: now() }); }
    for (let i = inbox.length - 1; i >= 0; i--) if (turns.get(inbox[i].id)?.status === 'cancelled') inbox.splice(i, 1);
    for (const a of approvals.values()) if ((!deviceId || a.deviceId === deviceId || a.decidedByDeviceId === deviceId) && !a.claimedAt) { a.invalidatedAt = now(); if (!a.decision) settleApproval(a, false, reason); }
    triggers?.cancelRemoteDevice?.(deviceId);
    signalStop();
  }
  /** Stop, to whoever has her: over the link at once, and to a window that polls. */
  function signalStop() { stopSeq++; for (const w of [...stopWaiters]) w(); if (link?.mindReady()) void link.askMind('stop', { everything: true, seq: stopSeq }, 10_000); }
  const liveTurn = (id) => {
    const t = turns.get(id), dev = t && state.devices.find(d => d.id === t.deviceId);
    return !!(state.enabled && t?.status === 'running' && dev && !dev.revokedAt && now() - t.at < TURN_TTL_MS);
  };
  function settleApproval(a, approved, by, deviceId = null) { a.decidedByDeviceId = deviceId; a.decision = approved ? 'approved' : 'declined'; a.by = by; a.decidedAt = now(); for (const w of a.waiters) w(); a.waiters.length = 0; }
  /** v6.8.8.14 s1. Cause: what became of a phone's message was kept for the older page, which asks for it; over TIA Link nobody asked, so a
   *  message she never took stood there without a word. */
  function tellFailed(t) { if (t.via === 'link') link?.turnFailed?.(t.deviceId, t.id, t.reason, t.status === 'cancelled'); }
  /** To her mind over the link, else into the queue an older window polls. */
  function push(item) {
    if (item.kind !== 'turn' || !link?.mindReady()) return enqueue(item);
    const t = turns.get(item.id); t.status = 'running';
    void link.askMind('turn', item, TURN_TTL_MS).then((r) => {
      if (r.ok || t.status !== 'running') return;   // its answer came through `outbox`
      settleHeld(t, !t.held || ['tab-not-awake', 'tia-not-available', 'refused'].includes(r.code) ? undefined : null);
      Object.assign(t, { status: 'failed', reason: r.reason ?? 'TIA did not take the message.', doneAt: now() }); tellFailed(t);
    });
  }
  function enqueue(item) { inbox.push(item); if (inbox.length > 20) inbox.shift(); for (const w of [...inboxWaiters]) w(true); }
  function prune() { for (const [k, t] of turns) if (now() - t.at > TURN_TTL_MS) { settleHeld(t, t.status === 'queued' || !t.held ? undefined : null); turns.delete(k); } for (const [k, a] of approvals) if (now() - a.at > APPROVAL_TTL_MS * 2) approvals.delete(k); }

  /* ── LOCAL control (main launcher; the D0 boundary already ran) ── */
  async function handleLocal(url, req, json, readBody) {
    if (!url.pathname.startsWith('/tai/remote/')) return false;
    const p = url.pathname.slice('/tai/remote/'.length), get = req.method === 'GET';
    if (!get && req.method !== 'POST') { json(405, { error: 'GET or POST.' }); return true; }
    let body = {};
    if (!get) { const b = await readBody(req); if (b.error) { json(400, { error: 'Bad or oversized request.' }); return true; } body = b.body ?? {}; }
    if (get && p === 'state') { json(200, view()); return true; }
    if (!get && p === 'settings') {
      if (body.ownerLogin !== undefined) { const l = String(body.ownerLogin ?? '').trim().toLowerCase(); if (l && !LOGIN.test(l)) { json(422, { error: 'Enter the Tailscale login you sign in with (name@domain).' }); return true; } state = { ...state, ownerLogin: l || null }; if (!state.ownerLogin && state.enabled) await setEnabled(false, 'no-owner'); save(); }
      if (body.remoteDailySpendCapUsd !== undefined && !spend.setCap(body.remoteDailySpendCapUsd)) { json(422, { error: 'A daily limit is an amount from 0 (no limit) to 1000 dollars.' }); return true; }
      if (typeof body.lookSenses === 'boolean') { state = { ...state, lookSenses: body.lookSenses }; save(); audit('look-senses', { reason: String(body.lookSenses) }); }
      if (typeof body.enabled === 'boolean') {
        if (body.enabled && !state.ownerLogin) { json(409, { error: 'Enter your Tailscale login first: only that identity can use Remote TIA.' }); return true; }
        if (body.enabled && state.loadError) { json(409, { error: state.loadError }); return true; }
        await setEnabled(body.enabled, 'owner');
        if (body.enabled && !listening) { json(503, { error: `LocAI could not listen on 127.0.0.1:${port}.`, ...view() }); return true; }
      }
      json(200, view()); return true;
    }
    if (!get && p === 'pair/start') {
      if (!state.enabled) { json(409, { error: 'Turn Remote access on first.' }); return true; }
      const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let code = ''; for (let i = 0; i < 8; i++) code += alphabet[randomInt(alphabet.length)];
      pairing = { codeHash: sha(code), expiresAt: now() + PAIR_TTL_MS, tries: 0 }; audit('pair-started');
      json(200, { code, expiresAt: pairing.expiresAt }); return true;
    }
    if (!get && p === 'pair/confirm') {   // A3.2: he compared the three words, here
      const w = pairWaiting(clean(body.id, 60));
      if (!w?.words) { json(409, { error: 'That phone is not waiting any more. Start again with a new code.' }); return true; }
      if (body.match !== true) { settlePair(w, false); audit('pair-mismatch', { reason: 'mac' }); json(200, view()); return true; }
      state.devices.push({ id: w.id, name: w.name, publicKey: w.publicKey, consentKey: null, tokenHash: '', pairedAt: now(), lastSeenAt: null, revokedAt: null });
      settlePair(w, true); save(); audit('paired', { device: w.id }); json(200, view()); return true;
    }
    if (!get && (p === 'passkey/confirm' || p === 'passkey/off')) {   // v6.9 s5: only here does a phone's passkey begin to count
      const id = clean(body.id, 60), dev = state.devices.find((x) => x.id === id && !x.revokedAt), w = passkeyLive(passkeyWaits, id);
      if (!dev) { json(404, { error: 'That phone is not paired.' }); return true; }
      if (p === 'passkey/off') { passkeyOff(dev, 'mac'); json(200, view()); return true; }
      // The passkey he was shown the question for, and no other: a phone can ask again while he reads.
      if (!w || w.ask !== body.ask) { json(409, { error: w ? 'That phone has asked again since. Look at it once more.' : 'That phone is not waiting any more. Start again there.' }); return true; }
      passkeyForget(id); if (body.allow === true) { dev.passkey = { ...w.passkey, at: now() }; save(); audit('passkey-on', { device: id }); } else { passkeyNo.add(id); audit('passkey-refused', { device: id }); }
      json(200, view()); return true;
    }
    if (!get && p === 'devices/revoke') { const [code, b] = revoke(clean(body.id, 40)); json(code, b); return true; }
    // The Mac relay: next remote item (long poll), the outcome of a turn, an approval request and its answer, a capability summary.
    if (get && p === 'inbox') {
      relaySeenAt = now();
      const wait = Math.min(25_000, Math.max(0, Number(url.searchParams.get('wait')) || 0));
      if (!inbox.length && wait && state.enabled) await new Promise((resolve) => { const t = setTimeout(() => { inboxWaiters.delete(done); resolve(); }, wait); const done = () => { clearTimeout(t); inboxWaiters.delete(done); resolve(); }; inboxWaiters.add(done); });
      relaySeenAt = now();
      const item = state.enabled ? inbox.shift() ?? null : null;
      if (item?.kind === 'turn') { const t = turns.get(item.id); if (!t || t.status !== 'queued' || !state.devices.some(d => d.id === t.deviceId && !d.revokedAt)) { json(200, { item: null }); return true; } t.status = 'running'; }
      json(200, { item, enabled: state.enabled }); return true;
    }
    if (get && p === 'stop') {
      relaySeenAt = now();
      const after = Number(url.searchParams.get('after')) || 0, wait = Math.min(25_000, Math.max(0, Number(url.searchParams.get('wait')) || 0));
      if (stopSeq <= after && wait && state.enabled) await new Promise((resolve) => { const t = setTimeout(() => { stopWaiters.delete(done); resolve(); }, wait); const done = () => { clearTimeout(t); stopWaiters.delete(done); resolve(); }; stopWaiters.add(done); });
      json(200, { seq: stopSeq, enabled: state.enabled }); return true;
    }
    if (!get && p === 'outbox') {
      const t = turns.get(clean(body.id, 40));
      // `spentUsd`: what the reply cost; null: billed, and nobody knows how much; not named: nothing was billed.
      const cost = body.spentUsd === null ? null : Number.isFinite(body.spentUsd) ? Number(body.spentUsd) + PHONE_HOLD_USD * Math.min(20, Math.max(0, Math.round(Number(body.unpriced) || 0))) : undefined;
      // v6.8.8.13 s5: her reply was still being written when the phone was answered (`open`): what it cost comes now, once.
      if (t?.costOpen && body.cost === true) { t.costOpen = false; settleHeld(t, cost); json(200, { ok: true }); return true; }
      if (!t || t.status !== 'running') { json(409, { error: 'That remote turn is no longer running.' }); return true; }
      const status = ['answered', 'refused', 'failed', 'cancelled', 'joined'].includes(body.status) ? body.status : 'failed';
      if (body.open === true) t.costOpen = true; else settleHeld(t, cost);   // open: what was held stays held; `prune` counts it if nothing more is heard
      Object.assign(t, { status, reply: body.reply == null ? null : String(body.reply).slice(0, 8000), reason: body.reason == null ? null : clean(body.reason, 300), doneAt: now() });
      if (status !== 'answered' && status !== 'joined') tellFailed(t);
      json(200, { ok: true }); return true;
    }
    if (!get && p === 'approval') {
      const deviceId = clean(body.deviceId, 40), dev = state.devices.find((x) => x.id === deviceId && !x.revokedAt);
      if (!state.enabled || !dev) { json(409, { error: 'That device cannot answer approvals now.' }); return true; }
      const turn = turns.get(clean(body.turnId, 40));
      if (!turn || !liveTurn(turn.id) || turn.deviceId !== deviceId) { json(409, { error: 'That remote turn is no longer authorized.' }); return true; }
      const a = { capabilityId: clean(body.capabilityId, 80), args: body.args ?? {}, id: `ra-${randomBytes(6).toString('hex')}`, deviceId, turnId: turn && turn.deviceId === deviceId ? turn.id : null, anyDevice: turn?.deviceId === deviceId && turn?.via === 'ask',
        title: clean(body.title, 120), effect: clean(body.effect, 20), summary: clean(body.summary, 600),
        // Stage 3 F0.1: the exact fields being approved, in words (a calendar event's title, start and end); read-only.
        fields: Array.isArray(body.fields) ? body.fields.slice(0, 8).map((f) => ({ label: clean(f?.label, 40), value: clean(f?.value, 200) })).filter((f) => f.label) : [],
        at: now(), expiresAt: now() + APPROVAL_TTL_MS, waiters: [] };
      approvals.set(a.id, a); prune(); json(200, { id: a.id, expiresAt: a.expiresAt }); return true;
    }
    if (get && p === 'approval') {
      const a = approvals.get(String(url.searchParams.get('id') ?? ''));
      if (!a) { json(404, { error: 'No such approval.' }); return true; }
      const wait = Math.min(25_000, Math.max(0, Number(url.searchParams.get('wait')) || 0));
      if (!a.decision && wait) await new Promise((resolve) => { const t = setTimeout(resolve, Math.min(wait, Math.max(0, a.expiresAt - now()))); a.waiters.push(() => { clearTimeout(t); resolve(); }); });
      if (!a.decision && now() >= a.expiresAt) settleApproval(a, false, 'no answer (remote)');
      json(200, { id: a.id, decision: a.decision ?? null, by: a.by ?? null }); return true;
    }
    if (!get && p === 'validate') {
      const turn = turns.get(clean(body.turnId, 40));
      // A3.4, asked again as it begins: the brain may be a paid one now that was free when he asked.
      if (turn && link && !turn.held && !turn.counted && liveTurn(turn.id) && link.paidNow() !== false) { const over = spend.admit(turn.id); if (over) { json(409, { error: over, code: 'spend-cap' }); return true; } turn.held = true; }
      if (!liveTurn(clean(body.turnId, 40)) || (body.capabilityId === 'sense.look' && !state.lookSenses)) { json(409, { error: 'This remote request was stopped, expired or revoked.' }); return true; }
      json(200, { ok: true }); return true;
    }
    if (!get && p === 'approval/claim') {
      const a = approvals.get(clean(body.id, 40));
      if (!a || a.decision !== 'approved' || a.invalidatedAt || a.claimedAt || (a.capabilityId === 'sense.look' && !state.lookSenses) || now() >= a.expiresAt || !liveTurn(a.turnId)) { json(409, { error: 'This remote approval is stale, expired or already used.' }); return true; }
      a.claimedAt = now(); json(200, { ok: true }); return true;
    }
    if (!get && p === 'snapshot') {
      keepSnapshot(body.items); json(200, { ok: true }); return true;
    }
    json(404, { error: 'Unknown remote control route.' }); return true;
  }
  function keepSnapshot(list) { capabilitySnapshot = { at: now(), items: Array.isArray(list) ? list.slice(0, 80).map((i) => ({ id: clean(i?.id, 80), title: clean(i?.title, 120), effect: clean(i?.effect, 20), enabled: i?.enabled === true, readiness: clean(i?.readiness, 40) })) : [] }; }
  function pairWaiting(id) { const p = waitingPairs.get(id); if (p && now() >= p.expiresAt) { settlePair(p, false); return null; } return p ?? null; }
  function settlePair(p, paired) { waitingPairs.delete(p.id); pairOutcomes.set(p.id, paired ? 'paired' : 'refused'); while (pairOutcomes.size > 50) pairOutcomes.delete(pairOutcomes.keys().next().value); }
  /** The tailnet address Serve says a request came from. A second thing to match, never who someone is. */
  const addressOf = (req) => String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim().slice(0, 60) || null;

  /* ── TIA Link's opening: a stricter Origin than a request's, because a browser asks no permission first for a WebSocket ── */
  function handleRemoteUpgrade(req, socket, head) {
    const refuse = (g, route = 'GET /link/v1') => { audit('refused', { route, reason: g.reason }); refuseUpgrade(socket, g.code, { error: g.error, reason: g.reason }); };
    let path; try { path = new URL(req.url || '/', 'http://remote.invalid').pathname; } catch { path = ''; }
    if (path !== LINK.path.remote || !link) return refuse(no(404, 'not-allowed', 'Not part of Remote TIA.'), 'other');
    const gate = authorize(req, 'GET /link/v1'); if (!gate.ok) return refuse(gate);
    if (req.headers.origin === undefined) return refuse(no(403, 'origin', 'TIA Link is opened by its own page or app.'));   // one that differs was refused by `authorize`
    if (limited(`link:${addressOf(req)}`, 30)) return refuse(no(429, 'rate', 'Too many openings; wait a minute.'));
    link.handleRemoteUpgrade(req, socket, head, addressOf(req), String(req.headers.origin));
  }
  /** What TIA Link needs of the devices and settings kept here. */
  link?.attachRemote({ enabled: () => state.enabled && !state.loadError, device: (id) => state.devices.find((x) => x.id === id) ?? null, spend,
    seen: (id) => { const d = state.devices.find((x) => x.id === id); if (d) { d.lastSeenAt = now(); save(); audit('link', { device: id }); } }, refused: (reason) => audit('refused', { route: 'GET /link/v1', reason }),
    revoke: (id, by) => revoke(id, by), room, pickOf: (id) => picks.get(id) ?? null, pick: (id, p) => { if (p) picks.set(id, p); else picks.delete(id); }, kill: () => setEnabled(false, 'kill'), stopLooking: () => { state = { ...state, lookSenses: false }; save(); audit('look-senses', { reason: 'false' }); },
    /** v6.9 s6 (B2): how a message of his stands: being answered, or answered this long ago; null when it is not here. */
    messageOf(id) { const t = turns.get(id); return t ? { deviceId: t.deviceId, live: t.status === 'queued' || t.status === 'running', answeredMsAgo: t.status === 'answered' && t.doneAt ? now() - t.doneAt : null } : null; },
    say(d, text, { paid, picture = null, spoken = false, goesOn = null }) {
      const said = clean(text, MAX_TEXT); if (!said) return { ok: false, code: 'invalid', reason: 'Nothing to send.' };
      const before = goesOn ? turns.get(goesOn) : null, begun = before?.deviceId === d.id ? before : null;
      if (tooMany(begun?.id)) return { ok: false, code: 'busy', reason: 'TIA is still working on your earlier messages.' };
      const over = paid === false && !pickFor(d) ? null : room(); if (over) return { ok: false, code: 'spend-cap', reason: over };
      if (begun?.status === 'queued') { settleHeld(begun, undefined); Object.assign(begun, { status: 'joined', doneAt: now() }); for (let i = inbox.length - 1; i >= 0; i--) if (inbox[i].id === begun.id) inbox.splice(i, 1); }
      return { ok: true, turn: queueTurn(d, said, 'link', paid, picture, { spoken, goesOn: begun && begun.status !== 'joined' ? begun.id : null }).id };
    },
    passkey: { ask: askPasskey, used: (id, count) => { const d = state.devices.find((x) => x.id === id); if (d?.passkey && d.passkey.count !== count) { d.passkey.count = count; save(); } } },
    push: { phones: () => phonesWithNotices().map(({ id }) => ({ id })), send: sendNotice },
    /** Zero-egress went on: an answer on its way to a phone does not finish. */
    owns: (id, deviceId) => turns.get(id)?.deviceId === deviceId,
    cut: () => { if (egress()) for (const line of [...answering]) line.destroy(); },
    cancelQueued(id) { const t = turns.get(id); if (!t || t.status !== 'queued') return false; settleHeld(t, undefined); Object.assign(t, { status: 'cancelled', reason: 'Stopped from your phone.', doneAt: now() }); for (let i = inbox.length - 1; i >= 0; i--) if (inbox[i].id === id) inbox.splice(i, 1); return true; } });

  const view = () => ({ enabled: state.enabled, listening, port, ownerLogin: state.ownerLogin, lookSenses: state.lookSenses, devices: state.devices.map((d) => ({ ...publicDevice(d), ...(pickFor(d) ? { brain: pickFor(d).name } : {}) })), killedAt: state.killedAt,
    pairing: pairing && now() < pairing.expiresAt ? { active: true, expiresAt: pairing.expiresAt } : { active: false }, relayOnline: relayOnline(), loadError: state.loadError ?? null, routes: REMOTE_ROUTES, events: events.slice(-20), askPing: lastPing,
    passkeys: state.devices.filter((d) => !d.revokedAt && passkeyLive(passkeyWaits, d.id)).map((d) => ({ id: d.id, name: d.name, ask: passkeyWaits.get(d.id).ask, expiresAt: passkeyWaits.get(d.id).until })),
    blocked: egress(), spend: spend.view(), pairs: [...waitingPairs.values()].filter((p) => p.words && now() < p.expiresAt).map(({ id, name, words, expiresAt }) => ({ id, name, words, expiresAt })), link: link?.view() ?? null });

  void syncListener();
  return { handleLocal, view, routes: REMOTE_ROUTES, ready: () => syncListener(), shutdown: async () => { for (const t of testTimers) clearTimeout(t); link?.closeRemote(LINK.close.closing); if (server) { const s = server; server = null; listening = false; await new Promise((r) => { s.close(() => r()); s.closeAllConnections?.(); }); } } };
}
