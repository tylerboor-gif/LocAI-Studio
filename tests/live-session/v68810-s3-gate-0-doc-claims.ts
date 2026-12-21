// v6.8.8.10 session 3, Gate 0 (0.2): a claim to have changed the file in play is checked against the document tool's own record.
// Cause (Ty's 12-20 tai-mxwfkv1c, Gemma, a Word file attached: "I've updated the header in 'Test Document for TIA1.docx' to read December
// 19th, 2026." with no call made, spoken and then noticed into his memory). Real capabilities/actionState.ts (claimsDocumentEdit),
// capabilities/actionTruth.ts (withActionTruth, DOCUMENT_NOT_CHANGED, documentChangedOn) and memory/rollingSummary.ts (actionNotDone) around
// a stand-in responder that streams made-up sentences and reports route patches (documentInPlay before its words, as
// documents/withDocuments.ts does; a document record after). No model, no network, fixed turn ids, no clock. $0.
// Proves: documentInPlay and no change made: the delivered text is DOCUMENT_NOT_CHANGED and a route patch carries actRan false and
// documentClaim 'replaced'; a document edit that succeeded lets the claim stand; no document in play: the same sentence is not replaced by
// this rule; a read does not make an edit claim true; claimsDocumentEdit's reading; actionNotDone is true for actRan false.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { withActionTruth, DOCUMENT_NOT_CHANGED, documentChangedOn } from '../../src/utils/tai/capabilities/actionTruth';
import { claimsDocumentEdit } from '../../src/utils/tai/capabilities/actionState';
import { actionNotDone } from '../../src/utils/tai/memory/rollingSummary';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const CLAIM = "I've updated the header in 'Test Document for TIA1.docx' to read December 19th, 2026.";
type Patch = Record<string, unknown>;
const inner = (pieces: string[], before: Patch[], after: Patch[], stream = true): TaiResponder => ({
  source: 'qwen-local', label: 'stub', streaming: true, model: { requested: 's', resolved: 's' }, prepare: async () => {},
  respond: async (_t: string, c: TaiResponderContext) => {
    for (const r of before) c.onRoute?.(r as never);
    if (stream && c.onText) for (const p of pieces) c.onText(p);
    await new Promise(r => setTimeout(r, 1));
    for (const r of after) c.onRoute?.(r as never);
    return pieces.join('');
  } }) as unknown as TaiResponder;
let n = 0;
async function run(pieces: string[], before: Patch[], after: Patch[], o: { stream?: boolean; document?: boolean } = {}) {
  const shown: string[] = [], routes: Patch[] = [];
  const text = await withActionTruth(inner(pieces, before, after, o.stream ?? true)).respond('Go ahead.', { turnIndex: 1, sessionId: 's', currentTurnId: `s3-doc-${++n}`,
    ...(o.document ? { document: { name: 'x.docx' } } : {}), onText: (t: string) => shown.push(t), onRoute: (x: never) => routes.push(x) } as unknown as TaiResponderContext);
  return { text, shown: shown.join(''), routes };
}
const IN_PLAY = [{ documentInPlay: true }];

await provesAsync({ ...C, id: 'v68810.s3.0_2.a_claim_to_have_changed_the_file_in_play_with_no_change_made_is_replaced_and_the_turn_is_marked_not_done', sourceRef: 'capabilities/actionTruth.ts withActionTruth (docClaim)' }, async () => {
  for (const stream of [true, false]) {
    const r = await run([CLAIM], IN_PLAY, [], { stream });
    assert.equal(r.text, DOCUMENT_NOT_CHANGED, `stream ${stream}`); assert.ok(!r.text.includes('December'));
    if (stream) { assert.ok(!r.shown.includes('December 19th'), 'the claim was never shown'); assert.ok(r.shown.includes(DOCUMENT_NOT_CHANGED)); }
    const p = r.routes.find(x => x.documentClaim === 'replaced') as { actRan?: unknown } | undefined;
    assert.ok(p, 'a route patch says it was replaced'); assert.equal(p!.actRan, false);
  }
  const read = await run([CLAIM], IN_PLAY, [{ document: { op: 'read', ok: true, name: 'x.docx' } }]);
  assert.equal(read.text, DOCUMENT_NOT_CHANGED, 'a read does not make an edit claim true'); assert.ok(read.routes.some(x => x.documentClaim === 'replaced'));
  const failed = await run([CLAIM], IN_PLAY, [{ document: { op: 'edit', ok: false, code: 'BAD_CHANGE' } }]);
  assert.equal(failed.text, DOCUMENT_NOT_CHANGED, 'a failed edit is no change');
});

