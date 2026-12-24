// v6.8.8.12 session 3 (B1), mounted (react-dom, the REAL HubAccountPage and preset store). "Presets & Repository" is retired:
//   · three pages; a link saved for the old one opens Squad;
//   · a role of his own is made, copied, changed and deleted in Your party, with every field, its brief included;
//   · a job preset likewise in Job presets (goal, hint, crew, output, review, requirements), with its facts line and Benchmark badge;
//   · repositories and backups open from the header; "Use for role" opens the editor with its evidence;
//   · click-to-equip: a click on a seat, then on a model he can use, equips exactly that seat until Done or Escape.
// Stand-ins: made-up keys, no launcher, no layout engine. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubAccountPage } from '../../src/components/HubAccount';
import { squadViewOf } from '../../src/components/HubAccount';
import { modelRoster } from '../../src/utils/hubRoster';
import { PROVIDER_CONNECTIONS } from '../../src/utils/providerConnections';
import { ensurePresetsLoaded, ensureJobsLoaded, getPresets, setJobs, equipSeat, BUILT_IN_ROLE_PRESETS } from '../../src/utils/hub';
import { type BriefJobRequest } from '../../src/utils/hubBrief';
import { idbGet } from '../../src/utils/idb';
import { ensureTelemetryLoaded } from '../../src/utils/telemetry';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const proto = Object.getPrototypeOf(document.createElement('div')) as Record<string, unknown>;
proto.scrollIntoView = () => {};
proto.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 });
console.warn = () => {};
let sent = 0;
globalThis.fetch = (async (input: unknown) => {
  if (String(input).startsWith('/launcher/')) return new Response(JSON.stringify({ ok: true, roots: [] }), { headers: { 'content-type': 'application/json' } });
  sent++; throw new Error('nothing here reaches a provider');
}) as typeof fetch;

await ensurePresetsLoaded(); await ensureJobsLoaded(); await ensureTelemetryLoaded(); setJobs([]);

const catalogs: Record<string, Array<{ id: string; label: string }>> = {};
const SPEAKER: Record<string, string> = { openai: 'gpt' };
for (const m of modelRoster() as unknown as Array<{ provider: string; model: string; label: string; surfaces: string[] }>) if (m.surfaces.includes('squad')) (catalogs[SPEAKER[m.provider] ?? m.provider] ??= []).push({ id: m.model, label: m.label });
const connected = (off: string[] = []) => PROVIDER_CONNECTIONS.map(c => { const on = !off.includes(c.id); return { ...c, connected: on, credentialPresent: on, configComplete: on, configValues: {} }; });

const M = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const tick = () => act(async () => { await new Promise(r => setTimeout(r, 0)); });
const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector(sel) as T | null;
const all = (sel: string) => [...document.querySelectorAll(sel)] as HTMLElement[];
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e: unknown) => void>>)[Object.keys(el).find(k => k.startsWith('__reactProps$'))!];
const click = async (el: Element | string | null | undefined, what = String(el)) => {
  const target = typeof el === 'string' ? $(el) : el;
  assert.ok(target, what); await act(async () => { props(target!).onClick({ stopPropagation() {}, preventDefault() {} }); }); await tick();
};
const openMenu = async (sel: string) => { const el = $(sel); assert.ok(el, sel); await click(el!.querySelector('[aria-haspopup="listbox"]'), `open ${sel}`); };
const choose = async (sel: string, value: string) => { await openMenu(sel); await click($(`[data-select-portal] [data-value="${value}"]`), `${sel} → ${value}`); };

