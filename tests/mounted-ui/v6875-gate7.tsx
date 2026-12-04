// v6.8.7.5 Gate 7 — the one consent sheet at Go, on screen. It shows the provider, the pack with its count against the cap
// and its size, what that provider keeps, and the spend limit; the approval switch goes off when the provider or the pack
// changes; Approve hands exactly the sheet shown to hubCommands.approveBuild. The launcher is substituted; nothing is
// enrolled, granted or sent. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { HubBuildSheet } from '../../src/components/HubBuildSheet';
import { ensureJobsLoaded, setJobs, newJob, getJobs } from '../../src/utils/hub';
import { setHealTransport } from '../../src/utils/healClient';
import { setGitHubTransportForTests } from '../../src/utils/githubClient';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import type { Pack, PackView } from '../../src/utils/hubPacks';
import type { SheetState } from '../../src/utils/hubBuild';
import { role, until } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const MB = 1024 * 1024;
const folder = (path: string, entries: number, total: number, bytes: number) => ({ path, entries, total, bytes, ticked: entries > 0, partial: entries > 0 && entries < total });
const pack = (over: Partial<Pack> = {}): Pack => ({ schema: 1, kind: 'default', touches: [], tests: [], entries: [{ path: 'README.md', bytes: 10, hash: 'h', purpose: null }], files: 1851, count: 1855, bytes: Math.round(21.6 * MB), cap: { maxEntries: 2000, maxTotalBytes: 64 * MB }, overCap: false,
  whole: { entries: 2230, bytes: Math.round(24.4 * MB) }, excluded: [], folders: [folder('', 16, 16, 900_000), folder('docs', 13, 13, 200_000), folder('src/utils', 606, 606, 9 * MB)], ...over });

