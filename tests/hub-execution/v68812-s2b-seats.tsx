// v6.8.8.12 session 2B (A1, A2), the Hub's seats: "UI / UX Design" is now "Designer" and there is a read-only "Researcher".
//   · older names still find their seat: a saved job preset, a draft, a job (which keeps the name it ran under);
//   · his own role that already bore "Designer" or "Researcher" becomes "… (yours)" once, and his job presets follow it;
//   · equipping a seat and a job preset's own crew and models persist under 'hub:presets' and come back after a reload;
//   · New job offers + V&V / QA, + Reviewer, + Designer, + Researcher first, and builds a preset's seats with its own models;
//   · a Researcher is never the seat that checks; the party Squad sends opens "What do you want?" with exactly those seats.
// Real: hub.ts, hubBrief.ts, the mounted HubWorkspace, IndexedDB (fake-indexeddb). A reload is this same bundle run again in a new
// process, seeded with what was stored. Stand-ins: a held engine, made-up jobs and keys. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import {
  BUILT_IN_ROLE_PRESETS, BUILT_IN_JOB_PRESETS, crewPresets, currentRoleName, rolePresetNamed, withSeat, equipSeat, savePresetCrew, 
  getPresets, ensurePresetsLoaded, ensureJobsLoaded, setJobs, getJobs, newJob, roleFromPreset, type HubJob, type RolePreset,
} from '../../src/utils/hub';
import { pickCrew, crewOf, crewLine, seatKind, requestBriefJob } from '../../src/utils/hubBrief';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { idbGet, idbPut } from '../../src/utils/idb';
import { heldEngine, role, connections } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

/* ── the reload: the same code in a new process, over what was stored ── */
if (process.argv[2] === '--reload') {
  await idbPut('hub:presets', process.env.SEATS_STORE!);
  await ensurePresetsLoaded();
  process.stdout.write(`\nRELOADED ${JSON.stringify(getPresets())}\n`);
  process.exit(0);
}
function reload(store: string): ReturnType<typeof getPresets> {
  const run = spawnSync(process.execPath, [process.argv[1], '--reload'], { encoding: 'utf8', env: { ...process.env, SEATS_STORE: store }, maxBuffer: 1 << 24, timeout: 60_000 });
  const line = run.stdout.split('\n').find(l => l.startsWith('RELOADED '));
  assert.ok(line, `the reload answered: ${run.stderr.slice(0, 400)}`);
  return JSON.parse(line!.slice('RELOADED '.length)) as ReturnType<typeof getPresets>;
}

const proto = Object.getPrototypeOf(document.createElement('div')) as Record<string, unknown>;
proto.scrollIntoView = () => {};
proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 });
console.warn = () => {};
let outside = 0;
globalThis.fetch = (async (input: unknown) => {
  if (String(input).startsWith('/launcher/')) return new Response(JSON.stringify({ ok: true, roots: [] }), { headers: { 'content-type': 'application/json' } });
  outside++; throw new Error('nothing here reaches a provider');
}) as typeof fetch;

/* A store written before this build: no `seats` field, his own roles under the two new names, presets that use old names. */
const own = (id: string, name: string): RolePreset => ({ id, name, icon: '★', kind: 'worker', provider: 'kimi', ceilingUsd: 1, canWrite: false, tools: {}, brief: `mine: ${name}`, builtIn: false });
await idbPut('hub:presets', JSON.stringify({
  roles: [own('mine_d', 'Designer'), own('mine_r', 'Researcher')],
  jobs: [
    { id: 'jp_mine', name: 'My pair', hint: '', goal: 'g', crew: ['Lead', 'Designer', 'Researcher'] },
    { id: 'jp_old', name: 'Old screens', hint: '', goal: 'Old screens goal.', crew: ['Lead', 'UI / UX Design'] },
  ],
}));
await ensurePresetsLoaded(); await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const M = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const roles = () => getPresets().roles;
const jobPreset = (id: string) => getPresets().jobs.find(j => j.id === id)!;
const builtIn = (id: string) => BUILT_IN_ROLE_PRESETS.find(r => r.id === id)!;
const tick = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });
const waitFor = async (cond: () => unknown, label: string) => { for (let i = 0; i < 400 && !cond(); i++) await act(async () => { await new Promise(r => setTimeout(r, 2)); }); assert.ok(cond(), label); };
const stored = async (what: (s: Record<string, any>) => boolean, label: string) => {
  let last: Record<string, any> = {};
  for (let i = 0; i < 400; i++) { last = JSON.parse(String(await idbGet('hub:presets'))); if (what(last)) return last; await new Promise(r => setTimeout(r, 2)); }
  return assert.fail(`${label}: ${JSON.stringify(last).slice(0, 600)}`);
};

