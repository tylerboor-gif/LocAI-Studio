// v6.8.3.3 Gate E — GOV-03 (#14): Laya and Llama retired from active use WITHOUT removing the generic local plumbing.
// $0: every Ollama / launcher response below is a stub; no model runs, nothing is downloaded, no provider is called.
import '../support/setup';
import { role } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { localScribe, ollamaTextReadiness } from '../../src/utils/ollama';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { DecisionLab } from '../../src/pages/DecisionLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, newJob, type HubEngineDeps } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { LAYA, LUNA, QWEN } from '../../src/utils/governor/protocol';
import { loadLab, updateLab, resetLabProjectionForTests } from '../../src/utils/governor/store';
import { governorContext } from '../support/governorFixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

type Model = { name: string; caps: string[] };
let installed: Model[] = [];
const calls: string[] = [];
globalThis.fetch = (async (u: string, init?: RequestInit) => {
  const url = String(u); calls.push(url);
  if (url === '/launcher/status') return new Response(JSON.stringify({ ollama: true }));
  if (url === '/ollama/api/version') return new Response(JSON.stringify({ version: '0.12.0' }));
  if (url === '/ollama/api/tags') return new Response(JSON.stringify({ models: installed.map(m => ({ name: m.name })) }));
  if (url === '/ollama/api/show') { const name = JSON.parse(String(init?.body)).model; const m = installed.find(x => x.name === name); return m ? new Response(JSON.stringify({ capabilities: m.caps })) : new Response('{}', { status: 404 }); }
  if (url.startsWith('/launcher/governor/status')) return new Response(JSON.stringify({ state: 'stopped', owned: false, configured: { python: '~/locai-governor/.venv/bin/python', pythonExists: true, model: null, candidate: 'none', port: 8893, runtime: 'laya-mlx' } }));
  throw new Error(`unexpected network ${url}`);
}) as typeof fetch;
const chats = () => calls.filter(u => u.includes('/api/chat') || u.includes('/api/generate')).length;
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 40)); });
type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');

await provesAsync({ claim: ['v6833.ollama.stale_seat_never_dispatched', 'v6833.ollama.text_capability_required', 'v6833.ollama.late_install_listed', 'v6833.ollama.no_paid_substitute'], id: 'v6833.e.ollama_retired_llama', evidence: ['production-behavior'], sourceRef: 'ollama.localScribe ← ollamaTextReadiness (/api/tags + /api/show capabilities)' }, async () => {
  const ac = new AbortController();
  // Owner removed llama3.1:8b; only an embedding model remains. A persisted seat naming Llama must not run anything.
  installed = [{ name: 'nomic-embed-text', caps: ['embedding'] }];
  await assert.rejects(() => localScribe('llama3.1:8b', 'draft', ac.signal, 'a'), /not installed/);
  await assert.rejects(() => localScribe('nomic-embed-text', 'draft', ac.signal, 'b'), /does not declare text completion[^]*no paid worker was substituted/);
  assert.equal((await ollamaTextReadiness()).verifiedTextModels.length, 0, 'zero eligible text models is reported as zero');
  assert.equal(chats(), 0, 'no local inference request for an absent or non-text model');
  // The generic seam is intact: a later-installed text model is discovered without code change.
  installed.push({ name: 'qwen3:8b', caps: ['completion', 'tools'] });
  assert.deepEqual((await ollamaTextReadiness()).verifiedTextModels.map(m => m.name), ['qwen3:8b']);
});

await provesAsync({ claim: ['v6833.ollama.hub_unavailable_honest', 'v6833.ollama.no_paid_substitute'], id: 'v6833.e.hub_local_worker_unavailable', evidence: ['production-mount'], sourceRef: 'HubWorkspace Team view → discover → ollamaTextReadiness' }, async () => {
  installed = [{ name: 'nomic-embed-text', caps: ['embedding'] }];
  await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]);
  const j = newJob('Local seat', '', 'Draft notes', { output: 'job' } as never); j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false })]; setJobs([j]);
  const noEngine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubWorkspace engine={noEngine} catalogs={{} as never} connections={[]} active /></>); }); await settle();
  await act(async () => { r.root.findAll(n => n.type === 'button' && textOf(n) === 'Team')[0]?.props.onClick(); }); await settle();
  await act(async () => { r.root.findAll(n => n.type === 'button' && /Discover \/ start Ollama/.test(textOf(n)))[0].props.onClick(); }); await settle(); await settle();
  const add = r.root.findAll(n => n.type === 'button' && n.props['data-add-local-scribe'] !== undefined)[0];
  assert.equal(add.props.disabled, true, 'no Local Scribe seat without an installed text model');
  assert.match(String(add.props.title), /Local worker unavailable/);
  assert.ok(r.root.findAll(n => typeof n.type === 'string' && /Local worker unavailable — no installed text model[^]*No paid worker is substituted/.test(textOf(n))).length > 0);
  assert.equal(chats(), 0);
  await act(async () => r.unmount());
});

await provesAsync({ claim: ['v6833.governor.laya_retired_visible', 'v6833.governor.history_preserved', 'v6833.governor.no_local_candidate_honest'], id: 'v6833.e.decision_lab_retired_card', evidence: ['production-mount'], sourceRef: 'DecisionLab Candidates tab + GovernorLocalPanel worker card' }, async () => {
  resetLabProjectionForTests(); await loadLab(true);
  await updateLab(s => { s.candidates = [structuredClone(LUNA), structuredClone(LAYA), structuredClone(QWEN)]; });
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><DecisionLab active apiKey="" context={governorContext} /></>); }); await settle();
  await act(async () => { r.root.findAll(n => n.type === 'button' && n.props['data-dl-mode'] === 'Candidates')[0].props.onClick(); }); await settle();
  const cards = r.root.findAll(n => n.type === 'article' && n.props['data-candidate-status'] !== undefined);
  assert.deepEqual(cards.map(c => [textOf(c.findByType('h3')).startsWith(LAYA.label) ? 'laya' : textOf(c.findByType('h3')).startsWith(QWEN.label) ? 'qwen' : 'luna', c.props['data-candidate-status']]).sort(), [['laya', 'retired'], ['luna', 'active'], ['qwen', 'active']]);
  assert.match(textOf(cards.find(c => c.props['data-candidate-status'] === 'retired')!), /Retired · NOT QUALIFIED/);
  const worker = r.root.findAll(n => n.type === 'section' && n.props['data-local-candidate'] !== undefined)[0];
  assert.equal(worker.props['data-local-candidate'], 'none');
  assert.match(textOf(worker), /No candidate is configured for the retired Laya worker/);
  const start = worker.findAll(n => n.type === 'button' && n.props['data-laya-action'] === 'launch')[0];
  assert.equal(start.props.disabled, true, 'Start is unavailable without a configured candidate');
  assert.equal(chats(), 0);
  await act(async () => r.unmount());
});
finishEvidenceSuite('v6.8.3.3 Gate E — Laya/Llama retired; generic Ollama + Governor worker seams intact · $0');
