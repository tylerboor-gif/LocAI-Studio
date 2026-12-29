// A paired phone or a LocAI window, for tests of TIA Link: a WebSocket opened by hand, so a test can send any Host, Origin and Tailscale
// header (Node's own WebSocket may not), and a device with a real P-256 key. It holds no list of its own: what it signs and
// the frames it writes come from the contract's own files (house rule 22).
import { Agent, request } from 'node:http';
import { generateKeyPairSync, randomBytes, sign, createHash } from 'node:crypto';
import { encodeFrame, encodeClose, createFrameReader, acceptKey, OP } from '../../scripts/remote/ws-frame.mjs';
import { pairingSeal, pairingWords, publicKeyOf } from '../../scripts/remote/link-identity.mjs';
import { LINK, approvalRecord, approveText, canonicalJson, proofText } from '../../scripts/remote/tia-link-protocol.mjs';
import { passkeyChallenge } from '../../scripts/remote/link-passkey.mjs';

export const PHONE_HOST = 'mac.tailnet-1234.ts.net', OWNER = 'owner@example.com';
/** One plain request, answered: { status, headers, buf, text, json }. `body`: an object goes as JSON, words and bytes as they are.
 *  v6.9 S2 (Gate 0): the one copy for every TIA Link test. A server may refuse while the body is still being written, and four things made that a race: a client that
 *  says it will close is cut by the server the moment it has answered (EPIPE before the answer was read); a line left over in Node's pool may be one a closed rig ended; the port
 *  of one may be another rig's by now; and an error of the writing half was taken for the answer. So each request has a line of its own, says that it stays, and once an answer has
 *  begun it is read to its end; then the line is let go, whatever was not written. */