/* ── the two built-ins ── */
proves({ ...C, id: 'v68812.s2b.designer_and_a_read_only_researcher_are_built_in', sourceRef: 'hub.BUILT_IN_ROLE_PRESETS / BUILT_IN_JOB_PRESETS' }, () => {
  const d = builtIn('designer'), r = builtIn('researcher');
  assert.equal(d.name, 'Designer'); assert.equal(d.canWrite, true);
  assert.ok(!BUILT_IN_ROLE_PRESETS.some(p => p.id === 'uiux' || p.name === 'UI / UX Design'), 'the old seat is gone');
  assert.match(d.brief, /document|story|system/i, 'the brief covers more than screens'); assert.match(d.brief, /user interface/i); assert.match(d.brief, /do not invent one/i);
  assert.equal(r.name, 'Researcher'); assert.equal(r.canWrite, false); assert.deepEqual(r.tools, { webSearch: true }); assert.equal(r.provider, 'xai');
  for (const j of BUILT_IN_JOB_PRESETS) for (const n of j.crew) assert.ok(BUILT_IN_ROLE_PRESETS.some(p => p.name === n), `${j.id}: “${n}” is a seat`);
});

proves({ ...C, id: 'v68812.s2b.the_older_name_still_finds_the_designer', sourceRef: 'hub.currentRoleName / rolePresetNamed / crewPresets' }, () => {
  assert.equal(currentRoleName('UI / UX Design'), 'Designer'); assert.equal(currentRoleName('Lead'), 'Lead');
  assert.equal(rolePresetNamed(BUILT_IN_ROLE_PRESETS, 'UI / UX Design')!.id, 'designer');
  assert.deepEqual(crewPresets(['Lead', 'UI / UX Design', 'Nobody'], BUILT_IN_ROLE_PRESETS).map(r => r.id), ['lead', 'designer'], 'an unknown name seats nobody');
  const his = [own('x', 'UI / UX Design'), ...BUILT_IN_ROLE_PRESETS];
  assert.equal(rolePresetNamed(his, 'UI / UX Design')!.id, 'x', 'a role he still has under the exact name wins');
  /* A model a job preset gave the seat under the older name still applies. */
  const [seat] = crewPresets(['UI / UX Design'], BUILT_IN_ROLE_PRESETS, { seats: { 'UI / UX Design': { provider: 'anthropic', model: 'm-1' } } });
  assert.equal(seat.model, 'm-1'); assert.equal(seat.name, 'Designer');
});

proves({ ...C, id: 'v68812.s2b.his_own_role_of_the_new_name_becomes_yours_once_and_his_presets_follow', sourceRef: 'hub.ensurePresetsLoaded' }, () => {
  assert.equal(roles().find(r => r.id === 'mine_d')!.name, 'Designer (yours)'); assert.equal(roles().find(r => r.id === 'mine_r')!.name, 'Researcher (yours)');
  assert.equal(roles().find(r => r.id === 'mine_d')!.brief, 'mine: Designer', 'his brief is kept');
  assert.equal(roles().filter(r => r.name === 'Designer').length, 1); assert.equal(roles().filter(r => r.name === 'Researcher').length, 1);
  assert.deepEqual(jobPreset('jp_mine').crew, ['Lead', 'Designer (yours)', 'Researcher (yours)'], 'his preset goes on meaning his roles');
  assert.deepEqual(jobPreset('jp_old').crew, ['Lead', 'Designer'], 'the old built-in name is the Designer');
  assert.deepEqual(crewPresets(jobPreset('jp_mine').crew, roles()).map(r => r.id), ['lead', 'mine_d', 'mine_r']);
});

