// ── TaiDelivery.tsx (v6.8.8.2 Gate E1–E3) — what is open for Ty, at the orb ─────────────────────────────────────────────
// Redone after Ty's 11-25 design notes (the first slice collided with Mini TIA's quick buttons and sat over the composer):
// E1 · Mini TIA: the pill sits on the orb's rim at 3 o'clock (12 o'clock is the mic indicator; the quick buttons are below),
//   mirrored to 9 o'clock when the right side has no room. It lives in its own layer, outside the dock, so it never makes
//   the landing logic move her. It says what is open ("2 changes overnight", "1 idea", "1 job finished"); none, no pill.
// E2 · Mini TIA's conversation preview is one glass bubble beside her, on the open side, like an assistant's text display:
//   Ty's last line dimmed, her current line, and her current action line (what she is doing: a job, a lookup, the browser
//   task, a simulation), moved in from the separate floating text and card. At most three lines, ellipsized; it fades
//   about 8 s after the last line while she is not speaking. Clicking it opens the drawer: open items first (one-sentence
//   pitch, "Why" with its evidence count; Do it / Undo / Keep / Later / Dismiss), then this conversation's transcript,
//   and the browser task's live view when there is one. A click elsewhere, or Esc, closes it.
// E3 · On the big TIA Companion stage, no pill over the composer: a persistent clickable node inside the neural-network
//   visualisation (inside the ring, upper right), labelled with what is open ("2 ideas"). Clicking it opens the same
//   drawer as a popover on the right side of the stage, never over TIA or the composer; click the node again or Esc closes.
// v6.8.8.2 U1–U4 (Ty's notes on 31d8c065): U1 the Mini pill is drawn in front of the photon ring (above the dock's layer).
//   U2 the popover and the bubble use the design system's Surface and text tokens in both themes (no hard-coded dark card).
//   U3 the stage's node is one real neuron of the network (taiScene.ts), its pathways lit and signal sent along them when
//   what is open changes; the label sits on that neuron. U4 the bubble opens Mini TIA's conversation, which grows out of
//   her composer (MiniConversation, rendered inside it); the pill's popover holds only what is waiting. The two are
//   independent: closing one never closes the other.
// v6.8.8.6 Gate V (V2, Ty 12-02 and 12-05): ideas and changes on two neurons. Ideas keep the warm neuron; changes (the sleep
//   pass's changes and finished jobs) get their own, #ff4fa3 (bright pink; #7fe3ff until v6.8.8.6 2B), placed at random once per page load and never near the
//   first (taiScene.ts). Each has its own label, count and pulse, and clicking one opens the drawer on its list. Mini TIA
//   draws the same two neurons in her orb (Ty chose A, docs/reference/tia-design/mini-nodes.dc.html): no label until
//   hover, focus or click, a 32 px hit area that follows the neuron, dimmed when it is behind the orb. E1's pill is gone.
// v6.8.8.11 s2 (Gate A; Ty 12-22, locked): her background work sits on the same network: while the sleep pass, a check-up or her
//   note for next time runs, the big stage has a lit neuron for it with its words ("Dreaming", "Check-up running", "Handover
//   note"); clicking it opens a small popover with where the work is, how long it has run and what he can do about it. The
//   host hands them in (`work`). They are not "waiting" (she never says so) and Mini TIA says hers in her status line. No pill
//   covers another, the composer or a countdown: the labels give way (spreadLabels), the neurons stay where they are.
// v6.8.8.11 s5 (Gate A; Ty 12-22): her thinking has one home on the stage, its own neuron: dark until the newest reply really
//   carries thinking (turn/thoughtNow.ts), then "Thinking…" while it arrives and "Thought" once she answers; clicking opens it
//   (TaiThought.tsx). Close closes that card only: the neuron stays, to be opened again, until her next reply (v6.8.8.13 s3). On Mini
//   TIA her status word says it.
// v6.8.8.13 Gate Z.0.1 (Ty, 12-25): what he and TIA said while LocAI was closed lights a lime neuron, "2 while LocAI was closed", on the stage
//   and on Mini TIA's orb. Clicking it opens the turns (TaiAwayTurns.tsx). Close keeps it lit; Got it puts it out. It stood in the
//   transcript before.
// Nothing here starts work on its own: Do it runs actOnProposal() (recorded in TIA Activity), Undo runs the sleep pass's
// undo, Later snoozes until the next conversation, Dismiss runs dismissFinding() (it is not proposed again).
import { TaiCountdowns } from './tai/TaiCountdowns';   // v6.8.8.7 s4 (C2)
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { HEAD_STRIP, TAI_HARD, TAI_MINE, shownIn } from './tai/useTaiDock';
import { createPortal } from 'react-dom';
import { Button, ButtonRow, Surface } from './ui';
import { horizonRingGeometry, subscribeHorizon, horizonStill } from './tai/horizon/horizonBus';
import { TAI_BASE_COLOR } from './tai/taiModel';
import { findingsNow, findingsRevision, loadAnalyst, reopenSnoozed, snoozeFinding, subscribeFindings } from '../utils/tai/analyst/store';
import { openProposals, type Finding, type FindingAction } from '../utils/tai/analyst/finding';
import { actOnProposal, liveActionHost } from '../utils/tai/analyst/actions';
import { sleepChanges, sleepSeen, sleepUndo, subscribeSleepChanges, type SleepChange } from '../utils/tai/sleep/client';
import { taiJobs, unseenJobs } from '../utils/tai/jobs/client';
import { STATE_WORD } from './BrowserLiveView';
import { transcriptLines, type TaiSessionV1 } from '../utils/tai/sessionProtocol';
import { openNodeAt, setNodeBusy, setNodeLevel, setOpenNode, NODE_KINDS, WORK_NODE_KINDS, type NodeKind, type OpenNodeKind, type WorkNodeKind } from './tai/deliveryBus';
import { countdownPlace } from './tai/TaiCountdowns';
import { ThoughtInspector, thoughtLabel } from './TaiThought';   // v6.8.8.11 s5 (Gate A)
import { TaiAwayTurns, awayLabel } from './TaiAwayTurns';   // v6.8.8.13 Gate Z.0.1
import { desktopLink, dismissAway, subscribeDesktopLink } from '../utils/tai/link/desktopLink';
import type { ThoughtNow } from '../utils/tai/turn/thoughtNow';
import { BACKGROUND_LABEL } from './tai/backgroundLook';
import { setWaitingLabel, registerWaitingOpener } from '../utils/tai/delivery/waiting';
import { BUCKET_WORD } from '../utils/tai/standing/todayTruth';