await provesAsync({ ...C, id: 'v68810.s3.0_2.a_claim_stands_when_the_route_records_a_document_edit_that_succeeded', sourceRef: 'capabilities/actionTruth.ts withActionTruth, documentChangedOn' }, async () => {
  for (const op of ['edit', 'create', 'export']) {
    const r = await run([CLAIM], IN_PLAY, [{ document: { op, ok: true, name: 'x.docx', partsChanged: 1 } }]);
    assert.equal(r.text, CLAIM, op); assert.ok(!r.routes.some(x => x.documentClaim === 'replaced'), op); assert.ok(!r.routes.some(x => x.actRan === false), op);
  }
  const edited = await run([CLAIM], [...IN_PLAY, { document: { op: 'edit', ok: true } }], []);
  assert.equal(edited.text, CLAIM, 'the record may come before her words too');
});

await provesAsync({ ...C, id: 'v68810.s3.0_2.with_no_document_in_play_the_same_sentence_is_not_replaced_by_the_document_rule', sourceRef: 'capabilities/actionTruth.ts withActionTruth (docInPlay)' }, async () => {
  const r = await run([CLAIM], [], []);
  assert.notEqual(r.text, DOCUMENT_NOT_CHANGED); assert.ok(!r.routes.some(x => x.documentClaim === 'replaced')); assert.ok(r.text.includes('December 19th'), 'nothing here is the document rule\'s to replace');
  const ctx = await run([CLAIM], [], [], { document: true });
  assert.equal(ctx.text, DOCUMENT_NOT_CHANGED, 'a document held by the context is in play');
});

proves({ ...C, id: 'v68810.s3.0_2.claimsDocumentEdit_and_documentChangedOn_read_the_sentence_and_the_record', sourceRef: 'capabilities/actionState.ts claimsDocumentEdit; actionTruth.ts documentChangedOn' }, () => {
  assert.ok(claimsDocumentEdit(CLAIM)); assert.equal(claimsDocumentEdit(CLAIM)!.verb, 'updated'); assert.equal(claimsDocumentEdit(CLAIM)!.noun, true);
  assert.equal(claimsDocumentEdit('Shall I proceed?'), null); assert.equal(claimsDocumentEdit("I'll update the header."), null);
  assert.equal(documentChangedOn({ document: { op: 'edit', ok: true } }), true); assert.equal(documentChangedOn({ document: { op: 'create', ok: true } }), true); assert.equal(documentChangedOn({ document: { op: 'export', ok: true } }), true);
  assert.equal(documentChangedOn({ document: { op: 'read', ok: true } }), false); assert.equal(documentChangedOn({ document: { op: 'edit', ok: false } }), false);
  assert.equal(documentChangedOn({}), false); assert.equal(documentChangedOn(null), false); assert.equal(documentChangedOn(undefined), false);
});

proves({ ...C, id: 'v68810.s3.0_2.actionNotDone_is_true_for_a_turn_whose_route_says_actRan_false', sourceRef: 'memory/rollingSummary.ts actionNotDone' }, () => {
  assert.equal(actionNotDone({ actRan: false, documentClaim: 'replaced' }), true);
  assert.equal(actionNotDone({ actRan: true }), false); assert.equal(actionNotDone({}), false); assert.equal(actionNotDone(undefined), false);
});

finishEvidenceSuite('v68810-s3-gate-0-doc-claims');
