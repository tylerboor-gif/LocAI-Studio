// v6.8.8.12 session 2B (A2): Hub › Squad › Models & Roles in headless Chrome, light and dark, at 820, 1440 and 1720 px windows,
// inside the app's own main column beside a settings rail. Protects: nothing wider than the page or its tile; the party at the top,
// six seats in three columns or more from 1440 px; today's models in front with the older ones closed; one model's sheet in the
// rail; the four states of a skill looking different and readable; and (v6.8.8.12 s3, B1) a click on a seat, then on a model, with the
// "Equipping" banner staying in sight as the bench scrolls and nothing made wider by it. Real: the Squad page, every stylesheet, the model records.
// Stand-ins: made-up keys, no launcher (tests/support/squad-layout/). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

type Look = { color: string; line: string; border: string; contrast: number };
type Shot = { overflow: number; slotColumns: number; slotOverflow: string[]; front: number; legacyOpen: number; tileOverflow: string[]; benchColumns: number; partyTop: number; sheet: boolean; skill: Record<'proven' | 'documented' | 'unsupported' | 'unknown', Look>; ink: string; scheme: string; equip: { hit?: string; can: number; worn: number; words: string; bannerTop: number; had: string; now: string; wanted: string; fresh: boolean; overflow: number; slotOverflow: string[]; presetsHidden: boolean } };
type Result = { notRun?: string; failed?: string; errors?: string[] } & Record<string, unknown>;
const BROWSER = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const PAGE = { ...BROWSER, id: 'v68812.s2b.squad_layout.party_on_top_and_nothing_wider_than_the_page', sourceRef: 'styles/101-v68812-s2b.css .sq-slots / .sq-bench on HubAccountPage; headless Chrome, light and dark' };
const EQUIP = { ...BROWSER, id: 'v68812.s3.squad_layout.click_to_equip_from_the_bench', sourceRef: 'styles/101-v68812-s2b.css .sq-equip-banner / ::after of .sq-slot-model; headless Chrome' };
const SKILLS = { ...BROWSER, id: 'v68812.s2b.squad_layout.the_four_skill_states_differ_and_read', sourceRef: 'styles/101-v68812-s2b.css .sq-skill.is-*' };

/** What the browser opens; run.mjs beside it bundles and measures it. */
const OPENED = 'tests/support/squad-layout/entry.tsx';
assert.ok(existsSync(join(process.cwd(), OPENED)), `${OPENED} is the page this test measures`);
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/squad-layout/run.mjs')], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
const line = run.stdout.trim().split('\n').filter(l => l.startsWith('{')).at(-1);
let r: Result = {};
try { r = line ? JSON.parse(line) as Result : { failed: `no result: ${run.stderr.slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }

const WIDTHS = [820, 1440, 1720] as const;
const shot = (width: number, scheme: string) => { const s = r[`w${width}-${scheme}`] as Shot | undefined; assert.ok(s, `${width} ${scheme}: measured`); return s; };
if (r.notRun) { notRun(PAGE, `headless Chrome not available: ${r.notRun}`); notRun(SKILLS, `headless Chrome not available: ${r.notRun}`); notRun(EQUIP, `headless Chrome not available: ${r.notRun}`); }
else {
  proves(PAGE, () => {
    assert.equal(r.failed, undefined, r.failed);
    assert.deepEqual(r.errors, [], 'the page threw nothing');
    for (const width of WIDTHS) for (const scheme of ['light', 'dark']) {
      const s = shot(width, scheme), at = `${width} ${scheme}`;
      assert.equal(s.scheme, scheme, at);
      assert.ok(s.overflow <= 1, `${at}: wider than the page by ${s.overflow}`);
      assert.deepEqual(s.slotOverflow, [], `${at}: a seat wider than its card`);
      assert.deepEqual(s.tileOverflow, [], `${at}: a model wider than its tile`);
      assert.ok(s.partyTop >= 0 && s.partyTop < 160, `${at}: the party is at the top (${s.partyTop}px)`);
      if (width >= 1440) assert.ok(s.slotColumns >= 3, `${at}: ${s.slotColumns} columns of seats`);
      assert.ok(s.front > 10 && s.front < 30, `${at}: ${s.front} models in front`);
      assert.equal(s.legacyOpen, 0, `${at}: the older ones are closed`);
      assert.equal(s.sheet, true, `${at}: the sheet is in the rail`);
    }
    assert.notEqual(shot(1440, 'light').ink, shot(1440, 'dark').ink, 'dark is really dark');
  });
  proves(EQUIP, () => {
    assert.equal(r.failed, undefined, r.failed);
    for (const width of WIDTHS) for (const scheme of ['light', 'dark']) {
      const e = shot(width, scheme).equip, at = `${width} ${scheme}`;
      assert.equal(e.hit, 'implementer', `${at}: a click low on the card, not on its button's text, picks the seat`);
      assert.ok(e.can > 5, `${at}: ${e.can} models can be clicked`);
      assert.match(e.words, /^(Click to equip → Implementer)$/, at);
      if (width >= 1440) assert.ok(e.bannerTop >= 0 && e.bannerTop < 120, `${at}: the banner stays at the top while the bench scrolls (${e.bannerTop}px)`);
      const model = e.wanted.split('::')[1];
      assert.notEqual(e.now, e.had, `${at}: the seat changed`); assert.equal(e.now, model, `${at}: to the model clicked`);
      assert.equal(e.fresh, true, `${at}: the seat shows it`);
      assert.ok(e.overflow <= 1, `${at}: wider than the page by ${e.overflow}`);
      assert.deepEqual(e.slotOverflow, [], at);
      assert.equal(e.presetsHidden, true, `${at}: the bench stands right under the party`);
    }
  });
  proves(SKILLS, () => {
    assert.equal(r.failed, undefined, r.failed);
    for (const width of WIDTHS) for (const scheme of ['light', 'dark']) {
      const s = shot(width, scheme).skill, at = `${width} ${scheme}`;
      /* Green and amber are colours of their own; the two dim ones are told apart by the strike and the dashed outline. */
      assert.equal(new Set([s.proven.color, s.documented.color, s.unsupported.color]).size, 3, `${at}: colours`);
      assert.equal(new Set(Object.values(s).map(l => `${l.color}|${l.line}|${l.border}`)).size, 4, `${at}: four looks ${JSON.stringify(s)}`);
      assert.match(s.unsupported.line, /line-through/, at); assert.equal(s.unknown.border, 'dashed', at); assert.doesNotMatch(s.unknown.line, /line-through/, `${at}: not checked is not struck out`);
      for (const [state, l] of Object.entries(s)) assert.ok(l.contrast >= 3, `${at}: ${state} reads at ${l.contrast.toFixed(2)}:1`);
    }
  });
}
finishEvidenceSuite('v6.8.8.12 s2B A2 · Squad’s layout in headless Chrome · $0');
