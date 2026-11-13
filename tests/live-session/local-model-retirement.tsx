// v6.8.3.3 Gate E — GOV-03 (#14): Laya retired from active use. v6.8.7.2 (D13): LocAI no longer uses Ollama, so the Hub offers no local seat.
// $0: every launcher response below is a stub; no model runs, nothing is downloaded, no provider is called.
import '../support/setup';
import { role } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { DecisionLab } from '../../src/pages/DecisionLab';
import { saveLabView } from '../../src/utils/tai/insights/labNav';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, newJob, type HubEngineDeps } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { LAYA, LUNA, QWEN } from '../../src/utils/governor/protocol';
import { loadLab, updateLab, resetLabProjectionForTests } from '../../src/utils/governor/store';
import { governorContext } from '../support/governorFixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const calls: string[] = [];
globalThis.fetch = (async (u: string, init?: RequestInit) => {
  const url = String(u); calls.push(url);
  if (url.startsWith('/launcher/governor/status')) return new Response(JSON.stringify({ state: 'stopped', owned: false, configured: { python: '~/locai-governor/.venv/bin/python', pythonExists: true, model: null, candidate: 'none', port: 8893, runtime: 'laya-mlx' } }));
  throw new Error(`unexpected network ${url}`);
}) as typeof fetch;
const chats = () => calls.filter(u => u.includes('/api/chat') || u.includes('/api/generate') || u.includes('/ollama')).length;
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 40)); });
type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');

await provesAsync({ claim: ['v6833.ollama.no_paid_substitute'], id: 'v6833.e.hub_offers_no_local_worker', evidence: ['production-mount'], sourceRef: 'HubWorkspace Team view (no local worker controls)' }, async () => {
  await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]);
  const j = newJob('Local seat', '', 'Draft notes', { output: 'job' } as never); j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false })]; setJobs([j]);
  const noEngine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubWorkspace engine={noEngine} catalogs={{} as never} connections={[]} active /></>); }); await settle();
  await act(async () => { r.root.findAll(n => n.type === 'button' && textOf(n) === 'Team')[0]?.props.onClick(); }); await settle();
  assert.equal(r.root.findAll(n => n.type === 'button' && /Ollama|Local Scribe/.test(textOf(n))).length, 0, 'the Hub offers no local worker button');
  assert.equal(r.root.findAll(n => n.props?.['data-add-local-scribe'] !== undefined).length, 0, 'no way to add a local Scribe seat');
  assert.equal(chats(), 0);
  await act(async () => r.unmount());
});

await provesAsync({ claim: ['v6833.governor.laya_retired_visible', 'v6833.governor.history_preserved', 'v6833.governor.no_local_candidate_honest'], id: 'v6833.e.decision_lab_retired_card', evidence: ['production-mount'], sourceRef: 'DecisionLab Candidates tab (retired Laya card; no worker controls since v6.8.6.6 Gate 5e)' }, async () => {
  resetLabProjectionForTests(); await loadLab(true);
  await updateLab(s => { s.candidates = [structuredClone(LUNA), structuredClone(LAYA), structuredClone(QWEN)]; });
  saveLabView({ lens: 'governor', tab: 'overview' }); // the Decision Lab opens on TAI's models by default
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><DecisionLab active apiKey="" context={governorContext} /></>); }); await settle();
  await act(async () => { r.root.findAll(n => n.type === 'button' && n.props['data-dl-mode'] === 'Candidates')[0].props.onClick(); }); await settle();
  const cards = r.root.findAll(n => n.type === 'article' && n.props['data-candidate-status'] !== undefined);
  assert.deepEqual(cards.map(c => [textOf(c.findByType('h3')).startsWith(LAYA.label) ? 'laya' : textOf(c.findByType('h3')).startsWith(QWEN.label) ? 'qwen' : 'luna', c.props['data-candidate-status']]).sort(), [['laya', 'retired'], ['luna', 'active'], ['qwen', 'active']]);
  assert.match(textOf(cards.find(c => c.props['data-candidate-status'] === 'retired')!), /Retired · NOT QUALIFIED/);
  // v6.8.6.6 Gate 5e: the retired Laya worker's Start/Stop card is removed; nothing on the page can start it.
  assert.equal(r.root.findAll(n => n.props?.['data-laya-action'] !== undefined).length, 0, 'no control starts the retired Laya worker');
  assert.equal(r.root.findAll(n => n.type === 'section' && n.props['data-local-candidate'] !== undefined).length, 0);
  assert.equal(chats(), 0);
  await act(async () => r.unmount());
});
finishEvidenceSuite('v6.8.3.3 Gate E — Laya retired; Hub offers no local worker · $0');
