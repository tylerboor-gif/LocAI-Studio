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
// Nothing here starts work on its own: Do it runs actOnProposal() (recorded in TIA Activity), Undo runs the sleep pass's
// undo, Later snoozes until the next conversation, Dismiss runs dismissFinding() (it is not proposed again).
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button, ButtonRow, Surface } from './ui';
import { horizonRingGeometry } from './tai/horizon/horizonBus';
import { TAI_BASE_COLOR } from './tai/taiModel';
import { findingsNow, findingsRevision, loadAnalyst, reopenSnoozed, snoozeFinding, subscribeFindings } from '../utils/tai/analyst/store';
import { openProposals, type Finding, type FindingAction } from '../utils/tai/analyst/finding';
import { actOnProposal, liveActionHost } from '../utils/tai/analyst/actions';
import { sleepChanges, sleepSeen, sleepUndo, type SleepChange } from '../utils/tai/sleep/client';
import { taiJobs, unseenJobs } from '../utils/tai/jobs/client';
import { doingNow } from './TaiJobs';
import { STATE_WORD } from './BrowserLiveView';
import { currentExecution, subscribeExecution } from '../utils/tai/hands/events';
import { transcriptLines, type TaiSessionV1 } from '../utils/tai/sessionProtocol';
import { ideaNodeAt, setIdeaNode, setMiniConversationOpen, requestMiniComposer } from './tai/deliveryBus';
import { useMiniConversation } from './tai/TaiMiniConversation';
import { setWaitingLabel, registerWaitingOpener } from '../utils/tai/delivery/waiting';

export const RIBBON_FADE_MS = 8000;
/** E1: the gap between the Mini orb's rim and the pill; the room kept from the screen's edge. */
export const PILL_GAP = 4, EDGE = 8;
/** E2: the bubble's width and its gap from the orb (or from the pill on the same side). */
export const BUBBLE_W = 260, BUBBLE_GAP = 10;
/** E3: where the node sits inside the ring (a share of its radius, and its angle: upper right). */
export const NODE_AT = { r: 0.58, deg: -38 } as const;
const SLEEP_POLL_MS = 60_000;
/** TIA appearing reads nothing from the launcher (v6.8.5.3 round 2): the first read of the sleep pass's changes waits as
 *  long as the standing layer's first read (standing/live.ts STANDING_START_DELAY_MS). */