export const RIBBON_FADE_MS = 8000;
/** v6.9 S1 (Gate B): the two neurons are lights, not a list of what he must do. Each says which part of Today it is, by the name it has there (todayTruth.ts). */
export const NODE_ON_TODAY: Readonly<Record<OpenNodeKind, string>> = { ideas: `“${BUCKET_WORD.ideas}” on Today. Nothing here is waiting for a decision.`, changes: `“${BUCKET_WORD.away}” on Today. Nothing here is waiting for a decision.` };
/** The room kept from the screen's edge. */
export const EDGE = 8;
/** E2: the drawer's width and its gap from the orb (or from the pill on the same side). v6.8.8.4 Gate B (5): the transcript
 *  preview is no longer placed here (it is the top of Mini TIA's composer stack, TaiMiniConversation MiniPreview). */
export const DRAWER_W = 340, DRAWER_GAP = 10;
/** The drawer's tallest (78-ui-blocks.css .tai-drawer > .ui-surface max-height). */
export const DRAWER_H = 400;
/** E3: where a node sits inside the ring when the network has not drawn it (no WebGL, or before its first frame): a share
 *  of the ring's radius and an angle (ideas upper right, changes lower left). */
export const NODE_AT: Readonly<Record<NodeKind, { r: number; deg: number }>> = { ideas: { r: 0.58, deg: -38 }, changes: { r: 0.58, deg: 142 }, dreaming: { r: 0.62, deg: -142 }, 'checkup-running': { r: 0.62, deg: 38 }, 'handover-note': { r: 0.5, deg: 90 }, thought: { r: 0.62, deg: 0 }, away: { r: 0.62, deg: 180 } };
/** What waits for him, so Mini TIA's orb has it too (her work and her thinking are said in her status words there). */
export type MiniNodeKind = OpenNodeKind | 'away';
/** V2: the same for Mini TIA's orb: on its rim at 2 and 4 o'clock (the mock-up's B), and 9 for what he missed, only while her network draws nothing. */
export const MINI_NODE_AT: Readonly<Record<MiniNodeKind, { r: number; deg: number }>> = { ideas: { r: 0.5, deg: -30 }, changes: { r: 0.5, deg: 30 }, away: { r: 0.5, deg: 180 } };
const SLEEP_POLL_MS = 60_000;
/** TIA appearing reads nothing from the launcher (v6.8.5.3 round 2): the first read of the sleep pass's changes waits as
 *  long as the standing layer's first read (standing/live.ts STANDING_START_DELAY_MS). */
export const FIRST_READ_DELAY_MS = 30_000;
const ring = `rgb(${TAI_BASE_COLOR.map(c => Math.round(c * 255)).join(' ')})`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What is waiting, in words: the whole line (said when Ty asks), or one node's. Pure. `overnight`: every change was made
 *  between 01:00 and 06:00. */
