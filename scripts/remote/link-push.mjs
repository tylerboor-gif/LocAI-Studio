// ── scripts/remote/link-push.mjs (v6.8.8.14 session 3, Gate B) — a notice on his iPhone while TIA is closed there ──
//
// Web Push, sent by this Mac straight to the push service his iPhone named when he turned notices on. No package and no server of ours:
//   · who sends    RFC 8292 (VAPID): a P-256 key of this Mac's own (.locai/tai/remote/vapid.json, mode 600) signs a short pass for that service;
//   · what is sent RFC 8291 (`aes128gcm`): sealed for that phone's own key, so the push service carries bytes it cannot read;
//   · and inside   an id and a kind, nothing else (house rule 1). No word of his or hers, no name, no amount. The phone has the words (src/pocket/sw.ts).
//
// It fails closed: not with Remote access off, not with Zero-egress on, and only to the push services named here, over https. An address a phone gives is
// never simply called.
import { createCipheriv, createECDH, createHash, createHmac, createPrivateKey, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const PUSH_KINDS = Object.freeze(['approval', 'review', 'need', 'check']);
/** Every notice is this long before it is sealed, so its length says nothing of what it is. */
const PADDED = 256, RECORD = 4096, PASS_S = 12 * 3600, KEEP_S = 3600;
const b64 = (b) => Buffer.from(b).toString('base64url');
const hmac = (key, ...parts) => { const h = createHmac('sha256', key); for (const p of parts) h.update(p); return h.digest(); };

/* ── where a notice may go ── */
const HOSTS = [/^(?:[a-z0-9-]+\.)+push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^(?:[a-z0-9-]+\.)+notify\.windows\.com$/];
/** The address as it may be called, or null: https, the usual port, no login in it, and a push service named above. Pure. */
export function pushAddress(raw) {
  if (typeof raw !== 'string' || raw.length > 1000) return null;
  let u; try { u = new URL(raw); } catch { return null; }
  return u.protocol === 'https:' && !u.port && !u.username && !u.password && !u.hash && HOSTS.some((h) => h.test(u.hostname)) ? u.href : null;
}
const bytesOf = (v, n) => { if (typeof v !== 'string' || !/^[A-Za-z0-9_-]{1,200}={0,2}$/.test(v)) return null; const b = Buffer.from(v, 'base64url'); return b.length === n ? b : null; };
/** What a phone's browser gives when he allows notices, field by field, or null. Its key must be a point on the curve. Pure. */
export function subscriptionOf(raw) {
  const endpoint = pushAddress(raw?.endpoint), p256dh = bytesOf(raw?.keys?.p256dh, 65), auth = bytesOf(raw?.keys?.auth, 16);
  if (!endpoint || !p256dh || !auth) return null;
  try { const e = createECDH('prime256v1'); e.generateKeys(); e.computeSecret(p256dh); } catch { return null; }
  return { endpoint, keys: { p256dh: b64(p256dh), auth: b64(auth) } };
}
/** An id as a notice may carry it: the name of a thing, never words. Anything else goes without one. Pure. */
export const sealedId = (id) => (typeof id === 'string' && /^[A-Za-z0-9_.:-]{1,128}$/.test(id) ? id : 'tia');
/** All a notice says. Pure. */
export function payloadOf(id, kind) { if (!PUSH_KINDS.includes(kind)) throw new Error('No such notice.'); return JSON.stringify({ id: sealedId(id), kind }); }

/* ── RFC 8291: sealed for that phone ── */
/** `test` holds the sender's one-time key and the salt still (the RFC's own example). */
export function sealFor(keys, text, test = {}) {
  const theirs = Buffer.from(keys.p256dh, 'base64url'), auth = Buffer.from(keys.auth, 'base64url'), mine = createECDH('prime256v1');
  if (test.privateKey) mine.setPrivateKey(test.privateKey); else mine.generateKeys();
  const pub = mine.getPublicKey(), salt = test.salt ?? randomBytes(16), one = Buffer.from([1]);
  const ikm = hmac(hmac(auth, mine.computeSecret(theirs)), 'WebPush: info\0', theirs, pub, one);
  const prk = hmac(salt, ikm), key = hmac(prk, 'Content-Encoding: aes128gcm\0', one).subarray(0, 16), nonce = hmac(prk, 'Content-Encoding: nonce\0', one).subarray(0, 12);
  const said = Buffer.from(text, 'utf8'), pad = test.pad ?? Math.max(0, PADDED - said.length), c = createCipheriv('aes-128-gcm', key, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([said, Buffer.from([2]), Buffer.alloc(pad)])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(21); salt.copy(head); head.writeUInt32BE(RECORD, 16); head[20] = pub.length;
  return Buffer.concat([head, pub, body]);
}

/* ── RFC 8292: who sends ── */
/* v6.8.8.14 Z.1. Cause of `403 {"reason":"BadJwtToken"}` on Ty's iPhone: the pass named `mailto:tia@locai.local` as its contact, and Apple takes only one the
   public internet could reach. So a contact is a mailbox at a public domain or a public https address; every name that means something at home alone is refused. */
const HOME_ONLY = new Set(['localhost', 'local', 'localdomain', 'internal', 'intranet', 'lan', 'home', 'corp', 'private', 'arpa', 'test', 'example', 'invalid', 'onion']);
const publicHost = (h) => h.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(h) && !HOME_ONLY.has(h.slice(h.lastIndexOf('.') + 1));
/** The contact as a pass may carry it (`mailto:<user>@<public domain>` or `https://<public host>`), or null. Pure. */
export function validVapidSubject(raw) {
  if (typeof raw !== 'string' || raw.length > 320) return null;
  const mail = /^mailto:([a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64})@([^@\s]+)$/i.exec(raw.trim());
  if (mail) { const host = mail[2].toLowerCase(); return publicHost(host) ? `mailto:${mail[1]}@${host}` : null; }
  if (!/^https:\/\//i.test(raw.trim())) return null;
  let u; try { u = new URL(raw.trim()); } catch { return null; }
  return !u.username && !u.password && publicHost(u.hostname) ? `https://${u.hostname}` : null;
}
/** The first of these that is one: what he set himself (LOCAI_VAPID_SUBJECT), this Mac's own address on his tailnet, his Tailscale login. Pure. */
export const vapidSubjectOf = ({ set, host, ownerLogin }) => validVapidSubject(set) ?? (host ? validVapidSubject(`https://${host}`) : null) ?? (ownerLogin ? validVapidSubject(`mailto:${ownerLogin}`) : null);
export const NO_CONTACT = 'Apple takes a notice only from a Mac that names a public contact, and this one has none yet. Open TIA on your iPhone at your Mac’s own https://….ts.net address once, or put LOCAI_VAPID_SUBJECT=mailto:you@your-domain.com in LocAI’s .env, then try again.';
/** This Mac's key for notices, made once. One that cannot be read is said, never quietly replaced: every phone's notices hang on it. `subject`: the contact as it
 *  stands now. It may change; the key never does with it, so a phone that turned notices on before goes on getting them. */
export function vapidKeys(dir, subject = null) {
  const file = join(dir, 'vapid.json'), write = (v) => { const tmp = `${file}.${process.pid}.tmp`; writeFileSync(tmp, JSON.stringify(v, null, 2), { mode: 0o600 }); renameSync(tmp, file); };
  if (existsSync(file)) {
    let v; try { v = JSON.parse(readFileSync(file, 'utf8')); } catch { v = null; }
    if (!bytesOf(v?.publicKey, 65) || !bytesOf(v?.privateKey, 32)) throw new Error('This Mac’s key for notices (vapid.json) could not be read, so none are sent. Delete that file, and turn notices on again on each phone.');
    chmodSync(file, 0o600);
    const now = validVapidSubject(subject) ?? validVapidSubject(v.subject);
    if (now && now !== v.subject) { v = { ...v, subject: now }; try { write(v); } catch { /* a full disk: this run still has it, and the key on the disk is whole */ } }
    return { ...v, subject: now };
  }
  const jwk = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });
  const v = { publicKey: b64(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')])), privateKey: jwk.d, subject: validVapidSubject(subject) };
  mkdirSync(dir, { recursive: true, mode: 0o700 }); write(v);
  return v;
}
/** The pass for one push service: good for twelve hours, and for that service alone. */
export function vapidHeader(v, endpoint, now = Date.now()) {
  const pub = Buffer.from(v.publicKey, 'base64url'), key = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)), d: v.privateKey }, format: 'jwk' });
  const said = [{ typ: 'JWT', alg: 'ES256' }, { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + PASS_S, sub: v.subject }].map((o) => b64(JSON.stringify(o))).join('.');
  return `vapid t=${said}.${b64(sign('sha256', Buffer.from(said), { key, dsaEncoding: 'ieee-p1363' }))}, k=${v.publicKey}`;
}

