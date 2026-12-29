// v6.9 session 5, the passkey's answers on their own: node --test scripts/remote/link-passkey.test.mjs
// A made-up authenticator (tests/support/linkClient.mjs) writes what WebAuthn writes; every wrong part is refused and nothing is thrown.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { newPasskey, passkeyAnswer, passkeyChallenge, siteOf } from './link-passkey.mjs';
import { makePasskey } from '../../tests/support/linkClient.mjs';

const RP = 'mac.tailnet-1234.ts.net', ORIGIN = `https://${RP}`, DEVICE = 'dev-made-up', DIGEST = 'a'.repeat(64);
const BEGIN = { challenge: Buffer.alloc(32, 7).toString('base64url'), rpId: RP };
const ASK = { challenge: BEGIN.challenge, origin: ORIGIN, rpId: RP };
const other = () => generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;
const edit = (b64, f) => { const b = Buffer.from(b64, 'base64url'); return Buffer.from(f(b) ?? b).toString('base64url'); };
/** A passkey made and kept as Home keeps it. */
function made(more = {}) {
  const k = makePasskey(), r = newPasskey(k.make(BEGIN, more), ASK);
  assert.ok(r.ok, r.why);
  return { k, passkey: r.passkey };
}
const RESULT = { passkey: { rpId: RP } };
const answerOf = (k, more) => k.answer(RESULT, DIGEST, DEVICE, more);
const check = (passkey, a) => passkeyAnswer(passkey, a, { digest: DIGEST, device: DEVICE });

test('a good registration and a good answer', () => {
  const { k, passkey } = made();
  assert.deepEqual([passkey.id, passkey.origin, passkey.rpId, passkey.count], [k.id, ORIGIN, RP, 0]);
  assert.equal(Buffer.from(passkey.publicKey, 'base64url').length, 65);
  assert.deepEqual(check(passkey, answerOf(k)), { ok: true, count: 0 });
  assert.deepEqual(check({ ...passkey, count: 4 }, answerOf(k, { counter: 5 })), { ok: true, count: 5 });
  assert.notEqual(passkeyChallenge(DIGEST, DEVICE), passkeyChallenge(DIGEST, 'dev-other'));
  assert.notEqual(passkeyChallenge(DIGEST, DEVICE), passkeyChallenge('b'.repeat(64), DEVICE));
});

const BAD_ANSWERS = {
  'another type': [{ type: 'webauthn.create' }, 'type'],
  'another challenge': [{ challenge: passkeyChallenge('b'.repeat(64), DEVICE) }, 'challenge'],
  'another origin': [{ origin: 'https://evil.tailnet-1234.ts.net' }, 'origin'],
  'crossOrigin true': [{ crossOrigin: true }, 'origin'],
  'a topOrigin': [{ topOrigin: ORIGIN }, 'origin'],
  'another rpId': [{ rpId: 'evil.tailnet-1234.ts.net' }, 'rpId'],
  'user not verified (UV off)': [{ flags: 0x01 }, 'user not verified'],
  'nobody there (UP off)': [{ flags: 0x04 }, 'user not verified'],
  'another credential id': [{ id: 'another-credential' }, 'another passkey'],
  'another key’s signature': [{ key: other() }, 'signature'],
};
for (const [what, [more, why]] of Object.entries(BAD_ANSWERS)) {
  test(`an answer is refused: ${what}`, () => {
    const { k, passkey } = made();
    assert.deepEqual(check(passkey, answerOf(k, more)), { ok: false, why });
  });
}
test('an answer is refused: a truncated authenticator data, no answer, and no passkey', () => {
  const { k, passkey } = made(), a = answerOf(k);
  assert.deepEqual(check(passkey, { ...a, authenticatorData: edit(a.authenticatorData, (b) => b.subarray(0, 36)) }), { ok: false, why: 'authenticator data' });
  for (const x of [undefined, null, {}]) assert.deepEqual(check(passkey, x), { ok: false, why: 'form' });
  assert.deepEqual(check(null, a), { ok: false, why: 'form' });
  assert.equal(check({ ...passkey, publicKey: 'AAAA' }, a).ok, false, 'a damaged kept key');
});
test('an answer is refused: a counter that goes back or stands still', () => {
  const { k, passkey } = made();
  for (const counter of [4, 5, 0]) assert.deepEqual(check({ ...passkey, count: 5 }, answerOf(k, { counter })), { ok: false, why: 'counter' }, `${counter}`);
});
test('an answer is refused: garbage for base64', () => {
  const { k, passkey } = made(), a = answerOf(k);
  for (const field of ['authenticatorData', 'clientDataJSON', 'signature']) {
    for (const value of ['not base64 !!', '', 42, 'x'.repeat(5000)]) assert.equal(check(passkey, { ...a, [field]: value }).ok, false, `${field} ${String(value).slice(0, 12)}`);
    assert.equal(check(passkey, { ...a, [field]: 'AAAA' }).ok, false, `${field} of three bytes`);
  }
});

