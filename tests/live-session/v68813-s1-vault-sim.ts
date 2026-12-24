// v6.8.8.13 session 1, A1 (LocAI Vault, run without a Mac's Keychain and without a provider; Swift; NOT RUN without a toolchain, which
// fails the file, so it is in REQUIRES_SWIFT_TESTS and the sandbox Mac runs it). One run of scripts/tai-native/vault-sim.mjs:
//   rules    Vault/VaultRules.swift and vault-rules.mjs answer every case the same;
//   app      the shipped BrokerCore, VaultRules, VaultNet and VaultModule, keys in memory, over their real pipes to one server here;
//   fixture  fixture-vault.mjs through the same scenario list (house rule 22).
// Run: LOCAI_SWIFTC=/path/to/swiftc node scripts/run-suites.mjs --suite live-session v68813-s1-vault-sim --no-cache
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runVaultSim } from '../../scripts/tai-native/vault-sim.mjs';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

interface Row { scenario: string; correct: boolean; why?: string }
const sim = runVaultSim() as { ran: boolean; reason?: string; output?: string; compiler?: string; rows?: Row[] };
const meta = (id: string, claim: string, sourceRef: string) => ({ claim: undefined as never, id: `v68813.s1.vault.${id}`, evidence: 'artifact' as const, sourceRef: `vault-sim (${sim.ran ? sim.compiler : 'not run'}): ${sourceRef} — ${claim}` });
function check(id: string, claim: string, sourceRef: string, fn: () => void) {
  if (!sim.ran) notRun(meta(id, claim, sourceRef), [sim.reason ?? 'the simulation did not run', sim.output].filter(Boolean).join('\n'));
  else proves(meta(id, claim, sourceRef), fn);
}
/** The group's rows: exactly the numbers 1 to `n`, every one correct. */
function allCorrect(pattern: RegExp, n: number) {
  const rows = (sim.rows ?? []).filter(r => pattern.test(r.scenario));
  assert.deepEqual(rows.map(r => Number(pattern.exec(r.scenario)![1])), Array.from({ length: n }, (_, i) => i + 1), `every row was printed: ${rows.map(r => r.scenario).join(', ')}`);
  assert.deepEqual(rows.filter(r => !r.correct).map(r => `${r.scenario}: ${r.why}`), []);
}

check('the_swift_rules_and_the_js_rules_answer_every_case_the_same', 'addresses, redirects, headers, keys, redaction and the whole-call check are one set of rules in both languages', 'R1 to R9 (VaultRules.swift, vault-rules.mjs)', () => allCorrect(/^R(\d+)-/, 9));
check('the_shipped_program_keeps_a_key_and_uses_it_only_at_its_provider', 'the app over its own pipes: the key goes in once, only its last four come back, no other host or redirect gets it, nothing it writes holds it', 'app-V1 to app-V15 (BrokerCore, VaultRules, VaultNet, VaultModule; tests/support/vault/drive.mjs)', () => allCorrect(/^app-V(\d+)-/, 15));
check('the_stand_in_is_held_to_the_same_list_as_the_program', 'fixture-vault.mjs passes every scenario the program passes, so it is no kinder than the app', 'fixture-V1 to fixture-V15 (fixture-vault.mjs)', () => allCorrect(/^fixture-V(\d+)-/, 15));

finishEvidenceSuite('v6.8.8.13 session 1 A1 (LocAI Vault, simulated): the Swift rules equal the JS rules; the shipped program and its stand-in keep a key, send it only to its provider and never write it out');
