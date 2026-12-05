// v6.8.8 Gate A item 9, mounted: "How TIA is set up" in her settings rail, and Speed made findable.
//   1. The card shows four plain lines (conversation style, working mode, Apple's profile for the last turn, tools) and
//      nothing to set: no radio, switch, field, menu, fold or checkbox; one jump, to What TIA can do, where tools are set.
//   2. It is live: a new style, a new pin, Auto's pick for a new reply and Apple's profile for a new turn each change its
//      line without remounting; a reply Qwen gave says Apple's profile had none that turn.
//   3. Speed: its own help line says it applies to every voice, Pocket voices included (in code: an Apple voice takes the
//      speed as its rate, a Pocket voice as LocAI Voice's time-stretch; appleSpeechAdapter.speechVoiceFields). The voice
//      card names where it is (TIA Voice › How TIA speaks › Speed) and its "Go to Speed" puts the focus on the slider.
// Real components and stores. $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiSetupCard } from '../../src/components/TaiSetupCard';
import { TaiVoiceDelivery } from '../../src/components/TaiVoiceDelivery';
import { TaiPocketVoices } from '../../src/components/TaiPocketVoices';
import { saveTaiProfile, restoreTaiBehaviorDefaults } from '../../src/utils/tai/behaviorPrefs';
import { saveWorkingMode, resetWorkingStateForTests } from '../../src/utils/tai/workingMode';
import { speechVoiceFields } from '../../src/utils/tai/appleSpeechAdapter';
import { saveTtsPrefs } from '../../src/utils/tai/ttsPrefs';
import { newTaiSession, type TaiSessionV1, type TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: 'v688.gatea.setup_card_and_speed', evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const reply = (id: string, route: Partial<TaiTurnRoute>) => ({ id, role: 'assistant', responseId: `r-${id}`, source: 'apple-intelligence', generatedText: 'Here.', heardText: 'Here.', heardMs: 0,
  delivery: 'shown', startedAt: 0, updatedAt: 0, route: { answeredBy: 'apple', ...route } }) as unknown as TaiSessionV1['turns'][number];
const sessionWith = (...turns: TaiSessionV1['turns']): TaiSessionV1 => ({ ...newTaiSession({ sessionId: 'gate-a', mode: 'qwen-apple', at: 0 }), turns });
const fresh = () => { restoreTaiBehaviorDefaults(); saveWorkingMode('auto'); resetWorkingStateForTests(); };

async function mount(node: React.ReactNode) {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(40); });
  const q = (sel: string) => host.querySelector(sel) as HTMLElement | null, qa = (sel: string) => Array.from(host.querySelectorAll(sel)) as HTMLElement[];
  return { host, q, qa, root,
    line: (id: string) => q(`[data-tai-setup-row="${id}"] [data-tai-setup-line]`)?.textContent ?? '',
    render: async (n: React.ReactNode) => { await act(async () => { root.render(n); await settle(); }); },
    unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
}

await provesAsync({ ...C, id: 'v688.gatea.setup_card_four_plain_lines_one_jump', sourceRef: 'TaiSetupCard → CapabilityCard; behaviorPrefs, workingMode, the turn record (route.workingState, route.appleProfile)' }, async () => {
  fresh();
  const opened: string[] = [];
  const m = await mount(<TaiSetupCard session={sessionWith()} local onOpenCapabilities={() => opened.push('capabilities')} />);
  try {
    assert.equal(m.qa('[data-tai-setup]').length, 1, 'one card');
    assert.match(m.q('[data-tai-setup]')!.textContent ?? '', /^How TIA is set up/);
    assert.deepEqual(m.qa('[data-tai-setup-row]').map(r => r.getAttribute('data-tai-setup-row')), ['style', 'working', 'apple-profile', 'tools']);
    assert.match(m.line('style'), /^Casual\. Your choice, set above; it changes how she talks, nothing else\./);
    assert.equal(m.line('working'), 'Auto. It picks for each reply; no reply yet.');
    assert.match(m.line('apple-profile'), /^No reply yet\. LocAI picks light or tool for each of Apple’s turns; the deep brain has none\./);
    assert.match(m.line('tools'), /^Set only in Abilities\. LocAI approves every action\./);
    // Nothing to set here: plain text and one jump.
    assert.equal(m.qa('select, input, textarea, details, summary, [role="radio"], [role="switch"], [role="listbox"], [aria-haspopup], [aria-expanded]').length, 0, 'no control beyond plain text');
    const buttons = m.qa('button');
    assert.deepEqual(buttons.map(b => b.getAttribute('data-tai-setup-jump')), ['tools'], 'one jump, on the tools line');
    await act(async () => { buttons[0]!.click(); await settle(); });
    assert.deepEqual(opened, ['capabilities'], 'it opens Abilities');
  } finally { await m.unmount(); fresh(); }
});

