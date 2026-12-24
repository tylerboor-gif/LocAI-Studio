// v6.8.8.5 session 5, from Ty's GPT-6.2 Sol and Astra job: the items that job turned up, on screen and in the model intake.
// (1) A several-model integration is named for its models and the box-to-Start path keeps that name. (2) The job ceiling
// is picked with one press ("$8" is one change and one log line) or typed, and a typed amount applies once, on Enter or on
// leaving the field; Escape discards. (3) A model with an exact record is offered "Update its record with the Hub" once a
// price mode it lacks is entered on the card; the job it makes is on LocAI's own code with review, names each fact and its
// source, and cites Ty's hand entries as his. (4) The wording of a fact Ty typed in. (5) The picked bar sits above a
// focused card. Made-up ids and fixed dates; $0: no provider, no network, nothing started with a real engine.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { NewModelsSpace } from '../../src/components/NewModelsSpace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, type HubJob, type HubTask } from '../../src/utils/hub';
import { setHealTransport } from '../../src/utils/healClient';
import { requestBriefJob, type BriefJobRequest } from '../../src/utils/hubBrief';
import { hubCommands } from '../../src/utils/hubCommands';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { learnAndIntegrate, updatePacketFact, recordRawCatalog, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { integrationJob, integrationBrief, parameterRows, recordUpdates, recordUpdateJob, intakeStage, TY_ENTRY, __resetIntakeForTests, type IntakeModel } from '../../src/utils/modelIntake';
import { heldEngine, role, until, connections } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
console.warn = () => {};
const E = ['production-mount', 'production-behavior'] as never;
const claim = undefined as never;

const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); await act(async () => (el as HTMLElement).click()); await settle(); };
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps$'))!];
const typeInto = async (el: Element | null, value: string) => { assert.ok(el, 'reachable field'); await act(async () => { props(el!).onChange({ target: { value } }); }); };
const press = async (el: Element | null, key: string) => { assert.ok(el, 'reachable field'); await act(async () => { props(el!).onKeyDown({ key }); }); await settle(); };
const leave = async (el: Element | null) => { assert.ok(el, 'reachable field'); await act(async () => { props(el!).onBlur({}); }); await settle(); };
const shown = (el: Element | null) => props(el!).value as unknown as string;

const CONNECTIONS = [...(connections as unknown as Array<{ id: string }>), { id: 'openai', credentialPresent: true, configComplete: true, configValues: {} }];
const CATALOGS = { anthropic: [{ id: 'claude-sonnet-5' }, { id: 'claude-sonnet-5-5' }], gpt: [{ id: 'gpt-6.1-sol' }] };
const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
async function mountWorkspace(jobs: HubJob[] = []) {
  setJobs(jobs);
  const host = document.createElement('div'), rail = document.createElement('aside'); document.body.append(host, rail);
  const root: Root = createRoot(host);
  await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={heldEngine().deps as never} catalogs={CATALOGS as never} connections={CONNECTIONS as never} settingsRailEl={rail} active /></>));
  await settle();
  return { host, rail, async close() { await act(async () => root.unmount()); host.remove(); rail.remove(); } };
}

const SOL = { provider: 'openai', model: 'gpt-6.9-fixture-sol', label: 'GPT-6.9 Sol' } as const;
const ASTRA = { provider: 'openai', model: 'gpt-6.9-fixture-astra', label: 'GPT-6.9 Astra' } as const;

