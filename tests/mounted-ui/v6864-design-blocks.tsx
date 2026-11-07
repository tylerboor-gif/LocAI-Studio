// v6.8.6.4 Gate 5 — the shared building blocks, the mobile signal bars and the two converted reference pages, mounted.
// Production components only: src/components/ui, TaiRemoteGlyph (with the real remotePresence store), TaiRemoteAccessPanel
// and TaiVoiceDelivery. Visual look (glass, both themes) is checked by the owner at Owner Stop B from PR screenshots.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Toggle, Select, Disclosure, SettingRow, Field, Button, Readout, Surface, PageColumns } from '../../src/components/ui';
import { TaiRemoteGlyph, signalBarsPhase } from '../../src/components/tai/TaiRemoteGlyph';
import { setRemotePresence } from '../../src/utils/tai/remote/remotePresence';
import { TaiRemoteAccessPanel } from '../../src/components/TaiRemoteAccessPanel';
import { TaiVoiceDelivery } from '../../src/components/TaiVoiceDelivery';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: 'v6864.g5_design_blocks', evidence: 'production-mount' as const };
const settle = () => new Promise(r => setTimeout(r, 20));
const mount = () => { const host = document.createElement('div'); document.body.append(host); return { host, root: createRoot(host) }; };
const click = async (el: Element | null) => { assert.ok(el); await act(async () => { (el as HTMLElement).click(); await settle(); }); };
const key = async (el: Element | null, k: string) => { assert.ok(el); await act(async () => { const ev = new domWindow.Event('keydown', { bubbles: true }); Object.defineProperty(ev, 'key', { value: k }); el!.dispatchEvent(ev); await settle(); }); };

await provesAsync({ ...C, id: 'v6864.g5.blocks_are_accessible_controls', sourceRef: 'src/components/ui (Toggle, Select, Disclosure, SettingRow, Field, Button, Readout, Surface, PageColumns)' }, async () => {
  const seen: string[] = [];
  function Fixture() {
    const [on, setOn] = useState(false), [v, setV] = useState<'a' | 'b' | 'c'>('a');
    return <PageColumns main={<Surface><SettingRow label="Feature" help="One line." control={<Toggle label="Feature" checked={on} onChange={x => { setOn(x); seen.push(`toggle:${x}`); }} />} />
      <Select label="Pick" value={v} onChange={x => { setV(x); seen.push(`select:${x}`); }} options={[{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }, { value: 'c', label: 'Gamma' }]} />
      <Field aria-label="Name" /><Button variant="danger">Remove</Button><Readout label="Level" value="-18" unit="dBFS" /></Surface>}
      side={<Disclosure title="Details"><p>Hidden text</p></Disclosure>} />;
  }
  const { host, root } = mount();
  try {
    await act(async () => { root.render(<Fixture />); await settle(); });
    const sw = host.querySelector('[role="switch"]')!;
    assert.equal(sw.getAttribute('aria-checked'), 'false'); assert.match(sw.textContent ?? '', /Off/);
    await click(sw); assert.equal(sw.getAttribute('aria-checked'), 'true'); assert.match(sw.textContent ?? '', /On/, 'the state is a word, not only a colour');
    const btn = host.querySelector('[aria-haspopup="listbox"]')!;
    assert.equal(btn.getAttribute('aria-expanded'), 'false'); assert.equal(host.querySelector('select'), null, 'no native select');
    await click(btn); assert.equal(btn.getAttribute('aria-expanded'), 'true');
    const list = host.querySelector('[role="listbox"]')!;
    assert.equal(list.querySelectorAll('[role="option"]').length, 3); assert.equal(list.querySelector('[aria-selected="true"]')!.textContent, 'Alpha');
    await key(list, 'ArrowDown'); await key(list, 'ArrowDown'); await key(list, 'Enter');
    assert.deepEqual(seen, ['toggle:true', 'select:c']); assert.equal(host.querySelector('[role="listbox"]'), null, 'Enter chooses and closes');
    assert.match(btn.getAttribute('aria-label') ?? '', /Pick: Gamma/);
    await click(btn); await key(host.querySelector('[role="listbox"]'), 'Escape'); assert.equal(host.querySelector('[role="listbox"]'), null, 'Escape closes');
    const d = host.querySelector('.ui-disclosure-button')!;
    assert.equal(d.getAttribute('aria-expanded'), 'false'); assert.ok(host.querySelector('.ui-disclosure-body')!.hasAttribute('hidden'));
    await click(d); assert.equal(d.getAttribute('aria-expanded'), 'true'); assert.ok(!host.querySelector('.ui-disclosure-body')!.hasAttribute('hidden'));
    assert.ok(host.querySelector('.ui-surface.ui-surface--1')); assert.ok(host.querySelector('.ui-page-columns .ui-page-side'));
    assert.ok(host.querySelector('.ui-field.ui-field--md'), 'a field has a sensible width by default');
  } finally { await act(async () => root.unmount()); host.remove(); }
});

