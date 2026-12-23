// v6.8.8.11 session 2, Gate B (Ty 12-22): the page's side of the cloud voice previews (src/utils/tai/voicePreviews.ts). The
// rosters are the voice picker's own; a clip's estimate; the launcher's spend row becomes ONE row of the Global Ledger and is
// ticked off; which Google key a preview uses; the one clip playing (a stand-in audio element); the Grok card names the model the
// connection really uses. Real: the module, the ledger (in-memory IndexedDB), the rules file. Stand-ins: the launcher (a scripted
// transport) and the audio element. No provider, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  previewRoster, previewDefaultVoice, previewUsd, previewClips, previewAudio, clipFor, clearPreviewClips, geminiPreviewKeys, loadPreviewChoice, savePreviewChoice,
  playPreview, stopPreview, readyPreview, previewPlaying, previewActive, previewWanted, subscribePreview, setPreviewAudioForTests, setPreviewTransportForTests, PreviewError, PREVIEW_TEXT_DEFAULT, type PreviewSpend,
} from '../../src/utils/tai/voicePreviews';
import { realtimeVoiceRoster, realtimeVoiceFor } from '../../src/utils/tai/realtimeVoices';
import { GEMINI_LIVE_VOICES } from '../../src/utils/tai/geminiLiveProtocol';
import { XAI_REALTIME_VOICES } from '../../src/utils/tai/xaiRealtimeAdapter';
import { XAI_VOICE_MODEL } from '../../src/utils/tai/xaiRealtimeProtocol';
import { MODEL_CARDS } from '../../src/utils/tai/modelConfig';
import { getLedger } from '../../src/utils/ledger';
import { setGeminiKey, clearGeminiKey } from '../../src/utils/gemini';
import { saveGeminiLiveFreeCredential } from '../../src/utils/tai/geminiLiveProfiles';
import { saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { GEMINI_TTS_PRICE_CHANGE_AT } from '../../scripts/tai-voice-preview-rules.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
globalThis.fetch = (async (u: unknown) => { throw new Error(`no network in this proof: ${String(u)}`); }) as typeof fetch;

type Sent = { path: string; method: string; headers: Record<string, string>; body?: Record<string, any> };
let sent: Sent[] = [];
let answer: (s: Sent) => unknown = () => ({});
setPreviewTransportForTests((async (url: unknown, init?: RequestInit) => {
  const path = String(url); assert.ok(path.startsWith('/launcher/tai/voices/'), `unexpected address: ${path}`);
  const s: Sent = { path: path.slice('/launcher/tai/voices/'.length), method: init?.method ?? 'GET', headers: init?.headers as Record<string, string>, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) };
  sent.push(s);
  const a = answer(s);
  return a instanceof Response ? a : Response.json(a);
}) as typeof fetch);
const rows = () => getLedger().filter(r => r.operation === 'voice-preview');

await provesAsync({ ...C, id: 'v68811.s2.gb.rosters_are_the_voice_pickers_own_and_the_grok_card_names_the_real_model', sourceRef: 'voicePreviews previewRoster; realtimeVoices; modelConfig MODEL_CARDS' }, async () => {
  assert.deepEqual(previewRoster('xai'), realtimeVoiceRoster('xai-realtime'));
  assert.deepEqual(previewRoster('gemini'), realtimeVoiceRoster('gemini-live-paid'));
  assert.deepEqual(previewRoster('xai').map(v => v.id), [...XAI_REALTIME_VOICES]); assert.equal(previewRoster('xai').length, 28);   // v6.8.8.11 s3 (rule 19): all of xAI's voices
  assert.deepEqual(previewRoster('gemini').map(v => v.id), GEMINI_LIVE_VOICES.map(v => v.id)); assert.equal(previewRoster('gemini').length, 30);
  assert.equal(previewDefaultVoice('xai'), realtimeVoiceFor('xai-realtime', null)); assert.equal(previewDefaultVoice('gemini'), 'Despina');
  const grok = MODEL_CARDS.find(c => c.id === 'xai-realtime')!;
  assert.ok(grok.model.startsWith(XAI_VOICE_MODEL), grok.model);
});