let mounted: { close(): Promise<void> } | null = null;
async function squad(extra: { off?: string[]; noStart?: boolean; initialView?: 'presets' | 'capabilities'; viewRequest?: { view: 'presets' | 'new-models'; nonce: number } } = {}) {
  await mounted?.close();
  const host = document.createElement('div'), rail = document.createElement('aside'); document.body.append(host, rail);
  const root: Root = createRoot(host), requests: BriefJobRequest[] = [];
  await act(async () => root.render(<HubAccountPage active connections={connected(extra.off) as never} catalogs={catalogs as never} settingsRailEl={rail} initialView={extra.initialView} viewRequest={extra.viewRequest} {...(extra.noStart ? {} : { onStartJob: (r: BriefJobRequest) => { requests.push(r); } })} />));
  await tick(); await tick();
  mounted = { async close() { await act(async () => root.unmount()); host.remove(); rail.remove(); all('[data-select-portal], .ui-popover-layer').forEach(e => e.remove()); mounted = null; } };
  return { host, rail, requests };
}
const slot = (id: string) => $(`[data-party-slot="${id}"]`)!;
const roleOfSeat = (id: string) => getPresets().roles.find(r => r.id === id)!;

const typeIn = async (label: string, value: string) => {
  const el = $(`[aria-label="${label}"]`); assert.ok(el, `field ${label}`);
  await act(async () => { props(el!).onChange({ target: { value } }); }); await tick();
};
const escape = async () => { await act(async () => { const e = document.createEvent('Event'); e.initEvent('keydown', true, true); Object.defineProperty(e, 'key', { value: 'Escape' }); document.dispatchEvent(e); }); await tick(); };
const roleNamed = (name: string) => getPresets().roles.find(r => r.name === name);
const jobNamed = (name: string) => getPresets().jobs.find(j => j.name === name);
const builtInRole = (id: string) => BUILT_IN_ROLE_PRESETS.find(r => r.id === id)!;
const slotModel = (id: string) => slot(id).querySelector('[data-slot-model]')!.getAttribute('data-slot-model');
const slots = () => all('[data-party-slot]').map(e => e.getAttribute('data-party-slot'));
const editor = () => $('[data-role-editor]');
const presetEditor = () => $('[data-preset-editor]');
const save = () => $<HTMLButtonElement>('[data-squad-save]')!;
const confirmed: string[] = []; let confirmAnswer = false;
(globalThis as unknown as { confirm: (m: string) => boolean }).confirm = m => { confirmed.push(m); return confirmAnswer; };
(window as unknown as { confirm: (m: string) => boolean }).confirm = (globalThis as unknown as { confirm: (m: string) => boolean }).confirm;

/* ── three pages ── */
await provesAsync({ ...M, id: 'v68812.s3.squad.three_tabs_and_a_saved_presets_link_opens_squad', sourceRef: 'HubAccount squadViewOf · LocalSurfaceHeader tabs' }, async () => {
  assert.equal(squadViewOf('presets'), 'models'); assert.equal(squadViewOf(undefined), 'models'); assert.equal(squadViewOf('models'), 'models');
  assert.equal(squadViewOf('capabilities'), 'capabilities'); assert.equal(squadViewOf('new-models'), 'new-models');
  const { StudioPageHeader } = await import('../../src/components/StudioRail');
  for (const extra of [{ initialView: 'presets' as const }, { viewRequest: { view: 'presets' as const, nonce: 1 } }]) {
    await mounted?.close();
    const host = document.createElement('div'); $('.app-shell')!.appendChild(host);
    const root = createRoot(host);
    await act(async () => root.render(<><StudioPageHeader space="Hub" page="Squad" /><HubAccountPage active connections={connected() as never} catalogs={catalogs as never} {...extra} /></>));
    await tick(); await tick();
    const tabs = all('[data-page-header-nav="squad"] [role="tab"]');
    assert.deepEqual(tabs.map(t => t.textContent), ['Squad', 'Capabilities', 'New models'], 'exactly three');
    assert.deepEqual(tabs.filter(t => t.getAttribute('aria-selected') === 'true').map(t => t.textContent), ['Squad']);
    assert.ok($('[data-squad-party]') && $('[data-squad-bench]') && $('[data-preset-slots]'), 'Squad itself');
    await act(async () => root.unmount()); host.remove();
  }
});

