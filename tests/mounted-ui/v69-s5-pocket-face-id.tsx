// v6.9 session 5 — a booking's step, approved on TIA's own iPhone page with a hold and Face ID. The app (src/pocket/) in a real headless
// Chromium at iPhone size with touch, on the real TIA Link and Remote access, with a virtual authenticator standing in for Face ID
// (../support/pocket-app/face.mjs does the driving; rig.mjs is the pretend Mac). Proven: the switch and his yes at the Mac, the step that
// comes up by itself, what a hold sends and what it does not, the button that asks again, the tap and the keyboard, No, the next step, a
// second phone, and the sheet at two sizes by night and day and with large text. Stand-ins: Face ID, the booking desk (records of
// the real shape) and `tailscale serve`. Chromium is not Safari: nothing here says what an iPhone does. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { finishEvidenceSuite, notRun, proves } from '../support/evidence';

type Any = any;
const run = spawnSync(process.execPath, [join(process.cwd(), 'tests/support/pocket-app/face.mjs')], { encoding: 'utf8', timeout: 180_000, maxBuffer: 1 << 24 });
const line = String(run.stdout ?? '').trim().split('\n').pop();
let r: Any;
try { r = line ? JSON.parse(line) : { failed: `no result: ${String(run.stderr).slice(0, 300)}` }; } catch { r = { failed: `unreadable result: ${String(line).slice(0, 200)}` }; }

/** One case: what the drive saw under `keys`, which must have got there. */
function sees(name: string, keys: string[], sourceRef: string, check: (...seen: Any[]) => void) {
  const what = { claim: undefined as never, id: `v69.s5.face.${name}`, evidence: 'production-mount' as const, sourceRef };
  if (r.notRun) { notRun(what, `headless browser not available: ${r.notRun}`); return; }
  proves(what, () => {
    assert.equal(r.failed, undefined, r.failed);
    for (const k of keys) { assert.ok(r[k], `the drive never reached ${k}`); assert.equal(r[k].error, undefined, `${k}: ${r[k].error}`); }
    check(...keys.map(k => r[k]));
  });
}
/** Nothing was asked of Face ID, nothing was sent, and no button was pressed. */
const NOTHING = (x: Any) => assert.deepEqual({ asks: x.asks, approves: x.approves, yes: x.yes }, { asks: 0, approves: 0, yes: 0 });
/** One approval went, and the desk was asked once, with that booking's own digest, while its `still` held. */
const ONCE = (x: Any, id?: string) => { assert.equal(x.approves, 1, 'approvals sent'); assert.equal(x.yes.length, 1, JSON.stringify(x.yes)); assert.equal(x.yes[0].digest, `digest-${id ?? x.yes[0].id}-1`); assert.equal(x.yes[0].still, true); };
const WENT = (s: Any) => assert.match(s.words, /Your booking Reserved for \$99\.50\. Confirmation MADE-7Q2, read from the page\./);

sees('the_switch_is_off_and_the_first_tap_explains', ['settings'], 'pocket/settings.tsx FaceBookings', s => {
  assert.equal(s.off.checked, 'false'); assert.match(s.off.words, /Bookings Approve bookings with Face ID Off:/);
  for (const words of [/Face ID/, /passcode/, /bookings only/, /yes at your Mac/]) assert.match(s.explain.words, words);
  assert.equal(s.explain.switch, 'false'); assert.equal(s.explain.sentRegister, 0, 'nothing is made by looking');
});
sees('set_it_up_makes_the_passkey_and_waits_for_his_yes_at_the_mac', ['settings'], 'pocket/passkey.ts makePasskey; scripts/remote/remote-tai.mjs askPasskey', s => {
  assert.match(s.waiting.words, /Waiting for your yes at your Mac/); assert.equal(s.waiting.checked, 'false');
  assert.deepEqual(s.waiting.mac, [true], 'the Mac has this phone waiting'); assert.equal(s.waiting.on, false, 'and it counts for nothing yet');
});
sees('no_at_the_mac_says_so_and_it_stays_off', ['settings'], 'scripts/remote/remote-tai.mjs passkey/confirm; settings.tsx', s => {
  assert.match(s.refused.words, /You said no at your Mac, so nothing was turned on\./); assert.equal(s.refused.checked, 'false'); assert.equal(s.refused.on, false);
});
sees('his_yes_at_the_mac_turns_it_on_by_itself', ['settings'], 'pocket/settings.tsx FaceBookings, the look each 2 s', s => {
  assert.equal(s.allowed.checked, 'true'); assert.equal(s.allowed.on, true); assert.ok(s.allowed.ms < 6000, `${s.allowed.ms} ms`);
});
sees('the_switch_turns_it_off_at_once', ['settings'], 'pocket/passkey.ts passkeyOff', s => {
  assert.equal(s.turnedOff.checked, 'false'); assert.equal(s.turnedOff.on, false, 'the Mac has forgotten it'); assert.equal(s.turnedOff.explain, false, 'nothing is asked first');
});

