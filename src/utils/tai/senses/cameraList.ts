/**
 * v6.8.6.6 — one list of the cameras this Mac offers, shared by Native capabilities (where TIA looks) and the Desk Lab.
 * Listing captures nothing: it asks LocAI Senses which cameras exist (webcam, Desk View, Continuity Camera, USB).
 * Each place keeps its OWN choice (the desk look's camera and the Desk Lab's camera are separate settings); only the list
 * of what is connected is shared, so both see the same devices with the same names.
 */
import { lookCameras } from './look';

export interface CameraInfo { id: string; label: string; kind: string }
export interface CameraListState { cameras: CameraInfo[] | null; loading: boolean; error: string | null; at: number | null }

let state: CameraListState = { cameras: null, loading: false, error: null, at: null };
let pending: Promise<CameraInfo[] | null> | null = null;
const listeners = new Set<() => void>();
const set = (patch: Partial<CameraListState>) => { state = { ...state, ...patch }; for (const f of listeners) f(); };
let lister: () => Promise<CameraInfo[]> = lookCameras;

export const cameraListState = (): CameraListState => state;
export const subscribeCameraList = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** Ask LocAI Senses for the cameras now. Concurrent callers share one request. */
export function refreshCameraList(): Promise<CameraInfo[] | null> {
  if (pending) return pending;
  set({ loading: true, error: null });
  pending = lister()
    .then(cams => { const list = cams.map(c => ({ id: String(c.id), label: String(c.label), kind: String(c.kind ?? 'unknown') })); set({ cameras: list, loading: false, at: Date.now() }); return list; })
    .catch((e: unknown) => { set({ loading: false, error: e instanceof Error ? e.message : String(e) }); return null; })
    .finally(() => { pending = null; });
  return pending;
}

/** Plain words for a camera's kind ("Desk View (iPhone)" already says it; a webcam gets a hint). */
export function cameraKindWords(kind: string): string {
  switch (kind) {
    case 'desk-view': return 'Desk View';
    case 'continuity': return 'iPhone camera';
    case 'built-in': return 'Built-in camera';
    case 'external': return 'USB or external camera';
    default: return 'Camera';
  }
}

export function __setCameraListerForTests(f: (() => Promise<CameraInfo[]>) | null) { lister = f ?? lookCameras; state = { cameras: null, loading: false, error: null, at: null }; pending = null; for (const l of listeners) l(); }
