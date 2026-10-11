import type { ChatToolEvent } from '../types';
import { ToolDisclosure } from './ToolDisclosure';
import {AccountSection} from './AccountSection';
// ── components/WorkLogPanel.tsx (v5.2.2) ─────────────────────────────────────
//
// Earmark 9, shipped. Two rail sections: what the model has DONE this session,
// and what it REMEMBERS across them.
//
// Both are read-only surfaces over data that already exists — the log is a
// subscription to utils/workLog.ts, the memory list is a read of the same
// IndexedDB namespace the memory tool writes. Neither owns state, so neither
// can disagree with what actually happened, which is the entire point of a log.
//
// The rail, not the transcript: see the header of utils/workLog.ts for why.

import { useCallback, useEffect, useState } from 'react';
import {
  subscribeWorkLog, getWorkLog, clearWorkLog, type WorkLogEntry, type WorkLogKind,
} from '../utils/workLog';
import { listMemory, clearMemory, readMemory, MEMORY_ROOT } from '../utils/memoryTool';

const KIND_META: Record<WorkLogKind, { glyph: string; label: string }> = {
  proposal:   { glyph: '◇', label: 'Asked' },
  diagnostic: { glyph: '⚑', label: 'Diagnostic' },
  run:      { glyph: '◆', label: 'Ran' },
  declined: { glyph: '⊘', label: 'Declined' },
  failed:   { glyph: '✕', label: 'Failed' },
  memory:   { glyph: '❖', label: 'Memory' },
  round:    { glyph: '⟳', label: 'Round' },
  hosted:   { glyph: '☁', label: 'Hosted' },
};