/* ── a role of his own ── */
await provesAsync({ ...M, id: 'v68812.s3.squad.new_role_keeps_every_field_and_gets_a_seat', sourceRef: 'SquadEditors RoleEditor → hub.saveRolePreset' }, async () => {
  await squad();
  const before = slots();
  assert.ok(!editor());
  await click('[data-new-role]');
  assert.equal(editor()!.getAttribute('data-role-editor'), 'new');
  assert.equal(save().disabled, true, 'a role needs a name');
  await typeIn('Role name', '  Product Manager  ');
  await click('[data-role-editor] .role-icon-preview');
  await click(all('[data-role-editor] [role="radio"]').find(b => b.textContent === '⎈'), 'the icon ⎈');
  const pick = async (label: string, value: string) => { const box = all('[data-role-editor] .ui-select').find(e => e.querySelector('[aria-haspopup]')!.getAttribute('aria-label')!.startsWith(`${label}: `))!; assert.ok(box, label); await click(box.querySelector('[aria-haspopup="listbox"]'), label); await click($(`[data-select-portal] [data-value="${value}"]`), `${label} → ${value}`); };
  await pick('Provider', 'anthropic'); await pick('Model', 'claude-sonnet-5-5'); await pick('Kind', 'lead');
  await typeIn('Ceiling in dollars', '2.5');
  await click('[data-role-editor] [role="switch"][aria-label="May write"]');
  await typeIn('Brief', 'You keep the job to what was asked.');
  assert.ok(!roleNamed('Product Manager'), 'nothing is saved before Save');
  await click(save(), 'Save');
  assert.ok(!editor(), 'closed');
  const made = roleNamed('Product Manager')!;
  assert.ok(made, 'in the store, name trimmed');
  assert.deepEqual([made.icon, made.provider, made.model, made.kind, made.ceilingUsd, made.canWrite, made.brief, made.builtIn], ['⎈', 'anthropic', 'claude-sonnet-5-5', 'lead', 2.5, true, 'You keep the job to what was asked.', false]);
  assert.deepEqual(slots(), [...before, made.id], 'a seat card of its own');
  assert.equal(slotModel(made.id), 'claude-sonnet-5-5');
  assert.match(slot(made.id).textContent!, /Product Manager/); assert.match(slot(made.id).textContent!, /Writes/);
  await squad();
  assert.ok(slot(made.id), 'still there on the next visit');
});

await provesAsync({ ...M, id: 'v68812.s3.squad.start_from_copies_a_built_in_with_its_brief', sourceRef: 'SquadEditors "Start from"' }, async () => {
  await squad();
  await click('[data-new-role]');
  const lead = builtInRole('lead');
  assert.ok(lead.brief, 'the built-in has a brief');
  await choose('[data-role-from]', 'lead');
  assert.equal(($('[aria-label="Role name"]') as HTMLInputElement).getAttribute('value'), `${lead.name} (copy)`);
  await click(save(), 'Save');
  const copy = roleNamed(`${lead.name} (copy)`)!;
  assert.deepEqual([copy.brief, copy.kind, copy.provider, copy.canWrite, copy.ceilingUsd, copy.builtIn], [lead.brief, lead.kind, lead.provider, lead.canWrite, lead.ceilingUsd, false]);
  assert.notEqual(copy.id, 'lead');
  assert.equal(roleNamed(lead.name)!.builtIn, true, 'the built-in stays');
});

