// ── scripts/remote/ws-frame.mjs (v6.8.8.13 session 4, Gate A2) — WebSocket (RFC 6455), the part TIA Link needs, with no package ──
//
// LocAI has no WebSocket package, and Node has a client but no server. This is the server's half: the opening handshake, frames in and
// out, and the closing handshake. Text only, no extension (no compression), a bound on each message, and strict where the RFC lets a
// server refuse: a client's frames must be masked, reserved bits are zero, control frames are whole and short, text is valid UTF-8.
import { createHash } from 'node:crypto';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
export const OP = Object.freeze({ continuation: 0, text: 1, binary: 2, close: 8, ping: 9, pong: 10 });
/** What a slow reader may leave unread before the connection is ended: its phone catches up by `lastSeq` when it is back. */
export const MAX_UNSENT_BYTES = 24 * 1024 * 1024;
/** Before a client has proved itself nothing of its may pile up here, read or unread. */
export const MAX_UNSENT_UNPROVEN = 64 * 1024;
/** A message in more pieces than this, or more pings than this in ten seconds, is not a client that wants to talk. */
export const MAX_FRAGMENTS = 4096, MAX_PINGS = 100;
export const acceptKey = (key) => createHash('sha1').update(`${key}${GUID}`).digest('base64');

/** One frame. `mask`: four bytes (a client's frames; tests), else unmasked (a server's). */
export function encodeFrame(opcode, payload = Buffer.alloc(0), { fin = true, mask = null } = {}) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), 'utf8'), n = data.length;
  const head = n < 126 ? Buffer.alloc(2) : n < 65536 ? Buffer.alloc(4) : Buffer.alloc(10);
  head[0] = (fin ? 0x80 : 0) | opcode; head[1] = (mask ? 0x80 : 0) | (n < 126 ? n : n < 65536 ? 126 : 127);
  if (n >= 65536) head.writeBigUInt64BE(BigInt(n), 2); else if (n >= 126) head.writeUInt16BE(n, 2);
  if (!mask) return Buffer.concat([head, data]);
  const body = Buffer.from(data); for (let i = 0; i < n; i++) body[i] ^= mask[i & 3];
  return Buffer.concat([head, mask, body]);
}
export function encodeClose(code, reason = '', o) {
  let why = Buffer.from(String(reason), 'utf8'); if (why.length > 123) why = why.subarray(0, 123);
  const b = Buffer.alloc(2 + why.length); b.writeUInt16BE(code, 0); why.copy(b, 2);
  return encodeFrame(OP.close, b, o);
}
const wrong = (code, why) => Object.assign(new Error(why), { closeCode: code });
const validCloseCode = (c) => (c >= 1000 && c <= 1003) || (c >= 1007 && c <= 1014) || (c >= 3000 && c <= 4999);

/** Reads frames from bytes as they come. `push(bytes)` returns what is whole: {type:'text'|'ping'|'pong'|'close', …}. Throws an error
 *  with `closeCode` when the other side broke the protocol. */
