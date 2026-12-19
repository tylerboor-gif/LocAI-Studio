// v6.8.8.9 session 8, item 0.5 mounted: the new Word file's card. The real TaiRetrievalApprovals over the real approvals store, asked by the
// real documents/writeAsk.ts askNewWordCopy. Made-up file and lines, no launcher, no model, no network. $0.
// Proves: the card's title, the file it could not change, the new file's name and her lines, exactly as asked (askNewWordCopy's args); "Make the
//   new file" answers yes with the args unchanged and askNewWordCopy approves; Decline answers no and it does not; an answer that comes back
//   with different args (a line changed) is not approved (his yes is bound to what was shown).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiRetrievalApprovals } from '../../src/components/TaiRetrievalApprovals';
import { askNewWordCopy } from '../../src/utils/tai/documents/writeAsk';
import { newCopyName, DOCUMENT_NEW_COPY_TOOL, type DocumentInPlay } from '../../src/utils/tai/documents/inPlay';
import { getPendingApprovals, settleApproval } from '../../src/utils/toolApproval';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-mount' as const };
const DOC: DocumentInPlay = { path: '/x/Made-up report.pdf', name: 'Made-up report.pdf', source: 'attached' };
const LINES = ['The lighthouse opened at noon.', 'Tea was served after the tide table.'];
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const q = (h: ParentNode, s: string) => h.querySelector(s) as HTMLElement | null;
const mount = async () => { const host = document.createElement('div'); document.body.append(host); const root = createRoot(host); await act(async () => root.render(<TaiRetrievalApprovals />)); await settle(); return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } }; };
const reset = () => { for (const p of [...getPendingApprovals()]) settleApproval(p.id, { approved: false, args: p.args }); };
const click = async (el: HTMLElement | null, what: string) => { assert.ok(el, what); await act(async () => { el!.click(); await new Promise(r => setTimeout(r, 0)); }); await settle(); };

await provesAsync({ ...C, id: 'v6889.s8.0_5.the_new_word_file_card_shows_the_name_and_her_lines_and_make_answers_yes_and_decline_no', sourceRef: 'TaiRetrievalApprovals.tsx (DOCUMENT_NEW_COPY_TOOL), documents/writeAsk.ts askNewWordCopy' }, async () => {
  reset(); const m = await mount();
  try {
    for (const yes of [true, false]) {
      let answer: { approved: boolean; name: string } | null = null;
      await act(async () => { void askNewWordCopy({ doc: DOC, lines: LINES }).then(a => { answer = a; }); await new Promise(r => setTimeout(r, 0)); });
      await settle();
      const card = q(m.host, '[data-tai-document-new-copy]')!; assert.ok(card, 'the card shows');
      assert.equal(getPendingApprovals().filter(p => p.name === DOCUMENT_NEW_COPY_TOOL).length, 1, 'one card');
      assert.ok(card.textContent!.includes('Put these lines in a new Word file?'), card.textContent!);
      assert.equal(q(card, '[data-tai-document-new-copy-name]')!.textContent, newCopyName(DOC.name), 'the new file\'s name');
      assert.deepEqual([...card.querySelectorAll('li')].map(l => l.textContent), LINES, 'her lines, in order, as asked');
      assert.ok(card.textContent!.includes('Made-up report.pdf'), 'it names the file that cannot be changed');
      assert.equal(card.querySelectorAll('input, textarea').length, 0, 'nothing to edit: his yes is for exactly these lines');
      const buttons = [...card.querySelectorAll('button')].map(b => b.textContent); assert.deepEqual(buttons, ['Decline', 'Make the new file']);
      assert.equal(answer, null, 'nothing answered yet');
      await click(yes ? q(card, '[data-tai-document-new-copy-approve]') : card.querySelector('button.toolcard-btn:not(.primary)') as HTMLElement, yes ? 'Make the new file' : 'Decline');
      assert.deepEqual(answer, { approved: yes, name: newCopyName(DOC.name) }, yes ? 'yes: approved' : 'no: not approved');
      assert.equal(q(m.host, '[data-tai-document-new-copy]'), null, 'the card is gone');
    }
  } finally { await m.unmount(); reset(); }
});

await provesAsync({ ...C, id: 'v6889.s8.0_5.a_yes_that_comes_back_with_other_lines_than_the_card_showed_is_not_approved', sourceRef: 'documents/writeAsk.ts askNewWordCopy (JSON.stringify(a.args) === JSON.stringify(args))' }, async () => {
  reset();
  let answer: { approved: boolean } | null = null;
  await act(async () => { void askNewWordCopy({ doc: DOC, lines: LINES }).then(a => { answer = a; }); await new Promise(r => setTimeout(r, 0)); });
  const p = getPendingApprovals().find(x => x.name === DOCUMENT_NEW_COPY_TOOL)!; assert.ok(p);
  await act(async () => { settleApproval(p.id, { approved: true, args: { ...p.args, lines: [...LINES, 'A line nobody showed him.'] } }); await new Promise(r => setTimeout(r, 0)); });
  assert.equal(answer!.approved, false, 'changed lines: not approved');
  await act(async () => { void askNewWordCopy({ doc: DOC, lines: LINES }).then(a => { answer = a; }); await new Promise(r => setTimeout(r, 0)); });
  const p2 = getPendingApprovals().find(x => x.name === DOCUMENT_NEW_COPY_TOOL)!;
  await act(async () => { settleApproval(p2.id, { approved: true, args: { ...p2.args, name: 'Another name' } }); await new Promise(r => setTimeout(r, 0)); });
  assert.equal(answer!.approved, false, 'a changed name: not approved');
});

finishEvidenceSuite('v6.8.8.9 s8 item 0.5 mounted: the new Word file card shows the name and her lines; yes and no; his yes is bound to what was shown');
