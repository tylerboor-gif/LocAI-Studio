// v6.9 session 5 — drives Face ID for a booking's step in TIA's iPhone app: ./rig.mjs (the real TIA Link and Remote access), the app at
// http://localhost (a passkey needs a name; scripts/remote/link-passkey.mjs siteOf allows that one), Chromium at iPhone size with touch, a
// virtual authenticator over DevTools standing in for Face ID, and a stand-in booking desk whose records have the real shape
// (scripts/tai-standing/booking.mjs askStep). One page. Prints what it saw as one line of JSON; run by
// tests/mounted-ui/v69-s5-pocket-face-id.tsx. {"notRun": "..."} when there is no browser (that is not a pass).
// With POCKET_SHOTS=<folder> (a builder's look check only) it saves pictures there at twice the size; the test never sets it.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CALM, accept, browser, enterCode, errors, exe, newPage, pause } from './browser.mjs';
import { frame, lookAt } from './helpers.mjs';

const say = o => { console.log(JSON.stringify(o)); };
if (!exe) { say({ notRun: 'no Playwright and no Chrome, Chromium or Edge found here (set CHROME_PATH to one)' }); process.exit(0); }

/* ── the stand-in desk ── */
function makeDesk() {
  const all = new Map(), subs = new Set(), calls = { yes: [], stop: [] };
  const tell = b => { for (const f of subs) f(b); };
  const save = b => { all.set(b.id, b); tell(b); return b; };
  const terms = (total) => ({ lot: 'Central Garage', in: 'Friday 8:00 AM', out: 'Monday 6:00 PM', vehicle: 'MADE-123', price: '$24.00 a day', fees: '$3.50', total, cancelling: 'Free until Thursday 6:00 PM' });
  const step = (id, n, button, total) => ({ id, state: 'asking', siteName: 'Made-up Parking', goal: 'a lot from Friday to Monday', terms: terms(total), digest: `digest-${id}-${n}`, control: { role: 'button', name: button, context: 'Central Garage' },
    page: `https://parking.example/reserve/${id}?step=${n}`, fills: [], trail: [], askedAt: Date.now() });
  return { all, calls, save, step, next: new Map(),
    get: id => all.get(id) ?? null,
    list: () => [...all.values()],   // v6.9 s7: the link reads what waits for a detail
    onChange: f => { subs.add(f); return () => subs.delete(f); },
    isOpen: () => true, underWay: () => false,
    stop: async ({ id }) => { calls.stop.push(id); const b = all.get(id); if (!b) return { ok: false }; return { ok: true, booking: save({ ...b, state: 'stopped' }) }; },
    async yes(args, { still } = {}) {
      const b = all.get(args.id), ok = still?.() === true; calls.yes.push({ id: args.id, digest: args.digest, still: ok });
      await pause(500);   // the page takes a moment: the sheet says it has his yes meanwhile
      if (!b || b.digest !== args.digest || !ok) return { ok: false, booking: b };
      const trail = [...b.trail, { action: 'press', label: b.control.name }], then = this.next.get(b.id);
      this.next.delete(b.id);
      return { ok: true, booking: save(then ? { ...then, trail, approvedDigest: b.digest } : { ...b, trail, state: 'reserved', confirmation: 'MADE-7Q2', approvedDigest: b.digest }) };
    } };
}

const out = {}, looks = {};
const VIEWS = [['440x956', 440, 956], ['375x667', 375, 667]], SCHEMES = [['night', 'dark'], ['day', 'light']];
async function step(name, fn) { const t = Date.now(); try { out[name] = await fn(); } catch (e) { out[name] = { error: String(e?.message ?? e).slice(0, 700) }; } if (process.env.POCKET_TIMES) console.error(name, Date.now() - t); }

