// v6.8.8.13 session 4, Gate C2, mounted: Remote access's TIA Link lines and pairing, and what was said while LocAI was closed. Real
// here: components/TaiRemoteAccessPanel.tsx and TaiAwayTurns.tsx with the blocks they use, tai/link/desktopLink.ts and its client, and
// the launcher's answer, which is the real createRemoteTai(…).view() over a temporary folder and a real TIA Link, with values changed.
// Stand-ins (Gate Z.0.1: the away card takes its turns as props, so a small wrapper reads the store): the launcher's /tai/remote routes are a fetch; the panel's 2 s timer is held by this file and rung by hand; this window's
// line has a scripted WebSocket (the away store has no other way in). No network, made-up words.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiRemoteAccessPanel, phoneLinkWords, windowLinkWords, type RemoteState } from '../../src/components/TaiRemoteAccessPanel';
import { TaiAwayTurns, AWAY_SHOWN } from '../../src/components/TaiAwayTurns';
import { desktopLink, dismissAway, startDesktopLink, subscribeDesktopLink, type DesktopLinkDeps } from '../../src/utils/tai/link/desktopLink';
import { LINK } from '../../src/utils/tai/link/protocol';
import { createRemoteTai } from '../../scripts/remote/remote-tai.mjs';
import { createTiaLink } from '../../scripts/remote/tia-link.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });

/* ── the launcher's answer, as its own view() gives it ── */
const dir = mkdtempSync(join(tmpdir(), 'locai-link-panel-'));
const dev = (id: string, name: string, more: object = {}) => ({ id, name, secretHash: 'x', pairedAt: 1_000_000, lastSeenAt: null, ...more });
writeFileSync(join(dir, 'state.json'), JSON.stringify({ schema: 'locai-remote/1', enabled: true, ownerLogin: 'made.up@example.com', devices: [dev('dev-keyed', 'Made-up phone', { publicKey: { made: 'up' } }), dev('dev-old', 'Older phone'), dev('dev-gone', 'Gone phone', { revokedAt: 2_000_000 })] }));
const real = createRemoteTai({ dir, link: createTiaLink({ dir }) as never }).view() as unknown as RemoteState;
rmSync(dir, { recursive: true, force: true });
assert.ok(real.link && real.spend && Array.isArray(real.pairs) && real.blocked === null, 'the real view has the session 4 fields');
const BASE: RemoteState = { ...real, listening: true };
const view = (o: Partial<RemoteState> = {}): RemoteState => ({ ...structuredClone(BASE), ...o });
const linked = (o: Partial<NonNullable<RemoteState['link']>>): RemoteState['link'] => ({ ...BASE.link!, ...o });

let now: RemoteState = view();
const calls: Array<{ path: string; body: any; header: string | null }> = [];
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  const path = String(url).replace('/launcher/tai/remote/', ''), body = init?.body ? JSON.parse(String(init.body)) : null;
  calls.push({ path, body, header: new Headers(init?.headers).get('X-LocAI-Client') });
  if (path === 'settings' && body.remoteDailySpendCapUsd !== undefined) now = { ...now, spend: { ...now.spend!, capUsd: body.remoteDailySpendCapUsd } };
  if (path === 'pair/confirm') now = { ...now, pairs: now.pairs!.filter(p => p.id !== body.id) };
  if (path === 'devices/revoke') now = { ...now, devices: now.devices.filter(d => d.id !== body.id) };
  /* v6.9 s5: what the launcher answers for a phone's passkey (scripts/remote/remote-tai.mjs passkey/confirm, passkey/off). */
  if (path === 'passkey/confirm') {
    if (now.passkeys!.find(p => p.id === body.id)?.ask !== body.ask) return Response.json({ error: 'That phone has asked again since. Look at it once more.' }, { status: 409 });
    now = { ...now, passkeys: now.passkeys!.filter(p => p.id !== body.id), devices: body.allow ? now.devices.map(d => (d.id === body.id ? { ...d, faceId: 3_000_000 } : d)) : now.devices };
  }
  if (path === 'passkey/off') now = { ...now, devices: now.devices.map(({ faceId, ...d }) => (d.id === body.id ? d : { ...d, ...(faceId ? { faceId } : {}) })) };
  return Response.json(now);
}) as typeof fetch;
const posts = () => calls.filter(c => c.path !== 'state').map(c => [c.path, c.body]);

