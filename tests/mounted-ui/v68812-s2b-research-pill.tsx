// v6.8.8.12 session 2B (0.3): while TIA looks a new model up, Mini TIA says so in her dock: the model's short name, how far it is,
// and that he can keep talking to her; the pill is gone when the run ends. The real dock and the real run store. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiCompanion, __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { __resetTaiDockForTests } from '../../src/components/tai/useTaiDock';
import { ResearchPill, shortModelName } from '../../src/components/tai/ResearchPill';
import { setPacketRun, resetPacketRunsForTests, packetRunningNow, type PacketRun } from '../../src/utils/tai/analyst/runs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;
const C = { claim: 'models.new_models_space' as const };
const run = (model: string, o: Partial<PacketRun> = {}): PacketRun => ({ key: `anthropic:${model}`, state: 'running', step: 'Looking up limits and inputs', done: 0, total: 0, at: 1000, ...o });
const settle = () => new Promise(r => setTimeout(r, 0));
const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

proves({ ...C, id: 'v68812.s2b.pill.short_name', evidence: 'production-behavior', sourceRef: 'components/tai/ResearchPill.shortModelName' }, () => {
  assert.equal(shortModelName('Claude Opus 5.6'), 'Opus 5.6'); assert.equal(shortModelName('claude-opus-5-6'), 'Opus 5.6');
  assert.equal(shortModelName('GPT-6.3 Astra'), 'GPT-6.3 Astra'); assert.equal(shortModelName('gemini-4-neon'), 'gemini-4-neon');
});

await provesAsync({ ...C, id: 'v68812.s2b.pill.says_what_she_is_looking_up_and_goes_when_it_ends', evidence: 'production-mount', sourceRef: 'ResearchPill ← analyst/runs.packetRunningNow' }, async () => {
  resetPacketRunsForTests();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const set = async (r: PacketRun) => { await act(async () => { setPacketRun(r); await settle(); }); };
  const pill = () => host.querySelector('[data-tai-research]');
  try {
    await act(async () => root.render(<ResearchPill />));
    assert.equal(pill(), null, 'nothing running, nothing said');
    await set(run('claude-opus-5-6', { name: 'Claude Opus 5.6' }));
    assert.equal(pill()!.getAttribute('data-tai-research'), 'anthropic:claude-opus-5-6');
    assert.equal(text(pill()!.querySelector('[role="status"]')), 'Looking up Opus 5.6…');
    assert.equal(pill()!.querySelector('.tai-research-count'), null, 'no count before there is one');
    assert.match(text(pill()), /You can keep talking to her/);
    await set(run('claude-opus-5-6', { name: 'Claude Opus 5.6', done: 3, total: 14, reader: 'Gemma 4 31B', at: 2000 }));
    assert.equal(text(pill()!.querySelector('.tai-research-count')), '3 of 14');
    assert.match(pill()!.getAttribute('title')!, /with Gemma 4 31B: looking up limits and inputs/);
    /* a second look-up, newer: she names the newest still going */
    await set(run('claude-sonnet-9', { at: 3000 }));
    assert.match(text(pill()), /Looking up Sonnet 9…/); assert.equal(packetRunningNow()!.key, 'anthropic:claude-sonnet-9');
    await set(run('claude-sonnet-9', { state: 'done', at: 4000 }));
    assert.match(text(pill()), /Looking up Opus 5.6…/, 'the other one is still going');
    for (const state of ['done', 'failed', 'stopped', 'web-off'] as const) {
      await set(run('claude-opus-5-6', { at: 5000 })); assert.ok(pill());
      await set(run('claude-opus-5-6', { state, at: 6000 })); assert.equal(pill(), null, `gone when the run is ${state}`);
    }
  } finally { await act(async () => root.unmount()); host.remove(); }
});

await provesAsync({ ...C, id: 'v68812.s2b.pill.stands_in_mini_tias_dock', evidence: 'production-mount', sourceRef: 'TaiCompanion dock → <ResearchPill />' }, async () => {
  resetPacketRunsForTests(); __resetTaiSessionForTests(); __resetTaiDockForTests();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => { root.render(<TaiCompanion active selected={false} stageVisible={false} webgl={false} />); await settle(); });
    await act(async () => { setPacketRun(run('claude-opus-5-6', { name: 'Claude Opus 5.6', done: 1, total: 14 })); await settle(); });
    const dock = document.querySelector('[data-tai-dock]'); assert.ok(dock, 'her dock is up');
    assert.match(text(dock.querySelector('[data-tai-research]')), /Looking up Opus 5\.6… ?1 of 14/);
    assert.equal(document.querySelectorAll('[data-tai-research]').length, 1);
    await act(async () => { setPacketRun(run('claude-opus-5-6', { state: 'done', at: 2000 })); await settle(); });
    assert.equal(document.querySelector('[data-tai-research]'), null);
  } finally { await act(async () => root.unmount()); host.remove(); resetPacketRunsForTests(); }
});

finishEvidenceSuite('v6.8.8.12 s2B — Mini TIA says she is looking a model up');
