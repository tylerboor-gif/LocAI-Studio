// v6.8.8 Gate T, first push, mounted: the voice card (21 voices, a play button each, "Use for TIA", the preload choice as a
// segmented control, credits shown open: no caret dropdown and no caret fold) and the wake test card (arms with one phrase
// as a wake test; wakes and misses counted; a miss shown as first letters; the wake phrases are saved). $0.
// v6.8.8 Gate A2 (item 9, Ty 11-22): the wake test is done, so its card left the rail; the wake phrases card stays.
import '../support/setup';
import { strict as assert } from 'node:assert';
import TestRenderer, { act } from 'react-test-renderer';
import { TaiPocketVoices } from '../../src/components/TaiPocketVoices';
import { AmbientListeningSetting } from '../../src/components/TaiAlwaysOnPanel';
import { POCKET_VOICE_PACK } from '../../scripts/locai-pocket-service.mjs';
import { loadWakeSetup, type AmbientState } from '../../src/utils/tai/ambient/ambient';
import { loadTtsPrefs } from '../../src/utils/tai/ttsPrefs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const realFetch = globalThis.fetch;

await provesAsync({ claim: ['v688.t.voice_card_audition_no_carets'], id: 'v688.t.voice_card_mounted', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiPocketVoices: roster → rows with Play and Use for TIA; Segmented preload; credits open' }, async () => {
  const roster = { ok: true, version: '4.0.1', credit: 'Voice: Kyutai Pocket TTS (CC BY 4.0).', voiceLicensesVerified: false,
    voices: POCKET_VOICE_PACK.map((v: { id: string; name: string; gender?: string; source: string; license: string; nonCommercial?: boolean }, i: number) => ({ id: `pocket:${v.id}`, name: v.name, gender: v.gender ?? null, source: v.source, license: v.license, nonCommercial: !!v.nonCommercial, licenseVerified: false, installed: true, listed: i < 9, warm: false,
      ...(v.id === 'alba' ? { loadError: 'The alba voice is not in the Hugging Face cache.' } : {}) })) };
  globalThis.fetch = (async (input: RequestInfo | URL) => String(input).endsWith('/tai/pocket/voices') ? new Response(JSON.stringify(roster), { headers: { 'Content-Type': 'application/json' } }) : new Response('{}', { status: 404 })) as typeof fetch;
  try {
    const used: string[] = [];
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<TaiPocketVoices activeVoiceId="pocket:vera" onUse={id => used.push(id)} />); }); await settle(60);
    const rows = r.root.findAll(n => n.type === 'li' && typeof n.props['data-pocket-voice'] === 'string');
    assert.equal(rows.length, 21, 'all 21 English presets');
    const buttons = (row: TestRenderer.ReactTestInstance) => row.findAll(n => n.type === 'button');
    for (const row of rows) {
      const b = buttons(row);
      assert.equal(b.length, 2, 'a play button and a use button on every voice');
      assert.match(String(b[0].props['aria-label']), /^Play /);
    }
    assert.match(text(r.root), /TIA’s voice · Kyutai Pocket TTS/);
    const vera = rows.find(x => x.props['data-pocket-voice'] === 'pocket:vera')!, marius = rows.find(x => x.props['data-pocket-voice'] === 'pocket:marius')!, alba = rows.find(x => x.props['data-pocket-voice'] === 'pocket:alba')!;
    assert.match(text(vera), /Vera · TIA’s voice/); assert.equal(text(buttons(vera)[1]), 'In use');
    assert.equal(text(buttons(marius)[1]), 'Use for TIA');
    assert.match(text(marius), /not in your voice manifest; served by name/); assert.ok(!/Man|Woman/.test(text(marius)), 'no gender where the source states none');
    assert.match(text(alba), /This voice did not load: The alba voice is not in the Hugging Face cache\./);
    await act(async () => { buttons(marius)[1].props.onClick(); });
    assert.deepEqual(used, ['pocket:marius']);
    // No caret dropdown, no caret fold: the preload choice is a radiogroup, the credits are plain text that is already there.
    assert.equal(r.root.findAll(n => n.type === 'select' || n.type === 'details' || n.type === 'summary').length, 0);
    assert.equal(r.root.findAll(n => n.type === 'button' && n.props['aria-expanded'] !== undefined).length, 0, 'nothing folds');
    const seg = r.root.findAll(n => n.props?.role === 'radiogroup' && n.props['aria-label'] === 'When Kyutai Pocket TTS loads' && typeof n.type === 'string')[0];
    assert.ok(seg, 'the preload choice is a segmented control');
    const start = seg.findAll(n => n.type === 'button' && n.props['data-segment'] === 'start')[0];
    await act(async () => { start.props.onClick(); });
    assert.equal(loadTtsPrefs().pocketPreload, 'start');
    assert.match(text(r.root), /Credits and licences · pocket-tts 4\.0\.1/);
    assert.match(text(r.root), /Marius: voice-donations \(Selfie\.wav\), CC0/);
    assert.match(text(r.root), /Cosette: Expresso ex04, CC BY-NC 4\.0/);
  } finally { globalThis.fetch = realFetch; }
});

