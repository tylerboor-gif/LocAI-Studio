// v6.8.8.14 session 3 — his Mac's files, the Hub's results, notices, swipes and the update pill of TIA's iPhone app (src/pocket/) in a real headless
// Chromium, served at /remote/ by the real Remote access code and on the real TIA Link (../support/pocket-app/mac.mjs does the driving; rig.mjs is
// the pretend Mac, window.mjs the pretend LocAI window). Proven: the Shelf's files (the real Shelf over a temp folder), read and never fetched or
// saved by themselves; a result of each kind looked at and judged, a finished page sealed; notices turned on, tested and off with the real Mac
// code; a tapped notice; the pill for a new TIA; the swipes back to her; and how each new screen looks at two sizes by night and day.
// Stand-ins: the window's cards and its gate, Apple's push service (`pushFetch`), the page's PushManager and share sheet. Chromium is not Safari:
// nothing here says what an iPhone does. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { finishEvidenceSuite, notRun, proves } from '../support/evidence';
import { composerContract } from '../../src/utils/tai/link/composerContract';

type Any = any;
const dir = mkdtempSync(join(tmpdir(), 'locai-pocket-s3-'));
let r: Any;
try {
  writeFileSync(join(dir, 'k.json'), JSON.stringify({ contract: await composerContract() }));
  const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/pocket-app/mac.mjs'), join(dir, 'k.json')], { encoding: 'utf8', timeout: 170_000, maxBuffer: 1 << 24 });
  if (process.env.POCKET_TIMES) console.error(run.stderr);
  const line = String(run.stdout ?? '').trim().split('\n').pop();
  try { r = line ? JSON.parse(line) : { failed: `no result: ${String(run.stderr).slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }
} finally { rmSync(dir, { recursive: true, force: true }); }

/** One case: what the drive saw under `keys`, which must have got there. */
function sees(name: string, keys: string[], sourceRef: string, check: (...seen: Any[]) => void) {
  const what = { claim: undefined as never, id: `v68814.s3.pocket_files_review.${name}`, evidence: 'production-mount' as const, sourceRef };
  if (r.notRun) { notRun(what, `headless browser not available: ${r.notRun}`); return; }
  proves(what, () => {
    assert.equal(r.failed, undefined, r.failed);
    for (const k of keys) { assert.ok(r[k], `the drive never reached ${k}`); assert.equal(r[k].error, undefined, `${k}: ${r[k].error}`); }
    check(...keys.map(k => r[k]));
  });
}

/* ── his files ── */
sees('a_shelf_with_no_folder_or_nothing_to_read_says_so', ['shelfStates'], 'pocket/files.tsx Files', s => {
  assert.match(s.none, /There is no folder on your Shelf yet/); assert.match(s.bare, /hold nothing I can read/);
});
sees('the_shelf_lists_newest_first_finds_by_typing_and_fetches_nothing_by_itself', ['files'], 'pocket/files.tsx; scripts/remote/tia-link.mjs find', f => {
  assert.deepEqual(f.list.map((n: string) => n.split('.')[0]!.slice(0, 11)), ['parking', 'notes', 'lease', 'manual', 'letter', 'a-very-long']);
  assert.equal(f.backTo, 'Today'); assert.deepEqual(f.found.rows, ['lease.pdf']); assert.match(f.found.head, /1 found/i); assert.match(f.nothing, /Nothing on your Shelf is called “zebra”/);
  assert.equal(f.paths, false, 'no path reaches the phone'); assert.deepEqual([f.fetched, f.downloads, f.anchors], [0, 0, 0]);
});
sees('markdown_is_read_as_words_and_runs_nothing', ['markdown'], 'pocket/words.tsx Markdown; reader.tsx', m => {
  assert.equal(m.kind, 'markdown'); assert.match(m.words, /<script>window\.__ran = "script"<\/script>/); assert.match(m.words, /<img src=x onerror=/); assert.match(m.words, /\[a map\]/);
  assert.equal(m.ran, null); assert.equal(m.elements, 0); assert.equal(m.table, 4); assert.equal(m.fetched, 1, 'once'); assert.equal(m.shareAsked, 0);
});
sees('shared_or_saved_is_said_only_when_the_share_sheet_says_so', ['share'], 'pocket/reader.tsx share', s => {
  assert.equal(s.open, 'Share or save', 'the sheet is open: nothing is saved yet'); assert.deepEqual(s.cancelled, { button: 'Share or save', toast: null }, 'cancelled');
  assert.equal(s.before, 'Share or save'); assert.equal(s.after, 'Shared or saved'); assert.equal(s.name, 'parking.md'); assert.deepEqual([s.downloads, s.anchors], [0, 0]);
});
sees('plain_text_and_a_word_file_are_shown_for_what_they_are', ['plain', 'word'], 'pocket/reader.tsx', (t, w) => {
  assert.match(t.words, /<b>not bold<\/b>/); assert.equal(t.bold, 0); assert.match(w.words, /A Word document, boss/); assert.equal(w.share, 1); assert.deepEqual([w.downloads, w.anchors], [0, 0]);
});
sees('a_pdf_is_really_drawn_page_by_page', ['pdf'], 'pocket/pdf.ts; reader.tsx Pdf; scripts/remote/pocket-assets.mjs /remote/pdf.js', d => {
  assert.equal(d.pages, 3); assert.deepEqual(d.labels, ['Page 1 of 3', 'Page 2 of 3', 'Page 3 of 3']); assert.ok(d.colours > 20, `${d.colours} colours`); assert.ok(d.width > 300); assert.equal(d.failed, 0);
});

sees('a_long_pdf_read_back_and_forth_has_the_pages_in_view_drawn', ['longPdf'], 'pocket/reader.tsx PdfPage; pdf.ts draw stop', d => {
  assert.equal(d.seen.length, 3); for (const s of d.seen) assert.ok(s.length > 0); assert.equal(d.captions, 0); assert.equal(d.words, false); assert.ok(d.held < 30, `${d.held} canvases held`);
});

/* ── the Hub's results ── */
sees('now_offers_the_waiting_result_and_the_list_has_them_all', ['nowResult'], 'pocket/screens.tsx Now; review.tsx Reviews', n => {
  assert.match(n.need, /Tip calculator.*Look at it here/s); assert.equal(n.tapped.title, 'Tip calculator'); assert.equal(n.tapped.backTo, 'TIA'); assert.equal(n.list.length, 7, JSON.stringify(n.list));
});
sees('a_finished_page_runs_sealed_in_its_frame', ['sealed'], 'pocket/review.tsx Page; scripts/remote/link-tickets.mjs run', s => {
  assert.equal(s.frame.sandbox, 'allow-scripts allow-forms'); assert.match(s.frame.src, /^\/link\/v1\/run\//); assert.deepEqual(s.sealed, { ran: true, fetch: 'refused', storage: 'refused', rtc: 'refused' });
});
sees('accept_is_sent_for_what_he_was_shown_and_reject_is_only_named', ['accept'], 'pocket/review.tsx Review answer', a => {
  assert.deepEqual(a.verbs, ['Accept', 'Revise']); assert.match(a.words, /Reject on your Mac/); assert.equal(a.reject, 0, 'no button'); assert.deepEqual(a.after, []);
  assert.equal(a.sent.length, 1); assert.deepEqual([a.sent[0].jobId, a.sent[0].revision, a.sent[0].contentHash, a.sent[0].action, a.sent[0].remote], ['j1', 1, 'h-j1-1', 'accept', true]);
});
sees('revise_asks_for_words_and_is_not_sent_without_them', ['revise'], 'pocket/review.tsx .revise', v => {
  assert.ok(v.empty.includes('Send it back (off)'), JSON.stringify(v.empty)); assert.ok(v.blank.includes('Send it back (off)')); assert.equal(v.unsent, 0);
  assert.equal(v.sent.length, 1); assert.equal(v.sent[0].action, 'revise'); assert.equal(v.sent[0].note, 'Add the Sunday train.');
});
sees('a_results_files_open_to_look_at_and_a_page_among_them_is_words', ['documentFiles'], 'pocket/reader.tsx; scripts/remote/tia-link.mjs openFile run.file', d => {
  assert.deepEqual(d.pic, { w: 320, h: 220 }); assert.match(d.page.words, /<script>parent\.__ran="page"<\/script>/); assert.equal(d.page.ran, null); assert.equal(d.page.frames, 0); assert.deepEqual(d.md, { ran: null, elements: 0 });
});
sees('code_is_accepted_on_the_mac_and_has_no_accept_button', ['code'], 'pocket/review.tsx .onmac', c => {
  assert.match(c.words, /Accept code on your Mac/); assert.match(c.words, /Reject on your Mac/); assert.equal(c.accept, 0); assert.equal(c.reject, 0); assert.deepEqual(c.verbs, ['Revise']);
});
sees('an_answer_is_read_as_words', ['answer'], 'pocket/review.tsx Body', a => { assert.equal(a.strong, 1); assert.match(a.words, /Not checked/); assert.match(a.words, /not settled/); assert.deepEqual(a.verbs, ['Accept', 'Revise']); });
sees('a_result_he_settled_before_stands_under_finished_on_your_mac_opens_and_asks_nothing', ['history'], 'pocket/review.tsx Reviews (settled), Review ended', h => {
  const [judge, over] = [h.groups.find((g: string[]) => g[0] === 'For you to judge'), h.groups.find((g: string[]) => g[0] === 'Finished on your Mac')];
  assert.equal(h.groups.indexOf(judge), 0, 'what waits comes first'); assert.equal(judge.length - 1, 5); assert.equal(over.length - 1, 2, JSON.stringify(h.groups));
  assert.match(over[1], /^Mileage log.*Accepted$/); assert.match(over[2], /^Packing list.*Finished$/); assert.ok(!judge.some((x: string) => /Accepted|Finished/.test(x)));
  assert.match(h.words, /Accepted Nothing is asked of you/); assert.deepEqual(h.verbs, []); assert.equal(h.buttons, 0); assert.doesNotMatch(h.words, /Reject on your Mac|Accept (it|code) on your Mac/);
  assert.match(h.src, /^\/link\/v1\/run\//); assert.deepEqual(h.sealed, { ran: true, fetch: 'refused', storage: 'refused', rtc: 'refused' }); assert.match(h.finished, /Finished Nothing is asked of you/); assert.equal(h.sent, 0);
});
sees('an_answer_too_long_to_be_shown_is_accepted_on_the_mac', ['cut'], 'pocket/review.tsx cut; utils/hubReviewCard.ts body.cut', c => {
  assert.match(c.words, /The rest of it is on your Mac/); assert.match(c.words, /Accept it on your Mac/); assert.equal(c.accept, 0); assert.deepEqual(c.verbs, ['Revise']);
});
sees('an_answer_that_failed_says_look_and_one_that_never_left_says_nothing_was_changed', ['failedAnswer'], 'pocket/review.tsx answer (untouched)', f => {
  assert.match(f.failed.error, /Look on your Mac whether it was taken\./); assert.doesNotMatch(f.failed.words, /Nothing was changed/);
  assert.match(f.asleep.words, /Nothing was changed\./); assert.doesNotMatch(f.asleep.words, /Look on your Mac whether/);
});
sees('a_card_that_changed_while_he_reads_shuts_both_answers_and_offers_the_new_one', ['moved'], 'pocket/review.tsx moved', m => {
  assert.match(m.words, /gone on to revision 2/); assert.deepEqual(m.verbs, []); assert.deepEqual(m.then, ['Accept', 'Revise']);
  assert.match(m.stale.words, /changed since you looked/); assert.equal(m.stale.taken, 0); assert.equal(m.stale.done, false);
});
sees('with_the_window_shut_it_says_why_and_the_buttons_are_off', ['asleep'], 'pocket/review.tsx Asleep; worlds.tsx shut', a => {
  assert.match(a.words, /LocAI tab isn’t awake on your Mac/); assert.deepEqual(a.verbs, ['Accept (off)', 'Revise (off)']);
});

/* ── notices, a tapped notice, a new TIA ── */
sees('now_and_the_other_screens_begin_at_the_same_height', ['now'], 'pocket/pocket.css --top-offset', n => { assert.equal(n.now, n.other); assert.equal(n.now, 18); });
sees('notices_are_turned_on_with_a_signed_subscription_the_mac_takes_and_off_again', ['noticesOn', 'noticesOff'], 'pocket/notices.ts; settings.tsx Notices; scripts/remote/remote-tai.mjs noticeRoute', (on, off) => {
  assert.deepEqual(on.off, { checked: 'false', test: 0, mac: false }); assert.equal(on.on.mac, true); assert.deepEqual(on.on.subscribed, { userVisibleOnly: true, key: 65 }); assert.equal(on.on.pushed, 0); assert.equal(off.mac, false);
});
sees('a_test_notice_is_sent_exactly_once_and_a_refusal_is_said_in_words', ['testNotice'], 'pocket/settings.tsx test; scripts/remote/link-push.mjs createPushSender', t => {
  assert.equal(t.first.pushed.length, 1); const [x] = t.first.pushed; assert.equal(x.url, 'https://web.push.apple.com/x'); assert.equal(x.method, 'POST'); assert.match(x.headers.Authorization, /^vapid t=/); assert.equal(x.headers['Content-Encoding'], 'aes128gcm');
  assert.match(t.first.words, /and Apple took it/); assert.equal(t.refused.pushed, 2); assert.match(t.refused.words, /web\.push\.apple\.com refused it \(403: \{"reason":"BadJwtToken"\}\)/);
});
sees('a_tapped_notice_opens_what_it_is_about', ['tapApproval', 'tapReview'], 'pocket/main.tsx open', (a, v) => {
  assert.match(a.words, /parking pass/i); assert.equal(a.hold, 1); assert.equal(a.hash, ''); assert.equal(v.title, 'Tip calculator');
});
sees('a_cold_start_with_a_slow_picture_opens_the_thing_and_never_calls_it_handled', ['tapSlow'], 'pocket/main.tsx open, settleAsked, prove', t => {
  assert.ok(t.took >= 1500, `the picture was held back (${t.took} ms)`); assert.deepEqual(t.toasts, []); assert.deepEqual(t.settled, []);
});
sees('a_notice_tapped_while_the_line_is_dead_opens_what_was_raised_meanwhile', ['tapAway'], 'pocket/main.tsx message open', t => {
  for (const at of [t.meanwhile, t.after]) { assert.deepEqual(at.toasts, []); assert.deepEqual(at.settled, []); }
});
sees('opening_the_app_keeps_the_notices_of_what_still_waits_and_closes_the_settled_one', ['keepsNotices'], 'pocket/main.tsx standing; sw.ts keepOnly', k => {
  assert.deepEqual(k.before, ['card-tap', 'hub:gone:finished', 'hub:j1:finished'], 'the browser shows them'); assert.deepEqual(k.after, ['card-tap', 'hub:j1:finished']);
  for (const ids of k.sent) for (const id of ['card-tap', 'hub:j1:finished']) assert.ok(ids.includes(id), `told before the picture was here: ${JSON.stringify(k.sent)}`);
});
sees('a_tapped_notice_of_something_settled_says_so_and_is_closed', ['tapSettled'], 'pocket/main.tsx open; sw.ts settled', s => { assert.match(s.toast, /Already handled/); assert.equal(s.view, 'now'); });
sees('coming_back_to_an_idle_now_takes_the_new_one_after_a_moment_and_not_from_a_tapped_notice', ['update'], 'pocket/main.tsx idle, asked', u => {
  assert.deepEqual(u.tapped, { same: true, view: 'checks' }); assert.equal(u.own.early, true, 'not at once'); assert.ok(u.own.took >= 1500, `${u.own.took} ms`); assert.equal(u.own.pill, 0);
});
sees('another_builds_service_worker_puts_the_update_pill_on_now_only', ['update'], 'pocket/update.ts; main.tsx newer; sw.ts build?', u => {
  assert.deepEqual([u.first, u.elsewhere, u.back, u.onPhone], [0, 0, 1, 0]); assert.equal(u.reloaded, true); assert.equal(u.after, 0, 'the new one needs no pill');
});

/* ── swipes ── */
sees('a_swipe_the_other_way_round_leads_back_from_generate_and_interact', ['swipes'], 'pocket/swipe.ts onSwipe; worlds.tsx', s => {
  assert.deepEqual(s.generate, { stayed: 'generate', went: 'now', button: 'now' }); assert.deepEqual(s.interact, { stayed: 'interact', went: 'now', button: 'now' });
});
sees('a_slider_and_a_sideways_row_keep_their_own_movement', ['keeps'], 'pocket/swipe.ts free', k => {
  assert.equal(k.onSlider, 'generate'); assert.equal(k.moved, true, 'the slider moved'); assert.ok(k.wide > 0, 'the row is wider than its box'); assert.equal(k.onScroller, 'generate');
});
sees('the_gallerys_open_picture_still_pages_by_swiping', ['pager'], 'pocket/swipe.ts KEEPS; gallery.ts step', g => { assert.equal(g.view, 'gallery'); assert.equal(g.open, 1); assert.notEqual(g.after, g.before); });

/* ── how it looks ── */
const SCREENS = ['files-no-shelf', 'files-nothing-to-read', 'files', 'files-nothing-found', 'reader-markdown', 'reader-text', 'reader-picture', 'reader-pdf', 'reader-word', 'now-result', 'reviews', 'review-interactive', 'page-sealed', 'review-document', 'review-revise', 'review-code', 'review-answer', 'review-settled', 'review-cut', 'review-moved', 'review-asleep', 'phone-notices-off', 'phone-notices-on', 'phone-notices-refused', 'now-updated'];
const SIZES = ['440x956 night', '440x956 day', '440x894 night', '440x894 day', '375x812 night', '375x812 day'];
const FAULTS: Array<[string, string]> = [['sideways', 'nothing_scrolls_sideways'], ['outside', 'no_control_reaches_outside_the_window'], ['overlaps', 'no_two_buttons_overlap'], ['unnamed', 'every_control_has_a_name'], ['small', 'every_enabled_button_is_40_points'], ['faint', 'small_text_reads_at_4_5_to_1']];
for (const [field, name] of FAULTS) sees(name, ['looks'], 'pocket/pocket.css', looks => {
  const bad: string[] = [];
  for (const s of SCREENS) for (const v of SIZES) { const m = looks[`${s} ${v}`]; assert.ok(m, `${s} ${v} was not measured`); assert.equal(m.sky, v.split(' ')[1], `${s} ${v}: the sky`); for (const f of m[field]) bad.push(`${s} ${v}: ${f}`); }
  assert.equal(bad.length, 0, `${bad.length}: ${bad.slice(0, 10).join(' | ')}`);
});
sees('every_bar_begins_at_the_one_offset_and_she_fills_every_edge', ['looks'], 'pocket/pocket.css --top-offset, .sky', looks => {
  for (const s of SCREENS) for (const v of SIZES) { const m = looks[`${s} ${v}`]; assert.equal(m.bar, 18, `${s} ${v}: the bar`); assert.deepEqual(m.ground, [0, 0, 0, 0, 0], `${s} ${v}: her canvas`); }
});
sees('text_at_24px_neither_scrolls_sideways_nor_piles_buttons_up', ['big'], 'pocket/pocket.css (sizes in rem)', big => {
  const bad: string[] = [];
  for (const s of ['files', 'reader-markdown', 'now-result', 'reviews', 'review-document', 'review-code', 'phone-notices-on']) { const m = big[s]; assert.ok(m, `${s} was not measured`); assert.equal(m.root, '24px'); for (const k of ['sideways', 'outside', 'overlaps']) for (const f of m[k]) bad.push(`${s} ${k}: ${f}`); }
  assert.equal(bad.length, 0, `${bad.length}: ${bad.slice(0, 10).join(' | ')}`);
});
sees('no_page_error_and_nothing_the_pages_policy_refused', [], 'every pass of the drive', () => { assert.deepEqual(r.errors, []); assert.deepEqual(r.csp, []); });
sees('the_new_sources_are_in_the_packed_app', [], 'scripts/remote/pocket-assets.mjs bundlePocket', () => {
  for (const f of ['files.tsx', 'notices.ts', 'pdf.ts', 'reader.tsx', 'review.tsx', 'swipe.ts', 'update.ts', 'words.tsx']) assert.ok(r.sources.includes(`src/pocket/${f}`), f);
});

finishEvidenceSuite('v68814-s3-pocket-files-review');
