// v6.8.8 K2 (items 4 and 7), the app's side of the probe truth.
// Item 4 — the Workbench side-by-side's probe row says why Apple did not answer, as numbers: `appleFailed` and one
// `appleError<Code>` count per error code (no text), which the probe turns into the receipt's error code.
// Item 7 — the Desk Lab's hand-over fits a desk copy to what one bridge request carries inline. Cause:
// pictureFromDataUri defaulted to BRIDGE_MAX_PICTURE_BYTES (200 KB) while one bridge request carries
// INLINE_MAX_PICTURE_BYTES (180 KB), so a copy of 192 to 200 KB went unscaled and failed when handed to Apple. A stand-in
// for the page's Image and canvas lets the scaling run in Node; no picture is written anywhere.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { pictureFromDataUri, INLINE_MAX_PICTURE_BYTES, BRIDGE_MAX_PICTURE_BYTES } from '../../src/utils/tai/bench/applePicture';
import { pictureCompareRow, errorKeyOf, noteAppleTry, forgetCompare, compareEntry } from '../../src/utils/tai/bench/pictureCompare';
import type { LastLook } from '../../src/utils/tai/senses/lastLook';
import { compareResult } from '../../scripts/probe/probes/afm2-steps.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: 'v688.k2.probe_truth', evidence: ['production-callsite', 'production-behavior'] as const };

await provesAsync({ ...C, evidence: [...C.evidence], id: 'v688.k2.the_side_by_side_row_carries_apples_error_codes_as_counts', sourceRef: 'pictureCompare.ts pictureCompareRow → afm2-steps.mjs compareResult' }, async () => {
  const looks = [{ at: 1, qwenMs: null }, { at: 2, qwenMs: null }] as unknown as LastLook[];
  try {
    noteAppleTry(1, { outcome: { ok: false, code: 'guardrail-refusal', message: 'Apple declined to answer about this picture.' }, scaled: false });
    noteAppleTry(2, { outcome: { ok: false, code: 'guardrail-refusal', message: 'Apple declined to answer about this picture.' }, scaled: false });
    const row = pictureCompareRow(looks, compareEntry);
    assert.deepEqual(row, { looks: 2, appleScaled: 0, qwenAsked: 2, qwenAnswered: 0, qwenMarked: 0, qwenRight: 0, qwenMedianMs: -1, qwenWorstMs: -1,
      appleAsked: 2, appleAnswered: 0, appleMarked: 0, appleRight: 0, appleMedianMs: -1, appleWorstMs: -1, appleFailed: 2, appleErrorGuardrailRefusal: 2 });
    assert.ok(Object.values(row).every(v => typeof v === 'number'), 'numbers only: no picture, question, answer or message');
    const r = compareResult(row);
    assert.deepEqual([r.status, r.code, r.detail], ['not-run', 'APPLE_DID_NOT_ANSWER', { appleError: 'GUARDRAIL_REFUSAL' }], 'the receipt carries the error code');
    assert.deepEqual(['launcher-offline', 'http-500', '', 'x'.repeat(40)].map(errorKeyOf), ['LauncherOffline', 'Http500', 'Other', 'Other']);
  } finally { forgetCompare(); }
});
const bytesOf = (b64: string) => Math.floor(b64.length * 3 / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
/** A data URI whose base64 decodes to `bytes` bytes (a PNG signature, then padding; only its size matters here). */
const copyOf = (bytes: number) => { const b = Buffer.alloc(bytes); Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b); return `data:image/png;base64,${b.toString('base64')}`; };

// The page's drawing, stood in: a 1,600 × 1,200 picture; a JPEG of w × h comes out at 0.12 bytes a pixel.
const g = globalThis as Record<string, unknown>;
const realImage = g.Image, realCreate = document.createElement.bind(document);
const drawn: Array<{ w: number; h: number }> = [];
g.Image = class { onload: (() => void) | null = null; onerror: (() => void) | null = null; naturalWidth = 1600; naturalHeight = 1200; set src(_v: string) { queueMicrotask(() => this.onload?.()); } };
document.createElement = ((tag: string, o?: ElementCreationOptions) => tag !== 'canvas' ? realCreate(tag, o) : ({
  width: 0, height: 0, getContext() { return { fillStyle: '', fillRect() {}, drawImage() {} }; },
  toDataURL(this: { width: number; height: number }) { drawn.push({ w: this.width, h: this.height }); return `data:image/jpeg;base64,${Buffer.alloc(Math.round(this.width * this.height * 0.12)).toString('base64')}`; },
})) as typeof document.createElement;

try {
  await provesAsync({ ...C, evidence: [...C.evidence], id: 'v688.k2.a_192_kb_desk_copy_is_made_to_fit_one_bridge_request', sourceRef: 'deskLook.ts appleLook → pictureFromDataUri(side.dataUri) (default limit) → askApplePicture (inline)' }, async () => {
    assert.ok(INLINE_MAX_PICTURE_BYTES < BRIDGE_MAX_PICTURE_BYTES);
    for (const kb of [192, 200]) {
      drawn.length = 0;
      const r = await pictureFromDataUri(copyOf(kb * 1024));
      assert.ok(r, `${kb} KB: made to fit`);
      assert.equal(r.scaled, true, `${kb} KB: drawn smaller here (it went unscaled before)`);
      assert.ok(bytesOf(r.image.base64) <= INLINE_MAX_PICTURE_BYTES, `${kb} KB → ${bytesOf(r.image.base64)} bytes, within one inline request`);
      assert.equal(r.image.mime, 'image/jpeg'); assert.ok(drawn.length >= 1);
    }
  });

  await provesAsync({ ...C, evidence: [...C.evidence], id: 'v688.k2.a_copy_within_the_inline_limit_is_handed_over_unchanged', sourceRef: 'applePicture.ts pictureFromDataUri' }, async () => {
    drawn.length = 0;
    const uri = copyOf(170 * 1024), r = await pictureFromDataUri(uri);
    assert.ok(r); assert.equal(r.scaled, false); assert.equal(`data:${r.image.mime};base64,${r.image.base64}`, uri);
    assert.equal(drawn.length, 0, 'nothing drawn');
    // A caller that names a limit still gets that limit.
    const wide = await pictureFromDataUri(copyOf(192 * 1024), BRIDGE_MAX_PICTURE_BYTES);
    assert.equal(wide?.scaled, false);
  });
} finally {
  g.Image = realImage; document.createElement = realCreate as typeof document.createElement;
}

finishEvidenceSuite('v6.8.8 K2 · probe truth: the side-by-side row says why Apple did not answer; the Desk Lab hand-over fits one inline bridge request · live-session · $0');
