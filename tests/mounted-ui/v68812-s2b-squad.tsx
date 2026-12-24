// v6.8.8.12 session 2B (A2), mounted (react-dom, the REAL HubAccountPage, preset store, ledger and telemetry):
//   · the party: six seats; who is in is kept; a swapped model equips that seat everywhere (the crew that picks itself included);
//     Reset; "Send party to a new job" hands over exactly the seats that are in, spends nothing, and is off with nobody in or with
//     a seat whose model cannot be used now;
//   · a job preset's own seats and models;
//   · the bench: today's models first, the older ones in a fold that mounts nothing until opened; search and filters find them;
//   · a model's tile and sheet show its record's figures (Claude Sonnet 5.5: 1M context, 128,000 longest reply) and skills, with
//     "Proven" only from LocAI's own runs, and no sentence every model shares.
// Stand-ins: made-up keys and one made-up finished run, no layout engine. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubAccountPage } from '../../src/components/HubAccount';
import { PARTY_ROLES } from '../../src/components/SquadParty';
import { modelRoster } from '../../src/utils/hubRoster';
import { PROVIDER_CONNECTIONS } from '../../src/utils/providerConnections';
import { providerIdForSpeaker } from '../../src/utils/providerNames';
import { ensurePresetsLoaded, ensureJobsLoaded, getPresets, getJobs, setJobs, newJob } from '../../src/utils/hub';
import { pickCrew, type BriefJobRequest } from '../../src/utils/hubBrief';
import { loadLedger, ensureTaskLedger, acquireLease, recordToolAction, completeLease, peekLedger } from '../../src/utils/buildLedger';
import { ensureTelemetryLoaded, recordExecution } from '../../src/utils/telemetry';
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

/* One finished run of Claude Sonnet 5.5 that called a tool, and one settled request that read cached tokens. */
const ran = newJob('Ran', '', 'g', { output: 'job' } as never);
ran.consentAt = 1; ran.status = 'done';
await loadLedger(ran.id);
ensureTaskLedger(ran.id, { id: 'T1', title: 'T1', roleId: 'w' });
acquireLease(ran.id, 'T1', { roleId: 'w', provider: 'anthropic', model: 'claude-sonnet-5-5' });
recordToolAction(ran.id, 'T1', { at: 1, tool: 'read_file', ok: true } as never);
completeLease(ran.id, 'T1', 'done');
setJobs([ran]);
recordExecution({ surface: 'hub', provider: 'anthropic', model: 'claude-sonnet-5-5', usage: { cachedInputTokens: 500 } as never, usd: 0, spendClassification: 'actual' as never, at: 1 });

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
async function squad(extra: { off?: string[]; noStart?: boolean } = {}) {
  await mounted?.close();
  const host = document.createElement('div'), rail = document.createElement('aside'); document.body.append(host, rail);
  const root: Root = createRoot(host), requests: BriefJobRequest[] = [];
  await act(async () => root.render(<HubAccountPage active connections={connected(extra.off) as never} catalogs={catalogs as never} settingsRailEl={rail} {...(extra.noStart ? {} : { onStartJob: (r: BriefJobRequest) => { requests.push(r); } })} />));
  await tick(); await tick();
  mounted = { async close() { await act(async () => root.unmount()); host.remove(); rail.remove(); all('[data-select-portal], .ui-popover-layer').forEach(e => e.remove()); mounted = null; } };
  return { host, rail, requests };
}
const slot = (id: string) => $(`[data-party-slot="${id}"]`)!;
const inParty = () => all('[data-party-slot]').filter(e => e.getAttribute('data-in-party') === 'yes').map(e => e.getAttribute('data-party-slot'));
const slotModel = (id: string) => slot(id).querySelector('[data-slot-model]')!.getAttribute('data-slot-model');
const toggle = (id: string) => click(`[data-party-toggle="${id}"]`);
const send = () => $<HTMLButtonElement>('[data-send-party]')!;
const roleOf = (id: string) => getPresets().roles.find(r => r.id === id)!;
const live = ['anthropic', 'openai', 'gemini', 'kimi', 'xai', 'deepseek', 'zai', 'alibaba'].map(id => ({ id, connected: true }));
const picked = () => pickCrew({ presets: getPresets().roles, catalogs: catalogs as never, connections: live as never });