proves({ ...C, id: 'v68812.s2b.with_seat_keeps_web_search_only_where_the_model_has_it', sourceRef: 'hub.withSeat' }, () => {
  const r = builtIn('researcher');
  assert.deepEqual(withSeat(r, { provider: 'xai', model: 'grok-4.7' }).tools, { webSearch: true });
  assert.deepEqual(withSeat(r, { provider: 'deepseek', model: 'deepseek-flash' }).tools, {}, 'a model without web search gets none');
  const lead = { ...builtIn('lead'), tools: { webSearch: true } };
  assert.deepEqual(withSeat(lead, { provider: lead.provider, model: 'other' }).tools, { webSearch: true }, 'same provider keeps its tools');
  assert.deepEqual(withSeat(lead, { provider: lead.provider === 'xai' ? 'kimi' : 'xai', model: 'other' }).tools, {}, 'another provider does not inherit them');
  const s = withSeat(r, { provider: 'xai', model: 'grok-4.7' });
  assert.equal(s.selectionBasis, 'owner-selection'); assert.equal(s.canWrite, false);
});

/* ── persistence ── */
await provesAsync({ ...C, id: 'v68812.s2b.equipped_seats_and_preset_crews_persist_and_come_back_after_a_reload', sourceRef: 'hub.equipSeat / savePresetCrew → hub:presets' }, async () => {
  equipSeat('reviewer', { provider: 'anthropic', model: 'claude-sonnet-5-5' });
  equipSeat('designer', { provider: 'kimi', model: 'kimi-k3' });
  equipSeat('mine_d', { provider: 'xai', model: 'grok-4.7' });
  equipSeat('lead', { provider: 'nobody' as never, model: 'm' });
  equipSeat('qa', { provider: 'xai', model: '' });
  savePresetCrew('debug', { crew: ['Lead', 'Implementer', 'Implementer', 'Researcher'], seats: { Researcher: { provider: 'xai', model: 'grok-4.7' }, Scribe: { provider: 'xai', model: 'grok-4.7' } } });
  savePresetCrew('jp_old', { crew: ['Lead', 'Designer'], seats: { Designer: { provider: 'kimi', model: 'kimi-k3' } } });
  assert.equal(roles().find(r => r.id === 'reviewer')!.model, 'claude-sonnet-5-5');
  assert.equal(roles().find(r => r.id === 'lead')!.model, undefined, 'an unknown provider equips nothing');
  assert.equal(roles().find(r => r.id === 'qa')!.model, undefined, 'no model equips nothing');
  assert.deepEqual(jobPreset('debug').crew, ['Lead', 'Implementer', 'Researcher'], 'a seat once');
  assert.deepEqual(Object.keys(jobPreset('debug').seats!), ['Researcher'], 'no model for a seat that is not in the crew');

  await stored(s => !!s.seats?.designer && !!s.presetCrews?.debug && s.jobs.some((j: any) => j.id === 'jp_old' && j.seats?.Designer), 'the store');
  const raw = String(await idbGet('hub:presets'));
  const back = reload(raw);
  const r = (id: string) => back.roles.find(x => x.id === id)!;
  assert.equal(r('reviewer').model, 'claude-sonnet-5-5'); assert.equal(r('reviewer').builtIn, true); assert.equal(r('reviewer').brief, builtIn('reviewer').brief, 'the brief still comes from the build');
  assert.equal(r('designer').model, 'kimi-k3'); assert.equal(r('mine_d').model, 'grok-4.7');
  assert.equal(r('mine_d').name, 'Designer (yours)', 'renamed once, not again'); assert.equal(r('mine_r').name, 'Researcher (yours)');
  assert.equal(back.roles.filter(x => x.name === 'Designer').length, 1);
  const j = (id: string) => back.jobs.find(x => x.id === id)!;
  assert.deepEqual(j('debug').crew, ['Lead', 'Implementer', 'Researcher']); assert.equal(j('debug').seats!.Researcher.model, 'grok-4.7');
  assert.equal(j('jp_old').seats!.Designer.model, 'kimi-k3'); assert.deepEqual(j('jp_mine').crew, ['Lead', 'Designer (yours)', 'Researcher (yours)']);

  /* null: the build's own again. */
  equipSeat('reviewer', null); savePresetCrew('debug', null);
  assert.equal(roles().find(r => r.id === 'reviewer')!.model, undefined);
  assert.deepEqual(jobPreset('debug').crew, BUILT_IN_JOB_PRESETS.find(p => p.id === 'debug')!.crew); assert.equal(jobPreset('debug').seats, undefined);
  const reset = reload(JSON.stringify(await stored(s => !s.seats?.reviewer && !s.presetCrews?.debug, 'the reset is stored')));
  assert.equal(reset.roles.find(x => x.id === 'reviewer')!.model, undefined);
  assert.equal(reset.jobs.find(x => x.id === 'debug')!.seats, undefined);
  equipSeat('designer', null); equipSeat('mine_d', null);
});

