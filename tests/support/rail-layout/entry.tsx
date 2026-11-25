// v6.8.8 Gate C — the page the rail layout test opens in headless Chrome (tests/mounted-ui/v688-gate-c-rail-layout.ts, run
// by ./run.mjs). TAI's settings rail at 270 px with the app's own stylesheet: the real Apple Cloud card (AppleCloudSettings)
// and, beneath it, the real Ambient listening card with Wake phrases and time open (AmbientListeningSetting, off). No
// launcher: every request answers 404, which the rail treats as "not checked". Nothing is captured or sent.
import '../../../src/index.css';
import { createRoot } from 'react-dom/client';
import { AppleCloudSettings } from '../../../src/components/TaiCloudLanes';
import { AmbientListeningSetting } from '../../../src/components/TaiAlwaysOnPanel';
import { CapabilitySwitch } from '../../../src/components/CapabilitySwitch';
import { Toggle } from '../../../src/components/ui';
import { TaiWorkingMode } from '../../../src/components/TaiWorkingMode';
import { TaiSetupCard } from '../../../src/components/TaiSetupCard';
import { newTaiSession, type TaiSessionV1 } from '../../../src/utils/tai/sessionProtocol';

export const RAIL_PX = 270;
globalThis.fetch = (async () => new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };
const boxOf = (e: Element | null): Box | null => { if (!e) return null; const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
const q = (sel: string) => document.querySelector(sel);
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

/** The boxes that matter, in the scheme the browser is emulating now. */
async function run() {
  await wait(150);
  // v6.8.8.2 B9: the three-way card is retired; the Apple's private cloud section and its pointer line are measured.
  const card = q('[data-tai-cloud-lane="apple-cloud"]'), group = card?.querySelector('[role="radiogroup"]') ?? null;
  const radios = group ? Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]')) : [];
  const wake = q('[data-tai-ambient-setup]'), heyTy = q('[role="switch"][aria-label="Also wake on Hey Ty"]');
  return {
    dark: matchMedia('(prefers-color-scheme: dark)').matches,
    rail: boxOf(q('[data-rail]')), card: boxOf(card), group: boxOf(group), help: boxOf(q('[data-tai-cloud-pointer]')),
    radios: radios.map(r => ({ text: r.textContent, box: boxOf(r), truncated: r.scrollWidth > r.clientWidth + 1, checked: r.getAttribute('aria-checked') })),
    groupClass: group?.className ?? null,
    ambient: boxOf(q('[data-tai-ambient-setting] > div')),
    wake: boxOf(wake), heyTy: boxOf(heyTy), heyTyClass: heyTy?.className ?? null,
    fields: Array.from(wake?.querySelectorAll('input') ?? []).map(i => boxOf(i)),
    cardBg: card ? getComputedStyle(card).backgroundColor : null, cardText: card ? getComputedStyle(card).color : null,
    // v6.8.8 D2: every switch's track (size and colour), on TAI's panels under a shell whose brain is Qwen + Apple, and one
    // shared Toggle outside TAI's panels
    switches: Array.from(document.querySelectorAll<HTMLElement>('[data-switch-probe] [role="switch"]')).map(b => {
      const t = b.querySelector('.ui-toggle-track'), r = t?.getBoundingClientRect();
      return { name: b.closest('[data-switch-probe]')!.getAttribute('data-switch-probe'), on: b.getAttribute('aria-checked'), cls: b.className, w: r?.width ?? -1, h: r?.height ?? -1, bg: t ? getComputedStyle(t).backgroundColor : null };
    }),
    // v6.8.8 Gate A item 9: the working mode's selected choice, in the same tinted rail as the switches above and outside it;
    // and "How TIA is set up" (its box and its four lines)
    segments: Array.from(document.querySelectorAll<HTMLElement>('[data-segment-probe] [role="radio"][aria-checked="true"]')).map(b => ({
      name: b.closest('[data-segment-probe]')!.getAttribute('data-segment-probe'), border: getComputedStyle(b).borderTopColor, bg: getComputedStyle(b).backgroundColor, color: getComputedStyle(b).color })),
    setup: boxOf(q('[data-tai-setup]')), setupRail: boxOf(q('[data-setup-rail]')), setupLines: Array.from(document.querySelectorAll('[data-tai-setup-line]')).map(e => e.textContent),
  };
}
(window as unknown as { railLayout: unknown }).railLayout = { run };
const off = { armed: false, wakePhrases: ['Hey TAI'], until: null, endedBy: null };
/** A session whose last reply Apple gave in its tool profile, in the working state Auto chose (Inspection). */
const SESSION: TaiSessionV1 = { ...newTaiSession({ sessionId: 'rail-layout', mode: 'qwen-apple', at: 0 }), turns: [{ id: 'a1', role: 'assistant', responseId: 'r1', source: 'apple-intelligence',
  generatedText: 'Here.', heardText: 'Here.', heardMs: 0, delivery: 'shown', startedAt: 0, updatedAt: 0,
  route: { answeredBy: 'apple', workingState: 'inspection', appleProfile: { session: 'profiles', name: 'tool', switched: false, guardrails: 'default' } } }] as unknown as TaiSessionV1['turns'] };
createRoot(document.getElementById('root')!).render(<>
  <aside data-rail style={{ width: RAIL_PX, padding: 10, boxSizing: 'border-box', background: 'var(--bg)' }}>
    <div className="tai-contextual-settings">
      <AppleCloudSettings />
      <AmbientListeningSetting ambient={off} modeLabel="Qwen + Apple Intelligence" canArm onArm={() => undefined} onDisarm={() => undefined} />
    </div>
  </aside>
  {/* v6.8.8 D2: the shell carries the selected brain the way App.tsx does (data-tai-brain); its layout is switched off here */}
  <div className="app-shell" data-tai-brain="hybrid" style={{ display: 'block', height: 'auto', overflow: 'visible', width: RAIL_PX }}>
    <div className="tai-contextual-settings">
      <div data-switch-probe="ambient-on"><CapabilitySwitch glyph="◎" label="Ambient listening" blurb="Listening" hint="" on onToggle={() => undefined} /></div>
      <div data-switch-probe="ambient-off"><CapabilitySwitch glyph="◎" label="Ambient listening" blurb="Off" hint="" on={false} onToggle={() => undefined} /></div>
      <div data-switch-probe="toggle-on"><Toggle checked label="A setting" onChange={() => undefined} /></div>
    </div>
    <div className="tai-controls"><div data-switch-probe="calm-on"><CapabilitySwitch glyph="◌" label="Calm motion" blurb="Reduce visual motion." hint="" on onToggle={() => undefined} /></div></div>
    <div data-switch-probe="elsewhere-on"><Toggle checked label="Outside TAI" onChange={() => undefined} /></div>
    {/* v6.8.8 Gate A item 9: the working mode (Auto chosen) in TIA's tinted rail, and the same control outside her panels */}
    <div className="tai-contextual-settings" data-setup-rail style={{ width: RAIL_PX, padding: 10, boxSizing: 'border-box' }}>
      <TaiSetupCard session={SESSION} local onOpenCapabilities={() => undefined} />
      <div data-segment-probe="rail"><TaiWorkingMode local /></div>
    </div>
    <div data-segment-probe="elsewhere"><TaiWorkingMode local /></div>
  </div>
  </>);
