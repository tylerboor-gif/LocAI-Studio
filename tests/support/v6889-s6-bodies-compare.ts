// v6.8.8.9 s6 (Gate E, rule 19): the request bodies of commit cbd2ad51 (tests/support/v6889-s3-bodies-cbd2ad51.json) against the ones built now.
// Kept apart from v6889-s3-bodies.ts, which imports only what existed at cbd2ad51 so it can be run beside an older src/.
// Byte for byte except the three tools whose declaration grew on purpose (add_event and add_reminder, and on_this_mac, gained the optional
// title, day and time): those are read from the tools module, not pinned. Returns the names of the tools that differ; a difference in any
// other tool, in the tool order, or in anything but `tools` throws.
// v6.8.8.9 s7 (Gate Q, rule 19): look_up's and wait's descriptions were reworded on purpose (look_up: anything that may have changed since she was
// trained; wait: not for a correction). Each differs from cbd2ad51 in its description alone, and its description now is the tools module's own.
// v6.9 s6 (rule 19): start_errand is the one errand tool: what it says of itself and of its one field changed; its name, its field and nothing else did not.
import { MAC_TOOLS, ON_THIS_MAC_TOOL, TURN_TOOLS, LOOK_UP_RULE } from '../../src/utils/tai/turn/tools';

type Body = Record<string, any>;
export function bodiesDifferOnlyInTheEditedTools(now: Record<string, Body[]>, then: Record<string, Body[]>): string[] {
  const edited = new Set(['add_event', 'add_reminder', 'on_this_mac']), reworded = new Set(['look_up', 'wait', 'start_errand']), differing = new Set<string>();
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
        const name = nameOf(t);
        if (reworded.has(name)) {
          const f = (x: any) => x.function ?? x, { description: dNow, ...restNow } = f(b[j]), { description: dThen, ...restThen } = f(t);
          if (name === 'start_errand') for (const p of [restNow, restThen]) p.parameters = JSON.parse(JSON.stringify(p.parameters, (key, v) => (key === 'description' ? undefined : v)));
          if (JSON.stringify(restNow) !== JSON.stringify(restThen)) throw new Error(`${k}[${i}]: ${name} differs in more than its description`);
          const mod = TURN_TOOLS.find(x => x.function.name === name)!.function.description;
          if (dNow === dThen) throw new Error(`${name}: unchanged`);
          if (!(name === 'look_up' ? String(dNow).startsWith(LOOK_UP_RULE) : dNow === mod)) throw new Error(`${k}[${i}]: ${name}'s description is not the tools module's`);
          differing.add(name); return;
        }
        if (!edited.has(name)) throw new Error(`${k}[${i}]: ${name} is not byte for byte what cbd2ad51 sent`);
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
