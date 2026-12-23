// v6.8.8.11 session 5, Gates C2 and C3, mounted. Abilities' four rooms lose nothing the ten tabs could switch, a source's three
// answers stand in one row and are the real switches, and the Memory page works against the real launcher memory store
// (topics, links, pins, the Briefing Card, past conversations, the log, habits, export, prune, forget). The launcher's consent
// ledger, the Mac's readers, her standing settings and her habits are made-up stand-ins over the real client modules; a
// stand-in takes what the Mac may do from the declared capabilities and lists no operations of its own. No model, no Mac, no
// network beyond loopback. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCapabilitiesWorkspace } from '../../src/components/TaiCapabilitiesWorkspace';
import { TaiAllowed } from '../../src/components/TaiAllowed';
import { TaiKeepSettings } from '../../src/components/TaiKeepSettings';
import { TaiMemoryPanel } from '../../src/components/TaiMemoryPanel';
import { OVERVIEW_MASTERS, ZERO_EGRESS_DIMS_LINE } from '../../src/components/TaiControls';
import { ALWAYS_LOCKED } from '../../src/components/handsLock';
import { inTopList, ledgerOf } from '../../src/components/TaiCapabilityRow';
import { DECLARED_CAPABILITIES } from '../../src/utils/tai/capabilities/declared';
import { masterOf } from '../../src/utils/tai/capabilities/controls';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import { setMemoryTransportForTests, memoryList, briefingGet, handoverPut } from '../../src/utils/tai/memory/client';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS, loadCloudPrefs, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { capabilitySwitchOn, loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import { loadPaidSight, ZERO_EGRESS_OFF_LINE } from '../../src/utils/tai/brains/paidSight';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const until = async (f: () => boolean, label: string) => { for (let i = 0; i < 200 && !f(); i++) await settle(20); assert.ok(f(), label); };
const q = (sel: string, w: ParentNode = document) => w.querySelector(sel) as HTMLElement | null, qa = (sel: string, w: ParentNode = document) => [...w.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null | undefined) => { assert.ok(el, 'the control is there'); await act(async () => { (el as HTMLElement).click(); await new Promise(r => setTimeout(r, 50)); }); await settle(30); };
const type = async (el: Element | null, value: string) => { assert.ok(el); const k = Object.keys(el).find(x => x.startsWith('__reactProps$'))!; await act(async () => { (el as unknown as Record<string, { onChange: (e: unknown) => void }>)[k]!.onChange({ target: { value } }); }); };
const submit = async (el: Element | null) => { const f = el!.closest('form')!; const k = Object.keys(f).find(x => x.startsWith('__reactProps$'))!; await act(async () => { (f as unknown as Record<string, { onSubmit: (e: unknown) => void }>)[k]!.onSubmit({ preventDefault() {} }); await new Promise(r => setTimeout(r, 50)); }); await settle(30); };
const button = (label: string | RegExp, w: ParentNode = document) => qa('button', w).find(b => (typeof label === 'string' ? b.textContent === label : label.test(b.textContent ?? '')));
const mount = async (node: React.ReactElement) => { const host = document.createElement('div'); document.body.append(host); const root = createRoot(host); await act(async () => { root.render(node); await new Promise(r => setTimeout(r, 100)); }); await settle(80); return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } }; };

