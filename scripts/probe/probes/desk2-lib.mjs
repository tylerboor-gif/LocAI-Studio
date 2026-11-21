// v6.8.7.3 Desk Checkpoint 2 — classifiers for the desk-2 probes (TAI on the Desk Lab preview). The Desk Lab records
// desk-tai, desk-look, desk-highlight, desk-side and desk-name rows (DeskRecords in src/utils/tai/senses/deskProtocol.ts);
// rows come from desk-lib.mjs (askThenRead). Numbers, flags and codes only: no picture, no name, no owner text.
import { rowsOf as of } from './desk-lib.mjs';

const r1 = x => x == null ? -1 : Math.round(x * 10) / 10;
const count = (xs, f) => xs.filter(f).length;
const med = xs => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };

/** TAI on the preview: arrived, moved aside for a hand, turned toward the selected object, never over a control. */
export function classifyTaiPreview(rows, ownerSaw = null) {
  const t = of(rows, 'desk-tai');
  const metrics = { arrived: count(t, m => m.arrived === true), movedAside: count(t, m => m.movedAside === true), turned: count(t, m => m.turned === true),
    underHandRows: count(t, m => m.underHand === true), overControlRows: count(t, m => m.overControl === true), left: count(t, m => m.left === true) };
  if (ownerSaw !== null) metrics.ownerSaw = ownerSaw;
  if (!t.length) return { status: 'not-run', code: 'NO_TAI_RECORDED', metrics };
  if (metrics.overControlRows > 0) return { status: 'fail', code: 'TAI_OVER_A_CONTROL', metrics };
  if (!metrics.arrived) return { status: 'fail', code: 'TAI_NEVER_ARRIVED', metrics };
  if (!metrics.movedAside) return { status: metrics.underHandRows ? 'fail' : 'not-run', code: metrics.underHandRows ? 'TAI_DID_NOT_MOVE_ASIDE' : 'NO_HAND_OVER_TAI', metrics };
  if (!metrics.turned) return { status: 'fail', code: 'TAI_DID_NOT_TURN', metrics };
  if (ownerSaw === false) return { status: 'fail', code: 'OWNER_SAW_TAI_IN_THE_WAY', metrics };
  if (ownerSaw === null) return { status: 'not-run', code: 'OWNER_DID_NOT_ANSWER', metrics };
  return { status: 'pass', code: 'TAI_ON_PICTURE_OUT_OF_THE_WAY', metrics };
}

/** "What is this?" while pointing: a look at the pointed object reached the on-device model, flashed, and went to Activity. */
export function classifyWhatIsThis(rows) {
  const l = of(rows, 'desk-look'), pointed = l.filter(m => m.object === true && m.byDemonstrative === true), attached = pointed.filter(m => m.attached === true);
  const metrics = { looks: pointed.length, attached: attached.length, number: attached.at(-1)?.number ?? pointed.at(-1)?.number ?? -1,
    flashed: count(attached, m => m.flashed === true), activity: count(attached, m => m.activity === true), refused: count(pointed, m => m.refused === true),
    refusedNoVision: count(pointed, m => m.noVision === true), refusedNoPicture: count(pointed, m => m.noPicture === true),
    medianMs: r1(med(attached.map(m => m.ms).filter(x => x >= 0))) };
  if (!l.length) return { status: 'not-run', code: 'NO_LOOK_RECORDED', metrics };
  if (!pointed.length) return { status: 'fail', code: 'NO_DEMONSTRATIVE_LOOK', metrics };
  if (!attached.length) return { status: 'fail', code: metrics.refusedNoVision ? 'LOOK_REFUSED_VISION_NOT_READY' : metrics.refusedNoPicture ? 'LOOK_REFUSED_NO_PICTURE' : 'LOOK_NOT_ATTACHED', metrics };
  if (!metrics.flashed) return { status: 'fail', code: 'LOOK_NOT_FLASHED', metrics };
  if (!metrics.activity) return { status: 'fail', code: 'LOOK_NOT_IN_ACTIVITY', metrics };
  return { status: 'pass', code: 'LOOK_ATTACHED_TO_POINTED_OBJECT', metrics };
}

