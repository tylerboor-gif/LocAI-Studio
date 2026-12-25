// v6.8.8.13 Gate Z.0.1, mounted: what he and TIA said while LocAI was closed lights the neuron `away` on her network and is no longer
// under the transcript. Real: TaiDelivery, TaiAwayTurns, the delivery and horizon buses, tai/link/desktopLink.ts and its client, and in
// the last proof TestLab with its real TaiAppHost (which starts the link itself). Stand-ins: a scripted WebSocket (the away store has no
// other way in), a fixed stage ring or a made-up Mini orb, an in-memory findings store, a sleep transport with no changes, a fetch that
// answers only the link ticket. Made-up words, times relative to now. No network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiDelivery, miniNode } from '../../src/components/TaiDelivery';
import { AWAY_SHOWN } from '../../src/components/TaiAwayTurns';
import { TestLab } from '../../src/pages/TestLab';
import { __resetDeliveryBusForTests, openNodeState } from '../../src/components/tai/deliveryBus';
import { desktopLink, dismissAway, startDesktopLink, type DesktopLinkDeps } from '../../src/utils/tai/link/desktopLink';
import { LINK } from '../../src/utils/tai/link/protocol';
import { clockTime } from '../../src/utils/tai/memory/handoverNote';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { horizon, horizonFrame, __resetHorizonForTests, HORIZON_DEFAULTS } from '../../src/components/tai/horizon/horizonBus';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import { setAnalystBackingForTests, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { __resetWaitingForTests } from '../../src/utils/tai/delivery/waiting';
import { idbPutStrict } from '../../src/utils/idb';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node, innerWidth: 1440, innerHeight: 900 });
const g = globalThis as { getComputedStyle?: (el: Element) => unknown; location?: unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });
if (!g.location) g.location = { protocol: 'http:', host: 'made-up.invalid', hostname: 'made-up.invalid', search: '', hash: '', pathname: '/', href: 'http://made-up.invalid/', origin: 'http://made-up.invalid' };
const elementProto = Object.getPrototypeOf(document.createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 } });
elementProto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 640, bottom: 400, width: 640, height: 400 });
let tickets = 0;
globalThis.fetch = (async (input: RequestInfo | URL) => {
  if (String(input).endsWith('/tai/link/ticket')) { tickets++; return Response.json({ ticket: 'made-up-ticket', subprotocol: LINK.subprotocol }); }
  return Response.json({ error: 'No launcher and no provider in this test' }, { status: 503 });
}) as typeof fetch;

/* ── the link, over a scripted socket ── */
const lines: Fake[] = [];
class Fake {
  readyState = 0; onopen: any = null; onmessage: any = null; onclose: any = null; onerror: any = null; seq = 0;
  constructor() { lines.push(this); queueMicrotask(() => { this.readyState = 1; this.onopen?.({}); }); }
  say(type: string, body: unknown) { this.onmessage?.({ data: JSON.stringify({ v: LINK.version, seq: ++this.seq, epoch: 'e1', type, at: Date.now(), body }) }); }
  send(text: string) { const m = JSON.parse(text); if (m.type === 'hello') queueMicrotask(() => this.say('welcome', { protocol: LINK.version, home: { version: 't', epoch: 'e1' }, features: [], resume: 'snapshot' })); if (m.type === 'ping') queueMicrotask(() => this.say('pong', {})); }
  close() { this.readyState = 3; }
}
const deps: DesktopLinkDeps = { session: () => ({ turns: [] }) as never, subscribe: () => () => {}, submit: async () => ({ ok: false }) as never, stop: async () => {}, idleRetryMs: 20,
  fetchImpl: (async () => Response.json({ enabled: false, seq: 0 })) as typeof fetch };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const tell = async (type: string, body: unknown) => { await act(async () => lines.at(-1)!.say(type, body)); await settle(); };
const t0 = Date.now() - 60_000;
const turn = (i: number) => ({ id: `turn-made-up-000${i}`, role: i % 2 ? 'assistant' : 'user', text: `made-up words ${i}`, at: t0 + i * 1000, where: 'home', done: true });
const note = (i: number) => ({ id: `note-made-up-000${i}`, text: `a made-up notice ${i}`, at: t0 + 30_000 + i });
const snapshot = (turns: unknown[], notices: unknown[] = []) => ({ turns, notices, needs: [], approvals: [], chrome: { awake: true, capabilities: [] }, floor: { holder: 'mac' }, state: {} });

