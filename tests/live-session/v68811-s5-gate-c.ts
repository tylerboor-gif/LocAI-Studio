// v6.8.8.11 session 5, Gates C1 to C3: what can be proved without a screen. Nothing the old ten tabs switched is lost in the
// four rooms (every declared switch has one place, every master switch is on Overview), every older name of a tab opens its
// room, the Memory list's own rules, no line still points at a page that is gone, and the reading width. Real modules and the
// real files; made-up memories; $0, no Mac, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ABILITY_ROOMS, abilityPlaceOf, roomOf } from '../../src/components/TaiCapabilitiesView';
import { OVERVIEW_MASTERS } from '../../src/components/TaiControls';
import { CONTROL_MASTERS, masterOf } from '../../src/utils/tai/capabilities/controls';
import { DECLARED_CAPABILITIES } from '../../src/utils/tai/capabilities/declared';
import { inTopList, ledgerOf, TOP_LIST_LEDGERS } from '../../src/components/TaiCapabilityRow';
import { placeNow } from '../../src/utils/tai/senses/desktopBridge';
import { topicsOf, shownMemories, isGhost, testEraLine, forgetLine, MEMORY_VIEWS } from '../../src/components/TaiMemoryPanel';
import { briefingBudget } from '../../src/components/TaiBriefingCard';
import { BRIEFING_MAX_CHARS, type BriefingCard } from '../../src/utils/tai/memory/briefingCard';
import type { TaiMemory } from '../../src/utils/tai/contracts';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

proves({ ...C, id: 'v68811.s5.c.every_declared_switch_has_one_place_and_every_master_is_on_overview', sourceRef: 'TaiCapabilitiesView abilityPlaceOf; TaiControls OVERVIEW_MASTERS; capabilities/controls.ts' }, () => {
  const switchable = DECLARED_CAPABILITIES.filter(c => c.switchFrom !== 'not-switchable');
  assert.ok(switchable.length > 20, `${switchable.length} switches`);
  const places = ['accounts', 'desktop', 'files', 'everyday', 'web', 'hub', 'shortcuts', 'advanced'];
  for (const c of switchable) {
    assert.ok(places.includes(abilityPlaceOf(c)), `${c.id} has a place`);
    // the ones without a row of their own are turned on by the one row of their consent (Reminders, Mail, Contacts, the web)
    if (inTopList(c.id)) assert.ok((TOP_LIST_LEDGERS as readonly string[]).includes(ledgerOf(c.id)!), c.id);
  }
  assert.equal(abilityPlaceOf({ id: 'hub.escalate', method: 'hub-escalation' }), 'hub', 'the Hub row is its own group');
  assert.deepEqual([...OVERVIEW_MASTERS].sort(), CONTROL_MASTERS.map(m => m.id).sort(), 'every master, once');
  assert.equal(OVERVIEW_MASTERS.length, 9);
  assert.equal(masterOf('cloud-see').title, 'What cloud brains may see');
  // every capability a master switches is a declared one with a switch
  for (const m of CONTROL_MASTERS) for (const s of m.switches) { const id = /^(?:cap|own):(.+)$/.exec(s.id)?.[1]; if (id) assert.ok(DECLARED_CAPABILITIES.some(c => c.id === id), `${m.id}: ${id}`); }
});

proves({ ...C, id: 'v68811.s5.c.every_older_name_of_a_tab_opens_its_room', sourceRef: 'TaiCapabilitiesView roomOf' }, () => {
  assert.deepEqual(ABILITY_ROOMS.map(r => r.label), ['Overview', 'Permissions & Sources', 'Hands & Guardrails', 'Automations & Retention']);
  for (const r of ABILITY_ROOMS) assert.equal(roomOf(r.id), r.id);
  const old = { controls: 'overview', decides: 'automations', accounts: 'permissions', mac: 'permissions', web: 'permissions', brains: 'automations', own: 'automations', keep: 'automations', automations: 'automations', shelf: 'permissions' } as const;
  for (const [id, room] of Object.entries(old)) assert.equal(roomOf(id), room, id);
  for (const g of [undefined, null, '', 'nonsense', 'toString', '__proto__', 'constructor']) assert.equal(roomOf(g as string), 'overview', String(g));
});

const mem = (id: string, o: Partial<TaiMemory> = {}): TaiMemory => ({ id, text: id, kind: 'fact', source: 'owner', sourceRefs: [], createdAt: 1, updatedAt: 1, ...o } as TaiMemory);

