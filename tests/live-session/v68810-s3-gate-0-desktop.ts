// v6.8.8.10 session 3, Gate 0 (0.1): desktop_context names the plain questions it answers, and says so while it is offered.
// Cause (Ty's 12-20 tai-mxwh9j88): four turns asking which file he had selected, what he copied, which page he had open, with
// desktop_context offered on each and no call made. Real turn/tools.ts (spineTools, spineRule, offersDesktop, SPINE_RULE) and
// turn/liveRequest.ts liveSeatTools. Made-up tool lists; no model, no network, no clock. $0.
// v6.9.1 s1 (rule 19): desktop_context is now an action of mac_hands, its questions and its "call it whenever" stand in that tool's
// own text, and the rule beside the tools is one short rule with no line per tool (the per-tool rule lines and wordings are gone).
// Proves: each kind that is on names its question in the description and a kind that is off names none; no kind on, no action;
// the rule is the same with and without it; liveSeatTools's rule is consistent with its tools.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spineTools, spineRule, SPINE_RULE, type TurnTool } from '../../src/utils/tai/turn/tools';
import { offeredActions } from '../../src/utils/tai/turn/spine';
import { liveSeatTools } from '../../src/utils/tai/turn/liveRequest';
import { proves, finishEvidenceSuite } from '../support/evidence';
import { offersOperation } from '../../src/utils/tai/turn/spine';
const offersDesktop = (tools?: readonly unknown[]) => offersOperation(tools, 'desktop_context');   // v6.9.1 s1: read from the list itself

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const FINDER = /selected in Finder/, TAB = /page he has open in his browser/, COPIED = /what he copied|clipboard/;
const mac = (kinds: string[]) => spineTools({ desktop: kinds }).find(t => t.function.name === 'mac_hands')!;
/** The desktop_context line of the Mac tool's text ('' when it has none). */
const desc = (kinds: string[]) => mac(kinds).function.description.split('\n').find(l => l.startsWith('desktop_context:')) ?? '';
const enumOf = (kinds: string[]) => (mac(kinds).function.parameters.properties as Record<string, { enum?: readonly string[] }>).desktop_kind?.enum;
const other = { type: 'function', function: { name: 'web', description: 'x', parameters: { type: 'object', properties: {} } } } as unknown as TurnTool;

proves({ ...C, id: 'v68810.s3.0_1.desktop_context_names_the_plain_question_of_each_kind_that_is_on_and_none_of_a_kind_that_is_off', sourceRef: 'turn/tools.ts spineTools (mac_hands)' }, () => {
  const all = desc(['finder', 'browser_tab', 'clipboard']);
  assert.match(all, FINDER); assert.match(all, TAB); assert.match(all, COPIED);
  assert.match(all, /Call it whenever he asks/);
  const f = desc(['finder']); assert.match(f, FINDER); assert.doesNotMatch(f, TAB); assert.doesNotMatch(f, COPIED); assert.deepEqual(enumOf(['finder']), ['finder']);
  const b = desc(['browser_tab']); assert.match(b, TAB); assert.doesNotMatch(b, FINDER); assert.doesNotMatch(b, COPIED); assert.deepEqual(enumOf(['browser_tab']), ['browser_tab']);
  const c = desc(['clipboard']); assert.match(c, COPIED); assert.doesNotMatch(c, FINDER); assert.doesNotMatch(c, TAB);
  const fc = desc(['finder', 'clipboard']); assert.match(fc, FINDER); assert.match(fc, COPIED); assert.doesNotMatch(fc, TAB);
  assert.equal(desc([]), '', 'no kind on: no line'); assert.equal(enumOf([]), undefined); assert.ok(!offeredActions([mac([])], 'mac_hands').includes('desktop_context'), 'no kind on: no action');
  assert.equal(desc(['unknown']), ''); assert.ok(offeredActions([mac(['clipboard'])], 'mac_hands').includes('desktop_context'));
});

proves({ ...C, id: 'v68810.s3.0_1.offersDesktop_reads_a_list_for_desktop_context_only', sourceRef: 'turn/tools.ts offersDesktop' }, () => {
  assert.equal(offersDesktop(undefined), false); assert.equal(offersDesktop([]), false); assert.equal(offersDesktop([other]), false);
  assert.equal(offersDesktop([other, mac(['finder'])]), true); assert.equal(offersDesktop([mac([])]), false); assert.equal(offersDesktop([null, undefined] as never), false);
});

proves({ ...C, id: 'v68810.s3.0_1.the_rule_is_the_old_rule_exactly_without_desktop_context_and_ends_with_its_line_with_it', sourceRef: 'turn/tools.ts spineRule, SPINE_RULE' }, () => {
  // v6.9.1 s1 (rule 19): there is one rule with no line per tool; what desktop_context is for stands in the tool, only while offered
  assert.equal(spineRule(), SPINE_RULE); assert.ok(!SPINE_RULE.includes('desktop_context'));
  assert.ok(desc(['finder', 'clipboard']).startsWith('desktop_context:')); assert.equal(desc([]), '');
});

proves({ ...C, id: 'v68810.s3.0_1.liveSeatTools_rule_is_consistent_with_its_tools', sourceRef: 'turn/liveRequest.ts liveSeatTools' }, () => {
  const s = liveSeatTools(false);
  assert.ok(s.rule.startsWith(SPINE_RULE), 'the one rule, then the Capability Card');
  assert.equal(offersDesktop(s.tools), false, 'no Desktop Bridge switch on: not offered'); assert.doesNotMatch(s.rule, /selection, tab, clipboard/);
  assert.ok(offeredActions(s.tools, 'memory').includes('recall_past'), 'recall_past is always offered (rule 19, v6.8.8.11 s4)'); assert.match(s.rule, /look up past talks/);
});

finishEvidenceSuite('v68810-s3-gate-0-desktop');