await provesAsync({ ...M, id: 'v68812.s3.squad.the_pencil_edits_his_own_and_copies_a_built_in_delete_asks', sourceRef: 'SquadParty data-edit-role → SquadEditors roleToEdit · deleteRolePreset' }, async () => {
  await squad();
  const own = roleNamed('Product Manager')!, count = getPresets().roles.length;
  await click(`[data-edit-role="${own.id}"]`);
  assert.equal(editor()!.getAttribute('data-role-editor'), own.id);
  assert.ok(!$('[data-role-from]'), 'no "Start from" on an existing role');
  await typeIn('Brief', 'New brief.');
  await click(save(), 'Save');
  assert.equal(getPresets().roles.length, count, 'changed in place');
  assert.equal(roleNamed('Product Manager')!.id, own.id); assert.equal(roleNamed('Product Manager')!.brief, 'New brief.');

  const qa = { ...roleNamed(builtInRole('qa').name)! };
  await click('[data-edit-role="qa"]');
  assert.equal(editor()!.getAttribute('data-role-editor'), 'new', 'a built-in starts a copy');
  assert.ok(!$('[data-squad-delete]'));
  await typeIn('Brief', 'Mine.');
  await click(save(), 'Save');
  assert.equal(roleNamed(`${qa.name} (copy)`)!.brief, 'Mine.');
  assert.deepEqual(roleNamed(qa.name), qa, 'the built-in is left alone');

  confirmed.length = 0; confirmAnswer = false;
  await click(`[data-edit-role="${own.id}"]`);
  await click('[data-squad-delete]');
  assert.equal(confirmed.length, 1); assert.match(confirmed[0]!, /Delete the role “Product Manager”\?/);
  assert.ok(roleNamed('Product Manager') && editor(), 'No keeps it');
  confirmAnswer = true;
  await click('[data-squad-delete]');
  assert.ok(!roleNamed('Product Manager') && !editor() && !slot(own.id));
});

/* ── job presets ── */
const pickPreset = (id: string) => choose('[data-preset-pick]', id);
await provesAsync({ ...M, id: 'v68812.s3.squad.preset_facts_line_and_benchmark_badge', sourceRef: 'SquadParty PresetSlots data-preset-facts' }, async () => {
  await squad();
  const bench = getPresets().jobs.find(j => j.benchmark)!;
  assert.ok(bench, 'a benchmark preset exists');
  await pickPreset(bench.id);
  const badge = $('[data-preset-facts] [data-benchmark]')!;
  assert.equal(badge.getAttribute('data-benchmark'), bench.benchmark);
  assert.ok(badge.getAttribute('data-crew-selection'));
  assert.match(badge.textContent!, /^Benchmark · .+ crew$/);
  assert.ok($('[data-preset-facts]')!.textContent!.includes(bench.hint));
  
});

