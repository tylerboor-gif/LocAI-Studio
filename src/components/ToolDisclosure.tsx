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
  const [size,setSize]=useState({width:320,height:64,bounded:false,outerWidth:320,outerHeight:64,x:0,y:0,radius:'0px',shadow:'none'});
  const observer=useRef<ResizeObserver|null>(null),cleanup=useRef<()=>void>(()=>{});
  const mounted=useCallback((frame:HTMLIFrameElement|null)=>{if(!frame)return;return()=>{observer.current?.disconnect();cleanup.current();};},[]);
  return <span className="search-suggestion-fragment" style={{width:size.outerWidth,height:size.outerHeight,overflow:'hidden',borderRadius:size.radius,boxShadow:size.shadow}}>
    <iframe ref={mounted} title={size.bounded?"Google Search suggestions · scroll for more":"Google Search suggestions"} data-search-suggestions
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcDoc={html}
      onLoad={event=>{
        observer.current?.disconnect();cleanup.current();
        const frame=event.currentTarget,doc=frame.contentDocument,body=doc?.body,group=frame.closest('.tool-search-suggestions');if(!doc||!body||!group){setSize({width:320,height:160,bounded:true,outerWidth:320,outerHeight:160,x:0,y:0,radius:'0px',shadow:'none'});return;}
        const measure=()=>{
          const maximum=Math.max(48,Math.min(420,group.getBoundingClientRect().width));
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
          let natural=rects.length?Math.ceil(Math.max(...rects.map(r=>r.right))-Math.min(...rects.map(r=>r.left))+horizontal):320;
          // Provider carousels intentionally contain offscreen links. Size one useful viewport,
          // rather than treating all offscreen chips as the widget's visible width.
          const root=Array.from(body.children).find(e=>!['STYLE','SCRIPT','NOSCRIPT'].includes(e.tagName));
          const scrollBox=Array.from(body.querySelectorAll<HTMLElement>('*')).slice(0,500).find(e=>{
            const css=frame.contentWindow?.getComputedStyle(e);return ['auto','scroll'].includes(css?.overflowX??'')&&e.scrollWidth>e.clientWidth+2&&e.querySelector('a');
          });
          if(root&&scrollBox){
            const chip=scrollBox.querySelector('a')!,chipCss=frame.contentWindow?.getComputedStyle(chip);
            const outer=maximum-scrollBox.getBoundingClientRect().width;
            natural=Math.ceil(outer+chip.getBoundingClientRect().width+px(chipCss?.marginLeft)+px(chipCss?.marginRight)+16);
          }
          const unmeasured=!rects.length||visited>=3000||rects.length>=4000;
          const fitted=Math.max(48,Math.min(maximum,unmeasured?320:natural));frame.style.width=`${fitted}px`;
          const bottom=rects.length?Math.max(...rects.map(r=>r.bottom)):body.getBoundingClientRect().bottom;
          const rootCss=root?frame.contentWindow?.getComputedStyle(root):undefined;
          // Read painted content, not the body's viewport-dependent height (which feeds whitespace back into sizing).
          const height=Math.ceil(bottom+px(rootCss?.paddingBottom)+px(rootCss?.borderBottomWidth)+px(style?.marginBottom));
          const frameHeight=Math.max(40,Math.min(320,height)),rootBox=root?.getBoundingClientRect();
          // This provider document has one complete widget root. Exclude only the browser's default
          // canvas margins; keep the entire unscaled root, its rounding and its supplied shadow.
          const roots=Array.from(body.children).filter(e=>!['STYLE','SCRIPT','NOSCRIPT'].includes(e.tagName));
          const trim=!!rootBox&&roots.length===1&&root?.classList.contains('container')&&!!root.querySelector('.carousel')&&rootBox.x>=0&&rootBox.y>=0&&rootBox.right<=fitted+1&&rootBox.bottom<=frameHeight+1;
          frame.style.width=previousWidth;
          const next={width:fitted,height:frameHeight,bounded:unmeasured||natural>maximum+2||height>320||!!scrollBox,
            outerWidth:trim?rootBox!.width:fitted,outerHeight:trim?rootBox!.height:frameHeight,x:trim?rootBox!.x:0,y:trim?rootBox!.y:0,radius:trim?rootCss?.borderRadius??'0px':'0px',shadow:trim?rootCss?.boxShadow??'none':'none'};
          setSize(old=>Math.abs(old.width-next.width)<2&&Math.abs(old.height-next.height)<2&&old.bounded===next.bounded&&old.outerWidth===next.outerWidth&&old.outerHeight===next.outerHeight&&old.shadow===next.shadow?old:next);
        };
        const external=(event:MouseEvent)=>{
          const anchor=(event.target as Element)?.closest?.('a');if(!anchor||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
          try{const url=new URL(anchor.href);if(!['https:','http:'].includes(url.protocol))return;}catch{return;}
          // Parent-owned navigation preserves the exact provider URL and opens its full destination, not a tiny frame.
          event.preventDefault();window.open(anchor.href,'_blank','noopener,noreferrer');
        };
        body.addEventListener('click',external);const palette=window.matchMedia?.('(prefers-color-scheme: dark)');palette?.addEventListener('change',measure);cleanup.current=()=>{body.removeEventListener('click',external);palette?.removeEventListener('change',measure);};
        measure();void doc.fonts?.ready.then(()=>{if(frame.isConnected)measure();});if(typeof ResizeObserver!=='undefined'){observer.current=new ResizeObserver(measure);observer.current.observe(body);observer.current.observe(group);}
      }} style={{width:size.width,height:size.height,border:0,maxWidth:'none',marginLeft:-size.x,marginTop:-size.y}} />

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
