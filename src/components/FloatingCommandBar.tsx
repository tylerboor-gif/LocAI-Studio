import { ProviderError } from './ProviderError';
import React, { useRef, useState, useEffect, type ReactNode } from 'react';
import { useAutoGrow } from '../hooks/useAutoGrow';
import { CollectionSlot } from './CollectionSlot';
import { PromptDrawerChip, useControlsSlot, useSlashPalette, BASE_SLASH_COMMANDS, type SlashCommand } from './PromptDrawer';
import { createPortal } from 'react-dom';

/* v5.4.0 — clicking the pill's padding focuses the field, so the whole pill is a
   click target instead of just the text box. Guarded so a click on a button,
   link or the field itself behaves normally. */
function focusComposer(e: React.MouseEvent<HTMLDivElement>) {
  const el = e.target as HTMLElement;
  if (el.closest('button, a, select, textarea, input')) return;
  const ta = e.currentTarget.querySelector('textarea, input[type="text"]') as HTMLElement | null;
  if (!ta) return;
  e.preventDefault();
  ta.focus();
}


interface Props {
  /** Prompt textarea value */
  prompt: string;
  onPromptChange: (value: string) => void;
  secondaryPrompt?: string;
  onSecondaryPromptChange?: (value: string) => void;
  secondaryPlaceholder?: string;
  onSaveSecondaryPrompt?: () => void;
  onSubmit: () => void;
  submitDisabled?: boolean;
  submitLoading?: boolean;
  /** Chip controls row — model selector, aspect, resolution, count etc. */
  chips?: ReactNode;
  /** Cost hint on the right of chip row */
  costHint?: string;
  /** v4.3.2: commands offered when the composer starts with "/". */
  slashCommands?: SlashCommand[];
  /** Placeholder for the prompt input */
  placeholder?: string;
  /** Extra icon buttons at the start of the prompt row (e.g. 📎 attach) */
  promptPrefix?: ReactNode;
  /** Save prompt button */
  onSavePrompt?: () => void;
  /** Optional custom submit button label (default: Generate) */
  submitLabel?: string;
  /** Prominent error banner shown above the prompt row (e.g. API 4xx errors) */
  errorText?: string;
  /** Jobs from THIS tab currently in the generation queue (running + pending) */
  queuedCount?: number;
  /** v3.9.2: abort the in-flight request. Cloud tabs had this before they moved
   *  onto this bar; it must not be lost in the migration. */
  onCancel?: () => void;
}

/**
 * FloatingCommandBar — bottom-pinned prompt + controls, matches welcome screen aesthetic.
 *
 * Two rows:
 *   Row 1: prompt input (sparkles icon left, submit button right)
 *   Row 2: control chips (pill-shaped, wrap) + cost hint
 */