try {
  await provesAsync({ claim: undefined as never, id: 'v6875.gate7.consent_sheet_on_screen', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'HubBuildSheet ← loadSheetFacts (launcher heal/pack and status) → hubCommands.approveBuild' }, async () => {
    const j = newJob('Video: say what actually stopped', '', 'Change the message.', { output: 'job', jobCeilingUsd: 2 } as never);
    j.roles = [role('lead', 'claude', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('builder', 'gpt', 'gpt-6-sol')];
    j.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'self' }, staged: { at: 1, baseFingerprint: 'f', files: 2226, label: 'self' } } as never;
    j.build = { ticket: { id: 'gh-131', number: 131, title: 'Video: say what actually stopped' }, rootId: 'self', receipts: [], events: [] };
    setJobs([j]);
    setHealTransport(async path => path.startsWith('status')
      ? { ok: true, body: { ok: true, staged: true, scripts: { scripts: [{ name: 'typecheck', command: 'tsc -b', kind: 'typecheck', status: 'available' }, { name: 'test:quick', command: 'node x', kind: 'test', status: 'available' }], proposal: { required: ['typecheck'], advisory: ['test:quick'] } } } }
      : { ok: true, body: { ok: true } });
    let view: PackView = { ok: true, pack: pack(), choice: null };
    const oldFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).startsWith('/launcher/heal/pack') && init?.method === 'POST') { const body = JSON.parse(String(init.body)); view = { ok: true, choice: { ...body, savedAt: 2 }, pack: pack({ count: 1842, files: 1838, bytes: Math.round(21.4 * MB), folders: [folder('', 16, 16, 900_000), folder('docs', 0, 13, 0), folder('src/utils', 606, 606, 9 * MB)] }) }; }
      return new Response(JSON.stringify(view), { headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    /* The launcher's read of the job's branch and GitHub's tip of it. */
    let base = { branch: 'claude/ecstatic-hopper-n3rktv', detached: false, head: 'a'.repeat(40), remoteTip: 'a'.repeat(40) as string | null, relation: 'same' };
    setGitHubTransportForTests((async (input: RequestInfo | URL) => new Response(JSON.stringify(String(input).endsWith('/session') ? { ok: true, value: { capability: 'c', expiresAt: Date.now() + 60000 } } : { ok: true, value: base }), { headers: { 'content-type': 'application/json' } })) as typeof fetch);
    const approved: SheetState[] = []; let closed = 0;
    const commands = { approveBuild: async (_id: string, s: SheetState) => { approved.push(s); return { ok: true }; } } as never;
    const inputs = { connections: [{ id: 'openai', connected: true }, { id: 'anthropic', connected: true }], catalogs: { gpt: [{ id: 'gpt-6-sol' }], claude: [{ id: 'claude-sonnet-5' }] } };
    const host = document.createElement('div'); document.body.append(host);
    const root = createRoot(host);
    const text = (sel: string) => host.querySelector(sel)?.textContent ?? '';
    const agree = () => host.querySelector('[data-build-agree] [role="switch"]') as HTMLButtonElement;
    const approve = () => host.querySelector('[data-build-approve]') as HTMLButtonElement;
    const press = async (el: Element | null | undefined) => { assert.ok(el, 'the control is on screen'); await act(async () => { (el as HTMLElement).click(); }); };
    try {
      await act(async () => { root.render(<HubBuildSheet job={getJobs()[0]} commands={commands} inputs={inputs} onClose={() => { closed++; }} />); });
      await until(() => !!host.querySelector('[data-build-provider-line]'), 'the sheet shows');
      /* v6.8.8.4 Gate C (rule 19): the sheet opens on the CI lane ("Checked on your CI Mac", first and the default): no script switches,
         no provider retention, nothing one-way. Choosing OpenAI's Hosted Shell brings its words and its checks back. */
      assert.equal(text('[data-build-provider-line]'), "Checked on your CI Mac · gpt-6-sol writes in this job's contained copy");
      assert.deepEqual([...host.querySelectorAll('[data-build-provider] [role="radio"]')].map(r => r.textContent), ['Checked on your CI Mac', 'OpenAI Hosted Shell', 'Claude Managed Agent', 'Antigravity · preview']);
      assert.equal(host.querySelector('[data-build-provider] [role="radio"][aria-checked="true"]')?.textContent, 'Checked on your CI Mac');
      assert.match(text('[data-build-checks-line]'), /^Your sandbox CI VM checks the pushed commit with its own steps\. The draft pull request is offered only when that run is green/);
      assert.equal(host.querySelectorAll('[data-build-checks] [role="switch"]').length, 0, 'no script to choose on the CI lane');
      assert.match(text('[data-build-spend-line]'), /^Spend limit \$2\.00: the job stops before passing it\. Recorded on the grant, which ends after 8 hours\.$/);
      await press(host.querySelector('[data-build-provider] [data-segment="openai-shell"]'));
      /* What Ty should see: provider, pack count and size, retention line, spend limit. */
      assert.equal(text('[data-build-provider-line]'), 'OpenAI Hosted Shell runs it · gpt-6-sol writes');
      assert.match(text('[data-build-base-line]'), /^The draft pull request will target claude\/ecstatic-hopper-n3rktv, the branch this job's copy was made from \(at aaaaaaa; GitHub has the same commit\)\.$/);
      assert.match(text('[data-build-dialogs]'), /title, body and target \(claude\/ecstatic-hopper-n3rktv\)/);
      assert.equal(text('[data-build-pack] [data-pack-count]'), '1,855 of 2,000 entries · 21.6 MB');
      assert.match(text('[data-retention]'), /^OpenAI keeps the code and the results: stored responses for 30 days by default/);
      assert.match(text('[data-build-spend-line]'), /^Spend limit \$2\.00, recorded on the grant, which ends after 8 hours\. Provider-side limits are best effort, not a hard cap/);
      assert.equal(text('[data-build-checks-line]'), 'Each remote check runs: typecheck');
      assert.match(text('[data-build-paths-line]'), /^A checkpoint may change files under: README\.md docs\/ src\/utils\/\. Dependency and build files .* are refused\.$/);
      assert.match(text('[data-build-dialogs]'), /macOS shows the publishing grant .* macOS shows the draft pull request/);
      assert.equal(host.querySelectorAll('select, input[type="checkbox"]').length, 0, 'no native dropdown and no raw checkbox');
      assert.equal(host.querySelectorAll('[data-build-provider] [role="radio"]').length, 4, 'the CI lane and the lanes admission admits, as segments, then Antigravity switched off');

      /* Approve is off until the switch is on. */
      assert.equal(approve().disabled, true); assert.equal(agree().getAttribute('aria-checked'), 'false');
      await press(agree());
      assert.equal(agree().getAttribute('aria-checked'), 'true'); assert.equal(approve().disabled, false);

      /* Changing the provider clears the approval, and the retention line follows the provider shown. */
      await press(host.querySelector('[data-build-provider] [data-segment="anthropic-managed"]'));
      assert.equal(agree().getAttribute('aria-checked'), 'false', 'the approval was for OpenAI; it does not carry to Claude');
      assert.equal(approve().disabled, true);
      assert.equal(text('[data-build-provider-line]'), 'Claude Managed Agent runs it · claude-sonnet-5 writes');
      assert.match(text('[data-retention]'), /^Anthropic keeps the code and the results in the managed session/);

      /* Changing the pack clears it too. */
      await press(agree()); assert.equal(approve().disabled, false);
      const docs = [...host.querySelectorAll('[data-pack-list] [role="switch"]')].find(s => s.getAttribute('aria-label') === 'Send docs');
      await press(docs);
      await until(() => text('[data-build-pack] [data-pack-count]') === '1,842 of 2,000 entries · 21.4 MB', 'the narrower pack shows');
      assert.equal(agree().getAttribute('aria-checked'), 'false', 'the approval was for the pack shown before');
      assert.equal(approve().disabled, true);

      /* Approve hands over exactly what is shown now. */
      await press(agree());
      await press(approve());
      await until(() => closed === 1, 'the sheet closes after approval');
      assert.equal(approved.length, 1);
      assert.deepEqual([approved[0].sheet.environmentId, approved[0].sheet.writer.model, approved[0].sheet.pack.count, approved[0].sheet.pack.omit, approved[0].sheet.checks, approved[0].sheet.spendLimitUsd, !!approved[0].agreed],
        ['anthropic-managed', 'claude-sonnet-5', 1842, ['docs'], ['typecheck'], 2, true]);
      assert.deepEqual(approved[0].sheet.allowedPaths, ['README.md', 'src/utils/'], 'a folder that is not sent cannot be changed');
      assert.equal(approved[0].sheet.target, 'claude/ecstatic-hopper-n3rktv');

      /* A branch whose tip on GitHub is not the copy's commit: the sheet says what to do, and neither the switch nor Approve can be used. */
      base = { ...base, remoteTip: null, relation: 'not-on-github' };
      await act(async () => { root.unmount(); });
      const root2 = createRoot(host);
      await act(async () => { root2.render(<HubBuildSheet job={getJobs()[0]} commands={commands} inputs={inputs} onClose={() => {}} />); });
      await until(() => !!host.querySelector('[data-build-base-line]'), 'the sheet shows again');
      assert.match(text('[data-build-base-line]'), /^Push this branch first: claude\/ecstatic-hopper-n3rktv is not on GitHub yet/);
      assert.equal(host.querySelector('[data-build-base-line]')!.getAttribute('data-build-base-ok'), 'no');
      assert.equal(agree().disabled, true); assert.equal(approve().disabled, true);
      await act(async () => { root2.unmount(); });
    } finally { host.remove(); globalThis.fetch = oldFetch; setHealTransport(null); setGitHubTransportForTests(null); }
  });
  /* v6.8.8.4 Gate E (E1): the repository at its real size (2,086 of 2,000 entries) with "Checked on your CI Mac" chosen. The button
     was off on every lane (a fourth block); the sheet now says what the CI lane does, and the transfer limit gates only a provider lane. */
  await provesAsync({ claim: undefined as never, id: 'v6884.gate_e.over_the_limit_pack_approve_is_on_for_the_ci_lane_and_off_for_a_provider_lane', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubBuildSheet ← sheetApproveBlock / sheetLines / HubPackList purpose="change" (CI lane) vs "send" (provider lane)' }, async () => {
    const j = newJob('Change the message', '', 'Say that LocAI stopped checking.', { output: 'job', jobCeilingUsd: 2 } as never);
    j.roles = [role('lead', 'claude', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('builder', 'gpt', 'gpt-6-sol')];
    j.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'self' }, staged: { at: 1, baseFingerprint: 'f', files: 2226, label: 'self' } } as never;
    j.build = { ticket: { id: '', number: 0, title: '' }, rootId: 'self', receipts: [], events: [] };
    setJobs([j]);
    setHealTransport(async path => path.startsWith('status')
      ? { ok: true, body: { ok: true, staged: true, scripts: { scripts: [{ name: 'typecheck', command: 'tsc -b', kind: 'typecheck', status: 'available' }], proposal: { required: ['typecheck'], advisory: [] } } } }
      : { ok: true, body: { ok: true } });
    const view: PackView = { ok: true, pack: pack({ count: 2086, files: 2078, bytes: Math.round(25.2 * MB), overCap: true }), choice: null };
    const oldFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify(view), { headers: { 'content-type': 'application/json' } })) as typeof fetch;
    const base = { branch: 'main', detached: false, head: 'a'.repeat(40), remoteTip: 'a'.repeat(40), relation: 'same' };
    setGitHubTransportForTests((async (input: RequestInfo | URL) => new Response(JSON.stringify(String(input).endsWith('/session') ? { ok: true, value: { capability: 'c', expiresAt: Date.now() + 60000 } } : { ok: true, value: base }), { headers: { 'content-type': 'application/json' } })) as typeof fetch);
    const approved: SheetState[] = [];
    const commands = { approveBuild: async (_id: string, s: SheetState) => { approved.push(s); return { ok: true }; } } as never;
    /* Claude is not connected: its lane is off and says whose lane it is. */
    const inputs = { connections: [{ id: 'openai', connected: true }], catalogs: { gpt: [{ id: 'gpt-6-sol' }], claude: [] } };
    const host = document.createElement('div'); document.body.append(host);
    const root = createRoot(host);
    const text = (sel: string) => host.querySelector(sel)?.textContent ?? '';
    const agree = () => host.querySelector('[data-build-agree] [role="switch"]') as HTMLButtonElement;
    const approve = () => host.querySelector('[data-build-approve]') as HTMLButtonElement;
    const press = async (el: Element | null | undefined) => { assert.ok(el, 'the control is on screen'); await act(async () => { (el as HTMLElement).click(); }); };
    try {
      await act(async () => { root.render(<HubBuildSheet job={getJobs()[0]} commands={commands} inputs={inputs} onClose={() => {}} />); });
      await until(() => !!host.querySelector('[data-build-provider-line]') && !!host.querySelector('[data-pack-list]'), 'the sheet shows');
      assert.equal(host.querySelector('[data-build-provider] [role="radio"][aria-checked="true"]')?.textContent, 'Checked on your CI Mac');
      /* The CI lane: what the lane does, not a pack list under "What is sent". */
      assert.match(text('[data-build-push-line]'), /^Only the change is pushed: commits to locai\/job-/);
      assert.match(text('[data-build-push-line]'), /the remote transfer limit does not apply/);
      assert.equal(host.querySelectorAll('[data-pack-list]:not([data-pack-purpose="change"])').length, 0, 'no send list on the CI lane');
      assert.ok(!host.textContent!.includes('What a remote check receives'), 'the old heading is gone from this lane');
      assert.ok(!host.textContent!.includes('over the limit'), 'no over-the-limit text on the CI lane');
      const change = host.querySelector('[data-pack-list][data-pack-purpose="change"]');
      assert.ok(change, 'the folder list says what a checkpoint may change');
      assert.match(change!.textContent!, /What a checkpoint may change/);
      assert.ok([...change!.querySelectorAll('[role="switch"]')].every(sw => /^Allow changes under /.test(sw.getAttribute('aria-label') ?? '')), 'the toggles are about changing, not sending');
      assert.match(text('[data-build-dialogs]'), /When sandbox CI is green for the pushed commit/);
      /* A lane that cannot be chosen names itself (v6.8.8.5 Gate L L6: on its own tab's hover; a line under the choice only when the chosen lane cannot run). */
      assert.equal(host.querySelector('[data-build-lane-off]'), null, 'the chosen CI lane works: no other lane\'s absence is written under it');
      assert.match(host.querySelector('[data-build-provider] [data-segment="anthropic-managed"]')?.getAttribute('title') ?? '', /^Claude Managed Agent is not available: /);
      assert.match(host.querySelector('[data-build-provider] [data-segment="gemini-antigravity"]')?.getAttribute('title') ?? '', /^Antigravity · preview is not available: Antigravity · preview can be a seat's environment but not a remote lane: it has no network allowlist LocAI sets and no binary file input\./, 'Antigravity is listed switched off, with why');
      /* Approve: off until the switch is on, then on, with the pack over the limit and no checks. */
      assert.equal(approve().disabled, true);
      await press(agree());
      assert.equal(agree().getAttribute('aria-checked'), 'true');
      assert.equal(approve().disabled, false, 'over the limit with zero checks: Approve is on for the CI lane');
      await press(approve());
      await until(() => approved.length === 1, 'Approve handed the sheet over');
      assert.deepEqual([approved[0].sheet.environmentId, approved[0].sheet.checks, approved[0].sheet.pack.count, approved[0].sheet.pack.cap], ['ci-mac', [], 2086, 2000]);
      assert.match(approved[0].sheet.branch ?? '', /^locai\/job-/, 'the sheet carries the job\'s own branch');
      /* A provider lane: the same pack is over the limit, and Approve stays off. */
      await press(host.querySelector('[data-build-provider] [data-segment="openai-shell"]'));
      await until(() => !!host.querySelector('[data-build-pack] [data-pack-count]'), 'the send list shows');
      assert.match(text('[data-build-pack] [data-pack-count]'), /2,086 of 2,000 entries.*over the limit: untick a folder before a remote check can run/);
      assert.ok(host.textContent!.includes('What a remote check receives'));
      assert.equal(host.querySelector('[data-build-push-line]'), null);
      await press(agree());
      assert.equal(agree().getAttribute('aria-checked'), 'true');
      assert.equal(approve().disabled, true, 'a provider lane over the limit cannot be approved');
      assert.match(approve().getAttribute('title') ?? '', /over the limit/);
      assert.equal(approved.length, 1);
    } finally { await act(async () => { root.unmount(); }); host.remove(); globalThis.fetch = oldFetch; setHealTransport(null); setGitHubTransportForTests(null); }
  });
} finally { finishEvidenceSuite('v6875-gate7 mounted'); }
