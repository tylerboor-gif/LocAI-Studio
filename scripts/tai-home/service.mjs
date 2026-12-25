// ── scripts/tai-home/service.mjs (v6.8.8.13 session 3, Gate A2) — the launcher's side of TIA Home: who has TIA's mind ──
//
// TIA has one mind. It is in an open LocAI window, or, with none open, in TIA Home (home.mjs, a child of this launcher). The launcher
// decides, because every window and TIA Home reach it:
//   · a window claims her before it starts anything of hers (src/utils/tai/home/windowHold.ts, main.tsx) and says so again every few
//     seconds. A claim is answered only once TIA Home has ended, so the two never run her heartbeat, automations or a turn together.
//     A window always wins: her Mac work, her voice and her cards are there.
//   · when the last window has closed (it says so), or has said nothing for TAB_SILENT_MS (Chrome was ended), TIA Home starts.
//   · `.locai/tai/home.lock` (lock.mjs) holds when two launchers run on one LocAI folder.
// Several windows may be open, as before: they share her as they did (each action is still claimed once, actionClaims.ts).
//
//   GET  /tai/home/status   who has her, and how TIA Home is
//   GET  /tai/home/state    her conversation in TIA Home
//   POST /tai/home/turn     {text}: one typed turn to TIA Home; 409 while a window has her
//   POST /tai/home/claim, /tai/home/release   {id}: a window's
//   POST /tai/home/mode     {mode: 'auto' | 'off'}: his switch; off: she runs only while LocAI is open, as before this build
//
// v6.8.8.13 session 4: what happens in TIA Home is said to TIA Link (`onLink`), and what a phone asks while no window is open comes to
// her here (`link.ask`), starting her if she is not up yet (remote/tia-link.mjs).
import { fork } from 'node:child_process';
import { join } from 'node:path';
import { lockPathFor, readHomeLock } from './lock.mjs';

export const HOME_MODE_KEY = 'locai:tai:home:v1';
/** A window says "still here" every 20 s, but Chrome slows a hidden one to about once a minute. */
export const TAB_SILENT_MS = 150_000;
/** A reload closes a page and opens it again; TIA Home waits this long before it takes her. */
export const AFTER_CLOSE_MS = 15_000;
/** At the launcher's start a window may be open already (a hidden one says so once a minute), or about to be. */
export const AFTER_START_MS = 90_000;
/** Told to end, TIA Home has this long to write her conversation; then it is ended. */
export const END_WITHIN_MS = 8_000;
const GRACE_LOOK_MS = 250, LOOK_MS = 5_000, SLEPT_MS = 60_000, START_WITHIN_MS = 45_000, TURN_WITHIN_MS = 130_000, RETRY_MAX_MS = 300_000;
const WINDOW_ID = /^[\w-]{8,64}$/;