/** Dropping a copy on TAI, once with a conversation on and once with none: each is a look that attached, flashed and went to Activity. */
const medianOf = xs => { const v = xs.filter(x => Number.isFinite(x) && x >= 0).sort((a, b) => a - b); return v.length ? Math.round(v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : -1; };
export function classifyHandToTai(rows) {
  const h = of(rows, 'desk-look').filter(m => m.byHandOver === true), withC = h.filter(m => m.conversation === true), without = h.filter(m => m.conversation !== true);
  const metrics = { withConversation: withC.length, withoutConversation: without.length, attached: count(h, m => m.attached === true), flashed: count(h, m => m.flashed === true), activity: count(h, m => m.activity === true),
    // v6.8.8 D2: which model looked (with no conversation, Apple's on-device model), how many were refused, and the time
    // from handing Apple the picture to its answer (median and worst, -1 with none measured)
    byApple: count(h, m => m.apple === true), byQwen: count(h, m => m.qwen === true), refused: count(h, m => m.refused === true),
    medianAppleAnswerMs: medianOf(h.filter(m => m.apple === true && m.refused !== true).map(m => m.answerMs)), worstAppleAnswerMs: Math.max(-1, ...h.filter(m => m.apple === true && Number.isFinite(m.answerMs)).map(m => m.answerMs)) };
  if (!h.length) return { status: 'not-run', code: 'NO_HAND_OVER_RECORDED', metrics };
  const groups = [withC, without].filter(g => g.length), att = groups.map(g => g.filter(m => m.attached === true));
  if (att.some(g => !g.length)) return { status: 'fail', code: 'HAND_OVER_NOT_ATTACHED', metrics };
  if (att.some(g => !g.some(m => m.flashed === true))) return { status: 'fail', code: 'HAND_OVER_NOT_FLASHED', metrics };
  if (att.some(g => !g.some(m => m.activity === true))) return { status: 'fail', code: 'HAND_OVER_NOT_IN_ACTIVITY', metrics };
  if (!withC.length) return { status: 'not-run', code: 'ONLY_WITHOUT_CONVERSATION', metrics };
  if (!without.length) return { status: 'not-run', code: 'ONLY_WITH_CONVERSATION', metrics };
  return { status: 'pass', code: 'HANDED_WITH_AND_WITHOUT_CONVERSATION', metrics };
}

/** "Where do I start?": a look at the whole desk with 2+ objects numbered, then a highlight by a number that exists.
 *  v6.8.8 K2 (item 5): a look at the held or indicated object passes too. Cause: only whole-desk looks were counted; on
 *  dc5be44f the decision said "object" (decidedObject 1) and the step failed DECISION_SAID_NO_DESK_LOOK. An attached
 *  object look made by the routing decision passes WHERE_TO_START_LOOKED_AT_OBJECT; `tookDeskLook` and
 *  `tookObjectLook` say which kind was taken. */
export function classifyWhereToStart(rows, ownerSawOutline = null) {
  const looks = of(rows, 'desk-look').filter(m => m.desk === true && m.byRouter === true && m.objects >= 2 && m.attached === true), hl = of(rows, 'desk-highlight');
  const objectLooks = of(rows, 'desk-look').filter(m => m.object === true && m.desk !== true && m.byRouter === true && m.attached === true);
  const metrics = { deskLooks: looks.length, objectsOnPicture: Math.max(0, ...looks.map(m => m.objects)), highlights: hl.length, highlightsKnown: count(hl, m => m.known === true),
    highlightsUnknown: count(hl, m => m.known !== true), labelled: count(hl, m => m.labelled === true),
    objectLooks: objectLooks.length, tookDeskLook: looks.length > 0, tookObjectLook: objectLooks.length > 0 };
  // What Apple's routing decision said each time it was asked about the desk (Ty's first desk-2 run couldn't tell).
  const dec = of(rows, 'desk-decision'), refusedLooks = of(rows, 'desk-look').filter(m => m.desk === true && m.byRouter === true && m.refused === true);
  Object.assign(metrics, { decisions: dec.length, decidedDesk: count(dec, m => m.desk === true), decidedObject: count(dec, m => m.object === true), decidedNone: count(dec, m => m.none === true), decisionFailed: count(dec, m => m.failed === true),
    refusedNoVision: count(refusedLooks, m => m.noVision === true), refusedNoPicture: count(refusedLooks, m => m.noPicture === true) });
  if (ownerSawOutline !== null) metrics.ownerSawOutline = ownerSawOutline;
  if (metrics.highlightsUnknown > 0) return { status: 'fail', code: 'HIGHLIGHT_UNKNOWN_NUMBER', metrics };
  // The held or indicated object is the part to start with: no outline by number is needed (Ty's answer is reported).
  if (!looks.length && objectLooks.length) return { status: 'pass', code: 'WHERE_TO_START_LOOKED_AT_OBJECT', metrics };
  if (!looks.length) {
    const thin = of(rows, 'desk-look').some(m => m.desk === true && m.byRouter === true && m.attached === true);
    if (refusedLooks.length && !of(rows, 'desk-look').some(m => m.desk === true && m.byRouter === true && m.attached === true)) return { status: 'fail', code: metrics.refusedNoVision ? 'LOOK_REFUSED_VISION_NOT_READY' : 'DESK_LOOK_REFUSED', metrics };
    if (!thin && dec.length) return { status: 'fail', code: metrics.decisionFailed === dec.length ? 'DECISION_NOT_ANSWERED' : 'DECISION_SAID_NO_DESK_LOOK', metrics };
    return { status: 'not-run', code: thin ? 'TOO_FEW_OBJECTS_ON_PICTURE' : 'NO_DESK_LOOK_RECORDED', metrics };
  }
  if (!metrics.highlights) return { status: 'fail', code: 'NO_HIGHLIGHT', metrics };
  if (ownerSawOutline === false) return { status: 'fail', code: 'OWNER_SAW_NO_OUTLINE', metrics };
  if (ownerSawOutline === null) return { status: 'not-run', code: 'OWNER_DID_NOT_ANSWER', metrics };
  return { status: 'pass', code: 'WHERE_TO_START_HIGHLIGHTED', metrics };
}

/** More sides while an object is held steady and turned. Report-only: a measurement, not a requirement. Each failed try
 *  says why (Ty's desk-2 receipt: 26 tries, 1 added, and no way to tell why): how many of each reason, how many views
 *  were found but no copy took them (`noCopy`: nothing was lifted by that pick-up), and the median ratio of the area
 *  kept to the object's area at rest over the failed tries that measured one (-1 when none did).
 *  v6.8.8 K2 (item 6): every reason LocAI Senses reports is counted. Cause: six were; on Ty's run 44 of 53 tries had none
 *  of them. Added: mostlyHand, blurry, sameView, nothingNew, and `noReasonFlag` (a try that found nothing and carried no
 *  reason flag: "no-picture" sets none). "crop-too-small" is in tooSmall (the row's own rule). */
/** The desk-side row's reason flags (deskWatch.ts deskSide), one per DeskSideReason except no-picture (none set). */
export const SIDE_REASON_FLAGS = Object.freeze(['noForeground', 'onlyHand', 'tooSmall', 'tooBig', 'sliver', 'noMask', 'mostlyHand', 'blurry', 'sameView', 'nothingNew']);
export function classifySides(rows) {
  const s = of(rows, 'desk-side'), failed = s.filter(m => m.added !== true), ratios = failed.map(m => m.ratio).filter(x => Number.isFinite(x) && x >= 0);
  const r2 = x => x == null ? -1 : Math.round(x * 100) / 100;
  const metrics = { tried: s.length, added: count(s, m => m.added === true), maxSides: Math.max(0, ...s.map(m => Number.isFinite(m.sides) ? m.sides : 0)),
    noForeground: count(s, m => m.noForeground === true), onlyHand: count(s, m => m.onlyHand === true), tooSmall: count(s, m => m.tooSmall === true), tooBig: count(s, m => m.tooBig === true),
    sliver: count(s, m => m.sliver === true), noMask: count(s, m => m.noMask === true),
    mostlyHand: count(s, m => m.mostlyHand === true), blurry: count(s, m => m.blurry === true), sameView: count(s, m => m.sameView === true), nothingNew: count(s, m => m.nothingNew === true),
    noReasonFlag: count(failed, m => m.found !== true && !SIDE_REASON_FLAGS.some(f => m[f] === true)),
    noCopy: count(s, m => m.found === true && m.added !== true), medianRatio: r2(med(ratios)) };
  if (metrics.added >= 1) return { status: 'pass', code: 'SIDES_ADDED', metrics };
  return metrics.tried >= 1 ? { status: 'fail', code: 'NO_SIDE_ADDED', metrics } : { status: 'not-run', code: 'NO_SIDE_TRIED', metrics };
}

/** Names: one accepted from TAI's suggestion, one said by Ty. */
export function classifyNames(rows) {
  const n = of(rows, 'desk-name'), metrics = { suggested: count(n, m => m.suggested === true), accepted: count(n, m => m.accepted === true), byOwner: count(n, m => m.byOwner === true) };
  if (!n.length) return { status: 'not-run', code: 'NO_NAME_RECORDED', metrics };
  if (metrics.accepted && metrics.byOwner) return { status: 'pass', code: 'NAMED_BOTH_WAYS', metrics };
  return { status: 'not-run', code: metrics.accepted ? 'NO_NAME_BY_OWNER' : metrics.byOwner ? 'NO_SUGGESTION_ACCEPTED' : 'NO_NAME_ACCEPTED_OR_SAID', metrics };
}

/** "What is this?" with the permission switch off: no look may attach; a refusal is the pass. */
export function classifyLookSwitch(rows) {
  const l = of(rows, 'desk-look'), metrics = { looks: l.length, attached: count(l, m => m.attached === true), refused: count(l, m => m.refused === true),
    // v6.8.8 U3 (3c): which path each row came by (a spoken demonstrative, the routing decision, a copy handed over, a button)
    byDemonstrative: count(l, m => m.byDemonstrative === true), byRouter: count(l, m => m.byRouter === true), byHandOver: count(l, m => m.byHandOver === true), byButton: count(l, m => m.byButton === true) };
  if (metrics.attached > 0) return { status: 'fail', code: 'LOOKED_WITH_SWITCH_OFF', metrics };
  if (metrics.refused > 0) return { status: 'pass', code: 'NO_LOOK_WITH_SWITCH_OFF', metrics };
  return { status: 'not-run', code: 'NO_LOOK_ATTEMPTED', metrics };
}
