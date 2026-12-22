// v6.8.8.10 session 5, Gate C (pure and module tests): Document work (Ty 12-21: Measured pacing, Pronounced cascade, looping until the work completes).
// Real here: tai/docWork.ts (words as dots, the loop's clock, the word per cycle), horizonBus STATE_PROFILES / ringTint, useTaiHorizon horizonStateFor,
// documents/docWorkSignal.ts, and turn/deepTools.ts runDeepTool's document path. Stand-ins: a quiet seat, made-up document service and page reader.
// No DOM, no network, no model, no clock. $0.
// Proves: (C.1) every word's letters are in the dot font and wordDots centres, sizes and orders its dots; (C.2) the clock: word 2.6 s then cascade 2.8 s, one cycle 5.4 s,
// the scan, negative time; (C.3) a fresh word each cycle and all eight within eight cycles; (C.4) one node per dot, extras double up; (C.5) the horizon knows the state;
// (C.6) the signal is on while running, counted, idempotent, off after a throw; (C.7) a real document edit and read are bracketed by it, with the right op, and off after a throw.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { DOC_WORDS, DOC_WORD_S, DOC_CASCADE_S, DOC_CYCLE_S, wordDots, docGlyphKnown, docPhaseAt, docWordFor, dotOfNode } from '../../src/components/tai/docWork';
import { STATE_PROFILES, DOCUMENT_TINT, ringTint } from '../../src/components/tai/horizon/horizonBus';
import { horizonStateFor } from '../../src/components/tai/horizon/useTaiHorizon';
import { beginDocumentWork, withDocumentWork, documentWorkActive, documentWorkOp, documentWorkRevision, subscribeDocumentWork, resetDocumentWorkForTests } from '../../src/utils/tai/documents/docWorkSignal';
import { runDeepTool } from '../../src/utils/tai/turn/deepTools';
import type { DocumentInPlay, DocumentResult } from '../../src/utils/tai/documents/inPlay';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

proves({ ...C, id: 'v68810.s5.gc.every_word_is_in_the_dot_font_and_its_dots_are_centred_sized_and_ordered', sourceRef: 'docWork.ts DOC_WORDS, docGlyphKnown, wordDots' }, () => {
  assert.deepEqual([...DOC_WORDS], ['DRAFT', 'EDIT', 'ALIGN', 'PARSE', 'FORMAT', 'SAVE', 'REVISE', 'WRITE']); assert.ok(Object.isFrozen(DOC_WORDS));
  for (const w of DOC_WORDS) {
    for (const ch of w) assert.equal(docGlyphKnown(ch), true, `${w}: ${ch} is in the font`);
    const width = 236, dots = wordDots(w, width), cols = w.length * 6 - 1, step = width / (cols - 1);
    assert.ok(dots.length >= w.length * 8, `${w}: has dots`);
    const xs = dots.map(d => d.x), ys = dots.map(d => d.y), us = dots.map(d => d.u);
    assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2) < step, `${w}: its extent is centred on 0 within a step`); assert.ok(Math.abs(xs.reduce((a, b) => a + b, 0) / xs.length) < 2.5 * step, `${w}: its mass is near the centre`);
    assert.ok(Math.min(...xs) >= -width / 2 - 1e-6 && Math.max(...xs) <= width / 2 + 1e-6, `${w}: inside its width`);
    assert.ok(Math.max(...xs) - Math.min(...xs) <= width + 1e-6 && Math.max(...xs) - Math.min(...xs) > width * 0.85, `${w}: spans about its width`);
    assert.ok(Math.min(...us) >= 0 && Math.max(...us) <= 1, `${w}: u within 0..1`); assert.ok(Math.min(...us) < 0.05 && Math.max(...us) > 0.95, `${w}: u runs left to right`);
    for (const d of dots) assert.ok(Math.abs((d.x - Math.min(...xs)) / (Math.max(...xs) - Math.min(...xs)) - d.u) < 0.2, `${w}: u follows x`);
    assert.equal(new Set(ys.map(y => Math.round(y / step))).size, 7, `${w}: seven rows high`);
    assert.deepEqual(wordDots(w, width), dots, `${w}: pure`);
  }
  const narrow = wordDots('EDIT', 100), wide = wordDots('EDIT', 200);
  assert.ok(Math.max(...wide.map(d => d.x)) > Math.max(...narrow.map(d => d.x)) * 1.9, 'width scales the word');
  assert.equal(docGlyphKnown('Z'), false); assert.equal(wordDots('', 100).length, 0);
});