proves({ ...C, id: 'v68812.s2b.a_new_role_saved_after_the_change_keeps_its_own_name', sourceRef: 'hub.ensurePresetsLoaded: the clash rename applies only to a store written before' }, () => {
  const store = JSON.stringify({ roles: [own('later', 'Researcher')], jobs: [], seats: {}, presetCrews: {} });
  assert.equal(reload(store).roles.find(r => r.id === 'later')!.name, 'Researcher');
});

/* ── who checks, and what the line says ── */
const live = ['anthropic', 'openai', 'gemini', 'kimi', 'xai'].map(id => ({ id, connected: true }));
const catalogs = { anthropic: [{ id: 'claude-sonnet-5' }], gpt: [{ id: 'gpt-6.1-sol' }], gemini: [{ id: 'gemini-3.8-flash' }], kimi: [{ id: 'kimi-k2.6' }], xai: [{ id: 'grok-4.6' }] };
const pick = (ids: string[]) => pickCrew({ presets: ids.map(builtIn), catalogs, connections: live });

proves({ ...C, id: 'v68812.s2b.a_researcher_is_never_the_checking_seat', sourceRef: 'hubBrief.pickCrew / seatKind' }, () => {
  assert.equal(seatKind({ kind: 'worker', canWrite: false, preset: 'Researcher' }), 'researches');
  assert.equal(seatKind({ kind: 'worker', canWrite: false, preset: 'Reviewer' }), 'checks');
  const alone = pick(['lead', 'implementer', 'researcher']);
  assert.ok(alone.seats.length >= 2, `a crew: ${alone.problem}`);
  assert.deepEqual(alone.seats.map(s => s.seat), ['leads', 'builds'], 'a Researcher is not drafted to check');
  const withReviewer = pick(['lead', 'implementer', 'researcher', 'reviewer']);
  assert.deepEqual(withReviewer.roles.map(r => r.preset), ['Lead', 'Implementer', 'Reviewer']);
});

proves({ ...C, id: 'v68812.s2b.crew_line_says_who_researches', sourceRef: 'hubBrief.crewLine / crewOf' }, () => {
  const seats = [builtIn('lead'), builtIn('implementer'), builtIn('researcher')].map(p => roleFromPreset(p, p.id === 'researcher' ? 'grok-4.6' : 'm'));
  const line = crewLine({ roles: seats });
  assert.match(line, /researches$/); assert.doesNotMatch(line, /checks/, line);
  const sent = crewOf(seats);
  assert.deepEqual(sent.seats.map(s => s.seat), ['leads', 'builds', 'researches']);
  assert.deepEqual(sent.roles.map(r => r.id), seats.map(r => r.id));
});

