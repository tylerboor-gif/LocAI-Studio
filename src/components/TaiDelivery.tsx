// ── TaiDelivery.tsx (v6.8.8.2 Gate E1–E2) — what is open for Ty, at the orb ─────────────────────────────────────────────
// E1 · the pill: one compact translucent pill at the bottom rim of the orb, on the full orb and on Mini TIA, saying what is
//   open ("2 changes overnight", "1 idea", "1 job finished"). No pill means nothing is open. It follows the analyst store
//   (subscribeFindings), the sleep pass's unseen changes, and TIA's finished jobs. Placed like TaiRemoteGlyph: from the
//   ring's geometry on the full orb, else from the Mini orb's own box.
// E2 · Mini TIA: a borderless two-line subtitle ribbon under the mini orb while she rests or speaks (Ty's last line dimmed,
//   hers current), fading after about 8 s of silence. Clicking the ribbon or the pill opens one translucent card: open items
//   first (each with a one-sentence pitch, a "Why" line with its evidence count, and Do it / Undo / Later / Dismiss), then
//   this conversation's transcript. A click anywhere else closes it.
// Nothing here starts work on its own: Do it runs actOnProposal() (recorded in TIA Activity), Undo runs the sleep pass's
// undo, Later snoozes until the next conversation, Dismiss runs dismissFinding() (it is not proposed again).
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Button, ButtonRow, Surface } from './ui';
import { horizonRingGeometry } from './tai/horizon/horizonBus';
import { TAI_BASE_COLOR } from './tai/taiModel';
import { findingsNow, findingsRevision, loadAnalyst, reopenSnoozed, snoozeFinding, subscribeFindings } from '../utils/tai/analyst/store';
import { openProposals, type Finding, type FindingAction } from '../utils/tai/analyst/finding';
import { actOnProposal, liveActionHost } from '../utils/tai/analyst/actions';
import { sleepChanges, sleepSeen, sleepUndo, type SleepChange } from '../utils/tai/sleep/client';
import { taiJobs, unseenJobs } from '../utils/tai/jobs/client';
import { transcriptLines, type TaiSessionV1 } from '../utils/tai/sessionProtocol';

/** How far below the ring line the pill sits, as a share of the ring radius. */
export const PILL_OUTSET = 0.13;
export const RIBBON_FADE_MS = 8000;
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
  const what = c.text ? `“${c.text.length > 90 ? `${c.text.slice(0, 87)}…` : c.text}”` : 'a memory';
  const pitch = c.kind === 'memory-demote' ? `TIA will let ${what} fade unless it comes up again.` : `TIA tidied away ${what}.`;
  const evidence = Array.isArray((c.evidence as { turnIds?: unknown[] } | undefined)?.turnIds) ? ((c.evidence as { turnIds: unknown[] }).turnIds.length) : c.keptId ? 1 : 0;
  return { pitch, why: `${c.reason}${evidence ? ` (${plural(evidence, 'piece', 'pieces')} of evidence)` : ''}` };
}
const DO_IT: FindingAction[] = ['open-in-work-queue', 'make-draft-job', 'file-as-ticket'];

function useSleepChanges(firstReadMs: number): [SleepChange[], () => void] {
  const [changes, setChanges] = useState<SleepChange[]>([]);
  const read = useCallback(() => { void sleepChanges({ unseen: true }).then(c => setChanges(Array.isArray(c) ? c : []), () => setChanges([])); }, []);
  useEffect(() => { let i: ReturnType<typeof setInterval> | undefined; const t = setTimeout(() => { read(); i = setInterval(read, SLEEP_POLL_MS); }, firstReadMs); return () => { clearTimeout(t); if (i) clearInterval(i); }; }, [read, firstReadMs]);
  return [changes, read];
}

/** Where the orb is: the full ring's bottom, or the Mini orb's box. */
function orbAnchor(): { x: number; y: number; mini: boolean } | null {
  const g = horizonRingGeometry();
  if (g) return { x: g.cx, y: g.cy + g.rh * (1 + PILL_OUTSET), mini: false };
  const orb = document.querySelector<HTMLElement>('[data-tai-dock] .tai-dock-orb, [data-tai-dock] .tai-summon');
  const r = orb?.getBoundingClientRect();
  if (r && r.width > 0) return { x: r.left + r.width / 2, y: r.bottom + 4, mini: true };
  return null;
}

