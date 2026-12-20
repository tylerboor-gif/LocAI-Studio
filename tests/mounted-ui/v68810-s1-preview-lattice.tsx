// v6.8.8.10 session 1 (0.5) mounted: the preview pane tells the void lattice to measure again whenever it opens, closes or
// finishes a resize drag, now and on the next frame, so the lattice does not stay behind the composer. No model, no clock of today.
import '../support/setup';
import { strict as assert } from 'node:assert';
import TestRenderer, { act } from 'react-test-renderer';
import { PreviewPane } from '../../src/components/PreviewPane';
import { openPreview, closePreview } from '../../src/utils/preview';
import { SURFACE_LAYOUT_EVENT } from '../../src/surface/useSurfaceVoid';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const frame = () => new Promise(r => setTimeout(r, 60));

await provesAsync({ ...C, id: 'v68810.s1.preview.layout_event_on_open_close_resize', sourceRef: 'PreviewPane.tsx width/target effect, onGripUp' }, async () => {
  const shell = document.querySelector('.app-shell') as HTMLElement;   // the test setup's own shell
  let r!: TestRenderer.ReactTestRenderer;
  let n = 0; const on = () => { n++; }; window.addEventListener(SURFACE_LAYOUT_EVENT, on);
  try {
    await act(async () => { r = TestRenderer.create(<PreviewPane />); await frame(); });
    n = 0;
    await act(async () => { openPreview({ kind: 'file', title: 'a.txt', name: 'a.txt', text: 'hi' } as never); await frame(); });
    assert.ok(n >= 2, `opening tells the lattice at once and again on the next frame (got ${n})`);
    assert.equal(shell.getAttribute('data-preview'), 'on');
    n = 0;
    const grip = r.root.findAll(x => typeof x.props.className === 'string' && x.props.className.includes('preview-grip'))[0]!;
    assert.ok(grip, 'the grip is mounted');
    await act(async () => { grip.props.onPointerDown({ clientX: 500, pointerId: 1, currentTarget: { setPointerCapture: () => undefined } }); });
    n = 0;
    await act(async () => { grip.props.onPointerUp(); await frame(); });
    assert.ok(n >= 2, `finishing a drag tells the lattice now and next frame (got ${n})`);
    n = 0;
    await act(async () => { closePreview(); await frame(); });
    assert.ok(n >= 2, `closing tells the lattice at once and on the next frame (got ${n})`);
    assert.equal(shell.getAttribute('data-preview'), 'off');
  } finally { window.removeEventListener(SURFACE_LAYOUT_EVENT, on); await act(async () => r.unmount()); }
});

finishEvidenceSuite('v68810-s1-preview-lattice');
