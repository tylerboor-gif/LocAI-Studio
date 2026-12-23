// v6.8.8.10 session 5, Gate 0 (pure and module tests): the Paid brain switch as a standing permission (paidBrainPrefs.ts, capabilities/controls.ts),
// seatWarmNeeded (warmWalk.ts), visionDestination (TaiVisionEvidence.tsx), runScoreOf / runDoneWords (CheckRunCard.tsx), the realtime chip's day totals
// and chip words (realtimeSpend.ts), the Grok receipt's tools line (voiceReceipt.ts), sessionSpendUsd, and a realtime card's own voices (realtimeVoices.ts).
// Real here: every module named. Stand-ins: in-memory storage objects, made-up sessions and turns. No network, no model, no clock (every `now` is injected). $0.
// Proves: (0.1) the permission is off when absent or damaged, on unlocks the card without choosing it, off leaves a chosen paid card, the blocked line is
// Zero-egress's first then the switch's, the Controls rows read and write the permission, Zero-egress turns it off and off restores it; (0.2) the warm rule
// for each state of the start walk; (0.4) where a picture went; (0.5) the score words; (0.6) day totals per card, the chip's words, the receipt's tools;
// (0.7) one dollar figure for a running session; (0.8) the voice a realtime card speaks with, and that every default is one its adapter accepts.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { paidBrainAllowed, setPaidBrainAllowed, paidCardBlockedNow, PAID_BRAIN_OFF_LINE, PAID_BRAIN_ALLOWED_KEY } from '../../src/utils/tai/brains/paidBrainPrefs';
import { paidChoice, selectPaidCard, resetPaidBrainForTests } from '../../src/utils/tai/brains/paidBrain';
import { CLOUD_PREF_DEFAULTS, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { masterOf, setMaster, rememberedOf } from '../../src/utils/tai/capabilities/controls';
import { seatWarmNeeded, type WarmWalkState } from '../../src/utils/tai/warmWalk';
import { visionDestination } from '../../src/components/TaiVisionEvidence';
import { runScoreOf, runDoneWords } from '../../src/components/insights/CheckRunCard';
import { addRealtimeToday, realtimeToday, noteRealtimeSelected, realtimeSelected, realtimeChipOf, recoverRealtimeReceipt, sessionSpendUsd, liveSpendOf,
  resetRealtimeSpendForTests, REALTIME_TODAY_KEY, REALTIME_OPEN_KEY, type LiveSpend } from '../../src/utils/tai/brains/realtimeSpend';
import { voiceReceipt } from '../../src/utils/tai/voiceReceipt';
import { newTaiSession, type TaiSessionMode, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiPaidConsent } from '../../src/utils/tai/sessionController';
import { realtimeVoiceFor, realtimeVoiceRoster, REALTIME_VOICE_DEFAULT } from '../../src/utils/tai/realtimeVoices';
import { GEMINI_LIVE_VOICES, geminiLiveSetup } from '../../src/utils/tai/geminiLiveProtocol';
import { XAI_REALTIME_VOICES, createXaiRealtimeAdapter } from '../../src/utils/tai/xaiRealtimeAdapter';
import { createGeminiLiveAdapter } from '../../src/utils/tai/geminiLiveAdapter';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

void createXaiRealtimeAdapter; void createGeminiLiveAdapter;
const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const NOW = new Date(2026, 11, 14, 12, 0, 0).getTime();   // local noon, built from parts (no dependence on the date it runs)
const DAY = 24 * 3600 * 1000;
const memory = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } }; };
const fresh = () => { localStorage.clear(); resetPaidBrainForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); resetRealtimeSpendForTests(); };

