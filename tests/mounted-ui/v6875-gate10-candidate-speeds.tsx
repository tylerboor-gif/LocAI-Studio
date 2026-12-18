// v6.8.7.5 Gate 10 item 5 — Decision Lab › Governor › Candidates shows reading speed and writing speed per model, side by
// side, from the turn receipts (the launcher's insights summary). $0: the launcher is a stub; no model runs.
import { LOCAL_MODEL_PROFILES } from '../../src/utils/tai/localModels';   // v6.8.8.9 s5 (0.4): rule 19
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { DecisionLab } from '../../src/pages/DecisionLab';
import { saveLabView } from '../../src/utils/tai/insights/labNav';
import { BannerSlot } from '../../src/components/TipsSlot';
import { LUNA, QWEN, APPLE } from '../../src/utils/governor/protocol';
import { loadLab, updateLab, resetLabProjectionForTests } from '../../src/utils/governor/store';
import { governorContext } from '../support/governorFixtures';
import { setInsightsTransportForTests } from '../../src/utils/tai/insights/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const settle = () => act(async () => { await new Promise(r => setTimeout(r, 40)); });
const pt = (value: number, estimate?: boolean) => ({ value, at: 1, model: 'x', mode: 'qwen-apple', macosBuild: '26B123', ...(estimate ? { estimate } : {}) });
const agg = (reading: ReturnType<typeof pt>[], writing: ReturnType<typeof pt>[]) => ({ turns: 3, lastUsed: 1, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [], readingTokensPerSecond: reading, writingTokensPerSecond: writing });

const asked: string[] = [];
setInsightsTransportForTests((async (u: RequestInfo | URL) => {
  const url = String(u); asked.push(url);
  if (url === '/launcher/tai/insights/summary?range=30d') return new Response(JSON.stringify({ generatedAt: 1, range: '30d', since: 0, turns: 5,
    // v6.8.8.9 s5 (0.4): the local seat per local model (profile key); the deep seat as a whole stays in models.qwen
    models: { qwen: agg([pt(480), pt(500), pt(520)], [pt(22), pt(24), pt(26)]), apple: agg([], [pt(100, true)]) },
    localModels: { [LOCAL_MODEL_PROFILES[0]!.key]: agg([pt(480), pt(500), pt(520)], [pt(22), pt(24), pt(26)]) },
    routing: {}, byIntent: {}, skills: [], lastCheckup: null, hardware: [], retentionDays: null }));
  throw new Error(`unexpected insights call ${url}`);
}) as typeof fetch);
globalThis.fetch = (async (u: string) => {
  const url = String(u);
  if (url.startsWith('/launcher/governor/status')) return new Response(JSON.stringify({ state: 'stopped', owned: false, configured: { python: '~/x', pythonExists: true, model: null, candidate: 'none', port: 8893, runtime: 'laya-mlx' } }));
  if (url.startsWith('/launcher/')) return new Response(JSON.stringify({}), { status: 404 });
  throw new Error(`unexpected network ${url}`);
}) as typeof fetch;

await provesAsync({ claim: undefined as never, id: 'v6875.gate10.candidates_show_reading_and_writing_speed', evidence: ['production-mount'], sourceRef: 'DecisionLab Candidates → CandidateSpeeds ← insightsSummary(30d) readingTokensPerSecond / writingTokensPerSecond' }, async () => {
  resetLabProjectionForTests(); await loadLab(true);
  await updateLab(s => { s.candidates = [structuredClone(LUNA), structuredClone(QWEN), structuredClone(APPLE)]; });
  saveLabView({ lens: 'governor', tab: 'overview' });
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><DecisionLab active apiKey="" context={governorContext} /></>); }); await settle();
  assert.equal(asked.length, 0, 'nothing is read until the Candidates tab opens');
  await act(async () => { r.root.findAll(n => n.type === 'button' && n.props['data-dl-mode'] === 'Candidates')[0].props.onClick(); }); await settle();
  const panel = r.root.findAll(n => n.props?.['data-candidate-speeds'] !== undefined && typeof n.type === 'string')[0];
  assert.ok(panel, 'the speeds panel is on the Candidates tab');
  const speed = (model: string, which: 'reading' | 'writing') => textOf(panel.findAll(n => n.props?.['data-speeds-model'] === model)[0].findAll(n => n.props?.['data-speed'] === which && typeof n.type === 'string')[0]);
  // Side by side: each model has its reading and writing speed in one row of readouts.
  assert.match(speed(LOCAL_MODEL_PROFILES[0]!.key, 'reading'), /^Reading speed500tokens\/s3 turns$/);
  assert.match(speed(LOCAL_MODEL_PROFILES[0]!.key, 'writing'), /^Writing speed24tokens\/s3 turns$/);
  assert.match(speed('apple', 'reading'), /^Reading speedNot measuredNot measured: Apple reports no prompt token count\.$/, 'nothing borrowed from another model');
  assert.match(speed('apple', 'writing'), /^Writing speed100tokens\/s1 turn · estimate$/);
  const grids = panel.findAll(n => typeof n.type === 'string' && n.props?.className === 'ui-readout-grid');
  assert.equal(grids.length, LOCAL_MODEL_PROFILES.length + 1, 'one row per local model, then Apple'); for (const g of grids) assert.equal(g.findAll(n => typeof n.type === 'string' && n.props?.['data-speed'] !== undefined).length, 2, 'reading and writing beside each other');
  assert.match(textOf(panel), /Luna runs in the cloud/);
  assert.deepEqual(asked, ['/launcher/tai/insights/summary?range=30d'], 'read once, from the receipts summary');
  assert.equal(r.root.findAll(n => n.type === 'select' || (n.type === 'input' && n.props.type === 'checkbox')).length, 0, 'no native dropdowns or raw checkboxes');
  await act(async () => r.unmount());
});
setInsightsTransportForTests(null);
finishEvidenceSuite('v6.8.7.5 Gate 10 — check-up speeds in Decision Lab › Governor › Candidates');