export function pillLabel({ changes, ideas, jobs, overnight }: { changes: number; ideas: number; jobs: number; overnight: boolean }, only?: OpenNodeKind): string | null {
  const parts = [
    only !== 'ideas' && changes ? `${plural(changes, 'change', 'changes')} ${overnight ? 'overnight' : 'while you were away'}` : null,
    only !== 'changes' && ideas ? plural(ideas, 'idea', 'ideas') : null,
    only !== 'ideas' && jobs ? `${plural(jobs, 'job', 'jobs')} finished` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}
const isOvernight = (at: number) => { const h = new Date(at).getHours(); return h >= 1 && h < 6; };
/** Mini TIA's ribbon: Ty's last line and her last line, in order. Pure. */
export function ribbonLines(s: TaiSessionV1): { you: string | null; tia: string | null } {
  if (!Array.isArray(s?.turns)) return { you: null, tia: null };
  const lines = transcriptLines(s).filter(l => (l.text ?? '').trim());
  const lastTia = [...lines].reverse().find(l => l.who === 'TAI') ?? null, lastYou = [...lines].reverse().find(l => l.who === 'You') ?? null;
  return { you: lastYou?.text ?? null, tia: lastTia?.text ?? null };
}
/** The sleep pass's change as one sentence and its Why. Pure. */
export function changePitch(c: SleepChange): { pitch: string; why: string } {
  // v6.8.8.3 Gate E6: a working habit she learned from Ty's steering, with its dream-test result; and one the watch undid.
  if (c.kind === 'working-habit') {
    const e = c.evidence as { conversations?: number; pairs?: number; withWins?: number; seat?: string } | undefined;
    const what = `“${(c.habit?.text ?? c.text ?? '').slice(0, 140)}”`;
    if (c.undoneBy === 'watchdog') return { pitch: `TIA dropped a working habit she had picked up: ${what}.`, why: c.undoneWhy ?? 'It made things worse.' };
    /* v6.8.8.8 s8 (M6): a habit learned by comparing her private cloud's answers with the paid model's: what changed, where it
       came from, how many turns, and that only her private cloud uses it. */
    const ref = c.evidence as { source?: string; model?: string; turnIds?: unknown[]; askedFor?: number } | undefined;
    if (ref?.source === 'reference') {
      const n = Array.isArray(ref.turnIds) ? ref.turnIds.length : e?.pairs ?? 0, model = ref.model ?? 'the paid model';
      return { pitch: `TIA's private cloud picked up a working habit by comparing its answers with ${model}'s: ${what}.`,
        why: `It came from comparing her private cloud's answers with ${model}'s on ${n} of your turn${n === 1 ? '' : 's'}${ref.askedFor ? ` (${ref.askedFor} from a lesson you started)` : ''}, in ${e?.conversations ?? 0} conversations. Tried on those turns, her answer with it was nearer ${model}'s ${e?.withWins ?? 0} of ${e?.pairs ?? 0} times, and never further. Only her private cloud uses it; the paid model is never sent it. Undo takes it out.` };
    }
    return { pitch: `TIA picked up a working habit: ${what}.`, why: `${c.reason} Tried on the turns it came from: the answer with it was the better one ${e?.withWins ?? 0} of ${e?.pairs ?? 0} times. It applies to ${e?.seat === 'apple' ? 'her quick answers' : 'her deep answers'}; it changes how she works, never who she is. Undo takes it out.` };
  }
  // v6.8.8.3 Gate F: a playbook change from practice on the made-up parking site (its replay is in the reason); one the watch undid.
  if (c.kind === 'playbook') {
    const what = c.text ? `${c.text.slice(0, 120)}` : 'one step of her parking playbook';
    if (c.undoneBy === 'watchdog') return { pitch: `TIA undid a practice change: ${what}.`, why: c.undoneWhy ?? 'Practice went worse with it.' };
    return { pitch: `TIA practised on the made-up parking site and changed her playbook: ${what}.`, why: c.reason ?? 'From practice, replayed before it was kept.' };
  }
  // v6.8.8.2 D5–D7: what the sleep pass learned about routing, with the replay's score; and a change the watchdog undid.
  if (c.kind === 'routing-pin' || c.kind === 'decision-lesson') {
    const field = c.lesson ? Object.entries(c.lesson.fields).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${String(v)}`).join(', ') : '';
    const what = c.kind === 'routing-pin' ? `${c.intent ?? 'these'} questions go to her deep brain` : `“${(c.lesson?.text ?? '').slice(0, 80)}” is read as ${field}`;
    if (c.undoneBy === 'watchdog') return { pitch: `TIA undid a change she made: ${what}.`, why: c.undoneWhy ?? 'It made things worse.' };
    // v6.8.8.2 Gate S (S2b): a pin shows its evidence (light-lane against deep-seat friction over the window), never a replay score.
    const rates = (c.evidence as { rates?: { light: { turns: number; rate: number }; deep: { turns: number; rate: number }; windowDays?: number } | null } | undefined)?.rates;
    const pct = (x: number) => `${Math.round(x * 100)}%`;
    const r = c.replay as Partial<NonNullable<typeof c.replay>> | null | undefined, score = c.kind === 'routing-pin' ? (rates ? ` Evidence: ${pct(rates.light.rate)} of ${rates.light.turns} quick-lane turns went wrong, against ${pct(rates.deep.rate)} of ${rates.deep.turns} in the deep seat, over ${rates.windowDays ?? 7} days.` : '')
      : r?.sources && r.set ? ` Replayed: ${r.sources.after} of ${r.sources.n} of the turns it came from now right (was ${r.sources.before}); the routing check-up lost ${Array.isArray(r.set.lost) ? r.set.lost.length : 0} of ${r.set.n}.` : '';   // v6.8.8.6 2B: only a lesson's replay has this shape
    const evidence = Array.isArray((c.evidence as { turnIds?: unknown[] } | undefined)?.turnIds) ? (c.evidence as { turnIds: unknown[] }).turnIds.length : 0;
    return { pitch: `TIA learned from your turns: ${what}.`, why: `${c.reason}${evidence ? ` (${plural(evidence, 'turn', 'turns')})` : ''}.${score}` };
  }
  const what = c.text ? `“${c.text.length > 90 ? `${c.text.slice(0, 87)}…` : c.text}”` : 'a memory';
  // v6.8.8.2 Gate S (S3): a merged memory's new sentence, the note's rewrite, and which brain wrote and which checked it.
  const pitch = c.kind === 'memory-demote' ? `TIA will let ${what} fade unless it comes up again.` : c.kind === 'memory-rewrite' ? `TIA merged ${what} with a memory that said the same, into one sentence.`
    : c.kind === 'note-rewrite' ? 'TIA rewrote the about-you part of her handover note from her tidied memories.' : `TIA tidied away ${what}.`;
  const by = c.brains?.proposed === 'pcc' ? ` Written by Apple's private cloud, checked ${c.brains.judged === 'afm' ? 'by Apple on this Mac' : 'against her memories'}.` : '';
  const evidence = Array.isArray((c.evidence as { turnIds?: unknown[] } | undefined)?.turnIds) ? ((c.evidence as { turnIds: unknown[] }).turnIds.length) : c.keptId ? 1 : 0;
  return { pitch, why: `${c.reason}${evidence ? ` (${plural(evidence, 'piece', 'pieces')} of evidence)` : ''}${by}` };
}
const DO_IT: FindingAction[] = ['open-in-work-queue', 'make-draft-job', 'file-as-ticket'];

function useSleepChanges(firstReadMs: number): SleepChange[] {
  const [changes, setChanges] = useState<SleepChange[]>([]);
  const read = useCallback(() => { void sleepChanges({ unseen: true }).then(c => setChanges(Array.isArray(c) ? c : []), () => setChanges([])); }, []);
  useEffect(() => { let i: ReturnType<typeof setInterval> | undefined; const t = setTimeout(() => { read(); i = setInterval(read, SLEEP_POLL_MS); }, firstReadMs); return () => { clearTimeout(t); if (i) clearInterval(i); }; }, [read, firstReadMs]);
  useEffect(() => subscribeSleepChanges(read), [read]);   // v6.9 S1 (Gate B): kept or undone, here or on Today, or from his phone
  return changes;
}

export interface Box { left: number; top: number; right: number; bottom: number; width: number; height: number }
/** E2: Mini TIA's drawer, beside her orb on the side with more room. Pure.
 *  v6.8.8.6 session 2 (Gate H, 12-05): it takes the open side, the side with more room that no hard obstacle blocks, and
 *  flips to the other side when that one has no room for it. (She holds her spot while it is open: useTaiDock.) */
export function miniDrawer(orb: Box, o: { drawerW?: number; drawerH?: number; vw: number; hard?: ReadonlyArray<Pick<Box, 'left' | 'top' | 'right' | 'bottom'>> }): { x: number; y: number; side: 'right' | 'left' } {
  const bw = o.drawerW ?? DRAWER_W, bh = o.drawerH ?? DRAWER_H, y = Math.max(EDGE, orb.top + orb.height * 0.12);
  const xFor = (s: 'right' | 'left') => (s === 'right' ? orb.right + DRAWER_GAP : orb.left - DRAWER_GAP - bw);
  const fits = (s: 'right' | 'left') => xFor(s) >= EDGE && xFor(s) + bw <= o.vw - EDGE;
  const clear = (s: 'right' | 'left') => { const x = xFor(s); return !(o.hard ?? []).some(r => x < r.right && x + bw > r.left && y < r.bottom && y + bh > r.top); };
  const roomy: 'right' | 'left' = o.vw - orb.right >= orb.left ? 'right' : 'left', order = [roomy, roomy === 'right' ? 'left' : 'right'] as const;
  const side = order.find(s => fits(s) && clear(s)) ?? order.find(fits) ?? roomy;
  const x = side === 'right' ? Math.min(xFor('right'), o.vw - EDGE - bw) : Math.max(EDGE, xFor('left'));
  return { x, y, side };
}
/** E3: a node's place inside the ring when the network has not drawn it. Pure. */
export function stageNode(ring: { cx: number; cy: number; rh: number }, kind: NodeKind = 'ideas'): { x: number; y: number } {
  const at = NODE_AT[kind], a = at.deg * Math.PI / 180;
  return { x: ring.cx + ring.rh * at.r * Math.cos(a), y: ring.cy + ring.rh * at.r * Math.sin(a) };
}
/** V2: a node's place on Mini TIA's orb when her network has not drawn it. Pure. */
export function miniNode(orb: Box, kind: MiniNodeKind): { x: number; y: number } {
  const at = MINI_NODE_AT[kind], a = at.deg * Math.PI / 180, cx = orb.left + orb.width / 2, cy = orb.top + orb.height / 2, rh = Math.min(orb.width, orb.height);
  return { x: cx + rh * at.r * Math.cos(a), y: cy + rh * at.r * Math.sin(a) };
}
/** E3: the popover on the right side of the stage, clear of the ring (TIA) and above the composer. Pure. */
export function stagePopover(ring: { cx: number; cy: number; rh: number }, o: { w: number; vw: number; vh: number; composerTop?: number | null; /** the stage's top: what opens beside her never covers the page's header row (v6.9 s7) */ stageTop?: number | null }): { x: number; y: number; maxH: number } {
  const x = Math.min(Math.max(ring.cx + ring.rh + 24, EDGE), Math.max(EDGE, o.vw - o.w - 16));
  const floor = (o.composerTop ?? o.vh) - 12, y = Math.max(16, o.stageTop ?? 16, Math.min(ring.cy - ring.rh, floor - 200));
  return { x, y, maxH: Math.max(160, floor - y) };
}
/** E2: her current action line: a simulation, a job or lookup she is doing, or the browser task's state. Pure. */
export function actionLine(o: { hands?: string | null; doing?: string | null; execution?: { state: keyof typeof STATE_WORD; step?: number; environment?: string } | null }): string | null {
  if (o.hands) return o.hands;
  if (o.doing) return o.doing;
  const e = o.execution;
  return e && e.environment === 'browser' ? `${STATE_WORD[e.state] ?? e.state}${e.step ? ` · step ${e.step}` : ''}` : null;
}

/** v6.8.8.11 s2 (Gate A): one kind of background work as the host hands it in: its words, where it is, and what he can do. */
export interface WorkNode { kind: WorkNodeKind; label: string; line: string; since: number; /** the start is when LocAI first saw it, not its own word */ sinceSeen?: boolean; level?: number; actions: ReadonlyArray<{ id: string; label: string; run: () => string | void | Promise<string | void> }> }
/** How long it has run: "0:42", "12:05", "1:02:09". Pure. */
export function ranFor(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000)), two = (n: number) => String(n).padStart(2, '0'), h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}
export interface LabelBox { x: number; y: number; w: number; h: number }
/** Where each label goes so none covers another: how far each moves up or down from its own neuron (0: not at all). They give
 *  way in order: the first keeps its place; `taken` (the countdowns) never moves. Below `floor` (the composer's top) nothing is
 *  placed. `was` (v6.8.8.11 s5): how far each was moved last time; a label keeps the side it is on until the other is nearer
 *  by LABEL_FLIP_PX, so two neurons passing each other never throw one up and down. Pure. */