await provesAsync({ ...C, id: 'v68811.s2.gb.price_table', sourceRef: 'tai-voice-preview-rules previewUsd' }, async () => {
  const at = GEMINI_TTS_PRICE_CHANGE_AT - 1, text = 'x'.repeat(140);
  const table: [Parameters<typeof previewUsd>[0], number][] = [
    [{ provider: 'xai', text, at }, 140 * 15e-6], [{ provider: 'xai', tier: 'free', text, at }, 140 * 15e-6],
    [{ provider: 'gemini', tier: 'free', text, at }, 0],
    [{ provider: 'gemini', tier: 'paid', text, at }, 35 * 0.5e-6 + 10 * 25 * 6e-6],
    [{ provider: 'gemini', tier: 'paid', text, at: at + 1 }, 35 * 1e-6 + 10 * 25 * 12e-6],
    [{ provider: 'gemini', text, at, seconds: 4 }, 35 * 0.5e-6 + 100 * 6e-6],
    [{ provider: 'gemini', text, at, usage: { promptTokenCount: 7, candidatesTokenCount: 90 } }, 7 * 0.5e-6 + 90 * 6e-6],
  ];
  for (const [o, usd] of table) assert.ok(Math.abs(previewUsd(o) - usd) < 1e-12, `${JSON.stringify(o).slice(0, 60)} → ${previewUsd(o)} not ${usd}`);
});

const spend: PreviewSpend = { id: 'tai-voice-preview-abc-1', at: 1_800_000_000_000, provider: 'xai', voiceId: 'eve', model: 'xai-tts', usd: 0.0007, chars: 45 };
await provesAsync({ ...C, id: 'v68811.s2.gb.a_paid_clip_is_one_ledger_row_and_is_ticked_off', sourceRef: 'voicePreviews previewClips / previewAudio recordSpend' }, async () => {
  let ticked: string[][] = [], refuseTick = true;
  answer = s => {
    if (s.path === 'previews') return { ok: true, clips: [], spend: [spend, { ...spend, id: 'free-row', usd: 0 }] };
    if (s.path === 'previews/spend-recorded') { ticked.push(s.body!.ids); return refuseTick ? new Response('{}', { status: 503 }) : { ok: true }; }
    throw new Error(s.path);
  };
  assert.deepEqual(await previewClips(), [], 'a failed tick-off does not fail the read');
  refuseTick = false;
  await previewClips();   // the launcher still holds it: recorded again under the same id
  assert.deepEqual(ticked, [['tai-voice-preview-abc-1'], ['tai-voice-preview-abc-1']]);
  assert.equal(rows().length, 1, 'the same id twice is one row');
  const row = rows()[0]!;
  assert.deepEqual([row.economicRequestId, row.at, row.space, row.provider, row.model, row.usd, row.spendClassification], [spend.id, spend.at, 'test-lab', 'xai', 'xai-tts', 0.0007, 'derived']);
  assert.match(row.note!, /eve, 45 characters/);
  for (const s of sent) { assert.equal(s.headers['X-LocAI-Client'], 'locai-app'); }

  // a clip made now: the row in the answer is recorded and ticked off too; the ask says whether Zero-egress is on
  sent = []; ticked = [];
  let ackSeen!: () => void; const acked = new Promise<void>(r => { ackSeen = r; });
  answer = s => {
    if (s.path === 'preview') return { ok: true, cached: false, estimatedUsd: 0.001, mime: 'audio/wav', audioBase64: 'AAAA', model: 'm', spend: { ...spend, id: 'tai-voice-preview-def-2', provider: 'gemini' } };
    ticked.push(s.body!.ids); ackSeen(); return { ok: true };
  };
  saveCloudPrefs({ zeroEgress: true });
  const clip = await previewAudio({ provider: 'gemini', voiceId: 'Despina', text: 'Hi.', tier: 'paid', apiKey: 'k' });
  await acked;
  saveCloudPrefs({ zeroEgress: false });
  assert.equal(clip.audioBase64, 'AAAA');
  assert.deepEqual(sent[0]!.body, { provider: 'gemini', voiceId: 'Despina', text: 'Hi.', tier: 'paid', apiKey: 'k', zeroEgress: true });
  assert.deepEqual(ticked, [['tai-voice-preview-def-2']]); assert.equal(rows().length, 2);
});

