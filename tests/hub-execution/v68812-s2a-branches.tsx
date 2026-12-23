// v6.8.8.12 session 2A (0.4): the branch a repository job is made from and its draft targets. Protects: the publisher reports the
// chosen branch and its head while the folder has another one open; baseCheck's sentences for a chosen branch; the chosen branch
// reaching /launcher/heal/stage from hubCommands.start; the Branch control in the "What do you want?" box and on the Repository
// source. Real publisher, session.stage and git in temp folders, real components; the launcher is a fetch stand-in. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { rmSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { BriefBox } from '../../src/components/HubSayIt';
import { SourceIntakeCard } from '../../src/components/SourceIntakeCard';
import { stage } from '../../scripts/heal/session.mjs';
import { ensureJobsLoaded, setJobs, getJobs, type HubRole } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { hubCommands } from '../../src/utils/hubCommands';
import { baseCheck, type BaseRead } from '../../src/utils/hubBuild';
import { branchFor, branchLine, branchOptions, type RepositoryBranches } from '../../src/utils/repositoryBranches';
import type { SourceSnapshot } from '../../src/utils/sourceIntake';
import { heldEngine, role, until } from '../support/fixtures';
import { publisherFixture, fixtures } from '../support/publisherFixture';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
console.warn = () => {};
const E = { claim: undefined as never, evidence: 'production-behavior' as const };
const settle = async () => { await act(async () => { await new Promise(r => setTimeout(r, 0)); }); };
const waitFor = async (pred: () => boolean, label: string) => { for (let i = 0; i < 300 && !pred(); i++) await act(async () => { await new Promise(r => setTimeout(r, 10)); }); assert.ok(pred(), label); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); await act(async () => (el as HTMLElement).click()); await settle(); };

const MAIN = 'a'.repeat(40), FEATURE = 'b'.repeat(40), REMOTE = 'c'.repeat(40);
const LIST: RepositoryBranches = { ok: true, current: 'main', detached: false, more: 0, branches: [
  { name: 'main', sha: MAIN, local: true, github: true, at: 3 },
  { name: 'feature', sha: FEATURE, local: true, github: false, at: 2 },
  { name: 'theirs', sha: REMOTE, local: false, github: true, at: 1 },
] };
/** The launcher: records every stage body. `stageFails` ends a Hub start right after staging was asked for. */
const stages: Array<Record<string, unknown>> = [], branchReads: string[] = [];
let stageFails = true;
const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (input, init) => {
  const url = new URL(String(input), 'http://launcher.test');
  if (url.pathname === '/launcher/repo/branches') { branchReads.push(url.searchParams.get('root')!); return json(LIST); }
  if (url.pathname === '/launcher/repo/status') return json({ ok: true, root: '/x', roots: [{ id: 'self', label: 'LocAI (This Repo)', writable: true }] });
  if (url.pathname === '/launcher/heal/stage') {
    const body = JSON.parse(String(init!.body)) as Record<string, unknown>; stages.push(body);
    return json(stageFails ? { ok: false, error: 'stopped by the test' } : { ok: true, files: 2, bytes: 20, baseFingerprint: `fp-${stages.length}`, source: { baseSHA: body.branch ? FEATURE : MAIN } });
  }
  throw new Error(`Unexpected request ${url.pathname}`);
};

const crew = (): HubRole[] => [role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false, ceilingUsd: 3 }), role('builder', 'gpt', 'gpt-6-sol', { ceilingUsd: 3 })];

