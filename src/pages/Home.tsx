import React, { useState, useRef, useEffect } from 'react';
import { APP_VERSION } from '../types';
import type { HistoryEntry } from '../types';
import { idbKeys, idbGet } from '../utils/idb';

// Mirrors the subset of App's Page union that the welcome tiles link to.
// 'code' was missing, so the Code tile was a type error the gate was skipping.
type Page = 'text-to-image' | 'image-to-image' | 'multi-image-edit' | 'image-to-video'
          | 'video-to-frame' | 'reference-to-video' | 'chat' | 'code' | 'account';

const MODES: { page: Page; icon: string; label: string }[] = [
  { page: 'text-to-image',     icon: '✦',  label: 'Text → Image'  },
  { page: 'image-to-image',    icon: '◼',  label: 'Edit Image'    },
  { page: 'multi-image-edit',  icon: '◼◼', label: 'Multi-Image'   },
  { page: 'image-to-video',    icon: '▶',  label: 'Animate'       },
  { page: 'video-to-frame',    icon: '▶◼', label: 'Capture'       },
  { page: 'reference-to-video',icon: '◼▶', label: 'Ref → Video'  },
  { page: 'chat',              icon: '💬', label: 'Chat'          },
  { page: 'code',              icon: '⌨',  label: 'Code'          },
  { page: 'account',           icon: '⚙',  label: 'Billing'       },
];




interface Props {
  history: HistoryEntry[];
  onNavigate: (page: Page, prompt?: string, imageUri?: string, imageUris?: string[]) => void;
  onImportHistory?: () => void;
  onExport?: () => void;
}

// Rotating welcome lines — light-hearted, cycles every few seconds.
const GREETINGS = [
  'What are we conjuring today?',
  // v3.10.3: from a Bad Friends roundtable in this app. Credited because it is a
  // quotation from one session, not a general Moonshot-model saying.
  'You\u2019re one spreadsheet away from a pyramid scheme with a logo. \u2014 Kimi, in a roundtable',
  'The canvas is warm.',
  'Aurora is listening.',
  'Pixels standing by for instructions.',
  'Let\u2019s make something impossible.',
  'Your imagination called — it wants renders.',
  'Fresh electrons, ready to paint.',
  'One prompt away from magic.',
  'Today\u2019s masterpiece is still unwritten.',
  'The archive grows hungry.',
  'Dream in 2K.',
  'Aurora stretched, cracked her knuckles.',
  'Somewhere, a GPU just shivered.',
  'Back for more? Excellent.',
  'Two thousand generations and counting.',
  'Pin it, file it, find it forever.',
  'The prompt is mightier than the sword.',
  'Collections full of lightning.',
  'Version everything. Regret nothing.',
  'Your best work is one redo away.',
  'Empty space is potential, son.',
];

