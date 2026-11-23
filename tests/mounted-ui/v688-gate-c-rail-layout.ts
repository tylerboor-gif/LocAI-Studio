// v6.8.8 Gate C — Apple Cloud's three choices sit on ONE line inside its card at the rail's width, in a real browser.
// Headless Chrome opens TAI's settings rail at 270 px with the app's own stylesheet (tests/support/rail-layout/entry.tsx,
// run by run.mjs), once in the light scheme and once in the dark. Then: the radiogroup is the shared Segmented in its
// `fill` form; its three pills (Off · When I ask · Automatic) share one top and one height, none is cut short, all are
// inside the group, the group and its help line are inside the card, the card is inside the rail; Wake phrases and time
// sits open under the Ambient listening card in the same width, with the shared Toggle and its two fields inside it; and
// the card's surface changes with the scheme. NOT RUN (never a pass) where there is no Chromium.
// Cause it guards: at U1's look the shared Segmented (.ui-segmented is flex-wrap) put the long labels on two lines in the
// ~270 px rail. $0, no camera, no network, no picture of anything.
import '../support/setup';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';
import { taiBrainAccent } from '../../src/utils/tai/brainAccent';

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
type Shot = { dark: boolean; rail: Box | null; card: Box | null; group: Box | null; help: Box | null; groupClass: string | null;
  radios: Array<{ text: string | null; box: Box | null; truncated: boolean; checked: string | null }>;
  ambient: Box | null; wake: Box | null; heyTy: Box | null; heyTyClass: string | null; fields: Array<Box | null>; cardBg: string | null; cardText: string | null;
  switches: Array<{ name: string; on: string | null; cls: string; w: number; h: number; bg: string | null }>;
  segments?: Array<{ name: string; border: string; bg: string; color: string }>; setup?: Box | null; setupRail?: Box | null; setupLines?: string[] };
type Result = { notRun?: string; failed?: string; errors?: string[]; light?: Shot; dark?: Shot };

