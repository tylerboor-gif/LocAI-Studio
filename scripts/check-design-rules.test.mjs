// v6.8.6.4 Gate 5 — fixtures for the design lint (scripts/check-design-rules.mjs). node --test scripts/check-design-rules.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECKBOX, SELECT, inlineCards, cardClasses, check, shrink, scan, tiaFolds } from './check-design-rules.mjs';

const none = { checkbox: {}, select: {}, inlineCard: {}, tiaFolds: {}, cardClasses: [] };

test('finds raw checkboxes, native selects and inline cards', () => {
  assert.equal(('<input type="checkbox" /> <input type={\'checkbox\'}/>'.match(CHECKBOX) ?? []).length, 2);
  assert.equal(('<select value={v}><option/></select> <Select label="x" />'.match(SELECT) ?? []).length, 1, 'the shared <Select> is not a native select');
  assert.equal(inlineCards('<div style={{ borderRadius: 12, boxShadow: "0 1px 2px #000" }} /> <div style={{ borderRadius: 4 }} />'), 1);
  assert.deepEqual([...cardClasses('.a-card, .x > .card-head { } /* .old-card */ .row { }')].sort(), ['a-card', 'card-head']);
});

test('a new violation fails; a grandfathered one passes; the allowlist never grows', () => {
  const allowed = { checkbox: { 'src/old.tsx': 2 }, select: {}, inlineCard: {}, tiaFolds: {}, cardClasses: ['old-card'] };
  assert.deepEqual(check({ ...none, checkbox: { 'src/old.tsx': 2 }, cardClasses: ['old-card'] }, allowed).problems, []);
  assert.match(check({ ...none, checkbox: { 'src/old.tsx': 3 }, cardClasses: ['old-card'] }, allowed).problems[0], /src\/old\.tsx: 3 raw checkbox/);
  assert.match(check({ ...none, select: { 'src/new.tsx': 1 }, cardClasses: ['old-card'] }, allowed).problems[0], /native <select>/);
  assert.match(check({ ...none, cardClasses: ['old-card', 'shiny-card'] }, allowed).problems[0], /new ad-hoc card style \.shiny-card/);
  const shrunk = shrink({ ...none, checkbox: { 'src/old.tsx': 1, 'src/new.tsx': 5 }, cardClasses: [] }, allowed);
  assert.deepEqual(shrunk.checkbox, { 'src/old.tsx': 1 }, 'shrinks to today, never adds a file or raises a count');
  assert.deepEqual(shrunk.cardClasses, []);
});

test('the converted reference pages have no violations', () => {
  const s = scan();
  for (const f of ['src/components/NativeCapabilitiesLab.tsx', 'src/components/TaiRemoteAccessPanel.tsx', 'src/components/TaiTuningWorkspace.tsx',
    'src/components/TaiVoiceDelivery.tsx', 'src/components/TaiVoiceEngines.tsx', 'src/components/TaiWorkspaceFrame.tsx', 'src/components/LookSourcesSettings.tsx']) {
    assert.equal((s.checkbox[f] ?? 0) + (s.select[f] ?? 0) + (s.inlineCard[f] ?? 0), 0, f);
  }
});

// v6.8.8.3 Gate C — TIA's pages are held to zero, with no allowlist. The lint walks the real src/ (its `root` argument does not
// change how paths are matched), so each probe file is written there for the length of one check and removed again.
import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, tiaViolations, isTiaFile } from './check-design-rules.mjs';
const withProbes = (files, run) => {
  const written = [];
  try { for (const [f, src] of Object.entries(files)) { const p = join(ROOT, f); assert.equal(existsSync(p), false, `${f} must not exist`); mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, src); written.push(p); } return run(); }
  finally { for (const p of written) rmSync(p, { force: true }); }
};
const mine = (found, names) => found.filter(l => names.some(n => l.startsWith(n)));

