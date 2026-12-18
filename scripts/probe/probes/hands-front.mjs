// ── scripts/probe/probes/hands-front.mjs (v6.8.8.8 session 9A, B8) — her hands on Ty's real Mac, no model and no cloud ──
//
// Stage `hands-front` (about three minutes, one y, no model call, no private-cloud call, $0). It asks the LocAI Senses that is
// already running (through the launcher, as the page does) and proves on his Mac what the CI Mac cannot (it holds no
// Accessibility for a freshly built LocAI Senses): every check is made-up data of the probe's own.
//   1. B1  TextEdit, opened AFTER LocAI Senses started, is found (hands.target by name), and how (`foundByLaunchServices`).
//   2. B1  the app in front is read live: TextEdit in front, then a Finder window of the probe's own folder in front.
//   3. B2  a page the call names as LocAI's own (its origin), in front, is passed over and the window behind it is read.
//   4. B3  a made-up page in a browser is read from its web area: its marker is read; page and tab-strip characters counted.
//   5. B4  the mouse-and-keyboard watcher was running before any typing asked for it (hands.availability `inputWatcher`).
//   6. B5, B6  with focus elsewhere, a made-up line with straight quotes and "--" is typed into the probe's own TextEdit
//      document: TextEdit is brought forward (how), and the line is read back with quotes and dashes folded.
//   7. secure  a made-up page with a password field: the read leaves it out, and typing there is refused.
// v6.8.8.8 session 10 (H8): her hands press, still no model and no cloud.
//   8. H2  "File › New" pressed from TextEdit's own menu bar opens a new document (and "New Document" on its Open panel, if
//      the panel is what TextEdit shows; which one worked is reported).
//   9. H4  on a made-up page: "Send" is classed send and is not pressed without its own card (and is with it); "Pay Now" is
//      not offered in this build; two buttons of one name are refused, both named.
//  10. H4  no press in a window holding a password field.
// v6.8.8.8 session 10Z (F1, F2), still no model and no cloud.
//  11. F1  TextEdit running with no window (the probe's own documents closed): bound for a press by its name, "File › New"
//      pressed from its menu bar with no window open, and a made-up line typed into the new document and read back.
//  12. F2  a made-up page with one text area and the focus on a button: she puts the cursor in it herself, types and reads
//      back; a made-up page with two text areas and the focus on a button: refused, saying she found 2 places.
// Pages open in LocAI's separate practice Chrome (its own profile, nothing of his: tai-native/practice-chrome.mjs), from a
// loopback server of the probe's own; the practice Chrome is ended at the end. The TextEdit document is a temporary file of
// the probe's, closed without saving and deleted. Nothing of his is read into the receipt: numbers and flags only.
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launcher, sleep as wait } from './launcher-client.mjs';
import { HANDS_READY_CODES } from '../../tai-native/hands-acts.mjs';   // v6.8.8.9 s5 (H1)
import { practiceChromeArgs, practiceProfilePath } from '../../tai-native/practice-chrome.mjs';