export function HomePage({ history, onNavigate, onImportHistory, onExport }: Props) {
  const [greetingIdx, setGreetingIdx] = useState(() => Math.floor(Math.random() * GREETINGS.length));
  // Backdrop collage: a light sample of gallery thumbnails (≤32, shuffled) at low
  // opacity behind the hero — the archive as ambience. Loaded lazily; nothing
  // renders if the archive is empty. pointer-events: none, so it's pure decor.
  const [collage, setCollage] = useState<string[]>([]);
  const collagePoolRef = useRef<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const keys = await idbKeys('thumb:');
        if (!keys.length) return;
        collagePoolRef.current = keys;
        const sample = keys.sort(() => Math.random() - 0.5).slice(0, 38);
        const vals = await Promise.all(sample.map(k => idbGet(k)));
        if (cancelled) return;
        setCollage(vals.filter((v): v is string => typeof v === 'string' && v.startsWith('data:')));
      } catch { /* decor only — fail silent */ }
    })();
    return () => { cancelled = true; };
  }, []);

  // v2.7: the collage breathes — every few seconds one tile quietly swaps for a
  // different archived thumbnail with a soft scale-in. One tiny IDB read per
  // swap; nothing accumulates.
  useEffect(() => {
    if (collage.length === 0) return;
    const t = setInterval(() => {
      void (async () => {
        const pool = collagePoolRef.current;
        if (pool.length <= collage.length) return; // nothing new to show
        const k = pool[Math.floor(Math.random() * pool.length)];
        const v = await idbGet(k);
        if (typeof v !== 'string' || !v.startsWith('data:')) return;
        setCollage(prev => {
          if (prev.length === 0 || prev.includes(v)) return prev;
          const i = Math.floor(Math.random() * prev.length);
          const next = [...prev];
          next[i] = v;
          return next;
        });
      })();
    }, 3400);
    return () => clearInterval(t);
  }, [collage.length]);
  useEffect(() => {
    const t = setInterval(() => setGreetingIdx(i => (i + 1) % GREETINGS.length), 6000);
    return () => clearInterval(t);
  }, []);

  const [prompt, setPrompt] = useState('');
  const [imageUri, setImageUri] = useState<string>('');
  const fileRef = React.useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  function go(page: Page) { onNavigate(page, prompt.trim() || undefined, imageUri || undefined); }

  function handleImagePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => setImageUri(ev.target?.result as string ?? '');
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onNavigate('text-to-image', prompt.trim() || undefined, imageUri || undefined);
    }
  }

  return (
    <div style={{ position: 'relative', 
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', minHeight: '100%', width: '100%', boxSizing: 'border-box',
      padding: '32px 24px', gap: 28,
    }}>
      {/* Backdrop collage — archived thumbnails at low opacity, fading toward the
          center so the hero and prompt bar stay perfectly readable. */}
      {collage.length > 0 && (
        <>
          <div aria-hidden style={{
            position: 'absolute', inset: 0, overflow: 'hidden', zIndex: 0,
            display: 'grid', gridTemplateColumns: 'repeat(19, 1fr)', // 38 thumbs = 19 across top + 19 across bottom
            gap: 10, padding: 12, alignContent: 'space-between',
            opacity: 0.26, pointerEvents: 'none',
          }}>
            {collage.map((src, i) => (
              <img key={`${i}-${src.slice(-18)}`} src={src} alt="" loading="lazy" decoding="async"
                className="collage-tile"
                style={{ width: '100%', height: 'auto', aspectRatio: '1', objectFit: 'cover', borderRadius: 10 }} />
            ))}
          </div>
          <div aria-hidden style={{
            position: 'absolute', inset: 0, zIndex: 0, pointerEvents: 'none',
            background: 'radial-gradient(ellipse 60% 50% at 50% 46%, var(--bg) 14%, color-mix(in srgb, var(--bg) 38%, transparent) 50%, transparent 78%)',
          }} />
        </>
      )}

      {/* Hero — v2.0: aurora glow, gradient wordmark, rotating greeting */}
      <div className="hero-wrap" style={{ textAlign: 'center', lineHeight: 1.3, position: 'relative', zIndex: 1, padding: '10px 0 2px' }}>
        <div className="hero-orb" aria-hidden />
        <div className="hero-wordmark">LocAI Studio</div>
        <div style={{ fontSize: 11, color: 'var(--text-dimmer)', letterSpacing: '0.12em', marginTop: 6, fontFamily: 'var(--font-mono)', textTransform: 'uppercase' }}>
          aurora · imagine · v{APP_VERSION}
        </div>
        <div key={greetingIdx} className="hero-greeting">
          {GREETINGS[greetingIdx]}
        </div>
      </div>

      {/* Backup controls — import/export history JSON */}
      {(onImportHistory || onExport) && (
        <div style={{ position: 'relative', zIndex: 1, display: 'flex', gap: 8, marginTop: -14 }}>
          {onImportHistory && (
            <button
              onClick={onImportHistory}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                background: 'var(--bg2)', border: '0.5px solid var(--border)',
                borderRadius: 999, padding: '6px 14px', cursor: 'pointer',
                color: 'var(--text-dim)', fontSize: 12, fontFamily: 'var(--font-sans)',
              }}
              title="Import a history + prompts JSON backup"
            >⬆ Import history</button>
          )}
          {onExport && history.length > 0 && (
            <button
              onClick={onExport}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                background: 'var(--bg2)', border: '0.5px solid var(--border)',
                borderRadius: 999, padding: '6px 14px', cursor: 'pointer',
                color: 'var(--text-dim)', fontSize: 12, fontFamily: 'var(--font-sans)',
              }}
              title="Export a JSON backup (history + saved prompts)"
            >⬇ Export</button>
          )}
        </div>
      )}

      {/* Prompt bar */}
      <div style={{ width: '100%', maxWidth: 540, position: 'relative', zIndex: 1 }}>
        <div
          style={{
            display: 'flex', alignItems: 'center', gap: 10,
            background: 'var(--bg2)', border: '1.5px solid var(--border)',
            borderRadius: 28, padding: '11px 14px 11px 20px',
            transition: 'border-color 0.15s',
          }}
          onFocus={e => (e.currentTarget.style.borderColor = 'var(--accent)')}
          onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
        >
          {/* Attached image preview */}
          {imageUri && (
            <div style={{ position: 'relative', flexShrink: 0 }}>
              <img src={imageUri} alt="" style={{ width: 32, height: 32, borderRadius: 6, objectFit: 'cover', display: 'block' }} />
              <button
                onClick={() => setImageUri('')}
                style={{ position: 'absolute', top: -4, right: -4, width: 14, height: 14, borderRadius: '50%', background: 'var(--text-dim)', color: '#fff', border: 'none', fontSize: 8, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}
              >✕</button>
            </div>
          )}
          <input
            ref={inputRef}
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            onKeyDown={handleKey}
            placeholder="What will you create today?"
            style={{
              flex: 1, background: 'none', border: 'none', outline: 'none',
              fontSize: 13, color: 'var(--text)', fontFamily: 'var(--font-sans)',
            }}
          />
          {/* Image attach */}
          <input ref={fileRef} type="file" accept="image/*" onChange={handleImagePick} style={{ display: 'none' }} />
          <button
            onClick={() => fileRef.current?.click()}
            title="Attach image (for Edit, Animate, etc.)"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dimmer)', fontSize: 16, padding: '0 4px', lineHeight: 1, flexShrink: 0 }}
          >📎</button>
          <button
            onClick={() => onNavigate('text-to-image', prompt.trim() || undefined, imageUri || undefined)}
            style={{
              width: 30, height: 30, borderRadius: '50%', border: 'none',
              background: 'var(--accent)', color: 'var(--accent-contrast)',
              cursor: 'pointer', fontSize: 14, display: 'flex',
              alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}
          >↑</button>
        </div>
      </div>

      {/* All 8 mode chips */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', maxWidth: 560 }}>
        {MODES.map(m => (
          <button
            key={m.page}
            onClick={() => go(m.page)}
            className="btn btn-ghost"
            style={{ fontSize: 11, padding: '5px 14px', borderRadius: 20, flexShrink: 0 }}
          >
            <span style={{ marginRight: 5 }}>{m.icon}</span>{m.label}
          </button>
        ))}
      </div>
    </div>
  );
}

