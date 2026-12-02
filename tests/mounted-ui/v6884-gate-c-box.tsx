// v6.8.8.4 Gate C (C6) — the one box has a "LocAI's code" pill. Off, the job is an ordinary job; on, the same Start makes a
// repository job on the registered root of LocAI itself ('self'): a code job with a build record, staged from its commit.
// The REAL HubWorkspace and hubCommands; the launcher is substituted (staging answers "no"), so nothing is read or sent. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BriefBox } from '../../src/components/HubSayIt';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, type HubJob } from '../../src/utils/hub';
import { setHealTransport } from '../../src/utils/healClient';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { heldEngine, role, until, connections } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
console.warn = () => {};

const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); await act(async () => (el as HTMLElement).click()); await settle(); };
const type = async (el: Element | null, value: string) => {
  assert.ok(el, 'reachable field');
  const key = Object.keys(el).find(k => k.startsWith('__reactProps$'))!;
  await act(async () => { (el as unknown as Record<string, { onChange: (e: { target: { value: string } }) => void }>)[key].onChange({ target: { value } }); });
};
const CONNECTIONS = [...(connections as unknown as Array<{ id: string }>), { id: 'openai', credentialPresent: true, configComplete: true, configValues: {} }];
const CATALOGS = { anthropic: [{ id: 'claude-sonnet-5' }, { id: 'claude-sonnet-5-5' }], gpt: [{ id: 'gpt-6.1-sol' }] };
const existing = (): HubJob => {
  const j = newJob('Existing', '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true, maxRepairs: 2 } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead', canWrite: false }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' })];
  return { ...j, status: 'planned' };
};
async function mount(engine: unknown) {
  setJobs([existing()]);
  const host = document.createElement('div'), rail = document.createElement('aside'); document.body.append(host, rail);
  const root: Root = createRoot(host);
  await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={engine as never} catalogs={CATALOGS as never} connections={CONNECTIONS as never} settingsRailEl={rail} active /></>));
  await settle();
  return { host, async close() { await act(async () => root.unmount()); host.remove(); rail.remove(); } };
}

try {
  await provesAsync({ claim: undefined as never, id: 'v6884.gate_c.the_one_box_pill_toggles_and_start_passes_the_target', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubSayIt BriefBox [data-brief-target="locai"] → onStart(ask, acceptance, files, target)' }, async () => {
    const calls: Array<[string, string, number, string | undefined]> = [];
    const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
    try {
      await act(async () => root.render(<BriefBox crew={{ roles: [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('w', 'gpt', 'gpt-6.1-sol')], seats: [] } as never} onStart={(ask, acc, files, target) => { calls.push([ask, acc, files.length, target]); return undefined; }} onByHand={() => {}} />));
      const pill = () => host.querySelector('[data-brief-target="locai"]') as HTMLButtonElement;
      assert.ok(pill(), 'the pill is in the box'); assert.equal(pill().textContent, "LocAI's code");
      assert.equal(pill().getAttribute('aria-pressed'), 'false'); assert.equal(host.querySelector('[data-brief-target-line]'), null);
      await type(host.querySelector('[data-brief-ask]'), 'Change the message.');
      await click(host.querySelector('[data-brief-start]'));
      assert.deepEqual(calls.at(-1)!.slice(0, 1).concat(String(calls.at(-1)![3])), ['Change the message.', 'job'], 'off: an ordinary job');
      await click(pill());
      assert.equal(pill().getAttribute('aria-pressed'), 'true');
      assert.match(host.querySelector('[data-brief-target-line]')!.textContent!, /^A change to LocAI's own code, made from its last commit and checked on your CI Mac\./);
      await click(host.querySelector('[data-brief-start]'));
      assert.equal(calls.at(-1)![3], 'locai', 'on: the target is LocAI\'s code');
      await click(pill());
      assert.equal(pill().getAttribute('aria-pressed'), 'false'); assert.equal(host.querySelector('[data-brief-target-line]'), null, 'it toggles back off');
    } finally { await act(async () => root.unmount()); host.remove(); }
  });

  await provesAsync({ claim: undefined as never, id: 'v6884.gate_c.the_pill_makes_a_repository_job_on_the_root_self_and_off_makes_an_ordinary_job', evidence: ['production-mount', 'production-behavior', 'wire-request'], sourceRef: 'HubWorkspace startFromBrief → hubCommands.start({repository:{rootId:"self"}}) → healStageRoot(replace, repository)' }, async () => {
    const stages: Array<Record<string, unknown>> = [];
    setHealTransport(async (path, init) => {
      if (path === 'stage') { stages.push(JSON.parse(String(init?.body))); return { ok: false, body: { ok: false, error: 'the fixture launcher does not stage' } }; }
      return { ok: false, body: { ok: false, error: `not in this fixture: ${path}` } };
    });
    const m = await mount(heldEngine().deps);
    try {
      /* On: a repository job on 'self'. */
      await click([...m.host.querySelectorAll('button')].find(b => b.textContent === '＋ New job'));
      await click(m.host.querySelector('[data-brief-target="locai"]'));
      await type(m.host.querySelector('[data-brief-ask]'), 'Make the Hub say what stopped.');
      await click(m.host.querySelector('[data-brief-start]'));
      await until(() => getJobs().length === 2, 'the job was created');
      const made = getJobs()[1];
      assert.deepEqual([made.build?.rootId, made.codeJob?.source, made.codeJob?.mode], ['self', { kind: 'root', rootId: 'self' }, 'fix'], 'a repository job on the registered root of LocAI itself');
      assert.deepEqual([made.build?.ticket.id, made.build?.ticket.number], ['', 0], 'no ticket');
      await until(() => stages.length === 1, 'the copy was asked for');
      assert.deepEqual([stages[0].repository, stages[0].replace, (stages[0].source as { rootId: string }).rootId], [true, true, 'self'], 'staged from the commit');
      /* Off: an ordinary job. */
      await click([...m.host.querySelectorAll('button')].find(b => b.textContent === '＋ New job'));
      assert.equal(m.host.querySelector('[data-brief-target="locai"]')!.getAttribute('aria-pressed'), 'false', 'the pill starts off');
      await type(m.host.querySelector('[data-brief-ask]'), 'Write me a short welcome note.');
      await click(m.host.querySelector('[data-brief-start]'));
      await until(() => getJobs().length === 3, 'the second job was created');
      const plain = getJobs()[2];
      assert.deepEqual([plain.build, plain.codeJob], [undefined, undefined], 'an ordinary job has no build and no code job');
      await settle(60); assert.equal(stages.length, 1, 'the ordinary job staged nothing');
    } finally { setHealTransport(null); await m.close(); }
  });
} finally { finishEvidenceSuite('v6884-gate-c-box'); }