/* ── the 2 s timer, held here ── */
const realSet = globalThis.setInterval, realClear = globalThis.clearInterval;
const beats = new Map<number, () => void>(), /* v6.9 s5: the 4 s look for a phone that made a passkey */ looks = new Map<number, () => void>(); let beat = 0;
globalThis.setInterval = ((f: () => void, ms?: number) => (ms === 2000 || ms === 4000 ? ((ms === 2000 ? beats : looks).set(--beat, f), beat) : realSet(f, ms))) as never;
globalThis.clearInterval = ((id: any) => { if (!beats.delete(id) && !looks.delete(id)) realClear(id); }) as never;

const settle = async () => { await act(async () => { await new Promise(r => setTimeout(r, 20)); }); };
const mount = async (el: React.ReactElement, body: (host: HTMLElement) => Promise<void>) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try { await act(async () => root.render(el)); await settle(); await body(host); }
  finally { await act(async () => root.unmount()); host.remove(); }
};
const panel = (state: RemoteState, body: (host: HTMLElement) => Promise<void>) => { now = state; calls.length = 0; return mount(<TaiRemoteAccessPanel />, body); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'the control is there'); await act(async () => { el.dispatchEvent(new domWindow.Event('click', { bubbles: true })); }); await settle(); };
const button = (h: Element, text: string) => [...h.querySelectorAll('button')].find(b => b.textContent === text) as HTMLButtonElement | undefined;
const phones = (h: Element) => h.querySelector('[data-tia-link-phones]')!;
const windowStat = (h: Element) => h.querySelector('[data-tia-link-window]')!;
const named = (h: Element) => {
  assert.equal(h.querySelector('input[type="checkbox"], input[type="radio"], select'), null, 'no raw checkbox or native select');
  for (const el of h.querySelectorAll('button, input, textarea')) {
    const id = el.getAttribute('id'), label = id ? h.querySelector(`label[for="${id}"]`)?.textContent : '';
    assert.ok((el.getAttribute('aria-label') || label || el.textContent || '').trim(), `a control with no name: ${el.outerHTML.slice(0, 120)}`);
  }
};

await provesAsync({ ...C, id: 'v68813.s4.panel_phone_link_words', sourceRef: 'TaiRemoteAccessPanel.phoneLinkWords' }, async () => {
  const cases: Array<[Partial<RemoteState>, string, RegExp]> = [
    [{ enabled: false, blocked: 'on', listening: false }, 'Off', /Remote access is off/],
    [{}, 'Ready', /No phone is connected now/],
    [{ link: linked({ phones: ['dev-keyed'] }) }, 'Ready', /1 phone is connected/],
    [{ link: linked({ phones: ['dev-keyed', 'dev-old'] }) }, 'Ready', /2 phones are connected/],
    [{ blocked: 'made-up switch' }, 'Blocked', /Zero-egress is on/],
    [{ blocked: 'made-up switch', listening: false, link: linked({ error: 'Made-up stop.' }) }, 'Blocked', /Zero-egress is on/],
    [{ listening: false, link: linked({ error: 'Made-up stop.' }) }, 'Stopped', /Made-up stop\./],
    [{ listening: false }, 'Not ready', /could not open its door/],
  ];
  for (const [o, word, line] of cases) await panel(view(o), async h => {
    assert.equal(phones(h).getAttribute('data-tia-link-phones'), word);
    assert.match(phones(h).textContent!, line, word); assert.ok(phones(h).textContent!.includes(word));
    assert.equal(phoneLinkWords(now).word, word);
    named(h);
  });
});

