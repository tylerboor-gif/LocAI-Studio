/** Pure claim-evidence classifiers retained for focused v6.8.6.3 regression tests.
 * These helpers have no application UI or runtime dependencies. */
import type { TaiAssistantTurnV1, TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';

export interface SmokeTurn { id: string | null; reply: TaiAssistantTurnV1 | null; ms: number; firstAudioMs: number | null; dispatches: string[]; route?: TaiTurnRoute;
  outcome: 'completed' | 'interrupted' | 'cancelled' | 'timed-out' | 'not-sent' | 'busy-before'; heldSpokenEvents: number;
  dispatchesBy?: string[]; sessionAfter?: { state: string; activeResponseId: string | null; captureActive: boolean } }

export function modelToolProof(r: SmokeTurn): { proven: boolean; cause: string | null } {
  const tools = r.route?.tools ?? [], ok = tools.some(t => t.capability === 'sense.calendar.read' && (t.outcome === 'ok' || t.outcome === 'repeat'));
  const dispatched = (r.dispatchesBy ?? []).some(d => d === 'sense.calendar.read:ran:apple-tool-call');
  if (r.route?.read === 'model-tool' && ok && dispatched) return { proven: true, cause: null };
  const refused = tools.some(t => t.capability === 'sense.calendar.read' && /refused|denied|consent/.test(t.outcome)) || (r.dispatchesBy ?? []).some(d => /^sense\.calendar\.read:refused:/.test(d));
  const cause = r.outcome !== 'completed' ? `turn-${r.outcome}` : r.route?.read === 'host-first' ? 'took-host-first' : refused ? 'authorization-refused'
    : r.route?.intent !== 'calendar' ? `classification:${r.route?.intent ?? 'none'}` : /no calendar tool/i.test(r.route?.reason ?? '') ? 'apple-tools-unavailable'
    : r.route?.answeredBy !== 'apple' ? `answered-by:${r.route?.answeredBy ?? 'none'}${r.route?.escalationReason ? ` (${r.route.escalationReason.slice(0, 120)})` : ''}` : 'no-tool-receipt';
  return { proven: false, cause };
}

export function calendarSampleClass(r: SmokeTurn): { hostFirstRead: boolean; appleCalledTool: boolean; appleAnsweredWithoutTool: boolean; fallbackAnswered: boolean; firstAudioMeasurable: boolean } {
  const tools = r.route?.tools ?? [], called = tools.some(t => t.capability === 'sense.calendar.read');
  return { hostFirstRead: r.route?.read === 'host-first', appleCalledTool: called && (r.dispatchesBy ?? []).some(d => d.startsWith('sense.calendar.read:') && d.endsWith(':apple-tool-call')),
    appleAnsweredWithoutTool: !called && /without reading the calendar/i.test(r.route?.escalationReason ?? ''), fallbackAnswered: /then-qwen|^qwen$/.test(r.route?.answeredBy ?? ''), firstAudioMeasurable: r.firstAudioMs != null };
}
