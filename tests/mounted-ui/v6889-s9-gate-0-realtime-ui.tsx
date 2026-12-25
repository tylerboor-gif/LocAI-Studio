// v6.8.8.9 session 9, Gate 0 (0.8) mounted [Ty, 12-19: the realtime voices need the top bar's chip]: while a Grok Realtime or Gemini Live conversation
// runs, the top bar's chip shows a running estimate marked "est.". The real brains/realtimeSpend.ts (liveSpendOf, noteRealtimeSession,
// closeRealtimeSession, recoverRealtimeReceipt over an in-memory store), voiceReceipt.ts (the Gemini Live receipt, the recovery) and TiaQuotaChip over
// stand-in sessions (made-up ids, fixed made-up times, the private cloud's account a stand-in that answers 503). No model, no provider, no network. $0.
// Proves: no realtime session, no estimate on the chip; a Grok session shows "Grok Realtime ≈ $0.12 est." from its own meter; Gemini Live with usage
// estimates sums them, with none says the price is not given; a session that ends, goes idle or is another mode removes it; the estimate is kept every few
// seconds and a crash leaves it, so the next start writes one derived receipt and clears it (never twice); Gemini Live's end writes its receipt and
// clears the snapshot.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TiaQuotaChip } from '../../src/components/TiaQuotaChip';
import { liveSpendOf, liveSpendWords, liveSpendNow, noteRealtimeSession, closeRealtimeSession, recoverRealtimeReceipt, liveSpendReceipt, isRealtimeMode, REALTIME_OPEN_KEY, REALTIME_MODES } from '../../src/utils/tai/brains/realtimeSpend';
import { recordVoiceReceipt, recoverVoiceReceipt } from '../../src/utils/tai/voiceReceipt';
import { getLedger, ensureLedgerLoaded } from '../../src/utils/ledger';
import { resetPccAccountForTests, setPccAccountTransportForTests } from '../../src/utils/tai/brains/pccAccount';
import { newTaiSession, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node, innerWidth: 1440, innerHeight: 900 });
const T0 = 1_800_000_000_000;
const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); }, m }; };
type Over = Record<string, unknown>;
const live = (mode: string, over: Over = {}): TaiSessionV1 => ({ ...newTaiSession({ sessionId: `rt-${mode}`, mode: mode as never, at: T0 }), state: 'listening', ...over } as TaiSessionV1);
const grok = (usd: number | null, elapsedMs = 90_000, over: Over = {}) => live('xai-realtime', { spend: { kind: 'xai-realtime-minute', estimateUsd: usd, elapsedMs, ratePerMinuteUsd: 0.05, source: 'made-up rate', confidence: 'estimate' }, ...over });
const gemini = (usages: Array<number | null>, over: Over = {}) => live('gemini-live-paid', { providerUsage: usages.map((u, i) => ({ at: T0 + i, responseId: `g${i}`, raw: {}, estimatedUsd: u, provenance: 'made-up' })), ...over });
const mountChip = async () => {
  setPccAccountTransportForTests((async () => new Response('{}', { status: 503 })) as typeof fetch);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(<TiaQuotaChip />)); await settle(120);
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const chipText = (h: HTMLElement) => h.querySelector('[data-tia-realtime-spend]')?.textContent?.replace(/\s+/g, ' ').trim() ?? null;