// ── 0.1 the permission ──
await provesAsync({ ...C, id: 'v68810.s5.g0.paid_brain_permission_default_off_damaged_off_and_on_selects_nothing', sourceRef: 'paidBrainPrefs.ts paidBrainAllowed, setPaidBrainAllowed' }, async () => {
  fresh();
  assert.equal(paidBrainAllowed(), false, 'absent: off');
  for (const bad of ['not json', '{"on":"yes"}', 'null', '[]', '{}']) { localStorage.setItem(PAID_BRAIN_ALLOWED_KEY, bad); assert.equal(paidBrainAllowed(), false, `damaged (${bad}): off`); }
  localStorage.removeItem(PAID_BRAIN_ALLOWED_KEY);
  setPaidBrainAllowed(true);
  assert.equal(paidBrainAllowed(), true); assert.equal(paidChoice(), null, 'on unlocks the card and chooses nothing');
  selectPaidCard(true); assert.ok(paidChoice(), 'his click on the card chooses it');
  setPaidBrainAllowed(false);
  assert.equal(paidBrainAllowed(), false); assert.equal(paidChoice(), null, 'off leaves the paid card');
  setPaidBrainAllowed(true); setPaidBrainAllowed(false); assert.equal(paidChoice(), null, 'off with no card chosen changes nothing else');
});
await provesAsync({ ...C, id: 'v68810.s5.g0.paid_card_blocked_line_is_zero_egress_first_then_the_switch', sourceRef: 'paidBrainPrefs.ts paidCardBlockedNow' }, async () => {
  fresh();
  assert.equal(paidCardBlockedNow(), PAID_BRAIN_OFF_LINE, 'switch off: its hint');
  setPaidBrainAllowed(true); assert.equal(paidCardBlockedNow(), null, 'allowed: not blocked');
  saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS, zeroEgress: true });
  const z = paidCardBlockedNow(); assert.ok(z && z !== PAID_BRAIN_OFF_LINE && /Zero-egress/.test(z), 'Zero-egress on: its own line even with the switch on');
  setPaidBrainAllowed(false); assert.equal(paidCardBlockedNow(), z, 'Zero-egress still comes first with the switch off');
});
await provesAsync({ ...C, id: 'v68810.s5.g0.controls_rows_read_and_write_the_permission_and_zero_egress_turns_it_off_and_back', sourceRef: 'capabilities/controls.ts PAID_BRAIN, setMaster' }, async () => {
  fresh();
  for (const id of ['zero-egress', 'spending'] as const) {
    const row = masterOf(id).switches.find(s => s.id === 'paid:card')!;
    assert.ok(row, `${id} holds the Paid brain row`); assert.equal(row.on(), false);
    await row.set(true); assert.equal(row.on(), true); assert.equal(paidBrainAllowed(), true); assert.equal(paidChoice(), null, `${id}: turning it on selects no card`);
    selectPaidCard(true); await row.set(false);
    assert.equal(row.on(), false); assert.equal(paidBrainAllowed(), false); assert.equal(paidChoice(), null, `${id}: turning it off clears a chosen paid card`);
  }
  setPaidBrainAllowed(true); selectPaidCard(true);
  await setMaster('zero-egress', true);
  assert.equal(paidBrainAllowed(), false, 'Zero-egress on turns the permission off'); assert.equal(paidChoice(), null);
  assert.ok(rememberedOf('zero-egress').includes('paid:card'), 'and remembers it');
  await setMaster('zero-egress', false);
  assert.equal(paidBrainAllowed(), true, 'Zero-egress off restores the permission'); assert.equal(paidChoice(), null, 'but not the card');
});

// ── 0.2 the warm rule ──
const walk = (o: Partial<WarmWalkState> & { model?: 'waiting' | 'warming' | 'ready' | 'not-needed' } = {}): WarmWalkState => ({
  parts: { voice: 'waiting', senses: 'waiting', model: o.model ?? 'waiting' }, modelLabel: o.modelLabel ?? null, done: o.done ?? false, startedAt: o.startedAt ?? null, endedAt: null, reasons: {}, order: [], partMs: {}, outOfTime: [] } as WarmWalkState);
