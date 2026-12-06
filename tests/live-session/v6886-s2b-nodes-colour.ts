// v6.8.8.6 session 2B Gate H2 (items 2 and 3): Mini TIA's open-items nodes are solid in Mini only (the stage's stay hollow), and the
// changes node is bright pink #ff4fa3 on both orbs (cyan #7fe3ff is her resting colour). Reads the stylesheet and the scene's exported colours; no
// pixels are claimed. Pure, $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { OPEN_COLOR } from '../../src/components/tai/taiScene';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['source-static'] as ['source-static'] };
const css = readFileSync('src/styles/78-ui-blocks.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');   // comments out, so a selector is only its own text
const rulesOf = (selector: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => m[1]!.trim().split(',').map(s => s.trim()).includes(selector)).map(m => m[2]!);
const hex = (c: readonly number[]) => '#' + c.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');

proves({ ...C, id: 'v6886.s2b.h2.mini_nodes_are_solid_and_the_stages_stay_hollow', sourceRef: 'src/styles/78-ui-blocks.css .tai-open-node-dot, .tai-open-node[data-anchor="mini"] .tai-open-node-dot' }, () => {
  const base = rulesOf('.tai-open-node-dot').join('\n'), mini = rulesOf('.tai-open-node[data-anchor="mini"] .tai-open-node-dot').join('\n');
  assert.ok(base, 'the base node rule is found'); assert.ok(mini, "Mini's node rule is found");
  assert.match(base, /background:\s*transparent/, "the stage's node stays hollow");
  assert.match(mini, /background:\s*rgb\(var\(--tai-node\)\)/, "Mini's node is filled with its own colour (opaque, no alpha)");
  assert.doesNotMatch(mini, /background:\s*transparent/);
  for (const sel of ['.tai-open-node[data-tai-open-node="changes"] .tai-open-node-dot', '.tai-open-node[data-anchor="stage"] .tai-open-node-dot']) assert.doesNotMatch(rulesOf(sel).join('\n'), /background:\s*rgb/, `${sel}: no other rule fills the stage's node`);
  assert.doesNotMatch(css, /\.tai-open-node(?![\w-])(?!\[data-anchor="mini"\])[^{}]*\.tai-open-node-dot[^{}]*\{[^{}]*background:\s*rgb\(var\(--tai-node\)\)/, "only Mini's selector fills a node");
});

proves({ ...C, id: 'v6886.s2b.h2.the_changes_node_is_bright_pink_on_both_orbs', sourceRef: 'taiScene.ts OPEN_COLOR; 78-ui-blocks.css [data-tai-open-node="changes"] --tai-node' }, () => {
  assert.equal(hex(OPEN_COLOR.changes), '#ff4fa3', 'the scene draws the changes neuron pink');
  assert.equal(hex(OPEN_COLOR.ideas), '#ffc76b', 'ideas keep the warm neuron');
  const node = rulesOf('.tai-open-node[data-tai-open-node="changes"]').join('\n');
  assert.match(node, /--tai-node:\s*255 79 163\s*;/, 'the node button, label and dot take the same pink (stage and Mini share this rule)');
  assert.equal(rulesOf('.tai-open-node').find(r => /--tai-node:/.test(r))?.match(/--tai-node:\s*([\d ]+);/)?.[1], '255 200 108', 'ideas stay warm');
  assert.notEqual(hex(OPEN_COLOR.changes), '#7fe3ff', "not her resting cyan");
});

proves({ ...C, id: 'v6886.s2b.h2.no_cyan_is_left_as_the_changes_colour_in_src', sourceRef: 'src/**/*.{ts,tsx,css} (7fe3ff, 127 227 255)' }, () => {
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(tsx?|css)$/.test(f)) files.push(p); } };
  walk('src');
  const left: string[] = [];
  for (const f of files) readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (!/7fe3ff|127[ ,]+227[ ,]+255|0x7f\s*\/\s*255/i.test(line)) return;
    if (/\bit was\b|\bwas #7fe3ff|\buntil\b|\bbefore\b/i.test(line)) return;   // a comment that says what it used to be
    left.push(`${f}:${i + 1}: ${line.trim().slice(0, 120)}`);
  });
  assert.deepEqual(left, [], 'no live use of the old cyan as the changes colour');
});

finishEvidenceSuite('v6.8.8.6 session 2B Gate H2 — Mini nodes solid (stage hollow), the changes node bright pink on both orbs, no cyan left (stylesheet and exported colours; no pixels claimed)');
