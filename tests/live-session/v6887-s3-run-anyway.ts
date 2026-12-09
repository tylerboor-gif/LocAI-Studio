// v6.8.8.7 session 3, Gate F3 (page side): "Run it anyway". The plan carries what the launcher said (overridable, its line);
// overridePccCalls and endPccOverride talk to the launcher's /tai/pcc/override routes and never throw; the replay ends its
// 'replay' grant however it ends (finished, stopped, thrown) and only when it was run anyway; the check-up's start sends
// override only when asked. Stand-in transports, made-up numbers, fixed clock. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { planPccCalls, overridePccCalls, endPccOverride, setPccAccountTransportForTests, resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { runConversationReplay, replayCalls, type ReplayDeps } from '../../src/utils/tai/telemetry/replay';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { evalsRun, setInsightsTransportForTests } from '../../src/utils/tai/insights/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
/** A launcher stand-in that records each request. */
function launcher(answer: (url: string, body: any) => Response) {
  const seen: Array<{ url: string; body: any }> = [];
  const f = (async (url: string, init?: RequestInit) => { const body = init?.body ? JSON.parse(String(init.body)) : null; seen.push({ url: String(url), body }); return answer(String(url), body); }) as unknown as typeof fetch;
  return { seen, f };
}

await provesAsync({ ...C, id: 'v6887.s3.f3.the_plan_keeps_what_makes_it_overridable_and_nothing_when_it_is_not', sourceRef: 'pccAccount.ts planPccCalls' }, async () => {
  const over = { allowed: false, why: 'check-budget', line: 'Nothing was sent.', overridable: true, overrideLine: 'Run it anyway: it would spend 12 calls of Apple\'s private cloud and leave conversation about 90 of about 140.', leftAfter: 90 };
  let l = launcher(() => json(over)); setPccAccountTransportForTests(l.f);
  try {
    assert.deepEqual(await planPccCalls({ purpose: 'checkup', planned: 12 }), { allowed: false, why: 'check-budget', line: 'Nothing was sent.', overridable: true, overrideLine: over.overrideLine, leftAfter: 90 });
    l = launcher(() => json({ allowed: false, why: 'limited', line: 'At its limit.' })); setPccAccountTransportForTests(l.f);
    const limited = await planPccCalls({ purpose: 'checkup', planned: 12 });
    assert.deepEqual(limited, { allowed: false, why: 'limited', line: 'At its limit.' }); assert.ok(!('overridable' in limited!), 'a limit has no way round it');
    l = launcher(() => json({ allowed: false, why: 'reserve', line: 'x', overridable: 'yes', overrideLine: 'y' })); setPccAccountTransportForTests(l.f);
    assert.ok(!('overridable' in (await planPccCalls({ purpose: 'probe', planned: 1 }))!), 'only a real true counts');
  } finally { setPccAccountTransportForTests(null); resetPccAccountForTests(); }
});

await provesAsync({ ...C, id: 'v6887.s3.f3.override_and_its_end_post_to_the_launcher_and_never_throw', sourceRef: 'pccAccount.ts overridePccCalls, endPccOverride' }, async () => {
  const l = launcher((url) => (url.endsWith('/override') ? json({ granted: true, why: null, line: 'Running it anyway, on your word: up to 28 calls.' }) : json({ ended: true })));
  setPccAccountTransportForTests(l.f);
  try {
    assert.deepEqual(await overridePccCalls({ kind: 'replay', planned: 28 }), { granted: true, why: null, line: 'Running it anyway, on your word: up to 28 calls.' });
    await endPccOverride('replay');
    assert.deepEqual(l.seen.map(s => [s.url, s.body]), [['/launcher/tai/pcc/override', { kind: 'replay', planned: 28 }], ['/launcher/tai/pcc/override/end', { kind: 'replay' }]]);
    setPccAccountTransportForTests(launcher(() => json({ granted: false, why: 'limited', line: 'At its limit.' })).f);
    assert.deepEqual(await overridePccCalls({ kind: 'checkup', planned: 3 }), { granted: false, why: 'limited', line: 'At its limit.' });
    setPccAccountTransportForTests(launcher(() => new Response('{}', { status: 503 })).f); assert.equal(await overridePccCalls({ kind: 'probe', planned: 1 }), null, 'a launcher that does not answer is null');
    setPccAccountTransportForTests((async () => { throw new Error('down'); }) as typeof fetch);
    assert.equal(await overridePccCalls({ kind: 'probe', planned: 1 }), null); await endPccOverride('probe');   // neither throws
    setPccAccountTransportForTests(launcher(() => json({ nothing: 1 })).f); assert.equal(await overridePccCalls({ kind: 'probe', planned: 1 }), null, 'an answer with no verdict is null');
  } finally { setPccAccountTransportForTests(null); resetPccAccountForTests(); }
});

const SINCE = 1_000_000;
const deps = (ended: string[], run?: () => Promise<unknown>): ReplayDeps => ({ now: () => SINCE, putRow: async () => undefined, flush: async () => undefined, turns: async () => ({ turns: [] }), closeErrand: async () => undefined, memories: async () => [], removeMemory: async () => true, ownerName: 'Madeup Person',
  endOverride: (async (k: string) => { ended.push(k); }) as never,
  run: (async () => (run ? run() : { state: 'finished', done: 28, total: 28 })) as never });
await provesAsync({ ...C, id: 'v6887.s3.f3.the_replay_ends_its_grant_however_it_ends_and_only_when_run_anyway', sourceRef: 'telemetry/replay.ts runConversationReplay (override)' }, async () => {
  try {
    let ended: string[] = [];
    await runConversationReplay({ override: true, deps: deps(ended) }); assert.deepEqual(ended, ['replay'], 'finished: the grant ends');
    ended = []; await runConversationReplay({ override: true, deps: deps(ended, async () => ({ state: 'stopped', done: 3, total: 28 })) }); assert.deepEqual(ended, ['replay'], 'stopped: it ends');
    ended = []; await assert.rejects(runConversationReplay({ override: true, deps: deps(ended, async () => { throw new Error('the run failed'); }) }), /the run failed/); assert.deepEqual(ended, ['replay'], 'thrown: it ends');
    ended = []; await runConversationReplay({ deps: deps(ended) }); assert.deepEqual(ended, [], 'a run that was not run anyway has no grant to end');
    ended = []; await runConversationReplay({ override: false, arrangement: 'deep-first', deps: deps(ended) }); assert.deepEqual(ended, []);
    assert.ok(replayCalls('deep-first') > 0);
  } finally { setArrangementForRun(null); }
});

await provesAsync({ ...C, id: 'v6887.s3.f3.the_checkups_start_sends_override_only_when_asked', sourceRef: 'insights/client.ts evalsRun' }, async () => {
  const posted: any[] = [];
  setInsightsTransportForTests((async (url: string, init?: RequestInit) => { if (String(url).endsWith('/tai/evals/run')) posted.push(JSON.parse(String(init?.body))); return json({ runId: 'r1', state: 'running' }); }) as unknown as typeof fetch);
  try {
    await evalsRun({ skillIds: ['carries-conversation'], subjects: ['apple'], size: 'quick' });
    await evalsRun({ skillIds: ['carries-conversation'], subjects: ['apple'], size: 'quick', override: true });
    assert.equal('override' in posted[0], false); assert.equal(posted[1].override, true);
  } finally { setInsightsTransportForTests(null); }
});

finishEvidenceSuite('v6887-s3-run-anyway');