function clock(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

/* v5.2.6 — display names and accents for the space that did the thing. The log
   is global by design (one flight recorder, not five) but it is READ in a
   per-space rail, so without attribution xAI's rail shows GPT's rows with
   nothing to say so. Ty could not tell who did what, which is the one job a log
   has. */
const SPACE_LABEL: Record<string, string> = {
  xai: 'Grok', gpt: 'GPT', openai: 'GPT', gemini: 'Gemini',
  kimi: 'Kimi', anthropic: 'Claude', claude: 'Claude',
};
const SPACE_HUE: Record<string, string> = {
  xai: '#6366f1', gpt: '#10a37f', openai: '#10a37f', gemini: '#4285f4',
  kimi: '#e11d48', anthropic: '#d97757', claude: '#d97757',
};

function Row({ e, ev }: { e: WorkLogEntry; ev?: ChatToolEvent }) {
  const [open, setOpen] = useState(false);
  const meta = KIND_META[e.kind];
  /* v6.0 — every row opens. Rows logged with only a title were disabled, so
     Ty could not read or share what a tool actually did. A row with no detail
     or result now shows its record: tool, model, timing, outcome. */
  const body = [e.detail, e.result].filter(Boolean).join('\n\n')
    || [e.tool && `tool: ${e.tool}`, e.model && `model: ${e.model}`, typeof e.ms === 'number' && `time: ${(e.ms / 1000).toFixed(2)}s`, typeof e.ok === 'boolean' && `ok: ${e.ok}`].filter(Boolean).join('\n');
  return (
    <div className={`wlog-row wlog-${e.kind}`}>
      <button
        type="button"
        className="wlog-head"
        onClick={() => body && setOpen(o => !o)}
        aria-expanded={body ? open : undefined}
        disabled={!body}
      >
        <span className="wlog-glyph" aria-hidden>{meta.glyph}</span>
        {e.provider && (
          <span
            className="wlog-who"
            style={{ ['--who' as string]: SPACE_HUE[e.provider] ?? 'var(--text-dimmer)' }}
            title={e.model ? `${SPACE_LABEL[e.provider] ?? e.provider} · ${e.model}` : undefined}
          >{SPACE_LABEL[e.provider] ?? e.provider}</span>
        )}
        <span className="wlog-title">{e.title}</span>
        <span className="wlog-meta">
          {typeof e.ms === 'number' && e.ms > 0 ? `${(e.ms / 1000).toFixed(1)}s · ` : ''}
          {clock(e.at)}
        </span>
      </button>
      {open && body && (
        <div className="wlog-body">
          {e.detail && <div className="wlog-sub">arguments</div>}
          {e.detail && <pre className="wlog-pre"><code>{e.detail}</code></pre>}
          {e.result && <div className="wlog-sub">result</div>}
          {e.result && <pre className="wlog-pre"><code>{e.result}</code></pre>}
          {!e.detail && !e.result && <div className="wlog-sub">record</div>}
          {!e.detail && !e.result && <pre className="wlog-pre"><code>{body}</code></pre>}
          {ev && <div data-inline-tool-evidence={ev.id}><ToolDisclosure events={[ev]} /></div>}
          <button type="button" className="btn btn-ghost" style={{ fontSize: 10, marginTop: 4 }}
            title="Copy this row as text"
            onClick={() => { void navigator.clipboard?.writeText(`${e.title}\n${body}`); }}>Copy</button>
        </div>
      )}
    </div>
  );
}

/** v5.2.8.1 — telemetry belongs in the rail, not in the bubble.
 *  "Tools sent with this request — transport:…" is a debug row (kind: hosted,
 *  no path, no result). Real operations stay: memory view/edit, add_note,
 *  generate_image, hosted web/code WITH a result. */
function isBubbleActivity(e: WorkLogEntry): boolean {
  if (e.kind === 'round' && /^Holding/i.test(e.title)) return false;
  if (e.kind !== 'hosted') return true;
  if (/Tools sent with this request|MCP servers attached|MCP server reported|No client tools sent/i.test(e.title)) {
    return false;
  }
  return !!(e.result || e.detail);
}

/**
 * v5.2.4 — THE OPERATIONS OF ONE TURN, IN THE TRANSCRIPT.
 *
 * Ty, after smoking the chaining demo: the operations should each be on their
 * own line the way the desktop apps show them, and — the sharper point — he
 * could not tell whether Claude had actually written a memory file or was
 * narrating that it had. Prose from a model is not evidence about the world.
 * These rows are: they are emitted by the code that performed the operation, so
 * a line here means it happened, and a memory write shows its PATH.
 *
 * Still not message content (C4.4): this reads the work log by turn id, so
 * nothing is added to what gets replayed and re-billed on the next turn.
 */
export function TurnActivity({ turn, entries, from, to, evidence }: {
  turn: string;
  /** v6.8.2.2 Lane C2 — the message's immutable tool events; a row linked by `evidenceId` renders its evidence in place. */
  evidence?: ChatToolEvent[];
  entries?: WorkLogEntry[];
  /** v5.2.8 — render only the rows that happened between these two points in
   *  the reply, so the transcript reads in the order things occurred. Omit
   *  both for every row, which is what the rail and older callers want. */
  from?: number;
  to?: number;
}) {
  const [, bump] = useState(0);
  useEffect(() => subscribeWorkLog(() => bump(n => n + 1)), []);
  const rows = entries ?? getWorkLog();
  const visible = rows
    .filter(e => e.turn === turn)
    .filter(e => from === undefined || ((e.at_len ?? 0) >= from && (e.at_len ?? 0) < (to ?? Infinity)))
    .filter(e => from === undefined ? true : isBubbleActivity(e))
    .slice()
    .reverse();
  if (!visible.length) return null;
  return (
    <div className="turnact">
      {visible.map(e => <Row key={e.id} e={e} ev={e.evidenceId ? evidence?.find(x => x.id === e.evidenceId) : undefined} />)}
    </div>
  );
}

/** The offsets at which this turn's rows fired, in order — the cut points the
 *  transcript splits its text on. Telemetry does not cut the reply. */
export function activityOffsets(turn: string, entries: WorkLogEntry[] = getWorkLog()): number[] {
  const seen = new Set<number>();
  for (const e of entries) {
    if (e.turn === turn && isBubbleActivity(e)) seen.add(e.at_len ?? 0);
  }
  return [...seen].sort((a, b) => a - b);
}

/**
 * v5.2.7.2 — the log as a full card for the Account board. Ty: "it's massive
 * from just running the smoke tests" — in a rail 272px wide that is true of any
 * honest record. Here it has the room, and it opens expanded because a page you
 * navigated to in order to read something should not need a second click.
 */
/**
 * ⚠️ v5.3.2 — A SPACE IS NOT ALWAYS ONE PROVIDER.
 *
 * `provider?: string` was written when only chat pages had a work log, and one
 * page really was one provider. Compare is FIVE, and it stamps each row with the
 * pane that produced it — so `CompareAccount` asking for `provider="xai"`
 * filtered five providers' rows down to one space that happens to be named
 * there, and the panel read "Nothing yet" on a page full of activity. The
 * Roundtable has the same shape and nobody had looked yet.
 *
 * A string still works and means what it always meant.
 */
export type WorkLogScope = string | string[];

function inScope(entry: { provider?: string }, scope?: WorkLogScope): boolean {
  if (!scope) return true;
  // A row with no provider belongs to whoever is looking — it is app-level.
  if (!entry.provider) return true;
  return Array.isArray(scope) ? scope.includes(entry.provider) : entry.provider === scope;
}

/* ⚠️ v5.4.0 — I GUESSED WRONG ABOUT WHY THE LOG WAS CRUSHED, TWICE.
   v5.3.2.1 padded `.wlog-full`, which IS emitted here — so that half applied and
   the account page was already fine. What Ty reported was the RAIL, which uses
   `WorkLogPanel` on its own and was left deliberately dense by that same build's
   comment. "Deliberately dense" turned out to mean "unreadable".
   The padding is on `.wlog-row` for everyone now; `.wlog-full` keeps only the
   taller scroll box, because the account page has the room and the rail does not. */
export function WorkLogCard({ provider }: { provider?: WorkLogScope }) {
  return (
    <AccountSection className="wlog-full" title="Work log">
      {/* v6.1.1 — the panel below states this itself, so the card said it
          twice in two slightly different wordings (Ty's screenshot). One
          writer per fact, including sentences. */}
      <div style={{ marginTop: 10 }}>
        <WorkLogPanel provider={provider} startOpen />
      </div>
    </AccountSection>
  );
}

export function WorkLogPanel(
  { provider, startOpen, archivedEntries = [] }: { provider?: WorkLogScope; startOpen?: boolean; archivedEntries?: WorkLogEntry[] } = {},
) {
  const [, bump] = useState(0);
  useEffect(() => subscribeWorkLog(() => bump(n => n + 1)), []);
  const [open, setOpen] = useState(!!startOpen);
  /* v5.2.6 — this space by default, everything on request. The log is one
     recorder for the whole app, but a rail is a per-space surface: showing five
     providers' rows there without saying so is how "who did what" became
     unanswerable. Default narrow, toggle wide — the opposite would bury the
     rows you came for. */
  const [allSpaces, setAllSpaces] = useState(false);
  const live = getWorkLog();
  const known = new Set(live.map(e => e.id));
  const all = [...live, ...archivedEntries.filter(e => !known.has(e.id))]
    .sort((a, b) => b.at - a.at);
  const mine = provider ? all.filter(e => inScope(e, provider)) : all;
  const entries = allSpaces ? all : mine;
  const elsewhere = all.length - mine.length;

  return (
    <div className="wlog">
      <button type="button" className="wlog-section" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span className="field-label" style={{ margin: 0 }}>Work log</span>
        <span className="wlog-count">{entries.length}</span>
        <span className="wlog-caret" aria-hidden>{open ? '▾' : '▸'}</span>
      </button>

      {open && (
        <>
          <p className="wlog-note">
            Every tool this session: what was asked for, what you allowed, what came back.
            Kept out of the conversation on purpose — text in the transcript is re-sent, and
            re-billed, on every later turn.
          </p>
          {!entries.length && (
            <p className="wlog-empty">Nothing yet. Ask a model to do something and it lands here.</p>
          )}
          <div className="wlog-list">
            {entries.map(e => <Row key={e.id} e={e} />)}
          </div>
          {!!elsewhere && (
            <button
              className="btn btn-ghost wlog-clear"
              onClick={() => setAllSpaces(a => !a)}
            >{allSpaces ? 'Only this space' : `Show ${elsewhere} from other spaces`}</button>
          )}
          {!!entries.length && (
            <button className="btn btn-ghost wlog-clear" onClick={clearWorkLog}>Clear log</button>
          )}
        </>
      )}
    </div>
  );
}

export function MemoryPanel({ enabled }: { enabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<Array<{ path: string; chars: number }>>([]);
  const [preview, setPreview] = useState<{ path: string; body: string } | null>(null);
  const [confirming, setConfirming] = useState(false);

  const refresh = useCallback(() => { void listMemory().then(setFiles); }, []);
  // The log fires on every memory write, so the list follows the store without
  // polling it — one bus, two subscribers.
  useEffect(() => subscribeWorkLog(refresh), [refresh]);
  useEffect(() => { if (open) refresh(); }, [open, refresh]);

  const total = files.reduce((n, f) => n + f.chars, 0);

  return (
    <div className="wlog">
      <button type="button" className="wlog-section" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <span className="field-label" style={{ margin: 0 }}>Memory</span>
        <span className="wlog-count">{files.length}</span>
        <span className="wlog-caret" aria-hidden>{open ? '▾' : '▸'}</span>
      </button>

      {open && (
        <>
          <p className="wlog-note">
            {enabled
              ? <>Claude keeps notes under <code>{MEMORY_ROOT}</code> and reads them back in later
                  conversations. They live in this browser only, on this machine, and never reach
                  a provider except as text Claude chooses to quote.</>
              : <>Off. Switch <b>Memory</b> on above to let Claude keep notes between
                  conversations. Anything already stored stays here until you clear it.</>}
          </p>

          {!files.length && <p className="wlog-empty">No memory files.</p>}

          <div className="wlog-list">
            {files.map(f => (
              <div key={f.path} className="wlog-row">
                <button
                  type="button"
                  className="wlog-head"
                  onClick={() => {
                    if (preview?.path === f.path) { setPreview(null); return; }
                    void readMemory(f.path).then(body => setPreview({ path: f.path, body }));
                  }}
                >
                  <span className="wlog-glyph" aria-hidden>❖</span>
                  <span className="wlog-title">{f.path.replace(`${MEMORY_ROOT}/`, '')}</span>
                  <span className="wlog-meta">{f.chars.toLocaleString()} ch</span>
                </button>
                {preview?.path === f.path && (
                  <div className="wlog-body">
                    <pre className="wlog-pre"><code>{preview.body}</code></pre>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* ⚠️ v5.2.4 — MEMORY IS FREE TO STORE AND NOT FREE TO READ.
              I called it a no-cost tool in 5.2.2 and Ty was right to push: a
              file the model views at the start of a task is input tokens on
              that turn, and on every turn that views it again. The store cannot
              spend money by itself, but it raises the floor of every
              conversation that reads it — so the size is stated in the unit
              that bills, not just in characters. ~4 characters per token is the
              usual English approximation and is close enough to be useful and
              honest about being an estimate. */}
          {!!files.length && (
            <p className="wlog-note" style={{ marginTop: 8 }}>
              Roughly <b>{Math.round(total / 4).toLocaleString()} tokens</b> if a model reads
              all of it — about <b>${((total / 4) * 3 / 1_000_000).toFixed(4)}</b> per turn at
              mid-tier input rates. It only reads what it opens, but a large store makes
              every task that consults it more expensive.
            </p>
          )}
          {!!files.length && (
            <div className="wlog-foot">
              <span className="wlog-meta">{total.toLocaleString()} characters</span>
              {confirming ? (
                <span style={{ display: 'flex', gap: 6 }}>
                  <button
                    className="btn btn-ghost wlog-danger"
                    onClick={() => {
                      void clearMemory().then(() => { setConfirming(false); setPreview(null); refresh(); });
                    }}
                  >Erase everything</button>
                  <button className="btn btn-ghost" onClick={() => setConfirming(false)}>Keep</button>
                </span>
              ) : (
                <button className="btn btn-ghost" onClick={() => setConfirming(true)}>Clear memory</button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
