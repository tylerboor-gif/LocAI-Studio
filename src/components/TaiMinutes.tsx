/* ── TaiMinutes (v6.8.6.1 Gate D) — taking minutes, in TAI's own surfaces ───────────────────────────────────────────
 * ScribeStrip    the composer footer's status slot ONLY while TIA takes minutes ("Taking minutes · 23:41 · 3,512
 *                words", the last line heard, Stop). Tapping it opens the live preview. Once capture ends it is gone:
 * ScribeStatusRow  the conversation's row for the meeting in progress: TRANSCRIBING (with its indicator), then Writing
 *                the minutes…, then nothing; the meeting's one pill (MinutesCards) takes its place. Errors stay here.
 * ScribePreview  the live transcript preview: virtualized, append-only, auto-scrolls only when already at the bottom.
 * MinutesCard    the minutes: summary, collapsible sections, Copy · Send to Apple Notes · Export .md, and the passive
 *                "Saved to ⟨Project⟩" chip. Shown in the minutes window (MinutesViewer); the conversation holds one pill
 *                per meeting that opens it (owner Mac, 2026-10-30: a full card in the conversation block was too much).
 * TaiMinutesSettings  TAI settings › Listening & minutes.
 * ProjectMinutesNote  the read-only note on a project overview that holds minutes.
 * Existing tokens and the one pill grammar only (.locai-pill, .tai-chip, .tai-fine); glass surfaces, no white cards.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useScribeState, scribeSegments, subscribeScribe, stopScribe, startScribe, dismissScribe, type ScribeState } from '../utils/tai/scribe/scribeSession';
import { loadMinutesPrefs, saveMinutesPrefs, subscribeMinutesPrefs, retentionLabel, ROLLING_INTERVAL_CHOICES, MAX_HOURS_CHOICES, type MinutesPrefs } from '../utils/tai/scribe/scribePrefs';
import { TRANSCRIPT_RETENTION_DAYS, loadTranscript, type ScribeSegment } from '../utils/tai/library/taiLibrary';
import { clockLabel, fmtDuration, minutesMarkdown, type MeetingMinutes } from '../utils/tai/scribe/minutes';
import { exportMinutesMarkdown, exportTranscriptMarkdown, transcriptMarkdown, loadMinutes, minutesTranscriptStatus, moveMinutes, notesReadiness, sendMinutesToNotes, transcriptLinkText, useMinutesRecords, type MinutesRecord } from '../utils/tai/scribe/minutesDelivery';
import { NOTES_SHORTCUT } from '../utils/tai/senses/shortcuts';
import { proposeReminder, reminderFromActionItem } from '../utils/tai/senses/reminderCreate';
import { DetailPill, SettingRow, Toggle } from './ui';

const pad = (n: number) => String(n).padStart(2, '0');
export const elapsedLabel = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`; };
const live = (s: ScribeState) => s.phase === 'starting' || s.phase === 'scribing' || s.phase === 'stopping';

function useNow(on: boolean, every = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!on) return; const t = setInterval(() => setNow(Date.now()), every); return () => clearInterval(t); }, [on, every]);
  return now;
}

/** The composer footer while scribing (replaces the status slot; the bar keeps its one row). Null when idle. */
export function ScribeStrip({ onOpenMinutes, now: nowOverride }: { onOpenMinutes?: (id: string) => void; now?: number }) {
  const s = useScribeState();
  const [open, setOpen] = useState(false);
  const ticking = live(s);
  const clock = useNow(ticking && nowOverride == null);
  const now = nowOverride ?? clock;
  useEffect(() => { if (!ticking) setOpen(false); }, [ticking]);
  if (!ticking) return null;   // owner Mac 2026-10-30: after capture the pill in the conversation is the one place
  const words = s.words.toLocaleString('en-US');
  const head = s.phase === 'starting' ? 'Starting minutes…' : s.phase === 'stopping' ? 'Wrapping up…' : s.phase === 'writing' ? 'Writing the minutes…'
    : s.phase === 'done' ? `Minutes ready · ${s.title ?? ''}` : s.phase === 'cancelled' ? 'Minutes discarded' : s.phase === 'error' ? (s.error ?? 'Taking minutes failed') : `Taking minutes · ${elapsedLabel(now - (s.startedAt ?? now))} · ${words} words`;
  return (
    <div className="taui-composer-status taui-scribe-strip" data-scribe-strip={s.phase} role="status" aria-live="polite">
      {ticking ? (
        <button type="button" className="taui-scribe-readout" aria-expanded={open} aria-controls="taui-scribe-preview" title={`${head}${s.lastLine ? ` — ${s.lastLine}` : ''}. Show the live transcript.`} onClick={() => setOpen(o => !o)}>
          <span className="taui-scribe-dot" aria-hidden="true" />
          <span className="taui-scribe-head">{head}</span>
          {s.lastLine && <span className="taui-scribe-line">{s.lastLine}</span>}
        </button>
      ) : <span className="taui-scribe-readout is-passive" title={head}><span className="taui-scribe-head">{head}</span></span>}
      {s.warning && ticking && <span className="tai-chip" data-state="ask" title={s.warning}>Heads up</span>}
      {ticking && <button type="button" className="locai-pill tai-pill-tertiary taui-scribe-stop" data-scribe-action="stop" disabled={s.phase === 'stopping'} title="Stop taking minutes (or say “TIA, that’s a wrap”)" onClick={() => void stopScribe()}>Stop</button>}
      {s.phase === 'done' && s.minutes && onOpenMinutes && <button type="button" className="locai-pill tai-pill-tertiary" data-scribe-action="open" onClick={() => onOpenMinutes(s.minutes!.id)}>Open</button>}
      {(s.phase === 'done' || s.phase === 'cancelled' || s.phase === 'error') && <button type="button" className="locai-pill tai-pill-tertiary" data-scribe-action="dismiss" aria-label="Dismiss" onClick={dismissScribe}>Dismiss</button>}
      {open && ticking && <ScribePreview onClose={() => setOpen(false)} />}
    </div>
  );
}