export function askHttp(port, path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const agent = new Agent({ keepAlive: true, maxSockets: 1 }), over = (f, x) => { f(x); agent.destroy(); }; let answered = false;
    const failed = (e) => { if (!answered) over(reject, new Error(`${method} ${path} got no answer: ${e.code ?? ''} ${e.message}`)); };
    const req = request({ host: '127.0.0.1', port, path, method, headers, agent }, (res) => {
      answered = true; const c = []; res.on('data', (d) => c.push(d)); res.on('error', () => {});
      res.on('close', () => { if (!res.complete) over(reject, new Error(`${method} ${path}: its answer (${res.statusCode}) was cut off`)); });
      res.on('end', () => { const buf = Buffer.concat(c), text = buf.toString(); let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ } over(resolve, { status: res.statusCode, headers: res.headers, buf, text, json }); });
    });
    req.on('error', failed); req.end(body === undefined || typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  });
}
/** Opens a line. Resolves { status } when refused, or the open line. */
export function openLine({ port, path = LINK.path.remote, headers = {}, protocols = [LINK.subprotocol] }) {
  return new Promise((resolve, reject) => {
    const key = randomBytes(16).toString('base64');
    const req = request({ host: '127.0.0.1', port, path, method: 'GET', headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': key, ...(protocols.length ? { 'Sec-WebSocket-Protocol': protocols.join(', ') } : {}), ...headers } });
    req.on('error', reject);
    req.on('response', (res) => { let b = ''; res.on('data', (c) => { b += c; }); res.on('end', () => { let json = null; try { json = JSON.parse(b); } catch { /* not JSON */ } resolve({ status: res.statusCode, json, headers: res.headers }); }); });
    req.on('upgrade', (res, socket, head) => {
      if (res.headers['sec-websocket-accept'] !== acceptKey(key)) return reject(new Error('the server’s accept key is wrong'));
      const got = [], waiters = new Set(), reader = createFrameReader({ masked: false, maxMessageBytes: 32 * 1024 * 1024 });
      let ended = null, seq = 0, over; const closed = new Promise((r) => { over = r; });
      const end = (code, reason) => { if (ended) return; ended = { code, reason, at: Date.now() }; over(ended); for (const w of [...waiters]) w(); };
      const mask = () => randomBytes(4);
      const line = { status: 101, got, closed, socket, protocol: res.headers['sec-websocket-protocol'], get ended() { return ended; },
        raw: (text) => socket.write(encodeFrame(OP.text, text, { mask: mask() })), bytes: (b) => socket.write(b),
        send(type, body = {}, id = `test-intent-${String(++seq).padStart(4, '0')}-${key.replace(/[^A-Za-z0-9]/g, '').slice(0, 8)}`) { line.raw(JSON.stringify({ v: 1, id, type, at: Date.now(), tz: 'America/New_York', body })); return id; },
        /** The first message, now or to come, that fits; fails by naming what did come. */
        until(f, what = 'a message', ms = 10_000) { return new Promise((ok, no) => { const look = () => { const m = got.find(f); if (m) { done(); ok(m); } else if (ended) { done(); no(new Error(`the line ended (${ended.code} ${ended.reason}) before ${what}; it had: ${got.map((x) => x.type).join(', ')}`)); } }; const t = setTimeout(() => { done(); no(new Error(`waited ${ms} ms for ${what}; got: ${got.map((x) => x.type).join(', ')}`)); }, ms), done = () => { clearTimeout(t); waiters.delete(look); }; waiters.add(look); look(); }); },
        of: (type) => got.filter((m) => m.type === type),
        /** Asks something and gives Home's answer to it. */
        async ask(type, body = {}, id) { const i = line.send(type, body, id); return (await line.until((m) => m.type === 'ack' && m.body.id === i, `the answer to ${type}`)).body; },
        close(code = 1000, reason = '') { socket.write(encodeClose(code, reason, { mask: mask() })); return closed; }, cut() { socket.destroy(); return closed; } };
      const take = (b) => { for (const f of reader.push(b)) { if (f.type === 'text') { got.push(JSON.parse(f.text)); for (const w of [...waiters]) w(); } else if (f.type === 'ping') socket.write(encodeFrame(OP.pong, f.data, { mask: mask() })); else if (f.type === 'close') { end(f.code, f.reason); socket.end(); } } };
      socket.on('data', take); socket.on('error', () => end(1006, '')); socket.on('close', () => end(1006, ''));
      if (head?.length) take(head);
      resolve(line);
    });
    req.end();
  });
}
/** A device with a key of its own, as a phone makes one. */
export function makeDevice(name = 'iPhone') {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const signed = (text) => sign('sha256', Buffer.from(text, 'utf8'), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  const d = { name, id: null, privateKey, publicKey, jwk: publicKey.export({ format: 'jwk' }), spki: publicKey.export({ format: 'der', type: 'spki' }).toString('base64'), sign: signed,
    proof: (challenge) => signed(proofText(challenge.body.nonce, d.id, challenge.epoch)),
    /** The signed yes to what `approval.challenge` answered: the digest is of what this device shows. */
    yes(result) { const digest = createHash('sha256').update(canonicalJson(approvalRecord(result, result.shown, result.challenge))).digest('hex'); return { requestId: result.requestId, digest, challenge: result.challenge, signature: signed(approveText(digest, d.id)) }; } };
  return d;
}
/* v6.9 s5: a passkey as an authenticator writes it (WebAuthn): authenticator data, client data and an ES256 signature over both. */
const sha = (b) => createHash('sha256').update(b).digest(), b64 = (b) => Buffer.from(b).toString('base64url');
/** The COSE key of an ES256 public key, in CTAP2's order: {1: 2, 3: -7, -1: 1, -2: x, -3: y}. */
const coseKey = (publicKey) => { const j = publicKey.export({ format: 'jwk' }), at = (v) => Buffer.concat([Buffer.from([0x58, 0x20]), Buffer.from(v, 'base64url')]);
  return Buffer.concat([Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21]), at(j.x), Buffer.from([0x22]), at(j.y)]); };
/** A passkey a device can hold. `make(begin)`: what `passkey` `register` is sent. `answer(challengeResult, digest, deviceId)`: the `passkey`
 *  object of `approve`. Every part a phone or a forger could get wrong can be given in place of the right one. */
export function makePasskey() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const rawId = randomBytes(20);
  const authData = (rpId, flags, counter, more = Buffer.alloc(0)) => { const n = Buffer.alloc(4); n.writeUInt32BE(counter); return Buffer.concat([sha(Buffer.from(rpId, 'utf8')), Buffer.from([flags]), n, more]); };
  const client = (type, challenge, origin, more) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false, ...more }), 'utf8');
  const extra = (o) => ({ ...(o.crossOrigin !== undefined ? { crossOrigin: o.crossOrigin } : {}), ...(o.topOrigin !== undefined ? { topOrigin: o.topOrigin } : {}) });
  const k = { id: b64(rawId), rpId: null, origin: null, privateKey, publicKey,
    make(begin, o = {}) {
      k.rpId = o.rpId ?? begin.rpId; k.origin = o.origin ?? `https://${k.rpId}`;
      const length = Buffer.alloc(2); length.writeUInt16BE(rawId.length);
      const attested = Buffer.concat([Buffer.alloc(16), length, rawId, o.cose ?? coseKey(publicKey)]);
      return { op: 'register', id: o.id ?? k.id, authenticatorData: b64(authData(k.rpId, o.flags ?? 0x45, o.counter ?? 0, attested)), clientDataJSON: b64(client(o.type ?? 'webauthn.create', o.challenge ?? begin.challenge, k.origin, extra(o))) };
    },
    answer(result, digest, deviceId, o = {}) {
      const data = authData(o.rpId ?? result?.passkey?.rpId ?? k.rpId, o.flags ?? 0x05, o.counter ?? 0), said = client(o.type ?? 'webauthn.get', o.challenge ?? passkeyChallenge(digest, deviceId), o.origin ?? k.origin, extra(o));
      const signature = sign('sha256', Buffer.concat([data, sha(said)]), { key: o.key ?? privateKey, dsaEncoding: 'der' });
      return { id: o.id ?? k.id, authenticatorData: b64(data), clientDataJSON: b64(said), signature: b64(signature) };
    } };
  return k;
}
export const phoneHeaders = (more = {}) => { const h = { Host: PHONE_HOST, Origin: `https://${PHONE_HOST}`, 'Tailscale-User-Login': OWNER, 'X-Forwarded-For': '100.64.0.7', ...more }; for (const k of Object.keys(h)) if (h[k] === null) delete h[k]; return h; };
export const helloBody = (more = {}) => ({ protocol: { min: LINK.min, max: LINK.max }, app: { name: 'test', version: '1' }, device: 'mac', tz: 'America/New_York', lastSeq: null, epoch: null, ...more });
/** Opens a phone's line and proves it: the line, with `welcome` on it. */
export async function phoneLine(port, device, { hello = {}, headers = {} } = {}) {
  const line = await openLine({ port, headers: phoneHeaders(headers) });
  if (line.status !== 101) return line;
  line.send('hello', helloBody({ device: device.id, ...hello }));
  line.send('proof', { signature: device.proof(await line.until((m) => m.type === 'challenge', 'the challenge')) });
  line.welcome = await line.until((m) => m.type === 'welcome', 'the welcome'); return line;
}
/** Pairs a device the way a phone does: it seals its key, gets Home's key and number, then shows what it sealed. `post(path, body)` sends to the
 *  phone's door and gives the parsed JSON. Resolves { id, words } with the words the PHONE makes; the Mac still has to say they match. */
export async function pairDevice(post, device, code, { path = LINK.path.remote + '/pair' } = {}) {
  const nonce = randomBytes(32).toString('base64url'), key = publicKeyOf(device.jwk);
  const first = await post(path, { code, name: device.name, commit: pairingSeal(key, nonce) });
  if (!first?.id) return { ...first, id: null, words: null };
  const second = await post(LINK.path.remote + '/pair', { id: first.id, publicKey: device.jwk, nonce });
  if (!second?.ok) return { ...second, id: null, words: null };
  device.id = first.id;
  return { id: first.id, home: first, words: pairingWords({ code, homeKey: first.homePublicKey, deviceKey: key, homeNonce: first.homeNonce, deviceNonce: nonce }) };
}