await provesAsync({ ...C, id: 'v68813.s4.panel_pairing_words_and_both_answers', sourceRef: 'TaiRemoteAccessPanel pairs, answerPair, the 2 s reading' }, async () => {
  const waiting = { id: 'pair-made-up-1', name: 'New phone', words: ['apple', 'river', 'stone'], expiresAt: Date.now() + 300_000 };
  for (const [label, match] of [['They match', true], ['They differ', false]] as const) {
    await panel(view({ pairs: [waiting] }), async h => {
      const group = h.querySelector(`[data-remote-words="${waiting.id}"]`)!;
      assert.match(group.textContent!, /New phone wants to pair/); assert.match(group.textContent!, /apple · river · stone/);
      assert.ok(button(group, 'They match') && button(group, 'They differ'));
      assert.equal(beats.size, 1, 'read again while a phone waits'); named(h);
      await click(button(group, label));
      assert.deepEqual(posts(), [['pair/confirm', { id: waiting.id, match }]]);
      assert.equal(calls.find(c => c.path === 'pair/confirm')!.header, 'locai-app');
      assert.equal(h.querySelector('[data-remote-words]'), null); assert.equal(beats.size, 0, 'no more reading once none waits');
    });
  }
  // With a code showing, the words arrive by themselves.
  await panel(view({ pairing: { active: true, expiresAt: waiting.expiresAt } }), async h => {
    assert.equal(beats.size, 0);
    const state = globalThis.fetch;
    globalThis.fetch = (async (url: string, init?: RequestInit) => (String(url).endsWith('pair/start') ? Response.json({ code: 'MADEUP', expiresAt: waiting.expiresAt }) : state(url, init))) as typeof fetch;
    try { await click(h.querySelector('[data-remote-pair]')); } finally { globalThis.fetch = state; }
    assert.match(h.querySelector('[data-remote-code]')!.textContent!, /MADEUP/); assert.equal(beats.size, 1);
    assert.equal(h.querySelector('[data-remote-words]'), null);
    now = { ...now, pairs: [waiting] }; calls.length = 0;
    await act(async () => { [...beats.values()][0]!(); }); await settle();
    assert.deepEqual(calls.map(c => c.path), ['state']);
    assert.match(h.querySelector('[data-remote-words]')!.textContent!, /apple · river · stone/);
  });
  assert.equal(beats.size, 0, 'unmounting ends the reading');
});

await provesAsync({ ...C, id: 'v68813.s4.panel_daily_limit', sourceRef: 'TaiRemoteAccessPanel daily limit' }, async () => {
  await panel(view({ spend: { ...BASE.spend!, capUsd: 5, spentUsd: 1.25 } }), async h => {
    const spent = () => h.querySelector('[data-tia-link-spend]')!.textContent!;
    assert.match(spent(), /\$1\.25/); assert.match(spent(), /Of \$5\.00 a day\./);
    const field = h.querySelector('[data-remote-cap]') as HTMLInputElement;
    assert.equal(field.getAttribute('value') ?? field.value, '5');
    const save = () => button(field.closest('.ui-setting-row')!, 'Save')!;
    const type = async (value: string) => { const key = Object.keys(field).find(k => k.startsWith('__reactProps$'))!; await act(async () => (field as any)[key].onChange({ target: { value } })); };
    assert.equal(save().disabled, true, 'the same amount');
    for (const bad of ['', '   ', '-1', '1000.5', '5.0', 'abc']) { await type(bad); assert.equal(save().disabled, true, JSON.stringify(bad)); }
    await type('1000'); assert.equal(save().disabled, false);
    await type('2.5'); assert.equal(save().disabled, false);
    calls.length = 0; await click(save());
    assert.deepEqual(posts(), [['settings', { remoteDailySpendCapUsd: 2.5 }]]);
    assert.match(spent(), /Of \$2\.50 a day\./); assert.equal(save().disabled, true);
    await type('0'); calls.length = 0; await click(save());
    assert.deepEqual(posts(), [['settings', { remoteDailySpendCapUsd: 0 }]]);
    assert.match(spent(), /No daily limit\./);
    named(h);
  });
});

await provesAsync({ ...C, id: 'v68813.s4.panel_own_key_badge_and_remove', sourceRef: 'TaiRemoteAccessPanel paired phones' }, async () => {
  await panel(view(), async h => {
    const row = (id: string) => h.querySelector(`[data-remote-device="${id}"]`)!;
    assert.equal(row('dev-keyed').querySelector('.ui-badge')!.textContent, 'Own key');
    assert.equal(row('dev-old').querySelector('.ui-badge'), null);
    assert.equal(h.querySelector('[data-remote-device="dev-gone"]'), null, 'a removed one is not listed');
    calls.length = 0; await click(button(row('dev-old'), 'Remove'));
    assert.deepEqual(posts(), [['devices/revoke', { id: 'dev-old' }]]);
    assert.equal(row('dev-old'), null); assert.ok(row('dev-keyed'));
  });
});

