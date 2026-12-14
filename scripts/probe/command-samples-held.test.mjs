// v6.8.8.8 session 7, Gate V (V2) — the held-out command set stays held out. Its sentences are measured and never
// tuned on, so none of them (or a near copy, or a made-up name from its wants) may appear in anything a model reads
// or in the app's source. A failure names the held id, the rule, and the file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const held = JSON.parse(readFileSync(join(ROOT, 'scripts/probe/command-samples-held.json'), 'utf8'));
const first = JSON.parse(readFileSync(join(ROOT, 'scripts/probe/command-samples.json'), 'utf8'));

const norm = (s) => String(s).toLowerCase().replace(/[‘’‛]/g, "'").replace(/[“”‟]/g, '"')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const SRC_EXT = new Set(['.ts', '.tsx', '.js', '.json', '.md', '.css']);
const extOf = (n) => (n.lastIndexOf('.') < 0 ? '' : n.slice(n.lastIndexOf('.')));
function walk(dir, keep, out = []) {
  let names;
  try { names = readdirSync(dir); } catch { return out; }
  for (const n of names) {
    if (n === 'node_modules' || n === 'tests') continue;
    const p = join(dir, n);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, keep, out);
    else if (keep(n, p)) out.push(p);
  }
  return out;
}
const isTest = (n) => n.endsWith('.test.mjs');
const files = [
  ...walk(join(ROOT, 'src'), (n) => SRC_EXT.has(extOf(n)) && !isTest(n)),
  ...walk(join(ROOT, 'scripts/tai-native'), (n) => n.endsWith('.swift')),
  ...readdirSync(join(ROOT, 'scripts/tai-native')).filter((n) => n.endsWith('.mjs') && !isTest(n)).map((n) => join(ROOT, 'scripts/tai-native', n)),
  ...readdirSync(join(ROOT, 'scripts/probe/probes')).filter((n) => n.endsWith('.mjs') && !isTest(n)).map((n) => join(ROOT, 'scripts/probe/probes', n)),
].filter((p) => !p.endsWith('command-samples-held.json') && !p.endsWith('command-samples.json'));

const scanned = files.map((p) => ({ rel: relative(ROOT, p), n: norm(readFileSync(p, 'utf8')) }));

const heldSentences = [
  ...held.commands.map((x) => ({ id: x.id, text: x.text })),
  ...held.stays.map((x) => ({ id: x.id, text: x.text })),
  ...held.pairs.map((x) => ({ id: x.id, text: x.text })),
];

const listed = new Set([...held.apps, ...held.browsers, ...held.shortcuts].map(norm));
const names = [];
const addName = (id, kind, v) => { if (v && !listed.has(norm(v)) && norm(v)) names.push({ id, kind, name: norm(v) }); };
const fromWant = (id, w) => {
  if (w.kind === 'play') addName(id, 'play what', w.what);
  if (w.kind === 'browser' && w.action === 'open') addName(id, 'browser open target', w.target);
  if (w.kind === 'timer') addName(id, 'timer label', w.label);
};
for (const c of held.commands) fromWant(c.id, c.want);
for (const p of held.pairs) for (const w of p.want) fromWant(p.id, w);

test('held set shape: 60 commands, 39 stays, 12 pairs, unique ids, same lists as the first set, no sentence shared with it', () => {
  assert.equal(held.commands.length, 60);
  assert.equal(held.stays.length, 39);
  assert.equal(held.pairs.length, 12);
  const ids = heldSentences.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, 'held ids are not unique');
  for (const k of ['shortcuts', 'browsers', 'apps']) assert.deepEqual(held[k], first[k], `held ${k} list differs from the first set's`);
  const firstTexts = new Set([...first.commands, ...first.stays, ...first.pairs].map((x) => norm(x.text)));
  for (const s of heldSentences) assert.ok(!firstTexts.has(norm(s.text)), `${s.id}: its text equals a first-set sentence`);
  assert.ok(scanned.length > 100, `only ${scanned.length} files scanned; the walk is broken`);
});

test('no held sentence appears in the app source, the native scripts or the probe (whole, or as a 6-word run)', () => {
  const hits = [];
  for (const s of heldSentences) {
    const t = norm(s.text);
    const words = t.split(' ');
    const runs = [];
    if (words.length >= 6) for (let i = 0; i + 6 <= words.length; i++) runs.push(words.slice(i, i + 6).join(' '));
    for (const f of scanned) {
      if (f.n.includes(t)) hits.push(`${s.id}: whole sentence found in ${f.rel}`);
      else if (runs.some((r) => f.n.includes(r))) hits.push(`${s.id}: a 6-word run found in ${f.rel}`);
    }
  }
  assert.equal(hits.length, 0, `held-out text leaked:\n${hits.join('\n')}`);
});

test('no made-up name from the held wants appears in the app source, the native scripts or the probe', () => {
  const hits = [];
  for (const m of names) {
    const needle = ` ${m.name} `;
    for (const f of scanned) if ((` ${f.n} `).includes(needle)) hits.push(`${m.id}: ${m.kind} name found in ${f.rel}`);
  }
  assert.equal(hits.length, 0, `held-out name leaked:\n${hits.join('\n')}`);
});