await provesAsync({ ...C, id: 'v688.gatea.setup_card_is_live', sourceRef: 'TaiSetupCard: subscribeTaiBehavior, subscribeWorkingMode, the session prop (each turn record)' }, async () => {
  fresh();
  const m = await mount(<TaiSetupCard session={sessionWith()} local />);
  try {
    await act(async () => { saveTaiProfile('professional'); await settle(); });
    assert.match(m.line('style'), /^Professional\./, 'a new style shows without remounting');
    await m.render(<TaiSetupCard session={sessionWith(reply('a1', { workingState: 'research', appleProfile: { session: 'profiles', name: 'light', switched: false, guardrails: 'default' } }))} local />);
    assert.equal(m.line('working'), 'Auto chose Review sources for the last reply: the sources you gave her or allowed.');
    assert.match(m.line('apple-profile'), /^Light for the last turn\. LocAI picks it; the deep brain has none\./);
    await m.render(<TaiSetupCard session={sessionWith(reply('a1', { workingState: 'research' }), reply('a2', { workingState: 'inspection', appleProfile: { session: 'profiles', name: 'tool', switched: true, guardrails: 'default' } }))} local />);
    assert.match(m.line('working'), /^Auto chose Inspection for the last reply: what you showed her\./, 'the newest reply, not the first');
    assert.match(m.line('apple-profile'), /^Tool for the last turn\./);
    await m.render(<TaiSetupCard session={sessionWith(reply('a3', { answeredBy: 'qwen', deepBrain: 'qwen', workingState: 'conversation' } as never))} local />);
    assert.match(m.line('apple-profile'), /^None for the last turn: Qwen answered it\./, 'Qwen has no profile');
    // v6.8.8.4 A5: the deep seat is named by the brain its record names; no seat recorded, no brain named
    await m.render(<TaiSetupCard session={sessionWith(reply('a4', { answeredBy: 'qwen', deepBrain: 'pcc', workingState: 'conversation' } as never))} local />);
    assert.match(m.line('apple-profile'), /^None for the last turn: Private cloud answered it\./);
    await m.render(<TaiSetupCard session={sessionWith(reply('a5', { answeredBy: 'qwen', workingState: 'conversation' }))} local />);
    assert.match(m.line('apple-profile'), /^None for the last turn: the deep brain answered it\./); assert.doesNotMatch(m.line('apple-profile'), /Qwen/);
    await act(async () => { saveWorkingMode('planning'); await settle(); });
    assert.equal(m.line('working'), 'Pinned to Planning: planning the steps with you.', 'the pin, with its one focus line');
    await act(async () => { saveWorkingMode('auto'); await settle(); });
    await m.render(<TaiSetupCard session={sessionWith()} local={false} />);
    assert.equal(m.line('working'), 'Auto. Used when TIA runs on this Mac; this session takes none.', 'no claim about a reply on a session that takes no working state');
  } finally { await m.unmount(); fresh(); }
});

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

finishEvidenceSuite('v6.8.8 Gate A item 9 — How TIA is set up (live, plain), and Speed findable from the voice card');