export function createFrameReader({ masked = true, maxMessageBytes = 262_144 } = {}) {
  let left = Buffer.alloc(0), parts = [], partBytes = 0, pieces = 0, open = null, max = maxMessageBytes;
  // What came is joined only once there may be enough of it for the frame being read: bytes sent one at a time cost one copy, not one each.
  let came = [], cameBytes = 0, wanted = 2;
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  const words = (b) => { try { return utf8.decode(b); } catch { throw wrong(1007, 'text is not UTF-8'); } };
  return {
    /** The largest message taken from now on. */
    limit(bytes) { max = bytes; },
    push(bytes) {
      came.push(bytes); cameBytes += bytes.length;
      const out = [];
      if (left.length + cameBytes < wanted) return out;
      left = left.length || came.length > 1 ? Buffer.concat([left, ...came]) : bytes; came = []; cameBytes = 0;
      for (;;) {
        wanted = 2;
        if (left.length < 2) return out;
        const fin = !!(left[0] & 0x80), op = left[0] & 0x0f, isMasked = !!(left[1] & 0x80);
        let n = left[1] & 0x7f, at = 2;
        if (left[0] & 0x70) throw wrong(1002, 'a reserved bit is set');
        if (isMasked !== masked) throw wrong(1002, masked ? 'a client’s frame must be masked' : 'a server’s frame must not be masked');
        if (op >= 8) { if (!fin || n > 125) throw wrong(1002, 'a control frame is whole and short'); if (op > OP.pong) throw wrong(1002, 'unknown opcode'); }
        else if (op > OP.binary) throw wrong(1002, 'unknown opcode');
        if (n === 126) { if (left.length < 4) { wanted = 4; return out; } n = left.readUInt16BE(2); at = 4; }
        else if (n === 127) { if (left.length < 10) { wanted = 10; return out; } const big = left.readBigUInt64BE(2); if (big > BigInt(max)) throw wrong(1009, 'the message is too large'); n = Number(big); at = 10; }
        if (op < 8 && partBytes + n > max) throw wrong(1009, 'the message is too large');   // before its bytes are waited for
        const need = at + (isMasked ? 4 : 0) + n;
        if (left.length < need) { wanted = need; return out; }
        const data = Buffer.from(left.subarray(need - n, need));
        if (isMasked) { const m = left.subarray(at, at + 4); for (let i = 0; i < n; i++) data[i] ^= m[i & 3]; }
        left = left.subarray(need);
        if (op === OP.ping || op === OP.pong) { out.push({ type: op === OP.ping ? 'ping' : 'pong', data }); continue; }
        if (op === OP.close) {
          if (n === 1) throw wrong(1002, 'a close code is two bytes');
          const code = n ? data.readUInt16BE(0) : 1005;
          if (n && !validCloseCode(code)) throw wrong(1002, 'not a close code');
          out.push({ type: 'close', code, reason: n > 2 ? words(data.subarray(2)) : '' }); return out;
        }
        if (op === OP.binary) throw wrong(1003, 'TIA Link is text only');
        if (op === OP.text ? open !== null : open === null) throw wrong(1002, 'a message was not continued in order');
        open = OP.text; if (++pieces > MAX_FRAGMENTS) throw wrong(1008, 'a message in too many pieces'); if (n) parts.push(data); partBytes += n;
        if (fin) { const whole = parts.length === 1 ? parts[0] : Buffer.concat(parts); parts = []; partBytes = 0; pieces = 0; open = null; out.push({ type: 'text', text: words(whole) }); }
      }
    },
  };
}

/** Why a request is not a WebSocket opening this server takes, or null. */
export function upgradeProblem(req) {
  const h = req.headers;
  if (req.method !== 'GET') return { code: 405, why: 'GET only' };
  if (String(h.upgrade ?? '').toLowerCase() !== 'websocket' || !/(^|,)\s*upgrade\s*(,|$)/i.test(String(h.connection ?? ''))) return { code: 400, why: 'not a WebSocket opening' };
  if (String(h['sec-websocket-version'] ?? '') !== '13') return { code: 426, why: 'WebSocket version 13' };
  if (!/^[A-Za-z0-9+/]{22}==$/.test(String(h['sec-websocket-key'] ?? ''))) return { code: 400, why: 'no key' };
  return null;
}
const STATUS = { 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 426: 'Upgrade Required', 429: 'Too Many Requests', 503: 'Service Unavailable' };
/** Answers an opening with a refusal and ends it. */
export function refuseUpgrade(socket, code, body) {
  const text = JSON.stringify(body);
  try { socket.end(`HTTP/1.1 ${code} ${STATUS[code] ?? 'Refused'}\r\nContent-Type: application/json\r\nCache-Control: no-store\r\nContent-Length: ${Buffer.byteLength(text)}\r\n${code === 426 ? 'Sec-WebSocket-Version: 13\r\n' : ''}Connection: close\r\n\r\n${text}`); } catch { /* already gone */ }
}

/** Accepts an opening (upgradeProblem already said null; `firstMessageBytes` holds until `trust`) and gives the connection: `send(text)`, `ping()`, `close(code, reason)`,
 *  `onText`, `onPong`, `onClose(code, reason)` (once, however it ended). */
