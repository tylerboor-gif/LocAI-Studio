// v6.8.7.5 Gate 6b — on screen. A2: a staged code job's workspace panel shows the pack as a pre-ticked folder list with
// the entry count against the cap and the size; unticking a folder saves the owner's choice through the launcher route.
// The launcher is substituted; nothing leaves the machine. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { CodeWorkspacePanel } from '../../src/components/HubCodeJobUI';
import { ensureJobsLoaded, setJobs, newJob } from '../../src/utils/hub';
import { setHealTransport } from '../../src/utils/healClient';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import type { Pack, PackView } from '../../src/utils/hubPacks';
import { until } from '../support/fixtures';
import { IssueJobPublishing } from '../../src/components/IssueJobPublishing';
import { githubFixture } from '../support/githubFixture';
import { setGitHubTransportForTests } from '../../src/utils/githubClient';
import { ensureTicketsLoaded, getTickets } from '../../src/utils/tickets';
import { remoteLaneMissing, laneRetentionLine } from '../../src/utils/remoteLaneAdmission';
import { REMOTE_LANE_ENVIRONMENTS } from '../../src/utils/remoteCodeJob';
import { hubExecutionContract } from '../../src/utils/executionEnvironment';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const MB = 1024 * 1024;
const folder = (path: string, entries: number, total: number, bytes: number) => ({ path, entries, total, bytes, ticked: entries > 0, partial: entries > 0 && entries < total });
const pack = (over: Partial<Pack> = {}): Pack => ({
  schema: 1, kind: 'default', touches: [], tests: [], entries: [], files: 1851, count: 1855, bytes: Math.round(21.6 * MB), cap: { maxEntries: 2000, maxTotalBytes: 64 * MB }, overCap: false,
  whole: { entries: 2230, bytes: Math.round(24.4 * MB) }, excluded: ['scripts/probe/data/'],
  folders: [folder('', 16, 16, 900_000), folder('docs', 13, 13, 200_000), folder('scripts/probe', 3, 231, 40_000), folder('src/utils', 606, 606, 9 * MB)], ...over,
});

