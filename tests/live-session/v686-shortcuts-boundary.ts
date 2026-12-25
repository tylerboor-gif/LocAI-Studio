// v6.8.6 §3 — Shortcuts and the cloud lanes are TAI-only. Hub workers, Roundtable members, build crews, the agent tool
// loop and any agent tool registry may not import the Shortcuts adapter (directly or through another module), and may
// not call nativeInvoke('senses', 'shortcuts', …) themselves. Source inspection of the import graph: a structural
// boundary, not a behavioural claim.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { proves, finishEvidenceSuite } from '../support/evidence';

const ROOT = 'src';
const files: string[] = [];
(function walk(d: string) { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(n)) files.push(p); } })(ROOT);
const text = new Map(files.map(f => [f, readFileSync(f, 'utf8')]));
const resolve = (from: string, spec: string): string | null => {
  if (!spec.startsWith('.')) return null;
  const base = normalize(join(dirname(from), spec));
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) if (text.has(c) || (existsSync(c) && statSync(c).isFile() && text.has(c))) return c;
  return null;
};
const imports = new Map<string, string[]>();
for (const [f, src] of text) {
  const out: string[] = [];
  for (const m of src.matchAll(/(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|import\s*['"]([^'"]+)['"]/g)) { const r = resolve(f, m[1] ?? m[2] ?? m[3]); if (r) out.push(r); }
  imports.set(f, out);
}
const reaches = (from: string, target: string): string[] | null => {
  const seen = new Set<string>([from]), q: Array<[string, string[]]> = [[from, [from]]];
  while (q.length) { const [f, path] = q.shift()!; for (const n of imports.get(f) ?? []) { if (n === target) return [...path, n]; if (!seen.has(n)) { seen.add(n); q.push([n, [...path, n]]); } } }
  return null;
};

const SHORTCUTS = join('src', 'utils', 'tai', 'senses', 'shortcuts.ts');
/** Agent surfaces: Hub (workers, build crews, mission control), Roundtable, the agent tool loop and tool registries. */
const AGENT = (f: string) => /(^|\/)(hub[^/]*|Hub[^/]*|roundtable[^/]*|Roundtable[^/]*|[^/]*BuildCrew[^/]*|toolBridge\.ts|tools?\.ts|toolRegistry[^/]*|agentTools?[^/]*)$/.test(f.replace(/\\/g, '/'))
  || /\/(hub|roundtable)\//i.test(f.replace(/\\/g, '/'));

proves({ claim: ['v686.tai_only_boundary'], id: 'v686.boundary.adapter_exists_and_agent_surfaces_exist', evidence: 'source-static', sourceRef: 'src import graph' }, () => {
  assert.ok(text.has(SHORTCUTS), 'the adapter is where this test looks');
  assert.ok(files.filter(AGENT).length >= 10, 'the agent surfaces are actually matched (guards against a vacuous pass)');
  assert.ok(files.some(f => f.endsWith('toolBridge.ts')));
});

proves({ claim: ['v686.tai_only_boundary'], id: 'v686.boundary.no_agent_surface_reaches_shortcuts', evidence: 'source-static', sourceRef: 'src import graph: every Hub/Roundtable/build-crew/tool-loop file, transitively' }, () => {
  const leaks = files.filter(AGENT).map(f => reaches(f, SHORTCUTS)).filter((p): p is string[] => !!p);
  assert.deepEqual(leaks.map(p => p.join(' → ')), []);
});

proves({ claim: ['v686.tai_only_boundary'], id: 'v686.boundary.no_direct_native_shortcuts_call_outside_the_adapter', evidence: 'source-static', sourceRef: "nativeInvoke('senses', 'shortcuts', …) call sites" }, () => {
  const callers = files.filter(f => f !== SHORTCUTS && /nativeInvoke\s*(<[^>]*>)?\s*\(\s*['"]senses['"]\s*,\s*['"]shortcuts['"]/.test(text.get(f)!));
  assert.deepEqual(callers, []);
});

proves({ claim: ['v686.tai_only_boundary'], id: 'v686.boundary.direct_importers_are_tai', evidence: 'source-static', sourceRef: 'direct importers of senses/shortcuts.ts' }, () => {
  const direct = files.filter(f => (imports.get(f) ?? []).includes(SHORTCUTS));
  const outside = direct.filter(f => !/^src\/(utils\/tai\/|components\/(tai\/|Tai[A-Za-z]*\.tsx$))/.test(f.replace(/\\/g, '/')));
  assert.deepEqual(outside, [], 'only TAI’s router/turn path and TAI surfaces import the Shortcuts adapter');
});

finishEvidenceSuite('v6.8.6 TAI-only Shortcuts boundary — source import graph');