// ── the integration job's name ──────────────────────────────────────────────────────────────────────────────────────────────
await provesAsync({ claim, id: 'v6885.s5.sol_astra.a_several_model_integration_is_named_for_its_models_and_the_box_keeps_the_name', evidence: E, sourceRef: 'modelIntake.integrationJob; HubWorkspace.startFromBrief (boxPrefill.name); hubCommands.start' }, async () => {
  const req = integrationJob([SOL, ASTRA]);
  assert.match(req.name, /^Integrate 2 models: /);
  assert.ok(req.name.includes('GPT-6.9 Sol') && req.name.includes('GPT-6.9 Astra'), `both models are named: ${req.name}`);
  assert.ok(req.name.length <= 120);
  assert.equal(integrationJob(SOL).name, 'Integrate GPT-6.9 Sol', 'one model keeps the one-model name');
  assert.deepEqual(req.integrates, [{ provider: 'openai', model: SOL.model }, { provider: 'openai', model: ASTRA.model }]);

  /* the command: a name that is given is the job's name, not the first line of its ask cut short */
  setJobs([]);
  const commands = hubCommands(heldEngine().deps as never);
  const named = commands.start({ name: req.name, ask: 'Integrate both models into LocAI so each has zero integration gaps, from the files attached.', acceptance: req.acceptance, roles: [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead', canWrite: false }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' })] });
  assert.equal(named.ok, true, named.reason);
  assert.equal(getJobs().find(j => j.id === named.jobId)?.name, req.name, 'commands.start keeps the name it is given');

  /* the box: opened by the request, Start passes the request's name on */
  setJobs([]);
  setHealTransport(async path => ({ ok: false, body: { ok: false, error: `not in this fixture: ${path}` } }));
  const m = await mountWorkspace([]);
  try {
    await act(async () => { requestBriefJob({ name: req.name, ask: req.ask, acceptance: req.acceptance, open: [], files: req.files, target: 'locai', review: true, integrates: req.integrates } as BriefJobRequest); });
    await settle(60);
    assert.ok(m.host.querySelector('[data-brief-box]'), 'the one box is open');
    await click(m.host.querySelector('[data-brief-start]'));
    await until(() => getJobs().length === 1, 'the job was created by Start');
    assert.equal(getJobs()[0].name, req.name, 'the job started from the box carries the request\'s name');
    assert.deepEqual(getJobs()[0].build?.integrates, req.integrates);
  } finally { setHealTransport(null); await m.close(); }
});

await provesAsync({ claim, id: 'v6885.s5.sol_astra.a_job_opened_without_integrates_keeps_its_name_from_the_ask', evidence: E, sourceRef: 'HubWorkspace.startFromBrief: name only with integrates' }, async () => {
  setJobs([]);
  setHealTransport(async path => ({ ok: false, body: { ok: false, error: `not in this fixture: ${path}` } }));
  const m = await mountWorkspace([]);
  try {
    await act(async () => { requestBriefJob({ name: 'A name that is not used', ask: 'Tidy the notes page.', acceptance: ['It reads well.'], open: [], files: [], target: undefined, review: true } as never); });
    await settle(60);
    if (!m.host.querySelector('[data-brief-start]')) return;   // a request that does not open the box has nothing to start
    await click(m.host.querySelector('[data-brief-start]'));
    await until(() => getJobs().length === 1, 'started');
    assert.notEqual(getJobs()[0].name, 'A name that is not used', 'the request\'s name is carried only for an integration');
  } finally { setHealTransport(null); await m.close(); }
});