try {
  await provesAsync({ claim: undefined as never, id: 'v6875.gate6b.pack_folder_list', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'Team sheet › CodeWorkspacePanel (staged fix job) › HubPackList ← launcher heal/pack' }, async () => {
    const j = newJob('Pack job', '', 'Fix a bug.', { output: 'job' } as never);
    j.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'self' }, staged: { at: 1, baseFingerprint: 'f', files: 2226, label: 'LocAI' } } as never;
    setJobs([j]);
    setHealTransport(async path => path.startsWith('status')
      ? { ok: true, body: { ok: true, staged: true, source: { kind: 'root', rootId: 'self', label: 'LocAI', stagedAt: 1, baseFingerprint: 'f', files: 2226 } } }
      : { ok: true, body: { ok: true } });
    const posts: Array<Record<string, unknown>> = [];
    let view: PackView = { ok: true, pack: pack(), choice: null };
    const oldFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('/launcher/heal/pack')) {
        if (init?.method === 'POST') { const body = JSON.parse(String(init.body)); posts.push(body); view = { ok: true, choice: { ...body, savedAt: 2 }, pack: pack({ count: 1842, files: 1838, bytes: Math.round(21.4 * MB), folders: [folder('', 16, 16, 900_000), folder('docs', 0, 13, 0), folder('scripts/probe', 3, 231, 40_000), folder('src/utils', 606, 606, 9 * MB)] }) }; }
        return new Response(JSON.stringify(view), { headers: { 'content-type': 'application/json' } });
      }
      return new Response(JSON.stringify({ ok: true, roots: [] }), { headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    const host = document.createElement('div'); document.body.append(host);
    const root = createRoot(host);
    try {
      await act(async () => { root.render(<CodeWorkspacePanel job={j} readOnly={false} />); });
      await until(() => !!host.querySelector('[data-pack-count]'), 'the pack list shows');
      const list = host.querySelector('[data-pack-list]')!;
      assert.equal(host.querySelector('[data-pack-count]')!.textContent, '1,855 of 2,000 entries · 21.6 MB', 'the count against the cap and the size');
      const switches = [...list.querySelectorAll('[role="switch"]')];
      assert.equal(switches.length, 4);
      assert.ok(switches.every(s => s.getAttribute('aria-checked') === 'true'), 'pre-ticked');
      assert.match(list.textContent ?? '', /Top-level files/);
      assert.match(list.textContent ?? '', /3 of 231 files/, 'a folder the pack keeps only part of says so');
      assert.match(list.textContent ?? '', /probe kit and TAI native folders stay on this Mac/);
      assert.equal(list.querySelectorAll('input[type="checkbox"], select').length, 0, 'no raw checkbox, no native dropdown');
      const docs = switches.find(s => s.getAttribute('aria-label') === 'Send docs') as HTMLButtonElement;
      await act(async () => { docs.click(); });
      await until(() => host.querySelector('[data-pack-count]')!.textContent === '1,842 of 2,000 entries · 21.4 MB', 'the new count after unticking');
      assert.deepEqual(posts, [{ jobId: j.id, touches: [], omit: ['docs'], add: [] }], 'the owner\'s choice is saved through the launcher route');
      assert.equal(list.querySelector('[aria-label="Send docs"]')!.getAttribute('aria-checked'), 'false');
      assert.match(list.textContent ?? '', /13 files stay on this Mac/);
    } finally { await act(async () => root.unmount()); host.remove(); globalThis.fetch = oldFetch; setHealTransport(null); }
  });
  await provesAsync({ claim: undefined as never, id: 'v6875.gate6b.consent_retention_line', evidence: ['production-mount', 'production-behavior'], sourceRef: 'IssueJobPublishing (the remote lane consent sheet) › laneRetentionLine, per lane' }, async () => {
    const fixture = githubFixture(); fixture.seed(41, 'Fix the label'); setGitHubTransportForTests(fixture.transport); await ensureTicketsLoaded();
    const ticket = getTickets().find(t => t.github?.number === 41)!;
    const job = { id: 'consent', ticketIds: [ticket.id], codeJob: { staged: true, mode: 'fix', profile: { required: ['check'] } } } as never;
    const host = document.createElement('div'); document.body.append(host);
    const root = createRoot(host);
    try {
      await act(async () => { root.render(<IssueJobPublishing job={job} />); });
      const line = () => host.querySelector('[data-retention]')?.textContent ?? '';
      assert.equal(line(), laneRetentionLine('openai-shell'));
      assert.match(line(), /^OpenAI keeps the code and the results: stored responses for 30 days by default/);
      assert.match(line(), /LocAI deletes each stored response once it has the result/);
      assert.match(line(), /LocAI cannot see that setting\.$/, 'never claims a console setting it cannot see');
      assert.equal(host.querySelectorAll('select').length, 0, 'no native dropdown on the consent sheet');
      const consent = host.querySelector('[role="switch"]') as HTMLButtonElement;
      await act(async () => { consent.click(); });
      assert.equal(consent.getAttribute('aria-checked'), 'true');
      const claude = [...host.querySelectorAll('[role="tab"], button')].find(b => b.textContent === 'Claude Managed Agent') as HTMLButtonElement;
      await act(async () => { claude.click(); });
      assert.match(line(), /^Anthropic keeps the code and the results in the managed session until it is deleted\./);
      assert.equal((host.querySelector('[role="switch"]') as HTMLButtonElement).getAttribute('aria-checked'), 'false', 'choosing another provider clears the consent');
      for (const id of REMOTE_LANE_ENVIRONMENTS) assert.doesNotMatch(laneRetentionLine(id), /does not know/, `${id} has its retention line`);
    } finally { await act(async () => root.unmount()); host.remove(); setGitHubTransportForTests(null as never); }
  });

  await provesAsync({ claim: undefined as never, id: 'v6875.gate6b.antigravity_admission', evidence: 'production-behavior', sourceRef: 'remoteLaneMissing over the execution registry; the contract equals hubExecutionContract for a remote job' }, async () => {
    const remoteJob = { settings: { execution: { allowance: {} } }, codeJob: { mode: 'fix', lane: 'remote-verified', remote: { environmentId: 'openai-shell', allowedDomains: ['registry.npmjs.org'] } } } as never;
    const contract = hubExecutionContract(remoteJob, { canWrite: true } as never).requirements;
    for (const [k, v] of Object.entries({ shell: true, node: true, filesystemRead: true, filesystemWrite: true, packageInstall: true, artifactExport: true, network: 'allowlist' })) assert.equal((contract as Record<string, unknown>)[k], v, `the lane contract asks for ${k}`);
    for (const id of REMOTE_LANE_ENVIRONMENTS) assert.deepEqual(remoteLaneMissing(id), [], `${id} meets the contract`);
    assert.deepEqual(remoteLaneMissing('gemini-antigravity'), ["network limited to an allowlist LocAI sets (this environment's network is provider-managed)", 'binary file input (the source transfer is one ZIP archive)']);
    assert.ok(!(REMOTE_LANE_ENVIRONMENTS as readonly string[]).includes('gemini-antigravity'));
  });
} finally { finishEvidenceSuite('v6875-gate6b (mounted)'); }
