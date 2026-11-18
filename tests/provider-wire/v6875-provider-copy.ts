// v6.8.7.5 Gate 6b, B1 (F10) — delete the provider's copy once LocAI has the result. Substituted transports only; $0.
// A failed delete is recorded and shown as "provider copy not deleted"; it is never hidden and never retried.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runProviderExecution } from '../../src/utils/providerExecution';
import { providerCopiesOf, deletePathFor, deleteProviderCopies, deleteRetiredRuntime, providerCopyLine, type ProviderCopyRecord } from '../../src/utils/providerCopy';
import { idbGetStrict } from '../../src/utils/idb';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });

try {
  await provesAsync({ claim: undefined as never, id: 'v6875.gate6b.copies_per_environment', evidence: 'production-behavior', sourceRef: 'providerCopiesOf / deletePathFor' }, async () => {
    const ids = { responseId: 'resp_1', runtimeId: 'rt_1', interactionId: 'int_1', environmentRef: 'env_1', fileIds: ['file_1'] };
    assert.deepEqual(providerCopiesOf('openai-shell', ids).map(deletePathFor), ['/responses/resp_1', '/containers/rt_1']);
    assert.deepEqual(providerCopiesOf('anthropic-managed', ids).map(deletePathFor), ['/sessions/rt_1', '/files/file_1', '/environments/env_1']);
    assert.deepEqual(providerCopiesOf('gemini-antigravity', ids).map(deletePathFor), ['/interactions/int_1', '/environments/rt_1']);
    assert.deepEqual(providerCopiesOf('openai-shell', ids, false).map(deletePathFor), ['/responses/resp_1'], 'a reused scope keeps its runtime');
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

  await provesAsync({ claim: undefined as never, id: 'v6875.gate6b.delete_after_result_on_the_wire', evidence: ['production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'runProviderExecution (Antigravity) → deliverables saved → DELETE stored interaction; failure shown and saved' }, async () => {
    const calls: Array<{ url: string; method: string }> = [];
    let deleteStatus = 200, imported = 0;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input), method = init?.method ?? 'GET'; calls.push({ url, method });
      if (method === 'DELETE') return json({ deleted: deleteStatus < 300 }, deleteStatus);
      if (url.endsWith('/environments')) return json({ id: 'ag_environment' });
      if (url.includes('/environments/ag_environment/files/') && method === 'PUT') return json({});
      if (url.endsWith('/interactions')) return json({ id: 'ag_interaction', environment_id: 'ag_environment', status: 'completed', usage: { total_input_tokens: 20, total_output_tokens: 4 }, outputs: [{ type: 'text', text: 'Done' }] });
      if (url.endsWith('/ag_environment')) return json({ id: 'ag_environment', status: 'active' });
      if (url.endsWith('/ag_interaction')) return json({ id: 'ag_interaction', status: 'completed' });
      if (url.includes('/files?recursive')) return json({ files: [{ type: 'FILE', path: '/workspace/output.txt', mime_type: 'text/plain' }] });
      if (url.includes('alt=media')) return new Response('Exact text output');
      throw new Error(`Unexpected fixture wire ${method} ${url}`);
    }) as typeof fetch;
    const copies: ProviderCopyRecord[] = [], statuses: string[] = [];
    const request = { config: { allowUnknownCost: true, environmentId: 'gemini-antigravity' }, provider: 'gemini' as const, model: 'gemini-3.8-flash', key: 'fixture', surface: 'roundtable' as const, scopeId: 'copy-fixture', actionId: 'copy-1', prompt: 'Produce output.txt', system: '', files: [{ name: 'source.txt', text: 'Source' }], requiredOutputs: ['output.txt'], signal: new AbortController().signal,
      importFiles: async () => { imported++; }, onProviderCopy: (rec: ProviderCopyRecord) => copies.push(rec), onStatus: (s: string) => statuses.push(s) };
    const first = await runProviderExecution(request);
    assert.equal(first.status, 'completed'); assert.equal(imported, 1);
    const firstDelete = calls.findIndex(c => c.method === 'DELETE');
    assert.ok(firstDelete > calls.findLastIndex(c => c.url.includes('alt=media')), 'the copy is deleted only after LocAI has the output');
    assert.deepEqual(calls.filter(c => c.method === 'DELETE').map(c => c.url), ['/gemini/v1beta/interactions/ag_interaction'], 'the stored interaction; the environment stays for this scope\'s next turn');
    assert.equal(first.providerCopy?.deleted, 1);
    assert.equal(copies.at(-1)?.deleted, 1);
    deleteStatus = 500;
    const second = await runProviderExecution({ ...request, actionId: 'copy-2' });
    assert.equal(second.status, 'completed', 'a failed delete never turns a delivered result into a failure');
    assert.equal(second.providerCopy?.notDeleted, 1);
    assert.ok(statuses.some(s => /^Provider copy not deleted: Gemini stored interaction ag_interaction \(HTTP 500\)/.test(s)), 'shown');
    const saved = JSON.parse(String(await idbGetStrict('execution-output:roundtable:copy-fixture:copy-2:provider-copy')));
    assert.equal(saved.attempts[0].deleted, false, 'recorded beside the delivery');
    assert.equal(calls.filter(c => c.method === 'DELETE').length, 2, 'the failed delete was not retried');
  });

  await provesAsync({ claim: undefined as never, id: 'v6875.gate6b.retired_runtime_deleted', evidence: ['wire-request', 'production-behavior'], sourceRef: 'deleteRetiredRuntime (the stale / ambiguous-dispatch retirement path)' }, async () => {
    const sent: string[] = [], shown: string[] = [], reported: ProviderCopyRecord[] = [];
    const rec = await deleteRetiredRuntime('openai-shell', { id: 'cntr_9' }, async p => { sent.push(p); return 503; }, r => reported.push(r), l => shown.push(l));
    assert.deepEqual(sent, ['/containers/cntr_9']);
    assert.equal(rec?.notDeleted, 1); assert.equal(reported.length, 1);
    assert.match(shown[0], /Provider copy not deleted: OpenAI container cntr_9 \(HTTP 503\)/);
  });
} finally { finishEvidenceSuite('v6875-gate6b provider copy'); }