/* ── the party ── */
await provesAsync({ ...M, id: 'v68812.s2b.party.six_seats_and_who_is_in_is_kept', sourceRef: 'SquadParty PartyBuilder · locai:squad:party:v1' }, async () => {
  await squad();
  assert.deepEqual(all('[data-party-slot]').map(e => e.getAttribute('data-party-slot')), [...PARTY_ROLES]);
  assert.equal(PARTY_ROLES.length, 6);
  assert.deepEqual(inParty(), ['lead', 'implementer', 'qa'], 'the first party');
  for (const id of PARTY_ROLES) assert.ok(slotModel(id), `${id} has a model`);
  assert.match(slot('researcher').textContent!, /Researcher/); assert.match(slot('researcher').textContent!, /Web search/); assert.match(slot('researcher').textContent!, /Read-only/);
  assert.match(slot('designer').textContent!, /Designer/); assert.match(slot('designer').textContent!, /Writes/);
  await toggle('reviewer'); await toggle('lead');
  assert.deepEqual(inParty(), ['implementer', 'qa', 'reviewer']);
  assert.deepEqual([...JSON.parse(localStorage.getItem('locai:squad:party:v1')!)].sort(), ['implementer', 'qa', 'reviewer']);
  await squad();
  assert.deepEqual(inParty(), ['implementer', 'qa', 'reviewer'], 'still so on the next visit');
  await toggle('reviewer'); await toggle('lead');
});

await provesAsync({ ...M, id: 'v68812.s2b.party.send_hands_over_exactly_the_seats_in_and_spends_nothing', sourceRef: 'SquadParty send() → BriefJobRequest {review, crew}' }, async () => {
  const before = sent, m = await squad(), jobs = getJobs().length;
  assert.equal(send().disabled, false);
  await click(send(), 'Send party');
  assert.equal(m.requests.length, 1);
  const req = m.requests[0];
  assert.equal(req.review, true, 'the box, never a start'); assert.equal(req.ask, ''); assert.deepEqual([req.files, req.open, req.acceptance], [[], [], []]);
  assert.deepEqual(req.crew!.map(r => [r.preset, r.model, r.provider]), ['lead', 'implementer', 'qa'].map(id => [roleOf(id).name, slotModel(id), roleOf(id).provider]));
  assert.equal(sent, before, 'nothing was sent anywhere'); assert.equal(getJobs().length, jobs, 'no job was made');
  for (const id of ['lead', 'implementer', 'qa']) await toggle(id);
  assert.equal(send().disabled, true, 'nobody in');
  assert.match($('[data-party-line]')!.textContent!, /Nobody is in the party/);
  await click(send(), 'a disabled button');
  for (const id of ['lead', 'implementer', 'qa']) await toggle(id);
  await squad({ noStart: true });
  assert.equal(send().disabled, true, 'nowhere to send it');
});

await provesAsync({ ...M, id: 'v68812.s2b.party.a_seat_whose_model_cannot_be_used_holds_the_send', sourceRef: 'SquadParty stuck ← SeatModel.eligible' }, async () => {
  const m = await squad({ off: ['xai'] });
  assert.equal(send().disabled, false, 'the seat that cannot go is not in');
  await toggle('researcher');
  assert.equal(send().disabled, true);
  assert.match(slot('researcher').textContent!, /Not available now/);
  assert.match($('[data-party-line]')!.textContent!, /Researcher needs a model you can use now/);
  assert.equal(m.requests.length, 0);
  await openMenu('[data-swap-model="researcher"]');
  const values = all('[data-select-portal] [role="option"]').map(o => o.getAttribute('data-value')!);
  assert.ok(!values.some(v => v.startsWith('xai|')), 'a model he cannot use is not offered');
  assert.match($('[data-select-portal] [data-value="|off"]')!.textContent!, /\d+ more are not available now/);
  await toggle('researcher');
});

