// ── scripts/remote/link-passkey.mjs (v6.9 session 5) — a passkey of his iPhone's, for one thing: his yes to a booking step ──
//
// A paired phone signs what it asks with a key of its own (link-identity.mjs), which works whenever the app is open. A booking's button takes
// more: iOS itself has to have asked him, with Face ID (or his passcode, which iOS lets stand in for it). So the phone makes a passkey for
// TIA's address (WebAuthn), it counts once he has said yes to it at the Mac (remote-tai.mjs), and each approval is signed by both keys over
// the same digest: what was shown, for that one approval, that phone and Home's own number, good once.
//
// Pure: what a passkey's answer must say, and whether it does. Nothing here decides what may be approved.
import { createHash, createPublicKey, verify } from 'node:crypto';
import { passkeyText } from './tia-link-protocol.mjs';

const sha = (b) => createHash('sha256').update(b).digest();
const bytes = (v, most) => (typeof v === 'string' && v.length <= most && /^[A-Za-z0-9_-]+$/.test(v) ? Buffer.from(v, 'base64url') : null);
/** Of the authenticator's flags: he was there; he was checked (face, finger or passcode); a new key is in it. */
const HERE = 1, CHECKED = 4, NEW_KEY = 64;
/** The start of an ES256 key as an authenticator writes it (CTAP2's one order): kty 2, alg −7, crv 1, then x and y, 32 bytes each. */
const COSE = Buffer.from('a5010203262001215820', 'hex'), COSE_Y = Buffer.from('225820', 'hex');

/** Where a passkey may live: the address the phone itself opened TIA at. A name with https; `localhost` for a test in a browser on this Mac. */
export function siteOf(origin) {
  let u; try { u = new URL(String(origin)); } catch { return null; }
  const name = u.hostname.toLowerCase(), local = name === 'localhost';
  if (u.origin !== String(origin) || (!local && (u.protocol !== 'https:' || !/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(name)))) return null;
  return { origin: u.origin, rpId: name };
}
/** What Face ID is asked to sign for one approval: made of the digest his own key signs too, so neither can be given for anything else. */
export const passkeyChallenge = (digest, device) => sha(Buffer.from(passkeyText(digest, device), 'utf8')).toString('base64url');

/** What the browser says it signed. Null: as asked; else what is wrong. */
function clientProblem(raw, type, challenge, origin) {
  let c; try { c = JSON.parse(raw.toString('utf8')); } catch { return 'client data'; }
  if (c?.type !== type) return 'type';
  if (c.challenge !== challenge) return 'challenge';
  if (c.origin !== origin || c.crossOrigin === true || c.topOrigin !== undefined) return 'origin';
  return null;
}
/** The part every answer begins with. */
function readAuth(data, rpId) {
  if (!data || data.length < 37) return { why: 'authenticator data' };
  if (!data.subarray(0, 32).equals(sha(Buffer.from(rpId, 'utf8')))) return { why: 'rpId' };
  const flags = data[32];
  return (flags & HERE) && (flags & CHECKED) ? { flags, count: data.readUInt32BE(33) } : { why: 'user not verified' };
}
/** A passkey that was just made: { ok, passkey } as it is kept, or { ok: false, why }. No attestation is asked for: the line it came over is the
 *  phone's own, and he says yes to it at the Mac. */
export function newPasskey(a, { challenge, origin, rpId }) {
  const client = bytes(a?.clientDataJSON, 4000), data = bytes(a?.authenticatorData, 4000), id = bytes(a?.id, 1400), no = (why) => ({ ok: false, why });
  if (!client || !data || !id) return no('form');
  const said = clientProblem(client, 'webauthn.create', challenge, origin); if (said) return no(said);
  const auth = readAuth(data, rpId); if (auth.why) return no(auth.why);
  if (!(auth.flags & NEW_KEY) || data.length < 55) return no('no key');
  const n = data.readUInt16BE(53), at = 55 + n, key = data.subarray(at, at + 77);
  if (!n || !data.subarray(55, at).equals(id)) return no('credential id');
  if (key.length !== 77 || !key.subarray(0, 10).equals(COSE) || !key.subarray(42, 45).equals(COSE_Y)) return no('not an ES256 key');
  const publicKey = Buffer.concat([Buffer.from([4]), key.subarray(10, 42), key.subarray(45, 77)]).toString('base64url');
  try { keyOf(publicKey); } catch { return no('not on the curve'); }
  return { ok: true, passkey: { id: id.toString('base64url'), publicKey, origin, rpId, count: auth.count } };
}
const keyOf = (raw) => { const b = Buffer.from(raw, 'base64url'); return createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b.subarray(1, 33).toString('base64url'), y: b.subarray(33).toString('base64url') }, format: 'jwk' }); };
/** Did that passkey answer for this one approval? { ok, count } or { ok: false, why }. Never throws. */
export function passkeyAnswer(passkey, a, { digest, device }) {
  const no = (why) => ({ ok: false, why });
  try {
    const client = bytes(a?.clientDataJSON, 4000), data = bytes(a?.authenticatorData, 4000), signature = bytes(a?.signature, 400);
    if (!passkey?.publicKey || !client || !data || !signature) return no('form');
    if (a.id !== passkey.id) return no('another passkey');
    const said = clientProblem(client, 'webauthn.get', passkeyChallenge(digest, device), passkey.origin); if (said) return no(said);
    const auth = readAuth(data, passkey.rpId); if (auth.why) return no(auth.why);
    // Apple's do not count (0 each time). One that counts and goes back is a copy.
    if ((auth.count || passkey.count) && auth.count <= passkey.count) return no('counter');
    return verify('sha256', Buffer.concat([data, sha(client)]), keyOf(passkey.publicKey), signature) ? { ok: true, count: auth.count } : no('signature');
  } catch { return no('form'); }
}
