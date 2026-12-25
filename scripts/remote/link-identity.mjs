// ── scripts/remote/link-identity.mjs (v6.8.8.13 session 4, Gate A3.2) — who is on TIA Link: keys, signatures and the three words ──
//
// A device is known by a P-256 key it made itself and never sends: a Home Screen app's WebCrypto key that cannot be taken out of the
// browser, or a native app's Secure Enclave key. LocAI keeps the public half. Tailscale's login header says whose network a request came
// from; it is never enough alone.
//
// Pairing shows three words on both screens, made from the code he typed, both public keys and a fresh number from each side. Someone
// in the middle would have to put keys of their own in, and the words would differ. Three words are few enough to try keys until
// they match, so neither side can: the device first sends only a seal over its key and number (`commit`), Home answers with its own,
// and only then does the device show what it had sealed. Whoever stands between has fixed their keys before any word is known, and has
// one guess in sixteen million.
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pairSealText, pairText, wordsOf } from './tia-link-protocol.mjs';

const sha = (text) => createHash('sha256').update(text, 'utf8').digest();
const b64 = (v) => Buffer.from(String(v), 'base64url');
const rawOf = (key) => { const j = key.export({ format: 'jwk' }); return Buffer.concat([Buffer.from([4]), b64(j.x), b64(j.y)]).toString('base64url'); };
const keyOf = (raw) => { const b = b64(raw); return createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b.subarray(1, 33).toString('base64url'), y: b.subarray(33).toString('base64url') }, format: 'jwk' }); };

/** A client's public key (a JWK object, or SPKI as base64 or base64url) as LocAI keeps it: base64url of its 65 raw bytes. Null: not a
 *  P-256 public key. A private key sent by mistake is refused, not kept. */
export function publicKeyOf(input) {
  try {
    let key;
    if (input && typeof input === 'object') { if (input.kty !== 'EC' || input.crv !== 'P-256' || 'd' in input) return null; key = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: String(input.x), y: String(input.y) }, format: 'jwk' }); }
    else { if (typeof input !== 'string' || input.length > 400) return null; key = createPublicKey({ key: Buffer.from(input, 'base64'), format: 'der', type: 'spki' }); }
    if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') return null;
    return rawOf(key);
  } catch { return null; }
}
/** Did the holder of this key sign this text? `signature`: base64url of r||s, 64 bytes (WebCrypto's form). Never throws. */
export function signedBy(publicKey, text, signature) {
  try { const s = b64(signature); return !!publicKey && s.length === 64 && verify('sha256', Buffer.from(text, 'utf8'), { key: keyOf(publicKey), dsaEncoding: 'ieee-p1363' }, s); } catch { return false; }
}
/** `p`: { code, homeKey, deviceKey, homeNonce, deviceNonce }. */
export const pairingWords = (p) => wordsOf(sha(pairText(p)));
/** The device's seal: SHA-256 of its key and its number, base64url. */
export const pairingSeal = (deviceKey, deviceNonce) => sha(pairSealText(deviceKey, deviceNonce)).toString('base64url');
/** This Mac's own key for pairing, made once and kept beside the paired devices (mode 600). Only its public half is ever sent. */
export function homeKey(dir) {
  const file = join(dir, 'home-key.json');
  try { if (existsSync(file)) return rawOf(createPublicKey(createPrivateKey({ key: JSON.parse(readFileSync(file, 'utf8')), format: 'jwk' }))); } catch { /* unreadable: a new one, and devices paired from now on see it */ }
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`; writeFileSync(tmp, JSON.stringify(privateKey.export({ format: 'jwk' })), { mode: 0o600 }); renameSync(tmp, file);
  return rawOf(publicKey);
}