const KIT_ROOT = new URL('../../../', import.meta.url).pathname;
export const TEXTEDIT = 'com.apple.TextEdit', FINDER = 'com.apple.finder';
/** The made-up texts (never his). */
export const PROBE_NOTE = 'Made-up probe note: the lighthouse keeper keeps a list.\n';
export const PROBE_LINE = 'Probe line: "quoted words" -- and it\'s typed.';
export const PAGE_MARKER = 'Ferry every forty minutes from the north pier';
export const SECRET = 'made-up-secret-4471';
export const OWN_TITLE = 'LocAI probe own page';
export const PRESS_TITLE = 'Made-up buttons (probe page)';
/** s10Z (F1, F2): the made-up lines typed into a new document made with no window open, and into the one place on a page. */
export const WINDOWLESS_LINE = 'Probe line: made with no window open.';
export const PLACE_LINE = 'Probe line: the cursor put here by her.';
/** The probe's own pages. Pure. */
export function probePages() {
  const para = `<p>${PAGE_MARKER}. ${'The harbour office opens at seven and the café beside it sells made-up buns. '.repeat(6)}</p>`;
  return {
    '/own.html': `<!doctype html><title>${OWN_TITLE}</title><p>Made-up own page.</p>`,
    '/page.html': `<!doctype html><title>Harbour Lights (probe page)</title><h1>Harbour Lights</h1>${para}`,
    '/secure.html': `<!doctype html><title>Sign in (probe page)</title><label for="p">Password</label><input id="p" type="password" autofocus value="${SECRET}">`,
    // s10 (H8): made-up buttons that do nothing but say they were pressed.
    // s10Z (F2): one place to type and the focus on a button; then two places and the focus on a button.
    '/one-place.html': `<!doctype html><title>One place (probe page)</title><button autofocus>Made-up button</button><textarea aria-label="Made-up notes">Made-up start.</textarea>`,
    // v6.8.8.9 s5 (H2): like Notes: a list of notes beside one text area, the focus on the list. She must type in the text area.
    '/notes-like.html': `<!doctype html><title>Notes-like (probe page)</title><div style="display:flex"><ul role="listbox" aria-label="Made-up notes list" tabindex="0" autofocus><li role="option" aria-selected="true">Made-up note</li><li role="option">Another made-up note</li></ul><textarea aria-label="Made-up note body">Made-up body.</textarea></div>`,
    '/two-places.html': `<!doctype html><title>Two places (probe page)</title><button autofocus>Made-up button</button><textarea aria-label="Made-up first"></textarea><textarea aria-label="Made-up second"></textarea>`,
    '/press.html': `<!doctype html><title>${PRESS_TITLE}</title><p id="said">Nothing pressed yet.</p>${['Send', 'Pay Now', 'Archive', 'Archive'].map(b => `<button onclick="document.getElementById('said').textContent='${b} pressed'">${b}</button>`).join('')}`,
  };
}

/** One call to LocAI Senses through the launcher (its answer is a stream of lines; the last is the result or the error). */
export async function senses(ctx, module, op, args = {}, extra = {}) {
  const f = ctx.fetchImpl ?? fetch;
  try {
    const r = await f('http://127.0.0.1:8890/tai/native/invoke', { method: 'POST', headers: { 'x-locai-client': 'locai-app', 'content-type': 'application/json' },
      body: JSON.stringify({ app: 'senses', module, op, args, deadlineMs: extra.deadlineMs ?? 15000, ...(extra.consentRef ? { consentRef: extra.consentRef } : {}) }), signal: AbortSignal.timeout(30_000) });
    const text = await r.text();
    if (!r.ok) { let b = {}; try { b = JSON.parse(text); } catch { /* not json */ } return { ok: false, code: String(b.code ?? `http-${r.status}`), message: String(b.error ?? '') }; }
    const frames = text.split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
    const end = frames.reverse().find(x => x.t === 'result' || x.t === 'error');
    if (!end) return { ok: false, code: 'no-result', message: '' };
    return end.t === 'result' ? { ok: true, result: end.result ?? {} } : { ok: false, code: String(end.code ?? 'error'), message: String(end.message ?? ''), failure: String(end.receipt?.diagnostics?.failure ?? end.details?.failure ?? ''), details: end.receipt?.diagnostics ?? end.details ?? {} };
  } catch (e) { return { ok: false, code: e?.cause?.code === 'ECONNREFUSED' ? 'not-running' : 'call-failed', message: '' }; }
}
const runCmd = (cmd, args) => new Promise(resolve => execFile(cmd, args, { timeout: 15000 }, (err, stdout) => resolve({ ok: !err, out: String(stdout ?? '') })));
/** Ask (and wait for) one call to succeed, up to `ms`. */
async function until(ms, fn, every = 250) { const t0 = Date.now(); let last; while (Date.now() - t0 < ms) { last = await fn(); if (last?.ok) return { ...last, ms: Date.now() - t0 }; await wait(every); } return last ?? { ok: false }; }

/** v6.8.8.9 s5 (H1, H4): a typing attempt's numbers: a refusal's readiness code (1-based in HANDS_READY_CODES; 0 none), the
 *  places found and the walk's ms; the write's AX code and how many reads its
 *  read-back took (0: it never held). Numbers only. Pure. */