await provesAsync({ ...C, id: 'v68811.s2.gb.only_a_row_really_written_is_ticked_off_and_an_unknown_cost_stays_unknown', sourceRef: 'voicePreviews recordSpend → ledger projectLedgerReceipt' }, async () => {
  const ticked: string[][] = [];
  const held: PreviewSpend = { ...spend, id: 'tai-voice-preview-ghi-3', unsure: 'unknown', usd: 0.0007 };
  answer = s => { if (s.path === 'previews') return { ok: true, clips: [], spend: [held] }; ticked.push(s.body!.ids); return { ok: true }; };
  const transaction = IDBDatabase.prototype.transaction, warn = console.warn;
  IDBDatabase.prototype.transaction = function () { throw new Error('the disk refuses'); };
  console.warn = () => {};
  try { assert.deepEqual(await previewClips(), [], 'the read still answers'); } finally { IDBDatabase.prototype.transaction = transaction; console.warn = warn; }
  assert.deepEqual(ticked, [], 'not written, so the launcher keeps it');
  await previewClips();
  assert.deepEqual(ticked, [['tai-voice-preview-ghi-3']]);
  const row = rows().find(r => r.economicRequestId === held.id)!;
  assert.deepEqual([row.usd, row.spendClassification], [0, 'unknown']); assert.match(row.note!, /not known whether it charged \(about \$0\.00070 if it did\)/);
});

await provesAsync({ ...C, id: 'v68811.s2.gb.launcher_answers_are_read_safely', sourceRef: 'voicePreviews call / previewClips / previewAudio / clearPreviewClips / clipFor' }, async () => {
  answer = () => ({ ok: true });
  assert.deepEqual(await previewClips(), [], 'an answer without clips');
  assert.equal(await clearPreviewClips(), 0);
  assert.equal(sent.at(-1)!.method, 'DELETE');
  await assert.rejects(previewAudio({ provider: 'xai', voiceId: 'eve', text: 'Hi.', tier: 'paid' }), (e: PreviewError) => e.code === 'NO_AUDIO');
  answer = () => Response.json({ error: 'Zero-egress is on.', code: 'ZERO_EGRESS' }, { status: 403 });
  await assert.rejects(previewClips(), (e: PreviewError) => e.code === 'ZERO_EGRESS' && e.message === 'Zero-egress is on.');
  answer = () => { throw new TypeError('down'); };
  await assert.rejects(previewClips(), (e: PreviewError) => e.code === 'OFFLINE');
  const clips = [{ key: 'k', provider: 'xai' as const, voiceId: 'eve', text: 'Hi there.', bytes: 1, createdAt: 1, estimatedUsd: 0, model: 'xai-tts' }];
  assert.equal(clipFor(clips, 'xai', 'EVE', '  Hi \n there.  ')?.key, 'k');
  assert.equal(clipFor(clips, 'xai', 'rex', 'Hi there.'), null); assert.equal(clipFor(clips, 'gemini', 'eve', 'Hi there.'), null); assert.equal(clipFor(clips, 'xai', 'eve', ''), null);
});

