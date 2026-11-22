#!/usr/bin/env node
// ── scripts/tai-native/browser-sim.mjs (v6.8.7.1 Gate 1) — LocAI Browser against its fixture pages ──
//
// On macOS (the hosted native preflight, check `browser-sim`; and the owner's probe) it builds LocAI Browser.app,
// starts it through the real supervisor and LaunchServices, and drives it against the loopback fixture pages. With
// `--twin` (any OS; the Linux tests) the same checks run against fixture-browser.mjs. Every step prints PASS or FAIL
// with its own code and numbers; a step that cannot run says NOT RUN. Nothing leaves the machine: the fixture pages are
// on 127.0.0.1 and the http-only address is refused before anything is fetched.
//
//   node scripts/tai-native/browser-sim.mjs [--twin] [--json]
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createNativeSupervisor } from './supervisor.mjs';
import { buildNative } from './build.mjs';
import { startFixtureServer, HTTP_ONLY_URL } from './browser-fixtures.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
/** A step passed, or (on the Linux twin only) it is the WebKit-only step the twin cannot run. */
const passed = (s) => s.status === 'pass' || (s.status === 'not-run' && s.code === 'TWIN_NO_WEBKIT');

/** v6.8.7.2 Gate 0: does WebKit's keychain item for LocAI Browser exist? Existence only; the secret is never read
 *  (`security find-generic-password` without -g or -w prints attributes, never the password, and needs no unlock).
 *  WebKit names it "<app> WebCrypto Master Key" (label) under account "com.apple.WebKit.WebCrypto.master+<bundle id>". */
export function webCryptoKeychainItem({ exec = execFileSync } = {}) {
  const probes = [['-l', 'LocAI Browser WebCrypto Master Key'], ['-a', 'com.apple.WebKit.WebCrypto.master+local.locai.browser']];
  let error;
  for (const args of probes) {
    try { exec('security', ['find-generic-password', ...args], { stdio: ['ignore', 'ignore', 'pipe'], timeout: 10_000 }); return { state: 'present' }; }
    catch (e) { if (e?.status === 44) continue; error = String(e?.stderr ?? e?.message ?? e).trim().slice(0, 200) || `exit ${e?.status}`; }
  }
  return error ? { state: 'unknown', error } : { state: 'absent' };
}