/** Every button of this screen (or of `root`): brought into view, then whole, on top, tall enough, and its words not cut. */
function buttons(root) {
  // A toast of the step before (5.2 s, main.tsx) lies over the bottom for a moment; it is not what is measured, and nothing waits for it.
  const toast = document.querySelector('.toast'); if (toast) toast.style.visibility = 'hidden';
  const res = { seen: [], cut: [], covered: [], short: [], clipped: [] };
  const scrolls = [...document.querySelectorAll('.view .sheet,.view .scroll')].map(e => [e, e.scrollTop]);
  for (const e of document.querySelectorAll(`${root} button, ${root} [role=switch]`)) {
    if (e.closest('[inert],[aria-hidden=true]') || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
    e.scrollIntoView({ block: 'nearest' });
    const r = e.getBoundingClientRect(), what = `"${window.__t.name(e).slice(0, 40)}" ${Math.round(r.width)}x${Math.round(r.height * 10) / 10}`;
    res.seen.push(window.__t.name(e).slice(0, 40));
    let cut = r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflowY === 'visible' && s.overflowX === 'visible') continue; const q = p.getBoundingClientRect(); if (r.top < q.top - 0.5 || r.bottom > q.bottom + 0.5 || r.left < q.left - 0.5 || r.right > q.right + 0.5) cut = true; }
    if (cut) res.cut.push(what);
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!e.disabled && !(hit && (e === hit || e.contains(hit)))) res.covered.push(`${what} by ${hit?.tagName}.${hit?.className} "${(hit?.textContent ?? "").slice(0, 60)}"`);
    if (r.height < 43.95) res.short.push(what);
    if (e.scrollWidth > e.clientWidth + 1 && !e.matches('.hold')) res.clipped.push(what);
  }
  for (const [e, top] of scrolls) e.scrollTop = top;
  return res;
}
async function look(p, name, root = '.view') {
  for (const [size, w, h] of VIEWS) for (const [sky, scheme] of SCHEMES) for (const big of [false, true]) {
    await p.view(w, h, scheme);
    await p.until(`the ${sky} sky at ${size}`, (s, width) => document.documentElement.dataset.sky === s && innerWidth === width, [sky, w]);
    await p.eval(px => { document.documentElement.style.fontSize = px; }, big ? '24px' : ''); await frame(p); await pause(30); await frame(p);
    const m = await p.eval(lookAt), b = await p.eval(buttons, root);
    looks[`${name} ${size} ${sky}${big ? ' large' : ''}`] = { sideways: m.sideways, overlaps: m.overlaps, unnamed: m.unnamed, faint: m.faint, sky: m.sky, ...b };
  }
  await p.eval(() => { document.documentElement.style.fontSize = ''; }); await p.view(440, 956, 'dark'); await frame(p);
}

