/* ── QuickAsk (v5.5.1) ────────────────────────────────────────────────────────
   A lookup in the topbar, from every space: type a question, get an answer, no
   space switch and no transcript. Runs on the PAID Gemini key against a
   Flash-Lite id resolved from the live catalog (never hardcoded). Three honest
   things, because they are the difference between useful and a lie:
     · It is not a web search unless grounding actually happened. Grounded
       answers are labelled and cite; ungrounded ones say "from the model".
     · A 429 is the normal case on a tight quota, not an error — it offers the
       paid Flash model with one click instead of a failure.
     · The answer is a plain block; the pane keeps nothing after it closes. */
import { isGeminiAlias } from '../utils/modelCapabilities';
import { defaultTextModel, QUICK_ASK_DEFAULTS } from '../utils/modelDefaults';
import { useState, useRef, useEffect } from 'react';
import { type GeminiModel, type GeminiGroundingSource } from '../utils/gemini';
import { geminiTurn } from '../utils/geminiTurn';
import { MessageContent } from './MessageContent';
import { newActionId } from '../utils/requestTrace';
import { Toggle } from './ui';

export interface QuickAskProps {
  geminiKey: string;
  models: GeminiModel[];
  onSpend: (usd: number) => void;
}

/** Lite first, from the catalog; the cheapest full Flash as the paid fallback. */
export function quickAskModels(models: GeminiModel[]): { lite: string | null; flash: string | null } {
  const ids = models.map(m => m.id);
  /* v6.7 — an EXPLICIT product decision (utils/modelDefaults QUICK_ASK_DEFAULTS), not incidental alias cleanup: Quick Ask's
     cheap/fast lane is a PINNED Flash-Lite, because a `*-latest` alias is re-pointed by Google and so has no exact price or
     contract in LocAI. It is a lane of its own — the normal Gemini default (gemini-3.8-flash) is decided separately, and this
     is the fallback only when the preferred ids are absent from the live catalogue. */
  const pinned = ids.filter(id => !isGeminiAlias(id));
  const lite = QUICK_ASK_DEFAULTS.lite.find(id => pinned.includes(id))
    ?? pinned.filter(id => /flash-lite$/.test(id)).sort().reverse()[0] ?? null;
  const flash = QUICK_ASK_DEFAULTS.flash.find(id => pinned.includes(id))
    ?? pinned.find(id => id === defaultTextModel('gemini', models))
    ?? pinned.filter(id => /flash/.test(id) && !/lite/.test(id)).sort().reverse()[0]
    ?? null;
  return { lite, flash };
}

interface Answer {
  text: string; grounded: boolean; sources: GeminiGroundingSource[]; model: string;
  /** v6.7 — Google's `search_suggestions` HTML: provider-REQUIRED display content for a grounded answer. */
  suggestions: string[];
  /** Upper bound of the Google Search surcharge; QUOTA-DEPENDENT (LocAI cannot see the account's monthly allowance). */
  searchFeeUpToUsd?: number;
}

