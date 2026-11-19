// v6.8.7.5 Gate 6b, B1 (F10) — delete the provider's copy once LocAI has the result. Substituted transports only; $0.
// A failed delete is recorded and shown as "provider copy not deleted"; it is never hidden and never retried.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runProviderExecution } from '../../src/utils/providerExecution';
import { providerCopiesOf, deletePathFor, deleteProviderCopies, deleteCopiesAfterUse, deleteRetiredRuntime, providerCopyLine, type ProviderCopyRecord } from '../../src/utils/providerCopy';
import { idbGetStrict } from '../../src/utils/idb';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });

try {
  await provesAsync({ claim: undefined as never, id: 'v6875.gate6b.copies_per_environment', evidence: 'production-behavior', sourceRef: 'providerCopiesOf / deletePathFor' }, async () => {
    const ids = { responseId: 'resp_1', runtimeId: 'rt_1', interactionId: 'int_1', environmentRef: 'env_1', fileIds: ['file_1'] };
    assert.deepEqual(providerCopiesOf('openai-shell', ids).map(deletePathFor), ['/responses/resp_1', '/containers/rt_1']);
    assert.deepEqual(providerCopiesOf('anthropic-managed', ids).map(deletePathFor), ['/sessions/rt_1', '/files/file_1', '/environments/env_1']);
    assert.deepEqual(providerCopiesOf('gemini-antigravity', ids).map(deletePathFor), ['/interactions/int_1', '/environments/rt_1:delete']);
    assert.deepEqual(providerCopiesOf('openai-shell', ids, false).map(deletePathFor), ['/responses/resp_1'], 'a reused scope keeps its runtime');
    assert.deepEqual(providerCopiesOf('gemini-antigravity', ids, false), [], 'Gate 7 item 0: the stored interaction is part of the runtime');
    assert.deepEqual(providerCopiesOf('xai-code', ids), [], 'no hosted copy to delete');
  });

  await provesAsync({ claim: undefined as never, id: 'v6875.gate6b.failed_delete_recorded_not_retried', evidence: ['wire-request', 'production-behavior'], sourceRef: 'deleteProviderCopies on a substituted transport' }, async () => {
    const sent: string[] = [];
    const answers: Record<string, number | Error> = { '/sessions/s1': 200, '/files/f1': 404, '/environments/e1': 500 };
    const rec = await deleteProviderCopies('anthropic-managed', providerCopiesOf('anthropic-managed', { runtimeId: 's1', fileIds: ['f1', 'f2'], environmentRef: 'e1' }), async path => {
      sent.push(path); const a = answers[path]; if (a instanceof Error) throw a; if (a == null) throw new TypeError('socket closed'); return a;
    });
    assert.deepEqual(sent, ['/sessions/s1', '/files/f1', '/files/f2', '/environments/e1'], 'one call per copy, none repeated');
    assert.equal(rec.deleted, 2, '2xx and 404 (already gone) count as deleted');
    assert.equal(rec.notDeleted, 2);
    const line = providerCopyLine(rec)!;
    assert.match(line, /^Provider copy not deleted: /);
    assert.match(line, /Claude uploaded file f2 \(socket closed\)/);
    assert.match(line, /Claude managed environment e1 \(HTTP 500\)/);
    assert.equal(providerCopyLine({ ...rec, attempts: rec.attempts.filter(a => a.deleted) }), null, 'nothing is shown when every copy is gone');
  });

  /* v6.8.7.5 Gate 7 item 0 — replaces the 6b proof that expected the stored interaction deleted after each run. That
     fixture kept answering GET for an interaction it had just been told to delete, so it hid the fault: the next run in
     the environment continues from that interaction (previous_interaction_id) and checks it exists first. This fixture
     forgets what is deleted, as a provider does. */
  await provesAsync({ claim: undefined as never, id: 'v6875.gate7.antigravity_second_run_continues', evidence: ['production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'runProviderExecution (Antigravity): two runs in one environment; the interaction is deleted with the runtime, not after each run' }, async () => {
    const calls: Array<{ url: string; method: string; body?: Record<string, unknown> }> = [];
    const gone = new Set<string>(); let n = 0, environments = 0, imported = 0, environmentStale = false, deleteStatus = 200;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input), method = init?.method ?? 'GET';
      calls.push({ url, method, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
      const tail = url.split('/').pop()!;
      if (method === 'DELETE') { if (deleteStatus < 300) gone.add(tail); return json({}, deleteStatus); }
      if (url.endsWith('/interactions')) { n++; const fresh = typeof calls.at(-1)!.body!.environment !== 'string'; if (fresh) environments++; return json({ id: `int_${n}`, environment_id: `env_${environments}`, status: 'completed', usage: { total_input_tokens: 20, total_output_tokens: 4 }, outputs: [{ type: 'text', text: 'Done' }] }); }
      if (/\/environments\/env_\d+$/.test(url)) return environmentStale && tail === 'env_1' ? json({}, 404) : gone.has(tail) ? json({}, 404) : json({ id: tail, status: 'active' });
      if (/\/interactions\/int_\d+$/.test(url)) return gone.has(tail) ? json({}, 404) : json({ id: tail, status: 'completed' });
      if (url.includes('/files/') && method === 'PUT') return json({});
      if (url.includes('/files?recursive')) return json({ files: [{ type: 'FILE', path: '/workspace/output.txt', mime_type: 'text/plain' }] });
      if (url.includes('alt=media')) return new Response('Exact text output');
      throw new Error(`Unexpected fixture wire ${method} ${url}`);
    }) as typeof fetch;
    const copies: ProviderCopyRecord[] = [], statuses: string[] = [];
    const request = { config: { allowUnknownCost: true, environmentId: 'gemini-antigravity' }, provider: 'gemini' as const, model: 'gemini-3.8-flash', key: 'fixture', surface: 'roundtable' as const, scopeId: 'copy-fixture', actionId: 'copy-1', prompt: 'Produce output.txt', system: '', files: [{ name: 'source.txt', text: 'Source' }], requiredOutputs: ['output.txt'], signal: new AbortController().signal,
      importFiles: async () => { imported++; }, onProviderCopy: (rec: ProviderCopyRecord) => copies.push(rec), onStatus: (s: string) => statuses.push(s) };
    const posts = () => calls.filter(c => c.method === 'POST' && c.url.endsWith('/interactions'));
    const deletes = () => calls.filter(c => c.method === 'DELETE').map(c => c.url);

    const first = await runProviderExecution(request);
    assert.equal(first.status, 'completed'); assert.equal(imported, 1);
    assert.deepEqual(deletes(), [], 'nothing is deleted after a completed Antigravity run: the interaction is the runtime\'s history');
    assert.equal(first.providerCopy, undefined);

    const second = await runProviderExecution({ ...request, actionId: 'copy-2' });
    assert.equal(second.status, 'completed'); assert.equal(imported, 2);
    assert.equal(posts().length, 2);
    assert.equal(posts()[1].body!.environment, 'env_1', 'the second run reuses the environment');
    assert.equal(posts()[1].body!.previous_interaction_id, 'int_1', 'and continues from the first run');
    assert.equal(environments, 1, 'no second environment was made');
    assert.ok(!statuses.some(s => /stale runtime discarded/.test(s)), 'the runtime was not retired between the runs');
    assert.deepEqual(deletes(), []);

    /* The provider reports the environment gone: LocAI retires the runtime and deletes what it left, every stored
       interaction included. A failed delete is shown and saved with the retired record; it is not retried. */
    environmentStale = true; deleteStatus = 500;
    const third = await runProviderExecution({ ...request, actionId: 'copy-3' });
    assert.equal(third.status, 'completed', 'a failed delete never turns a delivered result into a failure');
    assert.deepEqual(deletes(), ['/gemini/v1beta/interactions/int_2', '/gemini/v1beta/interactions/int_1', '/gemini/v1beta/environments/env_1:delete'], 'one DELETE per copy of the retired runtime');
    assert.equal(copies.at(-1)?.notDeleted, 3);
    assert.ok(statuses.some(s => /^Provider copy not deleted: Gemini stored interaction int_2 \(HTTP 500\)/.test(s)), 'shown');
    assert.equal(posts()[2].body!.previous_interaction_id, undefined, 'the fresh runtime starts clean');
    assert.equal(environments, 2);
  });

  /* The per-run copy that IS deleted after use: OpenAI's stored response. The hook providerExecution calls after
     "deliverables saved to LocAI", on a substituted transport. */
  await provesAsync({ claim: undefined as never, id: 'v6875.gate6b.delete_after_result_on_the_wire', evidence: ['wire-request', 'production-behavior'], sourceRef: 'deleteCopiesAfterUse (OpenAI stored response; failure shown and saved; Antigravity has no per-run copy)' }, async () => {
    const sent: string[] = [], shown: string[] = [], reported: ProviderCopyRecord[] = [];
    const ids = { responseId: 'resp_7', runtimeId: 'cntr_7', interactionId: 'int_7' };
    const ok = await deleteCopiesAfterUse('openai-shell', ids, async p => { sent.push(p); return 200; }, { deliveryKey: 'execution-output:hub:copy-openai:a1', stateKey: 's', warn: l => shown.push(l), report: r => reported.push(r) });
    assert.deepEqual(sent, ['/responses/resp_7'], 'the stored response; the container stays for this scope\'s next turn');
    assert.equal(ok?.deleted, 1); assert.deepEqual(shown, []);
    const bad = await deleteCopiesAfterUse('openai-shell', ids, async p => { sent.push(p); return 500; }, { deliveryKey: 'execution-output:hub:copy-openai:a2', stateKey: 's', warn: l => shown.push(l), report: r => reported.push(r) });
    assert.equal(bad?.notDeleted, 1);
    assert.match(shown[0], /^Provider copy not deleted: OpenAI stored response resp_7 \(HTTP 500\)/);
    assert.equal(JSON.parse(String(await idbGetStrict('execution-output:hub:copy-openai:a2:provider-copy'))).attempts[0].deleted, false, 'recorded beside the delivery');
    assert.equal(sent.length, 2, 'the failed delete was not retried');
    assert.equal(await deleteCopiesAfterUse('gemini-antigravity', ids, async p => { sent.push(p); return 200; }, { deliveryKey: 'k', stateKey: 's', warn: l => shown.push(l), report: r => reported.push(r) }), null);
    assert.equal(sent.length, 2, 'Antigravity: nothing is deleted after a run');
  });

  await provesAsync({ claim: undefined as never, id: 'v6875.gate6b.retired_runtime_deleted', evidence: ['wire-request', 'production-behavior'], sourceRef: 'deleteRetiredRuntime (the stale / ambiguous-dispatch retirement path)' }, async () => {
    const sent: string[] = [], shown: string[] = [], reported: ProviderCopyRecord[] = [];
    const rec = await deleteRetiredRuntime('openai-shell', { id: 'cntr_9' }, async p => { sent.push(p); return 503; }, r => reported.push(r), l => shown.push(l));
    assert.deepEqual(sent, ['/containers/cntr_9']);
    assert.equal(rec?.notDeleted, 1); assert.equal(reported.length, 1);
    assert.match(shown[0], /Provider copy not deleted: OpenAI container cntr_9 \(HTTP 503\)/);
  });
} finally { finishEvidenceSuite('v6875-gate6b provider copy'); }
