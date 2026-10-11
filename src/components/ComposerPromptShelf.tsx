import { useState, useRef, useEffect } from 'react';
import type { SavedSystemPrompt } from '../types';

// ── Composer prompt shelf (v4.6) ─────────────────────────────────────────────
// Saved prompts have lived in the settings rail since they were added, which is
// the right home for MANAGING them and the wrong one for USING them: the rail
// is a different column from the box you are typing in, and often closed.
//
// This is the quick-access half — a popover on the composer that loads a saved
// prompt into the box in one click. Deliberately read-only: naming, saving and
// deleting stay in the rail, so there is one place that owns the list and one
// place that reaches for it.
//
// A prompt saved with an answer shape (v4.6) restores BOTH. Loading the words
// without the form would give you half a setup and no sign the other half was
// missing.

export function ComposerPromptShelf({ prompts, onLoad, disabled, content, count }: {
  prompts: SavedSystemPrompt[];
  /** Receives the prompt text and, when present, its saved answer shape. */
  onLoad: (p: SavedSystemPrompt) => void;
  disabled?: boolean;
  /**
   * v5.2.5.1 — the real prompt library, rendered inside this popover instead of
   * the simple list. The chip, the outside-click handling and the placement are
   * this component's; the CONTENTS become the same shelf every generative tab
   * has, so edit, delete, versions and send-to-tab arrive on chat and code tabs
   * without a second implementation to keep in step.
   */
  content?: React.ReactNode;
  /** Chip count when `content` supplies its own list. */
  count?: number;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const hostRef = useRef<HTMLDivElement | null>(null);

  // Close on outside click and on Escape. Both, because a popover that only
  // handles one of them is the kind of half-finished interaction that makes an
  // app feel cheap.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (hostRef.current && !hostRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // With `content` the popover has its own contents and its own emptiness to
  // report; only the plain list hides itself when there is nothing to show.
  if (!content && !prompts.length) return null;

  const needle = q.trim().toLowerCase();
  const shown = needle
    ? prompts.filter(p => p.name.toLowerCase().includes(needle) || p.content.toLowerCase().includes(needle))
    : prompts;

  return (
    <div ref={hostRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        title="Your saved prompts"
        style={{
          fontSize: 11, padding: '4px 9px', borderRadius: 999,
          border: '1px solid var(--border)', background: 'var(--bg3)',
          color: 'var(--text-dim)', cursor: disabled ? 'not-allowed' : 'pointer',
          display: 'inline-flex', alignItems: 'center', gap: 5,
        }}
      >
        <span aria-hidden>📁</span> Prompts
        <span style={{ color: 'var(--text-dimmer)', fontSize: 10 }}>{count ?? prompts.length}</span>
      </button>

      {open && content && (
        <div
          style={{
            position: 'absolute', bottom: 'calc(100% + 7px)', left: 0, zIndex: 40,
            /* Wider than the simple list: the library carries names, actions and
               version controls on one row, and 320px folds them onto four. */
            width: 420, maxHeight: 460, overflowY: 'auto',
            padding: 9, borderRadius: 12,
            background: 'var(--bg2)', border: '1px solid var(--border)',
            boxShadow: '0 20px 48px -16px rgba(0,0,0,.55)',
          }}
        >
          {content}
        </div>
      )}

      {open && !content && (
        <div
          role="listbox"
          style={{
            position: 'absolute', bottom: 'calc(100% + 7px)', left: 0, zIndex: 40,
            width: 320, maxHeight: 320, overflowY: 'auto',
            padding: 7, borderRadius: 12,
            background: 'var(--bg2)', border: '1px solid var(--border)',
            boxShadow: '0 20px 48px -16px rgba(0,0,0,.55)',
          }}
        >
          <input
            autoFocus
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Filter…"
            aria-label="Filter saved prompts"
            style={{
              width: '100%', fontSize: 11.5, padding: '5px 8px', marginBottom: 6,
              borderRadius: 7, border: '1px solid var(--border)',
              background: 'var(--bg)', color: 'var(--text)',
            }}
          />

          {shown.length === 0 && (
            <div style={{ fontSize: 11, color: 'var(--text-dimmer)', padding: '8px 6px' }}>
              Nothing matches "{q}".
            </div>
          )}

          {shown.map(p => (
            <button
              key={p.id}
              role="option"
              aria-selected={false}
              onClick={() => { onLoad(p); setOpen(false); setQ(''); }}
              style={{
                display: 'block', width: '100%', textAlign: 'left',
                padding: '7px 9px', borderRadius: 8, marginBottom: 3,
                background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text)',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg3)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 600 }}>
                {p.name}
                {p.schemaDraft && (
                  <span
                    title="Saved with an answer shape — loading this restores both"
                    style={{
                      fontSize: 8.5, fontFamily: 'var(--font-mono)', letterSpacing: '.08em',
                      padding: '1px 5px', borderRadius: 999,
                      background: 'var(--accent-bg)', color: 'var(--accent-text)',
                    }}
                  >SHAPE</span>
                )}
              </span>
              <span style={{
                display: 'block', fontSize: 10.5, color: 'var(--text-dimmer)',
                marginTop: 2, lineHeight: 1.4,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>{p.content}</span>
            </button>
          ))}

          <div style={{
            fontSize: 10, color: 'var(--text-dimmer)', padding: '6px 6px 2px',
            borderTop: '1px solid var(--border)', marginTop: 4, lineHeight: 1.45,
          }}>
            Save and rename these in the settings rail.
          </div>
        </div>
      )}
    </div>
  );
}