export function QuickAsk({ geminiKey, models, onSpend }: QuickAskProps) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState<{ text: string; rateLimited: boolean } | null>(null);
  const [ground, setGround] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const { lite, flash } = quickAskModels(models);

  // Outside click collapses the tray; the pill stays.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  // Opened from the button: the field was not on screen until now.
  useEffect(() => { if (open && document.activeElement !== inputRef.current) inputRef.current?.focus(); }, [open]);

  async function ask(model: string | null) {
    const question = q.trim();
    if (!question || !model || !geminiKey) return;
    setBusy(true); setError(null); setAnswer(null);
    try {
      const r = await geminiTurn({
        key: geminiKey, model, identity: { singleShot: true },
        contents: [{ role: 'user', parts: [{ text: question }] }] as never,
        systemInstruction: 'Answer briefly and directly. If you searched, cite. If you did not, do not pretend to.',
        googleSearch: ground, maxOutputTokens: 800,
        trace: { actionId: newActionId('quick-ask'), surface: 'quick-ask', kind: 'initial' },
      });
      const grounded = !!(r.grounding && r.grounding.length);
      setAnswer({
        text: r.text || '(no answer)', grounded, sources: r.grounding ?? [], model: r.servedBy ?? model,
        suggestions: r.searchSuggestions ?? [], searchFeeUpToUsd: r.usage?.possibleSearchUsd,
      });
      if (r.costUsd != null) onSpend(r.costUsd);   // exact dated rate of the model that answered; unknown ⇒ no spend invented
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError({ text: msg, rateLimited: /429|RESOURCE_EXHAUSTED|quota|rate/i.test(msg) });
    } finally { setBusy(false); }
  }

  if (!geminiKey) return null;
  return (
    <div className={`quickask${open ? ' is-open' : ''}`} ref={rootRef}>
      {/* Shown in the pill's place when the top bar is short of room; the pill then opens at the top of the panel. */}
      <button type="button" className="quickask-open" aria-haspopup="dialog" aria-expanded={open} title="Quick Ask — a one-shot Gemini lookup on your key, from any space."
        onClick={() => setOpen(o => !o)}>
        <span className="studio-dest-glyph" style={{ background: '#3b82f6', flex: 'none' }} aria-hidden /> Ask
      </button>
      {/* v6.0 — the input IS the topbar control (Ty, feedback 3). Focus drops
          the tray; a click anywhere outside collapses it. */}
      <form className="quickask-pill" onSubmit={e => { e.preventDefault(); setOpen(true); void ask(lite ?? flash); }}>
        <span className="studio-dest-glyph" style={{ background: '#3b82f6', flex: 'none' }} aria-hidden />
        <input ref={inputRef} value={q} onChange={e => setQ(e.target.value)} onFocus={() => setOpen(true)}
          placeholder="Ask anything…" className="quickask-input" disabled={busy}
          title="Quick Ask — a one-shot Gemini lookup on your key, from any space. Enter to ask." />
        <button type="submit" className="quickask-go" disabled={busy || !q.trim() || !(lite ?? flash)} title="Ask (Enter)">
          {busy ? '…' : '↵'}
        </button>
      </form>
      {open && (
        <div className="quickask-pop" role="dialog" aria-label="Quick Ask">
          <div className="quickask-foot">
            <Toggle checked={ground} onChange={setGround} label="Ground with Google Search" showLabel
              title="On: the answer may use Google Search and will cite. Off: the model answers from training and the label says so." />
            <span title="Quick Ask’s cheap/fast lane: a pinned Flash-Lite from your live Gemini catalog (never a -latest alias)">· {lite ?? flash ?? 'no Flash model on this key'}</span>
            <span style={{ flex: 1 }} />
            <button type="button" className="btn btn-ghost" style={{ fontSize: 10 }} onClick={() => setOpen(false)} title="Collapse (Esc)">×</button>
          </div>
          {answer && (
            <div className="quickask-answer">
              <div className={`quickask-label ${answer.grounded ? 'grounded' : 'model'}`}>
                {answer.grounded
                  ? `Grounded — ${answer.sources.length} source${answer.sources.length === 1 ? '' : 's'} · ${answer.model}`
                  : `From the model, not the web · ${answer.model}`}
              </div>
              <MessageContent text={answer.text} />
              {answer.sources.length > 0 && (
                <div className="quickask-sources">
                  {answer.sources.map((s, i) => (
                    <a key={i} href={s.uri} target="_blank" rel="noopener noreferrer">{s.title || s.uri}</a>
                  ))}
                </div>
              )}
              {answer.suggestions.map((html, i) => (
                <iframe key={i} title="Google Search suggestions" data-search-suggestions
                  sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={html}
                  style={{ width: '100%', border: 0, minHeight: 56, marginTop: 6 }} />
              ))}
            </div>
          )}
          {error && (
            <div className="quickask-answer">
              <div className="quickask-label model">{error.rateLimited ? 'Rate limited' : 'Failed'}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-dim)' }}>{error.text}</div>
              {error.rateLimited && flash && flash !== lite && (
                <button type="button" className="btn btn-ghost" style={{ marginTop: 6, fontSize: 11 }} onClick={() => void ask(flash)}>
                  Ask again on {flash} (paid rate)
                </button>
              )}
            </div>
          )}
          {!answer && !error && (
            <div className="quickask-note">Type a question and press Enter. One shot, no transcript, nothing kept after you close this.</div>
          )}
          <div className="quickask-note">
            Runs on your Gemini key. Paid-tier traffic is not used for training; if this
            key's project is unbilled, free-tier traffic may be used to improve Google's products.
            {answer?.searchFeeUpToUsd ? (
              <> Google Search is billed per query: 5,000 requests a month are free across Gemini 3.x on a paid key, then $14 per 1,000.
                LocAI can't see your remaining allowance, so this ask may have added up to ${answer.searchFeeUpToUsd.toFixed(3)}.</>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