await provesAsync({ claim: ['v688.t.wake_phrases_saved'], id: 'v688.t.wake_phrases_card_mounted', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiAlwaysOnPanel.AmbientListeningSetting: Wake phrases and time card → saveWakeSetup; the switch → onArm' }, async () => {
  const armed: Array<{ wakePhrases: string[]; minutes: number; wakeTest?: boolean }> = [];
  const off: AmbientState = { armed: false, wakePhrases: ['Hey TIA', 'TIA'], until: null, endedBy: null };
  const Panel = ({ ambient }: { ambient: AmbientState }) => <AmbientListeningSetting ambient={ambient} modeLabel="Qwen + Apple Intelligence" canArm onArm={o => armed.push(o)} onDisarm={() => {}} />;
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<Panel ambient={off} />); }); await settle();
  const input = (label: string) => r.root.findAll(n => n.type === 'input' && n.props['aria-label'] === label)[0];
  // The wake phrases are saved as they are typed, and read back by the next mount.
  assert.equal(input('Wake phrases').props.value, 'Hey TIA, TIA', 'item 10: the default');
  // Item 10: the "Also answer to Hey Ty" switch is retired.
  assert.equal(r.root.findAll(n => n.props?.role === 'switch' && /Hey Ty/.test(String(n.props['aria-label']))).length, 0); assert.ok(!/Hey Ty/.test(text(r.root)));
  await act(async () => { input('Wake phrases').props.onChange({ target: { value: 'Hey TIA, Hey Tia' } }); });
  assert.equal(loadWakeSetup().phrases, 'Hey TIA, Hey Tia');
  await act(async () => { r.unmount(); r = TestRenderer.create(<Panel ambient={off} />); }); await settle();
  assert.equal(input('Wake phrases').props.value, 'Hey TIA, Hey Tia');
  // Ty, 11-22: the wake test is done (Gate T: 'Hey TIA', spelling 'tia'); the card leaves the rail. No Wake test card, no
  // test phrase, no Start, Finish or Copy, and switching ambient listening on arms the saved phrases, never as a wake test.
  assert.equal(r.root.findAll(n => n.props?.['data-tai-wake-test'] !== undefined || n.props?.['data-wake-test-start'] !== undefined || n.props?.['data-wake-test-copy'] !== undefined).length, 0);
  assert.equal(r.root.findAll(n => n.type === 'input' && n.props['aria-label'] === 'Wake test phrase').length, 0);
  assert.ok(!/Wake test|Start wake test/.test(text(r.root)));
  const sw = r.root.findAll(n => n.props?.role === 'switch' && typeof n.props.onClick === 'function')[0];
  await act(async () => { sw.props.onClick(); });
  assert.deepEqual(armed, [{ wakePhrases: ['Hey TIA', 'Hey Tia'], minutes: loadWakeSetup().minutes }]);
  assert.equal(r.root.findAll(n => n.type === 'input' && n.props.type === 'checkbox').length + r.root.findAll(n => n.type === 'select' || n.type === 'details').length, 0);
});

finishEvidenceSuite();
