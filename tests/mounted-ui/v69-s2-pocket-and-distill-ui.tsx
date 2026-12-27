// v6.9 session 2 — what is new on TIA's iPhone app (src/pocket/) in a real headless Chromium, served at /remote/ by the real Remote access code and
// on the real TIA Link (../support/pocket-app/modes.mjs does the driving; rig.mjs is the pretend Mac, window.mjs the pretend LocAI window). The
// composer's record is the real one, made here by composerContract(): what is expected of the screen is read from it, never typed in as a list of
// models. Proven: who by pictures or video and from a photo; the button that says and changes what would be made; Add image; a Redo with what a thing
// was made from, a clip's and a retired one's; the Gallery's Add; and how these look at two sizes by night and day. Stand-ins: the window's makes and
// Gallery (its `gallery.redo` and `gallery.add` are not LocAI's own), Chromium's file inputs for iOS's. Chromium is not Safari. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { finishEvidenceSuite, notRun, proves } from '../support/evidence';
import { composerContract, type ComposerMaker } from '../../src/utils/tai/link/composerContract';
import { controlsWith } from '../../src/utils/tai/link/composerMath';
import { picture } from '../support/pocket-app/window.mjs';
import { hueOf } from '../../src/pocket/offer';
import { fmtUsd } from '../../src/utils/hubCost';

type Any = any;
const contract = await composerContract();
const makers = contract.generate.models.filter(m => m.controls);
const of = (p: string) => makers.filter(m => m.provider === p);
const isVideo = (m: ComposerMaker) => m.kinds.includes('video');
const max = (m: ComposerMaker) => m.sources?.max ?? 0;
const providers = (f: (m: ComposerMaker) => boolean) => [...new Set(makers.filter(f).map(m => m.provider))].sort();
const labelsOf = (p: string, f: (m: ComposerMaker) => boolean) => of(p).filter(f).map(m => m.label);
const pick = <T,>(x: T | undefined, what: string): T => { assert.ok(x !== undefined, `the contract has no ${what}`); return x; };
const names = { 'text-to-image': 'Text → Image', 'image-to-image': 'Image → Image', 'multi-image-edit': 'Multi-Image Edit', 'text-to-video': 'Text → Video', 'image-to-video': 'Image → Video' } as const;
const MODES = [['text-to-image', false, 0], ['image-to-image', false, 1], ['multi-image-edit', false, 2], ['text-to-video', true, 0], ['image-to-video', true, 1]] as const;
/** Who does a mode at this maker's: the model he is on if it can, else the maker's first that can. */
const doer = (p: string, on: string, video: boolean, n: number) => { const able = of(p).filter(m => isVideo(m) === video && (n ? max(m) >= n : !m.sources?.needs)); return able.find(m => m.model === on) ?? able[0] ?? null; };

/* What to pick, by what the contract says a model has. */
const pairOf = pick(providers(() => true).map(p => ({ p, image: of(p).find(m => !isVideo(m) && max(m) >= 2 && !m.sources?.needs), video: of(p).find(m => isVideo(m) && max(m) === 1 && !m.sources?.needs) })).filter(x => x.image && x.video).sort((a, b) => Number(b.p === 'xai') - Number(a.p === 'xai'))[0], 'maker with a two-picture image model and a one-picture video model');
const pair = { provider: pairOf.p, image: pairOf.image!.model, video: pairOf.video!.model };
const few = pick(makers.find(m => !isVideo(m) && max(m) >= 2 && max(m) <= 3), 'image model that takes two or three pictures');
const none = pick(makers.find(m => max(m) === 0 && !m.sources?.needs), 'model that takes no picture');
const noVideo = pick(providers(() => true).find(p => !of(p).some(isVideo)), 'maker without video');
const clipModel = pick(of('xai').find(isVideo), 'xai video model (the pretend window redoes a clip with it)');
const stillModel = pick(of('xai').find(m => m.model === 'grok-imagine-image-2.0'), 'the image model the pretend window redoes a picture with');
const plan = { table: {} as Any, pair, film: { provider: pair.provider }, photo: { provider: pair.provider }, few: { provider: few.provider, model: few.model, max: max(few) }, none: { provider: none.provider, model: none.model }, noVideo: { provider: noVideo }, clip: { seconds: 6 }, tall: { model: stillModel.model }, rows: [] as Any[], slider: {} as Any };
/* Every maker with controls, by provider: those that take two first (a Redo brings both), then one, then none (a model that takes fewer lets the rest go). */
plan.rows = providers(() => true).map(p => { const models = [...of(p)].sort((a, b) => Math.min(2, max(b)) - Math.min(2, max(a))), first = models[0]!, brings = Math.min(2, max(first)); return { provider: p, models: models.map(m => m.model), redo: first.model, brings, item: brings === 2 ? 'two' : 'one' }; });
const budsOf = (m: ComposerMaker, sources: number) => controlsWith({ controls: m.controls! }, sources).map(c => c.id);
const slider = [...makers].sort((a, b) => budsOf(b, 0).length - budsOf(a, 0).length)[0]!;
plan.slider = { provider: slider.provider, model: slider.model };
/* A maker with no price, whose video has none either; one that takes no picture beside one that does; and one whose row has choices out of sight. */
const unpriced = pick(makers.find(m => !isVideo(m) && !m.quote && max(m) >= 2 && !m.sources?.needs && of(m.provider).some(v => isVideo(v) && !v.quote && max(v) >= 1)), 'maker without a price for pictures or video');
const zeroOf = pick(makers.find(m => max(m) === 0 && of(m.provider).some(x => max(x) >= 1)), 'maker with a model that takes no picture beside one that does');
const tabbed = pick([...of('openai'), ...makers].find(m => !isVideo(m) && m.controls!.filter(c => c.kind === 'pick').length >= 2 && m.controls!.length >= 5), 'picture maker with five settings');
Object.assign(plan, { unpriced: { provider: unpriced.provider, model: unpriced.model }, zero: { provider: zeroOf.provider, none: zeroOf.model, taker: of(zeroOf.provider).find(x => max(x) >= 1)!.model }, tab: { provider: tabbed.provider, model: tabbed.model } });
/* Three who can sit, and how the room is set: nothing of it as it starts. */
const table = contract.roundtable, sitting = table.seats.filter(s => s.models.length).slice(0, 3);
const ways = table.presets.filter(p => !p.needs.producer && !p.needs.files).map(p => p.id);
plan.table = { seats: sitting.map(s => s.provider), preset: pick(ways.find(id => id !== table.startPreset), 'second way to behave'), rounds: Math.min(2, table.room.rounds.max), target: 2 };

