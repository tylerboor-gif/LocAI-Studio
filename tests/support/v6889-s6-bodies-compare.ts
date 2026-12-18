// v6.8.8.9 s6 (Gate E, rule 19): the request bodies of commit cbd2ad51 (tests/support/v6889-s3-bodies-cbd2ad51.json) against the ones built now.
// Kept apart from v6889-s3-bodies.ts, which imports only what existed at cbd2ad51 so it can be run beside an older src/.
// Byte for byte except the three tools whose declaration grew on purpose (add_event and add_reminder, and on_this_mac, gained the optional
// title, day and time): those are read from the tools module, not pinned. Returns the names of the tools that differ; a difference in any
// other tool, in the tool order, or in anything but `tools` throws.
import { MAC_TOOLS, ON_THIS_MAC_TOOL } from '../../src/utils/tai/turn/tools';

type Body = Record<string, any>;
export function bodiesDifferOnlyInTheEditedTools(now: Record<string, Body[]>, then: Record<string, Body[]>): string[] {
  const edited = new Set(['add_event', 'add_reminder', 'on_this_mac']), differing = new Set<string>();
  const strip = (b: Body) => { const { tools: _t, ...rest } = b; return rest; };
  const nameOf = (t: any) => String(t?.function?.name ?? t?.name);
  for (const k of Object.keys(then)) {
    if (now[k]!.length !== then[k]!.length) throw new Error(`${k}: ${now[k]!.length} requests now, ${then[k]!.length} then`);
    then[k]!.forEach((was, i) => {
      const is = now[k]![i]!;
      if (JSON.stringify(strip(is)) !== JSON.stringify(strip(was))) throw new Error(`${k}[${i}]: the body but its tools is not byte for byte what cbd2ad51 sent`);
      const a = was.tools as any[] | undefined, b = is.tools as any[] | undefined;
      if (!a || !b) { if (!!a !== !!b) throw new Error(`${k}[${i}]: tools present now ${!!b}, then ${!!a}`); return; }
      if (a.length !== b.length || a.some((t, j) => nameOf(t) !== nameOf(b[j]))) throw new Error(`${k}[${i}]: the tool names or their order changed`);
      a.forEach((t, j) => {
        if (JSON.stringify(t) === JSON.stringify(b[j])) return;
        const name = nameOf(t); if (!edited.has(name)) throw new Error(`${k}[${i}]: ${name} is not byte for byte what cbd2ad51 sent`);
        differing.add(name);
        const keys = Object.keys((b[j].function ?? b[j]).parameters?.properties ?? {}), had = Object.keys((t.function ?? t).parameters?.properties ?? {});
        const tool = name === 'on_this_mac' ? ON_THIS_MAC_TOOL : MAC_TOOLS.find(x => x.function.name === name)!;
        const holds = Object.keys(tool.function.parameters.properties);
        if (!['title', 'day', 'time'].every(f => keys.includes(f) && holds.includes(f))) throw new Error(`${name}: title, day and time are not both in the body and in the tools module`);
        if (!had.every(f => keys.includes(f))) throw new Error(`${name}: a field of cbd2ad51 is gone`);
        if (!keys.every(f => holds.includes(f))) throw new Error(`${name}: the body names a field the tools module does not hold`);
      });
    });
  }
  return [...differing].sort();
}
