// v6.8.7.5 Gate 7 — issue to draft PR as one conversation, end to end on substituted transports. $0; nothing leaves the
// machine. Real on LocAI's side: hubCommands (start, go, approveBuild), the consent sheet's binding, planJob/runJob, the
// remote lane (transfer, the actual verify helper, checkpoint ingest), the production publisher with its native-dialog
// seam, and the ticket store. Substituted: the model providers (a Lead stream and a Hosted Shell replica), GitHub's Git
// Data API (a local bare repository) and the launcher's pack route.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import AdmZip from 'adm-zip';
import { publisherFixture, fixtures } from '../support/publisherFixture';
import { createRemoteCoordinator } from '../../scripts/heal/remote-coordinator.mjs';
import { remoteLaneOf } from '../../scripts/heal/remote-lane.mjs';
import { status as healStatusOf, approveProfile, diff, tool, planMapFor } from '../../scripts/heal/session.mjs';
import { setHealTransport } from '../../src/utils/healClient';
import { setGitHubTransportForTests } from '../../src/utils/githubClient';
import { ensureJobsLoaded, getJobs, isJobBusy, planRange, patchJob } from '../../src/utils/hub';
import { jobPlaceLabel } from '../../src/utils/hubBuildThread';
import { planCallFigure } from '../../src/utils/hubPlanBudget';
import { hubCommands } from '../../src/utils/hubCommands';
import { agreeSheet, baseCheck, changeSheet, chooseLane, isAgreed, loadSheetFacts, openSheet, sheetLines, sheetPack, ticketBrief, fixWithHubOffer } from '../../src/utils/hubBuild';
import { jobThread } from '../../src/utils/hubThread';
import { buildRow, branchKey } from '../../src/utils/hubProbeRows';
import { applyGitHubTicket, ensureTicketsLoaded, getTickets } from '../../src/utils/tickets';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { runProviderExecution } from '../../src/utils/providerExecution';
import { providerStopLine, type ProviderStopRecord, type ProviderCopyRecord } from '../../src/utils/providerCopy';
import { connections, role, until } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); await ensureTicketsLoaded().catch(() => undefined);

