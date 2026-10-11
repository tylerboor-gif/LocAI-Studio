import { useState, useEffect, useRef } from 'react';
import { idbKeys, idbGet } from '../utils/idb';

// ── GPT Studio welcome (v2.9.7) ──────────────────────────────────────────────
// The GPT space's own front door. Same shape as the Grok welcome — collage
// backdrop, rotating line, quick tiles — but its own identity: teal accents, no
// aurora, and a collage drawn ONLY from GPT-stamped archive entries.

const GREETINGS = [
  'What are we making today?',
  // v3.10.3: from a Bad Friends roundtable in this app. Credited because it is a
  // quotation from one session, not a general Moonshot-model saying.
  'You\u2019re one spreadsheet away from a pyramid scheme with a logo. \u2014 Kimi, in a roundtable',
  'Two providers, one library.',
  'Empty space is potential, son.',
  'The prompt box is warm.',
  'Describe it and it exists.',
  'Ready when you are.',
  'One good sentence is enough.',
  'Nothing here yet. That is the fun part.',
];

type PageKey = string;
const TILES: Array<{ page: PageKey; icon: string; label: string }> = [
  { page: 'gpt-chat',  icon: '◇',  label: 'Chat'         },
  { page: 'gpt-code',  icon: '⌨',  label: 'Code'         },
  { page: 'gpt-image', icon: '✦',  label: 'Text → Image' },
  { page: 'gpt-edit',  icon: '◨',  label: 'Image Edit'   },
  { page: 'gpt-video', icon: '▶',  label: 'Sora Video'   },
  { page: 'gallery',   icon: '▦',  label: 'Gallery'      },
  { page: 'gpt-account', icon: '◐', label: 'Account'     },
];

interface Props {
  onNavigate: (page: PageKey, prompt?: string) => void;
  onImportHistory?: () => void;
  onExport?: () => void;
}

