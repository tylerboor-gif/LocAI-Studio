// ── tai-standing/notifyClicks.mjs (v6.8.8.6 session 3, Gate N) — a click on one of TIA's notifications opens Today ──
//
// How a click travels:
//   1. LocAI Senses (NotifyModule.swift `didReceive`) sends the launcher an unsolicited broker event
//      {module: "notify", event: {kind: "clicked", id}}. Senses has no window and shows nothing.
//   2. The launcher (this module, fed by locai-tai-services.mjs) keeps the click for the page, then:
//      · a page of LocAI's asked for clicks recently (it asks every few seconds while open; a hidden page's timers may slow
//        to about once a minute, so "recently" is PAGE_ALIVE_MS): its browser is brought forward with `open -a <app>`,
//        when the page named its browser (one app, or Safari and its preview build; a Chromium browser that does not name
//        itself, such as Arc, is not guessed). The page turns to Today when it next asks (at once when it comes
//        into view);
//      · no page asked recently: LocAI opens at Today, `open <page url>/?open=tia-today` (App.tsx reads it once).
//   3. The page (standing/live.ts) asks `GET /tai/standing/notify/clicks?host=<app>` and, for a click, opens Today.
// Ids only: a click carries the notification's id, never its text. Nothing here is in the consent ledger.
import { execFile as nodeExecFile } from 'node:child_process';

export const PAGE_ALIVE_MS = 90_000;
export const CLICKS_MAX = 20;
const ID = /^[A-Za-z0-9.:_-]{1,120}$/;
const APP = /^[A-Za-z0-9 .'-]{1,60}$/;

/** `openUrl` and `activate` are injected for tests; on macOS they run `open`. */
export function createNotifyClicks({ now = () => Date.now(), pageUrl = 'http://localhost:5173', platform = process.platform, execFile = nodeExecFile, log = () => {} } = {}) {
  let pending = [];
  let lastPoll = null;           // { at, hosts }
  const run = (args) => new Promise((resolve) => {
    if (platform !== 'darwin') { resolve(false); return; }
    try { execFile('open', args, { timeout: 5000 }, (err) => resolve(!err)); } catch { resolve(false); }
  });
  return {
    /** A click from LocAI Senses. Resolves to how it was handled: 'page' (the page's browser brought forward), 'page-only'
     *  (a page is open but its browser could not be named: it turns to Today when he looks), 'opened' (LocAI opened at
     *  Today), 'not-opened' (the open failed), or 'ignored' (not one of TIA's ids). */
    async clicked(rawId) {
      const id = String(rawId ?? '');
      if (!ID.test(id)) return 'ignored';
      const at = now();
      pending = [...pending, { id, at }].slice(-CLICKS_MAX);
      const alive = lastPoll && at - lastPoll.at <= PAGE_ALIVE_MS;
      if (alive) {
        const hosts = lastPoll.hosts;
        if (hosts.length >= 1 && hosts.length <= 2) {   // a named browser (Safari's list also names its preview build)
          const ok = await run(['-a', hosts[0]]); log(`[tai-standing] notification ${id} clicked; ${ok ? 'brought' : 'could not bring'} ${hosts[0]} forward`); return ok ? 'page' : 'page-only'; }
        log(`[tai-standing] notification ${id} clicked; the page turns to Today (its browser was not named)`);
        return 'page-only';
      }
      /* v6.8.8.12 s1 (A3): a notice about one thing (`need-…`, src/utils/needsTy.ts) stays for the new page, which opens that
         thing when it asks; any other opened LocAI at Today and is done. */
      if (!id.startsWith('need-')) pending = pending.filter((c) => c.id !== id);
      const ok = await run([`${pageUrl.replace(/\/+$/, '')}/?open=tia-today`]);
      log(`[tai-standing] notification ${id} clicked; ${ok ? 'opened LocAI at Today' : 'could not open LocAI'}`);
      return ok ? 'opened' : 'not-opened';
    },
    /** The page asks: the clicks waiting for it (taken), and it is alive. `hosts`: the browser app it runs in. */
    poll(hosts = []) {
      lastPoll = { at: now(), hosts: hosts.filter((h) => typeof h === 'string' && APP.test(h)).slice(0, 12) };
      const out = pending; pending = [];
      return { clicks: out };
    },
    state: () => ({ pending: pending.length, lastPollAt: lastPoll?.at ?? null }),
  };
}
