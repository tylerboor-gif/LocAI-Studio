import { useState } from 'react';

/* ── ProviderError (v6.4.4 §8.1) ─────────────────────────────────────────────
   A raw provider payload could fill the whole composer area — so the controls
   you need in order to react to the error were pushed off-screen BY the error.
   The owner's Qwen 403 was a paragraph where the useful part was four words.

   Summary line stays short and names the stage and status. The full payload is
   one click away, scrolls inside its own box, and is never discarded: a
   request id or an exact provider code is the thing that resolves the next
   question, and throwing it away to save space would cost another paid call. */

export interface ProviderErrorProps {
  /** The full message, typically from `describeStageFailure`. */
  message: string;
}

/** Split a staged failure into its headline and the rest. */
export function splitProviderError(message: string): { summary: string; detail: string; code?: string } {
  const text = (message ?? '').trim();
  if (!text) return { summary: 'The request failed.', detail: '' };

  // `describeStageFailure` ends with a bracketed fact list; it is the detail.
  const bracket = text.lastIndexOf(' [');
  const head = bracket > 0 ? text.slice(0, bracket) : text;
  const facts = bracket > 0 ? text.slice(bracket + 2, text.length - 1) : '';

  const status = /\bHTTP (\d{3})\b/.exec(text)?.[1]
    ?? /\b(\d{3})\b/.exec(facts)?.[1];
  // First sentence is the headline; the rest is supporting detail.
  const firstStop = head.search(/\.\s/);
  const summary = firstStop > 0 ? head.slice(0, firstStop + 1) : head;
  const rest = firstStop > 0 ? head.slice(firstStop + 1).trim() : '';
  const detail = [rest, facts].filter(Boolean).join('\n\n');
  return { summary, detail, code: status };
}

export function ProviderError({ message }: ProviderErrorProps) {
  const [open, setOpen] = useState(false);
  const { summary, detail, code } = splitProviderError(message);
  return (
    <div className="provider-error" role="alert">
      <div className="provider-error-summary">
        <span>{summary}</span>
        {code && <span className="provider-error-code">HTTP {code}</span>}
        {detail && (
          <button type="button" className="provider-error-toggle" aria-expanded={open} onClick={() => setOpen(v => !v)}>
            {open ? 'Hide detail' : 'Show detail'}
          </button>
        )}
      </div>
      {open && detail && <pre className="provider-error-detail">{detail}</pre>}
    </div>
  );
}
