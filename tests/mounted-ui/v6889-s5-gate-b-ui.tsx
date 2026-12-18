// v6.8.8.9 session 5, Gate B (B2), mounted: a start brief that could not be said is shown at the top of Today and on the
// Companion page (and Mini TIA) until he closes it; closing it in any one closes it everywhere and delivers it (its queued
// notice is consumed with basis text-shown). The real StartBriefCard, TaiToday and TestLabShell; the launcher is a stand-in
// (triggers, standing). Made-up text; nothing reads today's date. $0, no Mac, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiToday } from '../../src/components/TaiToday';
import { TestLabShell } from '../../src/components/TestLabShell';
import { StartBriefCard, MiniBrief } from '../../src/components/tai/TaiMiniConversation';
import { runStartBrief, resetStartBriefForTests, forgetStandingPrefs, type StandingHost } from '../../src/utils/tai/standing/live';
import { startBriefShown, showStartBrief, heldNotice, DELIVERED_KEY, LAST_OPEN_KEY } from '../../src/utils/tai/standing/startBrief';
import { setTriggersTransportForTests } from '../../src/utils/tai/triggers/client';
import { setStandingTransportForTests, resetStandingClientForTests } from '../../src/utils/tai/standing/client';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import * as modelDiscovery from '../../src/utils/modelDiscovery';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const at = (h: number, m = 0) => new Date(2031, 0, 6, h, m).getTime();   // a made-up local day
const NOW = at(10);
console.warn = () => undefined;
const noModels = { freshDiscoveries: () => [] } as unknown as Pick<typeof modelDiscovery, 'freshDiscoveries'>;

let notices: Array<Record<string, unknown>> = []; let consumed: Array<{ id: string; basis?: string }> = [];
const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
const rig = () => {
  resetStartBriefForTests(); resetDispatcherForTests(); forgetStandingPrefs(); resetStandingClientForTests(); localStorage.removeItem(DELIVERED_KEY); localStorage.setItem(LAST_OPEN_KEY, String(at(4)));
  consumed = []; notices = [{ id: 'n1', triggerId: 't-stretch', name: 'Stretch', at: at(6), headline: 'Stretch', text: 'Stretch your legs.', kind: 'reminder' }];
  setTriggersTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher/tai/triggers', ''), body = init?.body ? JSON.parse(String(init.body)) : null;
    if (path.startsWith('/notices?')) return ok({ notices });
    if (path === '/notices/consume') { consumed.push({ id: body.id, basis: body.basis }); notices = notices.filter(n => n.id !== body.id); return ok({ ok: true }); }
    return ok({ triggers: [], pending: [], loadError: null, now: 0, runs: [] });
  }) as typeof fetch);
  setStandingTransportForTests((async (url: string) => { const path = String(url).replace('/launcher/tai/standing/', ''); return path === 'prefs' ? ok({ seeApps: true, speakUp: 'important' }) : path === 'state' ? ok({ heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, dismissals: {}, board: [], loops: [] }) : ok({}); }) as typeof fetch);
  setActivityTransportForTests((async () => ok({ entry: {} })) as typeof fetch);
  globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;
};
const off = () => { setTriggersTransportForTests(null); setStandingTransportForTests(null); setActivityTransportForTests(null); resetDispatcherForTests(); resetStartBriefForTests(); forgetStandingPrefs(); resetStandingClientForTests(); };
const q = (sel: string, within: ParentNode = document) => within.querySelector(sel) as HTMLElement | null;
const mount = async (node: React.ReactElement, ms = 80) => { const host = document.createElement('div'); document.body.append(host); const root = createRoot(host); await act(async () => { root.render(node); await new Promise(r => setTimeout(r, ms)); }); return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } }; };
const liveHost = { say: async () => 'spoken', sayInConversation: async () => true, conversation: () => ({ live: true, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => undefined } as unknown as StandingHost;

await provesAsync({ ...C, id: 'v6889.s5.b2.a_brief_that_could_not_be_said_shows_on_today_and_companion_and_closing_one_closes_all_and_consumes', sourceRef: 'TaiMiniConversation.tsx StartBriefCard (data-tai-start-brief, data-tai-start-brief-close) in TaiToday and TestLabShell companion ← startBrief.closeStartBrief' }, async () => {
  rig();
  try {
    const today = await mount(<TaiToday />), shell = await mount(<TestLabShell view="companion" name="TIA" companion><p>page</p></TestLabShell>), mini = await mount(<MiniBrief />);
    assert.equal(q('[data-tai-start-brief]', today.host), null, 'nothing shown before a brief');
    let outcome = ''; await act(async () => { outcome = await runStartBrief(liveHost, noModels, NOW, { ready: () => Promise.resolve() }); }); await settle(40);
    assert.equal(outcome, 'shown', 'a conversation is live: not said');
    assert.equal(heldNotice('n1'), true);
    const t = q('[data-tai-start-brief="today"]', today.host), c = q('[data-tai-start-brief="companion"]', shell.host);
    assert.ok(t, 'on Today'); assert.ok(c, 'on the Companion page'); assert.ok(q('[data-tai-mini-brief]', mini.host), 'and in Mini TIA');
    assert.match(t!.textContent!, /You missed Stretch\./); assert.match(c!.textContent!, /You missed Stretch\./);
    assert.deepEqual(consumed, [], 'shown is not yet delivered');
    await act(async () => { q('[data-tai-start-brief-close]', today.host)!.click(); await new Promise(r => setTimeout(r, 60)); });
    assert.equal(startBriefShown(), null); assert.equal(q('[data-tai-start-brief]', today.host), null, 'closed on Today'); assert.equal(q('[data-tai-start-brief]', shell.host), null, 'and on Companion'); assert.equal(q('[data-tai-mini-brief]', mini.host), null, 'and in Mini TIA');
    assert.deepEqual(consumed, [{ id: 'n1', basis: 'text-shown' }], 'closing it delivers it: the queued notice is consumed with basis text-shown');
    // closing from the Companion page closes it everywhere too
    await act(async () => { showStartBrief('A second held line.', 5); await new Promise(r => setTimeout(r, 30)); });
    assert.ok(q('[data-tai-start-brief="today"]', today.host)); await act(async () => { q('[data-tai-start-brief-close]', shell.host)!.click(); await new Promise(r => setTimeout(r, 40)); });
    assert.equal(q('[data-tai-start-brief]', today.host), null, 'closed from Companion: closed on Today');
    await mini.unmount(); await shell.unmount(); await today.unmount();
  } finally { off(); }
});

await provesAsync({ ...C, id: 'v6889.s5.b2.the_card_alone_renders_nothing_without_a_brief_and_the_text_with_one', sourceRef: 'TaiMiniConversation.tsx StartBriefCard ← startBrief.showStartBrief' }, async () => {
  resetStartBriefForTests(); const m = await mount(<StartBriefCard where="companion" />);
  try {
    assert.equal(q('[data-tai-start-brief]', m.host), null);
    await act(async () => { showStartBrief('You missed Stretch.', 1); await new Promise(r => setTimeout(r, 30)); });
    assert.match(q('[data-tai-start-brief="companion"]', m.host)!.textContent!, /TIA\s*You missed Stretch\./);
  } finally { await m.unmount(); resetStartBriefForTests(); }
});

finishEvidenceSuite('v6889-s5-gate-b-ui');