export function GptHomePage({ onNavigate, onImportHistory, onExport }: Props) {
  const [prompt, setPrompt] = useState('');
  // v2.9.9: greetings rotate in place (every ~6s with a soft swap) instead of
  // only changing when the page remounts.
  const [greetIdx, setGreetIdx] = useState(() => Math.floor(Math.random() * GREETINGS.length));
  useEffect(() => {
    const t = setInterval(() => setGreetIdx(i => (i + 1) % GREETINGS.length), 6000);
    return () => clearInterval(t);
  }, []);
  const [collage, setCollage] = useState<string[]>([]);
  const poolRef = useRef<string[]>([]);

  // Collage: GPT-stamped records only. Metadata carries the provider, so we
  // read meta: first and fetch thumbnails for the matches.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const metaKeys = await idbKeys('meta:');
        if (!metaKeys.length) return;
        const ids: string[] = [];
        for (let i = 0; i < metaKeys.length; i += 200) {
          const chunk = metaKeys.slice(i, i + 200);
          const vals = await Promise.all(chunk.map(k => idbGet(k)));
          vals.forEach((v) => {
            if (typeof v !== 'string') return;
            try {
              const m = JSON.parse(v) as { id?: string; provider?: string };
              if (m.provider === 'openai' && m.id) ids.push(m.id);
            } catch { /* skip */ }
          });
          if (cancelled) return;
        }
        poolRef.current = ids;
        const pick = ids.sort(() => Math.random() - 0.5).slice(0, 24);
        const thumbs = await Promise.all(pick.map(id => idbGet(`thumb:${id}`)));
        if (cancelled) return;
        setCollage(thumbs.filter((t): t is string => typeof t === 'string' && t.startsWith('data:')));
      } catch { /* collage is decoration — never block the screen */ }
    })();
    return () => { cancelled = true; };
  }, []);

  function go(page: PageKey) { onNavigate(page, prompt.trim() || undefined); }

  return (
    <div style={{ position: 'relative', minHeight: '72vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 20px' }}>
      {/* Collage backdrop — GPT work only */}
      {collage.length > 0 && (
        <div aria-hidden style={{
          position: 'absolute', inset: 0, zIndex: 0, overflow: 'hidden',
          display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(108px, 1fr))',
          gap: 8, opacity: 0.13, pointerEvents: 'none',
          maskImage: 'radial-gradient(ellipse at center, transparent 22%, black 78%)',
          WebkitMaskImage: 'radial-gradient(ellipse at center, transparent 22%, black 78%)',
        }}>
          {collage.map((src, i) => (
            <img key={i} src={src} alt="" loading="lazy" decoding="async"
              style={{ width: '100%', height: 'auto', aspectRatio: '1', objectFit: 'cover', borderRadius: 10 }} />
          ))}
        </div>
      )}

      {/* Teal bloom behind the hero — the GPT-accented cousin of the Grok aurora glow */}
      <div aria-hidden style={{
        position: 'absolute', left: '50%', top: '38%', transform: 'translate(-50%, -50%)',
        width: 'min(760px, 92vw)', height: 460, borderRadius: '50%', zIndex: 0,
        background: 'radial-gradient(ellipse 60% 55% at 50% 50%, rgba(14, 147, 132, 0.20) 0%, rgba(14, 147, 132, 0.08) 45%, transparent 74%)',
        filter: 'blur(14px)', pointerEvents: 'none',
      }} />
      <div style={{ position: 'relative', zIndex: 1, width: '100%', maxWidth: 640, textAlign: 'center' }}>
        <div style={{
          width: 62, height: 62, borderRadius: 18, margin: '0 auto 18px',
          background: '#0e9384', color: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 27, fontWeight: 700,
        }}>G</div>

        <h1 style={{ fontSize: 34, fontWeight: 700, margin: '0 0 6px', letterSpacing: '-0.02em' }}>
          GPT <span style={{ color: '#0e9384' }}>Studio</span>
        </h1>
        <div key={greetIdx} className="collage-tile" style={{ fontSize: 13.5, color: 'var(--text-dim)', marginBottom: 26 }}>{GREETINGS[greetIdx]}</div>

        {/* Prompt hand-off */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          background: 'var(--bg2)', border: '1px solid var(--border)',
          borderRadius: 16, padding: '10px 12px 10px 16px', marginBottom: 22,
          boxShadow: 'var(--shadow)',
        }}>
          <input
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && prompt.trim()) go('gpt-image'); }}
            placeholder="Describe something, then pick where it goes…"
            style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', fontSize: 13.5, color: 'var(--text)' }}
          />
          <button className="btn btn-primary" style={{ fontSize: 12 }}
            disabled={!prompt.trim()} onClick={() => go('gpt-image')}>✦ Generate</button>
          <button className="btn btn-ghost" style={{ fontSize: 12 }}
            disabled={!prompt.trim()} onClick={() => go('gpt-chat')}>◇ Ask</button>
        </div>

        {/* Tiles */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: 10, marginBottom: 22 }}>
          {TILES.map(t => (
            <button key={t.page} onClick={() => go(t.page)}
              style={{
                background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 14,
                padding: '14px 8px', cursor: 'pointer', display: 'flex', flexDirection: 'column',
                alignItems: 'center', gap: 6, transition: 'border-color 0.15s, transform 0.15s',
                color: 'var(--text)', fontFamily: 'var(--font-sans)',
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = '#0e9384'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.transform = 'none'; }}>
              <span style={{ fontSize: 18, color: '#0e9384' }}>{t.icon}</span>
              <span style={{ fontSize: 11.5, fontWeight: 500 }}>{t.label}</span>
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
          {onImportHistory && (
            <button className="btn btn-ghost" style={{ fontSize: 11.5 }} onClick={onImportHistory}>↑ Import archive</button>
          )}
          {onExport && (
            <button className="btn btn-ghost" style={{ fontSize: 11.5 }} onClick={onExport}>↓ Export archive</button>
          )}
        </div>

        {collage.length === 0 && (
          <div style={{ fontSize: 11, color: 'var(--text-dimmer)', marginTop: 20 }}>
            Your GPT generations will fill this screen as you make them.
          </div>
        )}
      </div>
    </div>
  );
}