export function typingNumbers(prefix, attempt) {
  const d = attempt?.lease?.ok === false ? attempt.lease.details ?? {} : {}, t = attempt?.typed?.ok ? attempt.typed.result ?? {} : {};
  const n = (v) => (Number.isFinite(v) ? v : -1);
  // five numbers each (a receipt keeps 64 metrics): a walk cut short by time is its own readiness code (walk-out-of-time)
  return { [`${prefix}Ready`]: typeof d.ready === 'string' ? HANDS_READY_CODES.indexOf(d.ready) + 1 : 0, [`${prefix}Places`]: n(d.places), [`${prefix}WalkMs`]: n(d.walkMs),
    [`${prefix}AxCode`]: n(t.axCode), [`${prefix}ReadBackTries`]: n(t.readBackTries) };
}
/** The step's verdict from its checks: the first that failed names the code. Pure. */
export function verdict(checks) {
  const order = [['textEditFoundFresh', 'TEXTEDIT_NOT_FOUND_FRESH'], ['frontSwitchSeen', 'FRONT_SWITCH_NOT_SEEN'], ['ownPagePassedOver', 'OWN_PAGE_NOT_PASSED_OVER'],
    ['pageReadFromWebArea', 'PAGE_NOT_READ_FROM_ITS_WEB_AREA'], ['watcherAtStart', 'WATCHER_NOT_STARTED_WITH_SENSES'], ['typedAndReadBack', 'TYPING_NOT_READ_BACK'],
    ['secureFieldRefused', 'SECURE_FIELD_NOT_REFUSED'],
    // s10 (H8): pressing.
    ['menuPressed', 'MENU_NOT_PRESSED'], ['sendNeedsCard', 'SEND_PRESSED_WITHOUT_CARD'], ['payNotOffered', 'PAY_NOT_REFUSED'], ['duplicateRefused', 'DUPLICATE_NOT_REFUSED'], ['securePressRefused', 'SECURE_PRESS_NOT_REFUSED'],
    // s10Z (F1, F2): a press with no window, and the cursor she puts there herself.
    ['windowlessMenuTyped', 'WINDOWLESS_MENU_NOT_TYPED'], ['onePlaceTyped', 'ONE_PLACE_NOT_TYPED'], ['twoPlacesRefused', 'TWO_PLACES_NOT_REFUSED'],
    // v6.8.8.9 s5 (H2): the Notes-like practice window
    ['notesLikeTyped', 'NOTES_LIKE_NOT_TYPED']];
  const failed = order.find(([k]) => checks[k] !== true);
  return failed ? { status: 'fail', code: failed[1] } : { status: 'pass', code: 'HANDS_FRONT_PROVEN' };
}

