// v6.8.8.8 session 9 (H2.2, H2.6, H2.7), her hands in a real app's window.
// PART 1 (native, needs the CI Mac): compiles LocAI Senses's own sources (every file build.mjs lists for Senses, except its
// main.swift) with the harness main in tests/support/hands-front/main.swift and runs it once. The harness types into a
// TextEdit document it opened itself and reads it back, and is refused by a secure field of a made-up window of its own.
// Without swiftc, off macOS, or without Accessibility for the process it reports NOT RUN (a failed assertion, never a pass).
// Notes is not touched: the harness prints NOTES_SKIPPED.
// PART 2 (SOURCE ONLY, runs everywhere): HandsExecutor.swift's app-typing insert path is read as text. That is a source
// check, not a run: the lease, owner-input and used-action rules are proven on a Mac only by Ty's own run (the probe).
// Run: node scripts/run-suites.mjs --suite live-session v6888-s9-hands-front-native --no-cache
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { findSwiftc, swiftcMissingReason } from '../../scripts/tai-native/bargein-sim.mjs';
import { proves, provesStatic, notRun, finishEvidenceSuite } from '../support/evidence';

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), 'utf8');

// ── PART 1: the native harness ─────────────────────────────────────────────────────────────────────────────────────
const CHECKS: Array<[string, string]> = [
  ['secure_field_is_refused_as_sensitive', 'handsTypingField on a focused NSSecureTextField returns no field and why "sensitive-field"'],
  ['window_with_a_secure_field_is_marked_sensitive', 'handsWindowText of that window reports sensitive'],
  ['secure_value_never_appears_in_the_window_text', 'the secure field\'s value is in none of the window text lines'],
  ['textedit_opened_the_made_up_file', 'TextEdit, opened by the test on a made-up .txt in a temp folder, is running'],
  ['textedit_text_area_is_offered_for_typing', 'handsTypingField on TextEdit: role AXTextArea and no why'],
  ['textedit_document_held_the_original_text', 'the document\'s AXValue holds the made-up text before typing'],
  ['insert_succeeded_and_read_back', 'handsInsert wrote once by Accessibility and read the value back (readBack true)'],
  ['document_holds_both_the_original_and_the_inserted_text', 'the document holds the original and the inserted text (nothing replaced)'],
  ['textedit_quit_without_saving', 'TextEdit was quit without saving (the test\'s own document)'],
];
const meta = (name: string, claim: string, ref: string) => ({ claim: undefined as never, id: `v6888.s9.h2.native.${name}`, evidence: 'artifact' as const, sourceRef: `HandsFront.swift via tests/support/hands-front/main.swift (${ref}) — ${claim}` });