proves({ ...C, id: 'v68811.s5.c.the_memory_lists_rules', sourceRef: 'TaiMemoryPanel topicsOf, shownMemories, isGhost, testEraLine, forgetLine, MEMORY_VIEWS' }, () => {
  assert.deepEqual(MEMORY_VIEWS.map(v => v.label), ['What TIA knows', 'Past conversations', 'Manage & export']);
  const list = [mem('a', { labels: ['studio', 'mixing'], tier: 'core', updatedAt: 1 }), mem('b', { labels: ['studio'], tier: 'known', updatedAt: 3 }), mem('c', { tier: 'noticed', updatedAt: 2, pinnedToBriefing: true }), mem('d', { updatedAt: 0 })];
  assert.deepEqual(topicsOf(list), [{ label: 'studio', count: 2 }, { label: 'mixing', count: 1 }]);
  assert.equal(topicsOf(list, 1).length, 1);
  const ids = (f: Parameters<typeof shownMemories>[1]) => shownMemories(list, f).map(m => m.id);
  const all = { filter: 'all' as const, topic: null, found: null };
  assert.deepEqual(ids(all), ['c', 'b', 'a', 'd'], 'pinned first, then the newest');
  assert.deepEqual(ids({ ...all, filter: 'pinned' }), ['c']);
  assert.deepEqual(ids({ ...all, filter: 'core' }), ['a']);
  assert.deepEqual(ids({ ...all, filter: 'known' }), ['b', 'd'], 'no tier reads as known');
  assert.deepEqual(ids({ ...all, filter: 'noticed' }), ['c']);
  assert.deepEqual(ids({ ...all, topic: 'studio' }), ['b', 'a']);
  assert.deepEqual(ids({ ...all, found: ['d', 'a', 'gone'] }), ['d', 'a'], 'in the order the search found them');
  assert.equal(isGhost({ action: 'deleted', before: null, after: null } as never), true);
  assert.equal(isGhost({ action: 'expired', before: 'x', after: '' } as never), true);
  assert.equal(isGhost({ action: 'deleted', before: null, after: 'words' } as never), false);
  assert.equal(isGhost({ action: 'learned', before: null, after: null } as never), false);
  assert.match(testEraLine(null), /Counting/); assert.match(testEraLine({ count: 0, by: { testRun: 0, probe: 0, replayKeep: 0 } }), /nothing to remove/);
  assert.equal(testEraLine({ count: 3, by: { testRun: 1, probe: 2, replayKeep: 0 } }), '3 memories came from test runs, not from you (1 learned in a test run; 2 kept by the memory probe). Your own and imported memories are not touched.');
  assert.match(forgetLine({ noticed: 2, known: 1, episodes: 1 }), /2 noticed, 1 now counted as known, and 1 conversation summary\./);
});

proves({ ...C, id: 'v68811.s5.c.the_briefing_budget_is_measured_on_what_a_deep_brain_is_given', sourceRef: 'TaiBriefingCard briefingBudget' }, () => {
  assert.deepEqual([briefingBudget(null).chars, briefingBudget(null).share], [0, 0]);
  const card: BriefingCard = { schema: 'locai-tai-briefing/1', rev: '1', sections: { core: [{ key: 'memory:a', text: 'I mix in Logic Pro.', source: 'owner' }], topics: [], threads: [] } };
  const b = briefingBudget(card); assert.ok(b.chars > 0 && b.share > 0 && b.share <= 1);
  assert.equal(b.words, `About ${Math.round(b.chars / 4)} of ${BRIEFING_MAX_CHARS / 4} tokens, the same on every turn of a conversation`);
});

proves({ ...C, id: 'v68811.s5.c.no_line_points_at_a_page_that_is_gone', sourceRef: 'src/** (words the app shows or says); senses/desktopBridge.ts placeNow' }, () => {
  const gone = /Abilities › This Mac|Abilities › Controls|Brains & Hub|Settings › This Mac|TIA › This Mac|TAI › This Mac|Check-up › Health/;
  const found: string[] = [];
  const walk = (d: string) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name);
    if (e.isDirectory()) walk(p); else if (/\.(tsx?|mjs|jsx?)$/.test(e.name) && e.name !== 'Releases.tsx') {
      const code = readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(l => l.replace(/(^|[\s;,{}()])\/\/.*$/, '$1'));
      code.forEach((l, i) => { if (gone.test(l) && !l.includes('export const placeNow')) found.push(`${p}:${i + 1}: ${l.trim().slice(0, 120)}`); });
    } } };
  walk('src');
  assert.deepEqual(found, []);
  assert.equal(placeNow('Allow it in Abilities › This Mac, then ask again.'), 'Allow it in Abilities › Permissions & Sources, then ask again.', 'the Mac app\'s old name is said as today\'s');
});

proves({ ...C, id: 'v68811.s5.c.her_pages_keep_a_reading_width_and_the_page_is_system_and_remote', sourceRef: 'styles/98-v68811-tia-pages.css; hostBridge.ts, TaiTuningWorkspace.tsx' }, () => {
  const css = readFileSync('src/styles/98-v68811-tia-pages.css', 'utf8');
  // Measured at 2560 px in headless Chrome by v688-k2-capability-rows-layout.ts; here, that both kinds of page have the rule and the Desk Lab has not.
  assert.match(css, /\.tai-workspace:not\(\[data-tai-workspace="desk-lab"\]\) \{[^}]*max-width: \d+px/); assert.match(css, /\.ins-lens > \* \{[^}]*max-width: 1080px/);
  assert.match(readFileSync('src/index.css', 'utf8'), /98-v68811-tia-pages\.css/);
  for (const f of ['src/utils/tai/hostBridge.ts', 'src/components/TaiTuningWorkspace.tsx']) assert.match(readFileSync(f, 'utf8'), /System & Remote/, f);
});
finishEvidenceSuite('v6.8.8.11 s5 Gates C1 to C3: rooms, rules and words');
