// v6.8.8.13 session 3: the rebuild proof for Ty's Mac (vault-proof.mjs), its steps in order.
// REAL: proveRebuild, changingRun, changedBuildArgs, verdict, the providers' list (vault-rules.mjs), report.json on disk in a temp root.
// STAND-IN: the build, LocAI Vault's client and the command runner are injected, so no Swift, no Keychain, no provider. Made-up keys only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { outDirFor } from './build.mjs';
import { changedBuildArgs, changingRun, proveRebuild, verdict } from './vault-proof.mjs';
import { VAULT_PROVIDERS, VAULT_PROVIDER_IDS } from './vault-rules.mjs';

/** One Mac, faked: what was done, in order. */
function mac({ has = [], failBuild = 0, setThrows = false, proxyThrows = null, removeThrows = false, hashes = ['aaa', 'bbb', 'aaa'] } = {}) {
  const selfRoot = mkdtempSync(join(tmpdir(), 'locai-proof-test-')), report = join(outDirFor(selfRoot), 'report.json');
  mkdirSync(outDirFor(selfRoot), { recursive: true }); writeFileSync(report, '{"spellings":"all four apps"}');
  const steps = [], commands = [], said = [], keys = new Map(has.map((id) => [id, 'his-own'])), proofs = [];
  let builds = 0;
  const run = async (cmd, args) => { commands.push({ build: builds, cmd, args }); const at = args.indexOf('-sectcreate'); if (at >= 0) proofs.push(args[args.indexOf('__locai_proof') + 2]); return { code: 0 }; };
  const build = async ({ force, apps, run: r }) => {
    const n = ++builds;
    steps.push(`build ${n}`);
    assert.equal(force, true); assert.deepEqual(apps, ['vault']);
    await r('swiftc', ['-version']); await r('swiftc', ['-O', '-o', 'out', 'Main.swift']); await r('codesign', ['-o', 'x']);
    for (const c of commands.filter((c) => c.build === n)) { const at = c.args.indexOf('__locai_proof'); if (at >= 0) assert.ok(existsSync(c.args[at + 2]), 'the extra bytes are on disk while the compile runs'); }
    writeFileSync(report, '{"spellings":"the Vault only"}');
    if (n === failBuild) return { ok: false, apps: { vault: { error: 'no compiler' } } };
    return { ok: true, apps: { vault: { codesignDetails: ['Identifier=local.locai.vault', `CDHash=${hashes[n - 1]}`] } }, toolchain: { signing: { identity: 'LocAI Local Code Signing' } } };
  };
  const client = () => ({
    status: async () => { steps.push('status'); return { signingMode: 'self-signed', providers: Object.fromEntries(VAULT_PROVIDER_IDS.map((id) => [id, { configured: keys.has(id) }])) }; },
    set: async (id, key) => { steps.push(`set ${id}`); keys.set(id, key); if (setThrows) throw Object.assign(new Error('refused'), { code: 'keychain' }); },
    proxy: async (a) => { steps.push(`use ${a.provider} ${a.url}`); if (proxyThrows) throw Object.assign(new Error('x'), { code: proxyThrows }); return { status: 401 }; },
    remove: async (id) => { steps.push(`remove ${id}`); if (removeThrows) throw Object.assign(new Error('no'), { code: 'keychain' }); keys.delete(id); },
    stop: async () => { steps.push('stop'); },
  });
  const prove = (platform = 'darwin') => proveRebuild({ selfRoot, say: (s) => said.push(s), build, client, runImpl: run, platform });
  return { prove, steps, commands, said, keys, proofs, report: () => readFileSync(report, 'utf8'), words: () => said.join('\n'), done: () => rmSync(selfRoot, { recursive: true, force: true }) };
}
const SLOT = [...VAULT_PROVIDER_IDS].reverse().find((id) => id !== 'alibaba');
const USE = (id) => `use ${id} https://${VAULT_PROVIDERS[id].hosts[0]}/v1/models`;

test('the order: build, save a made-up key, build it changed, use the key, remove it, build it as it was', async () => {
  const m = mac();
  try {
    const r = await m.prove();
    assert.deepEqual({ ran: r.ran, code: r.code, different: r.different, selfSigned: r.selfSigned }, { ran: true, code: 'used', different: true, selfSigned: true });
    assert.deepEqual(m.steps.filter((s) => s !== 'stop'), ['build 1', 'status', `set ${SLOT}`, 'build 2', USE(SLOT), `remove ${SLOT}`, 'status', 'build 3']);
    assert.ok(m.steps.indexOf('stop') < m.steps.indexOf('build 2'), 'the first app is stopped before it is built over');
    assert.equal(m.keys.size, 0, 'the made-up key is gone');
    /* the extra linker arguments: on the changed build's one compile that makes the program, and nowhere else */
    const changed = m.commands.filter((c) => c.args.includes('-sectcreate'));
    assert.deepEqual(changed.map((c) => [c.build, c.cmd]), [[2, 'swiftc']]);
    assert.deepEqual(changed[0].args, [...changedBuildArgs(m.proofs[0]), '-O', '-o', 'out', 'Main.swift']);
    assert.equal(existsSync(m.proofs[0]), false, 'the temp file is removed');
    assert.equal(m.report(), '{"spellings":"all four apps"}', 'report.json as it was');
    assert.ok(!m.words().includes('made-up-'), 'the made-up key itself is not printed');
  } finally { m.done(); }
});