const S = { claim: 'v688.gatec.apple_cloud_one_line', evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v688.gatec.apple_cloud_pills_on_one_line_in_the_card_at_270px_light_and_dark',
  sourceRef: 'TaiCloudLanes.AppleCloudSettings → CapabilityCard + ui Segmented fill (.ui-segmented.is-fill, 78-ui-blocks.css); TaiAlwaysOnPanel Wake phrases and time card; headless Chrome, rail 270 px' };
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/rail-layout/run.mjs')], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
const line = run.stdout.trim().split('\n').filter(l => l.startsWith('{')).at(-1);
let r: Result = {};
try { r = line ? JSON.parse(line) as Result : { failed: `no result: ${run.stderr.slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }

if (r.notRun) notRun(S, `headless Chrome not available: ${r.notRun}`);
else proves(S, () => {
  assert.equal(r.failed, undefined, r.failed);
  assert.deepEqual(r.errors, [], 'the page threw nothing');
  const inside = (outer: Box | null, inner: Box | null, what: string) => {
    assert.ok(outer && inner, `${what} is rendered`);
    assert.ok(inner.left >= outer.left - 0.5 && inner.right <= outer.right + 0.5 && inner.top >= outer.top - 0.5 && inner.bottom <= outer.bottom + 0.5, `${what}: ${JSON.stringify(inner)} inside ${JSON.stringify(outer)}`);
    assert.ok(inner.width > 0 && inner.height > 0, `${what} has a size`);
  };
  for (const scheme of ['light', 'dark'] as const) {
    const s = r[scheme]!;
    assert.ok(s, `${scheme}: measured`); assert.equal(s.dark, scheme === 'dark', `${scheme}: the browser is in the ${scheme} scheme`);
    assert.equal(s.rail!.width, 270, `${scheme}: the rail is 270 px`);
    assert.match(s.groupClass ?? '', /\bui-segmented\b/); assert.match(s.groupClass ?? '', /\bis-fill\b/, `${scheme}: the shared Segmented, fill form`);
    assert.deepEqual(s.radios.map(x => x.text), ['Off', 'When I ask', 'Automatic']);
    const tops = s.radios.map(x => Math.round(x.box!.top)), heights = s.radios.map(x => Math.round(x.box!.height));
    assert.ok(Math.max(...tops) - Math.min(...tops) <= 1, `${scheme}: one line (tops ${tops.join(', ')})`);
    assert.ok(Math.max(...heights) - Math.min(...heights) <= 1 && heights[0] < 40, `${scheme}: one line high (heights ${heights.join(', ')})`);
    assert.ok(s.group!.height < 44, `${scheme}: the group is one row (${s.group!.height}px)`);
    for (const x of s.radios) { assert.equal(x.truncated, false, `${scheme}: “${x.text}” is shown whole`); inside(s.group, x.box, `${scheme}: “${x.text}” / the group`); }
    assert.deepEqual(s.radios.map(x => x.checked), ['false', 'false', 'true'], `${scheme}: the defaults read as Automatic`);
    inside(s.card, s.group, `${scheme}: the choice / the card`);
    inside(s.card, s.help, `${scheme}: the help line / the card`);
    assert.ok(s.help!.top >= s.group!.bottom - 0.5, `${scheme}: the help line is under the choice`);
    inside(s.rail, s.card, `${scheme}: the card / the rail`);
    // Wake phrases and time: open, under the Ambient listening card, the same width, the shared Toggle and both fields inside.
    inside(s.rail, s.ambient, `${scheme}: the Ambient listening card / the rail`);
    inside(s.rail, s.wake, `${scheme}: Wake phrases and time / the rail`);
    assert.ok(s.wake!.top >= s.ambient!.bottom - 0.5, `${scheme}: Wake phrases and time is under the Ambient listening card`);
    assert.equal(Math.round(s.wake!.width), Math.round(s.ambient!.width), `${scheme}: the same width as the Ambient listening card`);
    assert.equal(Math.round(s.card!.width), Math.round(s.ambient!.width), `${scheme}: Apple Cloud's card is the Ambient listening card's width`);
    // v6.8.8 Gate T item 10 (Ty, 11-22): the Hey Ty switch is retired: it is not drawn in the card.
    assert.equal(s.heyTy, null, `${scheme}: no “Hey Ty” switch in Wake phrases and time`); assert.equal(s.heyTyClass, null);
    assert.equal(s.fields.length, 2, `${scheme}: two fields`); s.fields.forEach((f, i) => inside(s.wake, f, `${scheme}: field ${i + 1} / its card`));
  }
  assert.notEqual(r.light!.cardBg, r.dark!.cardBg, 'the card surface follows the scheme');
  assert.notEqual(r.light!.cardText, r.dark!.cardText, 'and so does its text');
});
// v6.8.8 D2 (Ty, 2026-11-20): one switch on TAI's panels. The Ambient listening and Calm motion switches (CapabilitySwitch)
// and the shared Toggle are one drawing and one size (40 x 24); on TAI's panels "on" is the selected card's accent (Qwen +
// Apple: #0e9384), not green; outside TAI's panels the shared Toggle keeps its green.
const D2 = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v688.d2.one_switch_on_tai_panels_one_size_in_the_selected_cards_colour',
  sourceRef: 'CapabilitySwitch → ui Toggle; App.tsx data-tai-brain → 70-v6852-tai-models.css --card-accent → 91-v688-d2.css; headless Chrome, light and dark' };
if (r.notRun) notRun(D2, `headless Chrome not available: ${r.notRun}`);
else proves(D2, () => {
  assert.equal(r.failed, undefined, r.failed);
  // the selected card's accent, as App.tsx puts it on the shell (data-tai-brain)
  assert.deepEqual(['qwen-apple', 'qwen-local', 'qwen-text', 'apple-intelligence', 'macgpt', 'xai-realtime', 'gemini-live-paid', 'text'].map(m => taiBrainAccent(m as never)), ['hybrid', 'qwen', 'qwen', 'apple', 'apple', 'xai', 'gemini', null]);
  for (const scheme of ['light', 'dark'] as const) {
    const sw = Object.fromEntries((r[scheme]?.switches ?? []).map(x => [x.name, x]));
    assert.deepEqual(Object.keys(sw).sort(), ['ambient-off', 'ambient-on', 'calm-on', 'elsewhere-on', 'toggle-on'], `${scheme}: every switch measured`);
    for (const x of Object.values(sw)) { assert.match(x.cls, /\bui-toggle\b/, `${scheme}: ${x.name} is the shared Toggle`); assert.deepEqual([x.w, x.h], [40, 24], `${scheme}: ${x.name} is 40 x 24`); }
    for (const n of ['ambient-on', 'calm-on', 'toggle-on']) assert.equal(sw[n]!.bg, 'rgb(14, 147, 132)', `${scheme}: ${n} on TAI's panels is Qwen + Apple's colour`);
    assert.notEqual(sw['ambient-off']!.bg, 'rgb(14, 147, 132)', `${scheme}: off is not the accent`);
    assert.notEqual(sw['elsewhere-on']!.bg, 'rgb(14, 147, 132)', `${scheme}: outside TAI's panels the shared Toggle keeps its own colour`);
  }
});
// v6.8.8 Gate A item 9: the working mode's selected choice in TIA's settings rail wears the rail's tint (the selected card's
// accent, as the switches above do), in light and dark; outside her panels the same control keeps its own colour. Cause it
// guards: the fill Segmented's selection read --accent, which in Test Lab is the Hub space's neutral accent. And "How TIA
// is set up" sits inside the rail at its width, with its four lines (style, working mode, Apple's profile, tools).
const A9 = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'>, id: 'v688.gatea.working_mode_wears_the_rail_tint_and_the_setup_card_fits',
  sourceRef: 'TaiWorkingMode → ui Segmented fill; 91-v688-d2.css (.tai-contextual-settings … .ui-segment.is-selected → --card-accent); TaiSetupCard → CapabilityCard; headless Chrome, light and dark' };
