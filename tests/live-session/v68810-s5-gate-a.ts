// v6.8.8.10 session 5, Gate A (pure and module tests): StageReadoutDrawer.drawerPlace (where the Visuals drawer sits under the readout) and visualPreview.ts
// (the Visual-State Previewer: its fifteen states (v6.8.8.11 s2 added her three background ones), the look each one draws, the one-preview store, and that a live session takes over).
// Real here: drawerPlace, VISUAL_PREVIEW_STATES, previewLook, the store functions, previewYieldsTo. Stand-ins: made-up rectangles and a counting subscriber. No DOM, no
// network, no model, no clock. $0.
// Proves: (A.1) the drawer sits with its right edge on the readout's, just below it, inside the window, never shorter than 200 px; (A.2) the states are those, in
// Ty's order, each with a distinct id and a label, and each draws what its words say; (A.3) Play / Stop / choose behave as one preview, tell subscribers, and a rerun
// of the same call is quiet; (A.4) a live session ends the preview and nothing else does.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { drawerPlace, DRAWER_CLOSE_GRACE_MS } from '../../src/components/tai/StageReadoutDrawer';
import { VISUAL_PREVIEW_STATES, previewLook, previewLabel, chooseVisualPreview, playVisualPreview, stopVisualPreview, previewYieldsTo,
  visualPreviewPlaying, visualPreviewChosen, visualPreviewRevision, subscribeVisualPreview, resetVisualPreviewForTests, type VisualPreviewId } from '../../src/components/tai/visualPreview';
