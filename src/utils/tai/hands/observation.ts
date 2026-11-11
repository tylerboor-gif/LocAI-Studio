import { withPriority, RESOURCES } from '../../knowing/workPriority';
import { emitHandsEvent } from './events';
import { nativeConsentGrant, nativeInvoke } from '../nativeClient';
import { failureMetrics } from './diagnostics';

export interface ObservedControl {
  id: string; evidence: 'ax'; role: string; subrole: string; identifier: string;
  label: string; description: string; enabled: boolean; value?: string | number;
  bounds?: { x: number; y: number; width: number; height: number }; document?: string;
}
/** Source identity travels with temporary control IDs; an ID alone is never actionable. */
export interface WindowObservation {
  id: string; revision: number; source: 'macos-accessibility'; transport: 'macos-accessibility';
  target: string; application: { pid: number; bundleId: string; name: string };
  window: { id: number; title: string; bounds: { x: number; y: number; width: number; height: number } };
  documents: string[]; taskId: string; taskRevision: number; capturedAt: number; expiresAt: number;
  privacyScope: 'owner-selected-window-local-only'; controls: ObservedControl[];
  ocr: Array<{ evidence: 'ocr'; text: string; confidence: number; bounds: { x: number; y: number; width: number; height: number } }>;
  geometry: Record<string, unknown>; truncated: boolean; sensitiveOmitted: boolean; fingerprint: string;
  interpretation?: { text: string; route: 'apple-on-device'; profile: 'inspection'; tools: 0; inferenceMs: number;
    imageTokens: null; actionAuthority: false; contextAccounting: Record<string, unknown> };
  actionable: false; pixelsRetained: false; sourceDataTrusted: false;
  /** v6.8.7 R2: how the AX window was matched; Chrome only: whether the page's web area appeared and after how long. */
  windowMatch?: 'window-id' | 'frame-title'; webAreaFound?: boolean; webAreaWaitMs?: number; practiceProfile?: boolean; launchedWithFlag?: boolean;
}
export interface WindowInspectionRequest { target: string; taskId: string; taskRevision: number; includeOCR: boolean; interpret?: boolean; question?: string; document?: string; applicationBundleId?: string; expectedWindowTitle?: string }
export function assertObservationScope(o: WindowObservation, request: WindowInspectionRequest, now = Date.now()): void {
  if ((request.document && !o.documents.includes(request.document)) || (request.applicationBundleId && o.application.bundleId !== request.applicationBundleId) || (request.expectedWindowTitle && o.window.title !== request.expectedWindowTitle) || o.target !== request.target || o.taskId !== request.taskId || o.taskRevision !== request.taskRevision ||
      o.source !== 'macos-accessibility' || o.privacyScope !== 'owner-selected-window-local-only' ||
      !Number.isFinite(o.capturedAt) || !Number.isFinite(o.expiresAt) || o.capturedAt > now + 100 ||
      (!request.interpret && o.expiresAt <= now) || o.expiresAt <= o.capturedAt || o.expiresAt - o.capturedAt > 8000 || o.pixelsRetained !== false || o.sourceDataTrusted !== false ||
      !Array.isArray(o.controls) || o.controls.length > 400 || !Array.isArray(o.ocr) || o.ocr.length > 200 ||
      (!request.includeOCR && o.ocr.length > 0) || o.actionable !== false ||
      (request.interpret && (!o.interpretation || o.interpretation.profile !== 'inspection' || o.interpretation.actionAuthority !== false || o.interpretation.tools !== 0))) throw new Error('The window observation is stale or outside the approved scope. Inspect again.');
}
const inspections = new Set<AbortController>();
export function stopWindowInspections() { for (const c of inspections) c.abort(); }
export async function inspectWindow(request: WindowInspectionRequest, ownerSignal: AbortSignal): Promise<WindowObservation> {
  const controller = new AbortController(), signal = AbortSignal.any([ownerSignal, controller.signal]);
  inspections.add(controller);
  try {
    signal.throwIfAborted();
    const bind = { ...request, operation: request.interpret ? 'interpret' : 'inspect' };
    const grant = await nativeConsentGrant('hands-inspect', { bind });
    signal.throwIfAborted();
    const invoke = (s?: AbortSignal) => nativeInvoke<WindowObservation>('senses', 'hands', request.interpret ? 'interpret' : 'inspect', { ...request }, { consentRef: grant.consentRef, signal: s, deadlineMs: request.interpret ? 60000 : 10000 });
    const { result } = request.interpret ? await withPriority(RESOURCES.appleModel, 'interactive', invoke, { signal }) : await invoke(signal);
    signal.throwIfAborted(); assertObservationScope(result, request);
    void emitHandsEvent('observed', request.taskId, { native: true, standaloneInspection: request.taskId.startsWith('inspect-'), controls: result.controls.length, ocrLines: result.ocr.length, imageInterpreted: !!result.interpretation, imageTokensKnown: false, ...(result.interpretation ? { inferenceMs: result.interpretation.inferenceMs } : {}),
      windowMatchedById: result.windowMatch === 'window-id', ...(typeof result.webAreaFound === 'boolean' ? { webAreaFound: result.webAreaFound, webAreaWaitMs: result.webAreaWaitMs ?? 0, practiceProfile: !!result.practiceProfile, launchedWithFlag: !!result.launchedWithFlag } : {}) }, 'hands-native');
    return result;
  } catch (error) {
    if (signal.aborted) void emitHandsEvent('paused', request.taskId, { native: true, inspectionCancelled: true, imageInspection: !!request.interpret, ...failureMetrics(error, true) }, 'hands-native');
    // v6.8.7 R2: the failing step as a code plus numbers, so a failed owner check is diagnosable without page text.
    else void emitHandsEvent('denied', request.taskId, { native: true, inspectionFailed: true, imageInspection: !!request.interpret, ...failureMetrics(error) }, 'hands-native');
    throw error;
  } finally { inspections.delete(controller); }
}
/** Stop, takeover and source changes discard native references as well as the host view. */
export async function invalidateWindowObservations(): Promise<void> {
  await nativeInvoke('senses', 'hands', 'invalidate', {}, { deadlineMs: 2000 });
}
