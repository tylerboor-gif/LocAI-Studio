// v6.8.6.6 corrective: preparing Pocket runs a short silent generation, so the first real reply does not pay the
// one-time initialization (the owner's first reply fell back with slow-first-audio while "warm"). Fixture twin models the cost.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createPocketService } from '../../scripts/locai-pocket-service.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const make = (behave = 'cold-first-gen') => createPocketService({ selfRoot: process.cwd(), envValue: (k: string) => k === 'LOCAI_POCKET_FIXTURE' ? '1' : k === 'LOCAI_POCKET_FIXTURE_BEHAVE' ? behave : undefined });
const firstChunk = async (svc: ReturnType<typeof make>, text: string) => {
  const info: { receipt?: Record<string, unknown> } = {}; const t0 = Date.now(); let first = -1;
  await svc.synthesize({ voiceId: 'pocket:jean', text }, () => { if (first < 0) first = Date.now() - t0; }, undefined, info);
  return { first, receipt: info.receipt };
};

await provesAsync({ claim: ['v6866.pocket.first_reply_not_cold'], id: 'v6866.pocket.warmup_in_prepare', evidence: ['production-behavior'], sourceRef: 'locai-pocket-service warm() → backend.load runs one silent generation' }, async () => {
  // Without the warm-up the first sentence pays the initialization (the symptom).
  const cold = make('cold-first-gen,no-warmup');   // the pre-fix behavior: prepare loads, never generates
  await cold.warm('pocket:jean');
  const coldFirst = await firstChunk(cold, 'Hello there, this is the first reply.');
  assert.ok(coldFirst.first > 1500, `a prepared-but-never-generated worker makes the first sentence slow (${coldFirst.first} ms): the symptom this test guards`);
  // Prepared: the warm-up ran inside prepare, so the first real reply is as fast as the second.
  const svc = make();
  const w = await svc.warm('pocket:jean') as { ok: boolean; warmupMs: number | null };
  assert.equal(w.ok, true); assert.ok(typeof w.warmupMs === 'number', 'prepare reports its silent warm-up time');
  assert.equal((await svc.status()).lastWarm?.warmupMs, w.warmupMs);
  const a = await firstChunk(svc, 'Hello there, this is the first reply.');
  const b = await firstChunk(svc, 'And this is the second reply.');
  assert.ok(a.first < 600, `first real reply after prepare starts fast (${a.first} ms)`);
  assert.ok(Math.abs(a.first - b.first) < 300, `first and second replies are alike (${a.first} vs ${b.first} ms)`);
  assert.equal(a.receipt?.warmAtEnqueue, true);
  // The warm-up is silent: nothing was played or recorded as a reply.
  assert.equal((await svc.status()).receipts.filter((r: { purpose?: string }) => r.purpose === 'warmup').length, 0);
});

await provesAsync({ claim: ['v6866.pocket.worker_warmup_discarded'], id: 'v6866.pocket.worker_warmup_source', evidence: ['source-structure'], sourceRef: 'scripts/locai-pocket-worker.py warm_up()' }, async () => {
  const py = readFileSync('scripts/locai-pocket-worker.py', 'utf8');
  assert.match(py, /def warm_up\(voice\)/);
  assert.match(py, /ms = load_voice\(voice, b\.get\("prompt"\)\)\s+warm_ms = warm_up\(voice\)/, 'the warm-up runs inside /load, under the generation lock');
  assert.doesNotMatch(py.slice(py.indexOf('def warm_up'), py.indexOf('def to_pcm16')), /_line\(|wfile/, 'the warm-up never sends or plays its audio');
  assert.match(py, /state\["warmed"\] = set\(\)/, 'an unload forgets that it was warmed');
});

finishEvidenceSuite('v6.8.6.6 corrective: Pocket silent warm-up in prepare');