await provesAsync({ ...M, id: 'v68812.s3.squad.preset_new_copy_edit_and_delete_keep_everything', sourceRef: 'SquadEditors PresetEditor → hub.saveJobPreset' }, async () => {
  await squad();
  await click('[data-new-preset]');
  assert.equal(presetEditor()!.getAttribute('data-preset-editor'), 'new');
  assert.equal(save().disabled, true, 'a preset needs a name and a goal');
  await typeIn('Preset name', 'My check');
  await typeIn('Hint', 'A quiet one.');
  await typeIn('Goal', 'Check the thing.');
  const pick = async (label: string, value: string) => { const box = all('[data-preset-editor] .ui-select').find(e => e.querySelector('[aria-haspopup]')!.getAttribute('aria-label')!.startsWith(`${label}: `))!; assert.ok(box, label); await click(box.querySelector('[aria-haspopup="listbox"]'), label); await click($(`[data-select-portal] [data-value="${value}"]`), `${label} → ${value}`); };
  await pick('Output', 'job'); await pick('Review', 'every-task');
  const chip = (group: string, text: RegExp) => all(`[data-preset-editor] [aria-label="${group}"] button`).find(b => text.test(b.textContent!));
  await click(chip('Crew', /Scribe$/), 'Scribe off'); await click(chip('Crew', /Researcher$/), 'Researcher on');
  await click(chip('What it needs', /^Repository$/), 'Repository'); await click(chip('What it needs', /^Audio$/), 'Audio');
  await click(save(), 'Save');
  const mine = jobNamed('My check')!;
  assert.deepEqual([mine.hint, mine.goal, mine.builtIn], ['A quiet one.', 'Check the thing.', false]);
  assert.deepEqual(mine.crew, ['Lead', 'Implementer', 'Researcher']);
  assert.equal(mine.settings?.output, 'job'); assert.equal(mine.settings?.reviewPolicy, 'every-task');
  assert.equal(mine.requirements?.requiresRepository, true); assert.equal(mine.requirements?.requiresAudio, true);
  assert.equal($('[data-preset-slots]')!.getAttribute('data-preset-slots'), mine.id, 'the new one is shown');
  assert.match($('[data-preset-facts]')!.textContent!, /A quiet one\..*own workspace.*review: .*needs: repository, audio/);

  assert.equal($('[data-edit-preset]')!.textContent, 'Edit preset');
  await click('[data-edit-preset]');
  assert.equal(presetEditor()!.getAttribute('data-preset-editor'), mine.id);
  await typeIn('Goal', 'Check it twice.');
  await click(save(), 'Save');
  assert.equal(getPresets().jobs.filter(j => j.name === 'My check').length, 1, 'changed in place');
  assert.deepEqual([jobNamed('My check')!.id, jobNamed('My check')!.goal, jobNamed('My check')!.crew, jobNamed('My check')!.hint], [mine.id, 'Check it twice.', mine.crew, mine.hint]);
  assert.deepEqual([jobNamed('My check')!.requirements, jobNamed('My check')!.settings], [mine.requirements, mine.settings], 'the rest is kept');

  const source = getPresets().jobs.find(j => j.id === 'model-integration')!, kept = JSON.parse(JSON.stringify(source));
  await pickPreset(source.id);
  assert.equal($('[data-edit-preset]')!.textContent, 'Copy and edit');
  await click('[data-edit-preset]');
  assert.equal(presetEditor()!.getAttribute('data-preset-editor'), 'new'); assert.ok(!$('[data-squad-delete]'));
  await click(save(), 'Save');
  const copy = jobNamed(`${source.name} (copy)`)!;
  assert.deepEqual([copy.goal, copy.hint, copy.crew, copy.settings?.output ?? 'project', copy.requirements], [source.goal, source.hint, source.crew, source.settings?.output ?? 'project', source.requirements]);
  assert.equal(copy.settings?.reviewPolicy, source.settings?.reviewPolicy);
  assert.equal(copy.settings?.sourcePolicy, source.settings?.sourcePolicy); assert.equal(copy.settings?.jobCeilingUsd, source.settings?.jobCeilingUsd);
  assert.equal(copy.builtIn, false);
  assert.deepEqual(JSON.parse(JSON.stringify(getPresets().jobs.find(j => j.id === source.id))), kept, 'the built-in is left alone');

  await pickPreset(mine.id);
  confirmed.length = 0; confirmAnswer = false;
  await click('[data-edit-preset]'); await click('[data-squad-delete]');
  assert.match(confirmed[0]!, /Delete the preset “My check”\?/);
  assert.ok(jobNamed('My check') && presetEditor());
  confirmAnswer = true;
  await click('[data-squad-delete]');
  assert.ok(!jobNamed('My check') && !presetEditor());
  assert.ok($('[data-preset-slots]'), 'another preset shows');
});

/* ── the header button and the recommendation ── */
await provesAsync({ ...M, id: 'v68812.s3.squad.repositories_and_backups_open_from_the_header', sourceRef: 'HubAccount data-squad-files → RepoBrowser in a Popover' }, async () => {
  const { StudioPageHeader } = await import('../../src/components/StudioRail');
  await mounted?.close();
  const host = document.createElement('div'); $('.app-shell')!.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<><StudioPageHeader space="Hub" page="Squad" /><HubAccountPage active connections={connected() as never} catalogs={catalogs as never} /></>));
  await tick(); await tick();
  assert.ok(!$('[data-squad-files-open]'));
  assert.equal($('[data-squad-files]')!.textContent, 'Repositories & Backups');
  await click('[data-squad-files]');
  const pop = $('[data-squad-files-open]')!;
  assert.ok(pop, 'a popover'); assert.equal(pop.getAttribute('role'), 'dialog');
  assert.match(pop.textContent!, /Backups/i); assert.ok(pop.querySelector('.ui-popover-body')!.children.length, 'the browser is in it');
  await click(pop.querySelector('.ui-popover-head button'), 'Close');
  assert.ok(!$('[data-squad-files-open]'));
  await act(async () => root.unmount()); host.remove();
});