await provesAsync({ ...C, id: 'v68813.s5.panel_a_phones_own_brain', sourceRef: 'TaiRemoteAccessPanel paired phones, data-remote-device-brain' }, async () => {
  await panel(view({ devices: BASE.devices.map(d => (d.id === 'dev-keyed' ? { ...d, brain: 'Made-up Paid' } : d)) }), async h => {
    const line = (id: string) => h.querySelector(`[data-remote-device="${id}"] [data-remote-device-brain]`);
    assert.match(line('dev-keyed')!.textContent!, /Made-up Paid/); assert.equal(line('dev-old'), null);
    // v6.8.8.13 s5: a phone's turn carries the conversation before it, the Mac's messages included, so the line says so and no longer
    // says that what is said here does not go.
    assert.equal(line('dev-keyed')!.textContent, 'Its own messages go to Made-up Paid, with the conversation before them, within the daily limit. The brain you chose here stays as it is.');
    assert.doesNotMatch(h.textContent!, /Yours here do not/);
    named(h);
  });
});

await provesAsync({ ...C, id: 'v68813.s4.panel_older_launcher', sourceRef: 'TaiRemoteAccessPanel with none of blocked, spend, pairs, link' }, async () => {
  const old = view(); delete old.blocked; delete old.spend; delete old.pairs; delete old.link; old.devices = old.devices.map(({ keyed: _k, ...d }) => d);
  await panel(old, async h => {
    assert.equal(h.querySelector('[role="alert"]'), null);
    assert.equal(phones(h).getAttribute('data-tia-link-phones'), 'Ready');
    assert.equal(h.querySelector('[data-remote-cap]'), null); assert.equal(h.querySelector('[data-tia-link-spend]'), null);
    assert.doesNotMatch(h.textContent!, /Daily limit|Spent by phone|undefined|NaN/);
    assert.equal(h.querySelector('[data-remote-words]'), null); assert.ok(h.querySelector('[data-remote-device="dev-old"]')); assert.equal(beats.size, 0);
    named(h);
  });
});

/* ── v6.9 s5: a phone's passkey for bookings ── */
const F = { claim: undefined as never, evidence: 'production-mount' as const, sourceRef: 'TaiRemoteAccessPanel passkeys, faceId' };
const asking = [{ id: 'dev-keyed', name: 'Made-up phone', ask: 'made-up-ask-1', expiresAt: Date.now() + 300_000 }];
const badges = (h: Element, id: string) => [...h.querySelectorAll(`[data-remote-device="${id}"] .ui-badge`)].map(b => b.textContent);

await provesAsync({ ...F, id: 'v69.s5.face.panel_the_question_names_the_phone_and_both_answers' }, async () => {
  for (const [label, allow] of [['Allow it', true], ['No', false]] as const) {
    await panel(view({ passkeys: asking }), async h => {
      const group = h.querySelector('[data-remote-passkey="dev-keyed"]')!;
      assert.equal(group.querySelector('strong')!.textContent, 'Made-up phone');
      assert.equal(group.getAttribute('aria-label'), 'Face ID on Made-up phone');
      assert.match(group.textContent!, /asks to approve bookings with Face ID/); assert.match(group.textContent!, /passcode stand in/); assert.match(group.textContent!, /Payments, .* stay here/);
      assert.deepEqual(badges(h, 'dev-keyed'), ['Own key'], 'nothing is on before he says'); named(h);
      calls.length = 0; await click(button(group, label));
      assert.deepEqual(posts(), [['passkey/confirm', { id: 'dev-keyed', ask: 'made-up-ask-1', allow }]], 'with the question he was shown');
      assert.equal(calls.find(c => c.path === 'passkey/confirm')!.header, 'locai-app');
      assert.equal(h.querySelector('[data-remote-passkey]'), null);
      assert.deepEqual(badges(h, 'dev-keyed'), allow ? ['Own key', 'Bookings with Face ID'] : ['Own key']);
    });
  }
});