const ROW = 44, VIEW = 308, OVERSCAN = 6;
/** Subscribes to new segments only (append-only list; earlier rows are never re-rendered). */
function useSegments(): readonly ScribeSegment[] {
  const [, force] = useState(0);
  const count = useRef(0);
  useEffect(() => subscribeScribe(() => { const n = scribeSegments().length; if (n !== count.current) { count.current = n; force(x => x + 1); } }), []);
  return scribeSegments();
}
const SegmentRow = memo(function SegmentRow({ seg, top }: { seg: ScribeSegment; top: number }) {
  const text = seg.kind === 'speech' ? seg.text ?? '' : seg.kind === 'gap' ? 'Inaudible or unrecognized' : 'Capture interrupted';
  return <li className="taui-scribe-row" data-kind={seg.kind} style={{ top }} title={`${clockLabel(seg.wallStart)} · ${text}`}>
    <time dateTime={new Date(seg.wallStart).toISOString()}>{clockLabel(seg.wallStart)}</time><span>{text}</span></li>;
});
/** The live transcript preview (opens only from the strip). Virtualized for meetings of 5,000+ segments. */
export function ScribePreview({ onClose, segments: injected, title = 'Live transcript' }: { onClose: () => void; segments?: readonly ScribeSegment[]; title?: string }) {
  const live = useSegments();
  const segs = injected ?? live;
  const box = useRef<HTMLDivElement | null>(null);
  const [top, setTop] = useState(0);
  const atBottom = useRef(true);
  const total = segs.length * ROW;
  useLayoutEffect(() => { const el = box.current; if (el && atBottom.current) { el.scrollTop = total; setTop(el.scrollTop); } }, [total]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const first = Math.max(0, Math.floor(top / ROW) - OVERSCAN), last = Math.min(segs.length, Math.ceil((top + VIEW) / ROW) + OVERSCAN);
  const rows = [];
  for (let i = first; i < last; i++) rows.push(<SegmentRow key={segs[i].seq} seg={segs[i]} top={i * ROW} />);
  return (
    <section id={injected ? undefined : 'taui-scribe-preview'} className="taui-scribe-pane" aria-label={injected ? title : 'Live meeting transcript'} data-scribe-preview>
      <header><strong>{title}</strong><span className="tai-fine">{segs.length.toLocaleString('en-US')} segments · kept in TIA’s storage</span>
        <button type="button" className="locai-pill tai-pill-tertiary" onClick={onClose}>Close</button></header>
      <div ref={box} className="taui-scribe-scroll" style={{ height: VIEW }} onScroll={e => { const el = e.currentTarget; atBottom.current = el.scrollTop + el.clientHeight >= el.scrollHeight - ROW; setTop(el.scrollTop); }}>
        {segs.length === 0 ? <p className="tai-fine taui-scribe-empty">Nothing finalized yet. Words appear once the recognizer settles them.</p>
          : <ol style={{ height: total }} data-rendered={last - first}>{rows}</ol>}
      </div>
    </section>
  );
}

/* ── the minutes card ── */
function Section({ title, items, empty, render }: { title: string; items: unknown[]; empty: string; render?: (x: never, i: number) => ReactNode }) {
  return <section className="taui-minutes-section">
    <h4 className="taui-minutes-section-head">{title} <span className="tai-chip is-passive">{items.length || 'None'}</span></h4>
    {items.length ? <ul>{items.map((x, i) => <li key={i}>{render ? render(x as never, i) : String(x)}</li>)}</ul> : <p className="tai-fine">{empty}</p>}
  </section>;
}
export function MinutesCard({ record, minutes: injected, onOpen }: { record: MinutesRecord; minutes?: MeetingMinutes | null; onOpen?: (m: MeetingMinutes) => void }) {
  const [m, setM] = useState<MeetingMinutes | null>(injected ?? null);
  const [transcript, setTranscript] = useState<string>('');
  const [notes, setNotes] = useState<{ ready: boolean; reason?: string } | null>(null);
  const [busy, setBusy] = useState<'' | 'notes' | 'copy' | 'move'>('');
  const [note, setNote] = useState('');
  const [moving, setMoving] = useState(false), [dest, setDest] = useState(record.projectName ?? '');
  const [full, setFull] = useState<readonly ScribeSegment[] | null>(null), [retained, setRetained] = useState(false);
  const [remindBusy, setRemindBusy] = useState<number | null>(null);   // v6.8.8.6 B4 (above the early return: hook order)
  useEffect(() => { if (!injected) void loadMinutes(record.id).then(setM); }, [record.id, injected]);
  useEffect(() => { if (m) void minutesTranscriptStatus(m).then(s => { setTranscript(transcriptLinkText(s)); setRetained(s.state === 'retained'); }); }, [m]);
  useEffect(() => { void notesReadiness().then(setNotes); }, []);
  if (!m) return <div className="taui-minutes-card" data-minutes-card={record.id} aria-busy="true"><p className="tai-fine">Loading minutes…</p></div>;
  const copy = async () => { setBusy('copy'); try { await navigator.clipboard.writeText(minutesMarkdown(m)); setNote('Copied as Markdown.'); } catch { setNote('Copy failed; use Export .md.'); } finally { setBusy(''); } };
  // v6.8.6.2: a repeat within ten minutes is stopped by the duplicate guard, which asks; "Send again" is the owner's yes.
  const [again, setAgain] = useState(false);
  const send = async (repeat = false) => { setBusy('notes'); const r = await sendMinutesToNotes(m.id, { again: repeat }); setNote(r.text); setBusy(''); setAgain(r.outcome === 'duplicate'); if (r.outcome === 'missing') setNotes({ ready: false, reason: `Set up “${NOTES_SHORTCUT}” to enable` }); };
  const move = async () => { if (!dest.trim()) return; setBusy('move'); const r = await moveMinutes(m.id, dest.trim()); setBusy(''); setMoving(false); setNote(r ? `Moved to ${r.projectName}.` : 'Could not move the minutes.'); };
  const notesDisabled = !notes?.ready || busy !== '';
  // v6.8.8.6 B4: an action item becomes a reminder only through its review card (TIA's approvals), never by itself.
  const remind = async (a: MeetingMinutes['actionItems'][number], i: number) => {
    setRemindBusy(i);
    const { preview, unresolved } = reminderFromActionItem(a);
    setNote(unresolved ? `Review the reminder in TIA’s approvals. “${unresolved}” isn’t a date I can set exactly, so it has no due date.` : 'Review the reminder in TIA’s approvals.');
    try { setNote((await proposeReminder(preview, { why: `Make a reminder from the minutes “${m.title.slice(0, 60)}” (your click)` })).sentence); }
    catch (e) { setNote(`No reminder was made: ${(e as Error).message}`); }
    finally { setRemindBusy(null); }
  };
  return (
    <article className="taui-minutes-card" data-minutes-card={m.id} aria-label={`Minutes: ${m.title}`}>
      <header className="taui-minutes-head">
        <h3 title={m.title}>{m.title}</h3>
        <p className="tai-fine">{new Date(m.startedAt).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} · {clockLabel(m.startedAt)}–{clockLabel(m.endedAt)} · {fmtDuration(m.durationSec)}{m.mic ? ` · ${m.mic}` : ''}</p>
      </header>
      <p className="taui-minutes-summary">{m.summary}</p>
      <Section title="Decisions" items={m.decisions} empty="None recorded" />
      <Section title="Action items" items={m.actionItems} empty="None recorded" render={(a: MeetingMinutes['actionItems'][number], i: number) => <><span>{a.what}</span> <span className="tai-chip is-passive" data-owner={a.who === 'Unassigned' ? 'unassigned' : 'named'}>{a.who}</span>{a.when && <span className="tai-chip is-passive">{a.when}</span>} <time className="tai-fine">{clockLabel(a.at)}</time> <button type="button" className="locai-pill tai-pill-tertiary" data-minutes-action="remind" disabled={remindBusy !== null} onClick={() => void remind(a, i)}>{remindBusy === i ? 'Waiting for your review…' : 'Make a reminder'}</button></>} />
      <Section title="Open questions" items={m.openQuestions} empty="None recorded" />
      <div className="locai-pill-group taui-minutes-actions">
        {onOpen && <button type="button" className="locai-pill tai-pill-primary" onClick={() => onOpen(m)}>Open</button>}
        <button type="button" className="locai-pill" onClick={() => void copy()} disabled={busy !== ''}>Copy</button>
        <button type="button" className="locai-pill" onClick={() => void send()} disabled={notesDisabled} title={notes?.ready ? 'Copy these minutes into Apple Notes (your “TAI Save to Notes” shortcut)' : notes?.reason ?? 'Checking Shortcuts…'} data-notes-state={notes ? (notes.ready ? 'ready' : 'missing') : 'checking'}>
          {busy === 'notes' ? 'Sending…' : notes && !notes.ready ? `Set up “${NOTES_SHORTCUT}” to enable` : 'Send to Apple Notes'}</button>
        {again && <button type="button" className="locai-pill" data-notes-again onClick={() => void send(true)} disabled={busy !== ''} title="These minutes were sent a moment ago; send them again anyway">Send again</button>}
        <button type="button" className="locai-pill" onClick={() => exportMinutesMarkdown(m)}>Export .md</button>
      </div>
      <div className="taui-minutes-meta">
        {record.projectName ? <span className="tai-chip is-passive" title={`Saved as a Markdown file in the ${record.projectName} project`}>Saved to {record.projectName}</span> : <span className="tai-chip" data-state="failed">Not saved to a project</span>}
        {!moving ? <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => setMoving(true)}>Change project</button>
          : <span className="taui-minutes-move"><input aria-label="Project for these minutes" value={dest} maxLength={80} onChange={e => setDest(e.target.value)} />
            <button type="button" className="locai-pill tai-pill-tertiary" disabled={!dest.trim() || busy !== ''} onClick={() => void move()}>Move</button>
            <button type="button" className="locai-pill tai-pill-tertiary" onClick={() => setMoving(false)}>Cancel</button></span>}
        {retained ? <button type="button" className="locai-pill tai-pill-tertiary" data-minutes-action="transcript" aria-expanded={!!full} title={transcript}
            onClick={() => { if (full) setFull(null); else void loadTranscript(m.provenance.transcriptId).then(t => setFull(t?.segments ?? [])); }}>{full ? 'Hide transcript' : 'Full transcript'}</button>
          : transcript && <span className="tai-chip is-passive" title="The raw transcript is kept in TIA’s own storage under your retention setting">{transcript}</span>}
        {record.notes?.outcome === 'sent' && <span className="tai-chip" data-state="ready">In Notes</span>}
      </div>
      {!notes?.ready && notes?.reason && <p className="tai-fine taui-minutes-recipe">Recipe: in Shortcuts, make “{NOTES_SHORTCUT}” in your TAI folder: Receive Text → If there’s no input: Stop and Respond → Create Note with Shortcut Input → Stop and Output “Saved”. Turn on Provide Output.</p>}
      {full && <div className="taui-minutes-transcript" data-minutes-transcript>
        <ScribePreview segments={full} title="Full transcript" onClose={() => setFull(null)} />
        <div className="locai-pill-group"><button type="button" className="locai-pill" onClick={() => exportTranscriptMarkdown(m, full)}>Export transcript .md</button>
          <button type="button" className="locai-pill" onClick={() => void navigator.clipboard.writeText(transcriptMarkdown(m, full)).then(() => setNote('Transcript copied.'), () => setNote('Copy failed; use Export transcript .md.'))}>Copy transcript</button></div>
        <p className="tai-fine">{transcript}</p></div>}
      {note && <p className="tai-fine" role="status">{note}</p>}
      <DetailPill title="Provenance" className="taui-minutes-provenance">
        <p className="tai-fine">Written by {m.provenance.brains.join(', then ') || 'no model'} · Apple Cloud polish: {m.provenance.cloudPolish}{m.provenance.ungrounded.who || m.provenance.ungrounded.when ? ` · removed ${m.provenance.ungrounded.who} unsaid owner(s), ${m.provenance.ungrounded.when} unsaid date(s)` : ''}.</p>
        {m.provenance.notes.map((n, i) => <p key={i} className="tai-fine">{n}</p>)}
        {m.gaps.length > 0 && <p className="tai-fine">Gaps: {m.gaps.map(g => `${clockLabel(g.start)}–${clockLabel(g.end)} ${g.note.toLowerCase()}`).join('; ')}.</p>}
      </DetailPill>
    </article>
  );
}