await provesAsync({ ...M, id: 'v68812.s3.squad.use_for_role_opens_the_editor_with_its_evidence', sourceRef: 'HubAccount applyRecommendation → RoleEditor' }, async () => {
  await squad();
  const use = all('.mr-rank button').find(b => b.textContent === 'Use for role');
  await click(use, 'Use for role');
  assert.equal(editor()!.getAttribute('data-role-editor'), 'new');
  assert.ok(!$('[data-role-from]'), 'already filled in');
  const name = ($('[aria-label="Role name"]') as HTMLInputElement).getAttribute('value')!;
  assert.match(name, / role$/);
  assert.match(editor()!.textContent!, /Recommendation evidence: \S+ · selected/);
  await click(save(), 'Save');
  const made = roleNamed(name)!;
  assert.ok(made.recommendationId && made.model && made.model === made.recommendedModel);
  assert.equal(made.canWrite, false);
});

/* ── click to equip ── */
const banner = () => $('[data-equip-banner]');
const tile = (key: string) => $(`[data-squad-model="${key}"]`)!;
const SONNET = 'anthropic::claude-sonnet-5-6';   // Gate Z.0.1: the Sonnet in front (5.5 waits in the older fold now)
const seatSnapshot = () => Object.fromEntries(getPresets().roles.map(r => [r.id, `${r.provider}|${r.model ?? ''}`]));

await provesAsync({ ...M, id: 'v68812.s3.squad.a_click_on_a_seat_then_a_model_equips_exactly_that_seat', sourceRef: 'SquadParty data-equip-slot → SquadBench tile → hub.equipSeat' }, async () => {
  const m = await squad();
  assert.ok(!banner()); assert.equal(all('[data-equip]').length, 0, 'no tile is equippable yet');
  await click('[data-equip-slot="implementer"]');
  assert.ok(banner()); assert.match(banner()!.textContent!, /Equipping Implementer/); assert.match(banner()!.textContent!, /click any available model below/);
  assert.equal($('[data-equip-slot="implementer"]')!.getAttribute('aria-pressed'), 'true');
  assert.ok(slot('implementer').hasAttribute('data-equipping'));
  const can = all('[data-equip="can"]');
  assert.ok(can.length > 5);
  assert.ok(can.every(t => !/Not available/.test(t.textContent!)));
  assert.match(tile(SONNET).textContent!, /Click to equip → Implementer|In Implementer now/);
  const before = seatSnapshot();
  const target = tile(SONNET).getAttribute('data-equip') === 'can' ? SONNET : can[0]!.getAttribute('data-squad-model')!;
  await click(tile(target), 'a model');
  const model = target.split('::')[1]!;
  assert.equal(slotModel('implementer'), model);
  assert.equal(roleOfSeat('implementer').model, model);
  const after = seatSnapshot();
  for (const id of Object.keys(before)) if (id !== 'implementer') assert.equal(after[id], before[id], `${id} untouched`);
  assert.equal(tile(target).getAttribute('data-equip'), 'worn');
  assert.match(tile(target).textContent!, /In Implementer now/);
  assert.ok(m.rail.querySelector(`[data-character-sheet="${target}"]`), 'its sheet shows');
  assert.ok(banner(), 'keeps equipping');
  const second = all('[data-equip="can"]')[0]!.getAttribute('data-squad-model')!;
  await click(tile(second), 'another model');
  assert.equal(slotModel('implementer'), second.split('::')[1]);
  await click('[data-equip-done]');
  assert.ok(!banner()); assert.equal(all('[data-equip]').length, 0);
  assert.equal(slotModel('implementer'), second.split('::')[1], 'what he equipped stays');
  const stored = JSON.parse(String(await idbGet('hub:presets'))) as { seats: Record<string, { model: string }> };
  assert.equal(stored.seats.implementer!.model, second.split('::')[1], 'persisted');
  await squad();
  assert.equal(slotModel('implementer'), second.split('::')[1]);

  await click('[data-equip-slot="qa"]'); assert.ok(banner());
  await escape(); assert.ok(!banner(), 'Escape ends it');
  await click('[data-equip-slot="qa"]'); await click('[data-equip-slot="qa"]'); assert.ok(!banner(), 'a second click on the seat ends it');
  await click('[data-equip-slot="qa"]'); await click('[data-equip-slot="lead"]'); assert.match(banner()!.textContent!, /Equipping /); assert.equal(all('[data-equipping]').length, 1, 'one seat at a time');
  await click('[data-equip-done]');
});