test('a place with a key of his is never used', async () => {
  const taken = [...VAULT_PROVIDER_IDS].reverse().filter((id) => id !== 'alibaba').slice(0, 3);
  const m = mac({ has: taken });
  try {
    await m.prove();
    const slot = m.steps.find((s) => s.startsWith('set ')).slice(4);
    assert.ok(!taken.includes(slot) && slot !== 'alibaba', slot);
    assert.deepEqual([...m.keys.keys()].sort(), [...taken].sort(), 'his keys are as they were');
    assert.ok([...m.keys.values()].every((k) => k === 'his-own'));
  } finally { m.done(); }
  const full = mac({ has: VAULT_PROVIDER_IDS.filter((id) => id !== 'alibaba') });
  try {
    assert.deepEqual(await full.prove(), { ran: false });
    assert.ok(!full.steps.some((s) => /^(set|remove|use)/.test(s)));
    assert.match(full.words(), /Nothing was done/);
    assert.equal(full.report(), '{"spellings":"all four apps"}');
  } finally { full.done(); }
});

test('the made-up key is removed and the ordinary build put back also when the use fails or something throws', async () => {
  const refused = mac({ proxyThrows: 'keychain' });
  try {
    assert.equal((await refused.prove()).code, 'keychain');
    assert.match(refused.words(), /did not let the new build use the key/);
    assert.equal(refused.keys.size, 0); assert.equal(refused.steps.at(-1), 'build 3');
  } finally { refused.done(); }
  const saving = mac({ setThrows: true });
  try {
    await assert.rejects(saving.prove(), /refused/);
    assert.equal(saving.keys.size, 0);
    assert.ok(!saving.steps.includes('build 2') && !saving.steps.includes('build 3'), 'nothing was changed, so nothing is built again');
    assert.equal(saving.report(), '{"spellings":"all four apps"}');
  } finally { saving.done(); }
  const broken = mac({ failBuild: 2 });
  try {
    await assert.rejects(broken.prove(), /did not build \(changed\): no compiler/);
    assert.equal(broken.keys.size, 0);
    assert.ok(broken.steps.includes('build 3'), 'the ordinary build is made again');
    assert.equal(broken.report(), '{"spellings":"all four apps"}');
  } finally { broken.done(); }
  const stuck = mac({ removeThrows: true });
  try {
    await stuck.prove();
    assert.match(stuck.words(), new RegExp(`could not be removed \\(keychain\\).*delete “LocAI ${SLOT} key”`));
    assert.ok(stuck.steps.includes('build 3'));
  } finally { stuck.done(); }
});

test('two builds with one code hash are said to prove nothing', async () => {
  const m = mac({ hashes: ['same', 'same', 'same'] });
  try {
    assert.equal((await m.prove()).different, false);
    assert.match(m.words(), /same code hash, so this proves nothing/);
  } finally { m.done(); }
});

test('not on a Mac: nothing is built, saved or removed', async () => {
  const m = mac();
  try {
    assert.deepEqual(await m.prove('linux'), { ran: false });
    assert.deepEqual([m.steps, m.commands], [[], []]);
    assert.match(m.words(), /runs on the Mac/);
  } finally { m.done(); }
});

test('changingRun passes everything else through; the verdicts', async () => {
  const seen = [];
  const run = changingRun(async (...a) => { seen.push(a); return 1; }, '/p');
  await run('swiftc', ['-version'], { timeout: 1 }); await run('codesign', ['-o', 'y']); await run('swiftc', ['-o', 'y'], { cwd: 'c' });
  assert.deepEqual(seen, [['swiftc', ['-version'], { timeout: 1 }], ['codesign', ['-o', 'y'], undefined], ['swiftc', [...changedBuildArgs('/p'), '-o', 'y'], { cwd: 'c' }]]);
  assert.match(verdict({ code: 'used', ms: 100 }), /at once/);
  assert.match(verdict({ code: 'used', ms: 9000 }), /probably asked you/);
  assert.match(verdict({ code: 'network', ms: 1 }), /still a yes/);
  assert.match(verdict({ code: 'deadline', ms: 1 }), /did not get that far \(deadline\)/);
});