await provesAsync({ ...C, id: 'v6864.g5.signal_bars_honest_states', sourceRef: 'TaiRemoteGlyph ← remotePresence (set only by the remote relay)' }, async () => {
  assert.equal(signalBarsPhase('idle', false, false), null);
  assert.equal(signalBarsPhase('waiting', false, false), 'arriving');
  assert.equal(signalBarsPhase('responding', false, false), 'arriving', 'thinking: the sequence');
  assert.equal(signalBarsPhase('responding', true, false), 'answering', 'answering: steady');
  const { host, root } = mount();
  try {
    setRemotePresence('idle');
    await act(async () => { root.render(<TaiRemoteGlyph answering={false} />); await settle(); });
    assert.equal(document.querySelector('.tai-signal-bars'), null, 'nothing without a real remote request');
    await act(async () => { setRemotePresence('waiting', 'Ty’s iPhone'); await settle(); });
    const mark = () => document.querySelector('.tai-signal-bars');
    assert.equal(mark()?.getAttribute('data-signal-phase'), 'arriving'); assert.equal(mark()?.getAttribute('aria-label'), 'Answering your phone');
    assert.equal(mark()!.querySelectorAll('.tai-signal-bar').length, 4, 'four ascending bars');
    await act(async () => { setRemotePresence('responding', 'Ty’s iPhone'); root.render(<TaiRemoteGlyph answering />); await settle(); });
    assert.equal(mark()?.getAttribute('data-signal-phase'), 'answering');
    await act(async () => { setRemotePresence('idle'); await settle(); });
    assert.equal(mark()?.getAttribute('data-signal-phase'), 'fading', 'fades when the reply is done');
    await act(async () => { await new Promise(r => setTimeout(r, 800)); });
    assert.equal(mark(), null, 'then gone');
  } finally { setRemotePresence('idle'); await act(async () => root.unmount()); host.remove(); }
});

await provesAsync({ ...C, id: 'v6864.g5.reference_pages_use_the_blocks', sourceRef: 'TaiRemoteAccessPanel (Native capabilities) + TaiVoiceDelivery (TAI Voice)' }, async () => {
  const posts: Array<Record<string, unknown>> = [];
  const state = { enabled: true, listening: true, port: 8899, ownerLogin: 'ty@example.com', lookSenses: false, devices: [{ id: 'd1', name: 'Ty’s iPhone', pairedAt: 1, lastSeenAt: 2, revokedAt: null }], killedAt: null, pairing: { active: false }, relayOnline: true, loadError: null };
  const oldFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    if (String(url).endsWith('/state')) return new Response(JSON.stringify(state));
    const body = JSON.parse(String(init?.body ?? '{}')); posts.push(body); if (typeof body.lookSenses === 'boolean') state.lookSenses = body.lookSenses;
    return new Response('{}');
  }) as typeof fetch;
  const { host, root } = mount();
  try {
    await act(async () => { root.render(<TaiRemoteAccessPanel />); await settle(); });
    for (let i = 0; i < 50 && !host.querySelector('[data-remote-look]'); i++) await act(async () => { await settle(); });
    assert.equal(host.querySelector('input[type="checkbox"]'), null, 'no raw checkbox'); assert.equal(host.querySelector('details'), null, 'no bare caret');
    const look = host.querySelector('[data-remote-look]')!;
    assert.equal(look.getAttribute('role'), 'switch'); await click(look);
    assert.deepEqual(posts.at(-1), { lookSenses: true });
    assert.ok(host.querySelector('.ui-field--md'), 'the login field is not full-bleed');
    assert.ok(host.querySelector('[data-remote-device="d1"].ui-list-row'), 'device rows are styled');
    assert.ok([...host.querySelectorAll('.ui-disclosure-button')].some(b => /Set up Tailscale Serve/.test(b.textContent ?? '')));
    await act(async () => { root.render(<TaiVoiceDelivery voiceId="apple" />); await settle(); });
    assert.ok(host.querySelector('[data-tai-voice-delivery].ui-surface'), 'How TAI speaks is a Surface');
    assert.equal(host.querySelector('select'), null);
  } finally { globalThis.fetch = oldFetch; await act(async () => root.unmount()); host.remove(); }
});

finishEvidenceSuite('v6.8.6.4 Gate 5 shared blocks, signal bars and converted pages · mounted · $0');
