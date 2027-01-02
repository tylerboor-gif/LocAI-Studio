// v6.8.8.14 session 2 — Generate, Interact, the Gallery and the camera of TIA's iPhone app (src/pocket/) in a real headless Chromium, served at
// /remote/ by the real Remote access code and on the real TIA Link (../support/pocket-app/worlds.mjs does the driving; rig.mjs is the pretend Mac,
// window.mjs the pretend LocAI window). The composer's record is the real one, made here by composerContract(): what is expected of the screen is
// read from it, never typed in as a list of models. Proven: the composer grows from that record; a make, its Keep, its limits and a picture of his;
// a record that changed; LocAI's window closed; Interact, quick seats and the table's rim; the Gallery; showing her something; and how all of it
// looks at two sizes by night and day, also without WebGL2. Stand-ins: the window's makes, answers and Gallery, Chromium's fake camera, iOS's
// share sheet. Chromium is not Safari: nothing here says what an iPhone does. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { finishEvidenceSuite, notRun, proves } from '../support/evidence';
import { composerContract, composerHash, type ComposerContract, type ComposerMaker } from '../../src/utils/tai/link/composerContract';
import { controlsWith, quoteMake, fitValues } from '../../src/utils/tai/link/composerMath';

type Any = any;
const contract = await composerContract();
const makers = contract.generate.models.filter(m => m.controls);
const providersWithControls = [...new Set(makers.map(m => m.provider))].sort();
const of = (p: string) => makers.filter(m => m.provider === p);
const video = (m: ComposerMaker) => m.kinds.includes('video');
const takesPicture = (m: ComposerMaker) => (m.sources?.max ?? 0) > 0;
const chat = contract.interact.models, start = (p: string) => chat.find(m => m.provider === p && m.model === contract.interact.starts[p])!;
const pick = <T,>(x: T | undefined, what: string): T => { assert.ok(x !== undefined, `the contract has no ${what}`); return x; };

/* What to pick, chosen by what the contract says a model has. */
const image = pick(makers.find(m => !video(m) && m.quote && takesPicture(m) && m.controls!.some(c => c.id === 'count') && of(m.provider).some(v => video(v) && takesPicture(v) && !v.sources?.needs)), 'priced image model with a video sibling');
const imageCount = image.controls!.find(c => c.id === 'count') as { options: Array<{ value: number }> };
const holding = pick(makers.find(m => m.controls!.some(c => 'holds' in c && c.holds && Object.keys(c.holds[0]!.when).every(k => m.controls!.some(o => o.id === k)))), 'control whose options depend on another');
const held = holding.controls!.find(c => 'holds' in c && c.holds) as Any, [key, values] = Object.entries(held.holds[0].when as Record<string, unknown[]>)[0]!;
const noPrice = pick(makers.find(m => !video(m) && !m.quote && !m.sources?.needs), 'model without a price');
const priceOf = (m: ComposerMaker) => quoteMake({ controls: m.controls!, quote: m.quote ?? null }, fitValues({ controls: m.controls! }, {}, 0), 0);
const dear = pick(makers.find(m => video(m) && !m.sources?.needs && (priceOf(m) ?? 0) > 0.1), 'video that costs more than ten cents');
const chatA = pick(chat.map(m => start(m.provider)).find(m => m && m.effort.levels.length > 1 && contract.roundtable.seats.some(s => s.provider === m.provider)), 'chat model with effort levels');
const chatB = pick(chat.map(m => start(m.provider)).find(m => m && m.provider !== chatA.provider && m.effort.levels.includes(chatA.effort.levels.at(-1)!) && contract.roundtable.seats.some(s => s.provider === m.provider)), 'second chat model with the same level');
const effort = chatA.effort.levels.filter(l => l !== chatA.effort.start).at(-1)!;
const growOrder = [image.provider, ...providersWithControls.filter(p => p !== image.provider && of(p).length > 1)].slice(0, 3);
const grow = growOrder.map((p, i) => ({ provider: p, other: (i === 0 ? of(p).find(video) : of(p)[1])!.model }));
const plan = {
  grow, holds: { provider: holding.provider, model: holding.model, id: held.id, key, value: String(values[0]), not: String(held.options.find((o: Any) => !held.holds[0].options.includes(o.value) && o.value !== held.start).value) },
  image: { provider: image.provider, model: image.model, count: imageCount.options.at(-1)!.value }, dear: { provider: dear.provider, model: dear.model }, noPrice: { provider: noPrice.provider, model: noPrice.model, other: pick(of(noPrice.provider).find(m => m.model !== noPrice.model && !video(m) && !m.quote && !m.sources?.needs), 'second model without a price').model },
  chatA: { provider: chatA.provider, model: chatA.model, effort }, chatB: { provider: chatB.provider },
};
const remade = async (change: (c: Any) => void): Promise<ComposerContract> => { const c = JSON.parse(JSON.stringify(contract)) as Any; delete c.contract; change(c); return { ...c, contract: await composerHash(c) }; };
const renamed = await remade(c => { c.generate.models.find((m: Any) => m.provider === image.provider && m.model === image.model).controls.find((x: Any) => x.id === 'shape').label = 'Frame shape'; });
const retired = await remade(c => { c.interact.models = c.interact.models.filter((m: Any) => !(m.provider === chatA.provider && m.model === chatA.model)); delete c.interact.starts[chatA.provider]; });