await provesAsync({ ...F, id: 'v69.s5.face.panel_an_answer_to_an_older_question_turns_nothing_on' }, async () => {
  await panel(view({ passkeys: asking }), async h => {
    const group = () => h.querySelector('[data-remote-passkey="dev-keyed"]')!;
    now = { ...now, passkeys: [{ ...asking[0]!, ask: 'made-up-ask-2' }] };   // the phone asked again; this panel has not read it
    calls.length = 0; await click(button(group(), 'Allow it'));
    assert.deepEqual(posts(), [['passkey/confirm', { id: 'dev-keyed', ask: 'made-up-ask-1', allow: true }]]);
    assert.deepEqual(badges(h, 'dev-keyed'), ['Own key']); assert.ok(group(), 'the newer question stands');
    calls.length = 0; await click(button(group(), 'Allow it'));
    assert.deepEqual(posts(), [['passkey/confirm', { id: 'dev-keyed', ask: 'made-up-ask-2', allow: true }]]);
    assert.deepEqual(badges(h, 'dev-keyed'), ['Own key', 'Bookings with Face ID']);
  });
});

await provesAsync({ ...F, id: 'v69.s5.face.panel_badge_and_turn_face_id_off' }, async () => {
  await panel(view({ devices: BASE.devices.map(d => (d.id === 'dev-keyed' ? { ...d, faceId: 3_000_000 } : d)) }), async h => {
    const row = (id: string) => h.querySelector(`[data-remote-device="${id}"]`)!;
    assert.deepEqual(badges(h, 'dev-keyed'), ['Own key', 'Bookings with Face ID']); assert.ok(button(row('dev-keyed'), 'Turn Face ID off'));
    assert.equal(button(row('dev-old'), 'Turn Face ID off'), undefined, 'not for a phone without it'); assert.equal(looks.size, 0, 'no phone could ask, so none is looked for');
    named(h); calls.length = 0; await click(button(row('dev-keyed'), 'Turn Face ID off'));
    assert.deepEqual(posts(), [['passkey/off', { id: 'dev-keyed' }]]);
    assert.deepEqual(badges(h, 'dev-keyed'), ['Own key']); assert.equal(button(row('dev-keyed'), 'Turn Face ID off'), undefined);
  });
});

await provesAsync({ ...F, id: 'v69.s5.face.panel_a_waiting_phone_appears_without_refresh' }, async () => {
  await panel(view(), async h => {
    assert.equal(h.querySelector('[data-remote-passkey]'), null);
    assert.equal(looks.size, 1, 'it looks while a paired phone could ask');
    now = { ...now, passkeys: asking }; calls.length = 0;
    await act(async () => { [...looks.values()][0]!(); }); await settle();
    assert.deepEqual(calls.map(c => c.path), ['state']);
    assert.match(h.querySelector('[data-remote-passkey="dev-keyed"]')!.textContent!, /Made-up phone/);
  });
  assert.equal(looks.size, 0, 'unmounting ends the looking');
});

/* ── this window's line, over a scripted socket ── */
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
const start = (where: () => Promise<{ url: string; protocols: string[] } | null>) => startDesktopLink(deps, { WebSocketImpl: Fake as never, where, composer: false, times: { backFirst: 60_000, backMost: 60_000 } });
const ready = async () => { await settle(); assert.equal(desktopLink().status.state, 'ready'); };

await provesAsync({ ...C, id: 'v68813.s4.panel_this_windows_link', sourceRef: 'TaiRemoteAccessPanel.windowLinkWords over desktopLink()' }, async () => {
  assert.equal(windowLinkWords({ state: 'refused', why: 'auth' }).word, 'Not connected');
  await panel(view(), async h => {
    const reads = (state: string, word: string, line: RegExp) => { assert.equal(windowStat(h).getAttribute('data-tia-link-window'), state); assert.ok(windowStat(h).textContent!.includes(word), word); assert.match(windowStat(h).textContent!, line); };
    reads('off', 'Off', /TIA is not running in this window/);
    let end = () => {};
    await act(async () => { end = start(async () => null); }); await settle();
    reads('waiting', 'Not connected', /launcher did not answer/);
    await act(async () => end()); await settle(); reads('off', 'Off', /not running/);
    await act(async () => { end = start(async () => ({ url: 'ws://made-up', protocols: [] })); }); await ready();
    reads('ready', 'Connected', /never leaves your Mac/);
    await act(async () => end()); await settle();
  });
});

