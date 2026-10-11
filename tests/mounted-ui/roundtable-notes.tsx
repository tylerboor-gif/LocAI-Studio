import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { putNote } from '../../src/utils/notes';
import { StickyNote } from '../../src/components/StickyNote';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await provesAsync({ claim: 'roundtable.notes_origin', id: 'v6667.rt.note_scope_provenance', evidence: 'production-mount', sourceRef: 'App.noteScopeKey → notes.putNote → StickyNote' }, async () => {
  const scope = 'roundtable:project-1:session-2';
  const note = putNote({}, scope, { text: 'Found an issue', open: true, provenance: { createdBy: 'Gemini 3.5 Flash', provider: 'gemini', session: scope, createdAt: 100, turnId: 'rt-1234-gemini' } })[scope];
  const edited = putNote({ [scope]: note }, scope, { text: 'Edited by owner' })[scope];
  assert.equal(edited.provenance?.createdBy, 'Gemini 3.5 Flash');
  assert.equal(edited.provenance?.turnId, 'rt-1234-gemini');
  assert.equal(edited.scope, scope);
  assert.equal(putNote({ [scope]: edited }, 'roundtable:project-1:session-3', { text: 'Different session' })[scope].text, 'Edited by owner');
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<StickyNote label="Roundtable" scope={scope} note={edited} onChange={() => {}} onCollapse={() => {}} onDismiss={() => {}} />); });
  const text = r.root.findAllByType('span').map(n => n.children.join('')).join(' ');
  assert.match(text, /Created by Gemini 3\.5 Flash/);
  assert.match(text, /turn rt-1234-gemini/);
  await act(async () => { r.unmount(); });
});

finishEvidenceSuite('v6.6.6.7 Roundtable scoped note provenance');