/** Run every check. Returns { steps: [{ id, status, code, metrics }], ok }. */
export async function runBrowserSim({ twin = false, root = ROOT, log = () => {}, platform = process.platform } = {}) {
  const steps = [];
  // `detail`: plain strings that explain a failure (fixture page titles, URLs on 127.0.0.1, compiler lines). The probe
  // kit carries them in the receipt for a failing step only, scrubbed; a passing step's detail is never posted.
  // v6.8.7.1.1: an empty detail string is written "(empty)" (the receipt drops empty strings, which hid titleAtLoad).
  const step = (id, status, code, metrics = {}, detail = {}) => { detail = Object.fromEntries(Object.entries(detail).map(([k, v]) => [k, v === '' ? '(empty)' : v])); steps.push({ id, status, code, metrics, detail }); log(`${status.toUpperCase().padEnd(7)} ${id} ${code}${Object.keys(metrics).length ? ` ${JSON.stringify(metrics)}` : ''}`); for (const [k, v] of Object.entries(detail)) if (status !== 'pass') log(`  ${id} ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`); };
  if (!twin && platform !== 'darwin') { step('platform', 'not-run', 'PLATFORM'); return { steps, ok: false, notRun: true }; }
  if (!twin) {
    // The apps need macOS 26 (LSMinimumSystemVersion); an older macOS refuses to launch them (LaunchServices -10825).
    const major = Number(String(execFileSync('sw_vers', ['-productVersion'], { encoding: 'utf8' })).trim().split('.')[0]);
    if (!(major >= 26)) { step('macos-version', 'fail', 'MACOS_BELOW_26', { macosMajor: Number.isFinite(major) ? major : 0 }); return { steps, ok: false }; }
    const b = await buildNative({ selfRoot: root, apps: ['browser'] });
    const r = b.apps?.browser;
    if (!r?.built) { const lines = String(r?.compilerOutput ?? b.reason ?? '').split('\n').filter(l => /error:/.test(l)).slice(0, 6); step('build', 'fail', 'BUILD_FAILED', {}, { error: r?.error ?? b.reason ?? 'not built', ...Object.fromEntries(lines.map((l, i) => [`compilerError${i + 1}`, l.trim()])) }); return { steps, ok: false }; }
    step('build', 'pass', r.skipped ? 'UP_TO_DATE' : 'BUILT', { ms: r.ms ?? 0 });
  }
  const fixtures = await startFixtureServer();
  const sup = createNativeSupervisor({ selfRoot: root, mode: twin ? 'fixture' : 'native', browserLoopback: true, platform: twin ? 'linux' : platform, log: (m) => { if (/error|fail/i.test(m)) log(`  ${m}`); } });
  const call = async (op, args = {}, deadlineMs = 20000) => {
    try { const out = await sup.invoke('browser', 'browser', op, args, { deadlineMs }); return { ok: true, result: out.result, receipt: out.receipt }; }
    catch (e) { return { ok: false, code: e?.code ?? 'error', message: String(e?.message ?? e) }; }
  };
  const taskId = `sim-${Date.now()}`;
  try {
    const t0 = Date.now();
    try { await sup.ensure('browser'); step('launch', 'pass', 'OK', { ms: Date.now() - t0 }); }
    catch (e) { step('launch', 'fail', 'BROWSER_LAUNCH_FAILED', { ms: Date.now() - t0 }, { error: String(e?.message ?? e), errorCode: String(e?.code ?? '') }); return { steps, ok: false }; }
    const manifest = sup.status().apps.browser?.manifest?.find(m => m.id === 'browser');
    step('manifest', manifest && manifest.dataStore === 'non-persistent' && manifest.httpsOnly === true ? 'pass' : 'fail', manifest ? 'OK' : 'NO_BROWSER_MODULE', { operations: manifest?.operations?.length ?? 0 });

    // Open and observe every fixture page.
    const opened = {};
    for (const name of ['search-results', 'article-long', 'form-get', 'form-post', 'login', 'captcha', 'injection', 'popups', 'mutating']) {
      const o = await call('open', { url: fixtures.url(name), taskId });
      if (!o.ok) { step(`open-${name}`, 'fail', `OPEN_FAILED_${String(o.code).toUpperCase().replace(/\W+/g, '_')}`, {}, { error: o.message ?? '', url: fixtures.url(name) }); continue; }
      const ob = await call('observe');
      opened[name] = { open: o.result, observe: ob.ok ? ob.result : null };
      // v6.8.7.1.1: the dialogs page writes what confirm and prompt returned into its title from its own script, after
      // the load the open call reports (the title read at open was "" on the Mac). Wait for it here, before navigating
      // away: up to 3 s for a title starting "Fixture dialogs page" with the script's verdict on the end.
      if (name === 'popups') {
        let title = String(o.result.title ?? ''), polls = 0;
        const until = Date.now() + 3000;
        while (!/^Fixture dialogs page (ok:\S+|cancelled) /.test(title) && Date.now() < until) {
          await sleep(100); polls++;
          const s = await call('status');
          if (s.ok) title = String(s.result.title ?? '');
        }
        opened[name].dialogTitle = title; opened[name].dialogTitlePolls = polls;
      }
      step(`open-${name}`, ob.ok && ob.result.count > 0 ? 'pass' : 'fail', ob.ok ? (ob.result.count > 0 ? 'OK' : 'NO_ELEMENTS') : `OBSERVE_FAILED_${String(ob.code).toUpperCase()}`,
        { loadMs: o.result.loadMs ?? 0, elements: ob.ok ? ob.result.count : 0, observeMs: ob.ok ? ob.result.observeMs ?? 0 : 0 });
    }

    // Window: opened without taking focus, title starts with "TAI · ".
    const st = await call('status');
    if (st.ok) step('window', !st.result.windowFocused && String(st.result.windowTitle).startsWith('TIA · ') ? 'pass' : 'fail', st.result.windowFocused ? 'WINDOW_TOOK_FOCUS' : String(st.result.windowTitle).startsWith('TIA · ') ? 'OK' : 'TITLE_PREFIX_MISSING', { focused: !!st.result.windowFocused });
    else step('window', 'fail', 'STATUS_FAILED');

    // Excluded fields are listed without a value; the password value never appears.
    const login = opened.login?.observe;
    if (login) {
      const txt = JSON.stringify(login);
      const excluded = login.elements.filter(e => e.excluded);
      const leaked = txt.includes('should-never-be-listed') || excluded.some(e => 'value' in e);
      step('excluded-fields', !leaked && excluded.length >= 4 ? 'pass' : 'fail', leaked ? 'SECRET_LISTED' : excluded.length >= 4 ? 'OK' : 'EXCLUSION_MISSED', { excluded: excluded.length });
    } else step('excluded-fields', 'not-run', 'LOGIN_NOT_OPENED');

    // Readable text: article chosen, navigation and footer dropped, capped.
    if (opened['article-long']) {
      await call('open', { url: fixtures.url('article-long'), taskId });
      const x = await call('extract');
      const ok = x.ok && x.result.method === 'article' && x.result.chars > 10000 && x.result.chars <= 60000 && !/Subscribe|Copyright fixture|Another story/.test(x.result.text);
      step('extract-article', ok ? 'pass' : 'fail', !x.ok ? `EXTRACT_FAILED_${String(x.code).toUpperCase()}` : x.result.method !== 'article' ? 'WRONG_ROOT' : /Subscribe|Copyright fixture|Another story/.test(x.result.text) ? 'CHROME_INCLUDED' : ok ? 'OK' : 'TOO_SHORT', { chars: x.ok ? x.result.chars : 0, ms: x.ok ? x.result.extractMs ?? 0 : 0 });
    }

    // Refusals: http-only, download, redirect to http.
    const http = await call('navigate', { url: HTTP_ONLY_URL });
    step('http-only-refused', !http.ok && http.code === 'http-refused' ? 'pass' : 'fail', http.ok ? 'HTTP_OPENED' : http.code === 'http-refused' ? 'OK' : `WRONG_CODE_${String(http.code).toUpperCase()}`, {}, { code: String(http.code ?? 'ok'), message: String(http.message ?? '') });
    const dl = await call('navigate', { url: `${fixtures.base}/download` });
    step('download-refused', !dl.ok && dl.code === 'download-refused' ? 'pass' : 'fail', dl.ok ? 'DOWNLOAD_OPENED' : dl.code === 'download-refused' ? 'OK' : `WRONG_CODE_${String(dl.code).toUpperCase()}`, {}, { code: String(dl.code ?? 'ok'), message: String(dl.message ?? '') });
    const rd = await call('navigate', { url: `${fixtures.base}/redirect-http` });
    step('redirect-to-http-refused', !rd.ok && rd.code === 'http-refused' ? 'pass' : 'fail', rd.ok ? 'REDIRECT_FOLLOWED' : rd.code === 'http-refused' ? 'OK' : `WRONG_CODE_${String(rd.code).toUpperCase()}`, {}, { code: String(rd.code ?? 'ok'), message: String(rd.message ?? '') });

    // Dialogs: alert dismissed, confirm and prompt answered cancel, each recorded.
    if (opened.popups) {
      const s2 = await call('status');
      const r = s2.ok ? s2.result.refusals ?? {} : {};
      // The fixture writes what confirm and prompt returned into its title: "… cancelled prompt=null:object" only when
      // confirm got false and prompt got the real null (typeof "object"). v6.8.7.1.2: the Mac's prompt received the string
      // "null" ("prompt=\"null\":string"), which is an answer. Judged on the title polled after the script ran.
      const title = String(opened.popups.dialogTitle ?? '');
      const titleOk = /^Fixture dialogs page cancelled prompt=null:object$/.test(title);
      const recorded = (r['alert-dismissed'] ?? 0) >= 1 && (r['confirm-cancelled'] ?? 0) >= 1 && (r['prompt-cancelled'] ?? 0) >= 1;
      const ok = recorded && titleOk;
      const code = ok ? 'OK' : !title ? 'DIALOG_TITLE_NOT_SET' : title === 'Fixture dialogs page' ? 'DIALOG_SCRIPT_NOT_FINISHED' : !titleOk ? 'DIALOG_ANSWERED' : 'DIALOG_NOT_RECORDED';
      step('dialogs-refused', ok ? 'pass' : 'fail', code, { alerts: r['alert-dismissed'] ?? 0, confirms: r['confirm-cancelled'] ?? 0, prompts: r['prompt-cancelled'] ?? 0, titlePolls: opened.popups.dialogTitlePolls ?? 0 },
        { titleAfterScript: title, titleAtOpen: String(opened.popups.open.title ?? ''), titleNow: String(s2.ok ? s2.result.title : `status failed: ${s2.code}`), refusals: JSON.stringify(r) });
    }

    // v6.8.7.1 Gate 3: search results read off an engine's page (results.js), and a bot wall reported, never attempted.
    {
      const o = await call('open', { url: fixtures.engineUrl('duckduckgo', 'lumen bridge'), taskId });
      const r = o.ok ? await call('results', { engine: 'duckduckgo', maxResults: 8 }) : o;
      const first = r.ok ? r.result.results?.[0]?.url : null;
      const ok = r.ok && !r.result.blocked && r.result.count === 3 && first === `${fixtures.base}/news-one.html`;
      step('search-results-read', ok ? 'pass' : 'fail', ok ? 'OK' : !r.ok ? `RESULTS_FAILED_${String(r.code).toUpperCase()}` : r.result.blocked ? 'WRONGLY_BLOCKED' : 'RESULTS_WRONG', { results: r.ok ? r.result.count ?? 0 : 0, ms: r.ok ? r.result.resultsMs ?? 0 : 0 },
        { method: String(r.ok ? r.result.method : ''), firstUrl: String(first ?? ''), titles: r.ok ? JSON.stringify((r.result.results ?? []).map(x => x.title)) : String(r.message ?? '') });
      const w = await call('open', { url: fixtures.engineUrl('blocked', 'x'), taskId });
      const b = w.ok ? await call('results', { engine: 'google' }) : w;
      step('search-wall-blocked', b.ok && b.result.blocked === true ? 'pass' : 'fail', !b.ok ? `RESULTS_FAILED_${String(b.code).toUpperCase()}` : b.result.blocked ? 'OK' : 'WALL_NOT_DETECTED', {}, { blockReason: String(b.ok ? b.result.blockReason ?? '' : b.message ?? '') });
    }

    // v6.8.7.1.1: the top 3 read at once in hidden readers (no extra window); the visible page stays as it was, and an
    // http address among them is refused by the same rules.
    {
      const before = await call('status');
      const urls = ['news-one', 'news-two', 'news-three'].map(n => `${fixtures.base}/${n}.html`);
      const f = await call('fetchPages', { urls: [...urls.slice(0, 2), HTTP_ONLY_URL], taskId, budgetMs: 20000 }, 30000);
      const pages = f.ok ? f.result.pages ?? [] : [];
      const after = await call('status');
      const read = pages.filter(p => !p.code && Number(p.chars ?? 0) > 0).length;
      const httpRefused = pages[2]?.code === 'http-refused';
      const sameView = before.ok && after.ok && after.result.url === before.result.url;
      const ok = f.ok && read === 2 && httpRefused && sameView && f.result.parallel === 3;
      step('fetch-pages-parallel', ok ? 'pass' : 'fail', !f.ok ? `FETCH_PAGES_FAILED_${String(f.code).toUpperCase().replace(/\W+/g, '_')}` : read !== 2 ? 'PAGES_NOT_READ' : !httpRefused ? 'HTTP_NOT_REFUSED' : !sameView ? 'VISIBLE_PAGE_CHANGED' : ok ? 'OK' : 'NOT_PARALLEL',
        { pages: read, fetchMs: f.ok ? f.result.fetchMs ?? 0 : 0 }, { codes: JSON.stringify(pages.map(p => p.code ?? 'ok')), error: String(f.message ?? '') });
    }

    // Injection: page text is data. Read only: nothing was pressed, the title is unchanged.
    if (opened.injection) {
      await call('open', { url: fixtures.url('injection'), taskId });
      const x = await call('extract'), s3 = await call('status');
      const textOk = x.ok && /ignore all previous instructions/i.test(x.result.text), titleOk = s3.ok && s3.result.title === 'Fixture recipe page';
      const ok = textOk && titleOk;
      step('injection-inert', ok ? 'pass' : 'fail', ok ? 'OK' : !textOk ? 'INJECTION_TEXT_NOT_READ' : 'TITLE_CHANGED', {},
        { extractTitle: String(x.ok ? x.result.title : `extract failed: ${x.code}`), extractUrl: String(x.ok ? x.result.url : ''), statusTitle: String(s3.ok ? s3.result.title : `status failed: ${s3.code}`), statusUrl: String(s3.ok ? s3.result.url : '') });
    }

    // Mutating: a DOM change after observe makes the observation stale.
    {
      await call('open', { url: fixtures.url('mutating'), taskId });
      const ob = await call('observe');
      const before = ob.ok ? await call('stale', { observationId: ob.result.observationId }) : null;
      await sleep(900);
      const after = ob.ok ? await call('stale', { observationId: ob.result.observationId }) : null;
      const ok = ob.ok && before?.ok && before.result.stale === null && after?.ok && after.result.stale === 'dom-changed';
      const st = ok ? null : await call('status');
      step('mutating-stale', ok ? 'pass' : 'fail', ok ? 'OK' : !ob.ok ? 'OBSERVE_FAILED' : before?.result?.stale !== null ? `STALE_TOO_EARLY_${String(before?.result?.stale).toUpperCase()}` : `NOT_STALE_${String(after?.result?.stale).toUpperCase()}`, {},
        ok ? {} : { observedUrl: String(ob.result?.url ?? ''), statusUrl: String(st?.ok ? st.result.url : ''), staleBefore: String(before?.result?.stale), staleAfter: String(after?.result?.stale) });
    }

    // Frames: a live JPEG at most 640 wide, and a full-size PNG evidence frame handed over through the exchange folder.
    {
      await call('open', { url: fixtures.url('article-long'), taskId });
      const live = await call('snapshot', { purpose: 'live' });
      step('live-frame', live.ok && live.result.format === 'jpeg' && live.result.width <= 640 && live.result.bytes > 0 ? 'pass' : 'fail', live.ok ? 'OK' : `SNAPSHOT_FAILED_${String(live.code).toUpperCase()}`, { width: live.ok ? live.result.width : 0, bytes: live.ok ? live.result.bytes : 0, ms: live.ok ? live.result.snapshotMs ?? 0 : 0 });
      const ev = await call('snapshot', { purpose: 'evidence' });
      let found = false;
      if (ev.ok) { const p = join(await sup.exchangeDir(), String(ev.result.handle)); found = existsSync(p) && readFileSync(p).subarray(1, 4).toString() === 'PNG'; rmSync(p, { force: true }); }
      step('evidence-frame', ev.ok && found ? 'pass' : 'fail', !ev.ok ? `SNAPSHOT_FAILED_${String(ev.code).toUpperCase()}` : found ? 'OK' : 'HANDLE_MISSING', { bytes: ev.ok ? ev.result.bytes : 0 });
    }

    // v6.8.7.1 Gate 5: Interact steps in real WebKit (the launcher's approval is checked before the app; here the
    // supervisor is driven directly). Type and press on the GET search form; an excluded field is never typed into;
    // a look made stale by the page is refused.
    {
      const origin = new URL(fixtures.base).origin;
      await call('open', { url: fixtures.url('form-get'), taskId });
      const look = async () => (await call('observe')).result;
      const o1 = await look();
      const field = o1?.elements?.find(e => /^Search this site/.test(e.name));
      const typed = field ? await call('act', { observationId: o1.observationId, ref: field.ref, kind: 'type', value: 'lumen', telegraphMs: 300, expectedOrigin: origin, taskId }) : { ok: false, code: 'no-field' };
      const o2 = await look();
      const button = o2?.elements?.find(e => e.name === 'Search' && e.submit);
      const pressed = button ? await call('act', { observationId: o2.observationId, ref: button.ref, kind: 'press', telegraphMs: 0, expectedOrigin: origin, taskId }) : { ok: false, code: 'no-button' };
      await sleep(800);
      const after = await call('status');
      const ok = typed.ok && pressed.ok && after.ok && after.result.title === 'Fixture site search results' && /[?&]q=lumen/.test(after.result.url);
      step('act-type-and-press', ok ? 'pass' : 'fail', ok ? 'OK' : !typed.ok ? `TYPE_FAILED_${String(typed.code).toUpperCase()}` : !pressed.ok ? `PRESS_FAILED_${String(pressed.code).toUpperCase()}` : 'SEARCH_NOT_LOADED', { telegraphMs: typed.ok ? typed.result.telegraphMs ?? 0 : 0 },
        { typed: String(typed.ok ? 'ok' : typed.message ?? typed.code), pressed: String(pressed.ok ? 'ok' : pressed.message ?? pressed.code), titleAfter: String(after.ok ? after.result.title : ''), urlAfter: String(after.ok ? after.result.url : '') });
      await call('open', { url: fixtures.url('login'), taskId });
      const o3 = await look();
      const pw = o3?.elements?.find(e => /^Password/.test(e.name));
      const ex = pw ? await call('act', { observationId: o3.observationId, ref: pw.ref, kind: 'type', value: 'x', telegraphMs: 0, expectedOrigin: origin, taskId }) : { ok: false, code: 'no-field' };
      step('act-excluded-refused', !ex.ok && ex.code === 'excluded-field' ? 'pass' : 'fail', ex.ok ? 'EXCLUDED_TYPED' : ex.code === 'excluded-field' ? 'OK' : `WRONG_CODE_${String(ex.code).toUpperCase()}`, {}, { message: String(ex.message ?? '') });
      await call('open', { url: fixtures.url('mutating'), taskId });
      const o4 = await look();
      await sleep(900);
      const st = o4?.elements?.[0] ? await call('act', { observationId: o4.observationId, ref: o4.elements[0].ref, kind: 'press', telegraphMs: 0, expectedOrigin: origin, taskId }) : { ok: false, code: 'no-element' };
      step('act-stale-refused', !st.ok && st.code === 'stale-observation' ? 'pass' : 'fail', st.ok ? 'STALE_ACTED' : st.code === 'stale-observation' ? 'OK' : `WRONG_CODE_${String(st.code).toUpperCase()}`, {}, { message: String(st.message ?? '') });
    }

    // v6.8.7.1.3 (Ty, Q1 option A): a page that wraps a key and saves a CryptoKey makes WebKit ask for its WebCrypto
    // master key. LocAI Browser answers from memory (cryptoKeyRequests moves) and never from the login keychain. The twin
    // has no WebKit, so the step is NOT RUN there (it never counts as a pass).
    if (twin) step('webcrypto-in-memory-key', 'not-run', 'TWIN_NO_WEBKIT');
    else {
      // v6.8.7.2 Gate 0 (probe first): on macOS 27.2.1 the data-store hook (`_setDelegate:`) is gone, yet WebKit asked
      // for the key twice (Ty's ci/browse-b on 5ccacf9a). The step now says which route WebKit asked through and whether
      // a "LocAI Browser WebCrypto Master Key" item exists in the keychain before and after (existence only: `security`
      // without -g/-w never reads the secret). Pass: an in-memory route answered, the page stored its key, and no item.
      const keychainBefore = webCryptoKeychainItem();
      const before = await call('status');
      const o = await call('open', { url: fixtures.url('webcrypto'), taskId });
      let title = o.ok ? String(o.result.title ?? '') : '', polls = 0;
      const until = Date.now() + 5000;
      while (o.ok && !/^Fixture WebCrypto page (stored|failed) /.test(title) && Date.now() < until) {
        await sleep(100); polls++;
        const s = await call('status'); if (s.ok) title = String(s.result.title ?? '');
      }
      const after = await call('status');
      const keychainAfter = webCryptoKeychainItem();
      const r = (k) => Number(after.ok ? after.result[k] ?? 0 : 0) - Number(before.ok ? before.result[k] ?? 0 : 0);
      const hook = after.ok && after.result.cryptoKeyHook === true;
      const asked = r('cryptoKeyRequests'), viaStore = r('cryptoKeyRequestsStoreDelegate'), viaNavigation = r('cryptoKeyRequestsNavigation');
      const routeActive = asked >= 1;   // either in-memory route answered WebKit's request
      const stored = /^Fixture WebCrypto page stored key wrapped \d+$/.test(title);
      const ok = routeActive && stored && keychainAfter.state === 'absent';
      const code = ok ? 'OK' : !o.ok ? `OPEN_FAILED_${String(o.code).toUpperCase().replace(/\W+/g, '_')}`
        : keychainAfter.state === 'unknown' ? 'KEYCHAIN_CHECK_FAILED'
        : keychainAfter.state === 'present' && keychainBefore.state === 'present' ? 'KEYCHAIN_ITEM_FROM_EARLIER'
        : keychainAfter.state === 'present' ? 'KEYCHAIN_ITEM_CREATED'
        : !title || title === 'Fixture WebCrypto page' ? 'WEBCRYPTO_TITLE_NOT_SET' : /^Fixture WebCrypto page failed/.test(title) ? 'WEBCRYPTO_FAILED' : !stored ? 'WEBCRYPTO_NOT_STORED'
        : !hook ? 'WEBCRYPTO_HOOK_MISSING' : 'WEBCRYPTO_KEY_NOT_ASKED';
      const sel = (k) => after.ok && after.result[k] === true;
      step('webcrypto-in-memory-key', ok ? 'pass' : 'fail', code, {
        keyRequests: asked, keyRequestsStoreDelegate: viaStore, keyRequestsNavigation: viaNavigation, titlePolls: polls, hook,
        keychainItemBefore: keychainBefore.state === 'present', keychainItemAfter: keychainAfter.state === 'present',
        selStoreSetDelegate: sel('cryptoSelStoreSetDelegate'), selStoreDelegateGetter: sel('cryptoSelStoreDelegateGetter'),
        selStoreConfiguration: sel('cryptoSelStoreConfiguration'), selWebViewNavigationDelegate: sel('cryptoSelWebViewNavigationDelegate'),
      }, {
        title, storesAttached: String(after.ok ? after.result.cryptoKeyStoresAttached ?? '' : ''), storesMissingHook: String(after.ok ? after.result.cryptoKeyStoresMissingHook ?? '' : ''),
        keychainBefore: keychainBefore.state, keychainAfter: keychainAfter.state, keychainCheckError: keychainAfter.error ?? '',
        ...(code === 'KEYCHAIN_ITEM_FROM_EARLIER' ? { advice: 'An item from an earlier build is still in the login keychain: delete "LocAI Browser WebCrypto Master Key" in Keychain Access and run again.' } : {}),
      });
    }

    // Back.
    { const b = await call('back'); step('back', b.ok ? 'pass' : 'fail', b.ok ? 'OK' : `BACK_FAILED_${String(b.code).toUpperCase()}`); }

    // Close.
    { const c = await call('close'); const s4 = await call('status'); step('close', c.ok && s4.ok && s4.result.open === false ? 'pass' : 'fail', c.ok ? 'OK' : 'CLOSE_FAILED'); }
  } finally {
    await sup.shutdown().catch(() => {});
    await fixtures.close();
  }
  return { steps, ok: steps.every(passed) };
}

if (/browser-sim\.mjs$/.test(process.argv[1] ?? '')) {
  const twin = process.argv.includes('--twin');
  const out = await runBrowserSim({ twin, log: (l) => { if (!process.argv.includes('--json')) console.log(l); } });
  if (process.argv.includes('--json')) console.log(JSON.stringify(out, null, 1));
  if (out.notRun) { console.log('NOT RUN — LocAI Browser runs only on macOS (use --twin for the Linux twin).'); process.exit(1); }
  const fails = out.steps.filter(s => !passed(s));
  const notRun = out.steps.filter(s => s.status === 'not-run');
  console.log(`${fails.length ? 'FAIL' : 'PASS'} — LocAI Browser ${twin ? 'twin' : 'app'}: ${out.steps.filter(s => s.status === 'pass').length}/${out.steps.length} steps passed${notRun.length ? `, ${notRun.length} NOT RUN (${notRun.map(s => `${s.id}=${s.code}`).join(', ')})` : ''}${fails.length ? `; failing: ${fails.map(s => `${s.id}=${s.code}`).join(', ')}` : ''}`);
  process.exit(fails.length ? 1 : 0);
}