const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
const stream = (text: string) => {
  const events = [{ event_type: 'interaction.created', interaction: { id: `r-${Math.random()}`, status: 'in_progress', model: 'gemini-3.5-flash' } },
    { event_type: 'step.start', index: 0, step: { type: 'model_output' } }, { event_type: 'step.delta', index: 0, delta: { type: 'text', text } }, { event_type: 'step.stop', index: 0 },
    { event_type: 'interaction.completed', interaction: { id: 'done', status: 'completed', usage: { total_input_tokens: 100, total_output_tokens: 50 } } }];
  return new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
};
const CLOSING = /\b(close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+(?:https?:\/\/\S+\/issues\/)?#?\d+/i;
const oldFetch = globalThis.fetch;

try {
  await provesAsync({ claim: undefined as never, id: 'v6875.gate7.ticket_to_draft_pr', evidence: ['production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'WorkQueue offer → hubCommands.start({ticket}) → planJob → go → consent sheet (hubBuild) → approveBuild → production publisher (native seam) → runJob → remote gate → checkpoint push → draft PR → ticket Review' }, async () => {
    let nativeCalls = 0, denyNative = true; const nativeKinds: string[] = [], nativeTargets: string[] = [];
    const f = publisherFixture({ production: true, native: (async (review: { kind?: string }) => { nativeCalls++; nativeKinds.push(String(review?.kind ?? 'grant')); if ((review as { target?: string })?.target) nativeTargets.push(String((review as { target?: string }).target)); if (denyNative) throw new Error('Owner declined'); }) as never });
    /* The job's source folder is on branch `baseline`, not main, and GitHub has `baseline` at the same commit. A `main` exists too, elsewhere. */
    const elsewhere = f.git(f.remote, ['commit-tree', `${f.baseSHA}^{tree}`, '-p', f.baseSHA, '-m', 'main has moved on']);
    f.git(f.remote, ['update-ref', 'refs/heads/main', elsewhere]);
    const coordinator = createRemoteCoordinator({ publisher: f.publisher, resolveJob: () => f.ws });
    let hubJobId = '', transfer: any, packOmit: string[] = [];
    const swap = (b: any) => ({ ...b, ...(b.jobId ? { jobId: f.ws.jobId } : {}) });
    setGitHubTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/session')) return json({ ok: true, value: { capability: 'fixture-capability', expiresAt: Date.now() + 60000 } });
      const b = swap(JSON.parse(String(init?.body)));
      try {
        const value = url.endsWith('/remote') ? await coordinator.handle(b) : await f.publisher.handle(b);
        if (b.action === 'transfer') transfer = value;
        return json({ ok: true, value });
      } catch (e: any) { return json({ ok: false, error: String(e?.message ?? e), code: e?.code ?? 'refused' }, 400); }
    }) as typeof fetch);
    setHealTransport(async (path, init) => {
      if (path === 'stage') { const st = healStatusOf(f.ws); return { ok: true, body: { ok: true, files: st.source.files, baseFingerprint: st.source.baseFingerprint } }; }
      if (path.startsWith('status')) return { ok: true, body: healStatusOf(f.ws) };
      if (path === 'profile') { const p = JSON.parse(String(init?.body)); return { ok: true, body: approveProfile(f.ws, { required: p.required, advisory: p.advisory, networkPolicy: 'offline' }) }; }
      if (path.startsWith('diff?')) return { ok: true, body: diff(f.ws) };
      if (path === 'plan-map') return { ok: true, body: planMapFor(f.ws, { candidates: JSON.parse(String(init?.body)).candidates, text: JSON.parse(String(init?.body)).text }) };
      if (path === 'tool') { const p = JSON.parse(String(init?.body)); return { ok: true, body: await tool(f.ws, p.name, p.args, { canWrite: p.canWrite, taskId: p.taskId, signal: init?.signal }) }; }
      return { ok: false, body: { ok: false, error: `not in this fixture: ${path}` } };
    });
    const packView = () => {
      const entries = [{ path: 'index.js', bytes: 21, hash: 'h1', purpose: null }, { path: 'package.json', bytes: 80, hash: 'h2', purpose: null }, { path: 'package-lock.json', bytes: 90, hash: 'h3', purpose: null }, { path: 'docs/notes.md', bytes: 40, hash: 'h4', purpose: null }]
        .filter(e => !packOmit.some(o => e.path.startsWith(`${o}/`)));
      const bytes = entries.reduce((n, e) => n + e.bytes, 0);
      return { ok: true, choice: packOmit.length ? { omit: packOmit, add: [], touches: [], savedAt: 1 } : null, pack: { schema: 1, kind: 'whole', touches: [], tests: [], entries, files: entries.length, count: entries.length + 4, bytes, cap: { maxEntries: 2000, maxTotalBytes: 64 * 1024 * 1024 }, overCap: false, whole: { entries: 8, bytes: 231 },
        folders: [{ path: '', entries: 3, bytes: 191, total: 3, ticked: true, partial: false }, { path: 'docs', entries: packOmit.includes('docs') ? 0 : 1, bytes: 40, total: 1, ticked: !packOmit.includes('docs'), partial: false }], excluded: [] } };
    };
    const planBodies: string[] = [];
    let planned = false, dispatches = 0, deletes: string[] = [], archive: Buffer | null = null, exportRoot = '';
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input), method = init?.method ?? 'GET', body = typeof init?.body === 'string' ? init.body : '';
      if (url.startsWith('/launcher/heal/pack')) return json(packView());
      if (url.startsWith('/openai/')) {
        if (method === 'DELETE') { deletes.push(url); return json({ deleted: true }); }
        if (url.endsWith('/files') && method === 'POST') return json({ id: `upload-${Math.random()}` });
        if (url.endsWith('/containers')) return json({ id: 'container-1' });
        if (url.endsWith('/responses')) {
          /* The provider replica: unpack what LocAI sent, make the change, and run LocAI's own remote check helper. */
          dispatches++;
          const sent = JSON.parse(body); exportRoot = String(sent.input).match(/\/mnt\/data\/export\/[A-Za-z0-9_-]+/)![0];
          const source = mkdtempSync(join(tmpdir(), 'g7-provider-')), out = mkdtempSync(join(tmpdir(), 'g7-out-')); fixtures.push(source, out);
          new AdmZip(Buffer.from(transfer.base64, 'base64')).extractAllTo(source, true);
          writeFileSync(join(source, 'index.js'), 'console.log("LocAI stopped checking; the provider state is unknown");\n');
          const verify = spawnSync(process.execPath, [join(source, '.locai/remote-verify/verify.mjs'), 'checkpoint', '--out', out], { cwd: source, encoding: 'utf8' });
          assert.equal(verify.status, 0, verify.stderr);
          archive = readFileSync(join(out, transfer.output));
          return json({ id: 'resp_1', status: 'completed', output_text: 'Changed the message and ran the check.', usage: { input_tokens: 10, output_tokens: 2 } });
        }
        if (url.endsWith('/content')) return new Response(archive!, { headers: { 'content-type': 'application/zip' } });
        if (url.endsWith('/files')) return json({ data: [{ id: 'result', path: `${exportRoot}/${transfer.output}` }], has_more: false });
        if (/\/containers\/container-1$/.test(url)) return json({ id: 'container-1', status: 'running' });
        throw new Error(`Unexpected OpenAI fixture wire ${method} ${url}`);
      }
      let text = 'Done.';
      if (body.includes('acceptanceCriteria') && !planned) { planned = true; planBodies.push(body); text = JSON.stringify({ tasks: [{ title: 'Change the message', detail: 'Edit index.js so the message says LocAI stopped checking.', role: 'builder', dependsOn: [] }],
        acceptanceCriteria: [{ id: 'AC-1', statement: 'The message says LocAI stopped checking.', evidenceKind: 'content', verification: 'Read index.js.', required: true, mechanism: 'reviewer', covers: [1, 2, 3] }] }); }
      else if (/crew finished|closing review/i.test(body)) text = JSON.stringify({ outcome: 'achieved', summary: 'ok', defects: [], checks: ['check'] });
      else if (body.includes('ARTIFACT:')) text = JSON.stringify({ status: 'PASS', detail: 'fixture reviewer', verdicts: { 'AC-1': 'PASS' }, details: { 'AC-1': 'fixture reviewer' } });
      return stream(text);
    }) as typeof fetch;

    const deps = { runTurn: makeRunRoundtableSpeaker({ geminiKey: 'fixture', openaiKey: 'fixture', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never), getConnections: () => connections, onSpend: () => {} };
    const commands = hubCommands(deps as never);
    try {
      /* 1 — the ticket. The brief is the issue: title and body are the ask; its checklist the acceptance lines. */
      const ticket = applyGitHubTicket({ number: 27, id: 'gh-27', url: 'https://github.com/x/y/issues/27', title: 'Video: say what actually stopped', state: 'open', stateReason: null, updatedAt: new Date().toISOString(), createdAt: new Date().toISOString(), labels: [], milestone: null, assignees: [], isIndex: false,
        body: 'When checking on a video fails, LocAI says the generation stopped. LocAI only stopped checking.\n\nWhere: `index.js`, the message.\n\n- [ ] The message says LocAI stopped checking\n- [x] No wording claims the generation was cancelled\n' });
      const brief = ticketBrief(ticket);
      assert.match(brief.ask, /^Video: say what actually stopped\n\nWhen checking on a video fails/);
      assert.ok(!brief.ask.includes('[ ]'), 'the checklist is not repeated in the ask');
      assert.deepEqual(brief.acceptance, ['The message says LocAI stopped checking', 'No wording claims the generation was cancelled']);
      assert.equal(fixWithHubOffer([ticket, ticket], 'fixture').many, true, 'several tickets keep the older flow, and the offer says so');
      assert.equal(fixWithHubOffer([ticket], undefined).enabled, false);

      const started = commands.start({ ticket: { ticketId: ticket.id, rootId: 'fixture' }, settings: { jobCeilingUsd: 5, reviewPolicy: 'off', compactAtEnd: false, maxRepairs: 0, allowUnknownSpend: true } as never,
        roles: [role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false, ceilingUsd: 2 }), role('builder', 'gpt', 'gpt-6-sol', { ceilingUsd: 2 }), role('checker', 'gemini', 'gemini-3.5-flash', { canWrite: false, ceilingUsd: 2 })] });
      assert.equal(started.ok, true, started.reason); hubJobId = started.jobId!;
      const J = () => getJobs().find(j => j.id === hubJobId)!;
      /* v6.8.8.4 Gate C (C6, rule 19): a repository start is one path. Starting stages the copy (its commit), checks the base,
         reads the planning map and then plans on that same press (the estimate was shown before it); it used to wait for a
         second "Plan" press. The job is a code job on the staged copy, and its header says so. */
      assert.equal(started.planning, true, 'a repository start plans on the press that started it');
      await until(() => !!J().codeJob?.staged && !!J().planMap, 'the copy is staged and the planning map is read', 20000);
      await until(() => J().status === 'planned', 'the plan', 20000).catch(e => { throw new Error(`${e.message}: ${JSON.stringify({ status: J().status, failure: J().planFailure, staging: J().codeJob?.staging, events: J().build?.events.map(x => x.text), log: (J().log ?? []).slice(-4).map(l => l.text) })}`); });
      assert.equal(planned, true, 'one planning call was sent by the start'); assert.ok((J().totalUsd ?? 0) > 0);
      assert.equal(jobPlaceLabel(J(), null), 'Code job · staged copy of fixture (3 files)', 'not "Standalone"');
      assert.deepEqual(J().planMap!.touches, [], 'this fixture copy has no file under src/, scripts/, tests/ or server/, which is what the code map covers');
      /* Item 6 — the estimate on the button is what the planning turn will carry: the map, the issue and the sheet. */
      const shown = planRange(J());
      const lead = J().roles.find(r => r.kind === 'lead')!;
      const floor = planCallFigure({ provider: lead.provider, model: lead.model, requestChars: J().goal.length + J().planMap!.text.length });
      assert.ok(shown.high > floor.high, `the figure prices the whole request (the map, the issue, the sheet) at the output cap: ${JSON.stringify(shown)} vs ${JSON.stringify(floor)}`);
      assert.equal((J() as { presetId?: string }).presetId, undefined, 'no preset on this route');
      assert.equal(planBodies.length, 1); assert.ok(planBodies[0].includes('CODE MAP of the staged copy') && planBodies[0].includes('You have NO tools in this turn'), 'the Lead is given the map and the lines LocAI found');
      /* Corrective 3: one planning request, and its wire body carries no tool schema of any kind. */
      assert.ok(!/"(tools|functionDeclarations|function_declarations|toolConfig|tool_config)"/.test(planBodies[0]), 'no tool schemas on the planning request');
      assert.equal(J().planBudget!.checkedUsd, shown.high, 'the figure checked before the call is the figure the button showed');
      assert.ok(J().planBudget && J().planBudget!.limitUsd > 0 && J().planBudget!.limitUsd <= 0.25 * 5 + 1e-9 && Math.abs(J().planBudget!.limitUsd - Math.min(2 * J().planBudget!.estimateHighUsd, 1.25)) < 1e-9, 'the planning limit: twice the estimate shown, never above 25% of the ceiling');
      assert.deepEqual(J().ticketIds, [ticket.id]);
      assert.equal(J().codeJob?.mode, 'fix'); assert.ok(J().codeJob?.staged, 'the copy was staged as part of starting');
      assert.deepEqual(J().brief?.acceptance, brief.acceptance);
      assert.deepEqual(J().roles.map(r => r.id), ['lead', 'builder', 'checker'], 'v6.8.8.4 Gate G4 (rule 19): the read-only checker Ty seated is kept (it was dropped); it reads the diff and writes nothing');
      assert.deepEqual([J().build?.base?.branch, J().build?.base?.head], ['baseline', f.baseSHA], 'the branch the copy was made from is recorded when it is staged');

      /* 2 — Go opens the sheet. Nothing is enrolled, granted or sent by that press. */
      const first = commands.go(hubJobId);
      assert.equal(first.ok, false); assert.equal(first.needsBuildConsent, true, first.reason);
      assert.equal(remoteLaneOf(f.ws.dir), null); assert.equal(f.writes.length, 0); assert.equal(nativeCalls, 0);
      const inputs = { connections: [{ id: 'openai', connected: true }, { id: 'anthropic', connected: true }], catalogs: { gpt: [{ id: 'gpt-6-sol' }], claude: [{ id: 'claude-sonnet-5' }] } };
      /* v6.8.8.4 Gate C (C4): the sheet opens on the CI Mac. This file proves the provider-sandbox lane, so the sheet is opened on it the way a returning job's last choice does (build.consent.environmentId). */
      patchJob(hubJobId, j => ({ build: { ...j.build!, consent: { environmentId: 'openai-shell' } as never } }));
      const facts = await loadSheetFacts(hubJobId, inputs);
      assert.equal(facts.ok, true, facts.reason);
      assert.deepEqual(facts.lanes.map(l => [l.id, l.enabled]), [['ci-mac', true], ['openai-shell', true], ['anthropic-managed', true], ['gemini-antigravity', false]], 'the CI Mac is listed first (the default on a new job), then the lanes admission admits; Antigravity is listed but switched off (a seat environment, never a lane)');
      /* This file proves the provider-sandbox lane (it keeps working as built); the CI Mac lane is proved in tests/work-queue/v6884-gate-c-publisher.ts and tests/hub-execution/v6884-gate-c-hub.ts. */
      const laneOf = (fx: { lanes: typeof facts.lanes }, id: string) => fx.lanes.find(l => l.id === id)!;
      const openAi = (fx: { sheet?: typeof facts.sheet; lanes: typeof facts.lanes } = facts) => chooseLane(openSheet(fx.sheet!), laneOf(fx, 'openai-shell'));
      const lines = sheetLines(openAi().sheet, facts.pack);
      assert.equal(facts.base?.ok, true, facts.base?.line); assert.equal(facts.sheet!.target, 'baseline');
      assert.equal(lines.target, 'The draft pull request will target baseline, the branch this job\'s copy was made from.');
      assert.equal(lines.provider, 'OpenAI Hosted Shell runs it · gpt-6-sol writes');
      assert.equal(lines.pack, '8 of 2,000 entries · 231 bytes');
      assert.match(lines.retention, /^OpenAI keeps the code and the results/);
      assert.match(lines.spend, /^Spend limit \$5\.00/);
      assert.deepEqual(facts.sheet!.checks, [], 'the launcher proposes no check for this copy, so none is switched on for you');
      assert.deepEqual(facts.scripts, ['check'], 'its script is offered as a switch');
      const none = await commands.approveBuild(hubJobId, agreeSheet(openAi(), J()));
      assert.equal(none.ok, false); assert.match(none.reason!, /at least one check/);
      assert.deepEqual(facts.sheet!.allowedPaths, ['docs/', 'index.js', 'package-lock.json', 'package.json']);

      /* The approval is bound to what is shown: a provider change clears it, and so does a pack change. */
      const withCheck = changeSheet(openAi(), { checks: ['check'] });
      const agreed = agreeSheet(withCheck, J());
      assert.equal(isAgreed(agreed, J()), true);
      const claude = chooseLane(agreed, laneOf(facts, 'anthropic-managed'));
      assert.equal(claude.sheet.environmentId, 'anthropic-managed'); assert.equal(claude.agreed, null, 'changing the provider clears the approval');
      assert.match(sheetLines(claude.sheet).retention, /^Anthropic keeps/);
      const stale = await commands.approveBuild(hubJobId, { sheet: claude.sheet, agreed: agreed.agreed });
      assert.equal(stale.ok, false); assert.match(stale.reason!, /changed after you approved/);
      packOmit = ['docs'];
      const narrower = sheetPack(agreed, packView() as never);
      assert.equal(narrower.agreed, null, 'changing the pack clears the approval'); assert.equal(narrower.sheet.pack.count, 7);
      const stalePack = await commands.approveBuild(hubJobId, agreed);
      assert.equal(stalePack.ok, false); assert.match(stalePack.reason!, /What would be sent changed after you approved/);
      packOmit = [];
      assert.equal(remoteLaneOf(f.ws.dir), null, 'a refused approval enrols nothing'); assert.equal(f.writes.length, 0);

      /* The target branch must be on GitHub at the staged copy's commit, or the sheet says what to do and Go stays blocked. */
      const blocked = async (label: string, line: RegExp) => {
        const fx = await loadSheetFacts(hubJobId, inputs);
        assert.equal(fx.base?.ok, false, label); assert.match(fx.base!.line, line, label);
        const r = await commands.approveBuild(hubJobId, agreeSheet(changeSheet(openAi(fx), { checks: ['check'] }), J()));
        assert.equal(r.ok, false, label); assert.match(r.reason!, line, label);
        assert.equal(remoteLaneOf(f.ws.dir), null, `${label}: nothing is enrolled`); assert.equal(f.writes.length, 0); assert.equal(nativeCalls, 0, `${label}: no dialog is raised`);
      };
      f.git(f.remote, ['update-ref', 'refs/heads/baseline', elsewhere]);
      await blocked('GitHub has commits the copy does not', /^Pull first: GitHub has commits on baseline that this job's copy does not/);
      f.git(f.remote, ['update-ref', '-d', 'refs/heads/baseline']);
      await blocked('the branch is not on GitHub', /^Push this branch first: baseline is not on GitHub yet/);
      f.git(f.remote, ['update-ref', 'refs/heads/baseline', f.baseSHA]);
      f.git(f.root, ['checkout', '--detach', '-q']);
      await blocked('a detached HEAD', /not on a branch \(detached HEAD\)/);
      f.git(f.root, ['checkout', '-q', 'baseline']);
      assert.match(baseCheck({ at: 1, branch: 'b', head: 'a'.repeat(40) }, { branch: 'b', detached: false, head: 'a'.repeat(40), remoteTip: 'c'.repeat(40), relation: 'local-ahead' }).line, /^Push this branch first: this Mac has commits on b that GitHub does not/);
      assert.match(baseCheck({ at: 1, branch: 'b', head: 'a'.repeat(40) }, { branch: 'b', detached: false, head: 'd'.repeat(40), remoteTip: 'd'.repeat(40), relation: 'same' }).line, /has moved since/);
      assert.equal((await loadSheetFacts(hubJobId, inputs)).base?.ok, true, 'and it is clear again once GitHub matches');

      /* 3 — a refused native dialog leaves no branch and no pull request, and nothing runs. */
      const again = agreeSheet(chooseLane(claude, laneOf(facts, 'openai-shell')), J());
      const refused = await commands.approveBuild(hubJobId, again);
      assert.equal(refused.ok, false); assert.equal(nativeCalls, 1);
      assert.match(refused.reason!, /no branch and no pull request/);
      assert.equal(f.writes.length, 0, 'no GitHub write of any kind');
      assert.throws(() => f.git(f.remote, ['rev-parse', '--verify', `refs/heads/locai/issue-27-job-${f.ws.jobId}`]), 'no branch');
      assert.equal(isJobBusy(hubJobId), false); assert.equal(J().build?.grant, undefined); assert.equal(dispatches, 0, 'no code was sent');
      assert.ok(jobThread(J()).some(e => e.title === 'Publishing grant not approved'));

      /* 4 — approved: the grant dialog, the run, the remote check, the push, the draft PR dialog. */
      denyNative = false;
      const facts2 = await loadSheetFacts(hubJobId, inputs);
      assert.deepEqual(facts2.sheet!.checks, ['check'], 'the sheet opens on what you chose last time');
      const ok = await commands.approveBuild(hubJobId, agreeSheet(openAi(facts2), J()));
      assert.equal(ok.ok, true, ok.reason);
      await until(() => !!J().build?.pr || J().build!.events.some(e => e.kind === 'pr-refused' || (e.kind === 'problem' && e.at > J().build!.grant!.at)), 'the draft PR step', 30000).catch(e => { throw new Error(`${e.message}: ${JSON.stringify({ status: J().status, busy: isJobBusy(hubJobId), tasks: J().tasks.map(t => [t.title, t.status, t.blockedReason ?? t.note]), events: J().build?.events.map(x => x.text), log: (J().log ?? []).slice(-6).map(l => l.text) })}`); });
      const build = J().build!;
      assert.ok(build.pr, JSON.stringify(build.events.map(e => e.text)));
      assert.equal(nativeCalls, 3, 'one refused grant, one approved grant, one draft PR');
      assert.deepEqual(nativeKinds.slice(1).map(k => (k === 'draft-pull-request' ? k : 'grant')), ['grant', 'draft-pull-request']);
      assert.equal(dispatches, 1);
      assert.equal(build.receipts.length, 1);
      assert.deepEqual([build.receipts[0].passed, build.receipts[0].checksPassed, build.receipts[0].checksFailed, build.receipts[0].changed, build.receipts[0].publication], [true, 1, 0, 1, 'pushed']);
      assert.deepEqual([build.diff?.files, build.diff?.added, build.diff?.removed], [1, 1, 1]);
      assert.equal(build.pr!.draft, true); assert.equal(build.pr!.target, 'baseline', 'the draft PR targets the branch the copy was staged from, not main');
      assert.deepEqual(nativeTargets, ['baseline'], 'the second macOS dialog names the real target branch');
      assert.equal(f.git(f.remote, ['rev-parse', `refs/heads/${build.pr!.branch}^`]), f.baseSHA, 'the job branch holds one commit on top of the staged copy\'s commit: only the fix'); assert.equal(build.pr!.branch, `locai/issue-27-job-${f.ws.jobId}`);
      assert.equal(f.git(f.remote, ['show', `refs/heads/${build.pr!.branch}:index.js`]), 'console.log("LocAI stopped checking; the provider state is unknown");');
      assert.equal(f.writes.filter(w => w === 'POST /pulls').length, 1);
      assert.ok(!f.writes.some(w => w.includes('/merge') || w.includes('/issues/') || w.includes('ready_for_review')), 'never merges, never marks ready, never touches the issue');
      assert.deepEqual(deletes, ['/openai/v1/responses/resp_1'], 'the stored response is deleted once LocAI has the result; the container stays');

      /* The conversation, in the order it happened. */
      const thread = jobThread(J());
      const at = (pred: (e: (typeof thread)[number]) => boolean, label: string) => { const i = thread.findIndex(pred); assert.ok(i >= 0, `${label} is in the conversation: ${thread.map(e => `${e.kind}:${e.title}`).join(' | ')}`); return i; };
      const order = [at(e => e.kind === 'plan', 'the plan'), at(e => e.title === 'You approved what leaves this Mac' && /OpenAI Hosted Shell/.test(e.text ?? ''), 'the consent'), at(e => e.title === 'Publishing grant', 'the grant'),
        at(e => e.kind === 'turn', 'the worker turn'), at(e => e.title === 'Before the remote call', 'what the remote call carries'), at(e => e.kind === 'receipt', 'the remote check receipt'), at(e => e.kind === 'diff', 'the diff summary'), at(e => e.kind === 'pr', 'the draft PR')];
      assert.deepEqual(order, [...order].sort((a, b) => a - b), 'in the order they happened');
      /* Item 10 — before the remote call was sent: what it carries and its estimate, from the request, against the ceiling. */
      assert.equal(J().remoteCalls?.length, 1); assert.equal(J().remoteCalls![0].sent, true); assert.equal(J().remoteCalls![0].files, 2);
      assert.match(thread.find(e => e.title === 'Before the remote call')!.text!, /^This remote call carries about [\d,]+ tokens of instructions and tool definitions and 2 files \(.*the pack as one archive\)\. .*Estimate: up to \$[\d.]+ at the list price.* is left under this job's \$5\.00 ceiling\.$/);
      const receipt = thread.find(e => e.kind === 'receipt')!, pr = thread.find(e => e.kind === 'pr')!;
      assert.match(receipt.text!, /ran check; passed \(1 passed, 0 failed\); 1 file changed; pushed as [a-f0-9]{10}/); assert.equal(receipt.status, 'pass');
      assert.equal(thread.find(e => e.kind === 'diff')!.text, 'Diff: 1 file changed, 1 line added, 1 removed.');
      assert.ok(pr.link?.href, 'the draft PR line carries its link');
      for (const e of thread) assert.ok(!CLOSING.test(`${e.title} ${e.text ?? ''}`), `no closing keyword in the conversation: ${e.title}`);

      /* The page's numbers-and-flags row for stage hub-build (what the probe reads on the Mac). */
      const row = buildRow(J(), { total: 3, kinds: { hub: 1, poll: 2 } }, 12, true);
      assert.deepEqual([row.fromTicket, row.issueNumber, row.consentApproved, row.grantApproved, row.writingOverlaps, row.remoteChecksPassed, row.remoteChecksFailed, row.lastRemoteCheckPushed, row.packEntries, row.packCap, row.providerCopiesDeleted, row.providerCopiesNotDeleted, row.prExists, row.prDraft, row.prTargetsBase, row.finished, row.openHub],
        [true, 27, true, true, 0, 1, 0, true, 8, 2000, 1, 0, true, true, true, true, 1]);
      assert.ok(Object.values(row).every(v => typeof v === 'number' || typeof v === 'boolean'), 'numbers and flags only');
      assert.ok(row.planningEstimateMilliUsd > 0 && row.planningLimitMilliUsd > 0 && row.remoteCallsShown === 1 && row.remoteCallsNotSent === 0, JSON.stringify(row));
      assert.equal(row.baseBranchKey, branchKey('baseline'), 'the base branch travels as a number, never as its name');
      /* A Stop recorded on a task, and a copy the provider kept, each appear as a line. */
      const withStop = { ...J(), tasks: J().tasks.map(t => ({ ...t, providerStop: { environmentId: 'anthropic-managed', at: Date.now(), action: 'interrupt-sent' as const, confirmed: false, left: [{ kind: 'anthropic-session' as const, id: 'sesn_1' }] },
        providerCopy: { environmentId: 'openai-shell', deleted: 0, notDeleted: 1, attempts: [{ kind: 'openai-response' as const, id: 'resp_9', deleted: false, error: 'HTTP 500', at: Date.now() }] } })) };
      const providerLines = jobThread(withStop).filter(e => e.kind === 'provider');
      assert.deepEqual(providerLines.map(e => e.title).sort(), ['Provider copy not deleted', 'Stopped at the provider']);
      assert.match(providerLines.find(e => e.title === 'Stopped at the provider')!.text!, /did not confirm the session stopped\. Left at Anthropic: Claude managed session sesn_1/);
      assert.match(providerLines.find(e => e.title === 'Provider copy not deleted')!.text!, /^Provider copy not deleted: OpenAI stored response resp_9 \(HTTP 500\)/);

      /* The ticket moved to Review when the draft PR existed; it is not closed or resolved. */
      const t = getTickets().find(x => x.id === ticket.id)!;
      assert.equal(t.status, 'review'); assert.equal(t.reviewPr?.number, build.pr!.number);
      assert.equal(applyGitHubTicket(ticket.github!).status, 'review', 'a refresh from GitHub keeps it in Review while the draft PR exists');
    } finally { setHealTransport(null); setGitHubTransportForTests(null); globalThis.fetch = oldFetch; }
  });

  /* Item 4 — Stop during a remote run ends the run at the provider, is recorded, and says what is left there. */
  await provesAsync({ claim: undefined as never, id: 'v6875.gate7.stop_ends_the_provider_run', evidence: ['production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'runProviderExecution (Hosted Shell) aborted mid-dispatch with onStopped → DELETE /containers/{id} → ProviderStopRecord; the next run starts a fresh container' }, async () => {
    const calls: Array<{ url: string; method: string }> = []; let containers = 0, deleteStatus = 200, hold: (() => void) | null = null;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input), method = init?.method ?? 'GET'; calls.push({ url, method });
      if (method === 'DELETE') return json({}, deleteStatus);
      if (url.endsWith('/containers')) return json({ id: `cntr_${++containers}` });
      if (url.endsWith('/files') && method === 'POST') return json({ id: 'up' });
      if (url.endsWith('/responses')) return new Promise<Response>((_, reject) => { hold = () => reject(new DOMException('Aborted', 'AbortError')); init?.signal?.addEventListener('abort', () => hold?.()); });
      if (/\/containers\/cntr_\d+$/.test(url)) return json({ id: url.split('/').pop(), status: 'running' });
      throw new Error(`Unexpected fixture wire ${method} ${url}`);
    }) as typeof fetch;
    try {
      const run = (actionId: string, ctrl: AbortController, stops: ProviderStopRecord[], copies: ProviderCopyRecord[]) => runProviderExecution({ provider: 'openai', model: 'gpt-6-sol', key: 'fixture', surface: 'hub', scopeId: 'g7-stop', actionId, generalUnknownApproved: true,
        config: { environmentId: 'openai-shell', allowUnknownCost: true, allowance: { network: 'allowlist', allowedDomains: ['registry.npmjs.org'] } }, prompt: 'Work', system: '', files: [{ name: 'a.txt', text: 'a' }], requiredOutputs: ['out.txt'], signal: ctrl.signal,
        importFiles: async () => {}, onStopped: r => stops.push(r), onProviderCopy: r => copies.push(r) });
      const stops: ProviderStopRecord[] = [], copies: ProviderCopyRecord[] = [], ctrl = new AbortController();
      const running = run('stop-1', ctrl, stops, copies);
      await until(() => !!hold, 'the dispatch is in flight', 5000);
      ctrl.abort();
      await assert.rejects(running);
      assert.deepEqual(calls.filter(c => c.method === 'DELETE').map(c => c.url), ['/openai/v1/containers/cntr_1'], 'Stop deletes the container the run works in');
      assert.equal(stops.length, 1); assert.deepEqual([stops[0].action, stops[0].confirmed, stops[0].left.length], ['runtime-deleted', true, 0]);
      assert.match(providerStopLine(stops[0]), /^Stopped at OpenAI: .*Left at OpenAI: nothing LocAI holds an id for/);
      /* A failed delete is said, with what is left. */
      hold = null; deleteStatus = 500;
      const stops2: ProviderStopRecord[] = [], ctrl2 = new AbortController();
      const second = run('stop-2', ctrl2, stops2, []);
      await until(() => !!hold, 'the second dispatch is in flight', 5000);
      assert.equal(containers, 2, 'after a confirmed Stop the reopened job starts in a fresh container, with no second delete of the first');
      ctrl2.abort(); await assert.rejects(second);
      assert.deepEqual([stops2[0].confirmed, stops2[0].left.map(c => c.id)], [false, ['cntr_2']]);
      assert.match(providerStopLine(stops2[0]), /could not be deleted \(HTTP 500\)\. Left at OpenAI: OpenAI container cntr_2/);
      /* Without the caller's request, an abort behaves exactly as before: nothing is deleted. */
      const before = calls.filter(c => c.method === 'DELETE').length; hold = null; deleteStatus = 200;
      const ctrl3 = new AbortController();
      const third = runProviderExecution({ provider: 'openai', model: 'gpt-6-sol', key: 'fixture', surface: 'hub', scopeId: 'g7-plain', actionId: 'plain-1', generalUnknownApproved: true, config: { environmentId: 'openai-shell', allowUnknownCost: true }, prompt: 'Work', system: '', files: [], requiredOutputs: ['out.txt'], signal: ctrl3.signal, importFiles: async () => {} });
      await until(() => !!hold, 'the plain dispatch is in flight', 5000);
      ctrl3.abort(); await assert.rejects(third);
      assert.equal(calls.filter(c => c.method === 'DELETE').length, before, 'other surfaces keep their runtime on abort');
    } finally { globalThis.fetch = oldFetch; }
  });
} finally { for (const dir of fixtures) rmSync(dir, { recursive: true, force: true }); finishEvidenceSuite('v6875-gate7'); }