export function acceptUpgrade(req, socket, head, { subprotocol = null, maxMessageBytes, firstMessageBytes = maxMessageBytes, closeWithinMs = 2000, maxUnsentBytes = MAX_UNSENT_BYTES } = {}) {
  socket.setNoDelay?.(true); socket.setTimeout?.(0);
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${acceptKey(String(req.headers['sec-websocket-key']))}\r\n${subprotocol ? `Sec-WebSocket-Protocol: ${subprotocol}\r\n` : ''}\r\n`);
  const reader = createFrameReader({ masked: true, maxMessageBytes: firstMessageBytes });
  let state = 'open', ended = false, why = { code: 1006, reason: '' }, timer = null, unsent = Math.min(maxUnsentBytes, MAX_UNSENT_UNPROVEN), pings = 0, pingsFrom = 0;
  const ws = { onText: null, onPong: null, onClose: null,
    get open() { return state === 'open'; },
    /** The other side is known now: it may send its full size. */
    trust() { reader.limit(maxMessageBytes); unsent = maxUnsentBytes; },
    send(text) {
      if (state !== 'open') return false;
      if (socket.writableLength > unsent) { why = { code: 1006, reason: 'too slow' }; socket.destroy(); return false; }
      socket.write(encodeFrame(OP.text, text)); return true;
    },
    ping() { if (state === 'open') socket.write(encodeFrame(OP.ping)); },
    close(code = 1000, reason = '') {
      if (state !== 'open') return;
      state = 'closing'; why = { code, reason };
      try { socket.write(encodeClose(code, reason)); } catch { /* gone */ }
      timer = setTimeout(() => socket.destroy(), closeWithinMs); timer.unref?.();
    },
    /** Ends it so that nothing still waiting to go out goes: said why when nothing waits, cut off when something does. */
    cut(code, reason = '') { if (state !== 'open') return void socket.destroy(); if (!socket.writableLength) return ws.close(code, reason); state = 'closing'; why = { code, reason }; if (socket.resetAndDestroy) socket.resetAndDestroy(); else socket.destroy(); },
    terminate() { socket.destroy(); },
  };
  const end = () => { if (ended) return; ended = true; state = 'closed'; clearTimeout(timer); ws.onClose?.(why.code, why.reason); };
  /* v6.9 S2 (Gate 0): a client that is refused in the middle of what it sends is still sending. Cutting the socket at its next piece resets the line, and the goodbye that says
     why is lost with it (1006 where 1009 was said). So after such a goodbye the rest is read and dropped: at most one message's worth, and no longer than `closeWithinMs`. */
  let dropped = -1;
  const take = (bytes) => {
    if (ended) return;
    if (dropped >= 0) { if ((dropped += bytes.length) > Math.max(maxMessageBytes, 65536)) socket.destroy(); return; }
    let got; try { got = reader.push(bytes); } catch (e) { if (state !== 'open') return void socket.destroy(); dropped = 0; ws.close(e.closeCode ?? 1002, String(e.message).slice(0, 100)); socket.end(); return; }
    for (const m of got) {
      if (m.type === 'close') {
        if (state === 'open') { state = 'closing'; why = { code: m.code, reason: m.reason }; try { socket.write(encodeClose(m.code === 1005 ? 1000 : m.code)); } catch { /* gone */ } }
        socket.end(); return;
      }
      if (state !== 'open') continue;   // nothing that comes after a goodbye is acted on
      if (m.type === 'ping') {
        const at = Date.now(); if (at - pingsFrom > 10_000) { pingsFrom = at; pings = 0; }
        if (++pings > MAX_PINGS || socket.writableLength > unsent) { why = { code: 1008, reason: 'too many pings' }; socket.destroy(); return; }
        socket.write(encodeFrame(OP.pong, m.data));
      }
      else if (m.type === 'pong') ws.onPong?.();
      else ws.onText?.(m.text);
    }
  };
  socket.on('data', take); socket.on('error', () => socket.destroy()); socket.on('close', end); socket.on('end', () => { if (!socket.writableEnded) socket.end(); });
  if (head?.length) queueMicrotask(() => take(head));
  return ws;
}