await provesAsync({ ...M, id: 'v68812.s2b.party.a_swapped_model_equips_the_seat_everywhere_until_reset', sourceRef: 'SquadParty Swap model → hub.equipSeat → pickCrew' }, async () => {
  await squad();
  const first = slotModel('implementer')!;
  assert.ok(!$('[data-unequip="implementer"]'), 'nothing to reset yet');
  await choose('[data-swap-model="implementer"]', 'anthropic|claude-sonnet-5-5');
  assert.equal(slotModel('implementer'), 'claude-sonnet-5-5');
  assert.equal(roleOf('implementer').model, 'claude-sonnet-5-5'); assert.equal(roleOf('implementer').provider, 'anthropic');
  assert.equal(picked().roles.find(r => r.preset === 'Implementer')?.model, 'claude-sonnet-5-5', 'the crew that picks itself takes it');
  assert.equal($('[data-preset-seat="Implementer"]')!.querySelector('.sq-seat-model strong')!.textContent, slot('implementer').querySelector('strong')!.textContent, 'a preset seat without its own model follows the party');
  await squad();
  assert.equal(slotModel('implementer'), 'claude-sonnet-5-5', 'kept');
  await click('[data-unequip="implementer"]');
  assert.equal(slotModel('implementer'), first); assert.equal(roleOf('implementer').model, undefined);
  assert.ok(!$('[data-unequip="implementer"]'));
});

await provesAsync({ ...M, id: 'v68812.s2b.presets.a_job_presets_own_seats_and_models', sourceRef: 'SquadParty PresetSlots → hub.savePresetCrew' }, async () => {
  await squad();
  const preset = () => getPresets().jobs.find(j => j.id === shown)!;
  const shown = $('[data-preset-slots]')!.getAttribute('data-preset-slots')!;
  const builtIn = [...preset().crew];
  const rows = () => all('[data-preset-seat]').map(e => e.getAttribute('data-preset-seat'));
  assert.deepEqual(rows(), builtIn);
  const seat = builtIn[1], partyModel = () => $(`[data-preset-seat="${seat}"]`)!.querySelector('.sq-seat-model')!.textContent!;
  assert.match(partyModel(), /from your party/);
  await choose(`[data-preset-model="${seat}"]`, 'anthropic|claude-sonnet-5-5');
  assert.deepEqual(preset().seats![seat], { provider: 'anthropic', model: 'claude-sonnet-5-5' }); assert.doesNotMatch(partyModel(), /from your party/);
  assert.equal(getPresets().roles.find(r => r.name === seat)!.model, undefined, 'the party is not changed');
  await click(all(`[data-preset-seat="${seat}"] button`).find(b => b.textContent === 'Use the party’s'), 'Use the party’s');
  assert.equal(preset().seats![seat], undefined); assert.match(partyModel(), /from your party/);
  await click(`[data-preset-remove="${seat}"]`);
  assert.deepEqual(preset().crew, builtIn.filter(n => n !== seat));
  await choose('[data-preset-add]', seat);
  assert.deepEqual(preset().crew, [...builtIn.filter(n => n !== seat), seat]);
  await click('[data-preset-reset]');
  assert.deepEqual(preset().crew, builtIn); assert.equal(preset().seats, undefined);
});

/* ── the bench and the sheet ── */
const tiles = () => all('[data-squad-model]');
const tile = (key: string) => $(`[data-squad-model="${key}"]`);
const SONNET = 'anthropic::claude-sonnet-5-5';
const fold = () => $('[data-squad-legacy]')!;

await provesAsync({ ...M, id: 'v68812.s2b.bench.older_models_wait_in_a_fold_and_search_finds_them', sourceRef: 'SquadBench ← modelSheet.benchOf · Disclosure lazy' }, async () => {
  await squad();
  const front = tiles().length;
  assert.ok(front > 10 && front < 30, `today’s models: ${front}`);
  assert.equal(Number($('[data-squad-front]')!.getAttribute('data-squad-front')), all('[data-squad-front] [data-squad-model]').length);
  /* Gate Z.0.1: Sonnet 5.6 leads its line, so 5.5 waits in the fold with the older ones. */
  assert.ok(tile('anthropic::claude-sonnet-5-6') && !tile(SONNET) && !tile('anthropic::claude-sonnet-5') && !tile('xai::grok-4.20'));
  assert.equal(all('[data-squad-model][data-legacy]').length, 0, 'the fold has mounted nothing');
  const title = fold().querySelector('.ui-disclosure-title')!.textContent!;
  const n = Number(/^Legacy & older generations \((\d+)\)$/.exec(title)?.[1]);
  assert.ok(n > 0, title);
  await click(fold().querySelector('.ui-disclosure-button'), 'open the fold');
  assert.equal(all('[data-squad-legacy] [data-squad-model]').length, n);
  assert.ok(tile('anthropic::claude-sonnet-5')!.textContent!.includes('Older'));

  await squad();
  const search = $('[aria-label="Find model"]')!, field = async (value: string) => { await act(async () => { props(search.matches('input') ? search : search.querySelector('input')!).onChange({ target: { value } }); }); await tick(); };
  await field('grok-4.20');
  assert.ok(tile('xai::grok-4.20'), 'search finds an older one'); assert.ok(!$('[data-squad-legacy]'), 'no fold while searching');
  assert.match($('[data-squad-count]')!.textContent!, /^\d+ of \d+ match$/);
  await field('');
  assert.equal(tiles().length, front);
  const select = all('[data-squad-bench] .ui-select').find(e => /All providers/.test(e.textContent!))!;
  await click(select.querySelector('[aria-haspopup="listbox"]'), 'Provider'); await click($('[data-select-portal] [data-value="anthropic"]'), 'Anthropic');
  assert.ok(tile('anthropic::claude-sonnet-5'), 'a filter shows the older ones too'); assert.ok(!tile('xai::grok-4.7'));
  assert.ok(tiles().every(t => t.getAttribute('data-squad-model')!.startsWith('anthropic::')));
});

