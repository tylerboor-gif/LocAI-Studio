// v6.8.8.8 session 9 (H2.2, H2.6, H2.7), her hands in a real app's window: SOURCE ONLY checks.
// HandsExecutor.swift's app-typing insert path (and HandsFront.swift) is read as text. These are source checks, not runs:
// they run everywhere in CI. The native part (typing into TextEdit, the secure-field refusal) left CI because the CI Mac
// cannot hold Accessibility for a freshly built LocAI Senses (no stable signing identity); it is now the probe stage
// `hands-front` on Ty's Mac (scripts/probe/probes/hands-front.mjs). The lease, owner-input and used-action rules are
// proven on a Mac only by Ty's own run (the probe).
// Run: node scripts/run-suites.mjs --suite live-session v6888-s9-hands-front-source --no-cache
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { provesStatic, finishEvidenceSuite } from '../support/evidence';

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), 'utf8');

// ── SOURCE ONLY — what HandsExecutor.swift's app-typing insert path checks, read as text ─────────────────────
const executor = read('scripts/tai-native/Senses/HandsExecutor.swift');
const front = read('scripts/tai-native/Senses/HandsFront.swift');
const at = (s: string, needle: string) => { const i = s.indexOf(needle); assert.ok(i >= 0, `HandsExecutor.swift lost: ${needle}`); return i; };
const insertStart = at(executor, 'if call.op == "insert" {');
const insertEnd = at(executor, 'if call.op == "press" && purpose == "app-press"');   // s10 (H2): the app-press step follows the insert step
const practiceSteps = at(executor, 'guard ["press", "type", "select", "scroll"].contains(call.op)');
const insert = executor.slice(insertStart, insertEnd);
const typingFront = front.slice(0, at(front, '// ── v6.8.8.8 session 10 (H2, H3)'));   // s10: HandsFront.swift's press section follows the typing field and the insert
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
  assert.doesNotMatch(typingFront, forbidden, 'SOURCE ONLY: HandsFront.swift (the typing field and the insert, before the s10 press section) never posts an event nor presses');
  const acquire = executor.slice(at(executor, 'if call.op == "acquire" && (purpose == "app-typing" || purpose == "app-press")'), at(executor, 'if call.op == "acquire" {'));
  assert.doesNotMatch(acquire, forbidden, 'SOURCE ONLY: the app-typing and app-press acquire never post an event nor press');
  // v6.8.8.9 s6 (H4, rule 19): the insertion itself still never replaces the value; the one value write is its own function (handsValueSplice), called once from the insert step.
  const handsInsertBody = front.slice(at(front, 'func handsInsert('), at(front, 'func handsValueSplice('));
  const spliceBody = front.slice(at(front, 'func handsValueSplice('), at(front, '/// v6.8.8.9 s5 (H4): a web page'));
  assert.equal(spliceBody.split('AXUIElementSetAttributeValue(field, kAXValueAttribute').length - 1, 1, 'SOURCE ONLY: the splice writes the value once');
  assert.equal(executor.split('handsValueSplice(').length - 1, 1, 'SOURCE ONLY: the insert step calls the value write from one place (never a second write)');
  assert.doesNotMatch(spliceBody, forbidden, 'SOURCE ONLY: the value write posts no key or mouse event');
  assert.equal(handsInsertBody.split('kAXSelectedTextAttribute as CFString, text as CFString').length - 1, 1, 'SOURCE ONLY: the text goes in by one set of kAXSelectedTextAttribute');
  assert.doesNotMatch(handsInsertBody, /AXUIElementSetAttributeValue\(field, kAXValueAttribute/, 'SOURCE ONLY: the insertion never replaces the field\'s whole value');
});
provesStatic(meta2('practice_scope_acquire_and_steps_unchanged', 'HandsExecutor.swift practice acquire and its press/type/select/scroll steps'), () => {
  const acquire = executor.slice(at(executor, 'if call.op == "acquire" {'), ownerPre);
  assert.match(acquire, /handsFixtureURL\(document\)/, 'SOURCE ONLY: practice acquire still takes only the local rehearsal document');
  assert.match(acquire, /beginSupervision\(\)[\s\S]*handsQuietEnough[\s\S]*leaseEpoch = self\.observations\.observationRevision/, 'SOURCE ONLY: supervision, then the quiet wait, then the lease revision');
  assert.match(acquire, /> 15_000[\s\S]{0,80}ownerInputWaitTimeout/, 'SOURCE ONLY: the 15 s quiet-wait limit');
  assert.match(acquire, /expiresAt: brokerNowMs\(\) \+ 60000, ownerInputs: leaseInputs\)/, 'SOURCE ONLY: a 60 s lease that records the owner-input count');
  assert.match(acquire, /"maxSteps": 8, "scope": "local-rehearsal-only"/, 'SOURCE ONLY: 8 steps, scope local-rehearsal-only');
  const steps = executor.slice(practiceSteps, practiceSteps + 4500);
  assert.match(steps, /lease\.observationRevision == capturedEpoch/, 'SOURCE ONLY: a practice step still needs a fresh observation');
  assert.match(steps, /lease\.expiresAt > brokerNowMs\(\), lease\.steps < 8/, 'SOURCE ONLY: expiry and the 8-step cap');
  assert.match(steps, /!self\.used\.contains\(actionId\)/, 'SOURCE ONLY: once-only action id');
  assert.match(steps, /case "press": guard role == "AXButton"[\s\S]*action = kAXPressAction/, 'SOURCE ONLY: press is an AXButton press');
  assert.match(steps, /AXUIElementPerformAction\(resolved\.element, action! as CFString\)/, 'SOURCE ONLY: steps act through Accessibility');
  assert.match(executor, /if purpose == "app-typing" \? !\(call\.op == "acquire" \|\| call\.op == "insert"\) : purpose == "app-press" \? !\(call\.op == "acquire" \|\| call\.op == "press"\) : call\.op == "insert"/, 'SOURCE ONLY: each scope allows only its own operations (s10: the app-press scope its acquire and its press)');
});
finishEvidenceSuite('v6.8.8.8 s9 H2 — the insert path\'s rules (source only)');
