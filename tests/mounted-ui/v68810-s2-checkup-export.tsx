// v6.8.8.10 session 2 (0.4) mounted: Check-up > Scoreboard > Latest results gives each finished Quick or Full check-up its own "Export CSV"
// beside its row (Ty 12-20: only "Export all", 3,857 rows across 35 runs), named with the brain it ran on and when it ran. The real
// CheckResults.tsx and InsightsSkills.tsx checkupRunFileName over made-up runs and a stand-in launcher fetch; the download is caught at the
// anchor. No model, no clock-dependent text (the expected name is built from the same Date).
// Proves: a finished row of each brain has a button data-sk-export-checkup={runId}, labelled Export CSV; a click asks the launcher for
// that run alone (kind=checkup, format=csv, run=<runId>) and downloads the file checkupRunFileName names; a stopped row has it too, a failed
// row never; the name uses the local profile (gemma4-e4b), else the brain id, in letters, digits, dots and dashes, with the local time.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { CheckResults } from '../../src/components/insights/CheckResults';
import { checkupRunFileName } from '../../src/components/insights/InsightsSkills';
import { setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import type { CheckRun } from '../../src/components/insights/useCheckRun';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const AT = new Date(2026, 10, 12, 9, 5, 0).getTime();   // local 2026-11-12 09:05, whatever the time zone
const two = (n: number) => String(n).padStart(2, '0');
const stamp = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}-${two(d.getMinutes())}`; };

const progress = (runId: string, state: string) => ({ runId, state, size: 'quick', engine: 'launcher', done: 2, total: 2, results: [{ skillId: 'web-faithfulness', subject: 'qwen', passed: 1, samples: 2, graded: null, engine: 'launcher' }] });
const runs = [
  { check: 'quick', brainId: 'local:gemma4-e4b', name: 'Gemma 4 E4B', at: AT, state: 'done', localModel: 'gemma4-e4b', checkup: progress('run-gemma', 'done') },
  { check: 'full', brainId: 'pcc', name: 'Private Cloud Compute', at: AT, state: 'stopped', checkup: progress('run-pcc', 'cancelled') },
  { check: 'quick', brainId: 'local:qwen3.5-4b', name: 'Qwen 3.5 4B', at: AT, state: 'failed', localModel: 'qwen3.5-4b', checkup: { ...progress('run-failed', 'failed'), reason: 'made-up reason' } },
];
const fake = (over: Partial<CheckRun> = {}) => ({ runs, lastCheckup: null, list: null, failed: null, running: false, ...over }) as unknown as CheckRun;
const mount = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

proves({ ...C, id: 'v68810.s2.checkup_export.the_file_name_names_the_brain_and_the_local_time', sourceRef: 'InsightsSkills.tsx checkupRunFileName' }, () => {
  assert.equal(checkupRunFileName({ brainId: 'local:gemma4-e4b', at: AT, localModel: 'gemma4-e4b' }), `locai-tia-checkup-gemma4-e4b-${stamp(AT)}.csv`);
  assert.match(checkupRunFileName({ brainId: 'local:gemma4-e4b', at: AT, localModel: 'gemma4-e4b' }), /^locai-tia-checkup-gemma4-e4b-\d{4}-\d{2}-\d{2}-\d{2}-\d{2}\.csv$/);
  assert.equal(checkupRunFileName({ brainId: 'pcc', at: AT }), `locai-tia-checkup-pcc-${stamp(AT)}.csv`, 'no local profile: the brain\'s own id');
  assert.equal(checkupRunFileName({ brainId: 'Paid: Some/Model 1!', at: AT }), `locai-tia-checkup-paid-some-model-1-${stamp(AT)}.csv`, 'letters, digits, dots and dashes only');
  assert.equal(checkupRunFileName({ brainId: '', at: AT }), `locai-tia-checkup-brain-${stamp(AT)}.csv`); assert.ok(checkupRunFileName({ brainId: 'x'.repeat(200), at: AT }).length < 100, 'bounded');
});

await provesAsync({ ...C, id: 'v68810.s2.checkup_export.each_finished_row_exports_its_own_run_by_name', sourceRef: 'CheckResults.tsx (data-sk-export-checkup), telemetry/client.ts downloadTelemetryExport' }, async () => {
  const asked: string[] = [], downloads: string[] = [];
  setTelemetryTransportForTests((async (u: RequestInfo | URL) => { asked.push(String(u)); return new Response('runId\nrun\n', { status: 200 }); }) as typeof fetch);
  const realCreate = URL.createObjectURL, realElement = document.createElement.bind(document);
  URL.createObjectURL = () => 'blob:made-up';
  document.createElement = ((tag: string, o?: ElementCreationOptions) => { const el = realElement(tag, o); if (tag === 'a') (el as HTMLAnchorElement).click = () => { downloads.push((el as HTMLAnchorElement).download); }; return el; }) as typeof document.createElement;   // the download is caught at the anchor
  const m = await mount(<CheckResults run={fake()} />);
  try {
    const rows = [...m.host.querySelectorAll('[data-sk-run-row]')]; assert.equal(rows.length, 3, 'a row for each brain');
    const btn = (id: string) => m.host.querySelector<HTMLButtonElement>(`[data-sk-export-checkup="${id}"]`);
    assert.ok(btn('run-gemma') && btn('run-pcc'), 'a finished and a stopped row each have the button'); assert.equal(btn('run-gemma')!.textContent, 'Export CSV');
    assert.equal(btn('run-failed'), null, 'a failed row has none'); assert.equal(m.host.querySelector('[data-sk-run-row="local:qwen3.5-4b"] [data-sk-export-checkup]'), null);
    assert.ok(rows[0]!.contains(btn('run-gemma')), 'it sits in its own row');
    await act(async () => { btn('run-gemma')!.click(); await settle(40); });
    assert.deepEqual(asked, ['/launcher/tai/telemetry/export?kind=checkup&format=csv&run=run-gemma'], 'only that run is asked for'); assert.deepEqual(downloads, [`locai-tia-checkup-gemma4-e4b-${stamp(AT)}.csv`], 'saved under the brain\'s name and the time');
    await act(async () => { btn('run-pcc')!.click(); await settle(40); });
    assert.equal(asked[1], '/launcher/tai/telemetry/export?kind=checkup&format=csv&run=run-pcc'); assert.equal(downloads[1], `locai-tia-checkup-pcc-${stamp(AT)}.csv`);
  } finally { await m.unmount(); URL.createObjectURL = realCreate; document.createElement = realElement as typeof document.createElement; setTelemetryTransportForTests(null); }
});

finishEvidenceSuite('v68810-s2-checkup-export');