/* ── the Hub, mounted ── */
const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector(sel) as T | null;
const all = (sel: string) => [...document.querySelectorAll(sel)] as HTMLElement[];
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps$'))!];
const click = async (el: Element | string | null | undefined, what = String(el)) => {
  const target = typeof el === 'string' ? $(el) : el;
  assert.ok(target, what); await act(async () => { props(target!).onClick({ stopPropagation() {}, preventDefault() {} }); }); await tick();
};
const type = async (sel: string, value: string) => { const el = $(sel); assert.ok(el, `field ${sel}`); await act(async () => { props(el!).onChange({ target: { value } }); }); await tick(); };
const hubCatalogs = { anthropic: [{ id: 'claude-sonnet-5' }, { id: 'claude-sonnet-5-5' }], gpt: [{ id: 'gpt-6.1-sol' }], gemini: [{ id: 'gemini-3.8-flash' }], kimi: [{ id: 'kimi-k2.6' }, { id: 'kimi-k3' }], xai: [{ id: 'grok-4.6' }, { id: 'grok-4.7' }] };
async function hub(jobs: HubJob[] = []) {
  setJobs(jobs);
  const host = document.createElement('div'), rail = document.createElement('aside'); document.body.append(host, rail);
  const root: Root = createRoot(host), engine = heldEngine();
  await act(async () => root.render(<HubWorkspace engine={engine.deps as never} catalogs={hubCatalogs as never} connections={connections as never} settingsRailEl={rail} active />));
  await tick(); await tick();
  return { host, rail, engine, async close() { await act(async () => root.unmount()); host.remove(); rail.remove(); all('[data-select-portal], .ui-popover-layer').forEach(e => e.remove()); setJobs([]); } };
}
const seats = () => all('[data-new-job] [data-seat]').map(e => e.getAttribute('data-seat'));
const addButtons = () => all('[data-add-seat]').map(e => e.getAttribute('data-add-seat'));
const openMenu = async (sel: string) => { const el = $(sel); assert.ok(el, sel); await click(el!.matches('[aria-haspopup="listbox"]') ? el : el!.querySelector('[aria-haspopup="listbox"]'), `open ${sel}`); };
const options = () => all('[data-select-portal] [role="option"]').map(o => o.getAttribute('data-value'));

await provesAsync({ ...M, id: 'v68812.s2b.new_job_offers_qa_reviewer_designer_researcher_and_the_rest_under_more', sourceRef: 'HubNewJob SEAT_ORDER / SEATS_SHOWN' }, async () => {
  const m = await hub();
  try {
    await click('[data-brief-by-hand]');
    await waitFor(() => $('[data-new-job]'), 'the set-up page');
    for (const n of seats()) if (n !== 'Lead' && n !== 'Implementer') await click(`[data-seat="${n}"] button`);
    for (const n of ['Lead', 'Implementer']) if (!seats().includes(n)) await click(`[data-add-seat="${n}"]`);
    assert.deepEqual([...seats()].sort(), ['Implementer', 'Lead']);
    assert.deepEqual(addButtons(), ['V&V / QA', 'Reviewer', 'Designer', 'Researcher']);
    await openMenu('[data-add-seat-more]');
    const more = options();
    assert.ok(more.includes('Engineer / Architect') && more.includes('Scribe'), `the rest: ${more}`);
    for (const n of ['V&V / QA', 'Reviewer', 'Designer', 'Researcher', 'Lead', 'Implementer']) assert.ok(!more.includes(n), `${n} is not under More`);
  } finally { await m.close(); }
});

await provesAsync({ ...M, id: 'v68812.s2b.a_job_and_a_draft_that_say_ui_ux_design_open_as_the_designer', sourceRef: 'HubNewJob crew state (currentRoleName); a job keeps the name it ran under' }, async () => {
  const draft = newJob('Old draft', '', 'Old goal.', { output: 'job' } as never);
  draft.status = 'draft'; draft.draftCrew = ['Lead', 'UI / UX Design'];
  const done = newJob('Old job', '', 'Old goal.', { output: 'job' } as never);
  done.roles = [role('a', 'anthropic', 'claude-sonnet-5', { name: 'Lead', kind: 'lead', preset: 'Lead' }), role('b', 'gpt', 'gpt-6.1-sol', { name: 'UI / UX Design', preset: 'UI / UX Design' })];
  done.status = 'done';
  assert.match(crewLine(done), /builds/);
  const m = await hub([draft, done]);
  try {
    await click(all('.hub-jobs .hub-job').find(r => r.querySelector('.hub-job-name')?.textContent === 'Old draft'), 'the draft');
    if (!$('[data-new-job]')) await click('[data-brief-by-hand]');
    await waitFor(() => $('[data-new-job]') && seats().includes('Designer'), `the draft's seats: ${seats()}`);
    assert.deepEqual(seats(), ['Lead', 'Designer']);
    assert.ok(!addButtons().includes('Designer'), 'and it is not offered again');
    assert.deepEqual(getJobs().find(j => j.id === done.id)!.roles.map(r => r.name), ['Lead', 'UI / UX Design'], 'a job keeps the name it ran under');
  } finally { await m.close(); }
});

