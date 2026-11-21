// v6.8.8 Block P, P0 — mounted with a fake LocAI Senses bridge (the launcher's /tai/native/* transport):
//   item 2: the Workbench picture trial takes a picture larger than the bridge carries inline, through the exchange
//           directory, and nothing else; a picture inside Apple's bound is not changed;
//   item 3: the last eight desk looks (page memory only), "Ask Apple about all of them", Right/Wrong marks, totals per
//           model, the one line about Qwen, nothing sent to Qwen, and a numbers-only probe row;
//   item 4: on Today a done or failed job leaves when Ty presses "Got it"; a job whose result the conversation gave, or
//           TAI's own housekeeping, leaves as soon as it ends; Activity history lists every one.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ApplePictureTrial } from '../../src/components/insights/ApplePictureTrial';
import { TaiJobs } from '../../src/components/TaiJobs';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { APPLE_MAX_SIDE, INLINE_MAX_PICTURE_BYTES, fitPictureForApple, pictureSize } from '../../src/utils/tai/bench/applePicture';
import { compareEntry, forgetCompare, markAnswer, noteAppleTry, pictureCompareRow } from '../../src/utils/tai/bench/pictureCompare';
import { forgetLastLook, LOOKS_KEPT, noteLastLook, noteLastLookAnswer, recentLooks } from '../../src/utils/tai/senses/lastLook';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { fixtureRespondImage } from '../../scripts/tai-native/fixture-apple-picture.mjs';
import { pngOf } from '../../scripts/probe/probes/onit-a-apple-picture-pictures.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: 'v688.p0.workbench_and_today', evidence: 'production-mount' as const };
const settle = (ms = 40) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

// The fake bridge: /tai/native/exchange keeps the bytes under a path (as the launcher writes a 0600 file); respondImage
// with `image.path` reads and deletes it, as LocAI Senses does. Every request is recorded.
type Sent = { url: string; body: Record<string, any> };
const sent: Sent[] = [];
const exchange = new Map<string, Buffer>();
setNativeTransportForTests((async (url: string, init?: RequestInit) => {
  const body = JSON.parse(String(init?.body ?? '{}'));
  sent.push({ url: String(url), body });
  if (String(url).endsWith('/tai/native/exchange')) {
    const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(body.dataUri); assert.ok(m);
    const path = `/x/${exchange.size + 1}.${m[1]}`; exchange.set(path, Buffer.from(m[2], 'base64'));
    return new Response(JSON.stringify({ path, bytes: exchange.get(path)!.length }), { status: 200 });
  }
  const o = fixtureRespondImage(body.args, { readExchange: (p: string) => { const b = exchange.get(p); exchange.delete(p); return b ? { bytes: b } : { code: 'decode-failed', message: 'x' }; } });
  const frame = 'result' in o && o.result ? { t: 'result', result: o.result } : { t: 'error', code: o.code, message: o.message };
  return new Response(JSON.stringify(frame) + '\n', { status: 200, headers: { 'content-type': 'application/x-ndjson' } });
}) as typeof fetch);

const mount = async (node: React.ReactElement) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await new Promise(r => setTimeout(r, 30)); });
  return { host, q: (s: string) => host.querySelector(s) as HTMLElement | null, qa: (s: string) => [...host.querySelectorAll(s)] as HTMLElement[], unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const click = async (el: Element | null | undefined) => { assert.ok(el, 'something to click'); await act(async () => { (el as HTMLElement).click(); await new Promise(r => setTimeout(r, 40)); }); };
const reactProps = (el: Element) => (el as unknown as Record<string, Record<string, (e: unknown) => unknown>>)[Object.keys(el).find(k => k.startsWith('__reactProps$'))!];
const pickFile = async (el: Element | null, file: Blob) => { assert.ok(el); await act(async () => { reactProps(el).onChange({ target: { files: [file] } }); await new Promise(r => setTimeout(r, 60)); }); };

/** A PNG with a real signature and IHDR of the given size, padded to `bytes` (the fixture reads only the header). */
function bigPng(width: number, height: number, bytes: number): Uint8Array {
  const b = new Uint8Array(bytes); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, width); new DataView(b.buffer).setUint32(20, height); return b;
}
const dataUriOf = (id: string) => `data:image/png;base64,${Buffer.from(pngOf(id)).toString('base64')}`;