export function TaiDelivery({ session, firstReadMs = FIRST_READ_DELAY_MS }: { session: TaiSessionV1; /** tests only */ firstReadMs?: number }) {
  useSyncExternalStore(subscribeFindings, findingsRevision, findingsRevision);
  const [changes, rereadChanges] = useSleepChanges(firstReadMs);
  const [jobs, setJobs] = useState(() => unseenJobs(taiJobs));
  useEffect(() => taiJobs.subscribe(() => setJobs(unseenJobs(taiJobs))), []);
  useEffect(() => { void loadAnalyst(); }, []);
  // "Later" comes back at the next conversation.
  const sessionId = session.sessionId;
  useEffect(() => { if (sessionId) void reopenSnoozed(Date.now()); }, [sessionId]);
  const ideas = openProposals(findingsNow()).filter(p => Array.isArray(p.evidence));
  const label = pillLabel({ changes: changes.length, ideas: ideas.length, jobs, overnight: changes.length > 0 && changes.every(c => isOvernight(c.at)) });

  const [open, setOpen] = useState(false), [busy, setBusy] = useState<string | null>(null), [said, setSaid] = useState('');
  const pill = useRef<HTMLButtonElement | null>(null), card = useRef<HTMLDivElement | null>(null), ribbon = useRef<HTMLButtonElement | null>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number; mini: boolean } | null>(null);
  // Placed each frame (the orb moves and morphs); state only when it changes by a pixel.
  useEffect(() => {
    let raf = 0, last = '';
    const place = () => { const a = orbAnchor(); const k = a ? `${Math.round(a.x)},${Math.round(a.y)},${a.mini}` : ''; if (k !== last) { last = k; setAnchor(a); } raf = requestAnimationFrame(place); };
    place();
    return () => cancelAnimationFrame(raf);
  }, []);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { const t = e.target as Node; if (!card.current?.contains(t) && !pill.current?.contains(t) && !ribbon.current?.contains(t)) setOpen(false); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open]);

  // The ribbon: shown on Mini TIA while there are fresh lines, faded after RIBBON_FADE_MS of silence.
  const lines = useMemo(() => ribbonLines(session), [session]);
  const [fresh, setFresh] = useState(false);
  const speaking = !!session.activeResponseId;
  useEffect(() => {
    if (!lines.tia && !lines.you) return;
    const on = setTimeout(() => setFresh(true), 0);
    const off = speaking ? undefined : setTimeout(() => setFresh(false), RIBBON_FADE_MS);
    return () => { clearTimeout(on); if (off) clearTimeout(off); };
  }, [lines.tia, lines.you, speaking]);

  const act = async (key: string, f: () => Promise<string | void>) => { setBusy(key); setSaid(''); try { const r = await f(); if (r) setSaid(r); } catch (e) { setSaid((e as Error).message); } finally { setBusy(null); } };
  const doIt = (p: Finding) => act(p.id, async () => { const a = DO_IT.find(x => p.actions.includes(x)); if (!a) return 'Nothing to run for this one.'; return (await actOnProposal(p, a, await liveActionHost())).text; });
  const dismiss = (p: Finding) => act(p.id, async () => (await actOnProposal(p, 'dismiss', await liveActionHost())).text);
  const later = (p: Finding) => act(p.id, async () => { await snoozeFinding(p.id); return 'It will be back at your next conversation.'; });
  const undo = (c: SleepChange) => act(c.id, async () => { const r = await sleepUndo(c.id); rereadChanges(); return r.ok ? 'Undone: the memory is back as it was.' : r.code === 'changed-since' ? 'Not undone: that memory changed since.' : 'Not undone.'; });
  const keep = (c: SleepChange) => act(c.id, async () => { await sleepSeen([c.id]); rereadChanges(); });

  if (typeof document === 'undefined') return null;
  const style = { ['--tai-ring' as string]: ring };
  const transcript = Array.isArray(session?.turns) ? transcriptLines(session).filter(l => (l.text ?? '').trim()) : [];
  return createPortal(<>
    {label && anchor && (
      <button ref={pill} type="button" className="tai-open-pill" data-tai-open-pill data-anchor={anchor.mini ? 'mini' : 'ring'} style={{ ...style, left: anchor.x, top: anchor.y }}
        aria-expanded={open} aria-label={`${label}. Open what is waiting`} onClick={() => setOpen(o => !o)}>{label}</button>
    )}
    {anchor?.mini && fresh && !open && (lines.tia || lines.you) && (
      <button ref={ribbon} type="button" className="tai-ribbon" data-tai-ribbon style={{ left: anchor.x, top: anchor.y + (label ? 26 : 2) }} onClick={() => setOpen(true)} aria-label="Open the conversation and what is waiting">
        {lines.you && <span className="tai-ribbon-you">{lines.you}</span>}
        {lines.tia && <span className="tai-ribbon-tia">{lines.tia}</span>}
      </button>
    )}
    {open && anchor && (
      <div ref={card} className="tai-drawer" data-tai-drawer data-anchor={anchor.mini ? 'mini' : 'ring'} style={{ left: anchor.x, top: anchor.y + 30 }} role="dialog" aria-label="What is waiting, and this conversation">
        <Surface level={2}>
          <section aria-label="Open items" data-tai-drawer-items>
            {!changes.length && !ideas.length && !jobs && <p className="ui-note">Nothing is waiting.</p>}
            {changes.map(c => { const { pitch, why } = changePitch(c); return (
              <article key={c.id} className="tai-drawer-item" data-tai-drawer-change={c.id}>
                <p className="tai-drawer-pitch">{pitch}</p>
                <p className="ui-note">Why: {why}</p>
                <ButtonRow>
                  <Button size="sm" variant="secondary" disabled={busy === c.id} onClick={() => void undo(c)} data-drawer-undo>Undo</Button>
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
          <section aria-label="This conversation" className="tai-drawer-transcript" data-tai-drawer-transcript>
            {transcript.length ? <ol>{transcript.map(l => <li key={l.id} data-who={l.who}><span className="tai-drawer-who">{l.label}</span> {l.text}</li>)}</ol> : <p className="ui-note">No conversation yet.</p>}
          </section>
        </Surface>
      </div>
    )}
  </>, document.body);
}