const tmp = mkdtempSync(join(tmpdir(), 'locai-pocket-contract-')), given = join(tmp, 'contract.json');
writeFileSync(given, JSON.stringify({ contract, renamed, retired, plan }));
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/pocket-app/worlds.mjs'), given], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
rmSync(tmp, { recursive: true, force: true });
const line = String(run.stdout ?? '').trim().split('\n').pop();
let r: Any;
try { r = line ? JSON.parse(line) : { failed: `no result: ${String(run.stderr).slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }
if (process.env.POCKET_TIMES) console.error(String(run.stderr));

/** One case: what the drive saw under `keys`, which must have got there. */
function sees(name: string, keys: string[], sourceRef: string, check: (...seen: Any[]) => void) {
  const what = { claim: undefined as never, id: `v68814.s2.pocket_composer.${name}`, evidence: 'production-mount' as const, sourceRef };
  if (r.notRun) { notRun(what, `headless browser not available: ${r.notRun}`); return; }
  proves(what, () => {
    assert.equal(r.failed, undefined, r.failed);
    for (const k of keys) { assert.ok(r[k], `the drive never reached ${k}`); assert.equal(r[k].error, undefined, `${k}: ${r[k].error}`); }
    check(...keys.map(k => r[k]));
  });
}
const sorted = (l: string[]) => [...l].sort();
const label = (p: string, id: string) => contract.generate.models.find(m => m.provider === p && m.model === id)!;
const controlLabels = (m: ComposerMaker, sources = 0) => sorted(controlsWith({ controls: m.controls! }, sources).map(c => c.label));

/* ── Generate ── */
sees('generate_asks_who_first_and_the_drops_are_the_providers_that_have_controls', ['who'], 'pocket/composer.ts choosing; offer.ts makers', w => {
  assert.match(w.ask, /Who’s making it/); assert.deepEqual(sorted(w.drops), providersWithControls); assert.equal(w.lobes, 0, 'no control before he says who'); assert.equal(w.asked, 0);
});
sees('picking_one_grows_exactly_that_models_controls_and_changing_the_model_regrows_them', ['grows'], 'pocket/offer.ts makerControls; composer.ts buds', g => {
  assert.equal(g.seen.length, grow.length); assert.ok(grow.length >= 3);
  g.seen.forEach((s: Any, i: number) => {
    const first = of(grow[i]!.provider)[0]!, other = label(grow[i]!.provider, grow[i]!.other);
    assert.deepEqual(sorted(s.first.map((x: Any) => x[1])), controlLabels(first), `${first.label}`);
    assert.deepEqual(sorted(s.other.map((x: Any) => x[1])), controlLabels(other), `${other.label}`); assert.equal(s.seat, other.label);
  });
  assert.equal(g.seen[0].mode, 'Text → Video', 'one of them is a video model');
});
sees('a_control_whose_options_depend_on_another_follows_it', ['holds'], 'link/composerMath.ts optionsNow, fitValues; pocket/composer.ts control', h => {
  const all = held.options.map((o: Any) => String(o.value)), left = held.holds[0].options.map(String);
  assert.deepEqual(h.before, all); assert.deepEqual(h.after, left); assert.notDeepEqual(h.stood, h.moved, 'the value that no longer holds moved'); assert.ok(left.some((o: string) => h.moved.startsWith(o)), `${h.moved} is one of ${left}`);
});
sees('a_make_divides_the_stage_for_the_count_is_busy_with_stop_and_shows_the_pictures', ['make'], 'pocket/composer.ts stage, send, buds', m => {
  const n = plan.image.count; assert.ok(n > 1);
  assert.equal(m.planned, n, 'the frames divide before anything is sent'); assert.equal(m.busy.frames, n); assert.match(m.busy.stop, /Stop/); assert.equal(m.busy.spin, 1); assert.equal(m.busy.send, true); assert.equal(m.busy.images, 0);
  assert.equal(m.done.frames, n); assert.equal(m.done.pictures, n); assert.equal(m.done.stop, 0);
  assert.equal(m.done.sent.model, image.model); assert.equal(m.done.sent.values.count, n); assert.equal(m.done.sent.prompt, 'A small red boat on black water'); assert.equal(m.done.contract, contract.contract);
});
sees('kept_is_said_only_after_the_share_sheet_took_it', ['keep'], 'pocket/composer.ts keep, shareFile', k => {
  assert.equal(k.first.button, 'Keep'); assert.equal(k.pending.button, 'Getting it…', 'the sheet is open: not yet Kept'); assert.equal(k.aborted.button, 'Keep'); assert.equal(k.late.button, 'Save it now'); assert.notEqual(k.again.button, 'Kept'); assert.equal(k.kept.button, 'Kept'); assert.equal(k.kept.name, 'Kept on this iPhone');
  for (const s of ['first', 'pending', 'aborted', 'late', 'again', 'kept']) assert.equal(k[s].saved, false, `${s}: the word Saved`);
  assert.equal(k.files.length, 3); for (const f of k.files) { assert.equal(f.length, 1); assert.ok(f[0][1] > 50, 'the file has bytes'); assert.match(f[0][2], /^image\//); }
  assert.ok(k.opens >= 2, 'the original is asked of the Mac');
});
sees('a_make_he_stopped_is_said_as_stopped_and_not_as_not_sent', ['stopped'], 'pocket/composer.ts update, refuse, the why panel', s => {
  assert.ok(s.stoppedByWindow > 0, 'the window was told to stop'); assert.match(s.screen, /Stopped/); assert.ok(!/Not sent/i.test(s.screen), `it was sent and then stopped, but the screen says: ${s.panel.join(' | ')}`); assert.equal(s.text, 'A small red boat on black water');
});
sees('over_the_hard_stop_it_is_not_sent_and_the_window_is_asked_nothing', ['hardStop'], 'pocket/composer.ts send, refuse; link/composerMath.ts withinLimits', h => {
  assert.equal(h.at, '0.05'); assert.equal(h.over, true, 'the price is marked'); assert.equal(h.why.head, 'Not sent'); assert.ok(h.why.line.includes(`about $${priceOf(dear)!.toFixed(2)},`), `the contract’s price for it: ${h.why.line}`); assert.match(h.why.line, /over your Hard Stop of \$0\.0?5.*Nothing was sent/); assert.ok(h.why.buttons.includes('Change my Hard Stop'), JSON.stringify(h.why.buttons)); assert.equal(h.asked, 0); assert.equal(h.text, 'A slow tide at night');
});
sees('without_a_price_a_hard_stop_refuses_and_offers_to_allow_it', ['noPrice'], 'pocket/composer.ts refuse (no-price)', n => {
  assert.equal(n.why.head, 'Not sent'); assert.match(n.why.line, /no price/); assert.deepEqual(n.why.buttons, ['Allow it without a price']); assert.equal(n.refused, 0); assert.equal(n.sentByAllowing, 0, 'allowing sends nothing by itself'); assert.equal(n.thenSent, 1); assert.equal(n.unknownOk, true);
});
sees('over_the_days_limit_it_is_not_sent_and_the_window_is_asked_nothing', ['dayLimit'], 'pocket/composer.ts send; link/composerMath.ts withinLimits (day)', d => {
  assert.equal(d.why.head, 'Not sent'); assert.match(d.why.line, /left of its \$0\.0?5\d* for today/); assert.deepEqual(d.why.buttons, []); assert.equal(d.asked, 0);
});
sees('a_picture_of_his_arrives_as_jpeg_without_what_the_camera_wrote_and_can_be_made_to_move', ['image'], 'pocket/camera.ts readyFile, withoutNotes; composer.ts add, lift', x => {
  assert.deepEqual(x.plus.buttons, ['shoot', 'library']); assert.match(x.plus.note, /Where it was taken is left out/);
  assert.equal(x.first.mode, 'Image → Image'); assert.equal(x.first.sources, 1); assert.equal(x.first.type, 'data:image/jpeg;base64,'); assert.equal(x.first.jpeg, true); assert.ok(x.first.length > 1000); assert.equal(x.first.exif, false, 'no EXIF'); assert.equal(x.first.gps, false, 'no place');
  const clips = of(image.provider).filter(v => video(v) && takesPicture(v));
  assert.equal(x.moved.mode, 'Image → Video'); assert.ok(clips.some(v => v.label === x.moved.seat), `${x.moved.seat} films, of the same maker`); assert.equal(x.moved.atts, 1); assert.equal(x.moved.sentNothing, true);
  assert.equal(x.clip.provider, image.provider); assert.ok(clips.some(v => v.model === x.clip.model)); assert.deepEqual(x.clip.sources, [{ gallery: x.madeId }]);
});
sees('a_record_that_changed_regrows_the_controls_sends_nothing_and_keeps_his_words', ['stale'], 'pocket/composer.ts update; state.ts composer', s => {
  assert.ok(s.was.some((x: Any) => x[0] === 'shape' && x[1] !== 'Frame shape')); assert.ok(s.now.some((x: Any) => x[0] === 'shape' && x[1] === 'Frame shape')); assert.equal(s.asked, 0); assert.equal(s.text, 'Three paper cranes'); assert.equal(s.hash, renamed.contract, 'the next send names the new record');
});
const ASLEEP = /LocAI tab isn’t awake on your Mac/;
sees('with_locais_window_closed_each_world_says_so_and_send_never_spins', ['asleep'], 'pocket/worlds.tsx shut, Head; composer.ts send', a => {
  for (const w of ['generate', 'interact', 'gallery']) assert.match(a[w][0] ?? '', ASLEEP, w);
  assert.equal(a.pressed.spin, 0, 'nothing spins after five seconds'); assert.equal(a.pressed.asked, 0); assert.ok(a.pressed.text.length > 0, 'his words are still there');
  assert.deepEqual({ generate: a.after.generate, gallery: a.after.gallery }, { generate: 0, gallery: 0 }, 'the banner goes when the window is back'); assert.ok(a.after.tiles > 0);
});

/* ── Interact and the table ── */
sees('interact_offers_the_contracts_providers_with_roundtable_in_the_middle', ['interact'], 'pocket/composer.ts choosing; offer.ts askable', i => {
  assert.match(i.ask, /Who are we asking/);
  assert.deepEqual(sorted(i.drops.map((d: Any) => d.st.slice(2))), sorted([...new Set(chat.map(m => m.provider)), 'table']));
  const t = i.drops.find((d: Any) => d.st === 'p:table'); assert.equal(t.name, 'Roundtable'); assert.ok(Math.abs(t.x - i.width / 2) < 2, `at ${t.x}`); assert.ok(i.drops.some((d: Any) => d.y < t.y - 20) && i.drops.some((d: Any) => d.y > t.y + 20), 'drops above and below it');
});
sees('asking_shows_his_words_and_her_answer_with_its_label_and_cost_and_new_starts_afresh', ['interact'], 'pocket/composer.ts drawChat, send, anew; offer.ts chatControls', i => {
  assert.deepEqual(i.efforts, chatA.effort.levels); if (chatA.tools.length) assert.ok(i.buds.some((x: Any) => x[1] === 'Tools'), 'its tools');
  assert.deepEqual(i.me, ['Is a flat rate better for two weeks?']); assert.match(i.them.join(' '), /You asked: Is a flat rate better/); assert.deepEqual(i.meta, [`${chatA.label} · $0.012`]);
  assert.equal(i.sent.surface, 'interact'); assert.equal(i.sent.contract, contract.contract); assert.equal(i.sent.request.model, chatA.model); assert.equal(i.box, '', 'the box empties');
  assert.ok(!/flat rate/.test(i.fresh.join(' ')), 'the old words are gone'); assert.equal(i.second, null, 'a new conversation');
});
sees('quick_seats_come_after_use_can_be_pinned_and_never_offer_a_retired_model', ['quick'], 'pocket/offer.ts loadSeats, quickSeats, fitQuick; composer.ts pinned', q => {
  assert.equal(q.one.length, 1); assert.match(q.one[0], /Last time/); assert.ok(q.one[0].includes(chatA.label)); assert.equal(q.kept.log[0].model, chatA.model, 'kept on this phone');
  assert.equal(q.fromQuick.seat, chatA.label); assert.equal(q.fromQuick.asks, 2, 'a quick seat sends nothing');
  assert.equal(q.unpinned, 'Pin it'); assert.equal(q.pinned, 'Pinned');
  assert.equal(q.two.length, 2, JSON.stringify(q.two)); assert.ok(q.two[0].includes(chatB.label)); assert.match(q.two[1], /Pinned/); assert.ok(q.two[1].includes(chatA.label));
  assert.ok(!q.retired.join(' ').includes(chatA.label), `retired, still offered: ${q.retired}`); assert.ok(!q.offered.includes(chatA.model)); assert.ok(q.offered.length > 0);
  assert.ok(q.back.join(' ').includes(chatA.label)); assert.equal(q.wasPinned, 'Pinned'); assert.equal(q.after, null, 'unpinned');
});
const SEATS = contract.roundtable.seats.filter(s => s.models.length).map(s => s.provider);
sees('every_seat_is_in_the_ring_and_sit_down_seats_them', ['ring'], 'pocket/rim.ts ring, toggle, sit', g => {
  assert.deepEqual(sorted(g.first.seats), sorted(SEATS)); assert.deepEqual(g.first.pressed, [chatA.provider], 'who he had is already in'); assert.deepEqual(sorted(g.all.pressed), sorted(SEATS)); assert.match(g.sit, /Sit down/);
});
sees('shrunk_beads_carry_short_monograms_and_a_tick_only_where_he_set_something', ['rim'], 'pocket/rim.ts beads; offer.ts monogram, changed', m => {
  const seated = (l: Any[]) => l.filter(b => b.st !== 'room');
  assert.equal(seated(m.start).length, SEATS.length); assert.ok(seated(m.start).every((b: Any) => !b.tick), 'nothing is set yet');
  const small = seated(m.focused).filter((b: Any) => b.st !== chatA.provider); assert.equal(small.length, SEATS.length - 1);
  for (const b of small) { assert.equal(b.small, true, b.st); assert.match(b.mono ?? '', /^[A-Z]\d?$/, b.st); assert.ok(b.name.length > 4, 'and still says who by name'); }
  assert.ok(seated(m.before).every((b: Any) => !b.tick));
  assert.deepEqual(seated(m.after).filter((b: Any) => b.tick).map((b: Any) => b.st), [chatA.provider]);
});
sees('an_open_setting_stays_open_on_the_next_seat_and_copy_says_copied_and_goes', ['rim'], 'pocket/rim.ts focus, copy, every; offer.ts reach', m => {
  assert.equal(m.sticky.on, chatB.provider); assert.ok(m.sticky.open > 1, 'the same setting is open'); assert.match(m.offer, /^Copy to (all|\d+)$/); assert.match(m.offerName, /^Copy this setting to /);
  assert.equal(m.copied.words, 'Copied'); assert.equal(m.copied.button, 0); assert.match(m.copied.line.join(' '), /Now the same for /);
  assert.ok(m.ticked.filter((b: Any) => b.tick).length > 1, 'those it was copied to stand away too');
  assert.deepEqual(m.later, { button: 0, copied: 0 });
});
sees('the_receipt_has_a_line_per_seat_and_sends_nothing', ['receipt'], 'pocket/rim.ts panel (table)', x => {
  assert.deepEqual(sorted(x.rows.map((y: Any) => y.seat)), sorted(SEATS));
  for (const y of x.rows) { assert.ok(chat.concat(contract.roundtable.seats.flatMap(s => s.models)).some(m => m.provider === y.seat && m.label === y.model), `${y.seat}: ${y.model}`); assert.match(y.line, /effort/); assert.match(y.line, /tools?\b/); assert.match(y.price, /^(?:\$[\d.]+|under \$0\.01|no price)$/); }
  assert.match(x.head, /Before you send/); assert.equal(x.quiet, 0);
});
sees('sending_a_whole_table_shows_each_seats_answer', ['receipt'], 'pocket/composer.ts send, seatSay; rim.ts request', x => {
  const a = x.answer, seats = contract.roundtable.seats;
  assert.equal(a.sent.surface, 'roundtable'); assert.equal(a.sent.request.seats.length, SEATS.length); assert.deepEqual(sorted(a.says.map((y: Any) => y.seat)), sorted(SEATS));
  for (const y of a.says) { assert.equal(y.name, seats.find(s => s.provider === y.seat)!.label); assert.match(y.text, /Who is right/); assert.match(y.meta, /\$/); }
  assert.match(a.total, /\$/); assert.equal(a.box, ''); assert.deepEqual(a.panel, [], 'nothing is refused'); assert.ok(a.me.some((t: string) => /Who is right/.test(t)));
});

/* ── the Gallery ── */
sees('the_gallery_shows_days_newest_first', ['days'], 'pocket/gallery.ts place, dayName', d => { assert.ok(d.want.length >= 5); assert.deepEqual(d.headings, d.want); assert.equal(d.headings[0], 'Today'); });
sees('the_bead_on_the_spine_stretches_with_a_date_while_dragged_and_moves_the_wall', ['spine'], 'pocket/gallery.ts pull, bead', s => {
  assert.ok(s.rest.w < 30 && s.rest.words === '', JSON.stringify(s.rest)); assert.ok(s.drag.w > 100, `stretched to ${s.drag.w}`); assert.match(s.drag.words, /Today|Yesterday|[A-Z][a-z]{2} \d/); assert.ok(s.drag.top > s.rest.top + 100, 'the wall moved'); assert.ok(s.let_go.w < 30);
});
sees('randomize_gives_another_order_each_press_and_what_was_made_since_stands_first', ['random'], 'pocket/gallery.ts shuffled, inOrder', x => {
  for (let i = 1; i < x.orders.length; i++) assert.notDeepEqual(x.orders[i].slice(0, 8), x.orders[i - 1].slice(0, 8), `press ${i}`);
  assert.equal(x.after[0], 'pic-new');
});
sees('a_picture_opens_swipes_to_the_next_and_back_and_closes', ['open'], 'pocket/gallery.ts show, step, close', o => {
  assert.equal(o.one.id, o.id); assert.match(o.one.caption, /\S/); assert.deepEqual(o.one.redo, [`redo:${o.id}`]); const i = o.order.indexOf(o.id); assert.equal(o.next, o.order[i + 1]); assert.equal(o.prev, o.id); assert.deepEqual(o.closed, { open: null, buttons: 0 });
});
const redoModel = pick(contract.generate.models.find(m => m.model === 'grok-imagine-image-2.0'), 'model the pretend window redoes with');
const shapeFor = (ratio: number) => (ratio > 1.2 ? '16:9' : ratio < .9 ? '9:16' : '1:1');
sees('redo_from_the_open_picture_and_from_a_hold_fills_generate_and_sends_nothing', ['redo'], 'pocket/gallery.ts redo, hold; composer.ts landRedo', x => {
  assert.equal(x.held.held, x.second.id); assert.equal(x.held.open, false, 'a hold does not open it');
  for (const [from, of_, got] of [['open', x.first, x.open], ['hold', x.second, x.hold]] as const) {
    assert.equal(got.text, of_.prompt, from); assert.equal(got.seat, redoModel.label, from); assert.equal(got.shape, shapeFor(of_.ratio), from); assert.equal(got.picture, 1, `${from}: the picture is on the stage`); assert.equal(got.asked, 0, `${from}: nothing sent`);
  }
});
sees('ask_her_for_one_narrows_the_wall_to_what_she_found', ['askHer'], 'pocket/worlds.tsx Gallery find; gallery.ts find', f => {
  assert.equal(f.query, 'the lighthouse'); assert.match(f.line, /of them, boss/); assert.ok(f.want.length > 1); assert.ok(f.ids.length > 1); for (const id of f.ids) assert.ok(f.want.includes(id), id); assert.ok(f.all > f.ids.length || f.all >= 12);
});
sees('a_locked_gallery_holds_no_picture_until_the_right_pin', ['locked'], 'pocket/gallery.ts fine (locked), unlock; worlds.tsx', l => {
  assert.match(l.shut.words, /locked/); for (const s of ['shut', 'wrong']) assert.deepEqual({ tiles: l[s].tiles, images: l[s].images, data: l[s].data }, { tiles: 0, images: 0, data: false }, s);
  assert.match(l.wrong.words, /That is not the PIN/); assert.ok(l.right.tiles > 0); assert.ok(l.fetchedAgain > 0, 'the small ones were let go and are fetched again'); assert.equal(l.stillLocked, false);
});

/* ── showing her something ── */
sees('the_shutter_says_where_it_goes_sends_exactly_one_picture_and_stops_the_camera', ['show'], 'pocket/worlds.tsx Show; camera.ts openCamera', s => {
  assert.equal(s.before.goes, 'Goes to Qwen on your Mac'); assert.equal(s.before.disabled, false); assert.equal(s.before.uploads, 0); assert.equal(s.before.pictures, 0); assert.deepEqual(s.before.tracks, ['live']);
  assert.equal(s.after.uploads, 1); assert.equal(s.after.pictures, 1); assert.deepEqual(s.after.tracks, ['ended']); assert.match(s.after.words, /You are free in between/); assert.equal(s.after.shown, 'What you showed her');
  assert.equal(s.reopened.at(-1), 'live'); assert.ok(s.left.every((t: string) => t === 'ended'), `leaving stops it: ${s.left}`); assert.equal(s.uploads, 1);
});
sees('a_refused_camera_leaves_ioss_own_camera_button', ['camDenied'], 'pocket/worlds.tsx Show; camera.ts cameraWords', c => {
  assert.match(c.button, /iOS’s camera/); assert.equal(c.shutter, 0); assert.match(c.why, /has not let TIA use the camera/); assert.deepEqual(c.input, ['environment', 'image/*']); assert.equal(c.disabled, false); assert.equal(c.uploads, 1); assert.equal(c.pictures, 1); assert.equal(c.exif, false);
});
sees('when_nobody_can_see_or_there_is_no_line_the_shutter_is_off_and_says_why', ['cannotSee'], 'pocket/worlds.tsx Show goes, may', c => {
  assert.deepEqual(c.unready, { disabled: true, goes: 'Apple on-device cannot see pictures.' }); assert.equal(c.noLine.disabled, true); assert.match(c.noLine.goes, /Zero-egress is on at your Mac/); assert.equal(c.uploads, 0);
});

/* ── what a review found, and was put right ── */
const UNSAID = /Your Mac has not said whether it began/;
sees('a_make_nobody_answered_stands_as_under_way_is_sent_once_and_shows_its_pictures', ['unansweredMake'], 'pocket/link.ts begin; composer.ts send, unsure, settle', u => {
  assert.match(u.during.stop ?? '', UNSAID); assert.equal(u.during.send, true, 'Send is off'); assert.ok(!/Not sent/.test(u.during.screen), 'nothing says Not sent'); assert.deepEqual(u.during.panel, []); assert.equal(u.during.pictures, 0);
  assert.ok(u.after.pictures > 0, 'the pictures came'); assert.ok(!/Not sent/.test(u.after.screen)); assert.equal(u.after.stop, 0); assert.equal(u.asked, 1, 'one make, not two');
});
sees('an_ask_nobody_answered_keeps_his_question_and_the_answer_fills_in', ['unansweredAsk'], 'pocket/link.ts begin; composer.ts send, drawChat, settle', u => {
  assert.deepEqual(u.during.me, ['Are you still there?']); assert.match(u.during.screen, UNSAID); assert.ok(!/Not sent/.test(u.during.screen)); assert.deepEqual(u.during.panel, []);
  assert.deepEqual(u.after.me, ['Are you still there?']); assert.match(u.after.them.join(' '), /You asked: Are you still there\?/); assert.deepEqual(u.after.meta, [`${chatA.label} · $0.012`]); assert.equal(u.after.box, ''); assert.equal(u.asked, 1);
});
sees('stop_while_it_is_still_on_its_way_sends_nothing', ['stopOnTheWay'], 'pocket/composer.ts stop, send (halt); link.ts halt; scripts/remote/tia-link.mjs halted', x => {
  for (const at of ['asking', 'sending']) { assert.equal(x[at].head, 'Stopped', at); assert.match(x[at].line, /Nothing was sent\./, at); assert.equal(x[at].make, 0, `${at}: the window was asked to make`); assert.equal(x[at].pictures, 0, at); }
  assert.equal(x.sending.quote, 0, 'stopped before the picture had gone, it was not even priced');
});
sees('kept_belongs_to_one_picture_of_a_set', ['keepOne'], 'pocket/composer.ts keep, unkeep (keepOf)', k => {
  assert.equal(k.other.calls, 0, 'the share sheet did not open for the one he left'); assert.equal(k.other.button, 'Keep'); assert.deepEqual(k.names, [`${k.second}.png`]); assert.equal(k.kept, 'Kept');
});
sees('allow_it_without_a_price_is_for_that_send_only', ['allowOnce'], 'pocket/composer.ts send, case model (unknownOk)', a => {
  for (const at of ['first', 'next', 'otherModel']) { assert.equal(a[at].head, 'Not sent', at); assert.deepEqual(a[at].buttons, ['Allow it without a price'], at); assert.equal(a[at].asked, 0, at); }
});
sees('two_quick_taps_on_the_shutter_show_her_one_picture', ['twoTaps'], 'pocket/worlds.tsx Show once', x => { assert.deepEqual(x, { looks: 1, uploads: 1, turns: 1 }); });
sees('coming_back_before_the_camera_answered_leaves_one_camera_and_none_after', ['comeBack'], 'pocket/worlds.tsx Show open, quit; camera.ts openCamera stop', c => {
  assert.equal(c.asked, 2); assert.equal(c.opened, 2); assert.equal(c.live, 1, 'one camera is on'); assert.equal(c.picture, true, 'and it is the one on the screen'); assert.equal(c.shutter, true); assert.equal(c.left, 0, 'none after leaving');
});
sees('a_finished_set_stays_on_the_stage_and_an_old_answer_stays_readable', ['stays'], 'pocket/composer.ts settle; state.ts work (sixty)', x => {
  assert.ok(x.more > 60); assert.ok(x.first.made.length > 0);
  for (const at of ['fromGallery', 'afterAsks']) assert.deepEqual(x[at], { made: x.first.made, busy: false }, at);
  for (const at of ['oldest', 'again']) { assert.equal(x[at].me, 'Question one', at); assert.match(x[at].them, /You asked: Question one/, at); }
});

/* ── looks ── */
const SCREENS = ['who', 'seat', 'video-seat', 'panel', 'busy', 'made', 'why', 'plus', 'asleep', 'gallery-asleep', 'who-ask', 'answer', 'quick', 'two-quick', 'ring', 'beads', 'one-seat', 'copy', 'receipt', 'table-answered', 'wall', 'random', 'open', 'found', 'locked', 'show', 'show-answer', 'denied', 'cannot-see', 'flat-who', 'flat-seat'];
const AT = ['440x956 night', '440x956 day', '375x812 night', '375x812 day'];
const FAULTS: Array<[string, string, string]> = [['sideways', 'nothing_scrolls_sideways', 'wider than the screen'], ['outside', 'no_control_reaches_outside_the_window', 'outside the window'], ['overlaps', 'no_two_controls_overlap', 'one control on another'],
  ['unnamed', 'every_control_has_a_name', 'without a name'], ['small', 'every_enabled_control_is_40_points', 'under 40 CSS px'], ['faint', 'words_read_at_4_5_to_1', 'faint'], ['flatPills', 'every_pill_has_its_edge', 'a pill without its 1px edge']];
for (const [field, name, what] of FAULTS) sees(name, [], 'pocket/pocket.css; composer.ts; rim.ts; gallery.ts; worlds.tsx', () => {
  const bad = new Map<string, string[]>(); const missing: string[] = [];
  for (const screen of SCREENS) for (const at of AT) {
    const m = r.looks?.[`${screen} ${at}`]; if (!m) { missing.push(`${screen} ${at}`); continue; }
    assert.equal(m.sky, at.split(' ')[1], `${screen} ${at}: the sky`);
    for (const f of m[field]) bad.set(f, [...(bad.get(f) ?? []), `${screen} ${at}`]);
  }
  assert.equal(missing.length, 0, `not measured: ${missing.slice(0, 6).join(', ')}`);
  assert.ok(AT.every(a => r.looks[`beads ${a}`].controls > 5 && r.looks[`receipt ${a}`].texts > 10), 'there was something to measure');
  assert.equal(bad.size, 0, `${bad.size} ${what}: ${[...bad].slice(0, 8).map(([f, w]) => `${f} [${w[0]}${w.length > 1 ? ` +${w.length - 1}` : ''}]`).join(' | ')}`);
});
sees('without_webgl2_the_composer_is_drawn_flat_and_still_works', ['flat'], 'pocket/goo.ts flat; pocket.css [data-flat]', f => {
  for (const s of ['choose', 'seat']) { assert.equal(f[s].flat, true, s); assert.equal(f[s].canvas, 'none'); assert.ok(f[s].drawn.length > 3 && f[s].drawn.every(Boolean), `${s}: every shape draws itself, ${f[s].drawn}`); }
  assert.deepEqual(sorted(f.grown.map((x: Any) => x[1])), controlLabels(of(image.provider)[0]!)); assert.ok(f.made >= 1);
});
sees('no_page_error_and_nothing_the_pages_policy_refused', [], 'every pass of the drive; scripts/remote/pocket-assets.mjs policy', () => { assert.deepEqual(r.errors, []); assert.deepEqual(r.csp, []); });
/* The app is packed from its sources as the Mac serves it, so nothing here imports them. These are the files that were driven. */
const DRIVEN = ['src/pocket/camera.ts', 'src/pocket/composer.ts', 'src/pocket/dom.ts', 'src/pocket/gallery.ts', 'src/pocket/goo.ts', 'src/pocket/offer.ts', 'src/pocket/pocket.css', 'src/pocket/rim.ts', 'src/pocket/worlds.tsx'];
sees('the_worlds_that_were_driven_are_in_the_packed_app', [], 'scripts/remote/pocket-assets.mjs bundlePocket', () => { for (const f of DRIVEN) assert.ok(r.sources.includes(f), f); });

finishEvidenceSuite('v68814-s2-pocket-composer');