await provesAsync({ ...C, id: 'v688.p0.any_picture_through_the_exchange_directory', sourceRef: 'ApplePictureTrial → readDroppedPicture → fitPictureForApple → askApplePictureAnySize (/tai/native/exchange, respondImage image.path)' }, async () => {
  assert.deepEqual(pictureSize(pngOf('red-circle'), 'image/png'), { width: 256, height: 256 });
  assert.deepEqual(pictureSize(bigPng(1600, 900, 64), 'image/png'), { width: 1600, height: 900 });
  assert.equal(pictureSize(new Uint8Array(40), 'image/png'), null);
  const inside = await fitPictureForApple(bigPng(1600, 900, 300 * 1024), 'image/png');
  assert.ok(!('problem' in inside) && inside.scaled === false, 'inside Apple\'s bound: used as it is');
  const tooWide = await fitPictureForApple(bigPng(APPLE_MAX_SIDE + 1, 100, 1024), 'image/png');
  assert.ok('problem' in tooWide || tooWide.scaled, 'over 2,048 px: made smaller or plainly refused, never sent as it is');
  const m = await mount(<ApplePictureTrial />);
  try {
    const big = bigPng(1600, 900, 300 * 1024);
    assert.ok(big.length > INLINE_MAX_PICTURE_BYTES);
    await pickFile(m.q('[data-wb-picture-file]'), new Blob([big], { type: 'image/png' }));
    assert.equal(m.q('[data-wb-picture-problem]'), null, 'a 300 KB picture is taken (it was refused over 200 KB)');
    assert.equal(m.q('[data-wb-picture-scaled]'), null, 'and not made smaller: it is inside Apple\'s bound');
    await click(m.q('[data-wb-picture-ask]'));
    assert.deepEqual(sent.map(s => s.url), ['/launcher/tai/native/exchange', '/launcher/tai/native/invoke']);
    assert.deepEqual([sent[1].body.module, sent[1].body.op, sent[1].body.args.image.path, sent[1].body.args.image.mime, 'base64' in sent[1].body.args.image], ['appleModel', 'respondImage', '/x/1.png', 'image/png', false]);
    assert.equal(exchange.size, 0, 'the exchanged copy is read once and gone');
    assert.match(m.q('[data-wb-picture-answer]')?.textContent ?? '', /1600 by 900/);
    sent.length = 0;
    await pickFile(m.q('[data-wb-picture-file]'), new Blob([pngOf('arrow-left')], { type: 'image/png' }));
    await click(m.q('[data-wb-picture-ask]'));
    assert.deepEqual(sent.map(s => s.url), ['/launcher/tai/native/invoke'], 'a small picture still goes inline');
  } finally { await m.unmount(); sent.length = 0; }
});