const seat = { key: 'qwen3.5-4b', label: 'Qwen 3.5 4B' };
proves({ ...C, id: 'v68810.s5.g0.seat_warm_needed_by_state_of_the_start_walk', sourceRef: 'warmWalk.ts seatWarmNeeded' }, () => {
  assert.equal(seatWarmNeeded({ seat: null, walk: walk(), workerReady: false }), false, 'no seat');
  assert.equal(seatWarmNeeded({ seat, walk: walk(), workerReady: true }), false, 'the worker already runs it');
  assert.equal(seatWarmNeeded({ seat, walk: walk({ model: 'warming', modelLabel: seat.label, startedAt: 1 }), workerReady: false }), false, 'same model already warming');
  assert.equal(seatWarmNeeded({ seat, walk: walk({ model: 'waiting', modelLabel: seat.label, startedAt: 1, done: false }), workerReady: false }), false, 'the running start walk reaches it next');
  assert.equal(seatWarmNeeded({ seat, walk: walk(), workerReady: false }), true, 'the walk never started (LocAI began on a Live card)');
  assert.equal(seatWarmNeeded({ seat, walk: walk({ model: 'ready', modelLabel: seat.label, startedAt: 1, done: true }), workerReady: false }), true, 'it was ready, the worker now is not');
  assert.equal(seatWarmNeeded({ seat, walk: walk(), workerReady: null }), true, 'launcher unreadable');
  assert.equal(seatWarmNeeded({ seat, walk: walk({ model: 'waiting', modelLabel: 'Gemma 4 E4B', startedAt: 1 }), workerReady: false }), true, 'the walk is heading for a different model');
  assert.equal(seatWarmNeeded({ seat, walk: walk({ model: 'waiting', modelLabel: seat.label, startedAt: 1, done: true }), workerReady: false }), true, 'a finished walk that never loaded it');
});

// ── 0.4 where a picture went ──
const paidTurn = (over: Record<string, unknown> = {}) => ({ route: { pictureBy: 'paid' }, generationReceipt: { paid: { provider: 'anthropic', model: 'claude-sonnet-5-5', inputTokens: 1, outputTokens: 1, costUsd: 0.01, image: { mimeType: 'image/jpeg', bytes: 4096, width: 640, height: 480 } } }, ...over }) as never;
proves({ ...C, id: 'v68810.s5.g0.vision_destination_names_where_the_picture_went', sourceRef: 'TaiVisionEvidence.tsx visionDestination' }, () => {
  const p = visionDestination(paidTurn());
  assert.equal(p.where, 'paid'); assert.match(p.to, /Claude Sonnet 5\.5/); assert.match(p.line, /^Sent to Claude Sonnet 5\.5 on your paid key/); assert.doesNotMatch(p.line, /On this Mac only/);
  assert.deepEqual(p.input, { width: 640, height: 480, bytes: 4096, format: 'image/jpeg' });
  const named = visionDestination(paidTurn({ route: { pictureBy: 'paid', paidModel: 'Gemini 4 Hydrogen' } }));
  assert.match(named.to, /^Gemini 4 Hydrogen/, 'the route\'s own model name wins');
  const noImg = visionDestination({ route: { pictureBy: 'paid' }, generationReceipt: { paid: { provider: 'anthropic', model: 'claude-sonnet-5-5' } } } as never);
  assert.equal(noImg.where, 'paid'); assert.equal(noImg.input, null);
  const pcc = visionDestination({ route: { pictureBy: 'pcc' } } as never);
  assert.equal(pcc.where, 'pcc'); assert.match(pcc.line, /Apple/); assert.doesNotMatch(pcc.line, /On this Mac only/);
  for (const t of [undefined, {}, { route: { pictureBy: 'qwen' } }, { route: { pictureBy: 'apple-on-device' } }] as never[]) {
    const m = visionDestination(t); assert.equal(m.where, 'mac'); assert.match(m.line, /On this Mac only/);
  }
});

// ── 0.5 the score words ──
const ckRun = (results: Array<{ passed: number; samples: number }>, over: Record<string, unknown> = {}) => ({ name: 'Gemma', state: 'done', checkup: { runId: 'r1', results }, ...over }) as never;
proves({ ...C, id: 'v68810.s5.g0.run_score_and_done_words', sourceRef: 'CheckRunCard.tsx runScoreOf, runDoneWords' }, () => {
  assert.deepEqual(runScoreOf(ckRun([{ passed: 40, samples: 50 }, { passed: 41, samples: 42 }])), { passed: 81, total: 92 });
  assert.equal(runDoneWords(ckRun([{ passed: 40, samples: 50 }, { passed: 41, samples: 42 }])), 'Gemma: finished · 81 / 92 passed');
  const judged = [{ right: true }, { right: false }, { right: true }];
  assert.deepEqual(runScoreOf({ replay: { judged } } as never), { passed: 2, total: 3 });
  assert.equal(runDoneWords({ name: 'Qwen', state: 'done', replay: { judged } } as never), 'Qwen: finished · 2 / 3 passed');
  assert.equal(runScoreOf({} as never), null); assert.equal(runScoreOf(ckRun([])), null); assert.equal(runScoreOf(ckRun([{ passed: 0, samples: 0 }])), null);
  assert.equal(runScoreOf({ replay: { judged: [] } } as never), null);
  assert.equal(runDoneWords({ name: 'Qwen', state: 'stopped' } as never), 'Qwen: stopped');
  assert.equal(runDoneWords({ name: 'Qwen', state: 'failed' } as never), 'Qwen: failed');
});