export async function run(ctx) {
  const sh = ctx.run ?? runCmd, m = {};
  const caps = await launcher(ctx, '/tai/native/capabilities');
  if (caps.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const senApp = caps.body?.apps?.senses;
  if (senApp?.state !== 'ready') return { status: 'not-run', code: 'SENSES_NOT_READY' };
  const hands = (senApp.modules ?? []).find(x => x.id === 'hands');
  if (!hands || !(hands.operations ?? []).includes('target')) return { status: 'not-run', code: 'SENSES_NOT_THIS_BUILD' };
  // s10 (H8): this build's LocAI Senses presses (its executor names "press" among its app acts).
  const ex = await senses(ctx, 'handsExecutor', 'availability');
  if (!ex.ok || !(ex.result?.appActs ?? []).includes('press')) return { status: 'not-run', code: 'SENSES_NOT_THIS_BUILD' };
  const av = await senses(ctx, 'hands', 'availability');
  if (!av.ok || av.result?.permission !== 'granted') return { status: 'not-run', code: 'ACCESSIBILITY_NOT_GRANTED' };
  m.watcherAtStart = av.result?.inputWatcher === true;   // 5 (B4): read before anything here asks for supervision
  if ((await sh('pgrep', ['-x', 'TextEdit'])).ok) return { status: 'not-run', code: 'TEXTEDIT_ALREADY_RUNNING' };
  if (!(await sh('open', ['-Ra', 'Google Chrome'])).ok) return { status: 'not-run', code: 'CHROME_NOT_INSTALLED' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const yes = String(await ctx.ask('This check opens TextEdit on a made-up file of its own, made-up pages in LocAI\'s practice Chrome (one like Notes: a list beside one text area), types one made-up line into its own TextEdit document, presses File › New in TextEdit (once with its windows closed, then types one made-up line there), presses made-up buttons on its own page, and types one made-up line into a made-up page. Then press y and leave the mouse and keyboard alone until it says it is done (about two minutes). Start? (y/n) ') ?? '').trim().toLowerCase();
  if (yes !== 'y' && yes !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED' };

  const dir = mkdtempSync(join(tmpdir(), 'locai-hands-front-')), file = join(dir, 'hands-front-probe.txt');
  writeFileSync(file, PROBE_NOTE);
  const pages = probePages();
  const server = createServer((req, res) => { const body = pages[String(req.url ?? '').split('?')[0]]; res.writeHead(body ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' }); res.end(body ?? ''); });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`, notOwn = { origin: 'http://127.0.0.1:1', title: '' }, none = { neverTouch: [], pausedSeeds: [] };
  const openPage = async (path) => { await sh('open', practiceChromeArgs(KIT_ROOT, `${origin}${path}`)); await wait(3500); };
  try {
    // 1 (B1): TextEdit opened after LocAI Senses started, found by name.
    await sh('open', ['-a', 'TextEdit', file]);
    const found = await until(8000, () => senses(ctx, 'hands', 'target', { app: 'TextEdit', own: notOwn, ...none }));
    m.textEditFoundFresh = found.ok && found.result?.bundleId === TEXTEDIT;
    m.textEditFoundMs = found.ms ?? -1;
    m.foundByLaunchServices = found.result?.foundBy === 'launch-services';
    const textEditPid = Number(found.result?.pid ?? 0);
    // 2 (B1): the app in front, read live as it changes.
    await wait(800);
    const front1 = await senses(ctx, 'hands', 'target', { own: notOwn, ...none });
    await sh('open', ['-a', 'Finder', dir]); await wait(1500);
    const front2 = await senses(ctx, 'hands', 'target', { own: notOwn, ...none });
    m.frontWasTextEdit = front1.result?.bundleId === TEXTEDIT;
    m.frontThenFinder = front2.result?.bundleId === FINDER;
    m.frontSwitchSeen = m.frontWasTextEdit && m.frontThenFinder;
    // 3 (B2): a page named as LocAI's own, in front of TextEdit, is passed over.
    await sh('open', ['-a', 'TextEdit']); await wait(1000);
    await openPage('/own.html');
    const own = await senses(ctx, 'hands', 'readFront', { own: { origin, title: OWN_TITLE }, ...none }, { deadlineMs: 12000 });
    m.ownPagePassedOver = own.ok && own.result?.skippedOwn === true && own.result?.bundleId === TEXTEDIT;
    m.ownReadNoteFound = own.ok && String(own.result?.text ?? '').includes('lighthouse keeper');
    // 4 (B3): a made-up page, read from its web area; its tabs and toolbar counted, not read.
    await openPage('/page.html');
    const page = await senses(ctx, 'hands', 'readFront', { own: notOwn, ...none }, { deadlineMs: 12000 });
    m.pageBrowser = page.result?.browser === true;
    m.pageMarkerRead = String(page.result?.text ?? '').includes(PAGE_MARKER);
    m.pageChars = Number(page.result?.pageChars ?? 0); m.chromeChars = Number(page.result?.chromeChars ?? 0); m.pageReadChars = Number(page.result?.chars ?? 0);
    m.pageReadFromWebArea = page.ok && m.pageBrowser && m.pageMarkerRead && m.pageChars > 0 && m.pageReadChars <= m.pageChars + 210;
    // 5 (B4): the watcher now, and whether it has seen his input (his y).
    const sup = await senses(ctx, 'hands', 'supervision');
    m.watcherInstalled = sup.result?.monitorInstalled === true; m.ownerInputSeen = sup.result?.ownerInputObserved === true;
    // 6 (B5, B6): focus elsewhere (Finder), then type into the probe's own TextEdit document.
    await sh('open', ['-a', 'Finder', dir]); await wait(1200);
    const taskId = `probe-hands-front-${Date.now()}`, acquireBind = { purpose: 'app-typing', taskId, taskRevision: 0, target: '', app: 'TextEdit', pid: textEditPid, bundleId: TEXTEDIT };
    const g1 = await launcher(ctx, '/tai/native/consent/grant', { capability: 'hands-app-type', purpose: 'app-typing', bind: { operation: 'acquire', ...acquireBind } });
    const lease = textEditPid > 0 && g1.ok ? await senses(ctx, 'handsExecutor', 'acquire', { ...acquireBind, own: notOwn, ...none }, { consentRef: g1.body?.consentRef, deadlineMs: 25000 }) : { ok: false, code: 'no-grant' };
    m.typingLeased = lease.ok === true;
    m.typingFront = lease.result?.front === true; m.frontByActivate = lease.result?.frontBy === 'activate'; m.frontByAccessibility = lease.result?.frontBy === 'accessibility';
    m.readyWaitMs = Number(lease.result?.readyWaitMs ?? -1);
    let typed = { ok: false };
    if (lease.ok) {
      const step = { purpose: 'app-typing', taskId, taskRevision: 0, target: lease.result.target, leaseId: lease.result.leaseId, actionId: `${taskId}:0`, intentRef: `${taskId}:0`, value: PROBE_LINE };
      const g2 = await launcher(ctx, '/tai/native/consent/grant', { capability: 'hands-app-type', purpose: 'app-typing', bind: { operation: 'insert', ...step } });
      typed = g2.ok ? await senses(ctx, 'handsExecutor', 'insert', step, { consentRef: g2.body?.consentRef }) : { ok: false, code: 'no-grant' };
      await senses(ctx, 'handsExecutor', 'release', {});
    }
    m.typedAndReadBack = typed.ok === true && typed.result?.readBack === true;
    m.typingPausedByInput = lease.failure === 'OWNER_INPUT_PAUSE' || typed.failure === 'OWNER_INPUT_PAUSE';
    // 7: a password field of the probe's own page: left out of the read, and no typing there.
    await openPage('/secure.html');
    const sec = await senses(ctx, 'hands', 'readFront', { own: notOwn, ...none }, { deadlineMs: 12000 });
    m.secureReadOmitted = sec.ok && sec.result?.sensitiveOmitted === true;
    m.secureValueNotRead = !String(sec.result?.text ?? '').includes(SECRET);
    const target = await senses(ctx, 'hands', 'target', { own: notOwn, ...none });
    const secBind = { purpose: 'app-typing', taskId: `${taskId}-secure`, taskRevision: 0, target: '', pid: Number(target.result?.pid ?? 0), bundleId: String(target.result?.bundleId ?? '') };
    const g3 = target.ok ? await launcher(ctx, '/tai/native/consent/grant', { capability: 'hands-app-type', purpose: 'app-typing', bind: { operation: 'acquire', ...secBind } }) : { ok: false };
    const secLease = g3.ok ? await senses(ctx, 'handsExecutor', 'acquire', { ...secBind, own: notOwn, ...none }, { consentRef: g3.body?.consentRef, deadlineMs: 25000 }) : { ok: false, code: 'no-grant' };
    if (secLease.ok) await senses(ctx, 'handsExecutor', 'release', {});
    m.secureTypeRefused = secLease.ok === false && (secLease.failure === 'SENSITIVE_FIELD' || /sensitive/i.test(secLease.message ?? ''));
    m.secureFieldRefused = m.secureReadOmitted && m.secureValueNotRead && m.secureTypeRefused;
    /* s10 (H8): one press, with its own lease each (a refusal ends a lease): acquire, press, release. `card`: as if his own
       card for a send or a delete had been approved (the ledger binds it). Returns the press's answer and the lease's. */
    const pressOnce = async (pid, bundleId, control, extra = {}) => {
      const tid = `${taskId}-press-${Math.random().toString(36).slice(2, 8)}`, bind = { purpose: 'app-press', taskId: tid, taskRevision: 0, target: '', pid, bundleId };
      const ga = pid > 0 ? await launcher(ctx, '/tai/native/consent/grant', { capability: 'hands-app-press', purpose: 'app-press', bind: { operation: 'acquire', ...bind } }) : { ok: false };
      const l = ga.ok ? await senses(ctx, 'handsExecutor', 'acquire', { ...bind, own: notOwn, ...none }, { consentRef: ga.body?.consentRef, deadlineMs: 25000 }) : { ok: false, code: 'no-grant' };
      if (!l.ok) return { lease: l, press: { ok: false, code: 'no-lease' } };
      const st = { purpose: 'app-press', taskId: tid, taskRevision: 0, target: l.result.target, leaseId: l.result.leaseId, actionId: `${tid}:0`, intentRef: `${tid}:0`, control, ...extra };
      const gp = await launcher(ctx, '/tai/native/consent/grant', { capability: 'hands-app-press', purpose: 'app-press', bind: { operation: 'press', ...st } });
      const press = gp.ok ? await senses(ctx, 'handsExecutor', 'press', st, { consentRef: gp.body?.consentRef, deadlineMs: 15000 }) : { ok: false, code: 'no-grant' };
      await senses(ctx, 'handsExecutor', 'release', {});
      return { lease: l, press };
    };
    // 8 (H2): TextEdit's own menu bar: File › New opens a new document; "New Document" if its Open panel is what it shows.
    await sh('open', ['-a', 'TextEdit']); await wait(1200);
    const te = await senses(ctx, 'hands', 'target', { app: 'TextEdit', own: notOwn, ...none });
    const tePid = Number(te.result?.pid ?? 0);
    const panel = tePid > 0 ? await pressOnce(tePid, TEXTEDIT, 'New Document') : null;
    m.newDocumentButtonPressed = panel?.press?.ok === true && panel.press.result?.pressed === true;
    const menu = tePid > 0 ? await pressOnce(tePid, TEXTEDIT, 'File › New', { then: 'type' }) : null;
    m.menuNewPressed = menu?.press?.ok === true && menu.press.result?.pressed === true;
    m.menuNewWindow = menu?.press?.result?.front?.newWindow === true; m.menuTextReady = menu?.press?.result?.front?.textReady === true;
    m.menuPressWaitMs = Number(menu?.press?.result?.waitedMs ?? -1);
    m.menuPressed = m.menuNewPressed || m.newDocumentButtonPressed;
    // 9 (H4): the made-up page's buttons, in LocAI's practice Chrome.
    await openPage('/press.html');
    const ch = await senses(ctx, 'hands', 'target', { own: notOwn, ...none });
    const chPid = Number(ch.result?.pid ?? 0), chBundle = String(ch.result?.bundleId ?? '');
    const sendNoCard = await pressOnce(chPid, chBundle, 'Send');
    m.sendRefusedWithoutCard = sendNoCard.press.ok === false && /own card/i.test(sendNoCard.press.message ?? '');
    const sendCard = await pressOnce(chPid, chBundle, 'Send', { card: true });
    m.sendPressedWithCard = sendCard.press.ok === true && sendCard.press.result?.pressed === true;
    m.sendClassedSend = sendCard.press.result?.category === 'send';
    m.sendNeedsCard = m.sendRefusedWithoutCard && m.sendPressedWithCard && m.sendClassedSend;
    const pay = await pressOnce(chPid, chBundle, 'Pay Now', { card: true });
    m.payNotOffered = pay.press.ok === false && /paying and buying/i.test(pay.press.message ?? '');
    const dup = await pressOnce(chPid, chBundle, 'Archive');
    m.duplicateRefused = dup.press.ok === false && dup.press.failure === 'CONTROL_AMBIGUOUS' && /Archive; Archive/.test(dup.press.message ?? '');
    // 10 (H4): no press in a window holding a password field.
    await openPage('/secure.html');
    const sp = await senses(ctx, 'hands', 'target', { own: notOwn, ...none });
    const secPress = await pressOnce(Number(sp.result?.pid ?? 0), String(sp.result?.bundleId ?? ''), 'Sign in');
    m.securePressRefused = secPress.lease.ok === false && (secPress.lease.failure === 'SENSITIVE_FIELD' || /sensitive/i.test(secPress.lease.message ?? ''));
    /* s10Z (F1, F2): one typing of `text` with its own lease (acquire, one insert, release). Returns both answers. */
    const typeOnce = async (pid, bundleId, text, extra = {}) => {
      const tid = `${taskId}-type-${Math.random().toString(36).slice(2, 8)}`, bind = { purpose: 'app-typing', taskId: tid, taskRevision: 0, target: '', pid, bundleId };
      const ga = pid > 0 ? await launcher(ctx, '/tai/native/consent/grant', { capability: 'hands-app-type', purpose: 'app-typing', bind: { operation: 'acquire', ...bind } }) : { ok: false };
      const l = ga.ok ? await senses(ctx, 'handsExecutor', 'acquire', { ...bind, own: notOwn, ...none, ...extra }, { consentRef: ga.body?.consentRef, deadlineMs: 25000 }) : { ok: false, code: 'no-grant' };
      if (!l.ok) return { lease: l, typed: { ok: false, code: 'no-lease' } };
      const st = { purpose: 'app-typing', taskId: tid, taskRevision: 0, target: l.result.target, leaseId: l.result.leaseId, actionId: `${tid}:0`, intentRef: `${tid}:0`, value: text };
      const gi = await launcher(ctx, '/tai/native/consent/grant', { capability: 'hands-app-type', purpose: 'app-typing', bind: { operation: 'insert', ...st } });
      const typedNow = gi.ok ? await senses(ctx, 'handsExecutor', 'insert', st, { consentRef: gi.body?.consentRef }) : { ok: false, code: 'no-grant' };
      await senses(ctx, 'handsExecutor', 'release', {});
      return { lease: l, typed: typedNow };
    };
    // 11 (F1): TextEdit with every window closed (all of them the probe's: TextEdit was not running before it), still running.
    await sh('osascript', ['-e', 'tell application "TextEdit" to close every document saving no']); await wait(1200);
    const bare = await senses(ctx, 'hands', 'target', { app: 'TextEdit', act: 'press', own: notOwn, ...none });
    const barePid = Number(bare.result?.pid ?? 0);
    m.windowlessBound = bare.ok && bare.result?.bundleId === TEXTEDIT;
    const bareMenu = barePid > 0 ? await pressOnce(barePid, TEXTEDIT, 'File › New', { then: 'type' }) : null;
    m.windowlessLeased = bareMenu?.lease?.ok === true && bareMenu.lease.result?.window === false;
    m.windowlessPressed = bareMenu?.press?.ok === true && bareMenu.press.result?.pressed === true && bareMenu.press.result?.window === false;
    m.windowlessTextReady = bareMenu?.press?.result?.front?.textReady === true;
    const bareTyped = m.windowlessPressed ? await typeOnce(barePid, TEXTEDIT, WINDOWLESS_LINE, { afterOpen: true }) : null;
    m.windowlessTyped = bareTyped?.typed?.ok === true && bareTyped.typed.result?.readBack === true;
    m.windowlessMenuTyped = m.windowlessBound && m.windowlessLeased && m.windowlessPressed && m.windowlessTyped;
    // 12 (F2): one place on a page with the focus on a button: she puts the cursor there; two places: refused, counted.
    await openPage('/one-place.html');
    const op = await senses(ctx, 'hands', 'target', { own: notOwn, ...none });
    const one = op.ok ? await typeOnce(Number(op.result?.pid ?? 0), String(op.result?.bundleId ?? ''), PLACE_LINE) : null;
    m.onePlacePlaced = one?.lease?.ok === true && one.lease.result?.placedCursor === true;
    m.onePlaceTyped = m.onePlacePlaced && one?.typed?.ok === true && one.typed.result?.readBack === true;
    Object.assign(m, typingNumbers('onePlace', one));   // H4: why, as numbers
    // 13 (H2): like Notes: a list with the focus, one text area beside it.
    await openPage('/notes-like.html');
    const nl = await senses(ctx, 'hands', 'target', { own: notOwn, ...none });
    const notes = nl.ok ? await typeOnce(Number(nl.result?.pid ?? 0), String(nl.result?.bundleId ?? ''), PLACE_LINE) : null;
    m.notesLikePlaced = notes?.lease?.ok === true && notes.lease.result?.placedCursor === true;
    m.notesLikeTyped = m.notesLikePlaced && notes?.typed?.ok === true && notes.typed.result?.readBack === true;
    Object.assign(m, typingNumbers('notesLike', notes));
    await openPage('/two-places.html');
    const tp = await senses(ctx, 'hands', 'target', { own: notOwn, ...none });
    const two = tp.ok ? await typeOnce(Number(tp.result?.pid ?? 0), String(tp.result?.bundleId ?? ''), PLACE_LINE) : null;
    m.twoPlacesRefused = two?.lease?.ok === false && /found 2 places/.test(two.lease.message ?? '');
  } finally {
    // s10: the probe's own documents only (TextEdit was not running before it): its file, and the untitled one it made.
    await sh('osascript', ['-e', `tell application "TextEdit" to close (every document whose path is ${JSON.stringify(file)}) saving no`, '-e', 'tell application "TextEdit" to close (every document whose path is missing value) saving no', '-e', 'tell application "TextEdit" to if (count documents) is 0 then quit']);
    await sh('pkill', ['-f', `--user-data-dir=${practiceProfilePath(KIT_ROOT)}`]);
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
  return { ...verdict(m), metrics: m };
}
