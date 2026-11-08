// v6.8.6.5 Gate 3 (Astra DOC04) — every preview mode either shows the selected revision or says why it does not. A file
// with current text CURRENT, prior revision PRIOR, structured blocks IMPORTED and an original import IMPORTED. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import TestRenderer, { act } from 'react-test-renderer';
import { PreviewPane } from '../../src/components/PreviewPane';
import { openPreview, closePreview } from '../../src/utils/preview';
import { persistStructuredSource, storeProjectSource } from '../../src/utils/documentSources';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const settle = (ms = 40) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

await provesAsync({ claim: 'v6865.document_integrity', id: 'v6865.g3.doc04_preview_modes_follow_or_explain_the_revision', evidence: ['production-mount', 'production-behavior'], sourceRef: 'PreviewPane revision select × Rendered/Text/Original (structured + original from IndexedDB)' }, async () => {
  await persistStructuredSource('f-doc04', { format: 'docx', version: 1, blocks: [{ id: 'b1', kind: 'paragraph', text: 'IMPORTED structured' }], warnings: [] });
  await storeProjectSource('f-doc04', new Blob(['IMPORTED original'], { type: 'text/plain' }));
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { openPreview({ kind: 'file', title: 'spec.txt', name: 'spec.txt', text: 'CURRENT text', fileId: 'f-doc04', revisions: [{ text: 'PRIOR text', at: Date.now() - 1000 } as never] }); r = TestRenderer.create(<PreviewPane />); });
  await settle();
  const body = () => text(r.root.findAll(n => typeof n.props.className === 'string' && n.props.className.includes('preview-body'))[0]);
  assert.match(body(), /IMPORTED structured/, 'current revision: the structured view of the import (provenance matches)');
  const select = r.root.findAll(n => n.type === 'select' && n.props.value === 0)[0];
  await act(async () => { select.props.onChange({ target: { value: '1' } }); }); await settle();
  assert.match(body(), /PRIOR text/, `Rendered shows the selected revision's text: ${body()}`);
  assert.doesNotMatch(body(), /IMPORTED structured/);
  assert.match(body(), /Showing the text of v-1\. The formatted view describes the imported file, not this revision\./);
  const mode = (label: string) => r.root.findAll(n => n.type === 'button' && text(n) === label)[0];
  await act(async () => { mode('Text').props.onClick(); }); await settle();
  assert.match(body(), /PRIOR text/);
  await act(async () => { mode('Original').props.onClick(); }); await settle();
  assert.match(body(), /Imported original, preserved byte for byte\. It does not change with text revisions; the selected v-1 is under Text\./);
  await act(async () => { closePreview(); r.unmount(); });
});

finishEvidenceSuite('v6.8.6.5 Gate 3 — preview revisions (DOC04), mounted');