// ── 0.6 day totals, the chip, the receipt ──
proves({ ...C, id: 'v68810.s5.g0.realtime_today_sums_per_card_per_local_day', sourceRef: 'realtimeSpend.ts addRealtimeToday, realtimeToday' }, () => {
  const store = memory();
  const o = (now: number) => ({ now, store });
  addRealtimeToday('xai-realtime', 0.1, o(NOW)); addRealtimeToday('xai-realtime', 0.25, o(NOW + 1000)); addRealtimeToday('gemini-live-paid', 0.5, o(NOW));
  assert.equal(realtimeToday('xai-realtime', o(NOW)), 0.35); assert.equal(realtimeToday('gemini-live-paid', o(NOW)), 0.5);
  assert.equal(realtimeToday('gemini-live-free', o(NOW)), 0, 'a card with nothing today: 0');
  for (const bad of [null, undefined, NaN, Infinity, 0, -1]) addRealtimeToday('xai-realtime', bad as never, o(NOW));
  addRealtimeToday('apple-intelligence' as TaiSessionMode, 5, o(NOW)); addRealtimeToday('pcc' as TaiSessionMode, 5, o(NOW));
  assert.equal(realtimeToday('xai-realtime', o(NOW)), 0.35, 'non-numbers, zero, negatives and non-realtime modes add nothing');
  assert.equal(realtimeToday('xai-realtime', o(NOW + DAY)), 0, 'the next day starts fresh');
  addRealtimeToday('xai-realtime', 0.2, o(NOW + DAY));
  assert.equal(realtimeToday('xai-realtime', o(NOW + DAY)), 0.2); assert.equal(realtimeToday('xai-realtime', o(NOW)), 0, 'a new day replaced the old totals');
  store.setItem(REALTIME_TODAY_KEY, '{not json'); assert.equal(realtimeToday('xai-realtime', o(NOW)), 0, 'damaged: a new day');
});
proves({ ...C, id: 'v68810.s5.g0.selected_realtime_keeps_only_paid_realtime_cards', sourceRef: 'realtimeSpend.ts noteRealtimeSelected' }, () => {
  resetRealtimeSpendForTests();
  noteRealtimeSelected('xai-realtime'); assert.equal(realtimeSelected(), 'xai-realtime');
  noteRealtimeSelected('gemini-live-paid'); assert.equal(realtimeSelected(), 'gemini-live-paid');
  noteRealtimeSelected('gemini-live-free'); assert.equal(realtimeSelected(), null, 'free Gemini keeps no chip');
  noteRealtimeSelected('xai-realtime'); noteRealtimeSelected('pcc' as TaiSessionMode); assert.equal(realtimeSelected(), null);
  noteRealtimeSelected(undefined); assert.equal(realtimeSelected(), null); noteRealtimeSelected(null); assert.equal(realtimeSelected(), null);
  resetRealtimeSpendForTests();
});
const live = (o: Partial<LiveSpend> = {}): LiveSpend => ({ sessionId: 's', mode: 'xai-realtime', label: 'Grok Realtime', provider: 'xai', model: 'grok-realtime', usd: 0.12, elapsedMs: 1000, startedAt: 1, at: 2, ...o });
proves({ ...C, id: 'v68810.s5.g0.realtime_chip_words', sourceRef: 'realtimeSpend.ts realtimeChipOf' }, () => {
  const none = () => 0;
  const a = realtimeChipOf(live(), 'xai-realtime', none)!;
  assert.equal(a.live, true); assert.equal(a.words, 'Grok Realtime ≈ $0.12 est.');
  const b = realtimeChipOf(live(), 'xai-realtime', () => 0.3)!;
  assert.equal(b.words, 'Grok Realtime ≈ $0.12 est. · $0.42 today', 'the running estimate on top of what today already spent');
  const g = realtimeChipOf(live({ mode: 'gemini-live-paid', label: 'Gemini Live', provider: 'gemini', usd: 0.004 }), null, none)!;
  assert.equal(g.words, 'Gemini Live ≈ $0.004 est.', 'a small price keeps its third decimal');
  assert.match(realtimeChipOf(live({ mode: 'gemini-live-free', label: 'Gemini Live', provider: 'gemini', usd: null }), null, none)!.words, /price not given/);
  const idle = realtimeChipOf(null, 'gemini-live-paid', () => 1.5)!;
  assert.equal(idle.live, false); assert.equal(idle.words, 'Gemini Live ≈ $1.50 today'); assert.equal(idle.provider, 'gemini');
  assert.equal(realtimeChipOf(null, 'xai-realtime', none)!.words, 'Grok Realtime ≈ $0.00 today');
  assert.equal(realtimeChipOf(null, null, () => 9), null, 'no session and no selected paid card: no chip');
});
proves({ ...C, id: 'v68810.s5.g0.recovered_receipt_adds_to_its_day', sourceRef: 'realtimeSpend.ts recoverRealtimeReceipt' }, () => {
  const store = memory(); const rows: unknown[] = [];
  const snap = live({ usd: 0.07, at: NOW });
  store.setItem(REALTIME_OPEN_KEY, JSON.stringify(snap));
  const got = recoverRealtimeReceipt(r => { rows.push(r); }, { store });
  assert.ok(got); assert.equal(rows.length, 1);
  assert.equal(realtimeToday('xai-realtime', { now: NOW, store }), 0.07, 'the recovered snapshot joins the day it ran');
  assert.equal(realtimeToday('xai-realtime', { now: NOW + DAY, store }), 0);
});
const xaiSession = (tools: string[]) => {
  const s = newTaiSession({ sessionId: 'sx', mode: 'xai-realtime', at: NOW });
  const consent = { tools, capMs: 60000, acknowledgedRatePerMinuteUsd: 0.05 } as unknown as TaiPaidConsent;
  const session = { ...s, state: 'running', endedAt: NOW + 60000, spend: { ...s.spend, kind: 'xai-realtime-minute', estimateUsd: 0.05, elapsedMs: 60000, ratePerMinuteUsd: 0.05, source: 'fixture' } } as unknown as TaiSessionV1;
  return voiceReceipt(session, NOW, consent)!;
};
proves({ ...C, id: 'v68810.s5.g0.grok_receipt_names_the_tools_that_were_on', sourceRef: 'voiceReceipt.ts voiceReceipt' }, () => {
  const on = xaiSession(['look_up', 'web_errand']);
  assert.match(on.note ?? '', /Tools on: look_up, web_errand/); assert.doesNotMatch(on.note ?? '', /Tools disabled/);
  assert.equal((on.providerUsage as Record<string, unknown>).toolsEnabled, 'look_up, web_errand');
  const off = xaiSession([]);
  assert.match(off.note ?? '', /Tools disabled/); assert.equal((off.providerUsage as Record<string, unknown>).toolsEnabled, 'none');
});

