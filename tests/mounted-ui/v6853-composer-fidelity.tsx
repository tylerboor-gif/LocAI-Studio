// v6.8.5.3 Gate P — composer fidelity. Shared void envelope parity (Surface Field ⇄ TAI horizon), the 1.5× composer
// width and its clamp, composer menus anchored to their pill (never the settings rail), the retired floating "Choose
// image", and the composer's "+" reaching TaiImageDrop's own picker (same validation, same Radial Send-To). Real layout
// and pixels are browser/owner-Mac evidence (docs/build-contract/v6.8.5.3/GATE-P.md); none are claimed here.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { LabComposer } from '../../src/components/LabComposer';
import { TaiImageDrop } from '../../src/components/tai/TaiImageDrop';
import { taiComposerMenuRect } from '../../src/components/tai/TaiConversation';
import { registerTaiAttach, requestTaiAttach, taiAttachAvailable } from '../../src/components/tai/taiAttach';
import { useLabComposer } from '../../src/utils/testLab/useLabComposer';
import { VOID_GLSL } from '../../src/surface/voidGlsl';
import { cellRelativeVoid } from '../../src/surface/voidLattice';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const src = (p: string) => readFileSync(p, 'utf8');
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };

provesStatic({ claim: undefined as never, id: 'v6853.p.one_envelope_both_renderers', sourceRef: 'voidGlsl.ts VOID_GLSL → field.glsl.ts + horizonShader.ts; cellRelativeVoid → renderer.webgl.ts + horizonCanvas.ts' }, () => {
  const field = src('src/surface/field.glsl.ts'), hz = src('src/components/tai/horizon/horizonShader.ts');
  const fieldGl = src('src/surface/renderer.webgl.ts'), hzGl = src('src/components/tai/horizon/horizonCanvas.ts');
  for (const s of [field, hz]) { assert.match(s, /\$\{VOID_GLSL\}/, 'the one void function is spliced verbatim'); assert.doesNotMatch(s.replace(VOID_GLSL, ''), /vec2 voidSample\(/, 'no private copy'); }
  // Same uniform packing (centre, half size | radius, cell-relative band and push, amount) from the same claim — one helper
  // (voidLattice.voidUniforms) for both renderers, for the composer's opening and (v6.8.5.3 D2) the Mini orb's.
  const lattice = src('src/surface/voidLattice.ts');
  assert.match(lattice, /V: \[vd\.geom\.x \+ vd\.geom\.w \/ 2, vd\.geom\.y \+ vd\.geom\.h \/ 2, vd\.geom\.w \/ 2, vd\.geom\.h \/ 2\], S: \[vd\.geom\.r, local\.band, local\.push, vd\.amount\]/);
  assert.match(lattice, /const local = cellRelativeVoid\(\{ geom: vd\.geom, band: vd\.band, push: vd\.push \}, cell\);/);
  assert.match(fieldGl, /\[vd, u\.u_void, u\.u_voidShape\], \[vo, u\.u_void2, u\.u_voidShape2\]/); assert.match(fieldGl, /voidUniforms\(g, palette\.cell\)/);
  assert.match(hzGl, /\[voidFrame\(\), loc\.u_void, loc\.u_voidShape\], \[orbVoidFrame\(\), loc\.u_void2, loc\.u_voidShape2\]/); assert.match(hzGl, /voidUniforms\(g, pal\.cell\)/);
  // The horizon yields its own lens inside the band (no stretched rectangles) and fades cells into the opening.
  assert.match(hz, /sv = mix\(sv, v, clamp\(vBend \* 1\.6, 0\.0, 1\.0\)\);[\s\S]{0,700}vec2 src = u_c \+ sv \+ vOff;/);
  assert.match(hz, /\* W \* vFade;/);
  // Reference lighting: cool run, warm ends, in both themes, in both renderers.
  assert.match(VOID_GLSL, /vec3 voidRimColor\(float warm, float dark\)/);
  assert.match(field, /voidRimColor\(voidWarm,/); assert.match(hz, /voidRimColor\(vWarm, u_dark\)/);
  // The retired composer-strip mask handoff is gone from CSS and the Surface Field.
  assert.doesNotMatch(src('src/styles/71-v6852-void.css') + src('src/surface/SurfaceField.tsx'), /--tai-composer-(surface|horizon)-mask/);
  // Same cell-relative values at the default cell: ~2.5 cells of bend, ~1 cell of push.
  const v = cellRelativeVoid({ geom: { x: 0, y: 0, w: 1260, h: 112, r: 44 }, band: 85, push: 34 }, 34);
  assert.deepEqual([v.band, v.push], [85, Math.min(34, 34 * 0.4, 85 * 0.2)]);
});

provesStatic({ claim: undefined as never, id: 'v6853.p.composer_width_one_and_a_half', sourceRef: 'src/styles/71-v6852-void.css .taui-conversation' }, () => {
  const css = src('src/styles/71-v6852-void.css');
  assert.match(css, /\.tai-panel\[data-taui\] \.taui-conversation \{[^}]*width: min\(1260px, calc\(100% - 24px\)\)/s, '1.5 × the accepted 840 px, clamped to the stage centre');
  assert.doesNotMatch(css, /840px/);
  // The composer is positioned inside the centre column (absolute): it can never resize the left experiment pane.
  assert.match(css, /\.taui-conversation \{\s*position: absolute;/);
});

proves({ claim: undefined as never, id: 'v6853.p.menus_attach_to_their_pill', evidence: 'production-behavior', sourceRef: 'TaiConversation.taiComposerMenuRect (Voice pill, Destinations)' }, () => {
  const wide = { left: 0, top: 0, width: 3440, height: 1440 };
  const composer = { top: 1180, bottom: 1290 }, pill = { left: 1580, top: 1246, bottom: 1276, width: 142 };
  const r = taiComposerMenuRect(pill, wide, 260, composer);
  assert.equal(r.left, pill.left, 'horizontally aligned with the trigger, not beside the stage');
  assert.ok(r.top + r.maxHeight <= composer.top - 6 + 1e-9, 'opens above the composer, never over it');
  assert.equal(r.maxHeight, 260);
  assert.ok(r.left + r.width < 3440 - 400, 'nowhere near a right settings rail');
  // Narrow window, trigger at the right edge: clamped inside the viewport; a long roster scrolls internally.
  const narrow = { left: 0, top: 0, width: 1024, height: 700 };
  const n = taiComposerMenuRect({ left: 980, top: 640, bottom: 670, width: 112 }, narrow, 900, { top: 590, bottom: 690 });
  assert.ok(n.left >= 8 && n.left + n.width <= 1024 - 8, 'clamped to the viewport');
  assert.ok(n.top >= 8 && n.maxHeight === 590 - 6 - 8, 'bounded height above the composer (internal scroll)');
  // No room above (composer at the top): below, still clamped.
  const b = taiComposerMenuRect({ left: 100, top: 40, bottom: 70, width: 140 }, narrow, 260, { top: 20, bottom: 110 });
  assert.equal(b.top, 116); assert.ok(b.maxHeight <= 700 - 8 - 116);
});

provesStatic({ claim: undefined as never, id: 'v6853.p.menus_use_the_anchor_policy', sourceRef: 'TaiConversation VoicePill anchor policy; LabComposer canonical slash list' }, () => {
  // Voice pill and Destinations both use it, with the composer opening as the anchor bound.
  assert.match(src('src/components/tai/TaiConversation.tsx'), /taiComposerMenuRect\(anchor,viewport,desired,composerOpening\(button\.current\)\)/);
  // v6.8.5.3 Gate E reissue (C): Destinations now measures its own content like the Voice pill (same policy, same bound).
  assert.doesNotMatch(src('src/components/LabComposer.tsx'), /data-composer-destinations|data-composer-destination-popup/, 'the obsolete second route popover is retired');
  assert.match(src('src/components/LabComposer.tsx'), /aria-label="Slash commands"/);
  assert.doesNotMatch(src('src/components/tai/TaiConversation.tsx') + src('src/components/LabComposer.tsx'), /composerMenuAvoid|tai-stage-frame/, 'the old stage-avoidance policy is gone');
});

await provesAsync({ claim: undefined as never, id: 'v6853.p.attach_plus_reaches_the_one_picker', evidence: ['production-mount', 'production-behavior'], sourceRef: 'LabComposer "+" → taiAttach → TaiImageDrop hidden picker; no floating Choose image' }, async () => {
  const el = document.createElement('div'); document.body.append(el);
  const root = createRoot(el);
  let picks = 0;
  function Harness({ enabled }: { enabled: boolean }) {
    const m = useLabComposer({ active: true, onNavigate: async () => {}, onSay: async () => {} });
    return <>
      <TaiImageDrop enabled={enabled} context={{ catalogs: {}, connections: [] }} onOpenDraft={() => {}}><div className="tai-stage-frame" /></TaiImageDrop>
      <LabComposer m={m} quick presentation="full" conversationHint="hint" />
    </>;
  }
  try {
    await act(async () => root.render(<Harness enabled />)); await settle();
    const input = el.querySelector('input[type=file]') as HTMLInputElement; assert.ok(input, 'the drop target keeps its hidden picker');
    input.click = () => { picks++; };
    assert.doesNotMatch(el.textContent!, /Choose image|Drop an image onto TAI/, 'nothing floats between TAI and the composer');
    const plus = el.querySelector('[data-composer-attach]') as HTMLButtonElement;
    assert.ok(plus && plus.getAttribute('aria-label') === 'Attach image' && plus.title === 'Attach image');
    assert.equal(plus.disabled, false);
    await act(async () => plus.click()); assert.equal(picks, 1, '"+" opens the same picker (same validation and radial hand-off)');
    // Disabled target: the "+" says so instead of opening anything.
    await act(async () => root.render(<Harness enabled={false} />)); await settle();
    assert.equal(taiAttachAvailable(), false); assert.equal((el.querySelector('[data-composer-attach]') as HTMLButtonElement).disabled, true);
    assert.equal(requestTaiAttach(), false);
    // Registry: the last enabled target wins and unregistering restores the previous one.
    const calls: string[] = []; const offA = registerTaiAttach(() => calls.push('a')); const offB = registerTaiAttach(() => calls.push('b'));
    requestTaiAttach(); offB(); requestTaiAttach(); offA(); assert.deepEqual(calls, ['b', 'a']); assert.equal(taiAttachAvailable(), false);
    // Drag-over shows only a transient hint.
    await act(async () => root.render(<Harness enabled />)); await settle();
    const drop = el.querySelector('[data-tai-image-drop]')!;
    const onDragOver = (drop as unknown as Record<string, { onDragOver: (e: unknown) => void }>)[Object.keys(drop).find(k => k.startsWith('__reactProps'))!].onDragOver;
    await act(async () => onDragOver({ dataTransfer: { types: ['Files'], dropEffect: '' }, preventDefault() {} }));
    assert.match(el.textContent!, /Drop image to choose a destination/);
  } finally { await act(async () => root.unmount()); el.remove(); }
});

provesStatic({ claim: undefined as never, id: 'v6853.p2.void_under_the_backdrop', sourceRef: 'voidGlsl.ts lighting; 71-v6852-void.css .tai-void / ::before; LabComposer row order' }, () => {
  const css = src('src/styles/71-v6852-void.css'), comp = src('src/components/LabComposer.tsx');
  // Lit from above: rim light only on the bottom half and the ends; the bend itself acts on the whole perimeter.
  assert.match(VOID_GLSL, /float lit = max\(smoothstep\(-0\.25, 0\.65, dp\.y \/ max\(V\.w, 1\.0\)\), warm\);\s*rim = bend \* lit;/);
  assert.match(VOID_GLSL, /bend = fall \* S\.w;/); assert.match(VOID_GLSL, /fade = mix\(1\.0, enter, S\.w\);/);
  // No outer halo or decorative ring; inner wall shadow; bottom-only lip; depth interior with a deep lattice.
  assert.doesNotMatch(css, /0 0 4px 1px rgba\(219,231,255|0 0 12px 2px var\(--void-bounce\)|--void-bounce/);
  assert.match(css, /--void-wall-shadow: inset 0 10px 14px -6px rgba\(0,0,0,\.95\)/);
  assert.match(css, /linear-gradient\(to top, #fff 0%, #fff calc\(var\(--void-lip-reach\) - 20%\), transparent var\(--void-lip-reach\)\), linear-gradient\(#fff 0 0\) content-box;\s*mask-composite: subtract;/, 'the lip is masked to the bottom of the perimeter');
  assert.match(css, /--void-top: #000; --void-floor: #05071a;/); assert.match(css, /--void-deep-cell: 20px;/);
  assert.match(css, /--void-pill-border: rgba\(255,255,255,\.08\); --void-pill-border-active: rgba\(255,255,255,\.22\);/);
  // The attachment "+" leads the row, left of Destinations.
  assert.ok(comp.indexOf('data-composer-attach') < comp.indexOf('{controls ?? refresh}'));
  assert.doesNotMatch(comp, /data-composer-destinations/,'slash discovery replaces the redundant permanent pill');
});

finishEvidenceSuite('v6.8.5.3 Gate P — composer fidelity contracts (no pixels or Mac layout claimed here)');
