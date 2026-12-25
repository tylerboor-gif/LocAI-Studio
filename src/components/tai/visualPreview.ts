// ── tai/visualPreview.ts (v6.8.8.10 session 5, Gate A4; Ty 12-21, locked) — the Visual-State Previewer ──
// [Ty, 12-21: "a Visual state preview row inside the drawer: every TIA visual state next to a Play / Stop button".] A
// presentation-only override: Play draws TIA's orb and horizon (Full stage and Mini) in the chosen state until Stop, or until
// a real live session takes over. It opens no microphone, sends nothing and holds no session authority: it only replaces
// what the scene and the horizon are told to draw. Plain module state (one TIA in the app), no React.
import type { TaiRuntimeVisual, HandsActionLook } from './taiModel';
import type { HorizonVisionKind, HorizonVisionStage } from './horizon/horizonBus';

export type VisualPreviewId = 'rest' | 'listening' | 'ambient' | 'thinking' | 'speaking' | 'interrupted' | 'scribing' | 'camera-look' | 'screen-look' | 'hands-typing' | 'hands-pressing' | 'document-work' | 'remote-mobile' | 'handover-note' | 'checkup-running' | 'dreaming';
/** Every state the previewer offers, in Ty's order (12-21; her background work's three, 12-22; his iPhone's, 12-25). */
export const VISUAL_PREVIEW_STATES: ReadonlyArray<{ id: VisualPreviewId; label: string }> = Object.freeze([
  { id: 'rest', label: 'Rest' }, { id: 'listening', label: 'Listening' }, { id: 'ambient', label: 'Ambient' }, { id: 'thinking', label: 'Thinking' },
  { id: 'speaking', label: 'Speaking' }, { id: 'interrupted', label: 'Interrupted' }, { id: 'scribing', label: 'Scribing' }, { id: 'camera-look', label: 'Camera look' },
  { id: 'screen-look', label: 'Screen look' }, { id: 'hands-typing', label: 'Hands typing' }, { id: 'hands-pressing', label: 'Hands pressing' }, { id: 'document-work', label: 'Document work' },
  { id: 'remote-mobile', label: 'Answering iPhone' },
  { id: 'handover-note', label: 'Handover note' }, { id: 'checkup-running', label: 'Check-up running' }, { id: 'dreaming', label: 'Dreaming' },
]);
export interface VisualPreviewLook {
  /** What the scene draws (the same projection a real session gives it). */ runtime: TaiRuntimeVisual;
  /** Ambient listening with its microphone hot (the horizon's photon ring and the red 12 o'clock dot). */ ambient: boolean;
  /** A look's aperture or scan at her ring. */ vision: { kind: HorizonVisionKind; stage: HorizonVisionStage } | null;
  /** Her hands' look over the stage (a caret while typing, a closing ring while pressing). */ hands: HandsActionLook | null;
}
const base = (state: TaiRuntimeVisual['state'], o: Partial<TaiRuntimeVisual> = {}): TaiRuntimeVisual => ({ micOn: false, speaking: false, state, fixture: false, ...o });
/** The look a previewed state is drawn with. Pure. */
export function previewLook(id: VisualPreviewId): VisualPreviewLook {
  const none = { ambient: false, vision: null, hands: null };
  switch (id) {
    case 'rest': return { ...none, runtime: base('rest') };
    case 'listening': return { ...none, runtime: base('listening', { micOn: true }) };
    case 'ambient': return { ...none, runtime: base('listening', { micOn: true }), ambient: true };
    case 'thinking': return { ...none, runtime: base('deliberating') };
    case 'speaking': return { ...none, runtime: base('speaking', { speaking: true }) };
    case 'interrupted': return { ...none, runtime: base('interrupted') };
    case 'scribing': return { ...none, runtime: base('scribing', { micOn: true }) };
    case 'camera-look': return { ...none, runtime: base('processing'), vision: { kind: 'camera', stage: 'examining' } };
    case 'screen-look': return { ...none, runtime: base('processing'), vision: { kind: 'screen', stage: 'examining' } };
    case 'hands-typing': return { ...none, runtime: base('processing'), hands: { act: 'type', app: 'Preview', state: 'acting' } };
    case 'hands-pressing': return { ...none, runtime: base('processing'), hands: { act: 'press', app: 'Preview', state: 'acting', control: 'Preview' } };
    case 'document-work': return { ...none, runtime: base('document-edit') };
    case 'remote-mobile': return { ...none, runtime: base('remote-mobile') };   // v6.8.8.14 s2 (Gate 0.4)
    case 'handover-note': case 'checkup-running': case 'dreaming': return { ...none, runtime: base(id) };   // v6.8.8.11 s2 (Gate A)
  }
}
export const previewLabel = (id: VisualPreviewId): string => VISUAL_PREVIEW_STATES.find(s => s.id === id)?.label ?? id;

/* ── the one preview (Play / Stop) ── */
let playing: VisualPreviewId | null = null, chosen: VisualPreviewId = 'document-work', rev = 0;
const listeners = new Set<() => void>();
const emit = () => { rev++; for (const f of [...listeners]) { try { f(); } catch { /* one reader never stops the rest */ } } };
export const visualPreviewPlaying = (): VisualPreviewId | null => playing;
export const visualPreviewChosen = (): VisualPreviewId => chosen;
export const visualPreviewRevision = () => rev;
export const subscribeVisualPreview = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** The state the row shows; while one plays, choosing another plays that one. */
export function chooseVisualPreview(id: VisualPreviewId): void { if (chosen === id && (playing === null || playing === id)) return; chosen = id; if (playing) playing = id; emit(); }
export function playVisualPreview(id: VisualPreviewId = chosen): void { chosen = id; if (playing === id) return; playing = id; emit(); }
export function stopVisualPreview(): void { if (playing === null) return; playing = null; emit(); }
/** A real live session took over: the preview ends (nothing of it is kept). */
export function previewYieldsTo(liveSession: boolean): void { if (liveSession) stopVisualPreview(); }
/** Tests only. */
export function resetVisualPreviewForTests(): void { playing = null; chosen = 'document-work'; rev++; }