const tmp = mkdtempSync(join(tmpdir(), 'locai-pocket-modes-contract-')), given = join(tmp, 'contract.json');
writeFileSync(given, JSON.stringify({ contract, plan, png: picture(1.7, 400, 300) }));
/* The phone's drive, then the Mac's: side by side they slow each other past the clock. */
const drive = (script: string, args: string[]) => new Promise<{ stdout: string; stderr: string }>(done => { execFile(process.execPath, [join(process.cwd(), script), ...args], { encoding: 'utf8', timeout: 150_000, maxBuffer: 1 << 24 }, (_e, stdout, stderr) => done({ stdout, stderr })); });
const run = await drive('tests/support/pocket-app/modes.mjs', [given]), desk = await drive('tests/support/distill-ui/run.mjs', []);
rmSync(tmp, { recursive: true, force: true });
const line = String(run.stdout ?? '').trim().split('\n').pop();
let r: Any;
try { r = line ? JSON.parse(line) : { failed: `no result: ${String(run.stderr).slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }
if (process.env.POCKET_TIMES) console.error(String(run.stderr));

/** One case: what the drive saw under `keys`, which must have got there. */
function sees(name: string, keys: string[], sourceRef: string, check: (...seen: Any[]) => void) {
  const what = { claim: undefined as never, id: `v69.s2.ui.${name}`, evidence: 'production-mount' as const, sourceRef };
  if (r.notRun) { notRun(what, `headless browser not available: ${r.notRun}`); return; }
  proves(what, () => {
    assert.equal(r.failed, undefined, r.failed);
    for (const k of keys) { assert.ok(r[k], `the drive never reached ${k}`); assert.equal(r[k].error, undefined, `${k}: ${r[k].error}`); }
    check(...keys.map(k => r[k]));
  });
}
/** The button, the header and (when told) the seat and the strip. */
const stands = (s: Any, mode: keyof typeof names, atts: number, seat?: string, what = '') => { assert.equal(s.mode, names[mode], `${what} the button`); assert.equal(s.caption, names[mode], `${what} the header`); assert.equal(s.atts, atts, `${what} pictures in the strip`); if (seat) assert.equal(s.seat, seat, `${what} the model`); };
const label = (p: string, id: string) => of(p).find(m => m.model === id)!.label;

/* ── who ── */
sees('video_leaves_only_video_makers_pictures_only_image_makers_and_a_second_press_brings_all_back', ['who'], 'pocket/composer.ts kindsBar, choosing; offer.ts makers', w => {
  const all = providers(() => true), video = providers(isVideo), image = providers(m => !isVideo(m));
  assert.ok(video.length < all.length, 'the filter has someone to leave out');
  assert.deepEqual(w.all, all); assert.deepEqual(w.video, video); assert.deepEqual(w.again, all); assert.deepEqual(w.pictures, image); assert.deepEqual(w.again2, all);
  assert.ok(labelsOf(pair.provider, isVideo).includes(w.seated.seat), `under Video a video model is seated: ${w.seated.seat}`); assert.equal(w.seated.mode, names['text-to-video']);
});
sees('from_a_photo_keeps_makers_that_take_one_and_lands_as_image_to_image_with_it', ['photo'], 'pocket/composer.ts add, sit', s => {
  assert.equal(s.opened, 1, 'the button opens the hidden input');
  assert.deepEqual(s.kept, providers(m => max(m) > 0)); assert.match(s.ask, /work on it/); assert.match(s.chip, /picture/i);
  const still = providers(m => !isVideo(m) && max(m) > 0); assert.ok(still.length < providers(m => !isVideo(m)).length, 'one image maker takes no picture');
  assert.deepEqual(s.pictures, still); assert.deepEqual(s.videos, providers(m => isVideo(m) && max(m) > 0));
  stands(s.seat, 'image-to-image', 1); assert.ok(labelsOf(plan.photo.provider, m => !isVideo(m) && max(m) > 0).includes(s.seat.seat), s.seat.seat); assert.equal(s.made, 0);
});
/* ── the mode button ── */
sees('the_button_and_the_header_say_what_it_would_make_for_each_model_and_count', ['modes'], 'pocket/composer.ts dress, layout; link/composerMath.ts makeMode', m => {
  const i = label(pair.provider, pair.image), v = label(pair.provider, pair.video);
  stands(m.image0, 'text-to-image', 0, i, 'image, none:'); stands(m.image1, 'image-to-image', 1, i, 'image, one:'); stands(m.image2, 'multi-image-edit', 2, i, 'image, two:');
  stands(m.video1, 'image-to-video', 1, v, 'video, one:'); stands(m.video0, 'text-to-video', 0, v, 'video, none:'); assert.equal(m.trimmed, true, 'it says the second picture was left out');
});
sees('the_menu_lists_all_five_and_each_row_does_what_it_says', ['menu'], 'pocket/composer.ts panel (mode), become; offer.ts doer', m => {
  assert.deepEqual(m.rows.map((x: Any) => x.mode), MODES.map(x => x[0]));
  for (const [i, [id, video, n]] of MODES.entries()) { const who = doer(pair.provider, pair.image, video, n); assert.ok(who, id); assert.equal(m.rows[i].name, names[id]); assert.ok(m.rows[i].line.endsWith(who.label), `${id} would use ${who.label}: ${m.rows[i].line}`); assert.equal(m.rows[i].on, id === 'text-to-image', `${id} pressed`); }
  const film = doer(pair.provider, pair.image, true, 0)!; stands(m.toFilm, 'text-to-video', 0, film.label, 'to video:');
  const still = doer(pair.provider, film.model, false, 1)!; assert.equal(m.bring.panel, 'Bring a picture in'); assert.equal(m.bring.seat, still.label); assert.deepEqual(m.bring.buttons, ['shoot', 'library']);
  stands(m.withOne, 'image-to-image', 1, still.label, 'with one:'); stands(m.emptied, 'text-to-image', 0, still.label, 'to text:'); assert.equal(m.emptied.told, true, 'it says the picture was taken out'); assert.equal(m.made, 0);
});
sees('a_mode_nobody_at_this_maker_does_asks_who', ['nobody'], 'pocket/composer.ts become, choose', n => {
  assert.match(n.row, /you pick who/); assert.deepEqual(n.drops, providers(isVideo)); assert.match(n.ask, /Text → Video/);
});
sees('add_image_is_there_only_while_the_model_takes_another', ['add'], 'pocket/composer.ts dress (.addp)', a => {
  assert.equal(a.seen.length, plan.few.max + 1);
  assert.deepEqual(a.seen, ['Add image', ...Array.from({ length: plan.few.max - 1 }, () => 'Add another picture'), null]); assert.equal(a.back, 'Add another picture'); assert.equal(a.none, null, `${none.label} takes none`); assert.equal(a.noneNow.seat, none.label);
});
/* ── Redo ── */
sees('redo_of_a_picture_made_from_two_brings_both_its_settings_and_both_ways_on', ['redo'], 'pocket/composer.ts landRedo, buds, lift; gallery.ts redo', d => {
  stands(d.first, 'multi-image-edit', 2, stillModel.label, 'landed:'); assert.equal(d.first.pictures, 1, 'the redone picture is on the stage'); assert.equal(d.first.shown.length, 2);
  assert.ok(d.first.buds.length > 0, 'its settings are buds'); assert.equal(d.first.move, 1, 'Make it move'); assert.equal(d.first.edit, 1, 'Change it'); assert.equal(d.first.text, 'two: a porch in the evening');
  assert.equal(d.changed.pictures, 1, 'a changed setting keeps the picture'); assert.equal(d.changed.move, 1); assert.equal(d.changed.edit, 1); assert.equal(d.changed.atts, 2);
  assert.ok(d.changed.buds.some((x: Any) => x[0] === 'shape' && x[2] === d.changed.shape), `the bud says ${d.changed.shape}`);
  stands(d.edit, 'image-to-image', 1, stillModel.label, 'Change it:'); assert.equal(d.edit.thumb, true, 'exactly the redone picture'); assert.equal(d.edit.text, 'two: a porch in the evening', 'the words that came with it stay');
  assert.equal(d.over.text, 'Make it night', 'and what he wrote over them');
  stands(d.move, 'image-to-video', 1, doer('xai', stillModel.model, true, 1)!.label, 'Make it move:'); assert.equal(d.move.thumb, true, 'exactly the redone picture');
  assert.equal(d.sent, 0); assert.equal(d.sentAfter, 0, 'nothing was sent by any of it');
});
sees('redo_of_a_clip_from_the_open_clip_and_by_press_and_hold_lands_in_a_video_model', ['clip'], 'pocket/gallery.ts show, hold, redo', c => {
  assert.doesNotMatch(c.caption, /pictures? (only|for now)|only .*pictures|works on pictures/i); assert.match(c.caption, /6 seconds/); assert.equal(c.big, false, 'held, not opened');
  for (const [how, s] of [['opened', c.opened], ['held', c.held]] as const) {
    stands(s, 'text-to-video', 0, clipModel.label, `${how}:`); assert.equal(s.text, 'clip: a porch in the evening'); assert.equal(s.pictures, 1);
    const seconds = s.buds.find((x: Any) => x[0] === 'duration'); assert.ok(seconds && /^6\b/.test(seconds[2]), `${how}: its seconds, ${JSON.stringify(s.buds)}`); assert.equal(s.move, 0, 'no Make it move on a clip');
  }
});
sees('redo_of_a_retired_one_asks_who_and_keeps_his_words_and_pictures', ['retired'], 'pocket/composer.ts landRedo (no maker), sit', g => {
  assert.match(g.who.ask, /pick who/i); assert.deepEqual(g.who.drops, providers(m => max(m) > 0)); assert.match(g.who.chip, /2 pictures/);
  stands(g.after, 'multi-image-edit', 2, undefined, 'after picking:'); assert.equal(g.after.text, 'gone: a porch in the evening'); assert.equal(g.sent, 0);
});
sees('sending_after_a_redo_names_the_sources_and_uploads_nothing', ['send'], 'pocket/composer.ts send (gallerySource)', s => {
  assert.equal(s.makes, 1); assert.deepEqual(s.sources, [{ gallerySource: { id: 'two', index: 0 } }, { gallerySource: { id: 'two', index: 1 } }]); assert.equal(s.uploads, 0); assert.equal(s.looks, 0);
});
sees('over_a_picture_just_made_Change_it_starts_with_no_words', ['send'], 'pocket/composer.ts lift (tweak)', s => { assert.ok(s.after, 'the words stood while it was made'); assert.equal(s.edited, ''); });
sees('going_from_several_pictures_to_video_says_the_others_were_left_out', ['redo'], 'pocket/composer.ts become', d => {
  stands(d.several, 'image-to-video', 1, doer('xai', stillModel.model, true, 1)!.label, 'to video:'); assert.equal(d.several.told, true);
});
sees('allow_it_without_a_price_holds_for_one_thing_and_is_asked_again_after_anything_that_changes_it', ['allow'], 'pocket/composer.ts lift, add, click (un, unknown)', x => {
  assert.ok(x.again.first, 'asked');
  for (const [after, seen] of Object.entries<Any>(x.again)) { assert.deepEqual(seen.buttons, ['Allow it without a price'], `asked again: ${after}`); assert.equal(seen.sent, 0, `nothing went: ${after}`); }
  assert.deepEqual(Object.keys(x.again), ['first', 'edit', 'move', 'removed', 'added']); assert.equal(x.sent, 1, 'the yes then given sends it'); assert.equal(x.unknownOk, true);
});
sees('while_picked_photos_are_read_Send_is_shut_and_all_of_them_go', ['reading', 'onItsWay'], 'pocket/composer.ts add, send, dress', (x, y) => {
  assert.deepEqual(x.none, { atts: 0, shut: true, add: 'Reading it…' }); assert.equal(x.one.atts, 1); assert.equal(x.one.shut, true, 'one is still being read'); assert.equal(x.both.atts, 2); assert.equal(x.both.shut, false); assert.equal(x.early, 0, 'Enter sent nothing');
  assert.deepEqual(y.sources, ['dataUri', 'dataUri'], 'both reached the Mac, with their bytes'); assert.equal(y.sent, 1);
});
sees('a_maker_picked_while_photos_are_read_gets_no_more_than_it_takes_and_he_is_told', ['fewer'], 'pocket/composer.ts add (max)', x => {
  assert.deepEqual(x.fewer, { atts: 1, told: true }); assert.deepEqual(x.none, { atts: 0, add: null });
});
sees('removing_a_picture_while_it_is_being_sent_does_nothing', ['onItsWay'], 'pocket/composer.ts click (un)', y => { assert.equal(y.waiting, 0, 'it was still on its way'); assert.equal(y.during, 2); assert.deepEqual(y.sources, ['dataUri', 'dataUri']); });

/* ── Gallery Add ── */
sees('a_large_camera_jpeg_arrives_small_enough_without_where_it_was_and_is_said_added_only_after_the_mac', ['gallery'], 'pocket/worlds.tsx AddPicture; camera.ts readyFile', g => {
  assert.equal(g.open.disabled, false); assert.equal(g.empty.pic, null); assert.ok(g.chosen.pic, 'it is shown'); assert.equal(g.chosen.note, 'The porch, last summer');
  assert.equal(g.waiting.askedMac, 1); assert.equal(g.waiting.added, 0); assert.doesNotMatch(g.waiting.said, /In your Gallery/, 'not before the Mac says so'); assert.match(g.waiting.said, /filing/);
  assert.equal(g.done.title, 'In your Gallery on your Mac'); assert.equal(g.count, 1);
  assert.deepEqual(g.jpg.size, [3072, 2304]); assert.deepEqual([g.jpg.width, g.jpg.height], g.jpg.size, 'what was announced is what came'); assert.equal(g.jpg.exif, false); assert.equal(g.jpg.gps, false);
  assert.match(g.jpg.dataUri, /^data:image\/jpeg;/); assert.equal(g.jpg.prompt, 'The porch, last summer'); assert.equal(g.first, g.jpg.id, 'the wall shows it first');
});
sees('a_png_stays_a_png', ['png'], 'pocket/camera.ts readyFile', g => { assert.match(g.dataUri, /^data:image\/png;/); assert.deepEqual(g.size, [400, 300]); assert.equal(g.exif, false); assert.equal(g.prompt, ''); });
sees('a_refusal_shows_the_macs_words_and_keeps_the_picture_and_the_note', ['refused'], 'pocket/worlds.tsx AddPicture stopped', s => {
  assert.equal(s.after.error, 'Your Mac’s disk is full. Nothing was added.'); assert.equal(s.after.pic, s.before.pic); assert.equal(s.after.note, 'Keep these words'); assert.equal(s.after.at, 'idle'); assert.equal(s.added, 0);
});
sees('add_is_shut_while_the_gallery_is_locked_or_the_tab_asleep_and_says_why', ['lockedOut'], 'pocket/worlds.tsx Gallery (data-add)', l => {
  assert.equal(l.locked.disabled, true); assert.match(l.locked.label, /locked/i); assert.equal(l.again.disabled, false); assert.equal(l.asleep.disabled, true); assert.match(l.asleep.label, /not awake/i); assert.equal(l.back.disabled, false);
});

/* ── the row of settings ── */
const SIZES = ['440x956', '375x812'];
sees('the_settings_of_every_model_stand_in_one_row_inside_the_composer', SIZES.map(s => `rows ${s}`), 'pocket/composer.ts line', (...seen) => {
  const bad: string[] = [];
  seen.forEach((r2, k) => {
    for (const when of ['none', 'two'] as const) {
      assert.equal(r2[when].length, makers.length, `${SIZES[k]} ${when}: every maker model was measured`);
      for (const x of r2[when]) {
        const m = of(x.provider).find(y => y.model === x.model)!, who = `${SIZES[k]} ${when === 'two' ? `after a Redo (${x.atts} pictures)` : 'no picture'} ${m.label}`;
        assert.deepEqual([...x.buds].sort(), budsOf(m, x.atts).sort(), `${who}: its controls`);
        if (when === 'none') assert.equal(x.atts, 0, who); else if (x.redone) assert.equal(x.atts, Math.min(2, max(m)), who);
        if (!x.seen && x.buds.length) bad.push(`${who}: none in view`);
        if (x.spread > 1.5) bad.push(`${who}: rows ${x.spread.toFixed(1)} px apart`);
        if (x.beyond.length) bad.push(`${who}: beyond ${x.beyond.join(', ')}`);
        if (x.tucked.length && !x.pager) bad.push(`${who}: tucked but does not slide`);
      }
    }
    assert.ok(r2.two.filter((x: Any) => x.atts === 2).length >= 10, `${SIZES[k]}: many were seen with two pictures`);
  });
  assert.equal(bad.length, 0, `${bad.length}: ${bad.slice(0, 8).join(' | ')}`);
});
sees('a_row_that_slides_follows_a_finger_to_its_end_and_does_not_leave_the_screen', ['slide'], 'pocket/composer.ts press, drag, lift1; swipe.ts free', s => {
  assert.ok(s.start.tucked.includes(s.last), `the last starts out of sight (${slider.label}, larger text ${s.large})`); assert.ok(s.drags.length > 0);
  for (const d of s.drags) { assert.equal(d.view, 'generate', 'the swipe back did not fire'); assert.equal(d.panels, 0, 'nothing was pressed'); }
  assert.ok(!s.end.tucked.includes(s.last), `the last is in view after ${s.drags.length} drags`); assert.ok(s.end.spread <= 1.5); assert.deepEqual(s.end.beyond, []);
  assert.equal(s.bare, 'now', 'the same movement on the bare stage goes back');
});
sees('the_end_of_a_drag_presses_nothing_and_the_next_press_does', ['slide'], 'pocket/composer.ts onClick (slid)', s => {
  assert.equal(s.mouse.view, 'generate'); assert.equal(s.mouse.panels, 0); assert.notDeepEqual(s.mouse.tucked, s.end.tucked, 'it did slide'); assert.equal(s.pressed, 1);
});
sees('a_tapped_droplet_and_a_focused_one_only_come_into_view', ['slide'], 'pocket/composer.ts reveal, onClick, onFocus', s => {
  assert.ok(s.tapped.drop?.st, `a droplet is on top where it is drawn: ${JSON.stringify(s.tapped.drop)}`); const id = s.tapped.drop.st.slice(4);
  assert.ok(s.tapped.was.includes(id)); assert.ok(!s.tapped.now.includes(id), `${id} came in`); assert.equal(s.tapped.panels, 0); assert.deepEqual(s.tapped.values, s.values, 'nothing was changed');
  assert.ok(s.focused.want, 'there was one to focus'); assert.ok(!s.focused.tucked.includes(s.focused.want), `${s.focused.want} came in`); assert.equal(s.focused.has, `ctl:${s.focused.want}`); assert.equal(s.focused.panels, 0);
});
sees('Tab_onto_a_setting_out_of_sight_brings_it_in_keeps_the_focus_and_Enter_opens_it', ['tab'], 'pocket/composer.ts onFocus', s => {
  assert.ok(s.tucked.length > 0 && s.got, `one out of sight was reached by Tab: ${s.got} of ${s.tucked}`); assert.equal(s.after.has, `ctl:${s.got}`, 'the focus stays on it'); assert.equal(s.after.tuck, false); assert.ok(!s.stillOut.includes(s.got), 'the row slid'); assert.equal(s.opened, s.got, 'Enter opens it');
});
sees('two_pictures_add_at_most_60_px_to_the_composer', ['tall'], 'pocket/composer.ts dress (.how .atts)', t => {
  for (const size of SIZES) { const a = t.none[size], b = t.two[size]; assert.equal(a.atts, 0); assert.equal(b.atts, 2); assert.ok(b.body - a.body <= 60, `${size}: ${a.body} to ${b.body}`); assert.ok(b.whole - a.whole <= 60, `${size}, with its row: ${a.whole} to ${b.whole}`); }
});

/* ── the whole table ── */
const rgb = (p: string) => `rgb(${hueOf(p).map(v => Math.round(v * 255)).join(', ')})`;
const seatName = (p: string) => sitting.find(s => s.provider === p)!.label;
const modelName = (p: string, id: string) => sitting.find(s => s.provider === p)!.models.find(m => m.model === id)!.label;
const tables = (thread: Any[]) => thread.filter(x => x.says);
/** Every turn of an answered table: round after round, each with its name, model, words and cost. */
const answered = (t: Any, request: Any, what: string) => {
  const order = Array.from({ length: request.rounds }, () => request.seats).flat();
  assert.deepEqual(t.says.map((s: Any) => s.seat), order.map((x: Any) => x.provider), what);
  t.says.forEach((s: Any, i: number) => { assert.equal(s.name, seatName(s.seat)); assert.equal(s.model, modelName(s.seat, order[i].model)); assert.ok(s.text.startsWith(`${seatName(s.seat)} on:`), s.text); assert.equal(s.meta, 'under $0.01', 'its cost'); assert.equal(s.now, false); assert.equal(s.dot, rgb(s.seat)); });
  assert.ok(t.total.endsWith(`$${(0.004 * order.length).toFixed(3)}`), `the total: ${t.total}`); assert.equal(t.writing, false);
};
sees('table_before_anything_the_thread_says_what_a_table_does', ['tableSit'], 'pocket/rim.ts empty', s => {
  assert.match(s.empty, /answer in turn/i); assert.match(s.empty, /hears the others/i); assert.doesNotMatch(s.empty, /v6\.9|not in this build/i);
});
sees('table_how_they_behave_offers_nothing_that_needs_a_producer_or_files', ['tableSit'], 'pocket/offer.ts waysFor; rim.ts roomControls', s => {
  assert.ok(ways.length < table.presets.length, 'there is a way to leave out'); assert.deepEqual(s.ways, ways);
});
sees('table_while_the_second_speaks_the_first_stands_under_its_name_and_the_bud_says_who', ['tableSit', 'tableAsk'], 'pocket/composer.ts seatSay, drawChat; state.ts ask.delta', (sit, a) => {
  const [one, two, third] = plan.table.seats as string[], t = tables(a.during.thread)[0];
  assert.equal(t.says.length, 2, 'the third has not begun'); assert.equal(t.writing, true);
  assert.equal(t.says[0].seat, one); assert.equal(t.says[0].name, seatName(one!)); assert.ok(t.says[0].text.startsWith(`${seatName(one!)} on: Which of the two weeks`)); assert.equal(t.says[0].now, false);
  assert.equal(t.says[1].seat, two); assert.equal(t.says[1].now, true); assert.match(t.says[1].label, /still answering/); assert.doesNotMatch(t.says[0].label, /still answering/); assert.equal(t.says[1].meta, '');
  assert.match(a.during.bud, new RegExp(`${seatName(two!)} is answering`)); assert.match(a.during.bud, /Stop/);
  const dots = tables(a.after)[0].says.slice(0, 3).map((s: Any) => s.dot); assert.equal(new Set(dots).size, 3, `${dots}`); assert.deepEqual(dots, [rgb(one!), rgb(two!), rgb(third!)]); assert.deepEqual(dots, [one, two, third].map(p => sit.beads[p!]), 'as on their beads');
});
sees('table_when_it_is_over_each_seat_has_name_model_and_cost_and_the_table_its_total', ['tableAsk'], 'pocket/composer.ts seatSay, endOf', a => { answered(tables(a.after)[0], a.first.request, 'first'); });
sees('table_what_was_asked_has_the_seats_and_how_the_room_was_set', ['tableAsk'], 'pocket/rim.ts request; composer.ts send', a => {
  const r = a.first.request; assert.equal(a.first.surface, 'roundtable'); assert.equal(a.first.contract, contract.contract);
  assert.deepEqual(r.seats.map((x: Any) => x.provider), plan.table.seats); for (const x of r.seats) assert.ok(modelName(x.provider, x.model));
  assert.deepEqual([r.preset, r.rounds, r.hard, r.target], [plan.table.preset, plan.table.rounds, false, plan.table.target]); assert.equal(r.text, 'Which of the two weeks is better?'); assert.equal(r.conversation, undefined);
});
sees('table_a_second_question_goes_on_the_first_and_New_starts_without_it', ['tableAsk'], 'pocket/composer.ts send, anew', a => {
  assert.equal(a.second.sent.request.conversation, 'table-1:chat-1'); assert.deepEqual(a.second.thread.map((x: Any) => x.me ?? 'table'), ['Which of the two weeks is better?', 'table', 'And if it rains?', 'table']);
  answered(tables(a.second.thread)[1], a.second.sent.request, 'second');
  assert.match(a.anew.empty, /answer in turn/i); assert.equal(a.anew.sent.request.conversation, undefined); assert.deepEqual(a.anew.thread.map((x: Any) => x.me ?? 'table'), ['Start again', 'table']);
});
sees('table_stop_in_the_middle_keeps_what_was_said_and_says_Stopped', ['tableStop'], 'pocket/composer.ts stop, seatSay', s => {
  const t = tables(s.thread)[0]; assert.equal(t.says.length, 2, 'nobody after the one he stopped'); assert.equal(t.writing, false);
  assert.ok(t.says[0].text.includes('one thing'), 'the first is whole'); assert.ok(t.says[1].text.startsWith(`${seatName(plan.table.seats[1])} on:`), t.says[1].text); assert.ok(!t.says[1].text.includes('said before me'), 'the second is not');
  assert.match(t.says[1].meta, /Stopped/); assert.match(t.total, /Stopped/); assert.doesNotMatch(s.box, /Not sent/);
});
sees('table_a_seat_that_failed_and_one_not_asked_say_so_in_words', ['tableFailed'], 'pocket/composer.ts seatSay', f => {
  const [one, two, three] = plan.table.seats, t = tables(f.thread)[0], by = (p: string) => t.says.filter((s: Any) => s.seat === p);
  assert.equal(t.says.length, 3 * plan.table.rounds); assert.doesNotMatch(f.words, /_\[|\]_/);
  for (const s of by(one)) { assert.ok(s.text.startsWith(`${seatName(one)} on:`)); assert.equal(s.meta, 'under $0.01'); }
  for (const s of by(two)) assert.match(s.meta, /^The maker did not answer\./);
  for (const s of by(three)) { assert.match(s.meta, /^Not asked\. Hard Stop/); assert.equal(s.text, ''); assert.doesNotMatch(s.meta, /\$\d/); }
});

sees('table_past_its_target_on_a_warning_the_line_stands_while_they_go_on_and_at_the_end', ['tablePast'], 'pocket/state.ts ask.delta (note); composer.ts drawChat', x => {
  assert.equal(x.hard, false); assert.equal(x.asked, x.target); assert.equal(x.during.writing, true);
  assert.equal(x.during.total, `Past the $${x.target.toFixed(2)} you set as the target; they keep going.`);
  assert.equal(x.over.writing, false); assert.equal(x.over.says.length, 3 * plan.table.rounds, 'they went on'); assert.ok(x.over.total.includes(`Past the $${x.target.toFixed(2)} you set as the target.`), x.over.total);
});

/* ── looks ── */
const SCREENS = ['who-filter', 'who-photo', 'mode-menu', 'redo-two', 'add-empty', 'add-picture', 'row-slides', 'table-speaking', 'table-failed'];
const AT = ['440x956 night', '440x956 day', '375x812 night', '375x812 day'];
const FAULTS: Array<[string, string, string]> = [['sideways', 'nothing_scrolls_sideways', 'wider than the screen'], ['outside', 'no_control_reaches_outside_the_window', 'outside the window'], ['overlaps', 'no_two_controls_overlap', 'one control on another'],
  ['unnamed', 'every_control_has_a_name', 'without a name'], ['small', 'every_enabled_control_is_40_points', 'under 40 CSS px'], ['faint', 'words_read_at_4_5_to_1', 'faint'], ['flatPills', 'every_pill_has_its_edge', 'a pill without its 1px edge']];
for (const [field, name, what] of FAULTS) sees(name, ['looks'], 'pocket/pocket.css; composer.ts; rim.ts; worlds.tsx', () => {
  const bad = new Map<string, string[]>(); const missing: string[] = [];
  for (const screen of SCREENS) for (const at of AT) {
    const m = r.looks?.[`${screen} ${at}`]; if (!m) { missing.push(`${screen} ${at}`); continue; }
    assert.equal(m.sky, at.split(' ')[1], `${screen} ${at}: the sky`); assert.ok(m.controls > 2, `${screen} ${at}: there was something to measure`);
    for (const f of m[field]) bad.set(f, [...(bad.get(f) ?? []), `${screen} ${at}`]);
  }
  assert.equal(missing.length, 0, `not measured: ${missing.slice(0, 6).join(', ')}`);
  assert.equal(bad.size, 0, `${bad.size} ${what}: ${[...bad].slice(0, 8).map(([f, w]) => `${f} [${w[0]}${w.length > 1 ? ` +${w.length - 1}` : ''}]`).join(' | ')}`);
});
sees('no_page_error_and_nothing_the_pages_policy_refused', [], 'every pass of the drive; scripts/remote/pocket-assets.mjs policy', () => { assert.deepEqual(r.errors, []); assert.deepEqual(r.csp, []); });
/* The app is packed from its sources as the Mac serves it. These are the files that were driven. */
const DRIVEN = ['src/pocket/camera.ts', 'src/pocket/composer.ts', 'src/pocket/gallery.ts', 'src/pocket/offer.ts', 'src/pocket/pocket.css', 'src/pocket/worlds.tsx'];
sees('the_files_that_were_driven_are_in_the_packed_app', [], 'scripts/remote/pocket-assets.mjs bundlePocket', () => { for (const f of DRIVEN) assert.ok(r.sources.includes(f), f); });

/* ── desktop: "Distill to Build Plan" (../support/distill-ui/) ── */
const deskLine = String(desk.stdout ?? '').trim().split('\n').pop();
let d: Any;
try { d = deskLine ? JSON.parse(deskLine) : { failed: `no result: ${String(desk.stderr).slice(0, 300)}` }; } catch { d = { failed: `unreadable result: ${String(deskLine).slice(0, 200)}` }; }
if (process.env.POCKET_TIMES) console.error(String(desk.stderr));
function distill(name: string, keys: string[], sourceRef: string, check: (...seen: Any[]) => void) {
  const what = { claim: undefined as never, id: `v69.s2.ui.distill_${name}`, evidence: 'production-mount' as const, sourceRef };
  if (d.notRun) { notRun(what, `headless browser not available: ${d.notRun}`); return; }
  proves(what, () => {
    assert.equal(d.failed, undefined, d.failed);
    for (const k of keys) { assert.ok(d[k], `the drive never reached ${k}`); assert.equal(d[k].error, undefined, `${k}: ${d[k].error}`); }
    check(...keys.map(k => d[k]));
  });
}
const buttons = (s: Any) => s.buttons.map((b: Any) => b.text);
const HUB_BUTTON = 'Open in Hub › Build from a plan', PAID = 'Gemini 4 Hydrogen', LOCAL = 'Qwen 3.5 4B', PLAN_FILE = 'AUTUMN_MENU_PAGE_BUILD_PLAN.md';
distill('the_button_stands_beside_Export_and_is_shut_with_no_turns', ['button'], 'components/TaiTranscriptHistory.tsx; DistillPlanModal.tsx DistillButton', s => {
  assert.equal(s.full.words, 'Distill to Build Plan'); assert.equal(s.full.disabled, false); assert.ok(s.full.export && s.full.beside, 'beside Export');
  assert.equal(s.empty.disabled, true); assert.match(s.empty.title, /Nothing has been said/);
});
distill('it_opens_with_the_conversation_its_own_model_and_a_cost_and_sends_nothing_until_pressed', ['question'], 'DistillPlanModal.tsx; distillBuildPlan.ts startModel, quoteDistill', q => {
  assert.equal(q.first.title, 'Distill to Build Plan'); assert.match(q.first.sub, /Make the autumn menu page.* · 4 turns$/); assert.equal(q.first.who, PAID); assert.match(q.first.cost, /^About (\$[\d.]+|under \$0\.01)/);
  assert.match(q.local.cost, /^Free\./); assert.equal(q.local.who, LOCAL); assert.equal(q.back.who, PAID); assert.ok(q.options.some((o: Any) => o.text.startsWith(LOCAL)));
  assert.equal(q.sentBefore, 0, 'nothing went before the press'); assert.equal(q.after, 1); assert.deepEqual(buttons(q.first), ['Write the plan']); assert.deepEqual(q.first.head, { titleLeft: true, closeRight: true }, 'its header is the transcript’s');
});
distill('a_turn_with_Mail_is_said_to_stay_for_a_paid_model_and_not_for_the_one_on_this_Mac', ['held', 'question'], 'distillBuildPlan.ts withoutPrivate', (h, q) => {
  assert.match(h.paid.held, /^1 turn stays on this Mac, because it carries your Mail\./); assert.ok(h.paid.held.includes(PAID)); assert.match(h.paid.held, /it is there, and not what it says/); assert.equal(h.local.held, null);
  assert.ok(!q.prompt.includes('rent goes up'), 'its words did not go'); assert.match(q.prompt, /\[T4\][^\n]*kept on this Mac/);
});
distill('while_it_writes_it_says_the_step_grows_can_be_stopped_and_survives_closing', ['writing'], 'DistillPlanModal.tsx Writing; distillBuildPlan.ts startDistill', w => {
  assert.match(w.one.step, new RegExp(`^${PAID}: Writing the plan\\.`)); assert.ok(w.two.draft > w.one.draft, 'the text grows'); assert.deepEqual(buttons(w.one), ['Stop']);
  assert.equal(w.outside, 'Writing the plan…'); assert.ok(w.again.draft >= w.two.draft, 'nothing lost'); assert.equal(w.sent, 1); assert.equal(w.sentAtEnd, 1, 'not sent twice');
  assert.equal(w.after, 'Distill to Build Plan'); assert.ok(w.finished.done, 'finished while shut, and there');
});
distill('Stop_says_Stopped_and_what_it_cost_and_offers_Try_again', ['stopped'], 'distillBuildPlan.ts stopDistill, DistillStopped', x => {
  assert.equal(x.aborted, true); assert.equal(x.s.stopped, `Stopped; it cost ${fmtUsd(0.012)}.`); assert.deepEqual(buttons(x.s), ['Try again']); assert.deepEqual(x.booked, [0.012]); assert.equal(x.again, 2);
});
distill('done_shows_the_plan_downloads_it_exactly_and_hands_it_to_the_Hub_once', ['done'], 'DistillPlanModal.tsx download, toHub; distillBuildPlan.ts openPlanInHub', x => {
  assert.equal(x.plan.claims, 2); assert.equal(x.s.done, `2 claims, each with the turn it comes from. ${PAID} wrote it from 4 turns; it cost ${fmtUsd(0.0421)}.`);
  assert.match(x.s.check, /^Check before you build: 1 turn stayed on this Mac.*The end of the plan says which\.$/);
  const lines = x.s.plan.split('\n').map((l: string) => l.trim()), at = ['Autumn menu page — Build Plan', 'Goal & Scope', 'Locked Decisions', 'Claim Appendix'].map(h => lines.indexOf(h)); assert.ok(at.every((n, i) => n >= 0 && (!i || n > at[i - 1]!)), `its headings, in order and without marks: ${at}`);
  assert.deepEqual(buttons(x.s), ['Write it again', 'Download .md', HUB_BUTTON]);
  assert.deepEqual(x.files, [{ name: PLAN_FILE, text: x.plan.markdown }]); assert.equal(x.downloaded.note, `Download started: ${PLAN_FILE}`);
  assert.equal(x.hub.length, 1); assert.deepEqual(x.hub[0].files, [{ name: PLAN_FILE, text: x.plan.markdown }]); assert.equal(x.hub[0].sha, x.plan.sha); assert.equal(x.hub[0].name, 'Autumn menu page'); assert.equal(x.hub[0].standalone, true);
  assert.deepEqual(buttons(x.again), ['Write the plan']); assert.equal(x.sent, 1);
});
distill('a_plan_the_Hub_cannot_take_says_why_and_can_still_be_downloaded', ['refused'], 'distillBuildPlan.ts freezeBuildPlanText refusal', x => {
  assert.match(x.s.refused, /^The Hub cannot take this one yet\. No claim in it is backed/); const hub = x.s.buttons.find((b: Any) => b.text === HUB_BUTTON); assert.equal(hub.disabled, true); assert.match(hub.title, /No claim/);
  assert.deepEqual(x.files, [PLAN_FILE]); assert.equal(x.hub, 0);
});
distill('with_Zero_egress_on_only_the_model_on_this_Mac_can_be_picked_and_it_says_so', ['sealed'], 'DistillPlanModal.tsx sealed', x => {
  assert.equal(x.s.who, LOCAL); assert.match(x.s.sealed, /Zero-egress is on/); assert.equal(x.options.length, 4); for (const o of x.options) assert.equal(o.disabled, !o.text.startsWith(LOCAL), o.text);
  assert.equal(x.paid, 0); assert.ok(x.local >= 1);
});
distill('the_list_of_models_takes_the_keyboard_and_Escape_shuts_it_alone', ['sealed'], 'components/ui Select portal; DistillPlanModal.tsx', x => {
  assert.equal(x.keyboard, 'listbox', 'the open list has the keyboard'); assert.deepEqual(x.afterEscape, { list: false, window: true });
});
distill('a_failure_shows_its_words_and_offers_Try_again', ['failure'], 'DistillPlanModal.tsx failed', x => {
  assert.equal(x.s.failed, 'The maker is over its limit. Try again in a minute. So far what it cost is not known.'); assert.deepEqual(buttons(x.s), ['Try again']); assert.equal(x.sent, 2);
});
distill('in_the_sheet_Escape_shuts_the_window_first_and_the_transcript_second', ['escape'], 'HubSheet useEscape; DistillPlanModal.tsx DistillButton stay', x => {
  assert.deepEqual(x.pressedInside, { distill: true, transcript: true });
  assert.deepEqual(x.once, { distill: false, transcript: true }, `the first Escape shuts the distill window alone (it reached the window’s own listeners ${x.reached} times)`); assert.deepEqual(x.twice, { distill: false, transcript: false }, `the second, with the keyboard on the button (${x.onTheButton}), shuts the transcript`);
});
distill('a_press_in_the_window_does_not_reach_the_row_its_button_stands_in', ['row'], 'DistillPlanModal.tsx DistillButton stay', x => { assert.deepEqual(x.pressed, []); assert.deepEqual(x.rowItself, ['click'], 'the row does hear its own'); });
distill('the_button_in_a_Roundtable_session_opens_the_same_window', ['roundtable'], 'components/RoundtableWorkspace.tsx actionsWorkspace', x => {
  assert.equal(x.button.words, 'Distill to Build Plan'); assert.equal(x.button.disabled, false); assert.ok(x.button.w >= 27.5 && x.button.h >= 27.5, `${x.button.w}x${x.button.h}`);
  assert.equal(x.s.title, 'Distill to Build Plan'); assert.match(x.s.sub, /Corner bakery — Autumn menu · 3 turns/); assert.equal(x.s.who, 'Grok 4.6', 'the first seat’s model'); assert.deepEqual(buttons(x.s), ['Write the plan']);
});
const DESK = ['question', 'writing', 'done', 'refused'].flatMap(s => ['1280x800 light', '1280x800 dark', '900x700 light', '900x700 dark'].map(at => `${s} ${at}`));
/* What the shared blocks do on every page, not this window's own drawing: the light theme's white on the accent and its red words (ui-button, ui-alert: 3.7 to 4.4 to 1), and
   MessageContent's two small buttons on a code block. Named one by one, so that anything else still fails. */
const SHARED: Record<string, RegExp[]> = { faint: [/^button\.ui-button "(?:Write the plan|Stop|Open in Hub[^"]*|Try again)" (?:4\.[0-4]\d)$/, /^p\.ui-alert "[^"]*" 3\.[7-9]\d$/], small: [/^button\. "⎘ Copy" \d+x1[67]$/, /^button\. "↓ Download" \d+x1[67]$/] };
for (const [field, name] of [['cut', 'nothing_is_cut_off'], ['overlaps', 'nothing_lies_on_something_else'], ['unnamed', 'every_control_has_a_name'], ['small', 'every_control_is_28_px'], ['faint', 'words_read_at_4_5_to_1']] as const) distill(name, [], 'styles/78-ui-blocks.css .distill-*; HubSheet', () => {
  assert.equal(d.failed, undefined); const bad = new Map<string, string[]>(), missing = DESK.filter(k => !d.looks?.[k]);
  assert.deepEqual(missing, [], JSON.stringify(Object.entries(d).filter(([k]) => k.startsWith('looks ')).map(([, v]: Any) => v.error).filter(Boolean)));
  for (const k of DESK) { assert.ok(d.looks[k].texts > 5, `${k}: there were words to read`); for (const f of d.looks[k][field].filter((x: string) => !(k.endsWith('dark') && field === 'faint' ? [] : SHARED[field] ?? []).some(re => re.test(x)))) bad.set(f, [...(bad.get(f) ?? []), k]); }
  assert.equal(bad.size, 0, `${bad.size}: ${[...bad].slice(0, 8).map(([f, w]) => `${f} [${w[0]}${w.length > 1 ? ` +${w.length - 1}` : ''}]`).join(' | ')}`);
});
distill('a_plan_cut_off_twice_is_there_to_read_and_download_and_shut_to_the_Hub', ['cut'], 'distillBuildPlan.ts ask (GOES_ON), refused', x => {
  assert.equal(x.sent, 3, 'it went on twice'); assert.match(x.s.plan, /Goal & Scope/); assert.match(x.s.plan, /It was cut off/);
  assert.match(x.s.refused, /ran out of room before the plan was whole/); const hub = x.s.buttons.find((b: Any) => b.text === HUB_BUTTON); assert.equal(hub.disabled, true); assert.match(hub.title, /ran out of room/);
  assert.deepEqual(x.files, [{ name: PLAN_FILE, text: x.markdown }]); assert.match(x.markdown, /…/); assert.equal(x.hub, 0);
});
distill('a_cost_partly_unknown_reads_at_least_and_wholly_unknown_says_so', ['costs'], 'DistillPlanModal.tsx costWords; distillBuildPlan.ts cost', x => {
  assert.ok(x.partly.done.endsWith(`it cost at least ${fmtUsd(0.0421)}.`), x.partly.done); assert.ok(x.wholly.done.endsWith('what it cost is not known.'), x.wholly.done);
});
distill('a_plan_by_the_model_on_this_Mac_from_a_Mail_turn_says_so_above_the_plan', ['marked'], 'distillBuildPlan.ts markPrivate; DistillPlanModal.tsx data-distill-private', x => {
  assert.equal(x.sent, 0); assert.ok(x.local >= 1); assert.match(x.line, /^1 turn it read carries your Mail, so the plan may too\. Read it before you open it in the Hub/); assert.equal(x.above, true);
  assert.match(x.markdown, /Read for this plan, and private: \[T4\]/); assert.doesNotMatch(x.markdown, /rent goes up/);
});
distill('no_page_error', [], 'every page of the drive', () => { assert.deepEqual(d.errors, []); });

finishEvidenceSuite('v69-s2-pocket-and-distill-ui');
