// v6.8.8.13 session 3, Gate A2, mounted: his switch for "keep going when LocAI is closed", and a window's claim on TIA. Real here:
// components/TaiHomeCard.tsx with the Card, Toggle and Badge it uses, and tai/home/windowHold.ts. Stand-ins: the launcher's
// /tai/home routes are a fetch that answers from a made-up status (and can fail or never answer), and the window's repeating timer is
// held by this file and rung by hand. No network, no real clock beyond a few milliseconds.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiHomeCard, homeLine } from '../../src/components/TaiHomeCard';
import { holdTia, windowHoldsTia, type HomeStatus } from '../../src/utils/tai/home/windowHold';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });

const status = (o: Partial<HomeStatus> = {}): HomeStatus => ({ mode: 'auto', startsHere: true, holder: 'window', windows: 1, home: { state: 'off', pid: null }, last: null, ...o });
let now: HomeStatus = status(), way: 'ok' | 'down' | 'error' | 'silent' | 'held' = 'ok';
/** The claims the launcher has not answered yet (way 'held'). */
const waiting: Array<() => void> = [];
const calls: Array<{ path: string; body: any; keepalive: boolean; header: string | null }> = [];
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  const path = String(url).replace('/launcher/tai/home/', ''), body = init?.body ? JSON.parse(String(init.body)) : null;
  calls.push({ path, body, keepalive: init?.keepalive === true, header: new Headers(init?.headers).get('X-LocAI-Client') });
  if (way === 'down') throw new TypeError('Failed to fetch');
  if (way === 'error') return new Response('{}', { status: 404 });
  if (way === 'held' && path === 'claim') return new Promise<Response>(yes => { waiting.push(() => yes(Response.json({ granted: true, windows: 1 }))); });
  if (way === 'silent') return new Promise<Response>((_, no) => init!.signal!.addEventListener('abort', () => no(init!.signal!.reason)));
  if (path === 'claim') return Response.json({ granted: true, windows: 1 });
  if (path === 'release') return Response.json({ released: true, windows: 0 });
  if (path === 'mode') now = { ...now, mode: body.mode };
  return Response.json(now);
}) as typeof fetch;
const settle = async () => { await act(async () => { await new Promise(r => setTimeout(r, 20)); }); };

proves({ ...C, evidence: 'production-behavior', id: 'v68813.s3.a2.card.the_line_says_what_is_true_for_each_state', sourceRef: 'TaiHomeCard.homeLine' }, () => {
  assert.equal(homeLine(null), 'LocAI’s launcher did not say. She runs in this window either way.');
  assert.equal(homeLine(status({ mode: 'off' })), 'Off: when you close LocAI, her reminders, timers and automations stop until you open it again.');
  assert.equal(homeLine(status({ startsHere: false })), 'This works on a Mac. Here she runs only while LocAI is open.');
  assert.equal(homeLine(status({ last: { at: 1, code: 'locked', why: 'made up' } })), 'Another copy of LocAI has her in the background, so this one leaves her there.');
  assert.equal(homeLine(status({ last: { at: 1, code: 'needs-window', why: 'Made-up reason.' } })), 'The last time LocAI closed, she could not start: Made-up reason.');
  assert.equal(homeLine(status()), 'She is in this window now. Close LocAI and she carries on by herself within half a minute, on this Mac.');
  assert.equal(homeLine(status({ holder: 'home' })), 'She is running by herself, with no window.');
  assert.equal(homeLine(status({ mode: 'off', last: { at: 1, code: 'failed', why: 'x' } })), homeLine(status({ mode: 'off' })), 'off says off, whatever happened before');
});

const mount = async (body: (host: HTMLElement) => Promise<void>) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try { await act(async () => root.render(<TaiHomeCard />)); await settle(); await body(host); }
  finally { await act(async () => root.unmount()); host.remove(); }
};
const sw = (h: HTMLElement) => h.querySelector('[role="switch"]') as HTMLButtonElement;

await provesAsync({ ...C, id: 'v68813.s3.a2.card.one_control_and_the_switch_posts_the_mode', sourceRef: 'TaiHomeCard → windowHold.setHomeMode' }, async () => {
  way = 'ok'; now = status(); calls.length = 0;
  await mount(async host => {
    assert.equal(host.querySelectorAll('button, input, select, textarea, a[href], [role="button"]').length, 1, 'one control');
    assert.doesNotMatch(host.textContent ?? '', /[⌄⌃▾▸▼▶]/); assert.equal(host.querySelector('details, summary, [aria-expanded]'), null, 'no caret, nothing to unfold');
    assert.equal(sw(host).getAttribute('aria-checked'), 'true'); assert.ok(host.textContent!.includes(homeLine(now))); assert.ok(host.textContent!.includes('Keep going when LocAI is closed'));
    await act(async () => sw(host).click()); await settle();
    assert.deepEqual(calls.at(-1), { path: 'mode', body: { mode: 'off' }, keepalive: false, header: 'locai-app' });
    assert.equal(sw(host).getAttribute('aria-checked'), 'false'); assert.ok(host.textContent!.includes(homeLine(status({ mode: 'off' }))));
    await act(async () => sw(host).click()); await settle();
    assert.deepEqual(calls.at(-1)!.body, { mode: 'auto' }); assert.equal(sw(host).getAttribute('aria-checked'), 'true');
  });
});