test('on TIA\'s pages a checkbox, a native select, an inline card and an unknown card class each fail', () => {
  const files = {
    'src/components/TaiLintProbeA.tsx': 'export const A = () => <label><input type="checkbox" /></label>;',
    'src/components/tai/LintProbeB.tsx': 'export const B = () => <select value="a"><option>a</option></select>;',
    'src/components/insights/LintProbeC.tsx': 'export const C = () => <div className="shiny-card">x</div>;',
    'src/components/desklab/LintProbeD.tsx': 'export const D = () => <div style={{ borderRadius: 8, boxShadow: "0 1px 2px #000" }} />;',
  };
  const found = withProbes(files, () => mine(tiaViolations(), Object.keys(files)));
  assert.equal(found.length, 4, found.join('\n'));
  assert.ok(found.some(l => /^src\/components\/TaiLintProbeA\.tsx: 1 raw checkbox on TIA's pages/.test(l)));
  assert.ok(found.some(l => /^src\/components\/tai\/LintProbeB\.tsx: 1 native <select> on TIA's pages/.test(l)));
  assert.ok(found.some(l => /^src\/components\/insights\/LintProbeC\.tsx: opaque card class \.shiny-card on TIA's pages/.test(l)));
  assert.ok(found.some(l => /^src\/components\/desklab\/LintProbeD\.tsx: 1 inline card style on TIA's pages/.test(l)));
  assert.equal(existsSync(join(ROOT, 'src/components/TaiLintProbeA.tsx')), false, 'the probes are gone');
});

test('clean TIA files pass; the shared blocks, the existing glass cards, comments and other pages are not this rule\'s business', () => {
  const files = {
    'src/components/TaiLintProbeClean.tsx': 'export const A = () => <div className="ttune-card ui-surface-card"><Toggle label="x" /><Select label="y" /></div>;',
    'src/components/TaiLintProbeNote.tsx': '// <input type="checkbox" />\nexport const N = () => <p />; /* <select> */',
    'src/components/LintProbeElsewhere.tsx': 'export const G = () => <input type="checkbox" />;',   // not TIA\'s: the allowlist\'s concern
  };
  assert.deepEqual(withProbes(files, () => mine(tiaViolations(), Object.keys(files))), []);
  assert.equal(isTiaFile('src/components/TaiClean.tsx'), true); assert.equal(isTiaFile('src/components/Gallery.tsx'), false);
  assert.equal(isTiaFile('src/components/ui/index.tsx'), false, 'the shared blocks are outside it');
  assert.equal(isTiaFile('src/pages/TiaCheckup.tsx'), true); assert.equal(isTiaFile('src/pages/Gallery.tsx'), false);
});

test('TIA\'s real pages hold at zero today', () => { assert.deepEqual(tiaViolations(), []); });

// v6.8.8.3 corrective G2 — caret folds on TIA's pages: a new <Disclosure> or <details> fails (the count only shrinks); a fold
// titled "Diagnostics" (raw diagnostics behind an explicit Diagnostics view) is the one exception.
test('a new <Disclosure> in a TIA file fails; a "Diagnostics" one does not; the count only shrinks', () => {
  assert.equal(tiaFolds('export const A = () => <Disclosure title="More about this">x</Disclosure>;'), 1);
  assert.equal(tiaFolds('export const A = () => <details><summary>More</summary>x</details>;'), 1);
  assert.equal(tiaFolds('export const A = () => <Disclosure title="Diagnostics">x</Disclosure>;'), 0, 'a Diagnostics fold is exempt');
  assert.equal(tiaFolds('export const A = () => <details><summary>Diagnostics</summary>x</details>;'), 0);
  assert.equal(tiaFolds('<Disclosure title="Diagnostics">a</Disclosure><Disclosure title="Other">b</Disclosure>'), 1, 'only the Diagnostics one is exempt');
  const allowed = { ...none, tiaFolds: { 'src/components/TaiOld.tsx': 2 } };
  assert.deepEqual(check({ ...none, tiaFolds: { 'src/components/TaiOld.tsx': 2 } }, allowed).problems, []);
  assert.match(check({ ...none, tiaFolds: { 'src/components/TaiOld.tsx': 3 } }, allowed).problems[0], /TaiOld\.tsx: 3 caret fold on TIA's pages/);
  assert.match(check({ ...none, tiaFolds: { 'src/components/TaiNew.tsx': 1 } }, allowed).problems[0], /TaiNew\.tsx: 1 caret fold on TIA's pages/, 'a TIA file not on the list may have none');
  assert.deepEqual(shrink({ ...none, tiaFolds: { 'src/components/TaiOld.tsx': 1, 'src/components/TaiNew.tsx': 4 } }, allowed).tiaFolds, { 'src/components/TaiOld.tsx': 1 }, 'shrinks to today, never adds a file or raises a count');
});
test('through scan(): a probe TIA file with a Disclosure is counted, one with only a Diagnostics fold is not, and a non-TIA file is not this rule\'s business', () => {
  const files = {
    'src/components/TaiLintFoldA.tsx': 'export const A = () => <Disclosure title="More">x</Disclosure>;',
    'src/components/TaiLintFoldB.tsx': 'export const B = () => <Disclosure title="Diagnostics">x</Disclosure>;',
    'src/components/LintFoldElsewhere.tsx': 'export const C = () => <Disclosure title="More">x</Disclosure>;',
  };
  const s = withProbes(files, () => scan());
  assert.equal(s.tiaFolds['src/components/TaiLintFoldA.tsx'], 1);
  assert.equal(s.tiaFolds['src/components/TaiLintFoldB.tsx'], undefined);
  assert.equal(s.tiaFolds['src/components/LintFoldElsewhere.tsx'], undefined);
  assert.ok(withProbes(files, () => check(scan(), JSON.parse(readFileSync(new URL('./design-rules-allowlist.json', import.meta.url), 'utf8'))).problems.some(p => p.startsWith('src/components/TaiLintFoldA.tsx: 1 caret fold'))), 'the new fold fails the lint');
});
