import { useState, useEffect, useRef } from 'react';
import { idbKeys, idbGet } from '../utils/idb';
import { APP_VERSION } from '../types';

const GREETINGS = [
  '1M tokens of context, on every model',
  // v3.10.3: from a Bad Friends roundtable in this app. Credited because it is a
  // quotation from one session, not a general Moonshot-model saying.
  'You\u2019re one spreadsheet away from a pyramid scheme with a logo. \u2014 Kimi, in a roundtable',
  'Up to 14 reference images in one edit',
  'One prompt, native multimodal',
  "Nano Banana. Yes, that's its real name",
  'Ready when you are.',
  'Describe it and it exists.',
  'What are we making today?',
  'Flash for speed. Pro for depth.',
];

type PageKey = string;
const TILES: Array<{ page: PageKey; icon: string; label: string }> = [
  { page: 'gemini-chat',    icon: '◇',  label: 'Chat' },
  { page: 'gemini-image',   icon: '✦',  label: 'Text → Image' },
  { page: 'gemini-edit',    icon: '◨',  label: 'Image Edit' },
  { page: 'gemini-video',   icon: '▶',  label: 'Video' },
  { page: 'gallery',        icon: '▦',  label: 'Gallery' },
  { page: 'gemini-account', icon: '◐',  label: 'Account' },
];

interface Props {
  onNavigate: (page: PageKey, prompt?: string) => void;
  onImportHistory?: () => void;
  onExport?: () => void;
}

export function GeminiHome({ onNavigate, onImportHistory, onExport }: Props) {
  const [prompt, setPrompt] = useState('');
  const [greetIdx, setGreetIdx] = useState(() => Math.floor(Math.random() * GREETINGS.length));
  useEffect(() => {
    const t = setInterval(() => setGreetIdx(i => (i + 1) % GREETINGS.length), 6000);
    return () => clearInterval(t);
  }, []);
  const [collage, setCollage] = useState<string[]>([]);
  const poolRef = useRef<string[]>([]);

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
          vals.forEach((v, j) => {
            if (typeof v !== 'string' || !v) return;
            try {
              const meta = JSON.parse(v);
              if (meta.provider === 'gemini' && meta.id) ids.push(String(meta.id));
              else {
                const id = chunk[j].replace(/^meta:/, '');
                if (meta.provider === 'gemini') ids.push(id);
              }
            } catch { /* skip */ }
          });
        }
        if (!ids.length || cancelled) return;
        const thumbs: string[] = [];
        for (const id of ids.slice(0, 40)) {
          const t = await idbGet(`thumb:${id}`);
          if (typeof t === 'string' && t.startsWith('data:')) thumbs.push(t);
        }
        if (cancelled) return;
        poolRef.current = thumbs;
        setCollage(thumbs.slice(0, 12));
      } catch { /* soft */ }
    })();
    return () => { cancelled = true; };
  }, []);

  function go(page: PageKey) {
    onNavigate(page, prompt.trim() || undefined);
  }

  return (
    <div style={{ position: 'relative', minHeight: 'calc(100vh - 120px)', overflow: 'hidden' }}>
      {collage.length > 0 && (
        <div style={{
          position: 'absolute', inset: 0, display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
          gap: 6, padding: 12, opacity: 0.18, pointerEvents: 'none',
          maskImage: 'linear-gradient(to bottom, black 0%, transparent 85%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 0%, transparent 85%)',
        }}>
          {collage.map((src, i) => (
            <img key={i} src={src} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 8 }} />
          ))}
        </div>
      )}

      <div style={{
        position: 'relative', zIndex: 1, maxWidth: 560, margin: '0 auto',
        padding: '64px 24px 40px', textAlign: 'center',
      }}>
        <div style={{
          width: 56, height: 56, borderRadius: 16, margin: '0 auto 16px',
          background: '#3b82f6', color: '#fff', display: 'flex', alignItems: 'center',
          justifyContent: 'center', fontSize: 26, fontWeight: 700,
          boxShadow: '0 12px 32px rgba(59,130,246,0.35)',
        }}>✦</div>

        <div style={{
          fontSize: 32, fontWeight: 700, letterSpacing: '-0.03em', marginBottom: 8,
          background: 'linear-gradient(135deg, #1e40af 0%, #3b82f6 55%, #60a5fa 100%)',
          WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
        }}>
          Gemini <span style={{ WebkitTextFillColor: '#3b82f6' }}>Studio</span>
        </div>

        <div style={{
          fontSize: 14, color: 'var(--text-dim)', marginBottom: 4, minHeight: 22,
          transition: 'opacity 0.35s',
        }}>
          {GREETINGS[greetIdx]}
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-dimmer)', fontFamily: 'var(--font-mono)', marginBottom: 22 }}>
          v{APP_VERSION}
        </div>

        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, marginBottom: 18,
          background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 999,
          padding: '6px 8px 6px 16px',
        }}>
          <input
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && prompt.trim()) go('gemini-image'); }}
            placeholder="Describe something, then pick where it goes…"
            style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', outline: 'none', fontSize: 13.5, color: 'var(--text)' }}
          />
          <button className="btn btn-primary" style={{ fontSize: 12, background: '#3b82f6' }}
            disabled={!prompt.trim()} onClick={() => go('gemini-image')}>✦ Generate</button>
          <button className="btn btn-ghost" style={{ fontSize: 12 }}
            disabled={!prompt.trim()} onClick={() => go('gemini-chat')}>◇ Ask</button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: 10, marginBottom: 22 }}>
          {TILES.map(t => (
            <button key={t.page} onClick={() => go(t.page)}
              style={{
                background: 'var(--bg2)', border: '1px solid var(--border)', borderRadius: 14,
                padding: '14px 8px', cursor: 'pointer', display: 'flex', flexDirection: 'column',
                alignItems: 'center', gap: 6, transition: 'border-color 0.15s, transform 0.15s',
                color: 'var(--text)', fontFamily: 'var(--font-sans)',
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = '#3b82f6'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.transform = 'none'; }}>
              <span style={{ fontSize: 18, color: '#3b82f6' }}>{t.icon}</span>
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
            Your Gemini generations will fill this screen as you make them.
          </div>
        )}
      </div>
    </div>
  );
}