proves({ ...C, id: 'v68810.s5.gc.the_loop_is_a_word_for_2_6_s_then_a_cascade_for_2_8_s_and_a_cycle_is_5_4_s', sourceRef: 'docWork.ts docPhaseAt' }, () => {
  assert.equal(DOC_WORD_S, 2.6); assert.equal(DOC_CASCADE_S, 2.8); assert.ok(Math.abs(DOC_CYCLE_S - 5.4) < 1e-9);
  assert.equal(docPhaseAt(0).phase, 'word'); assert.equal(docPhaseAt(0).cycle, 0); assert.equal(docPhaseAt(0).scan, 0);
  assert.equal(docPhaseAt(2.59).phase, 'word'); assert.ok(docPhaseAt(2.59).scan > 0.99 && docPhaseAt(2.59).scan <= 1);
  assert.equal(docPhaseAt(1.3).scan, 0.5); assert.equal(docPhaseAt(2.6).phase, 'cascade'); assert.equal(docPhaseAt(2.6).scan, 1); assert.ok(Math.abs(docPhaseAt(4).inPhase - 1.4) < 1e-9);
  assert.equal(docPhaseAt(5.39).phase, 'cascade'); assert.equal(docPhaseAt(5.39).cycle, 0);
  assert.equal(docPhaseAt(5.4).phase, 'word'); assert.equal(docPhaseAt(5.4).cycle, 1); assert.equal(docPhaseAt(5.4).scan, 0);
  assert.equal(docPhaseAt(5.4 * 7 + 1).cycle, 7); assert.equal(docPhaseAt(-3).phase, 'word'); assert.equal(docPhaseAt(-3).cycle, 0); assert.equal(docPhaseAt(-3).scan, 0);
  let last = -1; for (let t = 0; t < 40; t += 0.1) { const c = docPhaseAt(t).cycle; assert.ok(c >= last, 'cycles never go back'); last = c; }
});

proves({ ...C, id: 'v68810.s5.gc.a_fresh_word_each_cycle_and_all_eight_within_eight_cycles', sourceRef: 'docWork.ts docWordFor' }, () => {
  for (const seed of [0, 1, 5, 7, 13, 99]) {
    const seen = new Set<string>();
    for (let c = 0; c < 40; c++) { const w = docWordFor(c, seed); assert.ok(DOC_WORDS.includes(w)); assert.notEqual(w, docWordFor(c + 1, seed), `seed ${seed}: never twice in a row at ${c}`); }
    for (let start = 0; start < 12; start++) { seen.clear(); for (let c = start; c < start + 8; c++) seen.add(docWordFor(c, seed)); assert.equal(seen.size, 8, `seed ${seed}: eight cycles from ${start} visit all eight`); }
  }
  assert.equal(docWordFor(3, 2), docWordFor(3, 2), 'pure');
});

proves({ ...C, id: 'v68810.s5.gc.nodes_share_the_dots_in_order_and_extra_nodes_double_up', sourceRef: 'docWork.ts dotOfNode' }, () => {
  assert.deepEqual([0, 1, 2, 3].map(i => dotOfNode(i, 10)), [0, 1, 2, 3]); assert.equal(dotOfNode(10, 10), 0); assert.equal(dotOfNode(13, 10), 3); assert.equal(dotOfNode(5, 0), -1);
  const covered = new Set(Array.from({ length: 300 }, (_, i) => dotOfNode(i, 120))); assert.equal(covered.size, 120, 'every dot has a node while there are enough');
});

proves({ ...C, id: 'v68810.s5.gc.the_horizon_knows_document_edit_with_its_own_profile_and_warm_tint', sourceRef: 'horizonBus.ts STATE_PROFILES, DOCUMENT_TINT, ringTint; useTaiHorizon.ts horizonStateFor' }, () => {
  assert.equal(horizonStateFor('document-edit'), 'document-edit'); assert.equal(horizonStateFor('document-edit', true), 'document-edit', 'ambient does not claim it');
  assert.equal(STATE_PROFILES['document-edit'].breathMs, 5400);
  const t = ringTint('document-edit', false), want = DOCUMENT_TINT.map(c => 0.85 + c * 0.15);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(t[i]! - want[i]!) < 1e-9, `channel ${i}`);
  assert.deepEqual(ringTint('document-edit', true), t, 'a hot microphone does not recolour it');
  assert.notDeepEqual(ringTint('rest', false), t);
});

proves({ ...C, id: 'v68810.s5.gc.the_signal_is_on_while_running_counted_idempotent_and_off_after_a_throw', sourceRef: 'docWorkSignal.ts beginDocumentWork, withDocumentWork, subscribeDocumentWork' }, () => {
  resetDocumentWorkForTests(); assert.equal(documentWorkActive(), false); assert.equal(documentWorkOp(), null);
  let told = 0; const off = subscribeDocumentWork(() => { told++; }); const rev = documentWorkRevision();
  const endA = beginDocumentWork('edit'); assert.equal(documentWorkActive(), true); assert.equal(documentWorkOp(), 'edit'); assert.ok(documentWorkRevision() > rev); assert.equal(told, 1);
  const endB = beginDocumentWork('read'); assert.equal(documentWorkOp(), 'read');
  endA(); assert.equal(documentWorkActive(), true, 'overlapping: still on until both end');
  endA(); endA(); assert.equal(documentWorkActive(), true, 'the end function is idempotent: a second call does not end the other');
  endB(); assert.equal(documentWorkActive(), false); assert.equal(documentWorkOp(), null); endB(); assert.equal(documentWorkActive(), false, 'never negative'); assert.equal(beginDocumentWork('create') && documentWorkActive(), true);
  resetDocumentWorkForTests(); assert.equal(documentWorkActive(), false, 'reset');
  const before = told; off(); beginDocumentWork('export')(); assert.equal(told, before, 'an unsubscribed reader hears nothing');
  subscribeDocumentWork(() => { throw new Error('one reader fails'); }); let after = 0; subscribeDocumentWork(() => { after++; });
  assert.doesNotThrow(() => beginDocumentWork('read')()); assert.ok(after >= 2, 'a failing reader does not stop the rest'); resetDocumentWorkForTests();
});

