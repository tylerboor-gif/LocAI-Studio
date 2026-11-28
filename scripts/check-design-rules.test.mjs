// v6.8.6.4 Gate 5 — fixtures for the design lint (scripts/check-design-rules.mjs). node --test scripts/check-design-rules.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECKBOX, SELECT, inlineCards, cardClasses, check, shrink, scan } from './check-design-rules.mjs';

const none = { checkbox: {}, select: {}, inlineCard: {}, cardClasses: [] };

test('finds raw checkboxes, native selects and inline cards', () => {
  assert.equal(('<input type="checkbox" /> <input type={\'checkbox\'}/>'.match(CHECKBOX) ?? []).length, 2);
  assert.equal(('<select value={v}><option/></select> <Select label="x" />'.match(SELECT) ?? []).length, 1, 'the shared <Select> is not a native select');
  assert.equal(inlineCards('<div style={{ borderRadius: 12, boxShadow: "0 1px 2px #000" }} /> <div style={{ borderRadius: 4 }} />'), 1);
  assert.deepEqual([...cardClasses('.a-card, .x > .card-head { } /* .old-card */ .row { }')].sort(), ['a-card', 'card-head']);
});

test('a new violation fails; a grandfathered one passes; the allowlist never grows', () => {
  const allowed = { checkbox: { 'src/old.tsx': 2 }, select: {}, inlineCard: {}, cardClasses: ['old-card'] };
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
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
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