// ── 0.7 one dollar figure ──
proves({ ...C, id: 'v68810.s5.g0.session_spend_usd_is_the_chips_figure_else_its_own_meter', sourceRef: 'realtimeSpend.ts sessionSpendUsd' }, () => {
  const gem = (spend: Partial<TaiSessionV1['spend']>, usage: Array<number | null>) => {
    const s = newTaiSession({ sessionId: 'sg', mode: 'gemini-live-paid', at: NOW });
    return { ...s, state: 'running', spend: { ...s.spend, ...spend }, providerUsage: usage.map((u, i) => ({ at: i, responseId: null, raw: {}, estimatedUsd: u, provenance: 'fixture' })) } as unknown as TaiSessionV1;
  };
  const a = gem({ estimateUsd: null }, [0.01, 0.02, null]);
  assert.equal(sessionSpendUsd(a, NOW), 0.03); assert.equal(sessionSpendUsd(a, NOW), liveSpendOf(a, NOW)!.usd, 'the same as the chip');
  assert.equal(sessionSpendUsd(gem({ estimateUsd: 0.5 }, []), NOW), 0.5, 'no usage observations: its own meter');
  assert.equal(sessionSpendUsd(gem({ estimateUsd: 0.5 }, [0.01]), NOW), 0.01, 'the chip\'s figure wins');
  assert.equal(sessionSpendUsd(gem({ estimateUsd: null }, []), NOW), null);
  assert.equal(sessionSpendUsd(null, NOW), null); assert.equal(sessionSpendUsd(undefined, NOW), null);
});