export const FIRST_READ_DELAY_MS = 30_000;
const ring = `rgb(${TAI_BASE_COLOR.map(c => Math.round(c * 255)).join(' ')})`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The pill's words. Pure. `overnight`: every change was made between 01:00 and 06:00. */
export function pillLabel({ changes, ideas, jobs, overnight }: { changes: number; ideas: number; jobs: number; overnight: boolean }): string | null {
  const parts = [
    changes ? `${plural(changes, 'change', 'changes')} ${overnight ? 'overnight' : 'while you were away'}` : null,
    ideas ? plural(ideas, 'idea', 'ideas') : null,
    jobs ? `${plural(jobs, 'job', 'jobs')} finished` : null,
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
    const r = c.replay, score = c.kind === 'routing-pin' ? (rates ? ` Evidence: ${pct(rates.light.rate)} of ${rates.light.turns} quick-lane turns went wrong, against ${pct(rates.deep.rate)} of ${rates.deep.turns} in the deep seat, over ${rates.windowDays ?? 7} days.` : '')
      : r ? ` Replayed: ${r.sources.after} of ${r.sources.n} of the turns it came from now right (was ${r.sources.before}); the routing check-up lost ${r.set.lost.length} of ${r.set.n}.` : '';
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

function useSleepChanges(firstReadMs: number): [SleepChange[], () => void] {
  const [changes, setChanges] = useState<SleepChange[]>([]);
  const read = useCallback(() => { void sleepChanges({ unseen: true }).then(c => setChanges(Array.isArray(c) ? c : []), () => setChanges([])); }, []);
  useEffect(() => { let i: ReturnType<typeof setInterval> | undefined; const t = setTimeout(() => { read(); i = setInterval(read, SLEEP_POLL_MS); }, firstReadMs); return () => { clearTimeout(t); if (i) clearInterval(i); }; }, [read, firstReadMs]);
  return [changes, read];
}

export interface Box { left: number; top: number; right: number; bottom: number; width: number; height: number }
/** E1–E2: Mini TIA's pill at 3 o'clock on the rim (9 o'clock when the right has no room) and the bubble on the open side,
 *  beyond the pill when they share a side. Pure. */
export function miniPlacement(orb: Box, o: { pillW: number; bubbleW?: number; vw: number }): { pill: { x: number; y: number; side: 'right' | 'left' }; bubble: { x: number; y: number; side: 'right' | 'left' } } {
  const bw = o.bubbleW ?? BUBBLE_W, cy = orb.top + orb.height / 2;
  const pillSide: 'right' | 'left' = orb.right + PILL_GAP + o.pillW <= o.vw - EDGE ? 'right' : 'left';
  const pill = { x: pillSide === 'right' ? orb.right + PILL_GAP : orb.left - PILL_GAP - o.pillW, y: cy, side: pillSide };
  const side: 'right' | 'left' = o.vw - orb.right >= orb.left ? 'right' : 'left';
  const past = o.pillW > 0 && pillSide === side ? o.pillW + PILL_GAP : 0;
  const x = side === 'right' ? Math.min(orb.right + BUBBLE_GAP + past, o.vw - EDGE - bw) : Math.max(EDGE, orb.left - BUBBLE_GAP - past - bw);
  return { pill, bubble: { x, y: Math.max(EDGE, orb.top + orb.height * 0.12), side } };
}
/** E3: the node's place inside the ring (upper right of its centre). Pure. */
export function stageNode(ring: { cx: number; cy: number; rh: number }): { x: number; y: number } {
  const a = NODE_AT.deg * Math.PI / 180;
  return { x: ring.cx + ring.rh * NODE_AT.r * Math.cos(a), y: ring.cy + ring.rh * NODE_AT.r * Math.sin(a) };
}
/** E3: the popover on the right side of the stage, clear of the ring (TIA) and above the composer. Pure. */
export function stagePopover(ring: { cx: number; cy: number; rh: number }, o: { w: number; vw: number; vh: number; composerTop?: number | null }): { x: number; y: number; maxH: number } {
  const x = Math.min(Math.max(ring.cx + ring.rh + 24, EDGE), Math.max(EDGE, o.vw - o.w - 16));
  const floor = (o.composerTop ?? o.vh) - 12, y = Math.max(16, Math.min(ring.cy - ring.rh, floor - 200));
  return { x, y, maxH: Math.max(160, floor - y) };
}
/** E2: her current action line: a simulation, a job or lookup she is doing, or the browser task's state. Pure. */
export function actionLine(o: { hands?: string | null; doing?: string | null; execution?: { state: keyof typeof STATE_WORD; step?: number; environment?: string } | null }): string | null {
  if (o.hands) return o.hands;
  if (o.doing) return o.doing;
  const e = o.execution;
  return e && e.environment === 'browser' ? `${STATE_WORD[e.state] ?? e.state}${e.step ? ` · step ${e.step}` : ''}` : null;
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

export function TaiDelivery({ session, firstReadMs = FIRST_READ_DELAY_MS, hands = null }: { session: TaiSessionV1; /** tests only */ firstReadMs?: number;
  /** E2: a running simulation's line ("Simulation · acting"), from the host. */ hands?: string | null; /** U4: the browser task's live view is in Mini TIA's conversation (MiniConversation) now; kept for callers */ liveView?: ReactNode }) {
  useSyncExternalStore(subscribeFindings, findingsRevision, findingsRevision);
  const execution = useSyncExternalStore(subscribeExecution, currentExecution, currentExecution);
  const [changes, rereadChanges] = useSleepChanges(firstReadMs);
  const [jobs, setJobs] = useState(() => unseenJobs(taiJobs));
  const [doing, setDoing] = useState(() => doingNow(taiJobs.jobs())?.line ?? null);
  useEffect(() => taiJobs.subscribe(() => { setJobs(unseenJobs(taiJobs)); setDoing(doingNow(taiJobs.jobs())?.line ?? null); }), []);
  useEffect(() => { void loadAnalyst(); }, []);
  // "Later" comes back at the next conversation.
  const sessionId = session.sessionId;
  useEffect(() => { if (sessionId) void reopenSnoozed(Date.now()); }, [sessionId]);
  const ideas = openProposals(findingsNow()).filter(p => Array.isArray(p.evidence));
  const label = pillLabel({ changes: changes.length, ideas: ideas.length, jobs, overnight: changes.length > 0 && changes.every(c => isOvernight(c.at)) });
  // U3: the network's ideas neuron follows what is open; a change of items sends signal along its pathways.
  const openKey = [...changes.map(c => c.id), ...ideas.map(p => p.id), `jobs:${jobs}`].join('|');
  useEffect(() => { setIdeaNode(label ? changes.length + ideas.length + jobs : 0, openKey); }, [label, openKey, changes.length, ideas.length, jobs]);
  useEffect(() => { setWaitingLabel(label); }, [label]);   // E2: what she says when Ty asks what is waiting

  const [open, setOpen] = useState(false), [busy, setBusy] = useState<string | null>(null), [said, setSaid] = useState('');
  const convoOpen = useMiniConversation();
  // E2: the typed decision's "waiting" opens this popover (only when something is open and it can be drawn).
  const labelRef = useRef<string | null>(null); labelRef.current = label;
  useEffect(() => registerWaitingOpener(() => { if (!labelRef.current) return false; setOpen(true); return true; }), []);
  const pill = useRef<HTMLButtonElement | null>(null), card = useRef<HTMLDivElement | null>(null), bubble = useRef<HTMLButtonElement | null>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const [pillW, setPillW] = useState(0);
  // Placed each frame (the orb moves and morphs); state only when it changes by a pixel.
  useEffect(() => {
    let raf = 0, last = '';
    const place = () => {
      const a = orbAnchor(); const k = anchorKey(a); if (k !== last) { last = k; setAnchor(a); }
      // U3: the label sits on the ideas neuron wherever the network has turned it (set directly: no render per frame).
      const at = a && !a.mini ? ideaNodeAt() : null, el = pill.current;
      if (at && el?.dataset.taiOpenNode !== undefined) { el.style.left = `${at.x}px`; el.style.top = `${at.y}px`; el.dataset.front = at.front >= 0.45 ? 'true' : 'false'; }
      raf = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(raf);
  }, []);
  useEffect(() => { const w = pill.current?.offsetWidth ?? 0; if (w !== pillW) setPillW(w); });
  useEffect(() => {
    if (!open) return;
    // U4: a click in Mini TIA's composer or its conversation never closes the popover (they are independent).
    const away = (e: PointerEvent) => { const t = e.target as Node; if (!card.current?.contains(t) && !pill.current?.contains(t) && !bubble.current?.contains(t) && !(t as Element)?.closest?.('[data-tai-whisper]')) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); pill.current?.focus?.(); } };
    document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc); };
  }, [open]);

  // The bubble: shown on Mini TIA while there are fresh lines, faded after RIBBON_FADE_MS of silence.
  const lines = useMemo(() => ribbonLines(session), [session]);
  const action = actionLine({ hands, doing, execution: execution as Parameters<typeof actionLine>[0]['execution'] });
  const [fresh, setFresh] = useState(false);
  const speaking = !!session.activeResponseId;
  useEffect(() => {
    if (!lines.tia && !lines.you && !action) return;
    const on = setTimeout(() => setFresh(true), 0);
    const off = speaking ? undefined : setTimeout(() => setFresh(false), RIBBON_FADE_MS);
    return () => { clearTimeout(on); if (off) clearTimeout(off); };
  }, [lines.tia, lines.you, action, speaking]);

  const act = async (key: string, f: () => Promise<string | void>) => { setBusy(key); setSaid(''); try { const r = await f(); if (r) setSaid(r); } catch (e) { setSaid((e as Error).message); } finally { setBusy(null); } };
  const doIt = (p: Finding) => act(p.id, async () => { const a = DO_IT.find(x => p.actions.includes(x)); if (!a) return 'Nothing to run for this one.'; return (await actOnProposal(p, a, await liveActionHost())).text; });
  const dismiss = (p: Finding) => act(p.id, async () => (await actOnProposal(p, 'dismiss', await liveActionHost())).text);
  const later = (p: Finding) => act(p.id, async () => { await snoozeFinding(p.id); return 'It will be back at your next conversation.'; });
  const undo = (c: SleepChange) => act(c.id, async () => { const r = await sleepUndo(c.id); rereadChanges(); const learned = c.kind === 'routing-pin' || c.kind === 'decision-lesson'; if (c.kind === 'working-habit') return r.ok ? 'Undone: the habit is gone, and TIA won’t pick it up again.' : 'Not undone.'; return r.ok ? (learned ? 'Undone: routing is back as it was, and TIA won’t learn that again.' : 'Undone: the memory is back as it was.') : r.code === 'changed-since' ? (learned ? 'Not undone: you pinned that yourself since.' : 'Not undone: that memory changed since.') : 'Not undone.'; });
  const keep = (c: SleepChange) => act(c.id, async () => { await sleepSeen([c.id]); rereadChanges(); });

  if (typeof document === 'undefined' || !anchor) return null;
  const style = { ['--tai-ring' as string]: ring };
  const vw = window.innerWidth, vh = window.innerHeight;
  const mini = anchor.mini ? miniPlacement(anchor.orb, { pillW, vw }) : null;
  const node = !anchor.mini ? stageNode(anchor.ring) : null;
  const composerTop = !anchor.mini ? (document.querySelector<HTMLElement>('[data-tai-stage] [data-composer], .tai-stage .tl-composer')?.getBoundingClientRect().top ?? null) : null;
  const pop = !anchor.mini ? stagePopover(anchor.ring, { w: 340, vw, vh, composerTop }) : null;
  const drawerStyle = mini ? { left: mini.bubble.side === 'right' ? mini.bubble.x : Math.max(EDGE, mini.bubble.x + BUBBLE_W - 340), top: mini.bubble.y } : { left: pop!.x, top: pop!.y, ['--tai-drawer-max' as string]: `${pop!.maxH}px` };
  return createPortal(<>
    {label && mini && (
      <button ref={pill} type="button" className="tai-open-pill" data-tai-open-pill data-anchor="mini" data-side={mini.pill.side} style={{ ...style, left: mini.pill.x, top: mini.pill.y }}
        aria-expanded={open} aria-label={`${label}. Open what is waiting`} onClick={() => setOpen(o => !o)}>{label}</button>
    )}
    {label && node && (
      <button ref={pill} type="button" className="tai-open-node" data-tai-open-node data-tai-open-pill data-anchor="ring" style={{ ...style, left: node.x, top: node.y }}
        aria-expanded={open} aria-label={`${label}. Open what is waiting`} onClick={() => setOpen(o => !o)}>
        <span className="tai-open-node-dot" aria-hidden="true" /><span className="tai-open-node-label">{label}</span>
      </button>
    )}
    {mini && fresh && !convoOpen && (lines.tia || lines.you || action) && (
      <button ref={bubble} type="button" className="tai-bubble" data-tai-bubble data-tai-ribbon data-side={mini.bubble.side} style={{ left: mini.bubble.x, top: mini.bubble.y, width: BUBBLE_W }}
        onClick={() => { setMiniConversationOpen(true); requestMiniComposer(); }} aria-label="Open this conversation in Mini TIA's composer">
        {lines.you && <span className="tai-bubble-you tai-ribbon-you">{lines.you}</span>}
        {lines.tia && <span className={`tai-bubble-tia tai-ribbon-tia${action ? '' : ' is-two'}`}>{lines.tia}</span>}
        {action && <span className="tai-bubble-action" data-tai-bubble-action>{action}</span>}
      </button>
    )}
    {open && (
      <div ref={card} className="tai-drawer" data-tai-drawer data-anchor={mini ? 'mini' : 'ring'} style={drawerStyle} role="dialog" aria-label="What is waiting">
        <Surface level={2}>
          <section aria-label="Open items" data-tai-drawer-items>
            {!changes.length && !ideas.length && !jobs && <p className="ui-note">Nothing is waiting.</p>}
            {changes.map(c => { const { pitch, why } = changePitch(c); return (
              <article key={c.id} className="tai-drawer-item" data-tai-drawer-change={c.id}>
                <p className="tai-drawer-pitch">{pitch}</p>
                <p className="ui-note">Why: {why}</p>
                <ButtonRow>
                  {c.undoneBy !== 'watchdog' && <Button size="sm" variant="secondary" disabled={busy === c.id} onClick={() => void undo(c)} data-drawer-undo>Undo</Button>}
                  <Button size="sm" variant="quiet" disabled={busy === c.id} onClick={() => void keep(c)} data-drawer-keep>Keep</Button>
                </ButtonRow>
              </article>); })}
            {ideas.map(p => (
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
            {jobs > 0 && <p className="ui-note" data-tai-drawer-jobs>{plural(jobs, 'finished job is', 'finished jobs are')} in TIA Activity.</p>}
            {said && <p className="ui-note" role="status" data-drawer-said>{said}</p>}
          </section>
        </Surface>
      </div>
    )}
  </>, document.body);
}