/** `blocked()`: why nothing may be sent now, or null (Remote access off, Zero-egress on). `subject()`: this Mac's contact as it stands now, or null. */
export function createPushSender({ dir, blocked, subject = () => null, now = () => Date.now(), fetchImpl = (...a) => fetch(...a), log = () => {}, withinMs = 15_000 }) {
  let keys = null; const mine = () => { const s = subject(); if (!keys || (s && s !== keys.subject)) keys = vapidKeys(dir, s); return keys; };
  return {
    publicKey: () => mine().publicKey,
    /** One notice to one phone. `gone`: the push service says that phone is no longer there. */
    async send(sub, { id, kind, urgent = true }) {
      const why = blocked(); if (why) return { ok: false, code: 'blocked', reason: why };
      const to = subscriptionOf(sub); if (!to) return { ok: false, code: 'refused-address', reason: 'That is not the address of a push service LocAI knows, so nothing was sent.' };
      let r; try {
        const text = payloadOf(id, kind), me = mine(); if (!me.subject) return { ok: false, code: 'no-contact', reason: NO_CONTACT };   // never sent to be refused
        const pass = vapidHeader(me, to.endpoint, now());
        r = await fetchImpl(to.endpoint, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(withinMs), body: sealFor(to.keys, text),
          headers: { Authorization: pass, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(KEEP_S), Urgency: urgent ? 'high' : 'normal', Topic: createHash('sha256').update(text).digest('base64url').slice(0, 32) } });
      } catch (e) { log(`[remote] a notice was not sent: ${e?.name === 'TimeoutError' ? 'the push service did not answer' : e?.message ?? e}`); return { ok: false, code: 'failed', reason: e?.name === 'TimeoutError' ? 'The push service did not answer.' : String(e?.message ?? e).slice(0, 200) }; }
      if (r.status >= 200 && r.status < 300) { void r.body?.cancel?.().catch?.(() => {}); return { ok: true }; }
      const said = (await r.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160), who = new URL(to.endpoint).hostname;
      if (r.status === 404 || r.status === 410) return { ok: false, code: 'gone', reason: 'That phone’s address for notices has ended.' };
      log(`[remote] ${who} refused a notice: ${r.status} ${said}`);
      return { ok: false, code: 'refused', status: r.status, reason: `${who} refused it (${r.status}${said ? `: ${said}` : ''}).` };
    },
  };
}