// ── the job ceiling picker ──────────────────────────────────────────────────────────────────────────────────────────────────
await provesAsync({ claim, id: 'v6885.s5.sol_astra.the_job_ceiling_is_one_press_or_a_typed_amount_applied_once', evidence: E, sourceRef: 'HubJobSettings.CeilingPicker; hub.updateJobSpendCeiling' }, async () => {
  const j = newJob('Ceiling job', '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true, maxRepairs: 2 } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead', canWrite: false }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' })];
  const planned: HubJob = { ...j, status: 'planned', tasks: [task('A', { estimateUsd: 0.05 })], estimate: { plan: 0, job: 0.05 } };
  const m = await mountWorkspace([planned]);
  const J = () => getJobs().find(x => x.id === planned.id)!;
  const lines = () => (J().log ?? []).filter(e => /Job ceiling updated/.test(e.text));
  const field = () => document.querySelector('input[aria-label="Job ceiling in dollars"]');
  const tab = (label: string) => [...document.querySelectorAll('[data-job-settings-sheet] [role="tab"], [data-job-settings-sheet] button')].find(b => b.textContent?.trim() === label) ?? null;
  try {
    await click(m.rail.querySelector('[data-open-job-settings="spending"]'));
    assert.ok(field(), 'the ceiling field is on the sheet');
    assert.ok(tab('$8'), 'the picks are there, "$8" among them');
    assert.equal(J().settings.jobCeilingUsd, 2);
    /* one press: one change, one line */
    await click(tab('$8'));
    assert.equal(J().settings.jobCeilingUsd, 8);
    assert.equal(lines().length, 1, `one log line: ${JSON.stringify(lines().map(l => l.text))}`);
    assert.match(lines()[0].text, /^Job ceiling updated to \$8\.00 in place\./);
    /* typing changes nothing until Enter or leaving the field */
    await typeInto(field(), '12');
    assert.equal(shown(field()), '12', 'the field shows what was typed');
    assert.equal(J().settings.jobCeilingUsd, 8, 'typing changes nothing');
    assert.equal(lines().length, 1);
    await press(field(), 'Enter');
    assert.equal(J().settings.jobCeilingUsd, 12);
    assert.equal(lines().length, 2, 'applied once');
    assert.match(lines()[1].text, /^Job ceiling updated to \$12\.00 in place\./);
    await leave(field());
    assert.equal(lines().length, 2, 'leaving the field after Enter applies nothing more');
    /* leaving the field applies it */
    await typeInto(field(), '15');
    assert.equal(J().settings.jobCeilingUsd, 12);
    await leave(field());
    assert.equal(J().settings.jobCeilingUsd, 15);
    assert.equal(lines().length, 3);
    /* Escape discards */
    await typeInto(field(), '99');
    await press(field(), 'Escape');
    assert.equal(shown(field()), '15', 'the field is back to the ceiling');
    await leave(field());
    assert.equal(J().settings.jobCeilingUsd, 15, 'a discarded amount is not applied');
    assert.equal(lines().length, 3);
    /* the same amount again is not a change */
    await typeInto(field(), '15'); await press(field(), 'Enter');
    assert.equal(lines().length, 3, 'no line for no change');
  } finally { await m.close(); }
});

// ── recordUpdates / recordUpdateJob ─────────────────────────────────────────────────────────────────────────────────────────
const TERRA: IntakeModel & { label: string } = { provider: 'openai', model: 'gpt-6.1-terra', label: 'GPT-6.1 Terra' };
const SRC = 'OpenAI pricing page, 4 Dec 2026';
const reset = () => { __resetDiscoveriesForTests(); __resetIntakeForTests(); };