sees('a_step_opens_by_itself_from_now_and_shows_what_would_be_pressed', ['opens'], 'pocket/main.tsx the booking step effect; screens.tsx OneYes', o => {
  assert.equal(o.offered, true); assert.equal(o.up.view, 'yes'); assert.equal(o.head, 'Press “Reserve”'); assert.equal(o.up.hold, 'Hold, then Face ID'); assert.equal(o.no, 1);
  const terms = Object.fromEntries(o.terms);
  assert.equal(terms.site, 'Made-up Parking'); assert.equal(terms.for, 'a lot from Friday to Monday'); assert.equal(terms.address, 'https://parking.example/reserve/bk0?step=1');
  assert.equal(terms.button, 'Reserve'); assert.equal(terms.beside, 'Central Garage');
  assert.deepEqual({ lot: terms.lot, in: terms['drop-off'], out: terms['pick-up'], plate: terms.plate, price: terms.price, fees: terms.fees, total: terms.total, cancelling: terms.cancelling },
    { lot: 'Central Garage', in: 'Friday 8:00 AM', out: 'Monday 6:00 PM', plate: 'MADE-123', price: '$24.00 a day', fees: '$3.50', total: '$99.50', cancelling: 'Free until Thursday 6:00 PM' });
});
sees('it_opens_once_and_counts_as_one_thing_with_the_bookings_own_need', ['opens'], 'pocket/screens.tsx waitingFor; main.tsx shownStep', o => {
  assert.equal(o.after.view, 'now', 'it does not come up a second time'); assert.equal(o.after.count, '1'); assert.match(o.after.hello, /One thing needs your decision/);
  assert.deepEqual(o.after.needs, ['Press “Reserve”']); assert.equal(o.again.view, 'yes', 'and the card on Now opens it again');
});

sees('a_full_hold_sends_nothing_while_the_finger_is_still_down', ['hold'], 'pocket/parts.tsx HoldToConfirm lift', h => {
  assert.equal(h.down.label, 'Now lift your finger'); NOTHING(h.down);
});
sees('the_lift_asks_face_id_presses_once_and_says_how_it_went', ['hold'], 'pocket/screens.tsx FaceYes; link.ts approveWithFace; state.ts approval.result', h => {
  assert.deepEqual(h.asked, [{ fingerDown: false, active: true }], 'Face ID is asked once, as the finger lifts, in the touch');
  ONCE(h); assert.equal(h.yes[0].digest, h.digest); assert.match(h.meanwhile, /Your Mac has your yes/); WENT(h.end);
});
sees('lifting_early_sends_nothing', ['early'], 'pocket/parts.tsx HoldToConfirm away', e => { NOTHING(e); assert.equal(e.hold, 'Hold, then Face ID'); });
sees('sliding_off_after_a_full_hold_sends_nothing', ['slideOff'], 'pocket/parts.tsx HoldToConfirm up, away', s => {
  assert.deepEqual({ asks: s.asks, approves: s.approves, yes: s.yes }, { asks: 0, approves: 0, yes: 0 }, `the finger lifted ${s.away} px above the button; the page saw ${JSON.stringify(s.events)}`);
});
sees('after_sliding_off_the_button_stands_as_it_did', ['slideOff'], 'pocket/parts.tsx HoldToConfirm away, step', s => {
  assert.equal(s.lifted, 'Hold, then Face ID', 'what it says after the finger has lifted'); assert.equal(s.single, true, 'and one activation (VoiceOver, the keyboard) asks again in words');
});
sees('sliding_off_before_the_hold_is_full_sends_nothing', ['slideEarly'], 'pocket/parts.tsx HoldToConfirm up, away', s => {
  assert.deepEqual({ asks: s.asks, approves: s.approves, yes: s.yes }, { asks: 0, approves: 0, yes: 0 }, `after the finger left, the button said “${s.offLabel}”`);
  assert.equal(s.offLabel, 'Hold, then Face ID');
});
sees('an_ordinary_hold_that_slides_off_approves_nothing', ['ordinary'], 'pocket/parts.tsx HoldToConfirm off, without lift', o => {
  assert.deepEqual(o.off, { settled: 0, approves: 0, hold: 'Hold to say yes' });
  assert.deepEqual(o.then, [{ requestId: 'card-ordinary', approved: true }], 'and held where it is, the same card is approved');
});