await provesAsync({ ...C, id: 'v688.p0.side_by_side_on_the_last_eight_desk_looks', sourceRef: 'lastLook (eight, page memory) → PictureCompare → askApplePictureAnySize; pictureCompare marks, totals and row' }, async () => {
  forgetLastLook(); forgetCompare();
  const t0 = Date.now() - 60_000;
  for (let i = 0; i < 10; i++) noteLastLook({ dataUri: dataUriOf(['red-circle', 'blue-square', 'three-triangles'][i % 3]!), width: 64, height: 64, bytes: 100, question: `Question ${i}?`, at: t0 + i * 1000 });
  assert.equal(recentLooks().length, LOOKS_KEPT, 'the last eight are kept');
  assert.deepEqual(recentLooks().map(l => l.question).slice(0, 2), ['Question 9?', 'Question 8?'], 'newest first');
  noteLastLookAnswer(t0 + 9000, 'A red circle.', t0 + 9000 + 4200); noteLastLookAnswer(t0 + 8000, 'Two squares.', t0 + 8000 + 6000);
  const m = await mount(<ApplePictureTrial />);
  try {
    assert.equal(m.qa('[data-wb-compare-row]').length, 8);
    assert.equal(m.q('[data-wb-compare-qwen-line]')?.textContent, 'A picture you drop in this panel goes to Apple only. Qwen is shown only what the camera or screen captured for TAI.');
    assert.match(m.q('[data-wb-compare-row="0"] [data-wb-compare-qwen]')?.textContent ?? '', /A red circle\.4\.2 s/);
    assert.equal(m.qa('input[type="checkbox"], select').length, 0, 'shared blocks only');
    await click(m.q('[data-wb-compare-ask-all]')); await settle(200);
    const asked = sent.filter(s => s.url.endsWith('/invoke'));
    assert.equal(asked.length, 8, 'each picture put to Apple');
    assert.ok(asked.every(s => s.body.module === 'appleModel' && s.body.op === 'respondImage'), 'and to nothing else: nothing goes to Qwen from here');
    assert.deepEqual(asked.map(s => s.body.args.prompt).slice(0, 2), ['Question 9?', 'Question 8?'], 'with the question Qwen had');
    assert.match(m.q('[data-wb-compare-row="0"] [data-wb-compare-apple]')?.textContent ?? '', /A red circle\./);
    await click(m.q('[data-wb-compare-row="0"] [data-wb-compare-mark="apple-right"]'));
    await click(m.q('[data-wb-compare-row="1"] [data-wb-compare-mark="apple-wrong"]'));
    await click(m.q('[data-wb-compare-row="0"] [data-wb-compare-mark="qwen-right"]'));
    assert.equal(m.q('[data-wb-compare-row="0"] [data-wb-compare-mark="apple-right"]')?.getAttribute('aria-pressed'), 'true');
    assert.match(m.q('[data-wb-compare-total="apple"]')?.textContent ?? '', /Apple: 1 right of 8 asked \(6 not marked yet\) · median 0\.0 s/);
    assert.match(m.q('[data-wb-compare-total="qwen"]')?.textContent ?? '', /Qwen: 1 right of 8 asked \(1 not marked yet\) · median 5\.1 s/);
    const row = pictureCompareRow(recentLooks());
    assert.deepEqual(row, { looks: 8, appleScaled: 0, qwenAsked: 8, qwenAnswered: 2, qwenMarked: 1, qwenRight: 1, qwenMedianMs: 5100, qwenWorstMs: 6000, appleAsked: 8, appleAnswered: 8, appleMarked: 2, appleRight: 1, appleMedianMs: 40, appleWorstMs: 40, appleFailed: 0 });
    assert.ok(Object.values(row).every(v => typeof v === 'number'), 'the probe row is numbers only: no picture, question or answer');
    await click(m.q('[data-wb-compare-forget]'));
    assert.equal(recentLooks().length, 0); assert.equal(m.q('[data-wb-compare]'), null, 'Forget clears every look and mark');
  } finally { await m.unmount(); sent.length = 0; forgetLastLook(); forgetCompare(); }
  // Marks toggle; an Apple try resets Apple's mark.
  noteAppleTry(5, { outcome: { ok: true, text: 'x', ms: 1, ttftMs: null, wallMs: 1 }, scaled: false });
  markAnswer(5, 'apple', 'right'); assert.equal(compareEntry(5).appleMark, 'right');
  markAnswer(5, 'apple', 'right'); assert.equal(compareEntry(5).appleMark, undefined);
  forgetCompare();
});

await provesAsync({ ...C, id: 'v688.p0.finished_jobs_leave_today', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiJobs onToday (Got it; inTurn; heartbeat) ← jobs/queue.ts' }, async () => {
  const q = createJobQueue();
  const run = (title: string, o: { origin?: 'conversation' | 'heartbeat'; inTurn?: boolean; fail?: boolean } = {}) => {
    const s = q.submit({ kind: 'note', title, origin: o.origin ?? 'conversation', heavy: false, ...(o.inTurn ? { inTurn: true } : {}) }, async () => { if (o.fail) throw new Error('no'); return 'found it'; }, { result: v => v });
    void s.done.catch(() => undefined); return s.job.id;
  };
  const done = run('A lookup you asked for'), failed = run('One that failed', { fail: true }), house = run('Tidy the index', { origin: 'heartbeat' }), turn = run('The turn’s own lookup', { inTurn: true });
  await new Promise(r => setTimeout(r, 30));
  const today = await mount(<TaiJobs queue={q} />), history = await mount(<TaiJobs queue={q} history />);
  try {
    const ids = (v: typeof today) => v.qa('[data-tai-job]').map(r => r.getAttribute('data-tai-job')).sort();
    assert.deepEqual(ids(today), [done, failed].sort(), 'housekeeping and the turn’s own job left as they ended');
    await click(today.q(`[data-tai-job="${done}"] [data-tai-job-seen]`));
    assert.deepEqual(ids(today), [failed], 'Got it: the done job leaves Today');
    await click(today.q(`[data-tai-job="${failed}"] [data-tai-job-seen]`));
    assert.deepEqual(ids(today), [], 'and the failed one');
    assert.ok(today.q('[data-tai-jobs-empty]'));
    assert.deepEqual(ids(history), [done, failed, house, turn].sort(), 'Activity history still lists every one');
  } finally { await today.unmount(); await history.unmount(); q.stopAll(); setNativeTransportForTests(null); }
});

finishEvidenceSuite('v6.8.8 P0 · Workbench any picture, side-by-side on the last eight desk looks, finished jobs leave Today · mounted · $0');