const q = (s: string) => document.querySelector(s) as HTMLElement | null;
const all = (s: string) => [...document.querySelectorAll(s)];
const click = async (el: Element | null | undefined, what: string) => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const pill = () => q('[data-tai-open-node="away"]') as HTMLButtonElement | null;
const drawer = () => q('[data-tai-drawer][data-tai-drawer-list="away"]');
const words = () => pill()?.querySelector('.tai-open-node-label')?.textContent;
const connected = () => { const s = newTaiSession({ sessionId: 'z0-away', mode: 'xai-realtime', at: 1 }); return reduceTaiSession(s, { epoch: s.epoch, at: 2, type: 'session.connected' } as TaiSessionEvent); };
const ring = () => {
  __resetHorizonForTests();
  const detach = horizon.attach({ anchor: () => ({ x: 600, y: 420, radius: 120 }), stage: () => ({ x: 0, y: 0, w: 1400, h: 900 }) });
  horizon.publish({ mode: 'full', reduced: true, settings: { ...HORIZON_DEFAULTS, enabled: true } }); horizon.setDrawable(true);
  for (let i = 0, t = 1e6; i < 240; i++) horizonFrame(t += 16.7);
  return detach;
};

/** TaiDelivery alone with this window's line open, on the stage (a ring) or on Mini TIA's orb. */
async function delivery(where: 'ring' | 'mini', body: () => Promise<void>) {
  let saved: string | null = null; setAnalystBackingForTests({ load: async () => saved, save: async t => { saved = t; } }); await loadAnalyst();
  setSleepTransportForTests(async () => new Response(JSON.stringify({ changes: [] })));
  localStorage.clear(); dismissAway(); __resetDeliveryBusForTests(); __resetWaitingForTests(); __resetHorizonForTests();
  let detach = () => {}; const dock = document.createElement('div');
  if (where === 'ring') detach = ring();
  else {
    dock.setAttribute('data-tai-dock', ''); const orb = document.createElement('div'); orb.className = 'tai-dock-orb';
    orb.getBoundingClientRect = () => ORB; dock.append(orb); document.body.append(dock);
  }
  let end = () => {}; await act(async () => { end = startDesktopLink(deps, { WebSocketImpl: Fake as never, where: async () => ({ url: 'ws://made-up', protocols: [] }), composer: false, times: { backFirst: 60_000, backMost: 60_000 } }); });
  await settle(); assert.equal(desktopLink().status.state, 'ready');
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try { await act(async () => root.render(<TaiDelivery session={connected()} firstReadMs={0} />)); await settle(80); await body(); }
  finally {
    await act(async () => root.unmount()); host.remove(); await act(async () => end()); await settle(); detach(); dock.remove();
    dismissAway(); localStorage.clear(); __resetDeliveryBusForTests(); __resetWaitingForTests(); __resetHorizonForTests(); setSleepTransportForTests(null); setAnalystBackingForTests(null);
  }
}
const ORB = { left: 100, top: 100, width: 60, height: 60, right: 160, bottom: 160, x: 100, y: 100, toJSON: () => ({}) } as DOMRect;

await provesAsync({ ...C, id: 'v68813.z0.away.turns_and_notices_light_the_neuron_with_their_count', sourceRef: 'TaiDelivery.tsx away, setOpenNode; TaiAwayTurns.awayLabel' }, async () => {
  await delivery('ring', async () => {
    assert.equal(pill(), null, 'dark with nothing'); assert.equal(openNodeState('away').count, 0);
    await tell('snapshot', snapshot([turn(0)]));
    assert.equal(words(), '1 while LocAI was closed'); assert.equal(openNodeState('away').count, 1); assert.equal(pill()!.dataset.anchor, 'ring');
    assert.equal(pill()!.getAttribute('aria-label'), '1 while LocAI was closed. Open what you missed');
    assert.equal(q('[data-tai-drawer]'), null, 'it does not open by itself'); assert.equal(q('[data-tai-away-turn]'), null, 'and no words are shown until he asks');
    await tell('snapshot', snapshot([turn(0), turn(1)], [note(1)]));
    assert.equal(words(), '3 while LocAI was closed', 'turns and notices'); assert.equal(openNodeState('away').count, 3);
  });
  await delivery('ring', async () => {
    await tell('notice', note(2));
    assert.equal(words(), '1 while LocAI was closed', 'a notice alone lights it'); assert.equal(openNodeState('away').count, 1);
    await click(pill(), 'the pill');
    assert.equal(all('[data-tai-away-turn]').length, 0); assert.match(q('[data-tai-away-notice]')!.textContent!, /^TIA a made-up notice 2$/);
    assert.equal(q('[data-tai-away-since]')!.textContent, `From ${clockTime(note(2).at)}`);
  });
});

