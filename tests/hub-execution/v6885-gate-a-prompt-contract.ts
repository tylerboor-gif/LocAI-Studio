// v6.8.8.5 Gate A (A2) — the prompt contract of a repository job's three seats, read from the product's own assembled text.
// Cause (Ty's Mac, 12-01): a contained code job's writer was told "No project files are in scope" while its briefing named workspace_search
// and workspace_read, and it obeyed the first. Here a repository job is started both ways Ty starts one (the one box with "LocAI's code" on,
// and Hub > Squad > New models > "Integrate with the Hub"), planned, released as Go releases it, and every seat's real turn is assembled:
//   the Lead  planRequestFor(job, lead)                     (sent with no tools)
//   the writer workerTurnFor + workerToolsFor               (the tools it is sent)
//   the checker checkerTurnFor                              (sent with no tools)
// For each seat: it never says no files are in scope, never sends the model to settings or asks anyone to enable access; every tool the text
// names is on that seat's list and every file tool on the list is named. Expectations hold tool names, file names and the regexes below only.
// LOCAI_DUMP_TURNS=<path> writes every assembled turn there as Markdown, for a reviewer. $0: nothing leaves the machine.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { rmSync, writeFileSync } from 'node:fs';
import { fixtures } from '../support/publisherFixture';
import { ensureJobsLoaded, setJobs, planRequestFor, workerTurnFor, workerToolsFor, checkerTurnFor, hubThreadStore, patchJob, type HubRole } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { releaseHeldFiles } from '../../src/utils/hubJobFiles';
import { scriptedEngine } from '../support/fixtures';
import { repositoryJobRig, startRepositoryJob, J, BOX_FILE, MODEL, type StartMode } from '../support/repositoryJobRig';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

/** Every workspace and file tool the product has; the memory tool is not one. */
const FILE_TOOL = /\b(workspace_[a-z_]+|read_file|list_files|search_sources|job_report_write|repo_[a-z_]+|write_file|edit_file)\b/g;
const NO_FILES = /no (project )?files are in scope/i;
const SENT_TO_SETTINGS = /job settings|in the settings|enable (file )?access|grant (file )?access|ask (ty|the user|the lead|the owner) to (enable|allow|give|grant)|(enable|allow|give|grant) (me|the crew|the workers) access/i;
const namedIn = (text: string) => [...new Set(text.match(FILE_TOOL) ?? [])].sort();

interface Turn { seat: 'Lead' | 'Writer' | 'Checker'; mode: StartMode; system: string; user: string; tools: Array<{ name: string; description: string }> }
const dump: Turn[] = [];

/** Start the job the way `mode` says, plan it, release its attachments as Go does, and assemble the three seats' turns. */
async function seats(mode: StartMode, lane?: 'ci-verified') {
  const r = repositoryJobRig({ ci: 'green', size: 'small', mode, engine: ({ plan }) => scriptedEngine({ plan }) });
  try {
    const id = await startRepositoryJob(r);
    await releaseHeldFiles(hubThreadStore, id);
    if (lane) patchJob(id, j => ({ codeJob: { ...j.codeJob!, lane } }));
    const job = J(id);
    const lead = job.roles.find(x => x.kind === 'lead') as HubRole, writer = job.roles.find(x => x.id === 'builder') as HubRole;
    const task = job.tasks.find(t => t.title === r.taskTitle)!;
    assert.ok(task, `the plan's one task is on the job: ${job.tasks.map(t => t.title)}`);
    const criteria = job.acceptanceContract?.criteria ?? (r.plan as { acceptanceCriteria: never[] }).acceptanceCriteria;
    const leadReq = planRequestFor(job, lead);
    const w = await workerTurnFor(job, task, writer);
    const writerTools = (workerToolsFor(job, writer) as Array<{ name: string; description: string }>).map(t => ({ name: t.name, description: t.description }));
    const c = checkerTurnFor(job, task, criteria as never, [], { changes: [{ path: r.file, kind: 'modified' }], diffText: `--- a/${r.file}\n+++ b/${r.file}\n@@ -1,2 +1,2 @@\n-// before\n+// after\n export const x = 1;` });
    const lt: Turn = { seat: 'Lead', mode, system: leadReq.system, user: leadReq.planPrompt, tools: [] };
    const wt: Turn = { seat: 'Writer', mode, system: w.system, user: w.user, tools: writerTools };
    const ct: Turn = { seat: 'Checker', mode, system: c.system, user: c.user, tools: [] };
    dump.push(lt, wt, ct);
    return { r, job, task, lead: lt, writer: wt, checker: ct, checkerSeat: c.role };
  } finally { await r.cleanup(); }
}