proves({ ...C, id: 'v6889.s9.0_8.liveSpendOf_reads_the_sessions_own_meter_or_usage_and_says_est', sourceRef: 'brains/realtimeSpend.ts liveSpendOf, liveSpendWords, isRealtimeMode' }, () => {
  assert.deepEqual([...REALTIME_MODES], ['xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'openai-live']);   // v6.8.8.13 s5 (B2, rule 19): GPT Live
  assert.equal(liveSpendOf(null), null); assert.equal(liveSpendOf(live('qwen-local')), null, 'a local mode is not a realtime voice'); assert.equal(isRealtimeMode('qwen-text'), false);
  assert.equal(liveSpendOf(grok(0.12, 90_000, { state: 'idle' })), null, 'idle: nothing running'); assert.equal(liveSpendOf(grok(0.12, 90_000, { endedAt: T0 + 5 })), null, 'ended: nothing running');
  const g = liveSpendOf(grok(0.12))!; assert.deepEqual([g.provider, g.label, g.usd, g.elapsedMs], ['xai', 'Grok Realtime', 0.12, 90_000]); assert.equal(liveSpendWords(g), 'Grok Realtime ≈ $0.12 est.');
  assert.equal(liveSpendWords(liveSpendOf(grok(0.004))!), 'Grok Realtime ≈ $0.004 est.', 'under a cent keeps three places'); assert.equal(liveSpendWords(liveSpendOf(grok(null))!), 'Grok Realtime price not given est.');
  const v = liveSpendOf(gemini([0.01, 0.0215, null]))!; assert.deepEqual([v.provider, v.usd], ['gemini', 0.0315], 'the observations that have a price are summed, a missing one is skipped'); assert.equal(liveSpendWords(v), 'Gemini Live ≈ $0.03 est.');
  assert.equal(liveSpendOf(gemini([]))!.usd, null, 'Gemini Live with no usage seen: no price'); assert.equal(liveSpendWords(liveSpendOf(live('gemini-live-free'))!), 'Gemini Live price not given est.');
  assert.equal(liveSpendOf(grok(0.5), T0 + 7_000)!.at, T0 + 7_000);
});

await provesAsync({ ...C, id: 'v6889.s9.0_8.the_chip_shows_the_estimate_while_a_realtime_session_runs_and_not_after', sourceRef: 'TiaQuotaChip.tsx [data-tia-realtime-spend] ← realtimeSpend.ts noteRealtimeSession' }, async () => {
  resetPccAccountForTests(); closeRealtimeSession({ store: null });
  const m = await mountChip();
  try {
    assert.equal(chipText(m.host), null, 'no realtime session, no estimate on the chip'); assert.ok(m.host.querySelector('[data-tia-pcc-count]'), 'the private cloud\'s count is still there');
    await act(async () => { noteRealtimeSession(grok(0.12), { now: T0 + 1000, store: null }); }); await settle();
    assert.ok(chipText(m.host)!.endsWith('Grok Realtime ≈ $0.12 est.'), 'while it runs: the estimate, marked est.: ' + chipText(m.host));
    const span = m.host.querySelector('[data-tia-realtime-spend]')!; assert.equal(span.getAttribute('data-tia-realtime-spend'), 'xai'); assert.match(span.getAttribute('title')!, /estimate while it runs/);
    assert.equal(m.host.querySelector('[data-tia-realtime-spend] [aria-label="Grok Realtime"]')?.textContent?.length! > 0, true, 'with its provider\'s own mark');
    await act(async () => { noteRealtimeSession(grok(0.15, 120_000), { now: T0 + 2000, store: null }); }); await settle();
    assert.ok(chipText(m.host)!.endsWith('Grok Realtime ≈ $0.15 est.'), 'it follows the meter');
    await act(async () => { noteRealtimeSession(gemini([0.01, 0.02]), { now: T0 + 3000, store: null }); }); await settle();
    assert.ok(chipText(m.host)!.endsWith('Gemini Live ≈ $0.03 est.'), chipText(m.host)!); assert.equal(m.host.querySelector('[data-tia-realtime-spend]')!.getAttribute('data-tia-realtime-spend'), 'gemini');
    await act(async () => { noteRealtimeSession(gemini([0.01, 0.02], { endedAt: T0 + 4000 }), { now: T0 + 4000, store: null }); }); await settle();
    assert.equal(chipText(m.host), null, 'the conversation ended: the estimate goes (its receipt is written instead)');
    await act(async () => { noteRealtimeSession(grok(0.2), { now: T0 + 5000, store: null }); }); await settle(); assert.ok(chipText(m.host));
    await act(async () => { noteRealtimeSession(live('qwen-local'), { now: T0 + 6000, store: null }); }); await settle(); assert.equal(chipText(m.host), null, 'another mode: none');
    assert.equal(liveSpendNow(), null);
  } finally { await m.unmount(); closeRealtimeSession({ store: null }); setPccAccountTransportForTests(null); }
});

proves({ ...C, id: 'v6889.s9.0_8.the_estimate_is_kept_every_few_seconds_and_a_crash_leaves_one_receipt_for_the_next_start_never_two', sourceRef: 'brains/realtimeSpend.ts noteRealtimeSession (keepEveryMs), recoverRealtimeReceipt, closeRealtimeSession' }, () => {
  closeRealtimeSession({ store: null });
  const s = store(), rows: Array<Record<string, any>> = [];
  noteRealtimeSession(grok(0.05, 30_000), { now: T0, store: s, keepEveryMs: 5000 });
  const first = JSON.parse(s.m.get(REALTIME_OPEN_KEY)!); assert.equal(first.usd, 0.05); assert.equal(first.sessionId, 'rt-xai-realtime');
  noteRealtimeSession(grok(0.05, 30_000), { now: T0 + 2000, store: s, keepEveryMs: 5000 });   // unchanged and under the interval: not written again
  s.m.set('probe', 'x'); const writes: string[] = []; const spy = { ...s, setItem: (k: string, v: string) => { writes.push(k); s.setItem(k, v); } };
  noteRealtimeSession(grok(0.05, 30_000), { now: T0 + 3000, store: spy, keepEveryMs: 5000 }); assert.deepEqual(writes, [], 'the same estimate within the interval is not saved again');
  noteRealtimeSession(grok(0.05, 30_000), { now: T0 + 6000, store: spy, keepEveryMs: 5000 }); assert.deepEqual(writes, [REALTIME_OPEN_KEY], 'after the interval it is saved again');
  noteRealtimeSession(grok(0.09, 54_000), { now: T0 + 6500, store: spy, keepEveryMs: 5000 }); assert.equal(JSON.parse(s.m.get(REALTIME_OPEN_KEY)!).usd, 0.09, 'a changed estimate is saved at once');
  // the app was stopped: the next start recovers it, once
  const got = recoverRealtimeReceipt(row => { rows.push(row as never); }, { store: s });
  assert.equal(got?.sessionId, 'rt-xai-realtime'); assert.equal(rows.length, 1, 'one receipt'); assert.equal(s.m.has(REALTIME_OPEN_KEY), false, 'the snapshot is cleared');
  const r = rows[0]!; assert.equal(r.economicRequestId, 'tai-voice-rt-xai-realtime'); assert.equal(r.provider, 'xai'); assert.equal(r.operation, 'voice-session'); assert.equal(r.usd, 0.09); assert.equal(r.spendClassification, 'derived'); assert.match(r.note, /LocAI stopped before this realtime conversation ended\. Not settled/);
  assert.equal(recoverRealtimeReceipt(row => { rows.push(row as never); }, { store: s }), null, 'a second start writes none'); assert.equal(rows.length, 1);
  // a normal end clears it so a later start finds nothing
  noteRealtimeSession(gemini([0.01]), { now: T0 + 9000, store: s }); assert.ok(s.m.has(REALTIME_OPEN_KEY)); closeRealtimeSession({ store: s }); assert.equal(s.m.has(REALTIME_OPEN_KEY), false);
  s.m.set(REALTIME_OPEN_KEY, '{not json'); assert.equal(recoverRealtimeReceipt(() => { throw new Error('never called'); }, { store: s }), null, 'an unreadable snapshot is cleared, not an error'); assert.equal(s.m.has(REALTIME_OPEN_KEY), false);
  s.m.set(REALTIME_OPEN_KEY, JSON.stringify({ sessionId: 'x', mode: 'qwen-local' })); assert.equal(recoverRealtimeReceipt(() => { throw new Error('never called'); }, { store: s }), null, 'a snapshot of a mode that is not realtime writes nothing');
  assert.equal(liveSpendReceipt(liveSpendOf(gemini([]))!, 'ended').usd, 0, 'no price: the receipt says 0 derived, with its note'); assert.match(String(liveSpendReceipt(liveSpendOf(gemini([]))!, 'ended').note), /Derived estimate; not settled provider usage or invoice\./);
  closeRealtimeSession({ store: null });
});

await provesAsync({ ...C, id: 'v6889.s9.0_8.a_gemini_live_conversation_writes_its_receipt_when_it_ends_and_a_crash_is_written_at_the_next_start', sourceRef: 'voiceReceipt.ts recordVoiceReceipt (Gemini Live), recoverVoiceReceipt' }, async () => {
  await ensureLedgerLoaded(); closeRealtimeSession({ store: null });
  const before = getLedger().length;
  const g = gemini([0.01, 0.02]);
  noteRealtimeSession(g, { now: T0, store: null });
  await recordVoiceReceipt({ ...g, endedAt: T0 + 60_000 } as TaiSessionV1, T0, null);
  const rows = getLedger().slice(before).filter(r => r.economicRequestId === 'tai-voice-rt-gemini-live-paid');
  assert.equal(rows.length, 1, 'one receipt when the conversation ends: ' + JSON.stringify(getLedger().slice(before).map(r => r.economicRequestId))); assert.equal(rows[0]!.provider, 'gemini'); assert.equal(rows[0]!.operation, 'voice-session'); assert.ok(Math.abs(rows[0]!.usd - 0.03) < 1e-9, 'from its usage estimates'); assert.equal(rows[0]!.spendClassification, 'derived');
  assert.equal(liveSpendNow(), null, 'and nothing is left running'); assert.equal(localStorage.getItem(REALTIME_OPEN_KEY), null);
  // a crash: a snapshot is in the browser's storage; the next start writes it once
  localStorage.setItem(REALTIME_OPEN_KEY, JSON.stringify(liveSpendOf(grok(0.07, 42_000))!));
  const n = getLedger().length; await recoverVoiceReceipt();
  const rec = getLedger().slice(n).filter(r => r.economicRequestId === 'tai-voice-rt-xai-realtime'); assert.equal(rec.length, 1, 'the crashed conversation has its receipt'); assert.equal(rec[0]!.usd, 0.07); assert.equal(localStorage.getItem(REALTIME_OPEN_KEY), null);
  await recoverVoiceReceipt(); assert.equal(getLedger().slice(n).filter(r => r.economicRequestId === 'tai-voice-rt-xai-realtime').length, 1, 'never twice');
});

finishEvidenceSuite('v6889-s9-gate-0-realtime-ui');
