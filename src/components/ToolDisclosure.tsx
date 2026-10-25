import { useEffect, useRef, useState } from 'react';
import type { ChatToolEvent } from '../types';

// ── Tool disclosure (v4.3.8) ─────────────────────────────────────────────────
// What a hosted tool actually did, shown as a collapsed chip that expands.
//
// This replaces markdown that utils/api.ts used to concatenate into the message
// text. That approach had three separate costs: it could not be styled, it
// could not be collapsed, and — because a chat replays its transcript on every
// turn — it was re-billed as input tokens for the rest of the conversation.
// These events live on the message as structured data and are never serialised
// onto the wire, so the richer UI is strictly cheaper than the dump it replaces.

const TOOL_META: Record<ChatToolEvent['tool'], { glyph: string; label: string }> = {
  file_search:      { glyph: '▤', label: 'File search' },
  web_search:       { glyph: '🌐', label: 'Web search' },
  x_search:         { glyph: '𝕏',  label: 'X search' },
  code_interpreter: { glyph: '</>', label: 'Code interpreter' },
  image_generation: { glyph: '🖼',  label: 'Image generation' },
  function_call:    { glyph: '⚙',  label: 'Function call' },
};

function hostOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

/** Original provider HTML stays untouched. Scripts remain disabled; same-origin permits read-only sizing. */
function SearchSuggestions({html}: {html:string}) {
  const [height,setHeight]=useState(64);
  const observer=useRef<ResizeObserver|null>(null);
  useEffect(()=>()=>observer.current?.disconnect(),[]);
  return <iframe title="Google Search suggestions" data-search-suggestions
    sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcDoc={html}
    onLoad={event=>{
      observer.current?.disconnect();
      const body=event.currentTarget.contentDocument?.body;if(!body)return;
      const measure=()=>{const next=Math.max(40,Math.min(320,Math.ceil(body.getBoundingClientRect().height)+16));setHeight(old=>old===next?old:next);};
      measure();if(typeof ResizeObserver!=='undefined'){observer.current=new ResizeObserver(measure);observer.current.observe(body);}
    }} style={{width:'100%',height,border:0,marginTop:4}} />;
}

function Row({ ev }: { ev: ChatToolEvent }) {
  const [open, setOpen] = useState(false);
  const meta = TOOL_META[ev.tool];
  const hasBody = !!(ev.code || ev.output || ev.links?.length || ev.suggestionsHtml?.length || ev.status || ev.tool === 'web_search');
  const suggestions = ev.suggestionsHtml?.filter(Boolean) ?? [];
  const downloadEvidence = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(ev, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'LocAI-tool-evidence.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="tool-disclosure">
      <button
        type="button"
        className="tool-disclosure-head"
        onClick={() => hasBody && setOpen(o => !o)}
        aria-expanded={hasBody ? open : undefined}
        disabled={!hasBody}
      >
        <span className="tool-disclosure-glyph" aria-hidden>{meta.glyph}</span>
        <span className="tool-disclosure-label">{meta.label}</span>
        <span className="tool-disclosure-title">{ev.title}</span>
        {hasBody && <span className="tool-disclosure-caret" aria-hidden>{open ? '▾' : '▸'}</span>}
      </button>

      {open && hasBody && (
        <div className="tool-disclosure-body">
          {ev.tool === 'web_search' && !ev.links?.length && <p className="tool-disclosure-sub">No citation URLs returned by the provider.</p>}
          {ev.status && <div className="tool-disclosure-sub">Status · {ev.status}</div>}
          {ev.code && (
            <>
              <div className="tool-disclosure-sub">{ev.language ?? 'code'}</div>
              <pre className="tool-disclosure-pre"><code>{boundPreview(ev.code)}</code></pre>
            </>
          )}
          {ev.output && (
            <>
              <div className="tool-disclosure-sub">output</div>
              <pre className="tool-disclosure-pre" data-tool-preview><code>{boundPreview(ev.output)}</code></pre>
              {ev.output.length > TOOL_PREVIEW_CHARS && <div className="tool-disclosure-sub" data-tool-preview-more>{ev.output.length - TOOL_PREVIEW_CHARS} more characters not shown in the transcript preview (the receipt keeps the full output).</div>}
            </>
          )}
          {((ev.output?.length ?? 0) > TOOL_PREVIEW_CHARS || (ev.code?.length ?? 0) > TOOL_PREVIEW_CHARS) && <button type="button" className="ph-link" data-tool-full-evidence onClick={downloadEvidence}>Download full tool evidence</button>}
          {!!ev.links?.length && (
            <ol className="tool-disclosure-links">
              {ev.links.map((u, i) => (
                <li key={i}>
                  <a href={u} target="_blank" rel="noreferrer noopener">{hostOf(u)}</a>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
      {suggestions.map((html, i) => (
        <SearchSuggestions key={i} html={html} />
      ))}
    </div>
  );
}

/* v6.7.9.2 §9 (CP-11) — the transcript preview is bounded centrally by presentation, never by provider
   luck. Canonical events/receipts are not modified; only the rendered preview is bounded. */
export const TOOL_PREVIEW_CHARS = 2000;
export function boundPreview(text: string): string { return text.length > TOOL_PREVIEW_CHARS ? text.slice(0, TOOL_PREVIEW_CHARS) + '…' : text; }

export function ToolDisclosure({ events }: { events?: ChatToolEvent[] }) {
  if (!events?.length) return null;
  return (
    <div className="tool-disclosure-stack">
      {events.map(ev => <Row key={ev.id} ev={ev} />)}
    </div>
  );
}