await provesAsync({ ...C, id: 'v68813.s3.a2.card.a_launcher_that_does_not_answer_is_said_and_the_switch_waits', sourceRef: 'TaiHomeCard' }, async () => {
  way = 'down';
  await mount(async host => {
    assert.ok(host.textContent!.includes('Unknown')); assert.ok(host.textContent!.includes(homeLine(null))); assert.equal(sw(host).hasAttribute('disabled'), true);
  });
});

/* windowHold: one claim of this module's own, so in this order. Its repeating timer is held here. */
const realInterval = globalThis.setInterval;
const beats: Array<() => void> = [];

/* This has to be the first call of holdTia in this process: what is asked is what a page does before its first claim is answered. */
await provesAsync({ ...C, evidence: 'production-behavior', id: 'v68813.s3.a2.hold.a_page_closed_while_its_first_claim_is_unanswered_still_lets_go', sourceRef: 'windowHold.holdTia: pagehide and pageshow registered before the first claim is answered' }, async () => {
  globalThis.setInterval = ((f: () => void) => { beats.push(f); return 1; }) as never;   // a browser’s timer id is never 0
  way = 'held'; calls.length = 0;
  let answered: boolean | null = null;
  const first = holdTia().then(ok => { answered = ok; return ok; });
  globalThis.setInterval = realInterval;
  await settle();
  assert.equal(answered, null); assert.deepEqual(calls.map(c => c.path), ['claim']);
  const id = calls[0]!.body.id as string;
  dispatchEvent(new Event('pagehide')); await settle();
  assert.deepEqual(calls.map(c => c.path), ['claim', 'release']); assert.equal(calls[1]!.keepalive, true); assert.equal(calls[1]!.body.id, id); assert.equal(calls[1]!.header, 'locai-app');
  dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false })); await settle(); assert.equal(calls.length, 2, 'a page not from the cache claims nothing here');
  way = 'ok';
  dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })); await settle();
  assert.equal(calls[2]!.path, 'claim'); assert.notEqual(calls[2]!.body.id, id, 'a new name: the old one is done with'); assert.match(calls[2]!.body.id, /^window-[\w-]{1,57}$/);
  waiting.splice(0).forEach(f => f()); await first;
});

await provesAsync({ ...C, evidence: 'production-behavior', id: 'v68813.s3.a2.hold.a_launcher_that_errors_or_never_answers_resolves_false_and_blocks_nothing', sourceRef: 'windowHold.holdTia' }, async () => {
  way = 'error'; calls.length = 0;
  assert.equal(await holdTia(), false); assert.equal(windowHoldsTia(), false);
  assert.equal(calls.length, 1, 'one claim'); assert.equal(calls[0]!.path, 'claim'); assert.match(calls[0]!.body.id, /^[\w-]{8,64}$/); assert.equal(beats.length, 1);
  way = 'down'; assert.equal(await holdTia(), false);
  way = 'silent';
  const keep = realInterval(() => {}, 1000);   // AbortSignal.timeout does not keep this process up by itself
  try { beats[0]!(); assert.equal(windowHoldsTia(), false); } finally { clearInterval(keep); }
});

await provesAsync({ ...C, evidence: 'production-behavior', id: 'v68813.s3.a2.hold.claim_once_answered_before_it_resolves_then_said_again_and_let_go_on_pagehide', sourceRef: 'windowHold.holdTia' }, async () => {
  way = 'ok'; calls.length = 0;
  beats[0]!(); await settle();   // its own "still here"
  assert.equal(windowHoldsTia(), true); assert.deepEqual(calls.map(c => c.path), ['claim']);
  assert.equal(await holdTia(), true); assert.equal(beats.length, 1, 'one timer however often it is called'); assert.equal(calls.length, 2);
  calls.length = 0;
  dispatchEvent(new Event('pagehide')); await settle();
  assert.equal(windowHoldsTia(), false); assert.equal(calls.length, 1); assert.equal(calls[0]!.path, 'release'); assert.equal(calls[0]!.keepalive, true); assert.equal(calls[0]!.header, 'locai-app'); assert.match(calls[0]!.body.id, /^window-/);
  const was = calls[0]!.body.id; calls.length = 0;
  dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })); await settle();
  assert.deepEqual(calls.map(c => c.path), ['claim']); assert.notEqual(calls[0]!.body.id, was); assert.equal(windowHoldsTia(), true);
});

finishEvidenceSuite('v6.8.8.13 s3 Gate A2 mounted — the TIA Home card and a window’s claim');
