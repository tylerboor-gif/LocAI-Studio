// v6.8.8.14 session 1 — TIA's iPhone app (src/pocket/) in a real headless Chromium, served at /remote/ by the real Remote access code and
// on the real TIA Link (../support/pocket-app/run.mjs does the driving; rig.mjs is the pretend Mac). Proven: where it asks to be put on
// the Home Screen and keeps nothing; pairing by three words, and undone when they differ; every screen at two sizes by night and day
// (nothing sideways, outside, overlapping, unnamed, small or faint); Now, the conversation, talking by the rule of one pair of ears,
// approvals, abilities, Zero-egress, the phone checks and her body. Stand-ins: the mind, LocAI Voice (rules from remote-ears.mjs), her
// voice (a tone), Chromium's fake microphone and `tailscale serve`. Chromium is not Safari: nothing here says what an iPhone does. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { finishEvidenceSuite, notRun, proves } from '../support/evidence';

type Any = any;
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/pocket-app/run.mjs')], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
const line = String(run.stdout ?? '').trim().split('\n').pop();
let r: Any;
try { r = line ? JSON.parse(line) : { failed: `no result: ${String(run.stderr).slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }

/** One case: what the drive saw under `keys`, which must have got there. */
function sees(name: string, keys: string[], sourceRef: string, check: (...seen: Any[]) => void) {
  const what = { claim: undefined as never, id: `v68814.s1.pocket_ui.${name}`, evidence: 'production-mount' as const, sourceRef };
  if (r.notRun) { notRun(what, `headless browser not available: ${r.notRun}`); return; }
  const older = keys.map(k => r[k]?.notRun).find(Boolean); if (older) { notRun(what, `this browser cannot stand in for an iPhone's safe areas: ${older}`); return; }
  proves(what, () => {
    assert.equal(r.failed, undefined, r.failed);
    for (const k of keys) { assert.ok(r[k], `the drive never reached ${k}`); assert.equal(r[k].error, undefined, `${k}: ${r[k].error}`); }
    check(...keys.map(k => r[k]));
  });
}
const STEPS = (s: string[]) => { assert.equal(s.length, 3, JSON.stringify(s)); assert.match(s[0]!, /Share/); assert.match(s[1]!, /Add to Home Screen/); assert.match(s[2]!, /Open TIA/); };

sees('safari_on_an_iphone_gets_the_install_guide_and_nothing_is_kept', ['guideIos'], 'pocket/main.tsx PocketApp; Pair.tsx InstallGuide', g => {
  assert.equal(g.view, 'install'); STEPS(g.steps); assert.equal(g.hatch, 0, 'no way round it on an iPhone'); assert.deepEqual(g.databases, []);
});
sees('a_desktop_browser_gets_the_guide_with_a_quiet_way_to_pair', ['guideDesktop'], 'pocket/Pair.tsx InstallGuide onAnyway', g => {
  assert.equal(g.view, 'install'); STEPS(g.steps); assert.equal(g.hatch, 1); assert.equal(g.then, 'pair');
});
sees('the_three_words_are_the_macs_and_different_ones_leave_nothing', ['pairing'], 'pocket/Pair.tsx PairScreen; pairing.ts abortPairing', x => {
  assert.equal(x.first.phone.length, 3); assert.deepEqual(x.first.phone, x.first.mac);
  assert.match(x.refused.alert, /not paired/i); assert.deepEqual(x.refused.databases, [], 'no key is left'); assert.equal(x.refused.pairs, 0); assert.equal(x.refused.devices, 0, 'the Mac has no device');
  assert.deepEqual(x.second.phone, x.second.mac); assert.equal(x.devices, 1);
});
sees('different_words_after_the_macs_yes_take_the_key_back', ['pairing'], 'pocket/Pair.tsx different; scripts/remote/remote-tai.mjs POST /link/v1/pair cancel', x => {
  assert.equal(x.late.letIn, 1, 'the Mac had let it in'); assert.equal(x.late.active, 0, 'and lists no active device'); assert.match(x.late.alert, /not paired/i); assert.deepEqual(x.late.databases, []);
});
sees('an_old_shortcut_link_goes_to_the_older_page', ['oldShortcut'], 'pocket/main.tsx #turn=', o => { assert.equal(o.at, '/remote/legacy#turn=rt-0123456789ab'); });

const SCREENS = ['now', 'thread', 'talk', 'today', 'brains', 'abilities', 'phone', 'checks', 'yes'];
const VIEWS = ['440x956 night', '440x956 day', '440x894 night', '440x894 day', '375x812 night', '375x812 day'];
const FAULTS: Array<[string, string, string]> = [['sideways', 'no_screen_scrolls_sideways', 'something is wider than the screen'], ['outside', 'no_control_reaches_outside_the_window', 'outside the window'],
  ['overlaps', 'no_two_buttons_overlap', 'one button on another'], ['unnamed', 'every_control_has_a_name', 'without a name'], ['small', 'every_enabled_button_is_40_points', 'under 40 CSS px'], ['faint', 'small_text_reads_at_4_5_to_1', 'under 4.5:1 on the ground']];
for (const [field, name, words] of FAULTS) sees(name, ['layout'], 'pocket/pocket.css; screens.tsx; settings.tsx', () => {
  const bad: string[] = [];
  for (const screen of SCREENS) for (const view of VIEWS) {
    const m = r.screens?.[`${screen} ${view}`]; assert.ok(m, `${screen} ${view} was not measured`);
    assert.equal(m.sky, view.split(' ')[1], `${screen} ${view}: the sky`);
    for (const f of m[field]) bad.push(`${screen} ${view}: ${f}`);
  }
  assert.ok(VIEWS.every(v => r.screens[`today ${v}`].checked.texts > 3 && r.screens[`phone ${v}`].checked.controls > 3), 'there was something to measure');
  assert.equal(bad.length, 0, `${bad.length} ${words}: ${bad.slice(0, 8).join(' | ')}`);
});
/* v6.8.8.14 Z.1 */
sees('every_bar_begins_at_the_one_offset_and_she_fills_every_edge', ['layout'], 'pocket/pocket.css --top-offset, .sky', () => {
  for (const screen of SCREENS) for (const view of VIEWS) { const m = r.screens[`${screen} ${view}`]; assert.equal(m.bar, 18, `${screen} ${view}: the bar`); assert.deepEqual(m.ground, [0, 0, 0, 0, 0], `${screen} ${view}: her canvas`); }
});
sees('on_an_iphone_whose_page_ends_above_the_screens_edge_the_app_does_not', ['fit'], 'pocket/screenFit.ts fitScreen; pocket.css --full, .limb --rest', f => {
  for (const at of ['now', 'generate', 'interact', 'today', 'brains', 'thread', 'moved', 'whole']) { assert.deepEqual([f[at].app, f[at].ground], [{ top: 0, bottom: 956 }, { top: 0, bottom: 956 }], at); assert.equal(f[at].bar.top, 80, `${at}: 62 of safe area and 18`); }
  assert.equal(f.moved.scrolled, 0, 'a push from below does not move it'); assert.equal(f.now.full, '956px'); assert.equal(f.whole.full, '100dvh'); assert.equal(f.now.round.bottom, 956 - 34 - 10, 'ten points over the home indicator’s area');
});
sees('every_screen_has_its_heading', ['layout'], 'pocket/parts.tsx Top; screens.tsx', () => {
  for (const screen of SCREENS) for (const view of VIEWS) assert.equal(r.screens[`${screen} ${view}`]?.heading, true, `${screen} ${view}`);
});
sees('text_at_24px_neither_scrolls_sideways_nor_piles_buttons_up', ['layout'], 'pocket/pocket.css (sizes in rem)', () => {
  for (const screen of ['now', 'thread', 'today', 'yes']) {
    const m = r.big?.[screen]; assert.ok(m, `${screen} was not measured`); assert.equal(m.root, '24px');
    assert.deepEqual({ sideways: m.sideways, outside: m.outside, overlaps: m.overlaps }, { sideways: [], outside: [], overlaps: [] }, screen);
  }
});

sees('now_greets_says_the_brain_shows_one_need_and_has_a_button_for_each_gesture', ['now'], 'pocket/screens.tsx Now', n => {
  assert.match(n.hello, /^(Morning|Afternoon|Evening), boss\./); assert.equal(n.pill, 'Home · Qwen 3.5 4B'); assert.equal(n.needs, 1, 'two cards wait, one is shown');
  for (const b of [/^Today/, /^Type to TIA$/, /^Tap to talk/, /Brains, abilities/]) assert.ok(n.buttons.some((x: string) => b.test(x)), `${b}: ${JSON.stringify(n.buttons)}`);
});
sees('a_typed_message_and_its_reply_with_stop_while_she_writes', ['thread'], 'pocket/screens.tsx Thread; state.ts fromWords', t => {
  assert.equal(t.during.stop, 1, 'Stop is there while she writes'); assert.match(t.during.text, /Still writing/);
  assert.match(t.after.text, /From your Mac/); assert.match(t.after.text, /From this iPhone/); assert.match(t.after.text, /You are free in between\./);
  assert.equal(t.after.stop, 0); assert.ok(!/Still writing/.test(t.after.text), 'it ended');
});
sees('talking_asks_first_listens_speaks_and_mute_ends_the_microphone_track', ['talk'], 'pocket/talk.ts createTalk; sound.ts openMic', t => {
  assert.deepEqual(t.states[0], ['asking', 0], 'Home is asked before the microphone is touched');
  assert.match(t.listening.words, /Listening/); assert.equal(t.listening.calls, 1); assert.match(t.speaking.words, /Speaking/);
  assert.match(t.muted.words, /Muted/); assert.deepEqual(t.muted.tracks, ['ended']);
  assert.deepEqual(t.after, { view: 'now', tracks: ['ended'] });
});
const ALL_ENDED = (t: string[]) => assert.ok(t.length > 0 && t.every(x => x === 'ended'), JSON.stringify(t));
sees('two_quick_taps_on_unmute_leave_no_microphone_open', ['unmuteTwice'], 'pocket/talk.ts mute, openMic', u => { assert.ok(u.opened >= 1); ALL_ENDED(u.tracks); });
sees('leaving_talk_by_a_notice_or_type_instead_shuts_the_microphone', ['leaving'], 'pocket/main.tsx go', l => {
  for (const how of ['notice', 'typed']) assert.deepEqual(l[how], { live: 1, stillLive: 0 }, how);
});
sees('a_locai_voice_that_cannot_start_is_said_as_that', ['voiceDead'], 'scripts/remote/link-voice.mjs start; screens.tsx TalkScreen', v => {
  assert.match(v.words, /LocAI Voice on your Mac could not listen/); assert.equal(v.again, 1); assert.ok(!/Your Mac is listening/.test(v.words), v.words);
});
sees('when_the_mac_is_listening_the_microphone_stays_shut_until_he_says_here', ['macListening'], 'pocket/talk.ts voice.busy; screens.tsx TalkScreen', m => {
  assert.match(m.busy.words, /Your Mac is listening through MacBook Pro Microphone/); assert.equal(m.busy.calls, 0, 'getUserMedia was not called');
  assert.equal(m.then.calls, 1, '“Talk here instead” goes on');
});
sees('a_refused_microphone_says_why_and_offers_the_keyboard', ['denied'], 'pocket/sound.ts micError; screens.tsx Dictate with the keyboard', d => {
  assert.match(d.words, /has not let TIA use the microphone/); assert.equal(d.focused, 'Message TIA', 'the thread, with the box focused'); assert.match(d.note, /dictate/i);
});
sees('a_held_yes_approves_and_a_short_press_does_not', ['hold'], 'pocket/parts.tsx HoldToConfirm; link.ts approve', h => {
  assert.equal(h.short.settled, 0); assert.equal(h.short.button, 1, 'the card is still there'); assert.equal(h.short.asked, false);
  assert.ok(h.took >= 850, `approved after ${h.took} ms`); assert.deepEqual(h.settled, [{ requestId: 'card-hold', approved: true }]);
});
sees('a_hold_completes_when_frames_are_slow', ['slowFrames'], 'pocket/parts.tsx HoldToConfirm step', s => {
  assert.ok(s.took >= 850 && s.took < 3000, `approved after ${s.took} ms at a frame each 200 ms`); assert.deepEqual(s.settled, [{ requestId: 'card-slow', approved: true }]);
});
sees('a_click_without_a_hold_asks_once_more_in_words', ['voiceover'], 'pocket/parts.tsx HoldToConfirm onClick', v => {
  assert.equal(v.asked.settled, 0); assert.equal(v.asked.buttons, 1); assert.deepEqual(v.settled, [{ requestId: 'card-tap', approved: true }]);
});
sees('a_send_card_is_approved_on_the_mac_and_one_answered_elsewhere_says_so', ['sendCard'], 'pocket/screens.tsx Yes; scripts/remote/link-approvals.mjs', s => {
  assert.match(s.words, /Approve on your Mac/); assert.equal(s.approve, 0); assert.equal(s.hold, 0); assert.match(s.elsewhere, /Already handled|That’s already handled/); assert.equal(s.approvedHere, false);
});
sees('turning_an_ability_off_asks_first_and_on_is_done_at_the_mac', ['abilities'], 'pocket/settings.tsx Abilities', a => {
  assert.equal(a.asked.sent, 0, 'nothing is sent before he says so'); assert.equal(a.asked.yes, 1); assert.deepEqual(a.sent, [{ control: 'cap:mail', value: false }]);
  assert.match(a.toast, /Change on your Mac/); assert.equal(a.offSent, 0);
});
sees('under_zero_egress_the_app_still_opens_and_says_why', ['zero'], 'pocket/link.ts where, app.ts lineWords; sw.ts fetch', z => {
  assert.equal(z.before, 'Blocked: Zero-egress'); assert.equal(z.after, 'Blocked: Zero-egress'); assert.match(z.why, /Zero-egress is on at your Mac/); assert.equal(z.worker, true);
});
sees('five_checks_and_the_sealed_preview_reports_every_way_out', ['checks'], 'pocket/settings.tsx Checks; checks.ts judgeSealed; scripts/remote/link-check-page.mjs', c => {
  assert.equal(c.checks.length, 5); for (const k of c.checks) assert.deepEqual(k.run, ['Run'], k.name);
  assert.equal(c.facts.length, 8, JSON.stringify(c.facts));
  for (const [way, said] of c.facts) assert.match(said, /^yes/, `${way}: ${said}`);   // WebRTC too: the page itself lost it (sealed-lockdown.mjs)
  assert.match(c.verdict, /pass/i, `${c.verdict}: ${c.line}`);
});
sees('she_is_drawn_and_stands_still_with_reduce_motion', ['bodyMoving', 'bodyStill'], 'pocket/tiaBody.ts createTiaBody (reduced)', (moving, still) => {
  assert.ok(still.reduced && !moving.reduced); assert.ok(still.colours > 8, `${still.colours} colours`);
  assert.equal(moving.moved, true, 'without Reduce Motion the two pictures differ'); assert.equal(still.moved, false);
});
sees('without_webgl2_she_is_still_drawn', ['bodyNoGl'], 'pocket/tiaBody.ts pickPainter, flatPainter', f => {
  assert.equal(f.webgl2, false); assert.equal(f.canvases, 1); assert.ok(f.colours > 8, `${f.colours} colours`);
});
sees('no_page_error_anywhere', [], 'every pass of the drive', () => { assert.deepEqual(r.errors, []); });
/* The app is packed from its sources as the Mac serves it, so nothing here imports them. These are the files that were driven; a new one is named here. */
const DRIVEN = ['src/pocket/Pair.tsx', 'src/pocket/app.ts', 'src/pocket/camera.ts', 'src/pocket/checks.ts', 'src/pocket/composer.ts', 'src/pocket/deviceKey.ts', 'src/pocket/dom.ts', 'src/pocket/earsWorklet.ts', 'src/pocket/gallery.ts', 'src/pocket/goo.ts',
  'src/pocket/link.ts', 'src/pocket/main.tsx', 'src/pocket/offer.ts', /* v6.8.8.14 s3 */ 'src/pocket/files.tsx', 'src/pocket/notices.ts', 'src/pocket/pdf.ts', 'src/pocket/reader.tsx', 'src/pocket/review.tsx', 'src/pocket/swipe.ts', 'src/pocket/update.ts', 'src/pocket/words.tsx', 'src/pocket/pairing.ts', 'src/pocket/parts.tsx', 'src/pocket/pocket.css', 'src/pocket/prefs.ts', 'src/pocket/rim.ts', 'src/pocket/screenFit.ts', 'src/pocket/screens.tsx', 'src/pocket/settings.tsx', 'src/pocket/sound.ts',
  'src/pocket/state.ts', 'src/pocket/sw.ts', 'src/pocket/talk.ts', 'src/pocket/tiaBody.ts', 'src/pocket/worlds.tsx', /* v6.9 s5: driven by ../support/pocket-app/face.mjs */ 'src/pocket/passkey.ts', /* v6.9 s4: driven by ../support/pocket-app/film.mjs */ 'src/pocket/firstLight.ts', 'src/pocket/firstLightSound.ts', 'src/pocket/welcomeClips.ts', /* v6.9 s7: driven by ./v69-s7-stage-cards-hud-and-badge.tsx */ 'src/pocket/detail.tsx'];
sees('the_app_that_was_driven_is_every_source_of_it', [], 'scripts/remote/pocket-assets.mjs bundlePocket; src/pocket/index.html', () => { assert.deepEqual(r.sources, [...DRIVEN].sort()); });

finishEvidenceSuite('v68814-s1-pocket-ui');