/* ── when a notice is sent ── */
export const ALERT_TIMES = Object.freeze({ /** a yes given at the Mac at once needs no notice */ settleMs: 4000, /** a line that broke without a word: what it was told in this time may never have been seen */ unseenMs: 60_000, windowMs: 60_000, most: 3, /** a push service that did not take it is asked again, each time after twice as long, while the thing still waits */ retryMs: 30_000, retryMost: 600_000, tries: 8 });
/** What waits for him, to the phones that are not looking. Each thing once a phone; at most three a minute, the rest of a burst as one.
 *  `phones()`: [{ id }] with notices on · `looking(id)`: TIA is open in front of him there · `waits(id)`: it still waits. */
export function createAlerts({ phones, looking, waits, send, now = () => Date.now(), times = {} }) {
  const T = { ...ALERT_TIMES, ...times }, state = new Map(), kinds = new Map(), timers = new Set();
  const of = (phone) => { let s = state.get(phone); if (!s) state.set(phone, s = { told: new Set(), tries: new Map(), shown: new Map(), sent: [], held: new Set(), timer: null }); return s; };
  let over = false;
  const later = (ms, f) => { if (over) return null; const t = setTimeout(() => { timers.delete(t); f(); }, ms); t.unref?.(); timers.add(t); return t; };
  /** The push service did not take it now, and may in a while: no answer, too many, or a fault of its own. */
  const passing = (r) => r?.code === 'failed' || (r?.code === 'refused' && (r.status === 429 || r.status >= 500));
  function tell(phone, id) {
    const s = of(phone); if (s.told.has(id) || !waits(id)) return;
    if (looking(phone)) { s.shown.set(id, now()); while (s.shown.size > 50) s.shown.delete(s.shown.keys().next().value); return; }
    s.sent = s.sent.filter((t) => now() - t < T.windowMs);
    // Too many at once: they wait together, and the newest that still waits then stands for all of them. The app shows the rest.
    if (s.sent.length >= T.most) { s.held.add(id); s.timer ??= later(Math.max(1, T.windowMs - (now() - s.sent[0])), () => { s.timer = null; const still = [...s.held].filter((x) => waits(x) && !s.told.has(x)); s.held.clear(); if (still.length) tell(phone, still.at(-1)); }); return; }
    s.told.add(id); while (s.told.size > 300) s.told.delete(s.told.values().next().value);
    s.sent.push(now());
    void Promise.resolve(send(phone, { id, kind: kinds.get(id) ?? 'need' })).then((r) => {
      if (r?.ok) { s.tries.delete(id); return; }
      if (!r || r.code === 'blocked' || r.code === 'no-contact') { s.told.delete(id); return; }   // `allowed` asks again
      const n = (s.tries.get(id) ?? 0) + 1; if (!passing(r) || n > T.tries) return;
      s.tries.set(id, n); later(Math.min(T.retryMost, T.retryMs * 2 ** (n - 1)), () => { s.told.delete(id); tell(phone, id); });
    }, () => {});
  }
  return {
    /** Something new waits for him. */
    raise(id, kind) { if (kinds.has(id)) return; kinds.set(id, kind); while (kinds.size > 500) kinds.delete(kinds.keys().next().value); later(T.settleMs, () => { for (const p of phones()) tell(p.id, id); }); },
    /** It was answered, or is gone. The same thing waiting again later (a second revision of a result) is news again. */
    cleared(ids) { for (const id of ids) { kinds.delete(id); for (const s of state.values()) { s.told.delete(id); s.tries.delete(id); s.held.delete(id); s.shown.delete(id); } } },
    /** Notices may go out again (Zero-egress went off, Remote access on): what came up meanwhile and still waits is told now. */
    allowed() { later(T.settleMs, () => { for (const p of phones()) for (const id of kinds.keys()) tell(p.id, id); }); },
    /** Its line ended without the app having said that it was put away (iOS stopped it, the network went): what it was told last is told again, outside. */
    lost(phone) { const s = state.get(phone); if (!s) return; const at = now(), was = [...s.shown].filter(([, t]) => at - t < T.unseenMs).map(([id]) => id); s.shown.clear(); if (was.length) later(T.settleMs, () => { for (const id of was) tell(phone, id); }); },   // a line that is back by then is looked at again
    /** He put the app away, and had seen what was there. */
    seen(phone) { const s = state.get(phone); if (!s) return; for (const id of s.shown.keys()) s.told.add(id); s.shown.clear(); },
    forget(phone) { const s = state.get(phone); if (s?.timer) clearTimeout(s.timer); state.delete(phone); },
    stop() { over = true; for (const t of timers) clearTimeout(t); timers.clear(); },
  };
}