await provesAsync({ ...M, id: 'v68812.s3.squad.only_usable_crew_models_are_equippable_older_ones_included', sourceRef: 'SquadBench can / creative grid(rows, null)' }, async () => {
  equipSeat('implementer', { provider: 'anthropic', model: 'claude-sonnet-5-5' });
  const m = await squad({ off: ['xai'] });
  await click('[data-equip-slot="implementer"]');
  const xai = all('[data-squad-model^="xai::"]')[0]!;
  assert.ok(xai, 'an xAI model in front');
  assert.equal(xai.getAttribute('data-equip'), null);
  const before = seatSnapshot(), key = xai.getAttribute('data-squad-model')!;
  await click(xai, 'an unavailable model');
  assert.deepEqual(seatSnapshot(), before, 'nothing is equipped');
  assert.ok(m.rail.querySelector(`[data-character-sheet="${key}"]`), 'only its sheet shows');
  assert.ok(banner());
  await click(all('[data-squad-creative] .ui-disclosure-button')[0], 'open creative');
  const creative = all('[data-squad-creative] [data-squad-model]');
  assert.ok(creative.length > 0);
  assert.ok(creative.every(t => !t.hasAttribute('data-equip') && !/Click to equip/.test(t.textContent!)));
  await click(creative[0], 'a creative model'); assert.deepEqual(seatSnapshot(), before);
  await click($('[data-squad-legacy] .ui-disclosure-button'), 'open the fold');
  const old = all('[data-squad-legacy] [data-squad-model][data-equip="can"]')[0]!;
  assert.ok(old, 'an older one is equippable');
  const oldKey = old.getAttribute('data-squad-model')!;
  await click(old, 'the older one');
  assert.equal(slotModel('implementer'), oldKey.split('::')[1]);
  await click('[data-equip-done]');
});

await provesAsync({ ...M, id: 'v68812.s3.squad.the_switch_pencil_and_swap_menu_do_not_start_equipping', sourceRef: 'SquadParty slot controls' }, async () => {
  await squad();
  await click('[data-party-toggle="reviewer"]'); assert.ok(!banner(), 'the switch');
  await click('[data-party-toggle="reviewer"]');
  await click('[data-edit-role="reviewer"]'); assert.ok(!banner(), 'the pencil');
  await click(editor()!.querySelector('.ui-popover-head button'), 'close');
  await choose('[data-swap-model="reviewer"]', 'anthropic|claude-sonnet-5-5');
  assert.ok(!banner(), '"Swap model" does not equip mode');
  assert.equal(slotModel('reviewer'), 'claude-sonnet-5-5', '"Swap model" still works');
});

await mounted?.close();
finishEvidenceSuite('v6.8.8.12 s3 B1: Squad without Presets & Repository, click-to-equip · $0');
process.exit(process.exitCode ?? 0);