await provesAsync({ ...C, id: 'v68811.s2.gb.which_google_key_and_his_saved_choices', sourceRef: 'voicePreviews geminiPreviewKeys, loadPreviewChoice' }, async () => {
  const keys = (c: 'free' | 'paid' | null) => { const k = geminiPreviewKeys(c); return [k.free, k.paid, k.tier, k.key]; };
  clearGeminiKey(); saveGeminiLiveFreeCredential('', 'f');
  assert.deepEqual(keys(null), [false, false, 'paid', undefined]);
  setGeminiKey('paid-k');
  for (const c of [null, 'free', 'paid'] as const) assert.deepEqual(keys(c), [false, true, 'paid', 'paid-k']);
  saveGeminiLiveFreeCredential('free-k', 'f');
  assert.deepEqual(keys(null), [true, true, 'free', 'free-k']);
  assert.deepEqual(keys('paid'), [true, true, 'paid', 'paid-k']);
  assert.deepEqual(keys('free'), [true, true, 'free', 'free-k']);
  clearGeminiKey();
  assert.deepEqual(keys('paid'), [true, false, 'free', 'free-k']);

  assert.deepEqual(loadPreviewChoice(), { provider: 'gemini', text: PREVIEW_TEXT_DEFAULT, voice: {}, tier: null });
  savePreviewChoice({ provider: 'xai', text: '', voice: { xai: 'rex', gemini: 'Nobody' }, tier: 'paid' });
  assert.deepEqual(loadPreviewChoice(), { provider: 'xai', text: '', voice: { xai: 'rex' }, tier: 'paid' }, 'a voice the roster no longer has is dropped');
});

await provesAsync({ ...C, id: 'v68811.s2.gb.one_clip_plays_at_a_time_and_stop_stops_it', sourceRef: 'voicePreviews readyPreview, playPreview, stopPreview' }, async () => {
  const log: string[] = [], made: any[] = [];
  let refuse: Error | null = null;
  setPreviewAudioForTests(() => { const a: any = { src: '', onended: null, onerror: null, play: async () => { log.push(`play ${a.src.slice(0, 5)}`); if (refuse) throw refuse; }, pause: () => { log.push('pause'); }, removeAttribute: (n: string) => { if (n === 'src') a.src = ''; } }; made.push(a); return a; });
  const revoke = URL.revokeObjectURL, revoked: string[] = [];
  URL.revokeObjectURL = (u: string) => { revoked.push(u); revoke(u); };
  let changes = 0; const off = subscribePreview(() => { changes++; });
  try {
    assert.equal(stopPreview(), false, 'nothing playing');
    const ticket = readyPreview('one');
    assert.equal(made.length, 1); assert.deepEqual(log, ['play data:'], 'started on silence in the press'); assert.equal(previewPlaying(), null);
    assert.equal(previewActive(), 'one', 'on its way'); assert.equal(previewWanted(ticket), true); assert.ok(changes >= 1);
    assert.equal(stopPreview(), true, 'Stop while waiting'); assert.equal(previewActive(), null); assert.equal(previewWanted(ticket), false); assert.equal(stopPreview(), false);
    const first_ = readyPreview('a'), second = readyPreview('b');
    assert.equal(previewActive(), 'b', 'a second press replaces the first'); assert.equal(previewWanted(first_), false); assert.equal(previewWanted(second), true);
    stopPreview(); changes = 0; log.length = 0;
    const clip = { mime: 'audio/wav', audioBase64: Buffer.from('RIFFxxxx').toString('base64') };
    await playPreview('one', clip);
    assert.equal(previewPlaying(), 'one'); assert.equal(previewActive(), 'one'); const first = made[0].src; assert.match(first, /^blob:/); assert.equal(made.length, 1, 'the same element');
    await playPreview('two', clip);
    assert.equal(previewPlaying(), 'two'); assert.deepEqual(revoked, [first], 'the first is let go');
    assert.equal(stopPreview(), true); assert.equal(previewPlaying(), null); assert.equal(made[0].src, ''); assert.equal(revoked.length, 2); assert.ok(changes >= 4);
    await playPreview('three', clip); made[0].onended(); assert.equal(previewPlaying(), null, 'ended');
    await playPreview('four', clip); made[0].onerror(); assert.equal(previewPlaying(), null, 'an error ends it');
    refuse = Object.assign(new Error('x'), { name: 'NotAllowedError' });
    await assert.rejects(playPreview('five', clip), (e: PreviewError) => e.code === 'PLAYBACK'); assert.equal(previewPlaying(), null);
    refuse = Object.assign(new Error('x'), { name: 'AbortError' });
    await playPreview('six', clip);   // cut off by another: not an error
  } finally { off(); URL.revokeObjectURL = revoke; setPreviewAudioForTests(null); }
});

finishEvidenceSuite('v6.8.8.11 session 2 Gate B (cloud voice previews, page side)');
