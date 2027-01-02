// ── scripts/remote/link-intents.mjs (v6.8.8.13 session 4, Gate A1) — what a client asked is done once, for seven days ──
//
// A phone that lost its connection sends again what it is not sure arrived, under the same id. The first time is written down before
// anything is done, so neither a second send nor a launcher that ended midway can run a turn, an approval or a paid call twice.
//   {k: whose + id, at, t: type, h: hash}        it began (the hash is of what was asked: the same id for something else is refused)
//   {k, at, a: its answer}                       it ended
// One line each in link-intents.jsonl (mode 600). No words of his are kept: an answer is codes and ids.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { LINK, canonicalJson } from './tia-link-protocol.mjs';

/** Reads, signs of life, and what holds only for the line it came on (her ears): not kept. */
export const NOT_KEPT = new Set(['hello', 'proof', 'ping', 'pong', 'heard', 'here', 'approval.challenge', 'passkey', 'file.find', 'file.open', 'spend', 'look', 'gallery.days', 'gallery.thumbs', 'gallery.open', 'gallery.redo', 'gallery.find', 'gallery.unlock', 'voice.start', 'voice.sound', 'voice.keepalive', 'voice.end', 'tab.publish', 'tab.ack', 'tab.result', 'tab.visible']);
/** What only stops or tightens something is done even when nothing can be written down (a full disk): twice does no harm, never might. */
export const ALWAYS_DONE = new Set(['stop', 'decline', 'control.set', 'floor.take']);
/** Each device's own share, so one can never push out what another, or the Mac, asked. Over it, its oldest go, many at a time. */
export const MAX_EACH = 10_000, DROP_AT_ONCE = 1_000;
const hashOf = (m) => createHash('sha256').update(canonicalJson([m.type, m.body])).digest('base64url').slice(0, 22);

export function createIntentTable({ file, now = () => Date.now(), keepMs = LINK.intentKeepMs, log = () => {} }) {
  const seen = new Map(), each = new Map();   // k → { at, h, ack, wait: Promise|null }; whose → how many
  const whoseOf = (k) => k.slice(0, k.indexOf(':'));
  const count = (k, n) => { const w = whoseOf(k), was = (each.get(w) ?? 0) + n; if (was > 0) each.set(w, was); else each.delete(w); };
  const drop = (k) => { if (seen.delete(k)) count(k, -1); };
  const write = (o) => { mkdirSync(dirname(file), { recursive: true, mode: 0o700 }); appendFileSync(file, `${JSON.stringify(o)}\n`, { mode: 0o600 }); };
  const old = (at) => now() - at > keepMs;
  function compact() {
    for (const [k, e] of seen) if (old(e.at)) drop(k);
    try { mkdirSync(dirname(file), { recursive: true, mode: 0o700 }); const tmp = `${file}.${process.pid}.tmp`; writeFileSync(tmp, [...seen].map(([k, e]) => `${JSON.stringify({ k, at: e.at, ...(e.h ? { h: e.h } : {}), ...(e.ack ? { a: e.ack } : {}) })}\n`).join(''), { mode: 0o600 }); renameSync(tmp, file); } catch (e) { log(`[link] the list of what was done could not be tidied: ${e.message}`); }
  }
  if (existsSync(file)) {
    // Unreadable: running on without it could do a thing twice, so it throws, and phones are kept off the link (tia-link.mjs).
    for (const l of readFileSync(file, 'utf8').split('\n')) { if (!l) continue; let o; try { o = JSON.parse(l); } catch { continue; } if (typeof o.k !== 'string' || !Number.isFinite(o.at)) continue; const had = seen.get(o.k); if (!had) count(o.k, 1); seen.set(o.k, { at: had?.at ?? o.at, h: o.h ?? had?.h ?? null, ack: o.a ?? had?.ack ?? null, wait: null }); }
    // Begun and never ended: the launcher stopped in the middle. It is not done again; whoever sends it again is told.
    for (const e of seen.values()) e.ack ??= { ok: false, code: 'interrupted', reason: 'LocAI restarted while it was doing that, so it may or may not be done. Look before you ask again.' };
    compact();
  }
  let lastTidy = now();
  return {
    size: () => seen.size,
    /** Runs `act` for an id not seen before and keeps its answer; for one seen, gives the first one's answer (waiting for it if need be). */
    async once(whose, m, act) {
      if (NOT_KEPT.has(m.type)) return act();
      const k = `${whose}:${m.id}`, h = hashOf(m), had = seen.get(k);
      if (had && !old(had.at)) return had.h && had.h !== h ? { ok: false, code: 'invalid', reason: 'That id was used for something else. Ask again with a new one.' } : { ...(had.ack ?? await had.wait), again: true };
      if (had) drop(k);
      if ((each.get(whose) ?? 0) >= MAX_EACH) { let n = DROP_AT_ONCE; for (const x of seen.keys()) { if (!n) break; if (whoseOf(x) === whose) { drop(x); n--; } } lastTidy = now(); compact(); }
      else if (now() - lastTidy > 3_600_000) { lastTidy = now(); compact(); }
      const e = { at: now(), h, ack: null, wait: null };
      try { write({ k, at: e.at, t: m.type, h }); }   // before anything is done; a disk that refuses stops it here
      catch (x) { if (!ALWAYS_DONE.has(m.type)) throw x; log(`[link] ${m.type} was done although it could not be written down: ${x.message}`); }
      seen.set(k, e); count(k, 1);
      e.wait = (async () => { let ack; try { ack = await act(); } catch (x) { ack = { ok: false, code: 'failed', reason: String(x?.message ?? x).slice(0, 300) }; } e.ack = ack; try { write({ k, at: e.at, a: ack }); } catch (x) { log(`[link] an answer could not be written down: ${x.message}`); } return ack; })();
      return e.wait;
    },
  };
}