if (r.notRun) notRun(A9, `headless Chrome not available: ${r.notRun}`);
else proves(A9, () => {
  assert.equal(r.failed, undefined, r.failed);
  // A computed colour is rgb(0–255 …) or, from color-mix, color(srgb 0–1 …); the alpha is left out.
  const lum = (rgb: string) => { const unit = rgb.startsWith('color(') ? 1 : 255; const [R, G, B] = (rgb.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number).map(v => { const c = v / unit; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * R + 0.7152 * G + 0.0722 * B; };
  const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const scheme of ['light', 'dark'] as const) {
    const s = r[scheme]!, seg = Object.fromEntries((s.segments ?? []).map(x => [x.name, x]));
    assert.deepEqual(Object.keys(seg).sort(), ['elsewhere', 'rail'], `${scheme}: both working-mode controls measured`);
    assert.equal(seg.rail!.border, 'rgb(14, 147, 132)', `${scheme}: in the rail the chosen working mode's edge is Qwen + Apple's colour`);
    assert.notEqual(seg.elsewhere!.border, 'rgb(14, 147, 132)', `${scheme}: outside her panels it keeps its own colour`);
    assert.ok(contrast(seg.rail!.color, seg.rail!.bg) >= 7, `${scheme}: the chosen label reads on its tint (${contrast(seg.rail!.color, seg.rail!.bg).toFixed(1)}:1)`);
    assert.ok(s.setup && s.setupRail && s.setup.left >= s.setupRail.left - 0.5 && s.setup.right <= s.setupRail.right + 0.5, `${scheme}: How TIA is set up fits the rail`);
    assert.equal(s.setupLines?.length, 4, `${scheme}: four lines`);
    assert.match(s.setupLines![1]!, /Auto chose Inspection for the last reply/, `${scheme}: the working mode line reads the last turn`);
    assert.match(s.setupLines![2]!, /^Tool for the last turn/, `${scheme}: Apple's profile reads the last turn`);
  }
});
finishEvidenceSuite('v6.8.8 Gate C — Apple Cloud on one line in its card at the rail’s 270 px, light and dark (headless Chrome)');