await provesAsync({ ...M, id: 'v68812.s2b.sheet.sonnet_5_5_shows_its_records_figures_and_how_each_skill_is_known', sourceRef: 'SquadBench Tile / CharacterSheet ← modelSheet' }, async () => {
  assert.ok(peekLedger(ran.id), 'the run is on the ledger');
  const m = await squad();
  await click(fold().querySelector('.ui-disclosure-button'), 'open the fold (Sonnet 5.5 is an older one since Gate Z.0.1)');
  await click(tile(SONNET), 'the Sonnet 5.5 tile');
  assert.equal(tile(SONNET)!.getAttribute('aria-pressed'), 'true');
  assert.equal(tile(SONNET)!.querySelector('[data-figure="context"]')!.textContent, '1M');
  const sheet = m.rail.querySelector(`[data-character-sheet="${SONNET}"]`)!;
  assert.ok(sheet, 'the sheet is in the rail');
  const line = (id: string) => sheet.querySelector(`[data-sheet="${id}"]`)!.textContent;
  assert.equal(line('context'), '1,000,000 tokens'); assert.equal(line('output'), '128,000 tokens');
  assert.equal(line('speed'), 'Standard only'); assert.match(line('effort')!, /high unless you set it/);
  const state = (root: Element, id: string) => root.querySelector(`[data-skill="${id}"]`)!.getAttribute('data-skill-state');
  for (const root of [tile(SONNET)!, sheet]) {
    assert.equal(state(root, 'tools'), 'proven'); assert.equal(state(root, 'cache'), 'proven');
    assert.equal(state(root, 'web'), 'documented'); assert.equal(state(root, 'audio'), 'unsupported'); assert.equal(state(root, 'structured'), 'unknown');
    assert.match(root.querySelector('[data-skill="structured"]')!.textContent!, /Not verified/);
    assert.ok(root.querySelector('[data-skill="structured"]')!.classList.contains('is-unknown'));
  }
  assert.match(sheet.querySelector('.sq-why')!.textContent!, /LocAI has used it on this model 1 time/);
  assert.equal(all(`[data-squad-model]:not([data-squad-model="${SONNET}"]) [data-skill-state="proven"]`).length, 0, 'no other model borrows a proof');
  assert.ok($('[data-skill-key]'), 'the colours are named');
  for (const t of tiles()) assert.doesNotMatch(t.textContent!, /Profile composed|reasoning-effort control|Accepts remote MCP/);
  assert.doesNotMatch(sheet.textContent!, /Profile composed|reasoning-effort control|Accepts remote MCP/);
});

proves({ claim: undefined as never, evidence: 'production-behavior', id: 'v68812.s2b.party.every_seat_speaks_a_provider_that_can_be_connected', sourceRef: 'providerNames.providerIdForSpeaker over PARTY_ROLES' }, () => {
  const ids = new Set(PROVIDER_CONNECTIONS.map(c => c.id as string));
  for (const id of PARTY_ROLES) assert.ok(ids.has(providerIdForSpeaker(roleOf(id).provider)), `${id}: ${roleOf(id).provider}`);
});

await mounted!.close();
finishEvidenceSuite('v6.8.8.12 s2B A2: Squad’s party, preset seats, bench and model sheet · $0');
process.exit(process.exitCode ?? 0);
