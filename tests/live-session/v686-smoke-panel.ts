// v6.8.6 Gate S — the TEMPORARY smoke checks themselves, run against the fixture launcher so the panel's code is known
// to work before the owner runs it on the Mac. Fixture results here are NOT owner-Mac evidence. Removed in Gate H.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { SMOKE_CHECKS, buildSmokeReport, type SmokeResult } from '../../src/utils/tai/smoke686';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1', LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: 'cloud-slow' } as Record<string, string>)[k], platform: 'linux' });
const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
setNativeTransportForTests(((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
try {
  await provesAsync({ claim: undefined as never, id: 'v686.s.checks_run_against_the_fixture', evidence: ['production-callsite'], sourceRef: 'smoke686 SMOKE_CHECKS → launcher → fixture twins', detail: 'fixture only; not owner-Mac evidence' }, async () => {
    const want: Record<string, string> = { 'shortcuts-folder': 'pass', 'apple-cloud': 'pass', macgpt: 'pass', 'failure-handling': 'pass', cancel: 'pass', escalation: 'pass', 'apple-context': 'pass', 'retained-state': 'pass', 'native-build': 'fail' };
    const results: SmokeResult[] = [];
    for (const [id, status] of Object.entries(want)) {
      const c = SMOKE_CHECKS.find(x => x.id === id)!;
      const o = await c.run({ signal: new AbortController().signal, log: () => {} });
      results.push({ id, title: c.title, ms: 0, at: 0, ...o });
      assert.equal(o.status, status, `${id}: ${o.reason} ${JSON.stringify(o.diagnostics).slice(0, 300)}`);
    }
    assert.match(results.find(r => r.id === 'native-build')!.reason, /fixture mode/, 'never a pass off the Mac');
    const report = await buildSmokeReport(results);
    const text = JSON.stringify(report);
    assert.equal(report.schema, 'locai-v686-smoke/1'); assert.doesNotMatch(text, /data:image/);
    assert.doesNotMatch(text, /"(name|label|uid|inputUID|systemDefault|systemDefaultBefore|systemDefaultAfter)":"(?!\[device)/, 'device names and ids are scrubbed');
    assert.equal(SMOKE_CHECKS.length, 14, 'the plan’s 14 checks');
  });
} finally { setNativeTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); }
finishEvidenceSuite('v6.8.6 Gate S smoke checks against the fixture (temporary)');
