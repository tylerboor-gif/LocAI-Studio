#!/usr/bin/env node
// ── scripts/tai-home/home.mjs (v6.8.8.13 session 3, Gate A2) — TIA Home: TIA with no window ──
//
// A child of the launcher (service.mjs starts it, over Node's own private channel: no port, nothing another program can call). It takes
// the lock, packs her mind (bundle.mjs), starts it (src/utils/tai/home/homeMind.ts), and keeps the Mac awake while it runs on wall power.
// It ends when it is told to, when the launcher goes, or when it cannot start; the lock and the wake hold go with it.
//
//   from the launcher: {t:'turn', id, text} · {t:'state', id} · {t:'pref', key, value} · {t:'stop', why} · {t:'link', id, kind, body}
//   to the launcher:   {t:'ready', …} · {t:'refused', code, why} · {t:'answer', id, result} · {t:'log', line} · {t:'stopped'} · {t:'link', type, body}
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bundleHome, homeDirFor } from './bundle.mjs';
import { createHomeStorage } from './homeStorage.mjs';
import { lockPathFor, takeHomeLock } from './lock.mjs';
import { holdAwake } from './stayAwake.mjs';

const started = Date.now();
if (!process.send) { process.stderr.write('TIA Home is started by the LocAI launcher, not directly.\n'); process.exit(64); }
const ownDir = process.env.LOCAI_TAI_HOME_DIR || null;
const selfRoot = process.env.LOCAI_HOME_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..', '..'), launcher = process.env.LOCAI_HOME_LAUNCHER || 'http://127.0.0.1:8890';
const say = (m) => new Promise((r) => { if (!process.connected) return r(); process.send(m, () => r()); });
const log = (line) => void say({ t: 'log', line: String(line).slice(0, 400) });

let mind = null, lock = null, awake = null, bundle = null, leaving = null, settled = false;
/** What he changed while she was starting: her copy of his settings may have been read just before. */
const early = [];
/** Once: her conversation is written, then the lock and the wake hold are let go. */
function leave(why, code = 0) {
  leaving ??= (async () => {
    const bound = setTimeout(() => process.exit(1), 6000); bound.unref();
    try { await mind?.stop(why); } catch { /* it still ends */ }
    awake?.stop(); lock?.release();
    try { if (bundle) rmSync(bundle.file, { force: true }); } catch { /* the next start clears it */ }
    await say({ t: 'stopped', why });
    process.exit(code);
  })();
  return leaving;
}
process.on('disconnect', () => void leave('the launcher closed'));
for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, () => void leave('LocAI closed'));
process.on('exit', () => { awake?.stop(); lock?.release(); });
/* Her code catches its own failures; one that got away is said and she goes on, as a page does. */
process.on('unhandledRejection', (e) => log(`a step failed and was not caught: ${String(e?.message ?? e)}`));
process.on('uncaughtException', (e) => log(`a step threw and was not caught: ${String(e?.message ?? e)}`));

process.on('message', (m) => {
  const answer = (p) => void Promise.resolve().then(p).then((result) => say({ t: 'answer', id: m.id, result }), (e) => say({ t: 'answer', id: m.id, error: String(e?.message ?? e).slice(0, 300) }));
  if (m?.t === 'stop') void leave(String(m.why ?? 'LocAI took her back'));
  else if (m?.t === 'pref') { const change = [String(m.key), m.value === null ? null : String(m.value)]; if (settled) mind?.prefChanged(...change); else early.push(change); }
  else if (m?.t === 'turn') answer(() => mind.turn(m.text));
  else if (m?.t === 'link') answer(() => mind.link(String(m.kind), m.body ?? {}));   // v6.8.8.13 s4: a phone asks, over TIA Link
  else if (m?.t === 'state') answer(() => ({ ...mind.state(), awake: awake?.held() ?? false, memoryMb: Math.round(process.memoryUsage().rss / 1048576) }));
});

const refuse = async (code, why) => { await say({ t: 'refused', code, why }); await leave(why); };
const taken = takeHomeLock(lockPathFor(selfRoot, ownDir), { id: randomUUID() });
if (!taken.ok) await refuse('locked', `TIA already runs in another process${taken.holder ? ` (${taken.holder.pid})` : ''}.`);
else {
  lock = taken;
  try {
    // Set up before any of her code is read: several of her modules look for these as they load.
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: createHomeStorage(join(ownDir ?? homeDirFor(selfRoot), 'local.json')) });
    bundle = await bundleHome({ selfRoot, outDir: ownDir ?? homeDirFor(selfRoot) });
    const { createHomeMind } = await import(pathToFileURL(bundle.file).href);
    if (!leaving) {
      mind = createHomeMind({ launcher, log, publish: (type, body) => void say({ t: 'link', type, body }), standIn: process.env.LOCAI_HOME_STANDIN === '1', ...(/^\d+$/.test(process.env.LOCAI_HOME_BEAT_MS ?? '') ? { beatDelayMs: Number(process.env.LOCAI_HOME_BEAT_MS) } : {}) });   // both: tests only
      const start = await mind.start();
      if (!start.running) await refuse(start.code, start.why);
      else {
        settled = true; for (const change of early.splice(0)) mind.prefChanged(...change);
        awake = holdAwake({ log });
        await say({ t: 'ready', pid: process.pid, bootMs: Date.now() - started, bundleMs: bundle.ms, awake: awake.held(), memoryMb: Math.round(process.memoryUsage().rss / 1048576) });
      }
    }
  } catch (e) { await say({ t: 'refused', code: 'failed', why: `TIA could not start here: ${String(e?.message ?? e).slice(0, 300)}` }); await leave('it could not start', 1); }
}