await provesAsync({ ...C, id: 'v68813.z0.away.the_popover_shows_the_newest_turns_the_time_the_earlier_count_and_notices', sourceRef: 'TaiAwayTurns.tsx' }, async () => {
  await delivery('ring', async () => {
    await tell('snapshot', snapshot([0, 1, 2, 3, 4, 5, 6, 7].map(turn), [note(3)]));
    assert.equal(words(), '9 while LocAI was closed');
    await click(pill(), 'the pill');
    assert.ok(drawer()); assert.equal(drawer()!.getAttribute('aria-label'), 'While LocAI was closed'); assert.equal(pill()!.getAttribute('aria-expanded'), 'true');
    assert.equal(AWAY_SHOWN, 6);
    assert.deepEqual(all('[data-tai-away-turn] span').map(e => e.textContent), [2, 3, 4, 5, 6, 7].map(i => `made-up words ${i}`));
    assert.equal(q('[data-tai-away-since]')!.textContent, `From ${clockTime(t0)} · 2 earlier in Activity › Conversations`);
    assert.equal(all('[data-tai-away-notice]').length, 1); assert.match(q('[data-tai-away-notice]')!.textContent!, /a made-up notice 3/);
    assert.ok(q('[data-tai-away-seen]') && q('[data-tai-away-close]')); assert.doesNotMatch(drawer()!.textContent!, /Nothing is waiting/);
  });
});

await provesAsync({ ...C, id: 'v68813.z0.away.close_escape_and_a_second_click_put_away_the_card_only', sourceRef: 'TaiDelivery.tsx TaiAwayTurns onClose, toggle, Escape' }, async () => {
  await delivery('ring', async () => {
    await tell('snapshot', snapshot([turn(0), turn(1)]));
    const stays = (how: string) => { assert.equal(q('[data-tai-drawer]'), null, `${how}: the card goes`); assert.equal(words(), '2 while LocAI was closed', `${how}: the neuron stays`); assert.equal(pill()!.getAttribute('aria-expanded'), 'false'); assert.equal(openNodeState('away').count, 2); assert.equal(desktopLink().away.length, 2, `${how}: not marked seen`); };
    for (let i = 0; i < 3; i++) { await click(pill(), 'open'); assert.ok(drawer()); await click(q('[data-tai-away-close]'), 'Close'); stays(`Close ${i}`); }
    await click(pill(), 'open'); let focused = false; pill()!.focus = () => { focused = true; };
    await act(async () => { const e = new domWindow.Event('keydown', { bubbles: true }); Object.assign(e, { key: 'Escape' }); document.dispatchEvent(e); }); await settle();
    stays('Escape'); assert.equal(focused, true, 'focus goes back to the neuron');
    await click(pill(), 'open'); assert.ok(drawer()); await click(pill(), 'the pill again'); stays('a second click');
    await click(pill(), 'open once more'); assert.ok(drawer());
    assert.equal(localStorage.getItem('locai:tia-link:away-seen:v1'), null);
  });
});