import { proves, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

// ── A.1 where the drawer sits ──
proves({ ...C, id: 'v68810.s5.ga.drawer_sits_under_the_readout_right_edge_aligned_and_inside_the_window', sourceRef: 'StageReadoutDrawer.tsx drawerPlace' }, () => {
  const view = { width: 1440, height: 900 };
  const p = drawerPlace({ top: 20, bottom: 70, right: 1400 }, view);
  assert.equal(p.top, 78, 'just below the readout (8 px gap)'); assert.equal(p.right, 40, 'its right edge on the readout\'s right edge');
  assert.equal(p.maxH, 900 - 78 - 12, 'it may use the window below it, less a margin');
  assert.equal(drawerPlace({ top: 20, bottom: 70, right: 1400 }, view, 20).top, 90, 'the gap is a parameter');
  const edge = drawerPlace({ top: -50, bottom: -10, right: 2000 }, view);
  assert.equal(edge.top, 8, 'a readout scrolled above the window leaves the drawer 8 px from the top'); assert.equal(edge.right, 8, 'a readout past the right edge leaves it 8 px from the edge');
  assert.equal(drawerPlace({ top: 600, bottom: 880, right: 1400 }, { width: 1440, height: 700 }).maxH, 200, 'never shorter than 200 px, whatever the window');
  assert.equal(drawerPlace({ top: 20.4, bottom: 70.4, right: 1399.6 }, view).top, 78, 'whole pixels'); assert.equal(Number.isInteger(drawerPlace({ top: 20.4, bottom: 70.6, right: 1399.6 }, view).right), true);
  assert.equal(DRAWER_CLOSE_GRACE_MS, 200, 'the Welcome shootout\'s grace');
});

// ── A.2 the states (twelve, and since v6.8.8.11 s2 her three background ones at the end) ──
proves({ ...C, id: 'v68810.s5.ga.preview_states_in_tys_order_with_distinct_ids_and_labels', sourceRef: 'visualPreview.ts VISUAL_PREVIEW_STATES, previewLabel' }, () => {
  assert.deepEqual(VISUAL_PREVIEW_STATES.map(s => s.label), ['Rest', 'Listening', 'Ambient', 'Thinking', 'Speaking', 'Interrupted', 'Scribing', 'Camera look', 'Screen look', 'Hands typing', 'Hands pressing', 'Document work', 'Answering iPhone', 'Handover note', 'Check-up running', 'Dreaming']);
  assert.deepEqual(VISUAL_PREVIEW_STATES.map(s => s.id), ['rest', 'listening', 'ambient', 'thinking', 'speaking', 'interrupted', 'scribing', 'camera-look', 'screen-look', 'hands-typing', 'hands-pressing', 'document-work', 'remote-mobile', 'handover-note', 'checkup-running', 'dreaming']);
  assert.equal(new Set(VISUAL_PREVIEW_STATES.map(s => s.id)).size, 16, 'ids are distinct');
  assert.ok(Object.isFrozen(VISUAL_PREVIEW_STATES), 'the list is not edited at run time');
  for (const s of VISUAL_PREVIEW_STATES) assert.equal(previewLabel(s.id), s.label);
  assert.equal(previewLabel('nonsense' as VisualPreviewId), 'nonsense', 'an unknown id reads as itself');
});
proves({ ...C, id: 'v68810.s5.ga.each_preview_state_draws_what_its_words_say', sourceRef: 'visualPreview.ts previewLook' }, () => {
  const want: Record<VisualPreviewId, { state: string; micOn: boolean; speaking: boolean; ambient: boolean; vision: string | null; hands: string | null }> = {
    rest: { state: 'rest', micOn: false, speaking: false, ambient: false, vision: null, hands: null },
    listening: { state: 'listening', micOn: true, speaking: false, ambient: false, vision: null, hands: null },
    ambient: { state: 'listening', micOn: true, speaking: false, ambient: true, vision: null, hands: null },
    thinking: { state: 'deliberating', micOn: false, speaking: false, ambient: false, vision: null, hands: null },
    speaking: { state: 'speaking', micOn: false, speaking: true, ambient: false, vision: null, hands: null },
    interrupted: { state: 'interrupted', micOn: false, speaking: false, ambient: false, vision: null, hands: null },
    scribing: { state: 'scribing', micOn: true, speaking: false, ambient: false, vision: null, hands: null },
    'camera-look': { state: 'processing', micOn: false, speaking: false, ambient: false, vision: 'camera/examining', hands: null },
    'screen-look': { state: 'processing', micOn: false, speaking: false, ambient: false, vision: 'screen/examining', hands: null },
    'hands-typing': { state: 'processing', micOn: false, speaking: false, ambient: false, vision: null, hands: 'type/acting' },
    'hands-pressing': { state: 'processing', micOn: false, speaking: false, ambient: false, vision: null, hands: 'press/acting' },
    'document-work': { state: 'document-edit', micOn: false, speaking: false, ambient: false, vision: null, hands: null },
    'handover-note': { state: 'handover-note', micOn: false, speaking: false, ambient: false, vision: null, hands: null },
    'checkup-running': { state: 'checkup-running', micOn: false, speaking: false, ambient: false, vision: null, hands: null },
    'remote-mobile': { state: 'remote-mobile', micOn: false, speaking: false, ambient: false, vision: null, hands: null },   // v6.8.8.14 s2 (rule 19): his iPhone's
    dreaming: { state: 'dreaming', micOn: false, speaking: false, ambient: false, vision: null, hands: null },
  };
  for (const { id } of VISUAL_PREVIEW_STATES) {
    const l = previewLook(id), w = want[id];
    assert.deepEqual({ state: l.runtime.state, micOn: l.runtime.micOn, speaking: l.runtime.speaking, ambient: l.ambient, vision: l.vision && `${l.vision.kind}/${l.vision.stage}`, hands: l.hands && `${l.hands.act}/${l.hands.state}` }, w, id);
    assert.equal(l.runtime.fixture, false, `${id}: not a fixture`); assert.equal(l.runtime.escalation, undefined, `${id}: no lane`);
    assert.deepEqual(previewLook(id), l, `${id}: pure, the same look every time`);
  }
  assert.equal(previewLook('hands-pressing').hands!.control, 'Preview', 'a press has its control named');
  assert.notEqual(previewLook('ambient').ambient, previewLook('listening').ambient, 'ambient is the listening look with the photon ring hot');
});

// ── A.3 the one preview ──
proves({ ...C, id: 'v68810.s5.ga.play_stop_and_choose_are_one_preview_and_tell_subscribers_once', sourceRef: 'visualPreview.ts chooseVisualPreview, playVisualPreview, stopVisualPreview, subscribeVisualPreview' }, () => {
  resetVisualPreviewForTests();
  assert.equal(visualPreviewPlaying(), null, 'nothing plays at first'); assert.equal(visualPreviewChosen(), 'document-work', 'the row offers Document work first (Ty\'s default)');
  let told = 0; const off = subscribeVisualPreview(() => { told++; });
  stopVisualPreview(); assert.equal(told, 0, 'Stop with nothing playing says nothing');
  chooseVisualPreview('thinking'); assert.equal(visualPreviewChosen(), 'thinking'); assert.equal(visualPreviewPlaying(), null, 'choosing alone plays nothing'); assert.equal(told, 1);
  chooseVisualPreview('thinking'); assert.equal(told, 1, 'the same choice again is quiet');
  const rev = visualPreviewRevision(); playVisualPreview(); assert.equal(visualPreviewPlaying(), 'thinking', 'Play with no id plays the chosen state'); assert.equal(told, 2); assert.ok(visualPreviewRevision() > rev, 'the revision moves with it');
  playVisualPreview('thinking'); assert.equal(told, 2, 'playing what plays is quiet');
  chooseVisualPreview('speaking'); assert.equal(visualPreviewPlaying(), 'speaking', 'while one plays, choosing another plays that one'); assert.equal(told, 3);
  playVisualPreview('scribing'); assert.equal(visualPreviewChosen(), 'scribing', 'Play with an id also chooses it'); assert.equal(visualPreviewPlaying(), 'scribing');
  stopVisualPreview(); assert.equal(visualPreviewPlaying(), null); assert.equal(visualPreviewChosen(), 'scribing', 'Stop keeps the choice'); const afterStop = told;
  stopVisualPreview(); assert.equal(told, afterStop, 'a second Stop is quiet');
  off(); chooseVisualPreview('rest'); assert.equal(told, afterStop, 'an unsubscribed reader hears nothing');
  let threw = 0; const bad = subscribeVisualPreview(() => { threw++; throw new Error('one reader fails'); }); let after = 0; const good = subscribeVisualPreview(() => { after++; });
  playVisualPreview('rest'); assert.equal(threw, 1); assert.equal(after, 1, 'one failing reader never stops the rest'); bad(); good();
  resetVisualPreviewForTests(); assert.equal(visualPreviewPlaying(), null); assert.equal(visualPreviewChosen(), 'document-work');
});

// ── A.4 a live session takes over ──
proves({ ...C, id: 'v68810.s5.ga.a_live_session_ends_the_preview_and_nothing_else_does', sourceRef: 'visualPreview.ts previewYieldsTo' }, () => {
  resetVisualPreviewForTests();
  playVisualPreview('listening'); previewYieldsTo(false); assert.equal(visualPreviewPlaying(), 'listening', 'no live session: it keeps playing');
  previewYieldsTo(true); assert.equal(visualPreviewPlaying(), null, 'a live session stops it'); assert.equal(visualPreviewChosen(), 'listening', 'and the row still shows the choice');
  let told = 0; const off = subscribeVisualPreview(() => { told++; }); previewYieldsTo(true); assert.equal(told, 0, 'with nothing playing it says nothing'); off();
  resetVisualPreviewForTests();
});

finishEvidenceSuite('v68810-s5-gate-a');