await provesAsync({ ...M, id: 'v68812.s2b.a_preset_picked_on_new_job_brings_its_own_seat_models', sourceRef: 'HubNewJob crewPresets(crew, rolePresets, preset)' }, async () => {
  savePresetCrew('jp_old', { crew: ['Lead', 'Designer'], seats: { Designer: { provider: 'kimi', model: 'kimi-k3' } } });
  const m = await hub();
  try {
    await click('[data-brief-by-hand]');
    await waitFor(() => $('[data-new-job]'), 'the set-up page');
    await openMenu('[data-preset-pick]');
    await click('[data-select-portal] [data-value="jp_old"]');
    await waitFor(() => seats().join() === 'Lead,Designer', `the preset's crew: ${seats()}`);
    assert.match($('[data-new-job] [data-seat="Designer"]')!.textContent!, /kimi-k3/);
    assert.doesNotMatch($('[data-new-job] [data-seat="Lead"]')!.textContent!, /kimi-k3/, 'only that seat');
  } finally { await m.close(); savePresetCrew('jp_old', { crew: ['Lead', 'Designer'], seats: {} }); }
});

await provesAsync({ ...M, id: 'v68812.s2b.a_party_opens_the_box_with_exactly_its_seats_and_starts_the_job_with_them', sourceRef: 'HubWorkspace take() → crewOf → HubSayIt BriefBox → startFromBrief' }, async () => {
  const party = [
    roleFromPreset(builtIn('lead'), 'claude-sonnet-5'),
    roleFromPreset({ ...builtIn('implementer'), provider: 'kimi', model: 'kimi-k3' }),
    roleFromPreset(builtIn('researcher'), 'grok-4.7'),
  ];
  const m = await hub();
  try {
    await act(async () => { requestBriefJob({ ask: '', acceptance: [], open: [], files: [], review: true, crew: party }); });
    await waitFor(() => $('[data-brief-box]') && all('[data-brief-seat]').length === 3, `the box with the party: ${$('[data-brief-box]')?.textContent}`);
    assert.equal(getJobs().length, 0, 'opening it makes no job');
    assert.deepEqual(all('[data-brief-seat]').map(e => e.getAttribute('data-brief-seat')), party.map(r => r.id));
    assert.deepEqual(all('[data-brief-seat-model]').map(e => e.textContent), ['claude-sonnet-5', 'kimi-k3', 'grok-4.7']);
    assert.match(all('[data-brief-seat]')[2].textContent!, /Researches/);
    assert.match($('[data-brief-crew]')!.textContent!, /researches/);
    assert.equal(m.engine.calls.length, 0, 'nothing is sent before Start'); assert.equal(outside, 0);
    await type('[data-brief-ask]', 'Write a short note about the menu.');
    await click('[data-brief-start]');
    await waitFor(() => getJobs().length === 1 && getJobs()[0].roles.length, 'the job');
    assert.deepEqual(getJobs()[0].roles.map(r => [r.name, r.model, r.canWrite]), [['Lead', 'claude-sonnet-5', builtIn('lead').canWrite], ['Implementer', 'kimi-k3', true], ['Researcher', 'grok-4.7', false]]);
    assert.equal(outside, 0);
  } finally { await m.close(); }
});

finishEvidenceSuite('v6.8.8.12 s2B A: the Designer and Researcher seats, their persistence, and the party in the box · $0');
process.exit(process.exitCode ?? 0);
