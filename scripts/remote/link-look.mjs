// ── scripts/remote/link-look.mjs (v6.8.8.14 session 2, Gate B2) — one picture from his phone, held once ──
//
// He points the iPhone at something and presses the shutter: that is his yes (D11). A picture is too large for the line, so the line gives the phone an address
// for exactly this one (its SHA-256, size and kind, said first), good for two minutes, for that phone, from where its line came from. What arrives is
// held in memory and compared with what was said; a byte that differs, and it is gone. It is taken once, by the one thing it was sent for:
//   her        her turn: LocAI puts it in its own single-use, hash-checked look slot (senses/look.ts giveLook), as when he drops a picture on her
//   composer   the picture a make or an ask starts from
//   gallery    one of his own for LocAI's Gallery on the Mac (v6.9 S2, `gallery.add`)
// Nothing here is written to a disk or a log. What was not taken in time is overwritten and forgotten.
import { createHash, randomBytes } from 'node:crypto';
import { LINK } from './tia-link-protocol.mjs';

export const LOOK_MAX_BYTES = 6 * 1024 * 1024;
export const LOOK_PATH = /^\/link\/v1\/look\/([A-Za-z0-9_-]{43})$/;
/** How many pictures one phone may have here at once: she takes one, a composer as many as the model that takes the most, the Gallery a handful; and how many
 *  bytes in all. */
const EACH = Object.freeze({ her: 1, composer: 16, gallery: 8 });
export const LOOK_HELD_BYTES = 48 * 1024 * 1024;
const no = (code, status, reason) => ({ ok: false, code, status, reason });
/** What a picture is, from its first bytes: its name says nothing. */
export const kindOfBytes = (b) => (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg' : b.length > 8 && b.subarray(0, 8).toString('latin1') === '\x89PNG\r\n\x1a\n' ? 'image/png' : null);
/** Does a picture still carry what a camera writes beside it (where it was taken, which phone)? The phone draws it again and cuts that out
 *  (src/pocket/camera.ts); one that has it is not taken. */
export function carriesExif(b) {
  if (kindOfBytes(b) !== 'image/jpeg') { for (let i = 8; i + 12 <= b.length;) { const n = b.readUInt32BE(i), kind = b.subarray(i + 4, i + 8).toString('latin1'); if (/^(?:eXIf|tEXt|iTXt|zTXt)$/.test(kind)) return true; if (kind === 'IEND') return false; i += 12 + n; } return false; }
  for (let i = 2; i + 4 <= b.length && b[i] === 0xff;) { const m = b[i + 1]; if (m === 0xda || m === 0xd9) return false; const n = b.readUInt16BE(i + 2); if (m === 0xe1) return true; if (n < 2) return false; i += 2 + n; }
  return false;
}

export function createLookSlots({ now = () => Date.now(), ttlMs = LINK.ticketMs, deviceOk = () => true, random = randomBytes } = {}) {
  const slots = new Map();   // id → { deviceId, address, for, sha256, bytes, type, width, height, text, expiresAt, data }
  const forget = (id) => { const s = slots.get(id); s?.data?.fill(0); slots.delete(id); };
  const tidy = () => { for (const [k, s] of slots) if (now() >= s.expiresAt || !deviceOk(s.deviceId)) forget(k); };
  const timer = setInterval(tidy, 5000); timer.unref?.();
  return {
    size: () => slots.size,
    issue({ deviceId, address, sha256, bytes, type, width, height, text = '', to = 'her' }) {
      if (!Number.isInteger(bytes) || bytes < 1 || bytes > LOOK_MAX_BYTES) return no('invalid', 413, 'That picture is too large (6 MB at most).');
      if (type !== 'image/jpeg' && type !== 'image/png') return no('invalid', 415, 'Only a JPEG or PNG picture can be sent from here.');
      tidy(); const mine = [...slots].filter(([, s]) => s.deviceId === deviceId && s.to === to); for (const [k] of mine.slice(0, Math.max(0, mine.length - EACH[to] + 1))) forget(k);
      if ([...slots.values()].reduce((n, s) => n + (s.deviceId === deviceId ? s.bytes : 0), bytes) > LOOK_HELD_BYTES) return no('busy', 429, 'Those pictures are too large together. Use fewer.');
      const id = random(32).toString('base64url'), expiresAt = now() + ttlMs;
      slots.set(id, { deviceId, address, to, sha256, bytes, type, width, height, text, expiresAt, data: null });
      return { ok: true, id, url: `/link/v1/look/${id}`, expiresAt };
    },
    /** May this address be written to now? Looked at before a byte is read. */
    waits(id, address) { const s = slots.get(id); return s && !s.data && now() < s.expiresAt && deviceOk(s.deviceId) && (!s.address || s.address === address) ? s : null; },
    /** The picture came. Held only when it is exactly the one that was announced. */
    receive(id, data, address) {
      const s = this.waits(id, address); if (!s) { data.fill(0); return no('gone', 404, 'That picture’s address has ended. Take it again.'); }
      const wrong = data.length !== s.bytes || createHash('sha256').update(data).digest('hex') !== s.sha256 ? no('invalid', 422, 'The picture that arrived is not the one that was sent. It was not used.')
        : kindOfBytes(data) !== s.type ? no('invalid', 415, 'Only a JPEG or PNG picture can be sent from here.') : carriesExif(data) ? no('invalid', 422, 'That picture still says where it was taken, so it was not taken. Update TIA on this phone.') : null;
      if (wrong) { data.fill(0); forget(id); return wrong; }
      s.data = data; return { ok: true, slot: s };
    },
    /** The picture, once: after this it is not here any more. */
    take(id, deviceId, to) {
      const s = slots.get(id); if (!s || !s.data || s.deviceId !== deviceId || s.to !== to || now() >= s.expiresAt || !deviceOk(deviceId)) return null;
      const out = { dataUri: `data:${s.type};base64,${s.data.toString('base64')}`, sha256: s.sha256, width: s.width, height: s.height, bytes: s.bytes, text: s.text };
      forget(id); return out;
    },
    dropDevice(deviceId) { for (const [k, s] of slots) if (!deviceId || s.deviceId === deviceId) forget(k); },
    stop() { clearInterval(timer); for (const k of [...slots.keys()]) forget(k); },
  };
}