/** The conversation's row for the meeting in progress (never the words): TRANSCRIBING → Writing the minutes… → gone. */
export function ScribeStatusRow({ now: nowOverride }: { now?: number }) {
  const s = useScribeState();
  const clock = useNow(live(s) && nowOverride == null);
  const now = nowOverride ?? clock;
  if (s.phase === 'idle' || s.phase === 'done') return null;
  const busy = live(s) || s.phase === 'writing';
  const head = s.phase === 'starting' ? 'Starting…' : live(s) ? 'Transcribing' : s.phase === 'writing' ? 'Writing the minutes…' : s.phase === 'cancelled' ? 'Minutes discarded' : 'Taking minutes failed';
  const detail = live(s) ? `${s.title ?? 'Meeting'} · ${elapsedLabel(now - (s.startedAt ?? now))} · ${s.words.toLocaleString('en-US')} words` : s.phase === 'error' ? s.error ?? '' : s.title ?? '';
  return <li data-who="TAI" className="taui-minutes-li taui-scribe-status" data-scribe-status={s.phase} role="status" aria-live="polite">
    {busy && <span className="taui-scribe-dot" aria-hidden="true" />}
    <strong className="taui-scribe-status-head">{head}</strong>{detail && <span className="tai-fine">{detail}</span>}
    {!busy && <button type="button" className="locai-pill tai-pill-tertiary" onClick={dismissScribe}>Dismiss</button>}
  </li>;
}