export const LABEL_FLIP_PX = 14;
export function spreadLabels(labels: readonly LabelBox[], o: { floor?: number; taken?: readonly LabelBox[]; gap?: number; was?: readonly number[] } = {}): number[] {
  const gap = o.gap ?? 4, floor = o.floor ?? Infinity, placed: LabelBox[] = [...(o.taken ?? [])];
  const hits = (b: LabelBox, y: number) => placed.find(p => b.x < p.x + p.w + gap && b.x + b.w + gap > p.x && y < p.y + p.h + gap && y + b.h + gap > p.y);
  return labels.map((b, n) => {
    const start = Math.min(b.y, floor - b.h), was = o.was?.[n] ?? 0, stay = was > 0.5 ? LABEL_FLIP_PX : was < -0.5 ? -LABEL_FLIP_PX : 0;
    const go = (dir: 1 | -1): number | null => { let y = start; for (let i = 0; i <= placed.length; i++) { const p = hits(b, y); if (!p) return y + b.h > floor ? null : y; y = dir > 0 ? p.y + p.h + gap : p.y - b.h - gap; } return null; };
    const down = go(1), up = go(-1), y = down === null ? up ?? start : up === null || down - start <= start - up + stay ? down : up;
    placed.push({ ...b, y });
    return y - b.y;
  });
}
/** v6.8.8.11 s5 (Gate 0.1): a label's move as it is shown. It follows its target exactly while the target only drifts with the
 *  network (easing that made the label trail and sway), and when the target jumps (another label came or went) what is left
 *  of the jump dies away in about a third of a second. Pure. */