sees('when_face_id_does_not_pass_nothing_is_pressed_and_it_says_so', ['fallback'], 'pocket/passkey.ts askFace; screens.tsx FaceYes', f => {
  assert.equal(f.failed.asks, 1); assert.equal(f.failed.approves, 0); assert.equal(f.failed.yes, 0);
  assert.match(f.failed.alert, /Nothing was pressed/); assert.equal(f.failed.tapButton, true); assert.match(f.failed.words, /Confirm with Face ID/);
});
sees('one_tap_on_confirm_with_face_id_then_approves', ['fallback'], 'pocket/screens.tsx data-face-tap', f => { ONCE(f); WENT(f.end); });
sees('one_tap_on_the_hold_button_asks_again_in_words_and_that_button_works', ['oneTap'], 'pocket/parts.tsx HoldToConfirm onClick', t => {
  NOTHING(t.asked); assert.equal(t.asked.button, 1); ONCE(t); WENT(t.end);
});
sees('the_keyboard_can_do_the_same', ['keyboard'], 'pocket/parts.tsx HoldToConfirm onClick, sure.focus', k => {
  assert.match(k.focused, /hold/); assert.equal(k.asked.asks, 0); assert.equal(k.asked.approves, 0); assert.equal(k.asked.focus, 'Confirm with Face ID'); ONCE(k); WENT(k.end);
});
sees('no_stops_the_booking_and_says_so', ['no'], 'pocket/screens.tsx answer; scripts/remote/link-bookings.mjs settle', n => {
  assert.deepEqual(n.stops, [n.id]); assert.equal(n.state, 'stopped'); NOTHING(n);
  assert.match(n.words, /All right, I won’t\./); assert.match(n.words, /It was declined by owner on /); assert.equal(n.hold, null);
});
sees('the_next_step_is_offered_and_is_a_fresh_sheet', ['nextStep'], 'pocket/screens.tsx OneYes, Yes key; scripts/remote/link-bookings.mjs press', s => {
  assert.equal(s.marked.tapButton, true); assert.match(s.marked.alert, /Nothing was pressed/, 'something was said of the first one');
  assert.match(s.result.words, /I pressed “Continue”\. The next step needs your yes too\./); assert.match(s.result.words, /Look at it/);
  assert.match(s.second.words, /Press “Confirm booking”/); assert.match(s.second.words, /button Confirm booking/); assert.match(s.second.words, /\$101\.00/);
  assert.equal(s.second.alert, null); assert.equal(s.second.tapButton, false); assert.equal(s.second.hold, 'Hold, then Face ID'); assert.doesNotMatch(s.second.words, /was pressed\.|Say yes to exactly/);
  assert.deepEqual(s.yes.map((y: Any) => y.digest), [`digest-${s.id}-1`, `digest-${s.id}-2`]); assert.match(s.end.words, /Reserved for \$101\.00/);
});
sees('turning_face_id_off_takes_back_the_step_that_stands', ['turnedOffStanding'], 'scripts/remote/remote-tai.mjs passkeyOff; link-bookings.mjs cancel', t => {
  assert.equal(t.state, 'asking', 'the booking itself waits at the Mac'); NOTHING(t);
  assert.equal(t.needs.length, 1); assert.match(t.needs[0], /Open it on your Mac/);
});
/* The step is brought up on the phone that has the passkey. Another of his phones, on the line at the same time, is not shown it. */
sees('another_phone_of_his_is_not_shown_the_step', ['otherPhone'], 'pocket/link.ts mine; scripts/remote/tia-link.mjs pendingFor', o => {
  assert.equal(o.offered, true); assert.equal(o.view, 'now', 'nothing opens by itself'); assert.equal(o.count, '1');
  assert.equal(o.needs.length, 1); assert.match(o.needs[0], /Open it on your Mac/); assert.doesNotMatch(o.words, /Press “/);
});

const VIEWS = ['440x956 night', '440x956 day', '375x667 night', '375x667 day'].flatMap(v => [v, `${v} large`]);
const SCREENS = ['explain', 'waiting', 'settings on', 'sheet', 'failed', 'in words', 'result'];
const FAULTS: Array<[string, string, string]> = [['sideways', 'nothing_is_wider_than_the_screen', 'something is wider than the screen'], ['cut', 'no_button_is_cut', 'cut by the window or its box'], ['covered', 'no_button_is_covered', 'something on top'],
  ['overlaps', 'no_two_controls_overlap', 'one control on another'], ['clipped', 'no_buttons_words_are_cut', 'words wider than the button'], ['unnamed', 'every_control_has_a_name', 'without a name'], ['short', 'every_button_is_at_least_44_px_tall', 'under 44 px'], ['faint', 'the_words_read_at_4_5_to_1', 'faint']];
for (const [field, name, words] of FAULTS) sees(name, [], 'pocket/pocket.css; screens.tsx Yes; settings.tsx FaceBookings', () => {
  const bad: string[] = [];
  for (const screen of SCREENS) for (const view of VIEWS) {
    const m = r.looks?.[`${screen} ${view}`]; assert.ok(m, `${screen} ${view} was not measured`);
    assert.equal(m.sky, view.split(' ')[1], `${screen} ${view}: the sky`); assert.ok(m.seen.length > 0, `${screen} ${view}: there was no button to measure`);
    for (const f of m[field]) bad.push(`${screen} ${view}: ${f}`);
  }
  assert.equal(bad.length, 0, `${bad.length} ${words}: ${bad.slice(0, 8).join(' | ')}`);
});
sees('no_page_error_anywhere', [], 'the whole drive', () => { assert.deepEqual(r.errors, []); });

finishEvidenceSuite('v69-s5-pocket-face-id');