// ── 0.8 the voices ──
proves({ ...C, id: 'v68810.s5.g0.realtime_voice_for_saved_roster_default_and_non_realtime', sourceRef: 'realtimeVoices.ts realtimeVoiceFor' }, () => {
  assert.equal(realtimeVoiceFor('xai-realtime', null), 'eve'); assert.equal(realtimeVoiceFor('xai-realtime', undefined), 'eve');
  assert.equal(realtimeVoiceFor('xai-realtime', 'LEO'), 'leo', 'case-insensitive, the roster\'s own id');
  assert.equal(realtimeVoiceFor('xai-realtime', 'Despina'), 'eve', 'another card\'s voice is foreign');
  assert.equal(realtimeVoiceFor('xai-realtime', 'com.apple.voice.compact.en-US.Samantha'), 'eve', 'a Pocket or Apple id is foreign');
  for (const m of ['gemini-live-free', 'gemini-live-paid'] as TaiSessionMode[]) {
    assert.equal(realtimeVoiceFor(m, null), 'Despina'); assert.equal(realtimeVoiceFor(m, 'despina'), 'Despina'); assert.equal(realtimeVoiceFor(m, 'eve'), 'Despina', 'xAI\'s voice is foreign');
    const other = GEMINI_LIVE_VOICES.find(v => v.id !== 'Despina')!; assert.equal(realtimeVoiceFor(m, other.id.toUpperCase()), other.id);
  }
  for (const m of ['apple-intelligence', 'pcc', 'qwen-apple', 'text'] as unknown as TaiSessionMode[]) assert.equal(realtimeVoiceFor(m, 'eve'), null, `${m}: not a realtime card`);
});
await provesAsync({ ...C, id: 'v68810.s5.g0.realtime_roster_is_the_adapters_and_every_default_is_accepted', sourceRef: 'realtimeVoices.ts realtimeVoiceRoster; xaiRealtimeAdapter / geminiLiveAdapter voices()' }, async () => {
  assert.deepEqual(realtimeVoiceRoster('xai-realtime').map(v => v.id), [...XAI_REALTIME_VOICES]);
  assert.deepEqual(realtimeVoiceRoster('xai-realtime')[0], { id: 'ara', label: 'Ara · Warm & friendly', locale: 'multi' }, 'the adapter\'s own shape');   // v6.8.8.11 s3 (rule 19): name and tone
  for (const m of ['gemini-live-free', 'gemini-live-paid'] as TaiSessionMode[]) assert.deepEqual(realtimeVoiceRoster(m), GEMINI_LIVE_VOICES.map(v => ({ ...v })));
  assert.deepEqual(realtimeVoiceRoster('pcc' as TaiSessionMode), []);
  for (const m of ['xai-realtime', 'gemini-live-free', 'gemini-live-paid'] as TaiSessionMode[]) assert.ok(realtimeVoiceRoster(m).some(v => v.id === REALTIME_VOICE_DEFAULT[m]), `${m}: the default is in its roster`);
  assert.ok((XAI_REALTIME_VOICES as readonly string[]).includes(REALTIME_VOICE_DEFAULT['xai-realtime']!.toLowerCase()), 'xAI accepts its default');
  for (const m of ['gemini-live-free', 'gemini-live-paid'] as TaiSessionMode[]) assert.doesNotThrow(() => geminiLiveSetup({ voiceName: REALTIME_VOICE_DEFAULT[m]! }), `${m}: Gemini Live accepts its default`);
  assert.throws(() => geminiLiveSetup({ voiceName: 'eve' }), /Unsupported/, 'and refuses a voice that is not on its roster');
});

finishEvidenceSuite('v68810-s5-gate-0');
