// v6.8.7.2 G0 — the insight blocks (Verdict, Meter, Trend, Donut, Tabs, Segmented), mounted from src/components/ui.
// Behaviour only: words and spoken values, roles and ARIA state, keyboard movement. Look is checked by the owner.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Verdict, Meter, Trend, Donut, Tabs, Segmented, VERDICT_WORDS, Disclosure } from '../../src/components/ui';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: 'v6872.g0_insight_blocks', evidence: 'production-mount' as const };
const settle = () => new Promise(r => setTimeout(r, 20));
const mount = () => { const host = document.createElement('div'); document.body.append(host); return { host, root: createRoot(host) }; };
const key = async (el: Element | null, k: string) => { assert.ok(el); await act(async () => { const ev = new domWindow.Event('keydown', { bubbles: true }); Object.defineProperty(ev, 'key', { value: k }); el!.dispatchEvent(ev); await settle(); }); };
const zones = { good: [0, 8] as [number, number], ok: [8, 12] as [number, number], struggling: [12, 16] as [number, number] };

await provesAsync({ ...C, id: 'v6872.g0.verdict_and_meter', sourceRef: 'src/components/ui (Verdict, Meter)' }, async () => {
  const { host, root } = mount();
  try {
    await act(async () => { root.render(<><Verdict verdict="struggling" meaning="Close some apps" /><Verdict verdict="unknown" /><Verdict verdict="ok" label="Fine" /></>); await settle(); });
    const vs = [...host.querySelectorAll('.ui-verdict')];
    assert.match(vs[0].textContent ?? '', /Struggling/); assert.match(vs[0].textContent ?? '', /Close some apps/); assert.ok(vs[0].classList.contains('is-struggling'));
    assert.match(vs[1].textContent ?? '', /Not measured yet/); assert.equal(VERDICT_WORDS.good, 'Good'); assert.equal(VERDICT_WORDS.ok, 'OK');
    assert.match(vs[2].textContent ?? '', /Fine/); assert.ok(vs[0].querySelector('svg[aria-hidden="true"]'));
    await act(async () => { root.render(<Meter label="Memory" value={6.2} min={0} max={16} zones={zones} normal={5} verdict="good" valueText="6.2 GB used" meaning="Plenty of room" />); await settle(); });
    const m = host.querySelector('[role="meter"]')!;
    assert.equal(m.getAttribute('aria-valuenow'), '6.2'); assert.equal(m.getAttribute('aria-valuemin'), '0'); assert.equal(m.getAttribute('aria-valuemax'), '16');
    assert.equal(m.getAttribute('aria-valuetext'), 'Good: 6.2 GB used');
    assert.match(host.textContent ?? '', /Memory/); assert.match(host.textContent ?? '', /Good/); assert.match(host.textContent ?? '', /Plenty of room/);
    assert.equal(host.querySelectorAll('.ui-meter-zone').length, 3); assert.ok(host.querySelector('[data-meter-normal]'));
    await act(async () => { root.render(<Meter label="Memory" value={null} min={0} max={16} zones={zones} verdict="good" valueText="" />); await settle(); });
    const n = host.querySelector('[role="meter"]')!;
    assert.equal(n.hasAttribute('aria-valuenow'), false); assert.match(n.getAttribute('aria-valuetext') ?? '', /Not measured yet/);
    assert.match(host.querySelector('.ui-verdict')!.textContent ?? '', /Not measured yet/); assert.equal(host.querySelector('[data-meter-marker]'), null);
  } finally { await act(async () => root.unmount()); host.remove(); }
});

await provesAsync({ ...C, id: 'v6872.g0.trend_and_donut', sourceRef: 'src/components/ui (Trend, Donut)' }, async () => {
  const { host, root } = mount();
  try {
    await act(async () => { root.render(<Trend label="Speed" points={[3, 4, 2, 6]} summary="Getting faster" />); await settle(); });
    assert.equal(host.querySelector('[role="img"]')!.getAttribute('aria-label'), 'Speed: Getting faster'); assert.ok(host.querySelector('path.ui-trend-line')); assert.match(host.textContent ?? '', /Getting faster/);
    for (const pts of [[], [5]]) {
      await act(async () => { root.render(<Trend label="Speed" points={pts} summary="Not enough yet" />); await settle(); });
      assert.equal(host.querySelector('path'), null); assert.match(host.textContent ?? '', /Not enough yet/); assert.equal(host.querySelector('[role="img"]')!.getAttribute('aria-label'), 'Speed: Not enough yet');
    }
    const segs = [{ label: 'Good', value: 12, tone: 'good' as const }, { label: 'Acceptable', value: 3, tone: 'ok' as const }, { label: 'Unsafe', value: 1, tone: 'unsafe' as const }];
    await act(async () => { root.render(<Donut label="Answers" segments={segs} centre={<strong>75%</strong>} />); await settle(); });
    const label = host.querySelector('[role="img"]')!.getAttribute('aria-label')!;
    assert.match(label, /Good 12, Acceptable 3, Unsafe 1/);
    const items = [...host.querySelectorAll('.ui-donut-legend li')].map(li => li.textContent);
    assert.deepEqual(items, ['Good12', 'Acceptable3', 'Unsafe1']); assert.equal(host.querySelectorAll('.ui-donut-seg').length, 3); assert.match(host.textContent ?? '', /75%/);
    await act(async () => { root.render(<Donut label="Answers" segments={segs.map(s => ({ ...s, value: 0 }))} />); await settle(); });
    assert.equal(host.querySelectorAll('.ui-donut-seg').length, 0); assert.ok(host.querySelector('.ui-donut-track'));
  } finally { await act(async () => root.unmount()); host.remove(); }
});