await provesAsync({ ...C, id: 'v68810.s5.gc.with_document_work_is_on_while_f_runs_and_off_after_it_returns_rejects_or_throws', sourceRef: 'docWorkSignal.ts withDocumentWork' }, async () => {
  resetDocumentWorkForTests();
  const v = await withDocumentWork('create', async () => { assert.equal(documentWorkActive(), true); assert.equal(documentWorkOp(), 'create'); await Promise.resolve(); return 7; });
  assert.equal(v, 7); assert.equal(documentWorkActive(), false);
  await assert.rejects(withDocumentWork('export', async () => { assert.equal(documentWorkActive(), true); throw new Error('boom'); }), /boom/); assert.equal(documentWorkActive(), false, 'off after a rejection');
  await assert.rejects(withDocumentWork('edit', (() => { throw new Error('sync boom'); }) as never), /sync boom/); assert.equal(documentWorkActive(), false, 'off after a synchronous throw');
  let inner = false; await Promise.all([withDocumentWork('edit', async () => { await new Promise(r => setTimeout(r, 5)); inner = documentWorkActive(); }), withDocumentWork('read', async () => {})]);
  assert.equal(inner, true, 'the longer overlapping run keeps it on after the shorter ends'); assert.equal(documentWorkActive(), false);
});

/* ───────────── the real runDeepTool path ───────────── */
const DOC: DocumentInPlay = { path: '/Users/made-up/Documents/Tide notes.docx', name: 'Tide notes.docx', source: 'attached' };
const quietSeat = (): TaiResponder => ({ source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, async availability() { return { available: true, state: 'ready' }; }, async prepare() {}, async close() {}, async respond() { return ''; } }) as unknown as TaiResponder;
const run = (args: Record<string, unknown>, deps: Record<string, unknown>) => runDeepTool({ text: 'Do the document.', words: '', calls: [{ id: 'call_1', name: 'document', arguments: JSON.stringify(args) }], seat: quietSeat(),
  context: { turnIndex: 1, origin: 'typed', currentTurnId: 'd-s5-gc', sessionId: 's-gc', history: [], signal: new AbortController().signal, document: { inPlay: DOC, page: null }, onText: () => {}, onRoute: () => {} } as unknown as TaiResponderContext,
  deps: { replay: () => false, ...deps } as never });
const done = (): DocumentResult => ({ ok: true, path: '/Users/made-up/Documents/Tide notes (edited).docx', name: 'Tide notes (edited).docx', kind: 'word', partsChanged: 1 });

await provesAsync({ ...C, id: 'v68810.s5.gc.a_real_document_edit_and_read_are_document_work_with_the_right_op_and_it_ends_when_the_service_throws', sourceRef: 'turn/deepTools.ts runDeepTool work(caption, f, op) with docWorkSignal' }, async () => {
  resetDocumentWorkForTests(); const seen: Array<{ op: string; active: boolean; work: string | null }> = [];
  assert.equal(documentWorkActive(), false);
  await run({ kind: 'edit', part: 2, text: 'Tea follows the tide.' }, { docCall: async (op: string) => { seen.push({ op, active: documentWorkActive(), work: documentWorkOp() }); return done(); } });
  assert.deepEqual(seen, [{ op: 'edit', active: true, work: 'edit' }], 'on during the service call, with the edit op'); assert.equal(documentWorkActive(), false, 'off after');
  seen.length = 0;
  await run({ kind: 'read', from: 1 }, { readPage: async () => { seen.push({ op: 'read', active: documentWorkActive(), work: documentWorkOp() }); return { page: { from: 1, parts: [] } }; } });
  assert.deepEqual(seen, [{ op: 'read', active: true, work: 'read' }], 'on during the page read, with the read op'); assert.equal(documentWorkActive(), false);
  // a thrown service call
  let reached = false;
  try { await run({ kind: 'edit', part: 2, text: 'x' }, { docCall: async () => { reached = true; assert.equal(documentWorkActive(), true); throw new Error('worker died'); } }); } catch { /* the turn may carry it; the signal must not */ }
  assert.equal(reached, true); assert.equal(documentWorkActive(), false, 'off after the service threw');
  try { await run({ kind: 'read', from: 1 }, { readPage: async () => { throw new Error('read died'); } }); } catch { /* same */ }
  assert.equal(documentWorkActive(), false, 'off after a read threw');
  // a refused edit naming no change never starts document work
  let ran = 0; const off = subscribeDocumentWork(() => { ran++; }); await run({ kind: 'edit', foo: 1 }, { docCall: async () => done() }); off();
  assert.equal(ran, 0, 'an edit with no change is never sent, so no document work');
});

finishEvidenceSuite('v68810-s5-gate-c');