/* ───────── the Mac, made up ───────── */
const armed = new Map<string, Record<string, unknown>>(), calls: string[] = [];
const arm = (id: string, extra: Record<string, unknown> = {}) => armed.set(id, extra);
const frame = (result: unknown) => new Response(`${JSON.stringify({ t: 'result', result })}\n`);
setNativeTransportForTests((async (input: string, init?: RequestInit) => {
  const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : {};
  if (url.endsWith('/consent/arm')) { calls.push(`arm:${body.capability}`); arm(body.capability, { ...(body.scopes ? { scopes: body.scopes } : {}), ...(body.accounts ? { accounts: body.accounts } : {}), ...(body.exclude ? { exclude: body.exclude } : {}) }); return Response.json({ ok: true, standing: true }); }
  if (url.endsWith('/consent/disarm')) { calls.push(`disarm:${body.capability}`); return Response.json({ ok: true, wasArmed: armed.delete(body.capability) }); }
  if (url.endsWith('/tai/native/consent')) return Response.json({ capabilities: [...armed].map(([id, x]) => ({ id, kind: 'standing', standing: true, armed: true, canStand: true, ...x })), log: [] });
  if (url.endsWith('/tai/native/invoke')) {
    if (body.module === 'reminders' && body.op === 'lists') return frame({ lists: [{ id: 'l1', name: 'Errands', open: 3 }] });
    if (body.module === 'mail' && body.op === 'accounts') return frame({ accounts: [{ id: 'acct-a', name: 'Home', kind: 'icloud', supported: true, enabled: true }] });
    if (body.module === 'calendar' && body.op === 'calendars') return frame({ calendars: [{ id: 'c1', name: 'Work', account: 'iCloud' }] });
  }
  return Response.json({}, { status: 404 });
}) as typeof fetch);
let standing: Record<string, unknown> = { seeApps: true, speakUp: 'important', quietHours: null, idleWork: true };
setStandingTransportForTests((async (input: string, init?: RequestInit) => {
  if (!String(input).endsWith('/standing/prefs')) return new Response('{}', { status: 404 });
  if (init?.method === 'POST') standing = { ...standing, ...JSON.parse(String(init.body)) };
  return Response.json(standing);
}) as typeof fetch);
const habits = [{ id: 'h1', text: 'Keep answers short when he is mixing.', category: null, seat: 'deep', at: 1_700_000_000_000, proven: false, changeId: 'ch-1', reason: 'He cut you off twice.', evidence: { conversations: 2, turns: 3 }, watch: { seen: 4, of: 25 } },
  { id: 'h2', text: 'Say the time the short way.', category: null, seat: 'apple', at: 1_700_000_000_000, proven: true, changeId: 'ch-2', reason: null, evidence: null, watch: { seen: 25, of: 25 } }];
const habitCalls: string[] = [];
setSleepTransportForTests((async (input: string, init?: RequestInit) => {
  const path = String(input).replace('/launcher/tai/sleep/', ''), body = init?.body ? JSON.parse(String(init.body)) : {};
  if (path === 'habits') return Response.json({ rev: 1, watchTurns: 25, habits });
  if (path === 'undo' || path === 'habit-delete') { habitCalls.push(`${path}:${body.changeId}`); const i = habits.findIndex(h => h.changeId === body.changeId); if (i >= 0) habits.splice(i, 1); return Response.json({ ok: true }); }
  return Response.json({}, { status: 404 });
}) as typeof fetch);
globalThis.fetch = (async () => Response.json({}, { status: 404 })) as typeof fetch;

// What the Mac's modules may do is not listed here: each is ready, and its operations are left to the declared capabilities.
const MODULES = [...new Set(DECLARED_CAPABILITIES.flatMap(c => (c.readinessFrom.kind === 'native' ? [c.readinessFrom.module] : [])))];
const inputs = (): ResolverInputs => ({ asOf: 1_900_000_000_000, native: { apps: { senses: { state: 'ready', modules: MODULES.map(id => ({ id, version: '1', operations: [], readiness: 'ready', readinessReason: '', permission: { [id]: 'granted' } })) } } } as never,
  consent: { capabilities: [...armed.keys()].map(id => ({ id, kind: 'standing', armed: true, standing: true, canStand: true })) } as never, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: { 'TAI Save to Notes': true, 'TAI Read Note': true, 'TAI Cloud': true, 'TAI ChatGPT': false }, navigator: true });
const fresh = () => { localStorage.clear(); resetShortcutPrefsForTests(); resetDispatcherForTests(); setDispatchInputsForTests(inputs); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); armed.clear(); calls.length = 0; };

const workspace = (first?: string) => <TaiCapabilitiesWorkspace first={first} allowed={<TaiAllowed />} keep={<TaiKeepSettings />} minutes={<div data-made-up-minutes>Minutes settings</div>} />;
const room = async (h: ParentNode, label: string) => { await click(qa('.tai-ability-tabs [role="tab"]', h).find(t => t.textContent === label)); await settle(80); };
const row = (h: ParentNode, id: string) => q(`[data-tai-capability="${id}"]`, h)!;
const rowSwitch = (h: ParentNode, id: string) => q('.tai-source-on [role="switch"]', row(h, id));