export function FloatingCommandBar({
  prompt, onPromptChange, onSubmit,
  secondaryPrompt, onSecondaryPromptChange, secondaryPlaceholder = 'Negative prompt (optional)', onSaveSecondaryPrompt,
  submitDisabled, submitLoading,
  chips, costHint, slashCommands,
  placeholder = 'Describe what you want to create…',
  promptPrefix,
  onSavePrompt,
  submitLabel,
  errorText,
  queuedCount = 0,
  onCancel,
}: Props) {
  // v4.2: mirror this page's controls into the settings rail. Same elements,
  // same page state — a portal, not a copy.
  const hostRef = useRef<HTMLDivElement>(null);
  const railSlot = useControlsSlot(hostRef);

  // v4.3.2 slash palette. Commands are supplied by the page; the bar owns only
  // the interaction, so a page that offers none simply never opens it.
  const slash = useSlashPalette(prompt, slashCommands ?? BASE_SLASH_COMMANDS);
  const [slashIndex, setSlashIndex] = useState(0);
  const [savedFlash, setSavedFlash] = useState(false);
  useEffect(() => {
    if (!savedFlash) return;
    const t = window.setTimeout(() => setSavedFlash(false), 1600);
    return () => window.clearTimeout(t);
  }, [savedFlash]);
  useEffect(() => { setSlashIndex(0); }, [slash.query, slash.open]);
  const pickSlash = (cmd: SlashCommand) => {
    const next = cmd.run(prompt);
    onPromptChange(next === null ? '' : next);
  };

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const secondaryRef = useRef<HTMLTextAreaElement>(null);

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // The palette owns the keyboard while it is open, or Enter would send "/img"
    // to the model as a message instead of running the command.
    if (slash.open && slash.matches.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex(i => (i + 1) % slash.matches.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex(i => (i - 1 + slash.matches.length) % slash.matches.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        pickSlash(slash.matches[Math.min(slashIndex, slash.matches.length - 1)]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        onPromptChange('');
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey && !submitDisabled) {
      e.preventDefault();
      onSubmit();
    }
  }

  // Grow/shrink the textarea to fit its content on every change — including when the
  // value is set programmatically (injected prompts) or when text wraps to a new line.
  // v4.8 — the original implementation, now the shared hook.
  useAutoGrow(textareaRef, prompt, 160);
  useAutoGrow(secondaryRef, secondaryPrompt ?? '', 110);

  return (
    <>
    {slash.open && slash.matches.length > 0 && (
      <div className="slash-palette" role="listbox" aria-label="Commands">
        {slash.matches.map((c, i) => (
          <button
            key={c.id}
            role="option"
            aria-selected={i === slashIndex}
            className={`slash-item ${i === slashIndex ? 'on' : ''}`}
            onMouseEnter={() => setSlashIndex(i)}
            onClick={() => pickSlash(c)}
          >
            <span className="slash-cmd">/{c.id}</span>
            <span className="slash-label">{c.label}</span>
            <span className="slash-hint">{c.hint}</span>
          </button>
        ))}
      </div>
    )}
    <div ref={hostRef} className="chat-composer-pill" data-tai-avoid onMouseDown={focusComposer} style={{
      padding: 12,
    }}>
      {/* Prominent error banner — stands out from the quiet chip row so API
          rejections (e.g. 400/422) are impossible to miss. */}
      {errorText && (
        <div style={{
          display: 'flex', alignItems: 'flex-start', gap: 8,
          background: 'rgba(220, 38, 38, 0.12)',
          border: '1px solid rgba(220, 38, 38, 0.4)',
          color: 'var(--red, #dc2626)',
          borderRadius: 12,
          padding: '9px 12px',
          margin: '0 0 8px',
          fontSize: 12,
          fontWeight: 500,
          lineHeight: 1.45,
        }}>
          <span style={{ fontSize: 14, flexShrink: 0 }}>⚠</span>
          {/* v6.4.4 (§8.1) — summary plus disclosure. A raw provider payload
              used to fill this banner and push the composer controls off
              screen, so the error hid the thing you needed to react to it.
              Nothing is discarded: the payload, request id and status are one
              click away and scroll inside their own box. */}
          <span style={{ minWidth: 0, flex: 1 }}><ProviderError message={errorText} /></span>
        </div>
      )}
      {/* Row 1: prompt input */}
      <div style={{
        display: 'flex', alignItems: 'flex-start', gap: 10,
        padding: '4px 8px 8px',
      }}>
        <span style={{
          fontSize: 15, color: 'var(--text-dimmer)',
          paddingTop: 6, flexShrink: 0,
        }}>✦</span>
        {promptPrefix}
        <textarea
          ref={textareaRef}
          value={prompt}
          onChange={e => onPromptChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          rows={1}
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            resize: 'none',
            fontSize: 13,
            color: 'var(--text)',
            fontFamily: 'var(--font-sans)',
            lineHeight: 1.5,
            padding: '5px 0',
            minHeight: 22,
            maxHeight: 160,
            overflowY: 'auto',
            boxShadow: 'none',
          }}
          onInput={e => {
            const t = e.currentTarget;
            t.style.height = 'auto';
            t.style.height = Math.min(160, t.scrollHeight) + 'px';
          }}
        />
      </div>
      {secondaryPrompt !== undefined && onSecondaryPromptChange && (
        <div className="fcb-secondary-prompt">
          <span aria-hidden>−</span>
          <textarea
            ref={secondaryRef}
            value={secondaryPrompt}
            onChange={e => onSecondaryPromptChange(e.target.value)}
            placeholder={secondaryPlaceholder}
            rows={1}
          />
          {onSaveSecondaryPrompt && secondaryPrompt.trim() && (
            <button type="button" className="fcb-save fcb-save-negative" onClick={onSaveSecondaryPrompt} title="Save this negative prompt for this tab">💾 Save negative</button>
          )}
        </div>
      )}
      {/* v4.2.1: ONE control row. Collections sits with the other options rather
          than on a line of its own, and the submit button anchors the opposite
          end with the cost estimate seated beneath it. Two rows meant the eye
          had to cross the bar twice to find out what a generation would cost. */}
      <div className="fcb-controls">
        <div className="fcb-controls-left">
        <CollectionSlot />
        <PromptDrawerChip />
        {chips}
        {onSavePrompt && prompt.trim() && (
          /* v4.3.3: this was painted in --text-dimmer permanently, which is the
             app's disabled colour, and clicking it gave no feedback — so a
             working button looked broken and a successful save looked like
             nothing had happened. It now reads as live and confirms itself. */
          <button
            onClick={() => { onSavePrompt(); setSavedFlash(true); }}
            title="Save this prompt to the library for this tab"
            className={`fcb-save ${savedFlash ? 'saved' : ''}`}
          >{savedFlash ? '✓ Saved' : '💾 Save prompt'}</button>
        )}
        </div>
        <div className="fcb-controls-right">
        <div className="fcb-controls-actions">
        {queuedCount > 0 && (
          <span
            title={`${queuedCount} generation${queuedCount === 1 ? '' : 's'} from this tab in the queue`}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0,
              background: 'var(--accent-bg, var(--bg3))', color: 'var(--accent-text, var(--text-dim))',
              borderRadius: 999, padding: '3px 9px', fontSize: 10.5, fontWeight: 600,
            }}
          >⧗ {queuedCount}</span>
        )}
        {onCancel && submitLoading && (
          <button
            onClick={onCancel}
            title="Abort the in-flight request"
            style={{
              background: 'transparent', border: 'none', cursor: 'pointer',
              color: 'var(--red, #dc2626)', fontSize: 12, padding: '5px 8px',
              flexShrink: 0, borderRadius: 6, lineHeight: 1,
            }}
          >✕ Cancel</button>
        )}
        <button
          onClick={onSubmit}
          disabled={submitDisabled}
          title={submitLabel ?? 'Generate (Enter)'}
          style={{
            background: submitDisabled ? 'var(--bg3)' : 'var(--accent)',
            border: 'none',
            width: submitLabel ? 'auto' : 32,
            padding: submitLabel ? '0 14px' : 0,
            height: 32,
            borderRadius: submitLabel ? 999 : '50%',
            color: submitDisabled ? 'var(--text-dimmer)' : 'var(--accent-contrast)',
            cursor: submitDisabled ? 'not-allowed' : 'pointer',
            fontSize: submitLabel ? 12 : 15,
            fontWeight: 500,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: 5, flexShrink: 0,
            transition: 'background 0.15s',
          }}
        >
          {submitLoading ? (
            <span style={{ fontSize: 11 }}>…</span>
          ) : submitLabel ? (
            <>
              <span>{submitLabel}</span>
              <span>↑</span>
            </>
          ) : (
            <span>↑</span>
          )}
        </button>
        </div>
        {costHint && <span className="fcb-cost">{costHint}</span>}
        </div>
      </div>
    </div>
      {railSlot && createPortal(
        <div className="rail-controls" data-controls-mirror>
          <div className="rail-controls-head">Controls</div>
          <div className="rail-controls-chips">{chips}</div>
          {costHint && <div className="rail-controls-cost">{costHint}</div>}
        </div>,
        railSlot,
      )}
    </>
  );
}