export interface LabelMove { target: number; rest: number }
export function settleLabel(was: LabelMove | undefined, target: number, dtMs: number, still = false): LabelMove {
  if (!was || still) return { target, rest: 0 };
  const jump = was.target - target, kept = was.rest * Math.exp(-Math.max(0, dtMs) / 70), rest = kept + (Math.abs(jump) > 4 ? jump : 0);
  return { target, rest: Math.abs(rest) < 0.3 ? 0 : rest };
}
/** Whether a neuron counts as in front, with a little give so one on her limb does not flicker. Pure. */
export const inFront = (front: number, was: boolean): boolean => front >= (was ? 0.41 : 0.47);
/** What a kind of background work is doing, in its popover. The clock ticks only while it is open. */
function WorkItem({ w, busy, onAct }: { w: WorkNode; busy: boolean; onAct: (id: string, run: WorkNode['actions'][number]['run']) => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  return <article className="tai-drawer-item" data-tai-drawer-work={w.kind}>
    <p className="tai-drawer-pitch">{w.label}</p>
    <p className="ui-note" data-tai-work-line>{w.line}</p>
    <p className="ui-note"><span role="timer" aria-live="off" data-tai-work-elapsed>{w.sinceSeen ? `Running for at least ${ranFor(now - w.since)}` : `Running for ${ranFor(now - w.since)}`}</span></p>
    <ButtonRow>{w.actions.map((a, i) => <Button key={a.id} size="sm" variant={i === 0 ? 'secondary' : 'quiet'} disabled={busy} data-tai-work-action={a.id} onClick={() => onAct(a.id, a.run)}>{a.label}</Button>)}</ButtonRow>
  </article>;
}
type Anchor = { mini: true; orb: Box } | { mini: false; ring: { cx: number; cy: number; rh: number } };
/** Where she is: Mini TIA's orb when it is docked, else the full stage's ring. */
function orbAnchor(): Anchor | null {
  const orb = document.querySelector<HTMLElement>('[data-tai-dock] .tai-dock-orb, [data-tai-dock] .tai-summon');
  const r = orb?.getBoundingClientRect();
  if (r && r.width > 0) return { mini: true, orb: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height } };
  const g = horizonRingGeometry();
  return g ? { mini: false, ring: g } : null;
}
const anchorKey = (a: Anchor | null) => !a ? '' : a.mini ? `m${Math.round(a.orb.left)},${Math.round(a.orb.top)},${Math.round(a.orb.width)}` : `r${Math.round(a.ring.cx)},${Math.round(a.ring.cy)},${Math.round(a.ring.rh)}`;

