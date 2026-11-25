// v6.8.8.2 Gate C (C1): the c1-decide-cost probe's pure parts, and where it is listed. $0; no Mac, no model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { appCode, variants, costMetrics, charsOf, VARIANTS } from './probes/c1-decide-cost.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const app = await appCode(root);

test('variants gives five schemas; no-about drops about_ty; desk-noscan has no scan choice or scan description', () => {
  const v = variants(app);
  assert.deepEqual(Object.keys(v).sort(), [...VARIANTS].sort()); assert.equal(Object.keys(v).length, 5);
  const names = (s) => s.fields.map(f => f.name);
  assert.ok(names(v.today).includes('about_ty')); assert.ok(!names(v['no-about']).includes('about_ty'));
  const deskOf = (s) => s.fields.find(f => f.name === app.DESK_LOOK_FIELD.name);
  assert.ok(deskOf(v['desk-scan']).choices.includes('scan'));
  const noscan = deskOf(v['desk-noscan']);
  assert.ok(noscan, 'the desk field is there'); assert.ok(!noscan.choices.includes('scan'));
  assert.ok(!/scan:/.test(noscan.description), 'its description no longer describes scan');
  assert.ok(charsOf(app.ROUTER_INSTRUCTIONS, v.today) > charsOf(app.ROUTER_INSTRUCTIONS, v['no-about']));
});

test('costMetrics computes medians, p90 and the cost differences from synthetic rows', () => {
  const rows = [];
  const add = (variant, list) => list.forEach(ms => rows.push({ variant, ok: true, ms }));
  add('today', [1000, 1200, 1100]); add('no-about', [900, 1000, 950]); add('short-about', [1000, 1050, 1020]);
  add('desk-scan', [1300, 1400, 1350]); add('desk-noscan', [1200, 1250, 1220]);
  rows.push({ variant: 'today', ok: false, ms: NaN });
  const chars = Object.fromEntries(VARIANTS.map((x, i) => [x, 100 + i]));
  const m = costMetrics(rows, chars);
  assert.equal(m.todayMedianMs, 1100); assert.equal(m.noAboutMedianMs, 950); assert.equal(m.deskScanMedianMs, 1350); assert.equal(m.deskNoscanMedianMs, 1220);
  assert.equal(m.todayOk, 3); assert.equal(m.todayAsked, 4);
  assert.equal(m.aboutTyCostMs, 150); assert.equal(m.scanChoiceCostMs, 130); assert.equal(m.deskFieldCostMs, 250); assert.equal(m.shortAboutSavesMs, 80);
  assert.equal(m.todayChars, 100);
  assert.equal(costMetrics([], chars).aboutTyCostMs, undefined, 'no rows: no differences');
});

test('the c1-decide stage ends with c1-decide-cost, which is a darwin module probe', () => {
  const list = JSON.parse(readFileSync(new URL('./probe-list.json', import.meta.url), 'utf8'));
  assert.equal(list.stages['c1-decide'].at(-1), 'c1-decide-cost');
  assert.equal(list.probes['c1-decide-cost'].module, 'scripts/probe/probes/c1-decide-cost.mjs');
  assert.equal(list.probes['c1-decide-cost'].platform, 'darwin');
});