try {
  for (const mode of ['box', 'integrate'] as const) {
    await provesAsync({ claim: undefined as never, id: `v6885.a2.${mode}_every_seat_reads_the_files_it_is_given_and_names_only_tools_it_has`, evidence: ['production-callsite', 'production-behavior'],
      sourceRef: 'hub.ts planRequestFor / workerTurnFor / workerToolsFor / checkerTurnFor over hubJobWorkspace.jobWorkspace, after hubCommands.start and releaseHeldFiles' }, async () => {
      const s = await seats(mode);
      assert.ok(s.job.codeJob?.staged, 'the job has a staged copy');
      for (const t of [s.lead, s.writer, s.checker]) {
        const text = `${t.system}\n${t.user}`;
        /* a. */
        assert.doesNotMatch(text, NO_FILES, `${mode} ${t.seat}: says no files are in scope`);
        assert.doesNotMatch(text, SENT_TO_SETTINGS, `${mode} ${t.seat}: sends the model to settings or asks for access`);
      }
      /* b. The writer: every file tool the text names is on its list, and every file tool on the list is named. */
      const wText = `${s.writer.system}\n${s.writer.user}`, wNamed = namedIn(wText), wList = s.writer.tools.map(t => t.name).filter(n => /^(workspace_[a-z_]+|read_file|list_files|search_sources|job_report_write|repo_[a-z_]+|write_file|edit_file)$/.test(n)).sort();
      assert.deepEqual(wNamed.filter(n => !wList.includes(n)), [], `${mode} Writer: names tools it is not given (tools: ${wList})`);
      assert.deepEqual(wList.filter(n => !wNamed.includes(n)), [], `${mode} Writer: is given tools its text never names (named: ${wNamed})`);
      /* b. The Lead and the checker have no tools. */
      assert.deepEqual([s.lead.tools.length, s.checker.tools.length], [0, 0]);
      assert.match(`${s.lead.system}\n${s.lead.user}`, /have no tools/i, `${mode} Lead: says it has no tools`);
      assert.deepEqual(namedIn(`${s.checker.system}\n${s.checker.user}`), [], `${mode} Checker: names a tool though it is sent none`);
      /* The Lead's text names a tool only in a sentence about the workers. */
      for (const sentence of `${s.lead.system}\n${s.lead.user}`.split(/(?<=[.!?])\s+|\n+/)) {
        const named = sentence.match(FILE_TOOL);
        if (named) assert.match(sentence, /workers?|crew/i, `${mode} Lead: names ${named} outside a sentence about the workers: ${sentence.slice(0, 200)}`);
      }
      /* The checker is a different provider from the writer. */
      assert.ok(s.checkerSeat && s.checkerSeat.provider !== 'gpt', 'the checker seat is not on the writer\'s provider');
      /* c. The task names what the job is for. */
      const taskText = `${s.task.title}\n${s.task.detail}\n${s.writer.user}`;
      if (mode === 'box') {
        assert.ok(taskText.includes(BOX_FILE), 'the writer\'s task names src/utils/hubCost.ts');
      } else {
        assert.ok(taskText.includes(MODEL.model), 'the writer\'s task names the model');
        assert.ok(wText.includes(`wire-in-${MODEL.model}.md`), 'the writer\'s text lists the brief file');
        assert.ok(wList.includes('read_file'), `the writer can read the brief file: ${wList}`);
      }
    });
  }

  /* d. The CI lane writer's tools: the copy's read and write tools, no run_check, no search_sources. It is the lane Go's sheet picks by default; the job is put on it as the sheet does. */
  for (const mode of ['box', 'integrate'] as const) {
    await provesAsync({ claim: undefined as never, id: `v6885.a2.${mode}_the_ci_lane_writer_is_offered_the_copy_s_read_and_write_tools_and_no_check_runner`, evidence: ['production-callsite', 'production-behavior'],
      sourceRef: 'hub.ts workerToolsFor → toolsForRole over hubJobWorkspace.jobWorkspace (lane ci-verified)' }, async () => {
      const s = await seats(mode, 'ci-verified');
      assert.equal(s.job.codeJob?.lane, 'ci-verified');
      const names = s.writer.tools.map(t => t.name), text = `${s.writer.system}\n${s.writer.user}`;
      for (const n of ['workspace_read', 'workspace_search', 'workspace_edit', 'workspace_write']) assert.ok(names.includes(n), `${mode}: ${n} is on the CI lane writer's list: ${names}`);
      for (const n of ['workspace_run_check', 'search_sources']) assert.ok(!names.includes(n), `${mode}: ${n} is not on the CI lane writer's list: ${names}`);
      /* and its text still names exactly the tools it is given (a. and b. on this lane) */
      const listed = names.filter(n => new RegExp(`^${FILE_TOOL.source}$`).test(n)), named = namedIn(text);
      assert.deepEqual([named.filter(n => !listed.includes(n)), listed.filter(n => !named.includes(n))], [[], []], `${mode} CI lane Writer: text and tools differ (named ${named}; given ${listed})`);
      assert.doesNotMatch(text, NO_FILES); assert.doesNotMatch(text, SENT_TO_SETTINGS);
    });
  }
} finally {
  const to = process.env.LOCAI_DUMP_TURNS;
  if (to && dump.length) {
    const md = ['# Assembled turns of a repository job (v6.8.8.5 Gate A, A2)', '', 'Read from the product: planRequestFor, workerTurnFor + workerToolsFor, checkerTurnFor.', ''];
    for (const t of dump) {
      md.push(`## ${t.seat} — started from the ${t.mode === 'box' ? 'one box ("LocAI\'s code" on)' : '"Integrate with the Hub"'}`, '', `Tools sent: ${t.tools.length ? t.tools.map(x => x.name).join(', ') : '(none)'}`, '', '### System', '', '```text', t.system, '```', '', '### User', '', '```text', t.user, '```', '');
      if (t.tools.length) md.push('### Tool descriptions', '', ...t.tools.map(x => `- \`${x.name}\`: ${x.description}`), '');
    }
    writeFileSync(to, md.join('\n'));
  }
  for (const dir of fixtures) rmSync(dir, { recursive: true, force: true });
  finishEvidenceSuite('v6885-gate-a-prompt-contract');
}