export function createHomeService({ selfRoot, launcherUrl, prefs = async () => ({}), setPref = async () => {}, guardRequest, readBoundedJson, log = () => {}, envValue = () => undefined, platform = process.platform,
  now = () => Date.now(), forkImpl = fork, childEnv = {}, times = {} }) {
  const T = { silent: TAB_SILENT_MS, afterClose: AFTER_CLOSE_MS, afterStart: AFTER_START_MS, end: END_WITHIN_MS, look: LOOK_MS, slept: SLEPT_MS, start: START_WITHIN_MS, turn: TURN_WITHIN_MS, grace: GRACE_LOOK_MS, ...times };
  const ownDir = envValue('LOCAI_TAI_HOME_DIR') || null;
  const windows = new Map();   // id → when it last said it is here
  const closedWindows = new Map();   // id → when it let go: a claim it had sent just before may arrive after, and must not count
  const linkers = new Set(); let modeNow = null;   // the last mode read: `link.available` answers at once
  let home = null, seq = 0, closed = false, dueAt = null, looked = now(), failures = 0, last = null, looker = null, readyAt = null;

  const forced = () => String(envValue('LOCAI_TAI_HOME') ?? '').toLowerCase();
  async function mode() { modeNow = await readMode(); return modeNow; }
  async function readMode() { if (forced() === 'off') return 'off'; try { return (await prefs())[HOME_MODE_KEY] === 'off' ? 'off' : 'auto'; } catch { return 'off'; } }
  /** Her brains, voice and senses are Mac apps; elsewhere she is started only when asked for by name. */
  const starts = () => forced() === 'on' || (forced() !== 'off' && platform === 'darwin');

  function begin() {
    if (home) return home;
    const me = { child: null, phase: 'starting', pid: null, startedAt: now(), facts: null, asks: new Map(), refused: null, ready: null, gone: null };
    home = me; readyAt = null;
    let settle; me.ready = new Promise((r) => { settle = r; });
    let over; me.gone = new Promise((r) => { over = r; });
    const end = () => {
      if (home === me) home = null;
      clearTimeout(slow);
      for (const a of me.asks.values()) a({ error: 'TIA Home ended before it answered.' });
      me.asks.clear();
      if (me.phase !== 'stopping') {   // it ended by itself; one that had run a good while starts the count again
        if (readyAt !== null && now() - readyAt > RETRY_MAX_MS) failures = 0;
        failures++;
        last = { at: now(), code: me.refused?.code ?? 'ended', why: me.refused?.why ?? 'TIA Home ended by itself.' };
        // What only a window can put right waits for one to have been open; anything else is tried again, more and more seldom.
        dueAt = me.refused?.code === 'needs-window' ? null : now() + Math.min(RETRY_MAX_MS, 5000 * 2 ** Math.min(failures, 6));
        log(`[tia-home] ${last.why}`);
      }
      me.phase = 'ended'; settle(false); over();
      for (const f of linkers) f({ ended: true });
    };
    const env = Object.fromEntries(['PATH', 'HOME', 'TMPDIR', 'USER', 'LANG', 'TZ'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]));   // never the launcher's own: it may hold a provider's key
    const slow = setTimeout(() => { me.refused ??= { code: 'slow', why: 'TIA Home did not start in time.' }; try { me.child?.kill('SIGKILL'); } catch { /* gone */ } }, T.start); slow.unref?.();
    try { me.child = forkImpl(join(selfRoot, 'scripts', 'tai-home', 'home.mjs'), [], { cwd: selfRoot, execArgv: [], stdio: ['ignore', 'ignore', 'pipe', 'ipc'], env: { ...env, LOCAI_HOME_ROOT: selfRoot, LOCAI_HOME_LAUNCHER: launcherUrl(), ...(ownDir ? { LOCAI_TAI_HOME_DIR: ownDir } : {}), ...(envValue('LOCAI_HOME_STANDIN') === '1' ? { LOCAI_HOME_STANDIN: '1' } : {}), ...(envValue('LOCAI_HOME_BEAT_MS') ? { LOCAI_HOME_BEAT_MS: envValue('LOCAI_HOME_BEAT_MS') } : {}), ...childEnv } }); }
    catch (e) { me.refused = { code: 'failed', why: `TIA Home could not be started (${e?.code ?? 'error'}).` }; queueMicrotask(end); return me; }
    me.pid = me.child.pid ?? null;
    me.child.stderr?.on('data', (d) => log(`[tia-home] ${String(d).trim().slice(0, 300)}`));
    me.child.on('error', () => { me.refused ??= { code: 'failed', why: 'TIA Home could not be started.' }; });
    me.child.on('exit', end);
    me.child.on('message', (m) => {
      if (m?.t === 'ready' && me.phase === 'starting') { me.phase = 'running'; clearTimeout(slow); readyAt = now(); last = null; me.facts = { bootMs: m.bootMs, bundleMs: m.bundleMs, awake: m.awake === true, memoryMb: m.memoryMb }; settle(true); }
      else if (m?.t === 'refused') me.refused = { code: String(m.code), why: String(m.why).slice(0, 400) };
      else if (m?.t === 'answer') { const a = me.asks.get(m.id); me.asks.delete(m.id); a?.(m); }
      else if (m?.t === 'link') { if (me.phase !== 'ended') for (const f of linkers) f({ type: String(m.type), body: m.body }); }
      else if (m?.t === 'log') log(`[tia-home] ${String(m.line).slice(0, 400)}`);
    });
    return me;
  }
  /** Ends TIA Home and resolves once its process is gone. */
  async function end(why) {
    const me = home;
    if (!me) return;
    if (me.phase !== 'stopping') {
      me.phase = 'stopping';
      try { me.child?.send({ t: 'stop', why }, () => {}); } catch { try { me.child?.kill('SIGTERM'); } catch { /* gone */ } }
    }
    const hard = setTimeout(() => { try { me.child?.kill('SIGKILL'); } catch { /* gone */ } }, T.end);
    await me.gone; clearTimeout(hard);
  }
  function ask(m, withinMs) {
    const me = home;
    if (!me || me.phase !== 'running') return Promise.resolve({ error: 'TIA Home is not running.' });
    return new Promise((r) => {
      const id = ++seq, t = setTimeout(() => { me.asks.delete(id); r({ error: 'TIA Home did not answer in time.' }); }, withinMs); t.unref?.();
      me.asks.set(id, (a) => { clearTimeout(t); r(a); });
      me.child.send({ ...m, id }, (e) => { if (e) { me.asks.delete(id); clearTimeout(t); r({ error: 'TIA Home did not take that.' }); } });
    });
  }

  /** TIA Link's way to her while no window is open. `available`: she is up, or would start for this. */
  const link = {
    available: () => !closed && !windows.size && starts() && modeNow !== 'off' && last?.code !== 'needs-window' && last?.code !== 'locked',
    async ask(kind, body, withinMs) {
      const mine = () => !closed && !windows.size;   // a window that opened meanwhile was granted her
      /* A page that reloads, and every open window after this launcher started again, says it is here within the same grace TIA Home itself waits
         (`dueAt`). Asked before that she is not woken beside a window that still has her; tia-link.mjs then finds that window. */
      while (mine() && !home && dueAt !== null && now() < dueAt) await new Promise((r) => setTimeout(r, T.grace));
      if (!mine() || await mode() === 'off' || !mine()) return { ok: false, code: 'tia-not-available', reason: windows.size ? 'TIA is in your open LocAI window.' : 'TIA Home is off, so she runs only while LocAI is open.' };
      const me = home ?? begin();
      if (!await me.ready || !mine()) return { ok: false, code: 'tia-not-available', reason: last?.why ?? 'TIA Home did not start.' };
      const a = await ask({ t: 'link', kind, body }, withinMs);
      return a.error ? { ok: false, code: 'failed', reason: a.error } : a.result;
    },
  };
  /** Every few seconds: windows that went without a word, and whether it is time for TIA Home. */
  async function look() {
    const at = now();
    if (at - looked > T.slept) for (const id of windows.keys()) windows.set(id, at);   // the Mac slept: every window was silent, and gets its time again
    looked = at;
    const had = windows.size;
    for (const [id, seen] of windows) if (at - seen > T.silent) windows.delete(id);
    if (had && !windows.size) dueAt = at;
    if (closed || windows.size || home || dueAt === null || at < dueAt || !starts()) return;
    if (await mode() === 'off') return;
    if (!closed && !windows.size && !home) { dueAt = null; begin(); }
  }
  /** The first window's claim waits for TIA Home to have ended. */
  async function claim(id) {
    if (closedWindows.has(id)) return { granted: false, windows: windows.size };
    windows.set(id, now()); dueAt = null;
    await end('a LocAI window opened');
    return { granted: true, windows: windows.size };
  }
  function release(id) {
    closedWindows.set(id, now()); while (closedWindows.size > 200) closedWindows.delete(closedWindows.keys().next().value);
    if (windows.delete(id) && !windows.size) dueAt = now() + T.afterClose;
    return { released: true, windows: windows.size };
  }

  async function status() {
    const m = await mode(), held = readHomeLock(lockPathFor(selfRoot, ownDir)), me = home;
    return { mode: m, startsHere: starts(), holder: windows.size ? 'window' : me?.phase === 'running' ? 'home' : 'none', windows: windows.size,
      home: { state: me?.phase ?? 'off', pid: me?.pid ?? null, startedAt: me?.startedAt ?? null, ...(me?.facts ?? {}), startsInMs: me || windows.size || dueAt === null || m === 'off' || !starts() ? null : Math.max(0, dueAt - now()) },
      lock: held ? { pid: held.pid, at: held.at } : null, last };
  }

  async function handle(url, req, json) {
    if (!url.pathname.startsWith('/tai/home/')) return false;
    const op = url.pathname.slice('/tai/home/'.length), get = req.method === 'GET', g = guardRequest(req, { mutating: !get });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    if (get) {
      if (op === 'status') { json(200, await status()); return true; }
      if (op === 'state') { const a = await ask({ t: 'state' }, 5000); json(a.error ? 409 : 200, a.error ? { error: windows.size ? 'TIA is in your open LocAI window, not in TIA Home.' : a.error, holder: windows.size ? 'window' : 'none' } : a.result); return true; }
      json(404, { error: 'unknown TIA Home route' }); return true;
    }
    const { body, error } = await readBoundedJson(req, 32 * 1024);
    if (error) { json(400, { error: 'Bad or oversized request.' }); return true; }
    if (op === 'claim' || op === 'release') {
      if (typeof body?.id !== 'string' || !WINDOW_ID.test(body.id)) { json(422, { error: 'A window names itself.' }); return true; }
      json(200, op === 'claim' ? await claim(body.id) : release(body.id)); return true;
    }
    if (op === 'mode') {
      if (body?.mode !== 'auto' && body?.mode !== 'off') { json(422, { error: 'mode is auto or off.' }); return true; }
      await setPref(HOME_MODE_KEY, body.mode);
      if (body.mode === 'off') { dueAt = null; await end('TIA Home was switched off'); } else if (!windows.size && !home) dueAt = now();
      json(200, await status()); return true;
    }
    if (op === 'turn') {
      if (typeof body?.text !== 'string' || !body.text.trim()) { json(422, { error: 'Send the words of the turn as text.', code: 'NOTHING_TO_SEND' }); return true; }
      const windowHasHer = () => { if (!windows.size) return false; json(409, { error: 'TIA is in your open LocAI window. Type to her there.', code: 'WINDOW_HAS_HER', holder: 'window' }); return true; };
      if (windowHasHer()) return true;
      if (await mode() === 'off') { json(409, { error: 'TIA Home is off, so she runs only while LocAI is open.', code: 'HOME_OFF' }); return true; }
      if (windowHasHer()) return true;   // asked again after the wait: one that opened meanwhile was granted her, and nothing waits from here to `begin`
      const me = home ?? begin();
      if (!await me.ready) {
        if (windowHasHer()) return true;
        json(503, { error: last?.why ?? 'TIA Home did not start.', code: (last?.code ?? 'failed').toUpperCase().replace(/-/g, '_') }); return true; }
      const a = await ask({ t: 'turn', text: body.text }, T.turn);
      json(a.error ? 503 : a.result.accepted ? 200 : 409, a.error ? { error: a.error, code: 'NO_ANSWER' } : a.result); return true;
    }
    json(404, { error: 'unknown TIA Home route' }); return true;
  }
  void mode();
  return { handle, status, look, link, onLink(f) { linkers.add(f); },
    /** Watches from now on: `AFTER_START_MS` for a window to say it is here, then TIA Home. */
    watch() { if (looker || closed) return; dueAt = now() + T.afterStart; looked = now(); looker = setInterval(() => void look(), T.look); looker.unref?.(); },
    /** A preference changed: TIA Home follows at once (Zero-egress above all). */
    prefChanged(key, value) { if (home?.phase === 'running' || home?.phase === 'starting') { try { home.child?.send({ t: 'pref', key, value: value ?? null }, () => {}); } catch { /* it reads them all when it starts */ } } },
    shutdown() { closed = true; if (looker) clearInterval(looker); looker = null; const c = home?.child; if (home) home.phase = 'stopping'; try { c?.send({ t: 'stop', why: 'LocAI closed' }, () => {}); } catch { /* it leaves when the channel closes */ } } };
}