await provesAsync({ ...C, id: 'v68813.z0.away.got_it_puts_the_neuron_out_and_a_newer_turn_lights_it_again', sourceRef: 'TaiDelivery.tsx onSeen; desktopLink.dismissAway' }, async () => {
  await delivery('ring', async () => {
    await tell('snapshot', snapshot([turn(0), turn(1)], [note(4)]));
    await click(pill(), 'the pill'); await click(q('[data-tai-away-seen]'), 'Got it');
    assert.equal(desktopLink().away.length, 0); assert.equal(desktopLink().awayNotices.length, 0);
    assert.equal(localStorage.getItem('locai:tia-link:away-seen:v1'), String(note(4).at), 'the newest of turns and notices');
    assert.equal(q('[data-tai-drawer]'), null); assert.equal(pill(), null); assert.equal(openNodeState('away').count, 0);
    await tell('snapshot', snapshot([turn(0), turn(1)], [note(4)]));
    assert.equal(pill(), null, 'the same news stays seen');
    await tell('turn.user', { turnId: 'turn-made-up-new1', text: 'a newer made-up line', where: 'home', startedAt: note(4).at + 1000 });
    assert.equal(words(), '1 while LocAI was closed'); assert.equal(openNodeState('away').count, 1);
    assert.equal(q('[data-tai-drawer]'), null, 'lit, not opened'); await click(pill(), 'the pill again');
    assert.deepEqual(all('[data-tai-away-turn] span').map(e => e.textContent), ['a newer made-up line']);
  });
});

await provesAsync({ ...C, id: 'v68813.z0.away.mini_tia_has_the_neuron_on_her_orb_and_opens_the_same_card', sourceRef: 'TaiDelivery.tsx MINI_NODE_AT, miniNode, data-anchor mini' }, async () => {
  await delivery('mini', async () => {
    await tell('snapshot', snapshot([turn(0), turn(1)]));
    assert.equal(words(), '2 while LocAI was closed'); assert.equal(pill()!.dataset.anchor, 'mini');
    const at = miniNode(ORB, 'away'); assert.equal(pill()!.style.left, `${at.x}px`); assert.equal(pill()!.style.top, `${at.y}px`);
    await click(pill(), 'the pill'); assert.ok(drawer()); assert.equal(drawer()!.dataset.anchor, 'mini');
    assert.equal(all('[data-tai-away-turn]').length, 2); assert.equal(q('[data-tai-away]')!.getAttribute('data-tai-away'), '2');
    await click(q('[data-tai-away-close]'), 'Close'); assert.equal(q('[data-tai-drawer]'), null); assert.ok(pill());
    await click(pill(), 'again'); await click(q('[data-tai-away-seen]'), 'Got it'); assert.equal(pill(), null); assert.equal(q('[data-tai-drawer]'), null);
  });
});

await provesAsync({ ...C, id: 'v68813.z0.away.the_real_host_shows_the_neuron_and_nothing_under_the_transcript', sourceRef: 'TaiAppHost.tsx afterTurns, startDesktopLink, TaiDelivery mount' }, async () => {
  localStorage.clear(); dismissAway(); __resetDeliveryBusForTests();
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const socketWas = globalThis.WebSocket; (globalThis as { WebSocket: unknown }).WebSocket = Fake;
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div'); document.body.append(host, rail, usage);
  const root = createRoot(host); const before = lines.length;
  let detach = () => {};
  try {
    await act(async () => root.render(<TestLab active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} />)); await settle(150);
    assert.ok(tickets > 0 && lines.length > before, 'the host started the link itself'); assert.equal(desktopLink().status.state, 'ready');
    detach = ring();
    await tell('snapshot', snapshot([turn(0), turn(1)], [note(5)])); await settle(100);
    const transcripts = () => all('[data-tai-streamer], .tai-transcript');
    assert.ok(transcripts().length > 0, 'the TIA page has its transcript');
    assert.equal(words(), '3 while LocAI was closed');
    const none = () => { for (const t of transcripts()) { assert.equal(t.parentElement!.querySelector('[data-tai-away-turn], [data-tai-away-notice], [data-tai-away]'), null, 'not in the transcript'); assert.doesNotMatch(t.parentElement!.textContent!, /made-up words|a made-up notice/); } };
    none(); assert.equal(all('[data-tai-away-turn], [data-tai-away]').length, 0, 'nowhere until he asks');
    await click(pill(), 'the pill');
    assert.equal(all('[data-tai-away-turn]').length, 2); for (const li of all('[data-tai-away-turn]')) assert.ok(li.closest('[data-tai-drawer]'), 'only in her card');
    none();
  } finally {
    await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); detach(); (globalThis as { WebSocket: unknown }).WebSocket = socketWas;
    dismissAway(); localStorage.clear(); __resetDeliveryBusForTests(); __resetHorizonForTests();
  }
});

finishEvidenceSuite('v6.8.8.13 Gate Z.0.1 mounted: what was said while LocAI was closed is a neuron on her network');
