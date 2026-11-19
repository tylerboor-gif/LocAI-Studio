// ── senses/deskMeasure.ts (v6.8.8 D0) — the Desk Lab's measuring switch for a held object ──
//
// Off by default. On, LocAI Senses measures each try of a guided capture (v6.8.8 D1; before that, each "more sides" try) four ways after the try's own message
// (DeskVision.swift deskMeasureSide; deskProtocol.ts DeskSideMeasureInfo) and, when a close-up camera is chosen, the page
// asks for one close-up still measured the same way (objectLift.ts liftMeasure). Each becomes one `desk-side-measure` row:
// numbers and reason codes from a closed list only, never a picture, a crop, a mask or a name. Nothing Ty sees changes:
// the try itself is decided and shown exactly as with the switch off.
import type { DeskMeasureWhy, DeskNoForeground, DeskRecords, DeskSideMeasureInfo } from './deskProtocol';
import { DESK_MEASURE_WAYS } from './deskProtocol';

const SWITCH_KEY = 'locai.deskLab.measureSides';
/** The measuring switch (a per-Mac convenience; off unless turned on). */
export function deskMeasureOn(): boolean { try { return globalThis.localStorage?.getItem(SWITCH_KEY) === 'on'; } catch { return false; } }
export function setDeskMeasureOn(on: boolean): void { try { if (on) localStorage.setItem(SWITCH_KEY, 'on'); else localStorage.removeItem(SWITCH_KEY); } catch { /* a convenience */ } }

const WHY: ReadonlySet<string> = new Set<DeskMeasureWhy>(['kept', 'no-foreground', 'only-hand', 'too-small', 'too-big', 'sliver', 'no-mask', 'crop-too-small', 'no-person', 'no-hand', 'no-size', 'no-still', 'other']);
const why = (v: unknown): DeskMeasureWhy => typeof v === 'string' && WHY.has(v) ? v as DeskMeasureWhy : 'other';
const count = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : -1;
const share = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v * 10000) / 10000 : -1;

/** One row from one measured try. `closeUp`: it came from a close-up still. With no measure at all (the close-up still
 *  could not be taken or had no hand), every way says why (`miss`). */
export function deskMeasureRow(m: DeskSideMeasureInfo | null, o: { closeUp: boolean; miss?: DeskMeasureWhy; hands?: number }): DeskRecords['desk-side-measure'] {
  const src = (m ?? {}) as Record<string, unknown>;
  const ways = Object.fromEntries(DESK_MEASURE_WAYS.flatMap(w => [[`${w}Why`, m ? why(src[`${w}Why`]) : (o.miss ?? 'other')], [`${w}Ratio`, m ? share(src[`${w}Ratio`]) : -1]])) as
    Pick<DeskRecords['desk-side-measure'], 'cropCapsWhy' | 'cropCapsRatio' | 'cropPalmWhy' | 'cropPalmRatio' | 'cropPersonWhy' | 'cropPersonRatio' | 'frameCapsWhy' | 'frameCapsRatio' | 'framePersonWhy' | 'framePersonRatio'>;
  // v6.8.8 D1: where a 'no-foreground' was decided, from the counts of the same cut (DeskMemory.swift deskSideMeasure)
  const instances = count(src.cropInstances), grip = count(src.cropGrip);
  const noForeground: DeskNoForeground = !m || ways.cropCapsWhy !== 'no-foreground' ? '' : instances === 0 ? 'no-instance' : grip === 0 ? 'not-in-grip' : 'spanning';
  // LocAI Senses older than D1 sends no cropPalm: the row then says what today's way said, with lift unknown
  if (m && src.cropPalmWhy === undefined) { ways.cropPalmWhy = ways.cropCapsWhy; ways.cropPalmRatio = ways.cropCapsRatio; }
  return { closeUp: o.closeUp, lift: share(src.lift), cropSpanShare: share(src.cropSpanShare), cropSurface: count(src.cropSurface), noForeground, found: !o.closeUp && src.found === true, hands: count(src.hands ?? o.hands), cropShare: share(src.cropShare),
    cropInstances: count(src.cropInstances), frameInstances: count(src.frameInstances), cropGrip: count(src.cropGrip), frameGrip: count(src.frameGrip),
    cropSpanning: count(src.cropSpanning), frameSpanning: count(src.frameSpanning), largestHandShare: share(src.largestHandShare), personOnHand: share(src.personOnHand), ms: count(src.ms), ...ways };
}