try {
  await provesAsync({ ...E, id: 'v68812.s2a.branch.the_publisher_reports_the_chosen_branch_not_the_folders', sourceRef: 'publisher.mjs baseBranch (recorded.chosen); session.stage({ branch })' }, async () => {
    const f = publisherFixture({ repository: true });
    f.git(f.root, ['checkout', '-b', 'feature']); f.git(f.root, ['commit', '--allow-empty', '-m', 'feature work']);
    const feature = f.git(f.root, ['rev-parse', 'HEAD']);
    f.git(f.root, ['checkout', 'baseline']);
    const restage = () => assert.equal(stage(f.ws, { kind: 'root', path: f.root, rootId: 'fixture', label: 'fixture' }, { replace: true, repository: true, branch: 'feature' }).ok, true);
    const plain = await f.call({ action: 'base' }) as BaseRead;
    assert.deepEqual([plain.branch, plain.head, plain.recorded?.chosen], ['baseline', f.baseSHA, undefined], 'no choice: the folder\'s branch, as before');
    restage();
    let now = await f.call({ action: 'base' }) as BaseRead;
    assert.deepEqual([now.branch, now.head, now.detached, now.relation, now.recorded?.chosen], ['feature', feature, false, 'not-on-github', true]);
    f.git(f.root, ['push', f.remote, 'feature']);
    now = await f.call({ action: 'base' }) as BaseRead;
    assert.deepEqual([now.head, now.remoteTip, now.relation], [feature, feature, 'same']);
    const recorded = { at: 1, branch: 'feature', head: feature };
    assert.equal(baseCheck(recorded, now).ok, true, 'the folder being on baseline does not stop a job made from feature');
    assert.equal(f.git(f.root, ['symbolic-ref', '--short', 'HEAD']), 'baseline', 'never switched');
    /* GitHub gets a commit this Mac has not read. */
    const tree = f.git(f.remote, ['rev-parse', `${feature}^{tree}`]);
    const ahead = f.git(f.remote, ['-c', 'user.name=R', '-c', 'user.email=r@localhost', 'commit-tree', tree, '-p', feature, '-m', 'elsewhere']);
    f.git(f.remote, ['update-ref', 'refs/heads/feature', ahead]);
    now = await f.call({ action: 'base' }) as BaseRead;
    assert.deepEqual([now.branch, now.head, now.remoteTip, now.relation], ['feature', feature, ahead, 'github-has-more']);
    const behind = baseCheck(recorded, now);
    assert.equal(behind.ok, false);
    assert.match(behind.line, /GitHub has commits on feature that this Mac has not read \(GitHub Desktop › Fetch origin/);
    /* The chosen branch moves on this Mac after staging. */
    f.git(f.root, ['checkout', 'feature']); f.git(f.root, ['commit', '--allow-empty', '-m', 'more']); f.git(f.root, ['checkout', 'baseline']);
    now = await f.call({ action: 'base' }) as BaseRead;
    const moved = baseCheck(recorded, now);
    assert.equal(moved.ok, false);
    assert.equal(moved.line, `feature has moved on this Mac since this job was made from it (it was at ${feature.slice(0, 7)}, it is at ${now.head.slice(0, 7)}). Start a new job so its copy matches.`);
    /* Contrast: with no choice the sentence is still about the folder. */
    assert.match(baseCheck({ at: 1, branch: 'baseline', head: feature }, plain).line, /^The folder this job was staged from has moved/);
  });

  await provesAsync({ ...E, id: 'v68812.s2a.branch.start_stages_the_chosen_branch', sourceRef: 'hubCommands.start repository.branch → stageBuildCopy → healStageRoot POST /launcher/heal/stage' }, async () => {
    stageFails = true;
    const commands = hubCommands(heldEngine().deps);
    for (const branch of ['feature', undefined]) {
      stages.length = 0;
      const r = commands.start({ ask: 'Make a small change.', repository: { rootId: 'self', ...(branch ? { branch } : {}) }, roles: crew(), settings: { jobCeilingUsd: 5 } });
      assert.equal(r.ok, true, r.reason);
      await until(() => !!getJobs().find(j => j.id === r.jobId)?.codeJob?.staging?.error, 'the stage was answered');
      assert.equal(stages.length, 1);
      const body = stages[0];
      assert.deepEqual([body.jobId, body.repository, body.source], [r.jobId, true, { kind: 'root', rootId: 'self' }]);
      assert.equal(body.branch, branch); assert.equal('branch' in body, !!branch, 'no choice sends no branch');
      assert.equal(getJobs().find(j => j.id === r.jobId)!.build!.branch, branch);
    }
    setJobs([]);
  });

  await provesAsync({ ...E, id: 'v68812.s2a.branch.which_branch_and_what_it_says', sourceRef: 'repositoryBranches.ts branchFor / branchOptions / branchLine' }, async () => {
    assert.equal(branchFor(LIST, null)?.name, 'main');
    assert.equal(branchFor(LIST, 'feature')?.name, 'feature');
    assert.equal(branchFor(LIST, 'deleted-since')?.name, 'main', 'a choice the folder no longer has falls back to the checked-out one');
    assert.equal(branchFor({ ...LIST, current: null, detached: true }, null), null, 'detached: nothing is picked for Ty');
    const opts = branchOptions({ ...LIST, branches: [...LIST.branches, { name: 'empty', sha: null, local: true, github: false, at: 0 }] });
    assert.deepEqual(opts.map(o => o.value), ['main', 'feature', 'theirs', 'empty']);
    assert.match(opts[1].label, /^feature .* bbbbbbb$/);
    assert.match(opts[1].hint!, /Only on this Mac/); assert.match(opts[2].hint!, /On GitHub/);
    assert.deepEqual(opts.map(o => !!o.disabled), [false, false, false, true], 'a branch with no commit cannot be chosen');
    const b = (name: string) => LIST.branches.find(x => x.name === name)!;
    assert.match(branchLine(LIST, b('main'), { draft: true }), /aaaaaaa.*targets main\.$/);
    assert.match(branchLine(LIST, b('feature'), { draft: true }), /targets feature\. It is not on GitHub yet.*Your folder stays on the branch it is on\.$/);
    assert.match(branchLine(LIST, b('main'), { draft: false }), /edits you have not committed/);
    assert.match(branchLine(LIST, b('feature'), { draft: false }), /last commit, bbbbbbb\..*Your folder stays/);
    assert.match(branchLine({ ...LIST, current: null, detached: true }, null, { draft: true }), /detached HEAD/);
  });

  await provesAsync({ ...E, evidence: ['production-mount', 'production-behavior'] as never, id: 'v68812.s2a.branch.the_box_shows_the_branch_and_start_passes_it', sourceRef: 'HubSayIt BriefBox + BranchSelect; onStart 6th argument' }, async () => {
    const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
    const started: unknown[][] = [];
    const picked = { roles: crew(), seats: [{ seat: 'leads', roleId: 'lead', why: '' }, { seat: 'builds', roleId: 'builder', why: '' }] };
    try {
      branchReads.length = 0;
      await act(async () => root.render(<BriefBox crew={picked as never} onStart={(...a) => { started.push(a); return undefined; }} onByHand={() => {}} />));
      const ask = host.querySelector('[data-brief-ask]')!, key = Object.keys(ask).find(k => k.startsWith('__reactProps$'))!;
      await act(async () => { (ask as unknown as Record<string, { onChange: (e: { target: { value: string } }) => void }>)[key].onChange({ target: { value: 'Change a thing.' } }); });
      assert.equal(host.querySelector('[data-branch-select]'), null, 'no branch control for an ordinary job');
      assert.deepEqual(branchReads, []);
      const start = () => click(host.querySelector('[data-brief-start]'));
      await start();
      assert.equal(started[0][5], undefined);
      await click(host.querySelector('[data-brief-target="locai"]'));
      await waitFor(() => !!host.querySelector('[data-branch-select]'), 'the branches were read');
      assert.equal(branchReads[0], 'self');
      const button = () => host.querySelector('.ui-select-button[aria-label^="Branch:"]')!;
      assert.equal(host.querySelector('[data-branch-select]')!.getAttribute('data-branch-select'), 'main');
      assert.match(button().textContent!, /main.*aaaaaaa/);
      await start();
      assert.equal(started[1][3], 'locai'); assert.equal(started[1][5], 'main', 'the checked-out branch, by name');
      await click(button());
      await click(document.querySelector('li[role="option"][data-value="feature"]'));
      assert.match(button().textContent!, /feature.*bbbbbbb/);
      await start();
      assert.equal(started[2][5], 'feature');
      await click(host.querySelector('[data-brief-target="locai"]'));
      await start();
      assert.equal(started[3][5], undefined, 'pill off: no branch travels');
    } finally { await act(async () => root.unmount()); host.remove(); }
  });

  await provesAsync({ ...E, evidence: ['production-mount', 'production-behavior'] as never, id: 'v68812.s2a.branch.the_repository_source_restages_from_the_chosen_branch', sourceRef: 'SourceIntakeCard + intakePrepared({ branch })' }, async () => {
    stageFails = false; stages.length = 0;
    const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
    let snapshot: SourceSnapshot | null = { kind: 'prepared', rootId: 'self', label: 'LocAI (This Repo)', fileCount: 2, totalBytes: 20, capturedAt: 1, preview: [], contained: true };
    const draw = () => root.render(<SourceIntakeCard workspaceId="job_card" snapshot={snapshot} onSnapshot={s => { snapshot = s; draw(); }} />);
    const button = () => host.querySelector('.ui-select-button[aria-label^="Branch:"]')!;
    const choose = async (name: string) => { await click(button()); await click(document.querySelector(`li[role="option"][data-value="${name}"]`)); };
    try {
      await act(async () => draw());
      await waitFor(() => !!host.querySelector('[data-branch-select]'), 'the branches were read');
      await choose('main');
      assert.equal(stages.length, 0, 'choosing the branch already copied restages nothing');
      await choose('feature');
      await waitFor(() => snapshot?.branch === 'feature', 'restaged from feature');
      assert.equal(stages.length, 1);
      assert.deepEqual([stages[0].jobId, stages[0].branch, stages[0].replace, stages[0].source], ['job_card', 'feature', true, { kind: 'root', rootId: 'self' }]);
      assert.equal('repository' in stages[0], false, 'a job checked on this Mac is not made a CI-lane job');
      assert.equal(snapshot!.commit, FEATURE);
      assert.equal(host.querySelector('[data-branch-select]')!.getAttribute('data-branch-select'), 'feature');
      await choose('main');
      await waitFor(() => snapshot?.branch === undefined, 'back to the folder as it stands');
      assert.equal(stages.length, 2); assert.equal('branch' in stages[1], false);
    } finally { await act(async () => root.unmount()); host.remove(); }
  });
} finally {
  for (const d of fixtures) rmSync(d, { recursive: true, force: true });
}
finishEvidenceSuite('v6.8.8.12 s2A the branch a repository job is made from');
