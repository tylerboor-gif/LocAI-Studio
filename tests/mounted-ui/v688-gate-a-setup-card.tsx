// v6.8.8 Gate A item 9, mounted: Speed made findable.
// v6.8.8.11 s5 (Gate B, rule 19): the "How TIA is set up" card this file also proved is removed (it read back what stands above it in the rail),
// so its two proofs are gone; v68811-s5-gate-b-ui.tsx proves the rail no longer holds it. The Speed proof below is unchanged.
//   Speed: its own help line says it applies to every voice, Pocket voices included (in code: an Apple voice takes the speed as its rate, a Pocket
//   voice as LocAI Voice's time-stretch; appleSpeechAdapter.speechVoiceFields). The voice card names where it is (TIA Voice › How TIA speaks › Speed)
//   and its "Go to Speed" puts the focus on the slider.
// Real components and stores. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiVoiceDelivery } from '../../src/components/TaiVoiceDelivery';
import { TaiPocketVoices } from '../../src/components/TaiPocketVoices';
import { speechVoiceFields } from '../../src/utils/tai/appleSpeechAdapter';
import { saveTtsPrefs } from '../../src/utils/tai/ttsPrefs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: 'v688.gatea.setup_card_and_speed',   // the declared name, kept (utils/bench/planIntent.ts)
   evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));

async function mount(node: React.ReactNode) {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(40); });
  const q = (sel: string) => host.querySelector(sel) as HTMLElement | null;
  return { q, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
}

await provesAsync({ ...C, id: 'v688.gatea.speed_applies_to_every_voice_and_the_voice_card_points_to_it', sourceRef: 'TaiVoiceDelivery Speed help; TaiPocketVoices pointer and jump; appleSpeechAdapter.speechVoiceFields' }, async () => {
  // What the help line says, checked in code first: one saved speed reaches an Apple voice (its rate) and a Pocket voice (speed).
  saveTtsPrefs({ speed: 1.25 });
  try {
    const pocket = speechVoiceFields('pocket:vera', true), apple = speechVoiceFields('com.apple.voice.premium.en-US.Zoe', false);
    assert.equal(pocket.speed, 1.25, 'a Pocket voice is sent the speed');
    assert.equal(typeof apple.rate, 'number', 'an Apple voice is sent a rate from the same speed');
  } finally { saveTtsPrefs({ speed: 1 }); }
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ ok: true, credit: 'Kyutai Pocket TTS', voices: [] }), { headers: { 'Content-Type': 'application/json' } })) as typeof fetch;
  const m = await mount(<><TaiVoiceDelivery voiceId={null} /><TaiPocketVoices activeVoiceId="pocket:vera" /></>);
  try {
    const slider = m.q('[data-tai-voice-speed] input[type="range"]')!, help = m.q('[data-tai-voice-speed-help]')!;
    assert.equal(help.textContent, 'Applies to every voice, Pocket voices included, from TIA’s next sentence.');
    assert.equal(slider.getAttribute('aria-describedby'), help.id, 'the slider is described by its own help line');
    assert.equal(m.q('[data-pocket-speed-pointer]')?.textContent, 'How fast she talks: TIA Voice › How TIA speaks › Speed. Go to Speed');
    // linkedom (tests/support/setup.ts) keeps no focus, so the slider's own focus() records the call, as export-button-portal does.
    let focusedSlider = false;
    (slider as HTMLInputElement).focus = () => { focusedSlider = true; };
    await act(async () => { m.q('[data-pocket-speed-jump]')!.click(); await settle(); });
    assert.ok(focusedSlider, '"Go to Speed" puts the focus on the Speed slider');
  } finally { await m.unmount(); globalThis.fetch = realFetch; }
});

finishEvidenceSuite('v6.8.8 Gate A item 9 — Speed findable from the voice card');
