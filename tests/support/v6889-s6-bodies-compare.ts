// v6.8.8.9 s6 (Gate E, rule 19): the request bodies of commit cbd2ad51 (tests/support/v6889-s3-bodies-cbd2ad51.json) against the ones built now.
// v6.9.1 s1 (rule 19): every tool changed on purpose (one list, each tool with an action, turn/tools.ts spineTools) and so did the rule beside
// them (SPINE_RULE), so those two are read from the tools module, not pinned. Everything else is still byte for byte what cbd2ad51 sent:
// the system message, the history, the turn's note and his words, what was read, and which requests carry tools at all.
// Returns the names of the tools sent now that are not byte for byte one of cbd2ad51's; throws on any other difference, on a tool list that
// is not the module's own, and on a rule that is not where cbd2ad51's was.
import { spineTools, SPINE_RULE } from '../../src/utils/tai/turn/tools';

type Body = Record<string, any>;
/** How cbd2ad51's tool rule ended: its paragraph in the turn's message is the one that ends so. */
const OLD_RULE_END = 'For arithmetic, calculate; do not work it out yourself.';
const RULE = '<the tools\' rule>';
const withRuleMarked = (b: Body, isRule: (p: string) => boolean) => {
  let found = 0;
  const messages = (b.messages as Array<Record<string, any>>).map(m => ({ ...m, content: typeof m.content === 'string' ? m.content.split('\n\n').map(p => (isRule(p) ? (found++, RULE) : p)).join('\n\n') : m.content }));
  const { tools: _t, ...rest } = b;
  return { body: JSON.stringify({ ...rest, messages }), found };
};
export function bodiesDifferOnlyInTheEditedTools(now: Record<string, Body[]>, then: Record<string, Body[]>): string[] {
  const differing = new Set<string>(), list = JSON.stringify(spineTools({ screen: true }));
  const nameOf = (t: any) => String(t?.function?.name ?? t?.name);
  for (const k of Object.keys(then)) {
    if (now[k]!.length !== then[k]!.length) throw new Error(`${k}: ${now[k]!.length} requests now, ${then[k]!.length} then`);
    then[k]!.forEach((was, i) => {
      const is = now[k]![i]!;
      const a = withRuleMarked(was, p => p.endsWith(OLD_RULE_END)), b = withRuleMarked(is, p => p === SPINE_RULE);
      if (a.found !== b.found) throw new Error(`${k}[${i}]: the tools' rule is sent ${b.found} times now, ${a.found} then`);
      if (a.body !== b.body) throw new Error(`${k}[${i}]: the body but its tools and their rule is not byte for byte what cbd2ad51 sent`);
      const had = was.tools as any[] | undefined, has = is.tools as any[] | undefined;
      if (!had || !has) { if (!!had !== !!has) throw new Error(`${k}[${i}]: tools present now ${!!has}, then ${!!had}`); return; }
      if (JSON.stringify(has) !== list) throw new Error(`${k}[${i}]: the tools sent are not the one list of the tools module`);
      const old = new Set(had.map(t => JSON.stringify(t)));
      for (const t of has) if (!old.has(JSON.stringify(t))) differing.add(nameOf(t));
    });
  }
  return [...differing].sort();
}
