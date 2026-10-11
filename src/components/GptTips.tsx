import React, { useState } from 'react';

// ── Collapsible tips card for the GPT space (v2.9.9) ─────────────────────────
// The Grok tabs have TipsPanel; the GPT space had nothing. Same spirit, teal
// accent, written for someone who has never touched an API in their life.

interface Props {
  title: string;
  items: React.ReactNode[];
  defaultOpen?: boolean;
}

export function GptTips({ title, items, defaultOpen = false }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div style={{ background: 'var(--bg2)', borderRadius: 14, border: '1px solid var(--border)' }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          width: '100%', display: 'flex', alignItems: 'center', gap: 8,
          background: 'none', border: 'none', cursor: 'pointer',
          padding: '11px 14px', color: 'var(--text-dim)', fontFamily: 'var(--font-sans)',
        }}>
        <span style={{ fontSize: 13 }}>💡</span>
        <span style={{ fontSize: 12, fontWeight: 600 }}>{title}</span>
        <span style={{
          marginLeft: 'auto', fontSize: 12, color: 'var(--text-dimmer)',
          transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s',
        }}>›</span>
      </button>
      {open && (
        <div style={{ padding: '0 16px 13px', fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.65 }}>
          {items.map((it, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
              <span style={{ color: '#0e9384', flexShrink: 0, fontWeight: 700 }}>{i + 1}</span>
              <span>{it}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

