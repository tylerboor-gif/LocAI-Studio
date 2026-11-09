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