// Gate Z.0.1: the card is now what her away neuron opens (v68813-z0-away-neuron.tsx mounts it there); here it is fed from the store.
const Away = () => { const v = React.useSyncExternalStore(subscribeDesktopLink, desktopLink, desktopLink); return <TaiAwayTurns away={v.away} notices={v.awayNotices} onClose={() => {}} onSeen={dismissAway} />; };

await provesAsync({ ...C, id: 'v68813.s4.panel_away_turns_and_got_it', sourceRef: 'TaiAwayTurns over desktopLink().away' }, async () => {
  localStorage.clear();
  const t0 = Date.now() - 60_000;
  const turn = (i: number, more: object = {}) => ({ id: `turn-made-up-000${i}`, role: i % 2 ? 'assistant' : 'user', text: `made-up words ${i}`, at: t0 + i * 1000, where: 'home', done: true, ...more });
  const snapshot = (turns: unknown[], notices: unknown[] = []) => ({ turns, notices, needs: [], approvals: [], chrome: { awake: true, capabilities: [] }, floor: { holder: 'mac' }, state: {} });
  const open = async () => { let end = () => {}; await act(async () => { end = start(async () => ({ url: 'ws://made-up', protocols: [] })); }); await ready(); return end; };
  const tell = async (body: unknown) => { await act(async () => lines.at(-1)!.say('snapshot', body)); await settle(); };
  await mount(<div><Away /></div>, async h => {
    const rows = () => [...h.querySelectorAll('[data-tai-away-turn]')];
    assert.equal(h.querySelectorAll('li, button').length, 0, 'nothing when there is nothing');
    let end = await open();
    try {
      await tell(snapshot([]));
      assert.equal(h.querySelectorAll('li, button').length, 0);
      await tell(snapshot([turn(0), turn(1, { cancelled: true })]));
      assert.deepEqual(rows().map(r => [r.getAttribute('data-tai-away-turn'), r.getAttribute('data-who')]), [['user', 'You'], ['assistant', 'TAI']]);
      assert.match(rows()[0]!.textContent!, /^You made-up words 0$/); assert.match(rows()[1]!.textContent!, /^TIA made-up words 1 stopped$/);
      assert.equal(h.querySelector('.tai-drawer-pitch')!.textContent, 'While LocAI was closed'); assert.doesNotMatch(h.textContent!, /earlier/);
      await tell(snapshot([0, 1, 2, 3, 4, 5, 6, 7].map(i => turn(i))));
      assert.equal(AWAY_SHOWN, 6); assert.equal(rows().length, 6);
      assert.deepEqual(rows().map(r => r.querySelector('span')!.textContent), [2, 3, 4, 5, 6, 7].map(i => `made-up words ${i}`));
      assert.match(h.querySelector('[data-tai-away-since]')!.textContent!, /2 earlier in Activity/);
      named(h);
      await click(button(h, 'Got it'));
      assert.equal(h.querySelectorAll('li, button').length, 0); assert.equal(desktopLink().away.length, 0);
      assert.equal(localStorage.getItem('locai:tia-link:away-seen:v1'), String(t0 + 7000));
      await tell(snapshot([0, 1, 2, 3, 4, 5, 6, 7].map(i => turn(i))));
      assert.equal(h.querySelectorAll('li, button').length, 0, 'the same news on the same line stays cleared');
      await act(async () => end()); end = await open();
      await tell(snapshot([turn(6), turn(7)]));
      assert.equal(h.querySelectorAll('li, button').length, 0, 'and on the next line');
      await tell(snapshot([turn(7), turn(8)]));
      assert.deepEqual(rows().map(r => r.querySelector('span')!.textContent), ['made-up words 8'], 'only what is newer');
    } finally { await act(async () => end()); await settle(); }
  });
});

globalThis.setInterval = realSet; globalThis.clearInterval = realClear;
finishEvidenceSuite('v6.8.8.13 s4 Gate C2 mounted — the Remote access panel’s TIA Link lines and what was said while LocAI was closed');
