// ── scripts/remote/tia-link-protocol.mjs (v6.8.8.13 session 4, Gate A1) — TIA Link's contract, read by both sides ──
//
// The contract is one file, contracts/tia-link/schema.json. The launcher (tia-link.mjs), the page (src/utils/tai/link/protocol.ts) and the
// tests' stand-ins check every message with the reader here, so no side holds a list of its own (house rule 22). No Node import: the
// page's bundle reads this file too.
import schema from '../../contracts/tia-link/schema.json' with { type: 'json' };
import words from '../../contracts/tia-link/words.json' with { type: 'json' };

export const LINK = Object.freeze(schema['x-link']);
export const EVENTS = Object.freeze(Object.keys(schema.$defs.event));
export const INTENTS = Object.freeze(Object.keys(schema.$defs.intent));
export const PAIR_WORDS = Object.freeze(words);
export const LINK_SCHEMA = schema;

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const patterns = new Map();
const refOf = (ref) => ref.slice(2).split('/').reduce((o, k) => o?.[k], schema);
/** Reads a value by a part of the contract: `{ value }` holding only what the contract names, or `{ error }` saying where it is wrong.
 *  An unknown field is left out, never passed on (a newer client may send one); `additionalProperties: true` keeps them. */
function read(node, v, path) {
  if (node.$ref) return read(refOf(node.$ref), v, path);
  const bad = (why) => ({ error: `${path || 'the message'} ${why}` });
  if ('const' in node) return v === node.const ? { value: v } : bad(`is not ${node.const}`);
  if (node.type) {
    const t = typeOf(v), ok = [node.type].flat().some((x) => x === t || (x === 'number' && t === 'integer'));
    if (!ok) return bad(`is ${t === 'undefined' ? 'missing' : `a ${t}`}, not ${[node.type].flat().join(' or ')}`);
  }
  if (node.enum && !node.enum.includes(v)) return bad('is not one of its values');
  if (typeof v === 'string') {
    if (node.minLength !== undefined && v.length < node.minLength) return bad('is too short');
    if (node.maxLength !== undefined && v.length > node.maxLength) return bad('is too long');
    if (node.pattern) { let p = patterns.get(node.pattern); if (!p) patterns.set(node.pattern, p = new RegExp(node.pattern)); if (!p.test(v)) return bad('is not in its form'); }
    return { value: v };
  }
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return bad('is not a number');
    if (node.minimum !== undefined && v < node.minimum) return bad('is too small');
    if (node.maximum !== undefined && v > node.maximum) return bad('is too large');
    return { value: v };
  }
  if (Array.isArray(v)) {
    if (node.maxItems !== undefined && v.length > node.maxItems) return bad('has too many items');
    if (!node.items) return { value: v };
    const out = [];
    for (let i = 0; i < v.length; i++) { const r = read(node.items, v[i], `${path}[${i}]`); if (r.error) return r; out.push(r.value); }
    return { value: out };
  }
  if (v && typeof v === 'object') {
    const own = (k) => Object.prototype.hasOwnProperty.call(v, k), known = node.properties ?? {};
    for (const k of node.required ?? []) if (!own(k) || v[k] === undefined) return bad(`has no ${k}`);
    const out = node.additionalProperties === true || !node.properties ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== '__proto__')) : {};
    for (const [k, part] of Object.entries(known)) { if (!own(k) || v[k] === undefined) continue; const r = read(part, v[k], path ? `${path}.${k}` : k); if (r.error) return r; out[k] = r.value; }
    return { value: out };
  }
  return { value: v };
}
const envelope = (kind, bodies, m) => {
  const env = read(schema.$defs[kind], m, '');
  if (env.error) return { ok: false, error: env.error };
  const type = env.value.type, node = Object.prototype.hasOwnProperty.call(bodies, type) ? bodies[type] : null;
  if (!node) return { ok: false, error: `unknown message ${String(type).slice(0, 40)}`, unknown: true, id: env.value.id };
  const body = read(node, m.body, 'body');
  return body.error ? { ok: false, error: `${type}: ${body.error}`, id: env.value.id } : { ok: true, message: { ...env.value, body: body.value } };
};
/** What a client sent, checked against the contract. Never throws. */
export const readIntent = (m) => envelope('clientEnvelope', schema.$defs.intent, m);
/** What Home sent, checked against the contract. Never throws. */
export const readEvent = (m) => envelope('homeEnvelope', schema.$defs.event, m);
/** One event's body on its own (what a mind publishes, before Home numbers it). */
export const readBody = (type, body) => { const node = Object.prototype.hasOwnProperty.call(schema.$defs.event, type) ? schema.$defs.event[type] : null; if (!node) return { ok: false, error: `unknown event ${String(type).slice(0, 40)}` }; const r = read(node, body, 'body'); return r.error ? { ok: false, error: `${type}: ${r.error}` } : { ok: true, body: r.value }; };
export const parseMessage = (text) => { try { const v = JSON.parse(text); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; } };
/** The version both can speak, or null. */
export const commonVersion = (theirs, ours = LINK) => { const v = Math.min(theirs.max, ours.max); return v >= Math.max(theirs.min, ours.min) ? v : null; };

/** JSON with its keys in order at every depth: the same value is the same text on every machine. Undefined is left out, as JSON does. */
export function canonicalJson(v) {
  if (Array.isArray(v)) return `[${v.map((x) => canonicalJson(x === undefined ? null : x)).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(v[k])}`).join(',')}}`;
  return JSON.stringify(v) ?? 'null';
}
/* The exact text each signature covers. The first line keeps a signature given for one thing from standing for another. */
export const proofText = (nonce, device, epoch) => `${LINK.signing.proof}\n${device}\n${epoch}\n${nonce}`;
export const approveText = (digest, device) => `${LINK.signing.approve}\n${device}\n${digest}`;
/** v6.9 s5: what Face ID signs for one approval, by the SHA-256 of this text: the same digest as the phone's own key, under a name of its own. */
export const passkeyText = (digest, device) => `${LINK.signing.passkey}\n${device}\n${digest}`;
/** v6.8.8.14 s3 (Gate B): a plain request of a paired phone, which has no line to prove itself on: when, what it asks, and the SHA-256 (hex) of its body. */
export const requestText = (device, at, route, bodyHash) => `${LINK.signing.request}\n${device}\n${at}\n${route}\n${bodyHash}`;
/** What an approval's digest is taken of (SHA-256 over its canonical JSON). `shown` is Home's own text (approvals.mjs `shownText`). */
export const approvalRecord = (a, shown, challenge) => ({ requestId: a.requestId, capabilityId: a.capabilityId, arguments: a.arguments ?? {}, terms: a.terms ?? null, page: a.page ?? null, control: a.control ?? null, shown, challenge });
/** What the three words are the SHA-256 of: the code he typed, both public keys (base64url of each key's 65 raw bytes) and a fresh
 *  number from each side. */
export const pairText = (p) => `${LINK.signing.pair}\n${p.code}\n${p.homeKey}\n${p.deviceKey}\n${p.homeNonce}\n${p.deviceNonce}`;
/** What the device seals before it has seen anything of Home's (link-identity.mjs says why). */
export const pairSealText = (deviceKey, deviceNonce) => `${LINK.signing.seal}\n${deviceKey}\n${deviceNonce}`;
/** Three words from the first three bytes. */
export const wordsOf = (bytes) => [bytes[0], bytes[1], bytes[2]].map((b) => PAIR_WORDS[b]);
