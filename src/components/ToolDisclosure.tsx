import { useCallback, useRef, useState } from 'react';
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

/** Fit the outer viewport to painted text/widgets. Never edit provider DOM, styles or HTML. */
function SearchSuggestions({html}: {html:string}) {
  const [size,setSize]=useState({width:320,height:64,bounded:false});
  const observer=useRef<ResizeObserver|null>(null);
  const mounted=useCallback((frame:HTMLIFrameElement|null)=>{if(!frame)return;return()=>observer.current?.disconnect();},[]);
  return <span className="search-suggestion-fragment">
    <iframe ref={mounted} title="Google Search suggestions" data-search-suggestions
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcDoc={html}
      onLoad={event=>{
        observer.current?.disconnect();
        const frame=event.currentTarget,doc=frame.contentDocument,body=doc?.body,group=frame.closest('.tool-search-suggestions');if(!doc||!body||!group){setSize({width:320,height:160,bounded:true});return;}
        const measure=()=>{
          const maximum=Math.max(48,Math.min(640,group.getBoundingClientRect().width));
          // Probe only the outer viewport, including after a hidden conversation becomes visible.
          const previousWidth=frame.style.width;frame.style.width=`${maximum}px`;
          const rects:DOMRect[]=[];
          const walker=doc.createTreeWalker(body,4);let node:Node|null;let visited=0;
          while((node=walker.nextNode())&&visited++<3000&&rects.length<4000){
            if(!node.textContent?.trim()||node.parentElement?.closest('style,script,noscript'))continue;
            const range=doc.createRange();range.selectNodeContents(node);for(const r of range.getClientRects()){if(r.width>0&&r.height>0)rects.push(r);if(rects.length>=4000)break;}
          }
          for(const element of Array.from(body.querySelectorAll('a,button,img,svg,input,canvas,[role="link"]')).slice(0,500)){
            const r=element.getBoundingClientRect();if(r.width&&r.height)rects.push(r);
          }
          const style=frame.contentWindow?.getComputedStyle(body),px=(value?:string)=>parseFloat(value??'')||0;
          const horizontal=px(style?.marginLeft)+px(style?.marginRight)+px(style?.paddingLeft)+px(style?.paddingRight)+8;
          const natural=rects.length?Math.ceil(Math.max(...rects.map(r=>r.right))-Math.min(...rects.map(r=>r.left))+horizontal):320;
          const unmeasured=!rects.length||visited>=3000||rects.length>=4000;
          const fitted=Math.max(48,Math.min(maximum,unmeasured?320:natural));frame.style.width=`${fitted}px`;
          const bottom=rects.length?Math.max(...rects.map(r=>r.bottom)):body.getBoundingClientRect().bottom;
          const height=Math.ceil(Math.max(bottom,body.getBoundingClientRect().bottom)+px(style?.marginBottom)+4);
          frame.style.width=previousWidth;
          const next={width:fitted,height:Math.max(40,Math.min(320,height)),bounded:unmeasured||natural>maximum+2||height>320};
          setSize(old=>Math.abs(old.width-next.width)<2&&Math.abs(old.height-next.height)<2&&old.bounded===next.bounded?old:next);
        };
        measure();void doc.fonts?.ready.then(()=>{if(frame.isConnected)measure();});if(typeof ResizeObserver!=='undefined'){observer.current=new ResizeObserver(measure);observer.current.observe(body);observer.current.observe(group);}
      }} style={{width:size.width,height:size.height,border:0,maxWidth:'100%'}} />
    {size.bounded&&<small className="tool-disclosure-sub">Scrollable provider content · original presentation retained</small>}
  </span>;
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
        <span className="tool-disclosure-title">{ev.title}</span>{ev.tool==='web_search'&&<span className="tool-disclosure-count">{ev.links?.length??0} structured {ev.links?.length===1?'source':'sources'}</span>}
        {hasBody && <span className="tool-disclosure-caret" aria-hidden>{open ? '▾' : '▸'}</span>}
      </button>

      {open && hasBody && (
        <div className="tool-disclosure-body">
          {ev.tool === 'web_search' && !ev.links?.length && <p className="tool-disclosure-sub">Search executed · no structured citation URLs returned by the provider.</p>}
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
      {!!suggestions.length&&<div className="tool-search-suggestions" role="group" aria-label="Google Search activity · provider suggestions">
        {suggestions.map((html,i)=><SearchSuggestions key={i} html={html}/>)}
      </div>}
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