async function main(b, rig) {
  const desk = makeDesk(), offers = rig.link.attachBookings(desk);
  // A passkey needs a name: the same front, opened as localhost, so Host and Origin agree by themselves.
  const local = { ...rig, url: rig.url.replace('127.0.0.1', 'localhost') };
  const p = await newPage(b, local, CALM);
  await p.cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await p.cdp('WebAuthn.enable', {});
  const { authenticatorId } = await p.cdp('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: false, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  const verify = on => p.cdp('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: on });
  const sent = [];
  b.watchers.set(p.sessionId, m => { if (m.method === 'Network.webSocketFrameSent') { try { const x = JSON.parse(m.params.response.payloadData); sent.push(x.type); } catch { /* not ours */ } } });
  await p.cdp('Network.enable');
  await p.load(); await enterCode(p, local); await accept(p, local);
  const device = (await rig.mac()).devices.find(d => !d.revokedAt).id;
  const macPost = (path, body) => new Promise(r => rig.remote.handleLocal(new URL(`http://x/tai/remote/${path}`), { method: 'POST' }, (code, x) => r({ code, x }), async () => ({ body })));
  /* Face ID, watched: how often it was asked for, and whether a touch had just ended when it was. */
  await p.eval(() => { const get = navigator.credentials.get.bind(navigator.credentials); window.__asks = []; window.__down = false; window.__pointer = [];
    // pointerdown/up, not touchstart/end: the page acts on pointerup, which comes first. On window, capturing: before the page's own handler.
    addEventListener('pointerdown', () => { window.__down = true; }, true); addEventListener('pointerup', () => { window.__down = false; }, true);
    for (const t of ['pointerleave', 'pointercancel', 'pointerup']) document.addEventListener(t, e => { if (e.target?.matches?.('.hold')) window.__pointer.push(`${t} ${e.pointerType} over ${document.elementFromPoint(e.clientX, e.clientY)?.className || 'something else'}`); }, true);
    navigator.credentials.get = o => { window.__asks.push({ fingerDown: window.__down, active: navigator.userActivation.isActive }); return get(o); }; });
  const asks = () => p.eval(() => window.__asks.length), approves = () => sent.filter(t => t === 'approve').length;

  const screen = () => p.eval(() => document.querySelector('[data-view]').dataset.view);
  const centre = async css => { const at = await p.until(`${css} to press`, c => { const e = document.querySelector(c); if (!e || e.disabled) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, hit = document.elementFromPoint(x, y); return hit && (e === hit || e.contains(hit)) ? { x, y } : null; }, [css]); return at; };
  const touch = (type, at) => p.cdp('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at.x, y: at.y }] : [] });
  const tapAt = async at => { await touch('touchStart', at); await pause(60); await touch('touchEnd'); };
  const tap = async css => tapAt(await centre(css));
  const tapNamed = async (name, css = 'button') => tapAt(await p.at({ css, name }));
  const goNow = async () => { for (let i = 0; i < 6 && await screen() !== 'now'; i++) { await tap('.view .bar .pill'); await pause(150); } await p.screen('now'); };
  const words = () => p.text('.view');
  const sheet = () => p.eval(() => ({ view: document.querySelector('[data-view]').dataset.view, words: document.querySelector('.view').innerText.replace(/\s+/g, ' '), hold: document.querySelector('.hold span')?.textContent ?? null, tapButton: !!document.querySelector('[data-face-tap]'), alert: document.querySelector('.view [role=alert]')?.innerText ?? null }));
  const enabled = () => p.until('the hold button', () => { const e = document.querySelector('.hold'); return !!e && !e.disabled; });
  /* The booking's own need, as TIA Home says it (standing/todayTruth.ts counts by it). */
  const needs = ids => rig.link.fromHome('needs', { needs: ids.map(id => ({ id: `booking:${id}`, kind: 'booking', urgency: 'soon', line: 'Made-up Parking waits for your yes.', target: { space: 'chat', view: 'chat', id }, at: Date.now() - 60_000 })) });
  const clearAll = () => { for (const x of [...desk.all.values()]) if (x.state === 'asking') desk.save({ ...x, state: 'stopped' }); };
  let n = 0;
  /** A new booking's step, offered to this phone from Now: its sheet comes up by itself. */
  async function fresh(button = 'Reserve', total = '$99.50') {
    clearAll(); await goNow(); const id = `bk${++n}`; desk.save(desk.step(id, 1, button, total)); needs([id]);
    const offered = offers.offer(id, device); if (!offered.ok) throw new Error(`not offered: ${JSON.stringify(offered)}`);
    await p.screen('yes'); await enabled(); return { id, digest: desk.get(id).digest, requestId: offered.requestId };
  }
  /** A whole hold and the lift. */
  async function holdAndLift() { const at = await centre('.hold'); await touch('touchStart', at); await p.sees('Now lift your finger', 5000); await pause(350); await touch('touchEnd'); }
  const yesFor = id => desk.calls.yes.filter(c => c.id === id);
  const went = async () => { await p.sees('Confirmation MADE-7Q2', 8000); return sheet(); };

  const toPhone = async () => { await goNow(); await tapNamed('^Brains, abilities'); await p.screen('brains'); await tapNamed('^This iPhone', '.row'); await p.screen('phone'); };
  const SW = 'Approve bookings with Face ID';
  const row = () => p.until('the switch to be read', name => { const e = [...document.querySelectorAll('[role=switch]')].find(x => x.textContent.includes(name)); return e && !e.disabled ? { checked: e.getAttribute('aria-checked'), words: e.closest('.view').innerText.replace(/\s+/g, ' ') } : null; }, [SW]);
  const pressSwitch = () => tapNamed(SW, '[role=switch]');
  const EXPLAIN = '.sure[aria-label="Face ID for bookings"]';
  const setUp = async () => { await pressSwitch(); await p.until('the explaining', c => !!document.querySelector(c), [EXPLAIN]); await p.until('“Set it up” ready', c => [...document.querySelectorAll(`${c} button`)].some(x => x.textContent === 'Set it up' && !x.disabled), [EXPLAIN]); await tapNamed('^Set it up$'); await p.sees('Waiting for your yes at your Mac'); };
  /* His answer at the Mac, to the question the Mac shows (its `ask`). */
  const answerAtMac = async allow => { const w = (await rig.mac()).passkeys.find(x => x.id === device); const r = await macPost('passkey/confirm', { id: device, ask: w?.ask, allow }); if (r.code !== 200) throw new Error(`the Mac refused the answer: ${r.code} ${JSON.stringify(r.x)}`); };
  const macPasskeys = async () => (await rig.mac()).passkeys.map(x => x.id === device);
  const faceId = async () => !!(await rig.mac()).devices.find(d => d.id === device).faceId;

  await step('settings', async () => {
    await toPhone(); const off = await row();
    await pressSwitch(); await p.until('the explaining', c => !!document.querySelector(c), [EXPLAIN]);
    const explain = { words: await p.text(EXPLAIN), sentRegister: (await macPasskeys()).length, switch: (await row()).checked };
    await look(p, 'explain', EXPLAIN);
    await p.until('“Set it up” ready', () => [...document.querySelectorAll('.sure button')].some(x => x.textContent === 'Set it up' && !x.disabled));
    await tapNamed('^Set it up$'); await p.sees('Waiting for your yes at your Mac');
    const waiting = { ...await row(), mac: await macPasskeys(), on: await faceId() };
    await look(p, 'waiting', '.switch, .view .bar');
    await answerAtMac(false); let t = Date.now(); await p.sees('You said no at your Mac', 8000);
    const refused = { ms: Date.now() - t, ...await row(), on: await faceId() };
    await setUp(); await answerAtMac(true); t = Date.now();
    await p.until('the switch on', () => [...document.querySelectorAll('[role=switch]')].some(x => x.textContent.includes('with Face ID') && x.getAttribute('aria-checked') === 'true'), [], 8000);
    const allowed = { ms: Date.now() - t, ...await row(), on: await faceId() };
    await pressSwitch(); t = Date.now(); await p.sees('Bookings are answered at your Mac', 5000);
    const turnedOff = { ms: Date.now() - t, ...await row(), on: await faceId(), explain: await p.eval(c => !!document.querySelector(c), EXPLAIN) };
    await setUp(); await answerAtMac(true);
    await p.until('the switch on again', () => [...document.querySelectorAll('[role=switch]')].some(x => x.textContent.includes('with Face ID') && x.getAttribute('aria-checked') === 'true'), [], 8000);
    await look(p, 'settings on', '.switch, .view .bar');
    if (process.env.POCKET_SHOTS) await shoot(p, 'settings', 'Approve bookings');
    return { off, explain, waiting, refused, allowed, turnedOff };
  });

  await step('opens', async () => {
    await goNow(); needs([]); desk.save(desk.step('bk0', 1, 'Reserve', '$99.50'));
    rig.link.fromHome('needs', { needs: [{ id: 'booking:bk0', kind: 'booking', urgency: 'soon', line: 'Made-up Parking waits for your yes.', target: { space: 'chat', view: 'chat', id: 'bk0' }, at: Date.now() }] });
    await p.until('the need', () => /Made-up Parking/.test(document.querySelector('.view').innerText));
    const offered = offers.offer('bk0', device); await p.screen('yes'); await enabled(); await pause(300);
    const up = await sheet(), terms = await p.eval(() => [...document.querySelectorAll('.terms > div')].map(d => [d.querySelector('dt').textContent, d.querySelector('dd').textContent])), head = await p.text('.sheet h2'), no = await p.count({ css: '.sheet button', name: '^No$' });
    await look(p, 'sheet');
    if (process.env.POCKET_SHOTS) { await shoot(p, 'sheet'); await p.eval(() => { const e = document.querySelector('.sheet'); e.scrollTop = e.scrollHeight; }); await shoot(p, 'sheet-scrolled'); }
    await p.eval(() => { document.querySelector('.sheet').scrollTop = 0; });
    const fold = await p.eval(() => { const q = document.querySelector('.sheet').getBoundingClientRect(), r = document.querySelector('.hold').getBoundingClientRect(); return { holdTop: Math.round(r.top), sheetBottom: Math.round(q.bottom) }; });
    await goNow(); await pause(700);
    const after = { view: await screen(), pill: await p.text('.view .bar .pill'), count: await p.eval(() => document.querySelector('.view .bar .pill .n')?.textContent ?? null), hello: await p.text('.hello'), needs: await p.eval(() => [...document.querySelectorAll('.need b')].map(e => e.textContent)) };
    await tap('.need'); await p.screen('yes'); const again = await sheet();
    return { fold, offered: offered.ok, up, head, terms, no, after, again };
  });

  await step('slideOff', async () => {
    const it = await fresh(), before = { asks: await asks(), approves: approves() };
    const at = await centre('.hold'); await touch('touchStart', at); await p.sees('Now lift your finger', 5000);
    const box = await p.eval(() => { const r = document.querySelector('.hold').getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
    const away = { x: at.x, y: Math.max(20, box.top - 220) };
    for (let i = 1; i <= 8; i++) { await touch('touchMove', { x: at.x, y: at.y + (away.y - at.y) * i / 8 }); await pause(20); }
    await pause(250); await p.eval(() => { window.__pointer.length = 0; });
    const offLabel = await p.eval(() => document.querySelector('.hold span')?.textContent ?? null);
    await touch('touchEnd'); await pause(800);
    const lifted = await sheet();
    await p.eval(() => document.querySelector('.hold').click()); await pause(400);   // what VoiceOver sends
    const single = await p.eval(() => /Say yes to exactly this/.test(document.querySelector('.view').innerText));
    return { single, lifted: lifted.hold, offLabel, events: await p.eval(() => window.__pointer.slice()), away: Math.round(box.top - away.y), asks: await asks() - before.asks, approves: approves() - before.approves, yes: yesFor(it.id).length, ...await sheet() };
  });

  /* The same, but the finger leaves before the hold is full and stays away past it. */
  await step('slideEarly', async () => {
    const it = await fresh(), before = { asks: await asks(), approves: approves() };
    const at = await centre('.hold'); await touch('touchStart', at); await pause(300);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', { x: at.x, y: at.y - 220 * i / 8 }); await pause(20); }
    await pause(1000); const offLabel = await p.eval(() => document.querySelector('.hold span')?.textContent ?? null);
    await touch('touchEnd'); await pause(800);
    return { offLabel, asks: await asks() - before.asks, approves: approves() - before.approves, yes: yesFor(it.id).length, ...await sheet() };
  });

  /* An ordinary yes of hers, held: the finger leaves before the hold is full and stays away past it. Then the same card, held where it is. */
  await step('ordinary', async () => {
    clearAll(); await goNow(); rig.card('card-ordinary'); await p.until('her card on Now', () => /Look/.test(document.querySelector('.need')?.innerText ?? ''));
    await tap('.need'); await p.screen('yes'); await p.sees('Hold to say yes'); await enabled();
    const before = { settled: rig.state.settled.length, approves: approves() };
    const at = await centre('.hold'); await touch('touchStart', at); await pause(300);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', { x: at.x, y: at.y - 220 * i / 8 }); await pause(20); }
    await pause(1000); await touch('touchEnd'); await pause(800);
    const off = { settled: rig.state.settled.length - before.settled, approves: approves() - before.approves, hold: (await sheet()).hold };
    const again = await centre('.hold'); await touch('touchStart', again); await p.sees('Done\\. Thank you', 6000); await touch('touchEnd');
    return { off, then: rig.state.settled.slice(before.settled) };
  });

  await step('early', async () => {
    const it = await fresh(), before = { asks: await asks(), approves: approves() };
    const at = await centre('.hold'); await touch('touchStart', at); await pause(550); await touch('touchEnd'); await pause(700);
    return { asks: await asks() - before.asks, approves: approves() - before.approves, yes: yesFor(it.id).length, ...await sheet() };
  });

  await step('hold', async () => {
    const it = await fresh(), before = { asks: await asks(), approves: approves() };
    const at = await centre('.hold'); await touch('touchStart', at); await p.sees('Now lift your finger', 5000); await pause(900);
    const down = { asks: await asks() - before.asks, approves: approves() - before.approves, yes: yesFor(it.id).length, label: await p.text('.hold span') };
    await touch('touchEnd');
    await p.sees('Your Mac has your yes', 5000); const meanwhile = await words();
    const end = await went();
    return { down, meanwhile, end, asked: await p.eval(k => window.__asks.slice(k), before.asks), approves: approves() - before.approves, yes: yesFor(it.id), digest: it.digest };
  });

  await step('fallback', async () => {
    const it = await fresh(), before = { asks: await asks(), approves: approves() };
    await verify(false);
    try {
      await holdAndLift();
      await p.sees('Nothing was pressed', 20_000); await p.until('“Confirm with Face ID” ready', () => document.querySelector('[data-face-tap]')?.disabled === false);
      const failed = { asks: await asks() - before.asks, approves: approves() - before.approves, yes: yesFor(it.id).length, ...await sheet() };
      await look(p, 'failed');
      await verify(true);
      await tap('[data-face-tap]'); const end = await went();
      return { failed, end, approves: approves() - before.approves, yes: yesFor(it.id) };
    } finally { await verify(true); }
  });

  await step('oneTap', async () => {
    const it = await fresh(), before = { asks: await asks(), approves: approves() };
    await tap('.hold'); await p.sees('Say yes to exactly this'); await pause(700);
    const asked = { asks: await asks() - before.asks, approves: approves() - before.approves, yes: yesFor(it.id).length, button: await p.count({ name: '^Confirm with Face ID$' }) };
    await look(p, 'in words');
    await tapNamed('^Confirm with Face ID$'); const end = await went();
    return { asked, end, approves: approves() - before.approves, yes: yesFor(it.id) };
  });

  await step('keyboard', async () => {
    const it = await fresh(), before = { asks: await asks(), approves: approves() };
    for (let i = 0; i < 20 && !await p.eval(() => document.activeElement?.classList.contains('hold')); i++) for (const type of ['keyDown', 'keyUp']) await p.cdp('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    const focused = await p.eval(() => document.activeElement?.className ?? null);
    await p.enter(); await p.sees('Say yes to exactly this'); await pause(700);
    const asked = { asks: await asks() - before.asks, approves: approves() - before.approves, focus: await p.eval(() => document.activeElement?.textContent ?? null) };
    await p.enter(); const end = await went();
    return { focused, asked, end, approves: approves() - before.approves, yes: yesFor(it.id) };
  });

  await step('no', async () => {
    const it = await fresh(), before = { asks: await asks(), approves: approves(), stops: desk.calls.stop.length };
    await tapNamed('^No$', '.sheet button'); await p.sees('I won’t', 8000); await pause(300);
    return { id: it.id, stops: desk.calls.stop.slice(before.stops), state: desk.get(it.id).state, yes: yesFor(it.id).length, asks: await asks() - before.asks, approves: approves() - before.approves, ...await sheet() };
  });

  await step('nextStep', async () => {
    const id = `bk${n + 1}`; desk.next.set(id, desk.step(id, 2, 'Confirm booking', '$101.00'));
    const it = await fresh('Continue');
    await verify(false);
    try { await holdAndLift(); await p.sees('Nothing was pressed', 20_000); await p.until('the tap button', () => document.querySelector('[data-face-tap]')?.disabled === false); } finally { await verify(true); }
    const marked = await sheet();
    await tap('[data-face-tap]');
    await p.sees('The next step needs your yes too', 8000); await p.until('“Look at it”', () => [...document.querySelectorAll('.sheet button')].some(x => x.textContent === 'Look at it'));
    const result = await sheet();
    await look(p, 'result');
    await tapNamed('^Look at it$'); await p.sees('Confirm booking'); await enabled(); await pause(300);
    const second = await sheet();
    await holdAndLift(); const end = await went();
    return { id: it.id, marked, result, second, end, yes: yesFor(it.id) };
  });

  await step('turnedOffStanding', async () => {
    const it = await fresh(), before = { asks: await asks(), approves: approves() };
    await toPhone(); await row(); await pressSwitch(); await p.sees('Bookings are answered at your Mac', 5000);
    await goNow(); await p.until('the step to go', () => !/Press “/.test(document.querySelector('.view').innerText));
    return { state: desk.get(it.id).state, needs: await p.eval(() => [...document.querySelectorAll('.need')].map(e => e.innerText.replace(/\s+/g, ' '))), asks: await asks() - before.asks, approves: approves() - before.approves, yes: yesFor(it.id).length };
  });

  /* A second phone of his, on the line while a step is brought up on the first. The first page is shut first: one page at a time. */
  await step('otherPhone', async () => {
    await toPhone(); await row(); await setUp(); await answerAtMac(true); clearAll();
    await p.cdp('Page.navigate', { url: 'about:blank' });
    const q = await newPage(b, local, CALM); await q.load(); await enterCode(q, local); await accept(q, local);
    const id = `bk${++n}`; desk.save(desk.step(id, 1, 'Reserve', '$99.50')); needs([id]); const offered = offers.offer(id, device);
    await q.until('the booking’s need', () => /Made-up Parking/.test(document.querySelector('.need')?.innerText ?? '')); await pause(700);
    return { offered: offered.ok, view: await q.eval(() => document.querySelector('[data-view]').dataset.view), needs: await q.eval(() => [...document.querySelectorAll('.need')].map(e => e.innerText.replace(/\s+/g, ' '))), count: await q.eval(() => document.querySelector('.view .bar .pill .n')?.textContent ?? null), words: await q.text('.view') };
  });
}
/** A picture at twice the size, scrolled so `words` is in it. */
async function shoot(p, name, words = null) {
  await p.cdp('Emulation.setDeviceMetricsOverride', { width: 440, height: 956, deviceScaleFactor: 2, mobile: true, screenWidth: 440, screenHeight: 956 });
  for (const scheme of ['dark', 'light']) {
    await p.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    if (words) await p.eval(w => [...document.querySelectorAll('[role=switch]')].find(e => e.textContent.includes(w))?.scrollIntoView({ block: 'center' }), words);
    await pause(900); await p.eval(() => { const t = document.querySelector('.toast'); if (t) t.style.visibility = 'hidden'; }); writeFileSync(join(process.env.POCKET_SHOTS, `${name}-${scheme}.png`), Buffer.from(await p.png(), 'base64'));
  }
  await p.view(440, 956, 'dark');
}

const profile = mkdtempSync(join(tmpdir(), 'locai-pocket-face-'));
let b, rig;
try {
  const { startRig } = await import('./rig.mjs');
  const { createPocket } = await import('../../../scripts/remote/pocket-assets.mjs');
  const pocket = createPocket({ selfRoot: fileURLToPath(new URL('../../../', import.meta.url)) });
  await pocket.ready(); rig = await startRig({ pocket });
  b = await browser(profile);
  await main(b, rig);
  out.looks = looks; out.errors = errors;
  say(out);
} catch (e) {
  say({ failed: String(e?.stack ?? e).slice(0, 900) });
} finally {
  await b?.close().catch(() => {}); await rig?.close().catch(() => {});
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* the system's temp folder */ }
  process.exit(0);
}