const refused = (body, ask = ASK) => { const r = newPasskey(body, ask); assert.equal(r.ok, false); assert.equal(r.passkey, undefined); return r.why; };
const BAD_NEW = {
  'another type': [{ type: 'webauthn.get' }, 'type'],
  'another challenge': [{ challenge: Buffer.alloc(32, 8).toString('base64url') }, 'challenge'],
  'another origin': [{ origin: 'https://evil.tailnet-1234.ts.net' }, 'origin'],
  'crossOrigin true': [{ crossOrigin: true }, 'origin'],
  'a topOrigin': [{ topOrigin: ORIGIN }, 'origin'],
  'another rpId': [{ rpId: 'evil.tailnet-1234.ts.net', origin: ORIGIN }, 'rpId'],
  'user not verified (UV off)': [{ flags: 0x41 }, 'user not verified'],
  'nobody there (UP off)': [{ flags: 0x44 }, 'user not verified'],
  'no key in it': [{ flags: 0x05 }, 'no key'],
  'another credential id': [{ id: 'another-credential' }, 'credential id'],
};
for (const [what, [more, why]] of Object.entries(BAD_NEW)) {
  test(`a new passkey is refused: ${what}`, () => assert.equal(refused(makePasskey().make(BEGIN, more)), why));
}
test('a new passkey is refused: a key that is not ES256, and a point off the curve', () => {
  const k = makePasskey(), good = k.make(BEGIN), cose = Buffer.from(good.authenticatorData, 'base64url').subarray(-77);
  const rsa = Buffer.from(cose); rsa[4] = 0x38;   // alg is no longer -7
  assert.equal(refused(k.make(BEGIN, { cose: rsa })), 'not an ES256 key');
  assert.equal(refused(k.make(BEGIN, { cose: cose.subarray(0, 60) })), 'not an ES256 key');
  const off = Buffer.from(cose); off[76] ^= 1;
  assert.equal(refused(k.make(BEGIN, { cose: off })), 'not on the curve');
});
test('a new passkey is refused: truncated authenticator data and garbage for base64', () => {
  const good = makePasskey().make(BEGIN);
  for (const n of [0, 36, 40, 54]) refused({ ...good, authenticatorData: edit(good.authenticatorData, (b) => b.subarray(0, n)) });
  for (const field of ['id', 'authenticatorData', 'clientDataJSON']) for (const value of ['not base64 !!', '', 42, null, 'x'.repeat(5000)]) assert.equal(refused({ ...good, [field]: value }), 'form', field);
  assert.equal(refused({ ...good, clientDataJSON: Buffer.from('not json').toString('base64url') }), 'client data');
  assert.equal(refused(undefined), 'form');
});

test('siteOf: an https name, or localhost; never http, an address, a bare name or a path', () => {
  assert.deepEqual(siteOf(ORIGIN), { origin: ORIGIN, rpId: RP });
  assert.deepEqual(siteOf('http://localhost:5173'), { origin: 'http://localhost:5173', rpId: 'localhost' });
  for (const o of [`http://${RP}`, 'https://100.64.0.7', 'https://192.168.1.2:8891', 'https://[::1]', 'https://mac', `${ORIGIN}/`, `${ORIGIN}/link/v1`, 'null', '', undefined, null, 'mac.tailnet-1234.ts.net']) assert.equal(siteOf(o), null, String(o));
});