interface Sim { ran: boolean; reason?: string; compiler?: string; lines: string[]; notesSkipped?: string }
/** Compile LocAI Senses's sources (build.mjs's sensesSources, minus main.swift) with the harness main, run it once. */
function runHarness(): Sim {
  const tool = findSwiftc();
  if (!tool) return { ran: false, reason: swiftcMissingReason(), lines: [] };
  // The "Swift toolchain missing" wording is what the lane's NOT RUN excuse reads (scripts/test-verdict.mjs).
  if (process.platform !== 'darwin') return { ran: false, reason: 'Swift toolchain missing for this test: it drives AppKit, Accessibility and TextEdit and needs macOS', lines: [] };
  const dir = mkdtempSync(join(tmpdir(), 'locai-hands-front-'));
  try {
    const exe = join(dir, 'hands-front-sim');
    const native = join(root, 'scripts/tai-native');
    const sources = ['Shared/BrokerCore.swift', 'Shared/AppleScriptRunner.swift', ...readdirSync(join(native, 'Senses')).filter(f => f.endsWith('.swift') && f !== 'main.swift').sort().map(f => `Senses/${f}`)].map(f => join(native, f));
    const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-module-name', 'HandsFrontSim', '-o', exe, join(root, 'tests/support/hands-front/main.swift'), ...sources], { encoding: 'utf8', timeout: 600000 });
    if (c.status !== 0) return { ran: false, reason: `the harness did not compile with ${tool.version}: ${`${c.stdout}${c.stderr}`.slice(-1500)}`, compiler: tool.version, lines: [] };
    const r = spawnSync(exe, [], { encoding: 'utf8', timeout: 120000 });
    const lines = `${r.stdout ?? ''}`.split('\n').map(l => l.trim()).filter(Boolean);
    const notRunLine = lines.find(l => l.startsWith('NOT_RUN '));
    if (notRunLine) return { ran: false, reason: notRunLine.slice('NOT_RUN '.length), compiler: tool.version, lines };
    if (!lines.some(l => l === 'OK' || /^FAILED \d+$/.test(l))) return { ran: false, reason: `the harness did not finish (exit ${r.status}, signal ${r.signal ?? 'none'}): ${`${r.stdout ?? ''}${r.stderr ?? ''}`.slice(-800)}`, compiler: tool.version, lines };
    return { ran: true, compiler: tool.version, lines, notesSkipped: lines.find(l => l.startsWith('NOTES_SKIPPED '))?.slice('NOTES_SKIPPED '.length) };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const sim = runHarness();
if (sim.notesSkipped) console.log(`NOTES_SKIPPED ${sim.notesSkipped}`);
for (const [name, claim] of CHECKS) {
  const opts = meta(name, claim, sim.ran ? `compiled with ${sim.compiler}` : 'not run');
  if (!sim.ran) { notRun(opts, sim.reason); continue; }
  proves(opts, () => {
    const pass = sim.lines.some(l => l === `PASS ${name}`);
    const fail = sim.lines.find(l => l.startsWith(`FAIL ${name}`));
    assert.ok(pass && !fail, fail ?? `the harness printed no result for ${name}: ${sim.lines.join(' | ')}`);
  });
}
{
  const opts = meta('notes_not_touched', 'Notes is skipped and never opened (a CI Mac has no notes of ours to type into safely)', sim.ran ? `compiled with ${sim.compiler}` : 'not run');
  if (!sim.ran) notRun(opts, sim.reason);
  else proves(opts, () => assert.ok(sim.notesSkipped, 'the harness printed NOTES_SKIPPED'));
}

// ── PART 2: SOURCE ONLY — what HandsExecutor.swift's app-typing insert path checks, read as text ─────────────────────
const executor = read('scripts/tai-native/Senses/HandsExecutor.swift');
const front = read('scripts/tai-native/Senses/HandsFront.swift');
const at = (s: string, needle: string) => { const i = s.indexOf(needle); assert.ok(i >= 0, `HandsExecutor.swift lost: ${needle}`); return i; };
const insertStart = at(executor, 'if call.op == "insert" {');
const insertEnd = at(executor, 'guard ["press", "type", "select", "scroll"].contains(call.op)');
const insert = executor.slice(insertStart, insertEnd);
const ownerPre = at(executor, 'if let held = self.lease, held.ownerInputs != self.observations.ownerInputCount');
const meta2 = (id: string, sourceRef: string) => ({ claim: undefined as never, id: `v6888.s9.h2.source.${id}`, sourceRef: `SOURCE ONLY, not a run: ${sourceRef}` });

provesStatic(meta2('insert_checks_owner_input_before_its_one_write', 'HandsExecutor.swift insert path: lease.ownerInputs vs observations.ownerInputCount'), () => {
  assert.ok(ownerPre < insertStart, 'SOURCE ONLY: the owner-input pause check (held.ownerInputs != ownerInputCount) sits before the insert step begins');
  assert.match(executor.slice(ownerPre, ownerPre + 400), /ownerInputPause/, 'SOURCE ONLY: that check pauses with the ownerInputPause code');
  const write = at(insert, 'handsInsert(element, text)');
  const guardAt = at(insert, 'lease.ownerInputs == self.observations.ownerInputCount');
  assert.ok(guardAt < write, 'SOURCE ONLY: the final owner-input guard comes before the one Accessibility write');
  assert.match(insert.slice(guardAt, write), /ownerInputPause/, 'SOURCE ONLY: the final guard throws ownerInputPause');
  assert.doesNotMatch(insert.slice(guardAt, write), /\bawait\b/, 'SOURCE ONLY: no await between the final owner-input check and the write');
  assert.equal(insert.split('handsInsert(').length - 1, 1, 'SOURCE ONLY: exactly one handsInsert call, so one write per step');
});
provesStatic(meta2('insert_checks_expiry_steps_and_used_action', 'HandsExecutor.swift insert path: expiresAt, steps < 8, used actionId'), () => {
  assert.match(insert, /lease\.expiresAt > brokerNowMs\(\)/, 'SOURCE ONLY: expiry is checked');
  assert.match(insert, /lease\.steps < 8/, 'SOURCE ONLY: the 8-step cap is checked');
  assert.match(insert, /!self\.used\.contains\(actionId\)/, 'SOURCE ONLY: a used actionId is refused');
  assert.match(insert, /call\.args\["intentRef"\] as\? String == actionId/, 'SOURCE ONLY: the intent reference is bound to the action id');
  const write = at(insert, 'handsInsert(element, text)');
  assert.ok(at(insert, 'self.used.insert(actionId); lease.steps += 1') < write, 'SOURCE ONLY: the action id is spent and the step counted before the write');
  assert.ok(at(insert, 'lease.expiresAt > brokerNowMs()') < write && at(insert, 'lease.steps < 8') < write, 'SOURCE ONLY: expiry and steps are judged before the write');
});
provesStatic(meta2('app_typing_path_has_no_key_mouse_or_press', 'HandsExecutor.swift insert path and HandsFront.swift handsInsert/handsTypingField'), () => {
  const forbidden = /CGEventPost|CGEvent\s*[.(]|CGEventSource|\.post\(|NSEvent\.|kAXPressAction|AXUIElementPerformAction|CGWarpMouse/;
  assert.doesNotMatch(insert, forbidden, 'SOURCE ONLY: the insert step never posts a key or mouse event nor presses');
  assert.doesNotMatch(front, forbidden, 'SOURCE ONLY: HandsFront.swift (the typing field and the insert) never posts an event nor presses');
  const acquire = executor.slice(at(executor, 'if call.op == "acquire" && purpose == "app-typing"'), at(executor, 'if call.op == "acquire" {'));
  assert.doesNotMatch(acquire, forbidden, 'SOURCE ONLY: the app-typing acquire never posts an event nor presses');
  const handsInsertBody = front.slice(at(front, 'func handsInsert('), at(front, '/// H1: hands.readFront'));
  assert.equal(handsInsertBody.split('kAXSelectedTextAttribute as CFString, text as CFString').length - 1, 1, 'SOURCE ONLY: the text goes in by one set of kAXSelectedTextAttribute');
  assert.doesNotMatch(handsInsertBody, /AXUIElementSetAttributeValue\(field, kAXValueAttribute/, 'SOURCE ONLY: the field\'s whole value is never replaced');
});
provesStatic(meta2('practice_scope_acquire_and_steps_unchanged', 'HandsExecutor.swift practice acquire and its press/type/select/scroll steps'), () => {
  const acquire = executor.slice(at(executor, 'if call.op == "acquire" {'), ownerPre);
  assert.match(acquire, /handsFixtureURL\(document\)/, 'SOURCE ONLY: practice acquire still takes only the local rehearsal document');
  assert.match(acquire, /beginSupervision\(\)[\s\S]*handsQuietEnough[\s\S]*leaseEpoch = self\.observations\.observationRevision/, 'SOURCE ONLY: supervision, then the quiet wait, then the lease revision');
  assert.match(acquire, /> 15_000[\s\S]{0,80}ownerInputWaitTimeout/, 'SOURCE ONLY: the 15 s quiet-wait limit');
  assert.match(acquire, /expiresAt: brokerNowMs\(\) \+ 60000, ownerInputs: leaseInputs\)/, 'SOURCE ONLY: a 60 s lease that records the owner-input count');
  assert.match(acquire, /"maxSteps": 8, "scope": "local-rehearsal-only"/, 'SOURCE ONLY: 8 steps, scope local-rehearsal-only');
  const steps = executor.slice(insertEnd, insertEnd + 4500);
  assert.match(steps, /lease\.observationRevision == capturedEpoch/, 'SOURCE ONLY: a practice step still needs a fresh observation');
  assert.match(steps, /lease\.expiresAt > brokerNowMs\(\), lease\.steps < 8/, 'SOURCE ONLY: expiry and the 8-step cap');
  assert.match(steps, /!self\.used\.contains\(actionId\)/, 'SOURCE ONLY: once-only action id');
  assert.match(steps, /case "press": guard role == "AXButton"[\s\S]*action = kAXPressAction/, 'SOURCE ONLY: press is an AXButton press');
  assert.match(steps, /AXUIElementPerformAction\(resolved\.element, action! as CFString\)/, 'SOURCE ONLY: steps act through Accessibility');
  assert.match(executor, /if purpose == "app-typing" \? !\(call\.op == "acquire" \|\| call\.op == "insert"\) : call\.op == "insert"/, 'SOURCE ONLY: each scope allows only its own operations');
});
finishEvidenceSuite('v6.8.8.8 s9 H2 — typing in TextEdit and a secure field refused (native), the insert path\'s rules (source only)');
