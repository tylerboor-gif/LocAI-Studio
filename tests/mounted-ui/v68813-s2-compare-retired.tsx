// v6.8.8.13 session 2 Gate A: the Compare space is retired. Every way in opens the Roundtable, nothing of the Roundtable's
// (its ledger rows, its Account page) is lost, and the surface lists hold the five live surfaces. Real registries and the
// real Account page; no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
// First on purpose: the price registry and costs.ts import each other through the cost helpers; this order evaluates them safely.
import '../../src/utils/pricingRegistry';
import { CompareAccountPage, SEAT_PROVIDERS } from '../../src/pages/CompareAccount';
import { WorkLogCard } from '../../src/components/WorkLogPanel';
import { SPACES, SPACE_ORDER, spaceToOpen } from '../../src/spaces';
import { SPACE_NAV, INTENTS, routeForIntent, spacesForIntent } from '../../src/nav';
import { GLOBAL_DESTINATIONS, canonicalNavigation } from '../../src/globalNavigation';
import { navigationRequest } from '../../src/utils/tai/navIntent';
import { COMMANDS, parseCommand } from '../../src/utils/testLab/commands';
import { CHAT_SURFACES } from '../../src/utils/modelIntegration';
import { MODEL_CATALOG_SOURCES } from '../../src/utils/hubRoster';
import { promptInScope, scopeLabel } from '../../src/utils/promptScope';
import { getLedger, recordLedger, sumLedger, ledgerSurfaceName } from '../../src/utils/ledger';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

document.cookie = '';
globalThis.fetch = async () => { throw new Error('No provider or network calls for a retired space'); };

const C = { claim: 'v68813.s2.compare_retired', evidence: 'production-behavior' as const };
const RETIRED_PAGES = ['compare', 'compare-account', 'compare-projects'];
const OLD_PAGE = /^compare/;
const textOf = (n: TestRenderer.ReactTestInstance | string): string => (typeof n === 'string' ? n : n.children.map(textOf).join(''));

proves({ ...C, id: 'v68813.s2.no_way_in_lists_compare', sourceRef: 'spaces, nav, globalNavigation, navIntent, testLab commands' }, () => {
  assert.ok(!SPACE_ORDER.includes('compare'), 'no tab');
  assert.equal(SPACES.compare.retired, true);
  assert.equal(spaceToOpen('compare'), 'roundtable');
  assert.equal(spaceToOpen('forge'), 'forge', 'a retired space with no replacement still opens its own notice');
  assert.ok(!GLOBAL_DESTINATIONS.some(d => String(d.id) === 'compare' || /compare/i.test(`${d.label} ${d.title}`)), 'no top-bar destination');
  for (const [space, groups] of Object.entries(SPACE_NAV)) for (const g of groups) for (const item of g.items) assert.doesNotMatch(item.page, OLD_PAGE, `${space}: ${item.label}`);
  for (const { id } of INTENTS) {
    assert.ok(!spacesForIntent(id, Object.keys(SPACES) as never).includes('compare'), `${id}: Compare is not offered`);
    assert.equal(routeForIntent(id, 'compare'), null, id);
  }
  assert.deepEqual(routeForIntent('roundtable', 'roundtable'), { page: 'roundtable' });
  assert.ok(!COMMANDS.some(c => /compare/i.test(c.command)), 'no slash command');
  assert.equal(parseCommand('/compare', { projects: [], roundtables: [] }).status, 'invalid');
  assert.deepEqual(navigationRequest('switch to compare'), { kind: 'go', destination: 'roundtable', label: 'Roundtable' }, 'asking TIA for it by name opens what replaced it');
});

proves({ ...C, id: 'v68813.s2.saved_routes_canonicalize_to_roundtable', sourceRef: 'globalNavigation.canonicalNavigation' }, () => {
  const there = { page: 'roundtable', space: 'roundtable' };
  for (const page of RETIRED_PAGES) for (const space of ['compare', 'roundtable', 'xai']) assert.deepEqual(canonicalNavigation({ page, space }), there, `${page} in ${space}`);
  for (const page of ['chat', 'gallery']) assert.deepEqual(canonicalNavigation({ page, space: 'compare' }), there, `space compare on ${page}`);
  assert.deepEqual(canonicalNavigation({ page: 'chat', space: 'xai' }), { page: 'chat', space: 'xai' }, 'live routes are untouched');
});

proves({ ...C, id: 'v68813.s2.five_active_surfaces', sourceRef: 'modelIntegration.CHAT_SURFACES, hubRoster.MODEL_CATALOG_SOURCES' }, () => {
  assert.deepEqual([...CHAT_SURFACES], ['interact', 'projects', 'roundtable', 'hub', 'squad']);
  for (const s of MODEL_CATALOG_SOURCES) assert.ok(!(s.surfaces as string[]).includes('compare'), `${s.id} lists no retired surface`);
});

proves({ ...C, id: 'v68813.s2.what_compare_left_behind_stays_readable', sourceRef: 'promptScope, ledger, CompareAccount.SEAT_PROVIDERS' }, () => {
  assert.equal(promptInScope('compare-chat', 'roundtable', 'space'), true, 'a prompt saved in Compare is found from the Roundtable');
  assert.equal(scopeLabel('compare-chat'), 'Compare (retired) · Side by side');
  assert.equal(scopeLabel('compare-projects'), 'Roundtable', 'pictures made at the Roundtable keep their old stored name');
  recordLedger({ space: 'compare', provider: 'anthropic', usd: 0.25 });
  assert.equal(getLedger().at(-1)!.space, 'compare', 'the Roundtable charge is stored as before');
  assert.equal(sumLedger(r => r.space === 'compare'), 0.25, 'so its totals keep adding up');
  assert.equal(ledgerSurfaceName('compare'), 'roundtable');
  assert.equal(ledgerSurfaceName('hub'), 'hub');
  for (const p of ['xai', 'openai', 'gemini', 'kimi', 'anthropic', 'deepseek', 'zai', 'alibaba']) assert.ok(SEAT_PROVIDERS.includes(p), `the Roundtable work log covers ${p}`);
});

// The App root's own proofs (saved routes restore to the Roundtable with its stored sessions, no Compare on Home or the top
// bar, the Account page opens) are in app-root.tsx, the one file the runner can compile App for.
await provesAsync({ ...C, id: 'v68813.s2.roundtable_account_page_names_no_retired_space', evidence: 'production-mount', sourceRef: 'pages/CompareAccount, the Roundtable Account page' }, async () => {
  let root!: TestRenderer.ReactTestRenderer;
  await act(async () => { root = TestRenderer.create(<CompareAccountPage xai={0.5} gpt={0} gemini={0} kimi={0} claude={0} xaiLife={0.5} gptLife={0} geminiLife={0} kimiLife={0} claudeLife={0} />); });
  const text = textOf(root.root);
  assert.match(text, /spend/i, 'the page renders its ledger');
  assert.doesNotMatch(text, /\bCompare\b/i);
  const logged = root.root.findByType(WorkLogCard).props.provider as string[];
  for (const p of ['deepseek', 'zai', 'alibaba']) assert.ok(logged.includes(p), `its work log lists ${p} seats too`);
  await act(async () => { root.unmount(); });
});

finishEvidenceSuite('v6.8.8.13 s2: the Compare space is retired into the Roundtable · $0');
