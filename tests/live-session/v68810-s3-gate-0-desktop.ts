// v6.8.8.10 session 3, Gate 0 (0.1): desktop_context names the plain questions it answers, and the tools' rule says so while it is offered.
// Cause (Ty's 12-20 tai-mxwh9j88): four turns asking which file he had selected, what he copied, which page he had open, with
// desktop_context offered on each and no call made. Real turn/tools.ts (desktopContextTool, toolRuleFor, offersDesktop, DESKTOP_RULE_LINE,
// TURN_TOOLS_RULE) and turn/liveRequest.ts liveSeatTools. Made-up tool lists; no model, no network, no clock. $0.
// Proves: each kind that is on names its question in the description and a kind that is off names none; no kind on, no tool;
// toolRuleFor is the old rule exactly (W0 === TURN_TOOLS_RULE) with no tools or none holding desktop_context, and ends with
// DESKTOP_RULE_LINE when the list holds it, for W0, W1 and W2; liveSeatTools's rule is consistent with its tools.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { desktopContextTool, toolRuleFor, offersDesktop, DESKTOP_RULE_LINE, RECALL_RULE_LINE, DESKTOP_CONTEXT_TOOL_NAME, TURN_TOOLS_RULE, type TurnTool } from '../../src/utils/tai/turn/tools';
import { liveSeatTools } from '../../src/utils/tai/turn/liveRequest';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const FINDER = /selected in Finder/, TAB = /Chrome or Safari/, COPIED = /what he copied|clipboard/;
const desc = (kinds: string[]) => (desktopContextTool(kinds)!.function as unknown as { description: string }).description;
const other = { type: 'function', function: { name: 'calculate', description: 'x', parameters: { type: 'object', properties: {} } } } as unknown as TurnTool;

proves({ ...C, id: 'v68810.s3.0_1.desktop_context_names_the_plain_question_of_each_kind_that_is_on_and_none_of_a_kind_that_is_off', sourceRef: 'turn/tools.ts desktopContextTool' }, () => {
  const all = desc(['finder', 'browser_tab', 'clipboard']);
  assert.match(all, FINDER); assert.match(all, TAB); assert.match(all, COPIED);
  assert.match(all, /Call this whenever he asks/);
  const f = desc(['finder']); assert.match(f, FINDER); assert.doesNotMatch(f, TAB); assert.doesNotMatch(f, COPIED); assert.doesNotMatch(f, /browser_tab/);
  const b = desc(['browser_tab']); assert.match(b, TAB); assert.doesNotMatch(b, FINDER); assert.doesNotMatch(b, COPIED);
  const c = desc(['clipboard']); assert.match(c, COPIED); assert.doesNotMatch(c, FINDER); assert.doesNotMatch(c, TAB);
  const fc = desc(['finder', 'clipboard']); assert.match(fc, FINDER); assert.match(fc, COPIED); assert.doesNotMatch(fc, TAB);
  assert.equal(desktopContextTool([]), null, 'no kind on: no tool'); assert.equal(desktopContextTool(['unknown']), null);
  assert.equal(desktopContextTool(['clipboard'])!.function.name, DESKTOP_CONTEXT_TOOL_NAME);
});

proves({ ...C, id: 'v68810.s3.0_1.offersDesktop_reads_a_list_for_desktop_context_only', sourceRef: 'turn/tools.ts offersDesktop' }, () => {
  assert.equal(offersDesktop(undefined), false); assert.equal(offersDesktop([]), false); assert.equal(offersDesktop([other]), false);
  assert.equal(offersDesktop([other, desktopContextTool(['finder'])]), true); assert.equal(offersDesktop([null, undefined] as never), false);
});

proves({ ...C, id: 'v68810.s3.0_1.the_rule_is_the_old_rule_exactly_without_desktop_context_and_ends_with_its_line_with_it', sourceRef: 'turn/tools.ts toolRuleFor, DESKTOP_RULE_LINE' }, () => {
  const withIt = [other, desktopContextTool(['finder', 'clipboard'])!];
  assert.equal(toolRuleFor('W0'), TURN_TOOLS_RULE); assert.equal(toolRuleFor('W0', undefined), TURN_TOOLS_RULE); assert.equal(toolRuleFor('W0', []), TURN_TOOLS_RULE); assert.equal(toolRuleFor('W0', [other]), TURN_TOOLS_RULE);
  for (const w of ['W0', 'W1', 'W2'] as const) {
    const base = toolRuleFor(w);
    assert.equal(toolRuleFor(w, [other]), base, `${w}: no desktop_context, the old rule`); assert.ok(!base.includes(DESKTOP_RULE_LINE));
    const rule = toolRuleFor(w, withIt); assert.equal(rule, `${base} ${DESKTOP_RULE_LINE}`, w); assert.ok(rule.endsWith(DESKTOP_RULE_LINE));
  }
  assert.match(DESKTOP_RULE_LINE, /desktop_context/);
  assert.ok(toolRuleFor('W1').startsWith(TURN_TOOLS_RULE) && toolRuleFor('W2').startsWith(TURN_TOOLS_RULE));
});

proves({ ...C, id: 'v68810.s3.0_1.liveSeatTools_rule_is_consistent_with_its_tools', sourceRef: 'turn/liveRequest.ts liveSeatTools' }, () => {
  for (const w of ['W0', 'W1', 'W2'] as const) {
    const s = liveSeatTools(false, w);
    assert.equal(s.rule, toolRuleFor(w, s.tools), w); assert.equal(offersDesktop(s.tools), false, 'no Desktop Bridge switch on: not offered');
    assert.equal(s.rule, `${toolRuleFor(w)} ${RECALL_RULE_LINE}`, 'and its rule is the old one, with the line of recall_past, which is always offered (rule 19, v6.8.8.11 s4)');
  }
});

finishEvidenceSuite('v68810-s3-gate-0-desktop');