try {
  await provesAsync({ ...C, id: 'v68811.s5.c2.nothing_is_lost_in_four_rooms_and_nothing_is_there_twice', sourceRef: 'TaiCapabilitiesWorkspace → TaiControls, TaiCapabilitiesView, TaiReadersPanel' }, async () => {
    fresh();
    for (const l of ['calendar-read', 'reminders-read', 'desktop-finder', 'desktop-browser']) arm(l);
    for (const id of ['sense.desktop.finder', 'sense.desktop.browser']) setCapabilitySwitch(id, true);
    const m = await mount(workspace());
    try {
      assert.deepEqual(qa('.tai-ability-tabs [role="tab"]', m.host).map(t => t.textContent), ['Overview', 'Permissions & Sources', 'Hands & Guardrails', 'Automations & Retention']);
      // Overview: every master, once; no brain choice, no capability card
      assert.deepEqual(qa('[data-tai-control-master]', m.host).map(c => c.dataset.taiControlMaster), [...OVERVIEW_MASTERS]);
      for (const id of OVERVIEW_MASTERS) assert.equal(qa('[data-tai-control-switch]', q(`[data-tai-control-master="${id}"]`, m.host)!).length, masterOf(id).switches.length, `${id}: every switch a pill`);
      assert.ok(q('[data-tai-learns-link]', m.host), 'what she learns is a link to Check-up');
      assert.ok(q('[data-tai-quiet-hours-line]', m.host), 'quiet hours of the microphone');
      const brain = () => assert.equal(qa('[data-tai-seat-pill]').length + qa('[aria-label*="Deep brain"]').filter(e => e.getAttribute('role') === 'radiogroup').length, 0, 'no Deep brain choice in Abilities');
      brain();
      const seen: string[] = [];
      const collect = () => { brain(); for (const r of qa('[data-tai-capability]', m.host)) if (!r.dataset.taiMailAccount) seen.push(r.dataset.taiCapability!); };

      await room(m.host, 'Permissions & Sources'); collect();
      await until(() => !!q('[data-tai-mail-account="acct-a"]', m.host) && !!q('[data-tai-calendar="c1"]', m.host), 'the Mac\'s accounts and calendars');
      assert.ok(q('[data-tai-reader-list="l1"]', m.host), 'the reminder lists as pills');
      for (const id of ['sense.desktop.finder', 'sense.desktop.browser']) assert.ok(q('[data-tai-permission-test-run], [data-tai-permission-test]', row(m.host, id)), `${id}: Test permission`);
      assert.ok(q('[data-tai-shelf]', m.host), 'the Shelf');
      assert.ok(q('[data-tai-minutes-settings-open]', m.host), 'minutes settings');
      await click(q('[data-tai-minutes-settings-open]', m.host)); assert.ok(q('[data-made-up-minutes]'), 'they open');
      await click(rowSwitch(m.host, 'sense.spotlight.search')); assert.ok(q('[data-tai-folders-choose]') && q('[data-tai-folders]'), 'folder choosing'); await click(q('[data-tai-folders-cancel]'));

      await room(m.host, 'Hands & Guardrails'); collect();
      for (const a of ['data-tai-typing-pill', 'data-tai-pressing-pill', 'data-tai-never-touch', 'data-tai-never-touch-add']) assert.ok(q(`[${a}]`, m.host), a);
      const locked = q('[data-tai-always-locked]', m.host)!; assert.ok(locked.textContent!.includes(ALWAYS_LOCKED), 'the always-locked line');
      assert.equal(qa('[role="switch"], button, input', locked).length, 0, 'and it is not a control');

      await room(m.host, 'Automations & Retention');
      await until(() => !!q('[data-tai-allowed-row="apps"]', m.host), 'what she does on her own');
      for (const id of ['apps', 'speak-up', 'quiet-hours', 'idle-work', 'hub-limits', 'hub-per-job', 'hub-per-day']) assert.ok(q(`[data-tai-allowed-row="${id}"]`, m.host), id);
      for (const g of ['automations', 'own', 'hub', 'shortcuts', 'keep', 'advanced']) assert.ok(q(`[data-tai-ability-group="${g}"]`, m.host), g);
      assert.ok(q('[data-tai-ability-group="keep"] .ui-card', m.host), 'the keep cards'); assert.ok(q('[data-tai-sleep-link]', m.host));
      assert.equal(row(m.host, 'hub.escalate').dataset.enabled, 'off', 'the Hub row, off by default');
      assert.equal(q('[data-tai-let-tai-decide]', m.host), null, 'the tuner\'s switches wait for Advanced');
      await click(q('[data-tai-advanced-toggle]', m.host));
      for (const a of ['data-tai-let-tai-decide', 'data-tai-mac-command-pills', 'data-tai-music-library-pill', 'data-tai-deep-fallback', 'data-tai-capability="retrieval.governor-advice"']) assert.ok(q(`[${a}]`, m.host), a);
      collect();

      // one row per capability, and every declared switch is reachable
      assert.deepEqual(seen.filter((x, i) => seen.indexOf(x) !== i), [], 'no capability twice across the rooms');
      const mail = DECLARED_CAPABILITIES.filter(c => c.switchFrom !== 'not-switchable' && !inTopList(c.id) && !seen.includes(c.id) && ledgerOf(c.id) !== 'mail-read').map(c => c.id);
      assert.deepEqual(mail, [], 'every declared switch has its row');
      for (const id of ['sense.reminders.read', 'sense.contacts.read', 'browser.open']) assert.ok(seen.includes(id), `${id}: the row of its consent`);
      assert.doesNotMatch(document.body.textContent ?? '', /Brains & Hub|Abilities › This Mac/);
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v68811.s5.c2.one_row_holds_on_ask_first_and_cloud_may_see_and_each_is_the_real_switch', sourceRef: 'TaiCapabilityRow SourceRow; TaiPaidSight CloudMaySee; controls.ts see:*' }, async () => {
    fresh();
    const m = await mount(workspace('accounts'));
    try {
      const r = () => row(m.host, 'sense.calendar.read');
      assert.equal(rowSwitch(m.host, 'sense.calendar.read')!.getAttribute('aria-checked'), 'false');
      await click(rowSwitch(m.host, 'sense.calendar.read')); assert.ok(calls.includes('arm:calendar-read'), 'the real consent route'); assert.equal(capabilitySwitchOn('sense.calendar.read'), true);
      assert.equal(q(':scope > .tai-source-on [role="switch"]', r())!.getAttribute('aria-checked'), 'true');
      assert.ok(q(':scope > .tai-source-runs [role="radiogroup"]', r()), 'Asks first / On her own beside it');
      await click(q('.tai-source-runs [data-segment="ask"]', r())); assert.equal(q('.tai-source-runs [aria-checked="true"]', r())!.dataset.segment, 'ask');
      const cloud = () => q(':scope > .tai-source-cloud [data-tai-cloud-may-see="calendar"]', r())!;
      assert.ok(cloud(), 'Cloud may see, in the same row'); assert.equal(cloud().getAttribute('aria-checked'), 'false');
      await click(cloud()); assert.equal(loadPaidSight().calendar, true);
      await room(m.host, 'Overview');
      const pill = () => q('[data-tai-control-master="cloud-see"] [data-tai-control-switch="see:calendar"]', m.host)!;
      assert.equal(pill().getAttribute('aria-pressed'), 'true', 'the same setting as its pill on Overview');
      await click(pill()); assert.notEqual(loadPaidSight().calendar, true);
      // Zero-egress on: turning one on in its row turns Zero-egress off and says so
      await click(q('[data-tai-control-master="zero-egress"] .ui-card-head [role="switch"]', m.host)); assert.equal(loadCloudPrefs().zeroEgress, true);
      assert.equal(q('[data-tai-cloud-dimmed-line]', m.host)!.textContent, ZERO_EGRESS_DIMS_LINE);
      await room(m.host, 'Permissions & Sources');
      await click(cloud()); assert.equal(loadCloudPrefs().zeroEgress, false); assert.equal(loadPaidSight().calendar, true);
      assert.equal(q('[data-tai-paid-sight-zero]', r())!.textContent, ZERO_EGRESS_OFF_LINE);
      // a source with no cloud switch says it stays here
      const stays = q('.tai-source-cloud', row(m.host, 'mac.app.open'))!;
      assert.equal(stays.textContent, 'Stays here'); assert.equal(q('[role="switch"]', stays), null);
      await click(rowSwitch(m.host, 'sense.calendar.read')); assert.ok(calls.includes('disarm:calendar-read')); assert.equal(capabilitySwitchOn('sense.calendar.read'), false);
    } finally { await m.unmount(); }
    const o = await mount(workspace('cloud nonsense'));
    try { assert.ok(q('[data-tai-control-master="cloud-see"]', o.host), 'an unknown name opens Overview'); } finally { await o.unmount(); }
  });

  /* ───────── Memory, the real store ───────── */
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : undefined), platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; try { if (!(await tai.handle(url, req, json, res))) json(404, {}); } catch (e) { json(500, { error: (e as Error).message }); } });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port;
  const net = (await import('node:http'));
  const paths: string[] = [];
  const toLauncher = ((input: string, init?: RequestInit) => { paths.push(`${init?.method ?? 'GET'} ${String(input).replace('/launcher/tai/memory/', '')}`); return new Promise<Response>((res, rej) => {
    const u = new URL(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`));
    const rq = net.request(u, { method: init?.method ?? 'GET', headers: init?.headers as Record<string, string> }, x => { const b: Buffer[] = []; x.on('data', d => b.push(d)); x.on('end', () => res(new Response(Buffer.concat(b), { status: x.statusCode, headers: { 'Content-Type': 'application/json' } }))); });
    rq.on('error', rej); if (init?.body) rq.write(String(init.body)); rq.end(); }); }) as typeof fetch;
  setMemoryTransportForTests(toLauncher);
  type Put = { put: (m: Record<string, unknown>, o?: Record<string, unknown>) => { memory: { id: string } } };
  const store = tai.memory() as unknown as Put;
  const put = (text: string, o: Record<string, unknown> = {}) => store.put({ text, kind: 'fact', source: 'owner', sourceRefs: [], ...o }).memory.id;
  const mix = put('Mixing happens in Logic Pro on the laptop.', { labels: ['mixing'] }), jar = put('The preserving jars are on the kitchen shelf.', { source: 'imported', sourceRefs: ['browser:memory.md#1'] });
  const mac = store.put({ text: 'The owner is on the sixteen gigabyte MacBook.', kind: 'fact', source: 'tai-noticed', category: 'about-you', why: 'You mentioned it.', sourceRefs: ['turn:u1'] }, { by: 'noticer' }).memory.id;
  const talk = store.put({ text: 'Talked through the projector: decided on a short throw.', kind: 'episode', source: 'tai-noticed', createdAt: Date.UTC(2026, 3, 6, 15), labels: ['projector'], why: 'A summary of a past conversation.', sourceRefs: ['transcript:s1'] }, { by: 'noticer' }).memory.id;
  const gone = put('A line that will be deleted about the old amplifier.'); (tai.memory() as unknown as { remove: (id: string) => unknown }).remove(gone);
  await handoverPut({ schema: 'locai-tai-handover/1', writtenAt: Date.now(), by: 'template', sections: { about: [{ text: 'Mixes in Logic Pro.' }], inProgress: [], lately: [] } });
  const live = async () => (await memoryList()).filter(x => x.kind !== 'episode');
  const rows = (h: ParentNode) => qa('[data-memory-list] [data-memory]', h).map(r => r.dataset.memory!);
  const chip = (h: ParentNode, id: string) => q(`[data-chip="${id}"]`, h);
  const pick = async (h: ParentNode, id: string) => click(q(`[data-memory="${id}"] button`, h));
  const view = async (h: ParentNode, label: string) => click(qa('.tmem-tabs [role="tab"]', h).find(t => t.textContent === label));
  try {
    await provesAsync({ ...C, id: 'v68811.s5.c3.what_tia_knows_is_one_list_beside_an_inspector_over_the_real_store', sourceRef: 'TaiMemoryPanel → memory/client → /tai/memory/{list,search,labels,links,pin,put,remove}' }, async () => {
      const m = await mount(<TaiMemoryPanel />);
      try {
        await until(() => !!q('[data-memory-list]', m.host), 'read');
        assert.deepEqual(qa('.tmem-tabs [role="tab"]', m.host).map(t => t.textContent), ['What TIA knows', 'Past conversations', 'Manage & export']);
        assert.deepEqual([...rows(m.host)].sort(), (await live()).map(x => x.id).sort(), 'every live memory that is not a conversation');
        await click(chip(m.host, 'noticed')); assert.deepEqual(rows(m.host), [mac]);
        await click(chip(m.host, 'core')); assert.deepEqual(rows(m.host), [mix]);
        await click(chip(m.host, 'pinned')); assert.deepEqual(rows(m.host), []);
        await click(chip(m.host, 'all'));
        await click(q('[data-tai-topic="mixing"]', m.host)); assert.deepEqual(rows(m.host), [mix]); await click(q('[data-tai-topic="mixing"]', m.host));
        const search = q('input[aria-label="Search TIA memory"]', m.host)!;
        await type(search, '#mixing'); await submit(search); assert.deepEqual(rows(m.host), [mix], '#topic in the search');
        await click(button('Show all', m.host));
        await type(search, 'preserving jars'); await submit(search); await until(() => rows(m.host).length === 1 && rows(m.host)[0] === jar, 'found by words');
        await click(button('Show all', m.host));

        await pick(m.host, mix);
        const insp = () => q(`[data-tai-memory-inspector="${mix}"]`, m.host)!;
        assert.equal(q('[data-tai-memory-full]', insp())!.textContent, 'Mixing happens in Logic Pro on the laptop.');
        await type(q('[data-tai-topic-draft]', insp()), '#studio'); await submit(q('[data-tai-topic-draft]', insp()));
        await until(() => !!q('[data-tai-topic-remove="studio"]', insp()), 'added through the labels route');
        assert.ok(paths.includes('POST labels')); assert.ok(q('[data-tai-topics-locked]', insp()), 'Locked: his');
        await click(q('[data-tai-topic-remove="studio"]', insp())); await until(() => !q('[data-tai-topic-remove="studio"]', insp()), 'taken off');

        const linked = async () => (await live()).find(x => x.id === mix)!.relatedIds ?? [];
        await click(q('[data-tai-link-open]', insp())); await click(q(`[data-tai-link-add="${jar}"]`, insp()));
        await until(() => !!q(`[data-tai-link="${jar}"]`, insp()), 'linked'); assert.ok((await linked()).includes(jar));
        // v6.8.8.11 Gate Z.0 (rule 19): a link he added himself is already his, so it says so and asks nothing (v68811-z0-memory-ui.tsx confirms one LocAI made)
        assert.ok(q(`[data-tai-link-confirmed="${jar}"]`, insp()), 'his own link reads Confirmed'); assert.equal(q(`[data-tai-link-confirm="${jar}"]`, insp()), null);
        await click(q(`[data-tai-link-remove="${jar}"]`, insp())); await until(() => !q(`[data-tai-link="${jar}"]`, insp()), 'unlinked'); assert.ok(!(await linked()).includes(jar));

        const inCard = async () => (await briefingGet())!.sections.core.filter(l => l.pinnedMemory).map(l => l.key);
        await click(q('[data-tai-memory-pin]', insp())); await until(() => q('[data-tai-memory-pin]', insp())!.textContent === 'Unpin', 'pinned');
        assert.deepEqual(await inCard(), [`memory:${mix}`], 'pinning puts it on the Briefing Card');
        await click(chip(m.host, 'pinned')); assert.deepEqual(rows(m.host), [mix]); await click(chip(m.host, 'all'));
        await click(q('[data-tai-memory-pin]', insp())); await until(() => q('[data-tai-memory-pin]', insp())!.textContent === 'Pin to Briefing', 'unpinned'); assert.deepEqual(await inCard(), []);

        await click(q('[data-tai-memory-add-open]', m.host)); await type(q('[data-tai-memory-add] textarea', m.host), 'The studio chair squeaks.'); await click(q('[data-tai-memory-add-go]', m.host));
        await until(() => /chair squeaks/.test(q('[data-memory-list]', m.host)!.textContent!), 'added');
        const chair = (await live()).find(x => /chair/.test(x.text))!.id;
        await pick(m.host, chair); await click(q(`[data-tai-memory-inspector="${chair}"] [data-tai-memory-delete]`, m.host));
        await until(() => !rows(m.host).includes(chair), 'deleted'); assert.ok(!(await memoryList({ includeDeleted: true })).some(x => /chair/.test(x.text)), 'its words are gone');
      } finally { await m.unmount(); }
    });

    await provesAsync({ ...C, id: 'v68811.s5.c3.the_briefing_card_is_seen_and_edited_beside_the_inspector_with_her_note_as_one_line_under_it', sourceRef: 'TaiMemoryPanel → TaiBriefingCard → /tai/memory/briefing; TaiHandoverNote' }, async () => {
      const m = await mount(<TaiMemoryPanel />);
      try {
        await until(() => !!q('[data-memory-list]', m.host), 'read');
        // v6.8.8.11 Gate Z.0 (rule 19): the card stands in its own pane; on a narrower page its button gives it the inspector's place
        const card = () => q('.tmem-brief [data-tai-briefing]', m.host)!, open = () => q('[data-tai-memory-view="knows"]', m.host)!.getAttribute('data-briefing-open');
        assert.ok(card()); assert.equal(open(), 'no');
        await click(q('[data-tai-briefing-toggle]', m.host)); assert.equal(open(), 'yes'); assert.match(q('[data-tai-briefing-budget]', card())!.textContent!, /About \d+ of 250 tokens/);
        const line = () => q(`[data-tai-briefing-line="memory:${mix}"]`, card())!;
        await click(q('[data-tai-briefing-edit]', line())); await type(q('textarea', line()), 'Mixing is in Logic, always.'); await click(q('[data-tai-briefing-save]', line()));
        await until(() => /Mixing is in Logic, always\./.test(line()?.textContent ?? ''), 'saved');
        assert.equal((await briefingGet())!.sections.core.find(l => l.key === `memory:${mix}`)!.text, 'Mixing is in Logic, always.', 'kept word for word');
        assert.equal(q('[data-tai-briefing-pin]', line())!.textContent, 'Let LocAI write it');
        await click(q('[data-tai-briefing-pin]', line())); await until(() => /Logic Pro on the laptop/.test(line()?.textContent ?? ''), 'LocAI makes it again');
        assert.ok(q('[data-tai-briefing-handover] [data-tai-handover-open]', card()) && q('[data-tai-briefing-rewrite]', card()), 'her note\'s pill and Rewrite now under it');
        assert.equal(q('[data-tai-handover]', m.host), null, 'its own list waits for the pill');
        await click(q('[data-tai-briefing-toggle]', m.host)); assert.equal(open(), 'no');
      } finally { await m.unmount(); }
    });

    await provesAsync({ ...C, id: 'v68811.s5.c3.past_conversations_the_log_and_habits_and_no_browser_copy', sourceRef: 'TaiMemoryPanel conversations view; sleep/client habits, undo, habit-delete' }, async () => {
      const m = await mount(<TaiMemoryPanel />);
      try {
        await until(() => !!q('[data-memory-list]', m.host), 'read');
        await view(m.host, 'Past conversations');
        assert.equal(qa('[data-tai-episode]', m.host).length, 1); assert.match(q('[data-tai-episodes]', m.host)!.textContent!, /#projector/);
        await click(q(`[data-tai-episode="${talk}"] button`, m.host)); const open = () => q(`[data-tai-episode-open="${talk}"]`, m.host)!;
        assert.match(open().textContent!, /short throw/); assert.ok(q('[data-tai-topic-remove="projector"]', open()));
        await click(chip(m.host, 'log'));
        const log = () => q('[data-tai-learned]', m.host)!;
        assert.ok(q('[data-tai-log-hidden]', log()), 'the deleted lines are hidden, and said to be');
        const entries = () => qa('[data-tai-learned-entry]', log()).length, before = entries();
        assert.doesNotMatch(log().textContent!, /\(text removed\)/);
        await click(q('[data-tai-log-deleted]', log())); assert.ok(entries() > before, 'Show deleted shows them');
        await click(chip(m.host, 'habits'));
        assert.equal(qa('[data-tai-habit]', m.host).length, 2);
        await click(q('[data-tai-habit-undo="h1"]', m.host)); await until(() => qa('[data-tai-habit]', m.host).length === 1, 'undone');
        await click(q('[data-tai-habit-delete="h2"]', m.host)); await until(() => qa('[data-tai-habit]', m.host).length === 0, 'deleted');
        assert.deepEqual(habitCalls, ['undo:ch-1', 'habit-delete:ch-2']);
        await click(q(`[data-tai-episode="${talk}"] button`, m.host)); await click(q('[data-tai-episode-delete]', m.host));
        await until(() => qa('[data-tai-episode]', m.host).length === 0, 'the conversation is deleted');
        assert.ok(!(await memoryList({ includeDeleted: true })).some(x => x.id === talk && x.text), 'its words are gone');
        for (const v of ['What TIA knows', 'Past conversations', 'Manage & export']) { await view(m.host, v); assert.doesNotMatch(m.host.textContent!, /Browser copy|Match memories by|Memory probe/, v); }
      } finally { await m.unmount(); }
    });

    await provesAsync({ ...C, id: 'v68811.s5.c3.export_is_one_file_and_prune_and_forget_count_first', sourceRef: 'TaiMemoryPanel manage view → /tai/memory/{export,test-era,forget-noticed}' }, async () => {
      store.put({ text: 'The memory probe wrote this line about a drawer.', kind: 'fact', source: 'tai-noticed', category: 'about-you', sourceRefs: ['turn:locai-probe-memory-ui-u1', 'session:locai-probe-memory-ui'] }, { by: 'noticer' });
      const m = await mount(<TaiMemoryPanel />);
      try {
        await until(() => !!q('[data-memory-list]', m.host), 'read');
        await view(m.host, 'Manage & export');
        const downloads: string[] = [], make = document.createElement.bind(document);
        document.createElement = ((tag: string, o?: ElementCreationOptions) => { const el = make(tag, o); if (tag === 'a') (el as HTMLAnchorElement).click = () => { downloads.push((el as HTMLAnchorElement).download); }; return el; }) as typeof document.createElement;
        URL.createObjectURL = () => 'blob:made-up'; URL.revokeObjectURL = () => undefined;
        paths.length = 0; await click(q('[data-tai-memory-export]', m.host)); await until(() => downloads.length === 1, 'one file'); document.createElement = make;
        assert.match(downloads[0]!, /^locai-tai-memory-.*\.json$/); assert.deepEqual(paths, ['GET export'], 'only the export route');
        const n = (await memoryList()).length;
        await click(q('[data-tai-prune-test-era]', m.host)); await until(() => /came from test runs/.test(q('[data-tai-prune-counts]', m.host)?.textContent ?? ''), 'counted');
        assert.equal((await memoryList()).length, n, 'counting removes nothing'); assert.ok(!paths.includes('POST test-era'));
        await click(q('[data-tai-prune-go]', m.host)); await until(() => /Removed 1 memory/.test(m.host.textContent!), 'removed on the press');
        assert.equal((await memoryList()).length, n - 1);
        paths.length = 0; await click(q('[data-tai-forget-noticed]', m.host)); await until(() => !!q('[data-tai-forget-counts]', m.host), 'counted');
        assert.ok(!paths.includes('POST forget-noticed')); await click(q('[data-tai-forget-cancel]', m.host)); assert.ok((await memoryList()).some(x => x.id === mac), 'kept');
        await click(q('[data-tai-forget-noticed]', m.host)); await click(q('[data-tai-forget-go]', m.host)); await until(() => /Forgot 1 thing /.test(m.host.textContent!), 'forgotten');
        const left = await memoryList(); assert.ok(!left.some(x => x.source === 'tai-noticed')); assert.ok(left.some(x => x.id === mix) && left.some(x => x.id === jar), 'his and imported stay');
      } finally { await m.unmount(); }
    });
  } finally { setMemoryTransportForTests(null); await tai.native.shutdown(); tai.shutdown(); await new Promise<void>(r => server.close(() => r())); }
} finally { setDispatchInputsForTests(null); setNativeTransportForTests(null); setStandingTransportForTests(null); setSleepTransportForTests(null); resetShortcutPrefsForTests(); }
finishEvidenceSuite('v6.8.8.11 s5 Gates C2 and C3, mounted: four rooms and the memory page');