/** Her composer on the stage. (It was looked for under names nothing in the page has, so what opens beside her ran down over it and its Send: found by a review.) */
const STAGE_COMPOSER = '.tai-panel[data-taui] .taui-composer';
const NO_WORK: readonly WorkNode[] = [];
export function TaiDelivery({ session, firstReadMs = FIRST_READ_DELAY_MS, termsCard = null, work = NO_WORK, thought = null }: { session: TaiSessionV1; /** v6.8.8.11 s5 (Gate A): the newest reply's thinking, or null (the host reads it) */ thought?: ThoughtNow | null; /** v6.8.8.11 s2 (Gate A): her background work now (the host reads it) */ work?: readonly WorkNode[]; /** tests only */ firstReadMs?: number;
  /** v6.8.8.6 session 6 (H9): the exact-terms card(s) the host chose (useTermsShown). On the stage they open as a popover where
   *  her ideas and changes open, by themselves, and stay until Ty answers; the ideas popover gives way meanwhile. In Mini
   *  the host shows them where he is talking (as the review card), so nothing is drawn here. */ termsCard?: ReactNode | null;
  /** E2: a running simulation's line ("Simulation · acting"), from the host. */ hands?: string | null; /** U4: the browser task's live view is in Mini TIA's conversation (MiniConversation) now; kept for callers */ liveView?: ReactNode }) {
  useSyncExternalStore(subscribeFindings, findingsRevision, findingsRevision);
  const still = useSyncExternalStore(subscribeHorizon, horizonStill, horizonStill);   // v6.8.8.7 s5 (U4): Calm motion or reduced motion, for the countdown's rim
  const changes = useSleepChanges(firstReadMs);
  const [jobs, setJobs] = useState(() => unseenJobs(taiJobs));
  useEffect(() => taiJobs.subscribe(() => { setJobs(unseenJobs(taiJobs)); }), []);
  useEffect(() => { void loadAnalyst(); }, []);
  // "Later" comes back at the next conversation.
  const sessionId = session.sessionId;
  useEffect(() => { if (sessionId) void reopenSnoozed(Date.now()); }, [sessionId]);
  const ideas = openProposals(findingsNow()).filter(p => Array.isArray(p.evidence));
  const counts = { changes: changes.length, ideas: ideas.length, jobs, overnight: changes.length > 0 && changes.every(c => isOvernight(c.at)) };
  const label = pillLabel(counts);
  const nodeLabel: Record<OpenNodeKind, string | null> = { ideas: pillLabel(counts, 'ideas'), changes: pillLabel(counts, 'changes') };
  // U3, V2: each neuron follows its own items; a change of its items sends signal along its pathways.
  const ideasKey = ideas.map(p => p.id).join('|'), changesKey = [...changes.map(c => c.id), `jobs:${jobs}`].join('|');
  useEffect(() => { setOpenNode('ideas', ideas.length, ideasKey); }, [ideas.length, ideasKey]);
  useEffect(() => { setOpenNode('changes', changes.length + jobs, changesKey); }, [changes.length, jobs, changesKey]);
  // Gate Z.0.1: what was said while LocAI was closed, until he has seen it (both lists keep their identity until they change).
  const away = useSyncExternalStore(subscribeDesktopLink, () => desktopLink().away, () => desktopLink().away), awayNotices = useSyncExternalStore(subscribeDesktopLink, () => desktopLink().awayNotices, () => desktopLink().awayNotices);
  const awayWords = awayLabel(away.length, awayNotices.length), awayKey = [...away, ...awayNotices].map(x => x.id).join('|');
  useEffect(() => { setWaitingLabel(label); }, [label]);   // E2: what she says when Ty asks what is waiting

  // Which list the drawer shows: one node's, or everything (when Ty asks what is waiting).
  const [open, setOpen] = useState<NodeKind | 'all' | null>(null), [busy, setBusy] = useState<string | null>(null), [said, setSaid] = useState('');
  // E2: the typed decision's "waiting" opens this popover (only when something is open and it can be drawn).
  const labelRef = useRef<string | null>(null); labelRef.current = label;
  useEffect(() => registerWaitingOpener(() => { if (!labelRef.current) return false; setSaid(''); setOpen('all'); return true; }), []);
  const nodeEls = useRef<Partial<Record<NodeKind, HTMLButtonElement | null>>>({}), card = useRef<HTMLDivElement | null>(null);
  const opener = useRef<NodeKind | null>(null);
  const labelSize = useRef<Partial<Record<NodeKind, { w: number; h: number }>>>({}), stageEdges = useRef<{ floor?: number; timers: { w: number; h: number } | null }>({ timers: null });
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  // Placed each frame (the orb moves and morphs, the network turns); state only when the anchor changes by a pixel.
  const moves = useRef<Partial<Record<NodeKind, LabelMove>>>({});
  useEffect(() => {
    let raf = 0, last = '', lastAt = performance.now();
    const place = () => {
      const now = performance.now(), dt = now - lastAt; lastAt = now;
      const a = orbAnchor(); const k = anchorKey(a); if (k !== last) { last = k; setAnchor(a); }
      // U3, V2: each node sits on its neuron wherever the network has turned it (set directly: no render per frame).
      const labels: Array<{ kind: NodeKind; el: HTMLElement; box: LabelBox }> = [];
      for (const kind of NODE_KINDS) {
        const el = nodeEls.current[kind]; if (!el || !a) continue;
        // Calm or reduced motion: the network is drawn about twice a second, so its last place holds a little longer.
        const at = openNodeAt(kind, horizonStill() ? 1500 : 500) ?? { ...(a.mini ? (kind === 'ideas' || kind === 'changes' || kind === 'away' ? miniNode(a.orb, kind) : { x: a.orb.left, y: a.orb.top }) : stageNode(a.ring, kind)), front: 1 };
        el.style.left = `${at.x}px`; el.style.top = `${at.y}px`; el.dataset.front = inFront(at.front, el.dataset.front !== 'false') ? 'true' : 'false';
        const size = labelSize.current[kind];
        if (!a.mini && size) labels.push({ kind, el, box: { x: at.x + 18, y: at.y - size.h / 2, w: size.w, h: size.h } });
      }
      // v6.8.8.11 s2 (Gate A): on the stage the labels keep clear of each other, the countdowns and the composer.
      if (!a || a.mini || !labels.length) moves.current = {};
      else {
        const c = countdownPlace(a), timers = stageEdges.current.timers;
        const next: Partial<Record<NodeKind, LabelMove>> = {};
        spreadLabels(labels.map(l => l.box), { floor: stageEdges.current.floor, was: labels.map(l => moves.current[l.kind]?.target ?? 0), taken: timers ? [{ x: c.pillX - timers.w / 2, y: c.pillY, w: timers.w, h: timers.h }] : [] })
          .forEach((to, i) => { const { el, kind } = labels[i]!, m = next[kind] = settleLabel(moves.current[kind], to, dt, horizonStill()), dy = m.target + m.rest;
            // Never rounded: against a neuron that moves by parts of a pixel, a rounded move shook the label by one.
            const v = Math.abs(dy) >= 0.05 ? `${dy.toFixed(2)}px` : ''; if (el.style.getPropertyValue('--tai-label-dy') !== v) { if (v) el.style.setProperty('--tai-label-dy', v); else el.style.removeProperty('--tai-label-dy'); } });
        moves.current = next;
      }
      raf = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(raf);
  }, []);
  /* The labels' own sizes, the composer's top and the countdowns' box: read when what is shown changes and twice a second, never
     in the frame that moves the nodes (a read there would lay the page out on every frame). */
  const shownKinds = [nodeLabel.ideas ?? '', nodeLabel.changes ?? '', awayWords ?? '', ...work.map(w => w.kind), thought ? thoughtLabel(thought) : ''].join('|');
  useEffect(() => {
    const read = () => {
      for (const kind of NODE_KINDS) { const el = nodeEls.current[kind]?.querySelector<HTMLElement>('.tai-open-node-label'); if (el) labelSize.current[kind] = { w: el.offsetWidth, h: el.offsetHeight }; else delete labelSize.current[kind]; }
      const box = document.querySelector<HTMLElement>(STAGE_COMPOSER)?.getBoundingClientRect(), t = document.querySelector<HTMLElement>('[data-tai-countdowns="stage"]');
      stageEdges.current = { floor: box && box.height > 0 ? box.top - 8 : undefined, timers: t ? { w: t.offsetWidth, h: t.offsetHeight } : null };
    };
    /* v6.8.8.12 s2A (0.5). Cause of the frame dropped when "Thought" first lit: this ran in the commit that had just added the
       pill, so reading its size laid the whole page out there and then, in the middle of the frame that also draws her. The
       browser reports sizes after its own layout (ResizeObserver), where a read costs nothing; the first report comes in the
       pill's first frame, before it is painted. Without one, the read waits for the next frame. */
    const shown = !!shownKinds.replace(/\|/g, '');
    let raf = 0;
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    if (sizes && shown) for (const kind of NODE_KINDS) { const el = nodeEls.current[kind]?.querySelector<HTMLElement>('.tai-open-node-label'); if (el) sizes.observe(el); }
    else raf = requestAnimationFrame(read);
    const t = shown ? setInterval(read, 500) : undefined;
    return () => { sizes?.disconnect(); cancelAnimationFrame(raf); clearInterval(t); };
  }, [shownKinds, anchor?.mini]);
  // v6.8.8.11 s2 (Gate A): each kind of background work lights its neuron while it runs; how far it is only makes it grow. Its
  // popover closes when the work ends (Escape's focus goes back to nothing that is gone).
  const running = work.map(w => w.kind).join('|');
  useEffect(() => { for (const k of WORK_NODE_KINDS) { const w = work.find(x => x.kind === k); setOpenNode(k, w ? 1 : 0, w ? k : ''); setNodeLevel(k, w?.level); } }, [work]);
  // What an action answered stays to be read ("Paused…" ends the very work it is about) until he closes it.
  useEffect(() => { setOpen(o => (o && (WORK_NODE_KINDS as readonly string[]).includes(o) && !running.split('|').includes(o) && !said && busy !== o ? null : o)); }, [running, said, busy]);
  useEffect(() => () => { for (const k of WORK_NODE_KINDS) { setOpenNode(k, 0, ''); setNodeLevel(k, undefined); } }, []);
  // v6.8.8.11 s5 (Gate A): her thinking lights its neuron only while there is some, and its light runs only while it arrives.
  const thoughtId = thought?.turnId ?? '', thinking = !!thought?.active;
  useEffect(() => { setOpenNode('thought', thoughtId ? 1 : 0, thoughtId); setNodeBusy('thought', thinking); if (!thoughtId) setOpen(o => (o === 'thought' ? null : o)); }, [thoughtId, thinking]);
  useEffect(() => () => { setNodeBusy('thought', false); setOpenNode('thought', 0, ''); }, []);
  // Gate Z.0.1: the neuron stays lit while there is something he has not said he has seen; its card closes with the last of it.
  useEffect(() => { setOpenNode('away', away.length + awayNotices.length, awayKey); if (!awayKey) setOpen(o => (o === 'away' ? null : o)); }, [away.length, awayNotices.length, awayKey]);
  useEffect(() => () => setOpenNode('away', 0, ''), []);
  useEffect(() => {
    if (!open) return;
    // U4: a click in Mini TIA's composer or its conversation never closes the popover (they are independent). A click on a
    // node is the node's own (it switches the list or closes it).
    const away = (e: PointerEvent) => { const t = e.target as Element; if (!card.current?.contains(t) && !t?.closest?.('[data-tai-open-node]') && !t?.closest?.('[data-tai-whisper]')) { setSaid(''); setOpen(null); } };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSaid(''); setOpen(null); (opener.current ? nodeEls.current[opener.current] : null)?.focus?.(); } };
    document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc); };
  }, [open]);
  // Gate H (12-05): the hard obstacles where the drawer opens, read once when it opens (she holds still while it is open).
  const hardAtOpen = useMemo(() => (open && typeof document !== 'undefined'
    ? [...document.querySelectorAll(TAI_HARD)].filter(el => !el.closest(TAI_MINE) && !el.closest('.tai-dock')).flatMap(el => (el.matches(HEAD_STRIP) ? shownIn(el) : [el.getBoundingClientRect()])).filter(r => r.right > r.left && r.bottom > r.top)   // v6.8.8.13 s5 (C4): a page's head by what it shows
    : []), [open]);
  const toggle = (kind: NodeKind) => { opener.current = kind; setSaid(''); setOpen(o => o === kind ? null : kind); };


  const act = async (key: string, f: () => Promise<string | void>) => { setBusy(key); setSaid(''); try { const r = await f(); if (r) setSaid(r); } catch (e) { setSaid((e as Error).message); } finally { setBusy(null); } };
  const doIt = (p: Finding) => act(p.id, async () => { const a = DO_IT.find(x => p.actions.includes(x)); if (!a) return 'Nothing to run for this one.'; return (await actOnProposal(p, a, await liveActionHost())).text; });
  const dismiss = (p: Finding) => act(p.id, async () => (await actOnProposal(p, 'dismiss', await liveActionHost())).text);
  const later = (p: Finding) => act(p.id, async () => { await snoozeFinding(p.id); return 'It will be back at your next conversation.'; });
  const undo = (c: SleepChange) => act(c.id, async () => { const r = await sleepUndo(c.id); const learned = c.kind === 'routing-pin' || c.kind === 'decision-lesson'; if (c.kind === 'working-habit') return r.ok ? 'Undone: the habit is gone, and TIA won’t pick it up again.' : 'Not undone.'; return r.ok ? (learned ? 'Undone: routing is back as it was, and TIA won’t learn that again.' : 'Undone: the memory is back as it was.') : r.code === 'changed-since' ? (learned ? 'Not undone: you pinned that yourself since.' : 'Not undone: that memory changed since.') : 'Not undone.'; });
  const keep = (c: SleepChange) => act(c.id, async () => { await sleepSeen([c.id]); });

  // v6.9 s7: what opens beside her ends above the composer, which grows as he types: placed again with it.
  const [, composerGrew] = useState(0), standsOpen = !!anchor && !anchor.mini && (!!open || !!termsCard);
  useEffect(() => {
    const box = standsOpen ? document.querySelector<HTMLElement>(STAGE_COMPOSER) : null; if (!box || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => composerGrew(n => n + 1)); ro.observe(box); return () => ro.disconnect();
  }, [standsOpen]);

  if (typeof document === 'undefined' || !anchor) return null;
  const style = { ['--tai-ring' as string]: ring };
  const vw = window.innerWidth, vh = window.innerHeight;
  /* v6.8.8.12 s2A (0.5): where a popover may open is read only when one is open. It was read on every render, so each piece of
     her thinking (and the one that mounts the pill) laid the page out again for a popover nobody had opened. */
  const opens = !anchor.mini && (!!open || !!termsCard);
  const composerTop = opens ? (document.querySelector<HTMLElement>(STAGE_COMPOSER)?.getBoundingClientRect().top ?? null) : null;
  /* v6.8.8.11 s5 (Gate A): a pinned side rail stands over the right of the window, so what opens beside her ends before it (her
     ideas, changes and terms opened half under it too). */
  const railBox = opens ? document.querySelector<HTMLElement>('.srail-zone .srail')?.getBoundingClientRect() : undefined, right = railBox && railBox.width > 0 && railBox.left > vw / 2 && railBox.left < vw ? railBox.left : vw;
  const pop = opens && !anchor.mini ? stagePopover(anchor.ring, { w: termsCard ? 380 : 340, vw: right, vh, composerTop, stageTop: document.querySelector<HTMLElement>('.taui-center')?.getBoundingClientRect().top ?? null }) : null;
  const drawerStyle = anchor.mini ? (({ x, y }) => ({ left: x, top: y }))(miniDrawer(anchor.orb, { vw, hard: hardAtOpen })) : pop ? { left: pop.x, top: pop.y, ['--tai-drawer-max' as string]: `${pop.maxH}px` } : undefined;
  const where = anchor.mini ? 'mini' : 'ring';
  const showChanges = open === 'all' || open === 'changes', showIdeas = open === 'all' || open === 'ideas';
  const workOpen = !anchor.mini ? work.find(w => w.kind === open) ?? null : null;
  const workSaid = !anchor.mini && !workOpen && (!!said || busy === open) && (WORK_NODE_KINDS as readonly string[]).includes(open ?? '');   // its work has ended; its answer has not been read
  const thoughtOpen = !anchor.mini && open === 'thought' ? thought : null;
  const awayOpen = open === 'away' && !!awayWords;
  const termsOnStage = !anchor.mini && !!termsCard;   // H9: while it is open, the ideas popover gives way
  return createPortal(<>
    {/* v6.8.8.7 s4 (C2): anything counting down, beside her and on the horizon's rim, on the stage and on Mini TIA. */}
    <TaiCountdowns anchor={anchor} still={still} />
    {(['ideas', 'changes'] as const).map(kind => nodeLabel[kind] && (
      <button key={kind} ref={el => { nodeEls.current[kind] = el; }} type="button" className="tai-open-node" data-tai-open-node={kind} data-anchor={where} style={style}
        aria-expanded={open === kind} aria-label={`${nodeLabel[kind]}. Open ${kind === 'ideas' ? 'her ideas' : 'what changed'}`} title={NODE_ON_TODAY[kind]} onClick={() => toggle(kind)}>
        <span className="tai-open-node-hit" aria-hidden="true"><span className="tai-open-node-dot" /></span><span className="tai-open-node-label">{nodeLabel[kind]}</span>
      </button>
    ))}
    {/* v6.8.8.13 Gate Z.0.1: what was said while LocAI was closed. */}
    {awayWords && (
      <button ref={el => { nodeEls.current.away = el; }} type="button" className="tai-open-node" data-tai-open-node="away" data-anchor={where} style={style}
        aria-expanded={open === 'away'} aria-label={`${awayWords}. Open what you missed`} onClick={() => toggle('away')}>
        <span className="tai-open-node-hit" aria-hidden="true"><span className="tai-open-node-dot" /></span><span className="tai-open-node-label">{awayWords}</span>
      </button>
    )}
    {/* v6.8.8.11 s2 (Gate A): her background work, on the big stage only (Mini TIA's status line says it). */}
    {!anchor.mini && work.map(w => (
      <button key={w.kind} ref={el => { nodeEls.current[w.kind] = el; }} type="button" className="tai-open-node" data-tai-open-node={w.kind} data-tai-work-node data-anchor="ring" style={style}
        aria-expanded={open === w.kind} aria-label={`${w.label}. Open what it is doing`} onClick={() => toggle(w.kind)}>
        <span className="tai-open-node-hit" aria-hidden="true"><span className="tai-open-node-dot" /></span><span className="tai-open-node-label">{w.label}</span>
      </button>
    ))}
    {/* v6.8.8.11 s5 (Gate A): her thinking, on the big stage only. Nothing at all while the newest reply has none. */}
    {!anchor.mini && thought && (
      <button ref={el => { nodeEls.current.thought = el; }} type="button" className="tai-open-node" data-tai-open-node="thought" data-tai-thinking={thought.active ? 'true' : 'false'} data-anchor="ring" style={style}
        aria-expanded={open === 'thought'} aria-label={`${thoughtLabel(thought)} Open her thinking`} onClick={() => toggle('thought')}>
        <span className="tai-open-node-hit" aria-hidden="true"><span className="tai-open-node-dot" /></span><span className="tai-open-node-label">{thoughtLabel(thought)}</span>
      </button>
    )}
    {termsOnStage && (
      <div className="tai-drawer tai-terms-popover" data-tai-terms-popover data-anchor="ring" style={{ left: pop!.x, top: pop!.y, ['--tai-drawer-max' as string]: `${pop!.maxH}px` }} role="dialog" aria-label="Exact terms">
        {termsCard}
      </div>
    )}
    {open && !termsOnStage && (workOpen || workSaid || thoughtOpen || awayOpen || showChanges || showIdeas) && (
      <div ref={card} className="tai-drawer" data-tai-drawer data-tai-drawer-list={open} data-anchor={where} style={drawerStyle} role="dialog" aria-label={thoughtOpen ? 'Her thinking' : awayOpen ? 'While LocAI was closed' : workOpen ? workOpen.label : workSaid ? BACKGROUND_LABEL[open as WorkNodeKind] : open === 'ideas' ? 'Her ideas' : open === 'changes' ? 'What changed' : 'What is waiting'}>
        <Surface level={2}>
          <section aria-label={thoughtOpen ? 'Her thinking' : awayOpen ? 'What was said' : workOpen || workSaid ? 'What it is doing' : 'Open items'} data-tai-drawer-items>
            {thoughtOpen && <ThoughtInspector key={thoughtOpen.turnId} thought={thoughtOpen} onClose={() => setOpen(null)} />}
            {awayOpen && <TaiAwayTurns away={away} notices={awayNotices} onClose={() => setOpen(null)} onSeen={() => { setOpen(null); dismissAway(); }} />}
            {workOpen && <WorkItem key={workOpen.kind} w={workOpen} busy={busy === workOpen.kind} onAct={(_, run) => void act(workOpen.kind, async () => run())} />}
            {!workOpen && !workSaid && !thoughtOpen && !awayOpen && !(showChanges && (changes.length || jobs)) && !(showIdeas && ideas.length) && <p className="ui-note">Nothing is waiting.</p>}
            {showChanges && changes.map(c => { const { pitch, why } = changePitch(c); return (
              <article key={c.id} className="tai-drawer-item" data-tai-drawer-change={c.id}>
                <p className="tai-drawer-pitch">{pitch}</p>
                <p className="ui-note">Why: {why}</p>
                <ButtonRow>
                  {c.undoneBy !== 'watchdog' && <Button size="sm" variant="secondary" disabled={busy === c.id} onClick={() => void undo(c)} data-drawer-undo>Undo</Button>}
                  <Button size="sm" variant="quiet" disabled={busy === c.id} onClick={() => void keep(c)} data-drawer-keep>Keep</Button>
                </ButtonRow>
              </article>); })}
            {showIdeas && ideas.map(p => (
              <article key={p.id} className="tai-drawer-item" data-tai-drawer-idea={p.id}>
                <p className="tai-drawer-pitch">{p.title}</p>
                <p className="ui-note">Why: {p.summary} ({plural(p.evidence.length, 'piece', 'pieces')} of evidence)</p>
                <ButtonRow>
                  {DO_IT.some(a => p.actions.includes(a)) && <Button size="sm" variant="primary" disabled={busy === p.id} onClick={() => void doIt(p)} data-drawer-do>Do it</Button>}
                  <Button size="sm" variant="quiet" disabled={busy === p.id} onClick={() => void later(p)} data-drawer-later>Later</Button>
                  <Button size="sm" variant="quiet" disabled={busy === p.id} onClick={() => void dismiss(p)} data-drawer-dismiss>Dismiss</Button>
                </ButtonRow>
              </article>
            ))}
            {showChanges && jobs > 0 && <p className="ui-note" data-tai-drawer-jobs>{plural(jobs, 'finished job is', 'finished jobs are')} in TIA Activity.</p>}
            {said && <p className="ui-note" role="status" data-drawer-said>{said}</p>}
          </section>
        </Surface>
      </div>
    )}
  </>, document.body);
}