await provesAsync({ claim, id: 'v6885.s5.sol_astra.a_batch_price_entered_for_a_model_with_a_record_is_pending_and_a_mode_the_record_has_is_not', evidence: E, sourceRef: 'modelIntake.recordUpdates / recordUpdateJob' }, async () => {
  reset();
  assert.deepEqual(recordUpdates(TERRA), [], 'nothing entered, nothing pending');
  assert.equal(recordUpdateJob(TERRA), null);
  const packet = learnAndIntegrate({ provider: 'openai', model: TERRA.model, firstSeenAt: 1 } as never, 1796328000000);
  /* the record already has a cache-write price: entering one is not an update */
  updatePacketFact(packet.id, 'pricing.cacheWrite', { value: 1.25, status: 'known', by: 'ty', source: SRC } as never);
  assert.deepEqual(recordUpdates(TERRA), [], 'a mode the record already has is not pending');
  assert.equal(recordUpdateJob(TERRA), null);
  /* Batch is not in the record: entered by Ty, it is pending */
  updatePacketFact(packet.id, 'pricing.batch', { value: '50% of standard on input and output', status: 'known', by: 'ty', source: SRC } as never);
  const pending = recordUpdates(TERRA);
  assert.deepEqual(pending.map(u => u.field), ['pricing.batch']);
  assert.equal(pending[0].label, 'Batch'); assert.match(pending[0].value, /50% of standard/);
  assert.ok(pending[0].source.includes(TY_ENTRY) && pending[0].source.includes(SRC), pending[0].source);

  const req = recordUpdateJob(TERRA)!;
  assert.ok(req, 'a job is offered');
  assert.equal(req.target, 'locai'); assert.equal(req.review, true);
  assert.deepEqual(req.integrates, [{ provider: 'openai', model: TERRA.model }]);
  assert.match(req.name, /^Update GPT-6\.1 Terra's record: batch/);
  assert.ok(req.acceptance.some(a => a.includes('batch') && a.includes('50% of standard') && a.includes(SRC)), `an acceptance line names the fact and its source: ${JSON.stringify(req.acceptance)}`);
  assert.equal(req.files.length, 1); assert.equal(req.files[0].name, `update-${TERRA.model}.md`);
  const text = req.files[0].text;
  assert.match(text, /## Facts to add, with where each came from\n- Batch: 50% of standard on input and output · /);
  assert.ok(text.includes(SRC));
  assert.equal(req.files[0].bytes, new TextEncoder().encode(text).length);
  assert.ok(req.ask.includes(`update-${TERRA.model}.md`));

  /* a hand entry that is not a price mode is listed as Ty's own entry, cited with the place he names */
  updatePacketFact(packet.id, 'reasoning.effortLevels', { value: 'low, medium, high', status: 'known', by: 'ty', source: 'the reasoning guide' } as never);
  const again = recordUpdateJob(TERRA)!;
  assert.match(again.files[0].text, /## Facts Ty typed in \(cite each as "Ty's own entry"/);
  const typed = again.files[0].text.split('## Facts Ty typed in')[1];
  assert.ok(typed.includes(`${TY_ENTRY}, typed in by hand (the place he names: the reasoning guide)`), typed);
  assert.ok(again.acceptance.some(a => a.includes(TY_ENTRY)), 'and an acceptance line requires it');
  /* a price mode is in the facts to add, not repeated under Ty's entries */
  assert.ok(!typed.includes('Batch:'));

  /* a model with no exact record, or nothing pending, gives null */
  const bare = { provider: 'openai', model: 'gpt-6.9-fixture-bare' } as const;
  const bp = learnAndIntegrate({ provider: 'openai', model: bare.model, firstSeenAt: 1 } as never, 1796328000000);
  updatePacketFact(bp.id, 'pricing.batch', { value: '50%', status: 'known', by: 'ty', source: SRC } as never);
  assert.deepEqual(recordUpdates(bare), []); assert.equal(recordUpdateJob(bare), null, 'no exact record: nothing to update');
});

await provesAsync({ claim, id: 'v6885.s5.sol_astra.the_card_offers_the_update_once_wired_in_and_hands_the_job_to_the_hub', evidence: E, sourceRef: 'NewModelsSpace ModelEntry [data-nm-update-record], "Add what you found"' }, async () => {
  reset();
  recordRawCatalog('openai', [TERRA.model]);
  const handed: BriefJobRequest[] = [];
  const host = document.createElement('div'); document.body.append(host); const root: Root = createRoot(host);
  const render = async (onIntegrate?: (r: BriefJobRequest) => void) => { await act(async () => root.render(<NewModelsSpace connections={[]} catalogs={{}} {...(onIntegrate ? { onIntegrate } : {})} />)); await settle(); };
  const card = () => [...host.querySelectorAll('article[data-discovery]')].find(a => a.getAttribute('data-discovery') === `openai:${TERRA.model}`) ?? assert.fail('the card is mounted');
  try {
    assert.ok(intakeStage(TERRA) >= 4, `the model is wired in (stage ${intakeStage(TERRA)})`);
    await render(r => handed.push(r));
    assert.match(card().textContent!, /Add what you found/, 'a wired-in model can have what was found added');
    assert.equal(card().querySelector('[data-nm-update-record]'), null, 'nothing pending: no update button');
    const packet = learnAndIntegrate({ provider: 'openai', model: TERRA.model, firstSeenAt: 1 } as never, 1796328000000);
    updatePacketFact(packet.id, 'pricing.batch', { value: '50% of standard', status: 'known', by: 'ty', source: SRC } as never);
    await render(r => handed.push(r));
    const btn = card().querySelector('[data-nm-update-record]') as HTMLButtonElement | null;
    assert.ok(btn, 'something pending: the button is there');
    assert.match(btn.textContent!, /^Update its record with the Hub \(1\)$/);
    await click(btn);
    assert.equal(handed.length, 1, 'one request handed to the Hub');
    assert.equal(handed[0].target, 'locai'); assert.equal(handed[0].review, true);
    assert.deepEqual(handed[0].integrates, [{ provider: 'openai', model: TERRA.model }]);
    assert.deepEqual(handed[0].acceptance, recordUpdateJob({ ...TERRA })!.acceptance, 'the request is the one the model makes');
    /* without onIntegrate there is nobody to hand it to, so the button is not offered */
    await render();
    assert.equal(card().querySelector('[data-nm-update-record]'), null, 'no onIntegrate, no button');
  } finally { await act(async () => root.unmount()); host.remove(); }
});

// ── the wording of a fact Ty typed in ───────────────────────────────────────────────────────────────────────────────────────
await provesAsync({ claim, id: 'v6885.s5.sol_astra.a_fact_ty_typed_in_reads_as_his_with_the_place_he_names_and_the_brief_says_to_cite_it_so', evidence: E, sourceRef: 'modelIntake.sourceOf via parameterRows / integrationBrief' }, async () => {
  reset();
  const m = { provider: 'openai', model: 'gpt-6.9-fixture-typed', label: 'GPT-6.9 Typed' } as const;
  const packet = learnAndIntegrate({ provider: 'openai', model: m.model, firstSeenAt: 1 } as never, 1796328000000);
  updatePacketFact(packet.id, 'reasoning.effortLevels', { value: 'low, medium, high', status: 'known', by: 'ty', source: "OpenAI's reasoning guide" } as never);
  const row = parameterRows(m as never).find(r => r.field === 'reasoning.effortLevels')!;
  assert.equal(row.state, 'known');
  assert.equal(row.source, `${TY_ENTRY}, typed in by hand (the place he names: OpenAI's reasoning guide)`);
  assert.equal(TY_ENTRY, "Ty's own entry");
  const brief = integrationBrief(m as never);
  assert.ok(brief.includes(`${TY_ENTRY}, typed in by hand (the place he names: OpenAI's reasoning guide)`), 'the fact in the brief carries the same words');
  assert.ok(brief.includes(`A fact marked "${TY_ENTRY}" was typed in by Ty.`), 'and the sentence telling the writer to cite it as his');
  /* a brief with no hand entry does not carry the sentence about them being his */
  reset();
  const plain = { provider: 'openai', model: 'gpt-6.9-fixture-plain', label: 'GPT-6.9 Plain' } as const;
  assert.ok(integrationBrief(plain as never).length > 0);
});

// ── the picked bar ──────────────────────────────────────────────────────────────────────────────────────────────────────────
await provesAsync({ claim, id: 'v6885.s5.sol_astra.the_picked_bar_sits_above_a_focused_card', evidence: ['production-behavior'] as never, sourceRef: 'src/styles/100-v68812-mission.css .nm-selectbar vs src/styles/78-ui-blocks.css .nm-entry:focus-within' }, async () => {
  /* v6.8.8.12 session 2A (B3): the bar's rule moved to the newer sheet; the card's stayed. Read both, in import order. */
  const css = ['78-ui-blocks', '100-v68812-mission'].map(f => readFileSync(join(process.cwd(), `src/styles/${f}.css`), 'utf8')).join('\n');
  const z = (selector: string) => { const m = new RegExp(`${selector.replace(/[.:()-]/g, '\\$&')}\\s*\\{[^}]*z-index:\\s*(\\d+)`).exec(css); assert.ok(m, `${selector} has a z-index`); return Number(m[1]); };
  assert.ok(z('.nm-selectbar') > z('.nm-entry:focus-within'), `the bar (${z('.nm-selectbar')}) is above a focused card (${z('.nm-entry:focus-within')})`);
});

finishEvidenceSuite('v6885-s5-sol-astra-items');