await provesAsync({ ...C, id: 'v6872.g0.tabs_and_segmented_keys', sourceRef: 'src/components/ui (Tabs, Segmented)' }, async () => {
  const seen: string[] = [];
  const opts = [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }, { id: 'c', label: 'Gamma' }] as const;
  function Fixture({ kind }: { kind: 'tabs' | 'seg' }) {
    const [v, setV] = useState<'a' | 'b' | 'c'>('a');
    const on = (id: 'a' | 'b' | 'c') => { setV(id); seen.push(id); };
    return kind === 'tabs' ? <Tabs label="Mode" tabs={opts} value={v} onChange={on} /> : <Segmented label="Mode" tabs={opts} value={v} onChange={on} />;
  }
  const { host, root } = mount();
  try {
    await act(async () => { root.render(<Fixture kind="tabs" />); await settle(); });
    const list = host.querySelector('[role="tablist"]')!; const tab = (id: string) => host.querySelector(`[data-tab="${id}"]`)!;
    assert.equal(tab('a').getAttribute('aria-selected'), 'true'); assert.equal(tab('a').getAttribute('tabindex'), '0'); assert.equal(tab('b').getAttribute('tabindex'), '-1');
    let focused = 0; (tab('b') as HTMLElement).focus = () => { focused++; };
    await key(tab('a'), 'ArrowRight'); assert.equal(tab('b').getAttribute('aria-selected'), 'true'); assert.equal(tab('b').getAttribute('tabindex'), '0'); assert.equal(focused, 1, 'focus follows the selection');
    await key(tab('b'), 'End'); assert.equal(tab('c').getAttribute('aria-selected'), 'true');
    await key(tab('c'), 'ArrowRight'); assert.equal(tab('a').getAttribute('aria-selected'), 'true', 'wraps forward');
    await key(tab('a'), 'ArrowLeft'); assert.equal(tab('c').getAttribute('aria-selected'), 'true', 'wraps back');
    await key(tab('c'), 'Home'); assert.equal(tab('a').getAttribute('aria-selected'), 'true');
    assert.deepEqual(seen, ['b', 'c', 'a', 'c', 'a']); assert.ok(list.querySelectorAll('[role="tab"]').length === 3);
    await act(async () => { (tab('b') as HTMLElement).click(); await settle(); }); assert.equal(seen.at(-1), 'b');
    seen.length = 0;
    await act(async () => { root.render(<Fixture key="seg" kind="seg" />); await settle(); });
    assert.ok(host.querySelector('[role="radiogroup"]')); const seg = (id: string) => host.querySelector(`[data-segment="${id}"]`)!;
    assert.equal(host.querySelectorAll('[role="radio"]').length, 3); assert.equal(seg('a').getAttribute('aria-checked'), 'true'); assert.equal(seg('b').getAttribute('aria-checked'), 'false');
    await key(seg('a'), 'ArrowRight'); assert.equal(seg('b').getAttribute('aria-checked'), 'true'); assert.equal(seg('a').getAttribute('aria-checked'), 'false');
    await key(seg('b'), 'ArrowLeft'); await key(seg('a'), 'ArrowLeft'); assert.equal(seg('c').getAttribute('aria-checked'), 'true', 'wraps');
    await key(seg('c'), 'Home'); assert.equal(seg('a').getAttribute('aria-checked'), 'true'); await key(seg('a'), 'End'); assert.equal(seg('c').getAttribute('aria-checked'), 'true');
    assert.deepEqual(seen, ['b', 'a', 'c', 'a', 'c']);
  } finally { await act(async () => root.unmount()); host.remove(); }
});

await provesAsync({ claim: ['v6872.d14.blocks'], id: 'v6872.g4.blocks.lazy_disclosure_reads_only_when_opened', evidence: 'production-mount', sourceRef: 'components/ui Disclosure lazy' }, async () => {
  let mounted = 0;
  function Reader() { useState(() => { mounted++; return 0; }); return <p data-reader>read</p>; }
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(<><Disclosure lazy title="Every model call"><Reader /></Disclosure><Disclosure title="Plain"><p data-plain>shown</p></Disclosure></>));
  assert.equal(mounted, 0, 'a closed lazy fold mounts (and so reads) nothing');
  assert.ok(host.querySelector('[data-plain]'), 'a plain fold keeps its content mounted, hidden');
  const button = host.querySelector('.ui-disclosure-button') as HTMLButtonElement;
  await act(async () => button.click());
  assert.equal(mounted, 1); assert.equal(button.getAttribute('aria-expanded'), 'true');
  await act(async () => button.click()); await act(async () => button.click());
  assert.equal(mounted, 1, 'closing and reopening keeps it: it read once');
  await act(async () => root.unmount()); host.remove();
});

finishEvidenceSuite('v6.8.7.2 G0 insight blocks · mounted · $0');