/** The minutes for this conversation (taken while it ran, or with no session at all): one pill each, opening the minutes window. */
export function MinutesCards({ sessionId, onOpen }: { sessionId: string | null; onOpen?: (m: MeetingMinutes) => void }) {
  const records = useMinutesRecords();
  // One pill per meeting (owner Mac 2026-10-30 saw the same meeting's pill twice).
  const mine = useMemo(() => records.filter((r, i) => records.findIndex(x => x.meetingId === r.meetingId) === i).filter(r => r.sessionId === sessionId || (!r.sessionId && Date.now() - r.savedAt < 12 * 3600_000)).sort((a, b) => a.startedAt - b.startedAt), [records, sessionId]);
  if (!mine.length) return null;
  return <>{mine.map(r => <li key={r.meetingId} data-who="TAI" className="taui-minutes-li">
    <button type="button" className="locai-pill taui-minutes-pill" data-minutes-pill={r.id} disabled={!onOpen} title={`Open the minutes${r.projectName ? ` (saved to ${r.projectName})` : ''}`}
      onClick={() => void loadMinutes(r.id).then(m => { if (m) onOpen?.(m); })}>Minutes · {r.title} · {clockLabel(r.startedAt)}</button></li>)}</>;
}

/** The minutes window: the full card (Copy, Apple Notes, Export, project) for one meeting. */
export function MinutesViewer({ minutes, onClose }: { minutes: MeetingMinutes; onClose: () => void }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const record = useMinutesRecords().find(r => r.id === minutes.id);
  useEffect(() => { ref.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return <div className="taui-minutes-viewer" role="dialog" aria-modal="true" aria-label={`Minutes: ${minutes.title}`} ref={ref} tabIndex={-1}>
    <div className="taui-minutes-viewer-body">{record ? <MinutesCard record={record} minutes={minutes} /> : <pre>{minutesMarkdown(minutes)}</pre>}</div>
    <div className="locai-pill-group">{!record && <button type="button" className="locai-pill" onClick={() => exportMinutesMarkdown(minutes)}>Export .md</button>}<button type="button" className="locai-pill" onClick={onClose}>Close</button></div>
  </div>;
}

/* ── settings: Listening & minutes (v6.8.8 Gate C: shown with Take minutes in What TIA can do › Discover capabilities) ── */
const usePrefs = () => useSyncExternalStore(subscribeMinutesPrefs, loadMinutesPrefs, loadMinutesPrefs);
export function TaiMinutesSettings({ cloudAvailable }: { cloudAvailable: boolean }) {
  const p = usePrefs(), s = useScribeState();
  const [project, setProject] = useState(p.project);
  useEffect(() => setProject(p.project), [p.project]);
  const set = useCallback((patch: Partial<MinutesPrefs>) => { saveMinutesPrefs(patch); }, []);
  const choice = <T extends number>(label: string, value: T, options: readonly T[], fmt: (v: T) => string, on: (v: T) => void, key: string) =>
    <div className="taui-minutes-setting" data-minutes-setting={key}><span className="taui-minutes-label">{label}</span>
      <div className="locai-pill-group" role="radiogroup" aria-label={label}>{options.map(o => <button key={o} type="button" role="radio" aria-checked={o === value} className="locai-pill tai-pill-tertiary" onClick={() => on(o)}>{fmt(o)}</button>)}</div></div>;
  return (
    <section className="taui-minutes-settings" aria-label="Listening and minutes" data-tai-minutes-settings>
      <div className="taui-minutes-setting">
        <span className="taui-minutes-label">Take minutes</span>
        {live(s) ? <button type="button" className="locai-pill" onClick={() => void stopScribe()}>Stop taking minutes</button>
          : <button type="button" className="locai-pill tai-pill-primary" disabled={s.phase === 'writing'} title={s.phase === 'writing' ? 'The last minutes are still being written' : 'Start listen-only meeting capture (or say “TIA, take minutes”)'} onClick={() => void startScribe({ origin: 'tap' })}>Take minutes</button>}
      </div>
      <label className="taui-minutes-setting" data-minutes-setting="project"><span className="taui-minutes-label">Minutes project</span>
        <input value={project} maxLength={80} onChange={e => setProject(e.target.value)} onBlur={() => set({ project: project.trim() || 'Meetings' })} onKeyDown={e => { if (e.key === 'Enter') set({ project: project.trim() || 'Meetings' }); }} /></label>
      {choice('Keep raw transcripts for', p.transcriptRetentionDays, TRANSCRIPT_RETENTION_DAYS, retentionLabel, v => set({ transcriptRetentionDays: v }), 'retention')}
      <p className="tai-fine">Only raw meeting transcripts expire, in TIA’s own storage. Minutes, Projects, Hub and Gallery never do.</p>
      {/* v6.8.8 Gate C: these two switches are the shared Toggle (they were raw checkboxes); the same stored settings. */}
      {cloudAvailable ? <SettingRow data-minutes-setting="polish" label="Polish minutes with Apple Cloud"
          control={<Toggle label="Polish minutes with Apple Cloud" checked={p.polishWithAppleCloud} onChange={on => set({ polishWithAppleCloud: on })} />} />
        : <p className="tai-fine" data-minutes-setting="polish-hidden">Apple Cloud polish appears once your “TAI Cloud” shortcut is set up.</p>}
      <SettingRow data-minutes-setting="auto-notes" label="Also send new minutes to Apple Notes automatically"
        control={<Toggle label="Also send new minutes to Apple Notes automatically" checked={p.autoSendToNotes} onChange={on => set({ autoSendToNotes: on })} />} />
      {choice('Rolling summary every', p.rollingIntervalMin, ROLLING_INTERVAL_CHOICES, v => `${v} min`, v => set({ rollingIntervalMin: v }), 'interval')}
      {choice('Maximum scribing', p.maxHours, MAX_HOURS_CHOICES, v => `${v} h`, v => set({ maxHours: v }), 'max-hours')}
    </section>
  );
}

export { ProjectMinutesNote } from './ProjectMinutesNote';
