// v6.6.6.5 Gates H/I/J — Mission Control draft lifecycle + composition, crew-card
// defaults, waveform emphasis. Mounted where it matters; CSS pinned honestly.
import '../support/setup';
import { role } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act, createElement } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { RoleModelControls } from '../../src/components/HubRoleControls';
import { waveBarSelected } from '../../src/components/AudioClipSource';
import { ensureJobsLoaded, setJobs, getJobs, newJob, type HubEngineDeps } from '../../src/utils/hub';
import { resolveHubRequest } from '../../src/utils/hubModelContract';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { provesAsync, proves, provesStatic, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
type N = TestRenderer.ReactTestInstance;
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
const engine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
const J = (id: string) => getJobs().find(j => j.id === id)!;

await provesAsync({ claim: 'mission.draft_lifecycle', id: 'v6665.h.draft_compact_strip', evidence: 'production-mount', sourceRef: 'src/components/HubWorkspace.tsx banner (draft) — legacy strip removed' }, async () => {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubWorkspace engine={engine} catalogs={{} as never} connections={[]} active /></>); }); await settle();
  /* v6.8.7.5 Gate 6a — with no jobs the box is the first screen; the draft is "Set it up by hand". */
  await act(async () => r.root.findAll(n => n.type === 'button' && n.props['data-brief-by-hand'] !== undefined)[0].props.onClick()); await settle();
  const draft = r.root.findAll(n => typeof n.type === 'string' && n.props['data-draft-compose'] !== undefined);
  assert.equal(draft.length, 1, 'a New Job draft uses the header-row composition');
  assert.equal(draft[0].findAll(n => n.type === 'ol' && /is-compact/.test(String(n.props.className))).length, 1, 'with the compact lifecycle');
  const stripes = r.root.findAll(n => n.type === 'ol' && /\bhub-stages\b/.test(String(n.props.className)));
  assert.ok(stripes.every(o => /is-compact/.test(String(o.props.className))), 'no legacy full-width strip anywhere');
  r.unmount();
});

proves({ claim: 'crewcard.no_duplicate_default', id: 'v6665.i.effective_default', evidence: 'production-mount', sourceRef: 'src/components/HubRoleControls.tsx RoleModelControls' }, () => {
  const j = newJob('cards', '', 'x', { output: 'job' } as never); j.roles = [role('o', 'anthropic', 'claude-opus-5')];
  setJobs([j]);
  const render = () => { let r!: TestRenderer.ReactTestRenderer; act(() => { r = TestRenderer.create(createElement(RoleModelControls, { jobId: j.id, role: J(j.id).roles[0] })); }); return r; };
  let r = render();
  const radios = () => r.root.findByProps({ 'aria-label': 'Reasoning effort' }).findAll((n: N) => n.props.role === 'radio' && typeof n.type === 'string');
  assert.deepEqual(radios().map(n => n.props.children), ['Low', 'Medium', 'High', 'Extra', 'Max'], 'no "Default · X" duplicate');
  assert.equal(radios().find(n => n.props['aria-checked'])!.props.children, 'High', 'the effective default is the selected segment');
  const before = resolveHubRequest('anthropic', 'claude-opus-5', J(j.id).roles[0].requestedModelConfig).production;
  act(() => { radios().find(n => n.props.children === 'High')!.props.onClick(); });
  assert.equal(J(j.id).roles[0].requestedModelConfig, undefined, 're-picking the default changes nothing');
  assert.deepEqual(resolveHubRequest('anthropic', 'claude-opus-5', J(j.id).roles[0].requestedModelConfig).production, before, 'transmitted parameters are unchanged');
  r.unmount(); r = render();
  act(() => { radios().find(n => n.props.children === 'Max')!.props.onClick(); });
  assert.equal(J(j.id).roles[0].requestedModelConfig?.effort, 'max');
  r.unmount(); r = render();
  act(() => { radios().find(n => n.props.children === 'Max')!.props.onClick(); });
  assert.equal(J(j.id).roles[0].requestedModelConfig, undefined, 'picking the selected explicit value returns to the default');
  const think = r.root.findByProps({ 'aria-label': 'Thinking' }).findAll((n: N) => n.props.role === 'radio' && typeof n.type === 'string').map(n => n.props.children);
  assert.ok(!think.some(l => /Default/.test(String(l))), 'no duplicate thinking default either');
  r.unmount();
});

proves({ claim: 'waveform.selection_emphasis', id: 'v6665.j.bar_selection', evidence: 'helper-unit', mechanism: 'helper', sourceRef: 'src/components/AudioClipSource.tsx waveBarSelected' }, () => {
  // 10 bars across 100px; selection 30→60px covers bars 3,4,5.
  assert.deepEqual([...Array(10).keys()].filter(i => waveBarSelected(i, 10, 100, 30, 60)), [3, 4, 5]);
  assert.deepEqual([...Array(10).keys()].filter(i => waveBarSelected(i, 10, 100, 60, 30)), [3, 4, 5], 'order-independent');
  assert.equal(waveBarSelected(0, 0, 100, 0, 100), false);
});

provesStatic({ claim: 'mission.draft_lifecycle', id: 'v6665.hj.css_invariants', sourceRef: 'src/styles/39-v6665.css' }, () => {
  const css = readFileSync('src/styles/39-v6665.css', 'utf8');
  assert.match(css, /\.hub-lanes \{ padding: 8px 14px 14px; \}/, 'the Lead lane glow has horizontal room inside the scroller');
  assert.match(css, /\.audio-wave-bar \{ opacity: 0\.32; \}[\s\S]*\.audio-wave-bar\.is-in \{ fill: var\(--green\); opacity: 1; \}/, 'selected bars stand out, the rest recede');
  assert.doesNotMatch(css, /#[0-9a-f]{3,6}\b/i, 'tokens only');
  const reissue = readFileSync('src/styles/38-v6664-reissue.css', 'utf8');
  assert.match(reissue, /prefers-reduced-motion: reduce[\s\S]*\.hub-lane\.is-planning \{ animation: none; box-shadow: 0 0 0 3px var\(--planning\)/, 'reduced motion keeps the strong static state');
});

finishEvidenceSuite('v6.6.6.5 Gates H/I/J — Mission Control, crew cards, waveform');
