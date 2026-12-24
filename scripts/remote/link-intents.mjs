// ── scripts/remote/link-intents.mjs (v6.8.8.13 session 4, Gate A1) — what a client asked is done once, for seven days ──
//
// A phone that lost its connection sends again what it is not sure arrived, under the same id. The first time is written down before
// anything is done, so neither a second send nor a launcher that ended midway can run a turn, an approval or a paid call twice.
//   {k: whose + id, at, t: type}                 it began
//   {k, at, a: its answer}                       it ended
// One line each in link-intents.jsonl (mode 600). No words of his are kept: an answer is codes and ids.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { LINK } from './tia-link-protocol.mjs';

/** Reads and signs of life: doing them again changes nothing, so they are not kept. */
export const NOT_KEPT = new Set(['hello', 'proof', 'ping', 'pong', 'heard', 'approval.challenge', 'file.find', 'file.open', 'voice.sound', 'voice.keepalive', 'tab.publish', 'tab.ack', 'tab.result', 'tab.visible']);
const MAX = 50_000;

export function createIntentTable({ file, now = () => Date.now(), keepMs = LINK.intentKeepMs, log = () => {} }) {
  const seen = new Map();   // k → { at, ack, wait: Promise|null }
  const write = (o) => { mkdirSync(dirname(file), { recursive: true, mode: 0o700 }); appendFileSync(file, `${JSON.stringify(o)}\n`, { mode: 0o600 }); };
  const old = (at) => now() - at > keepMs;
  function compact() {
    for (const [k, e] of seen) if (old(e.at) || seen.size > MAX) seen.delete(k);
    try { mkdirSync(dirname(file), { recursive: true, mode: 0o700 }); const tmp = `${file}.${process.pid}.tmp`; writeFileSync(tmp, [...seen].map(([k, e]) => `${JSON.stringify({ k, at: e.at, ...(e.ack ? { a: e.ack } : {}) })}\n`).join(''), { mode: 0o600 }); renameSync(tmp, file); } catch (e) { log(`[link] the list of what was done could not be tidied: ${e.message}`); }
  }
  if (existsSync(file)) {
    // Unreadable: running on without it could do a thing twice, so it throws, and phones are kept off the link (tia-link.mjs).
    for (const l of readFileSync(file, 'utf8').split('\n')) { if (!l) continue; let o; try { o = JSON.parse(l); } catch { continue; } if (typeof o.k !== 'string' || !Number.isFinite(o.at)) continue; const had = seen.get(o.k); seen.set(o.k, { at: had?.at ?? o.at, ack: o.a ?? had?.ack ?? null, wait: null }); }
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
      const k = `${whose}:${m.id}`, had = seen.get(k);
      if (had && !old(had.at)) return { ...(had.ack ?? await had.wait), again: true };
      if (now() - lastTidy > 3_600_000 || seen.size >= MAX) { lastTidy = now(); compact(); }
      const e = { at: now(), ack: null, wait: null };
      write({ k, at: e.at, t: m.type });   // before anything is done; a disk that refuses stops it here
      seen.set(k, e);
      e.wait = (async () => { let ack; try { ack = await act(); } catch (x) { ack = { ok: false, code: 'failed', reason: String(x?.message ?? x).slice(0, 300) }; } e.ack = ack; try { write({ k, at: e.at, a: ack }); } catch (x) { log(`[link] an answer could not be written down: ${x.message}`); } return ack; })();
      return e.wait;
    },
  };
}
