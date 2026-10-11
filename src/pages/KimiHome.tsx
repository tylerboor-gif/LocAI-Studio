import { useEffect, useState } from 'react';
import { loadProjects, type ChatProject } from '../utils/projectChat';
import { fetchKimiBalance } from '../utils/kimi';

type PageKey = 'kimi-chat' | 'kimi-projects' | 'kimi-account';

interface Props {
  onNavigate: (page: PageKey, prompt?: string) => void;
  apiKey: string;
}

// ── Kimi welcome (v3.8.1) ────────────────────────────────────────────────────
// Every other space's welcome is built around things you MADE: a marquee of
// thumbnails, a generations rail, a Generate/Ask split. Kimi makes no media, so
// those structures have nothing to hold.
//
// The mistake in v3.8 was reading "no media" as "nothing to show". Kimi does
// accumulate artifacts — they are conversations. So this keeps the same shape as
// the other welcomes and swaps the medium: the thumbnail strip becomes a
// recent-work strip of chats and projects, the prompt box loses the split
// because there is only one thing to do with text here, and the tiles reduce to
// the three surfaces that exist.
//
// Archive import/export is deliberately ABSENT. Kimi writes nothing to the
// spine, and backup properly lives in the Gallery's ⛨ panel — offering it here
// would imply this space has something in there.

const STARTERS = [
  'Summarise this document and list every decision it commits us to.',
  'Read this codebase and explain how the auth flow actually works.',
  'Here are my notes from four meetings — find the contradictions.',
  'Walk me through this stack trace and suggest what to check first.',
];

const TIPS: Array<{ title: string; body: string }> = [
  {
    title: 'It thinks, always',
    body: 'K3 has no off switch for reasoning — the only lever is effort, in the sidebar. Low when you want it back quickly, Max when you want it right.',
  },
  {
    title: 'Give it more, not less',
    body: 'A million-token window means whole repositories, long transcripts and stacks of documents fit in one conversation. Paste too much rather than too little.',
  },
  {
    title: 'It reads, it does not draw',
    body: 'Kimi understands images and video but cannot generate them — which is why this space has no Generate section and no history rail.',
  },
  {
    title: 'Slow is expected',
    body: 'Kimi trades speed for depth and first tokens can take a while. If a reply feels stuck, it is usually still thinking.',
  },
];

function relTime(ts: number): string {
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? 'yesterday' : `${days}d ago`;
}

interface RecentItem {
  projectName: string;
  chatTitle: string;
  snippet: string;
  messages: number;
  updatedAt: number;
}

export function KimiHome({ onNavigate, apiKey }: Props) {
  const [prompt, setPrompt] = useState('');
  const [recent, setRecent] = useState<RecentItem[]>([]);
  const [projectCount, setProjectCount] = useState(0);
  const [balance, setBalance] = useState<number | null>(null);

  useEffect(() => {
    void loadProjects('kimi').then((projects: ChatProject[]) => {
      setProjectCount(projects.length);
      const items: RecentItem[] = [];
      for (const p of projects) {
        for (const c of p.chats) {
          if (c.messages.length === 0) continue;
          const last = c.messages[c.messages.length - 1];
          items.push({
            projectName: p.name,
            chatTitle: c.title,
            snippet: last.content.slice(0, 110),
            messages: c.messages.length,
            updatedAt: c.updatedAt,
          });
        }
      }
      items.sort((a, b) => b.updatedAt - a.updatedAt);
      setRecent(items.slice(0, 6));
    });
  }, []);

  // Best-effort: a balance is genuinely useful on a landing screen and no other
  // space can show one. Failure is silent — this is a nicety, not a gate.
  useEffect(() => {
    if (!apiKey) return;
    const ac = new AbortController();
    void fetchKimiBalance(apiKey, ac.signal).then(b => { if (b.ok && b.available != null) setBalance(b.available); });
    return () => ac.abort();
  }, [apiKey]);

  return (
    <div style={{ maxWidth: 780, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h1 style={{ fontSize: 26, fontWeight: 700, margin: '0 0 6px' }}>
          <span style={{ color: 'var(--accent-text)' }}>Kimi</span> Studio
        </h1>
        <div style={{ fontSize: 13, color: 'var(--text-dim)', lineHeight: 1.6 }}>
          Moonshot's K3 and the K2 line — a million tokens of context, native reading of images
          and video, and reasoning on every message. Best at the long jobs: whole repositories,
          dense documents, and problems that need patience more than speed.
        </div>
      </div>

      {/* Recent work — this space's answer to the thumbnail marquee */}
      {recent.length > 0 && (
        <div>
          <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-dimmer)', marginBottom: 8 }}>
            Pick up where you left off
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(232px, 1fr))', gap: 8 }}>
            {recent.map((r, i) => (
              <button key={i} onClick={() => onNavigate('kimi-projects')}
                style={{
                  textAlign: 'left', border: 'none', cursor: 'pointer', borderRadius: 12,
                  background: 'var(--bg2)', padding: '11px 13px', lineHeight: 1.4,
                }}>
                <div style={{ fontSize: 9.5, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--accent-text)', marginBottom: 3 }}>
                  {r.projectName}
                </div>
                <div style={{ fontSize: 12, fontWeight: 650, marginBottom: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {r.chatTitle}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-dim)', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {r.snippet}
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 6 }}>
                  {r.messages} messages · {relTime(r.updatedAt)}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-title">Ask Kimi</div>
        <textarea
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && prompt.trim()) onNavigate('kimi-chat', prompt.trim()); }}
          rows={3}
          placeholder="Ask anything, or paste something long…  (⌘/Ctrl + Enter)"
          style={{ width: '100%', fontSize: 13, lineHeight: 1.55, resize: 'vertical', marginTop: 10 }}
        />
        <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* One action. There is no Generate here, so there is no split. */}
          <button className="btn btn-primary" style={{ fontSize: 12 }}
            disabled={!prompt.trim()} onClick={() => onNavigate('kimi-chat', prompt.trim())}>
            ◇ Ask in Chat
          </button>
          <span style={{ flex: 1 }} />
          {balance != null && (
            <span style={{ fontSize: 11, color: 'var(--text-dimmer)' }}>
              Balance <strong style={{ color: 'var(--text-dim)' }}>${balance.toFixed(2)}</strong>
            </span>
          )}
        </div>

        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-dimmer)', marginBottom: 7 }}>
            Try one
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {STARTERS.map(s => (
              <button key={s} onClick={() => setPrompt(s)}
                style={{
                  textAlign: 'left', fontSize: 11.5, lineHeight: 1.45, padding: '7px 10px',
                  borderRadius: 9, border: 'none', cursor: 'pointer',
                  background: 'var(--bg3)', color: 'var(--text-dim)',
                }}>{s}</button>
            ))}
          </div>
        </div>
      </div>

      {/* Three surfaces, because three exist */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
        {([
          ['kimi-chat', '◇', 'Chat', 'One long conversation'],
          ['kimi-projects', '▤', 'Projects', projectCount ? `${projectCount} in progress` : 'Shared files & instructions'],
          ['kimi-account', '⚙', 'Account', 'Key, models, balance'],
        ] as const).map(([p, icon, label, sub]) => (
          <button key={p} onClick={() => onNavigate(p)}
            style={{
              border: 'none', cursor: 'pointer', borderRadius: 12, background: 'var(--bg2)',
              padding: '14px 12px', textAlign: 'center',
            }}>
            <div style={{ fontSize: 17, color: 'var(--accent-text)', marginBottom: 5 }}>{icon}</div>
            <div style={{ fontSize: 12.5, fontWeight: 650 }}>{label}</div>
            <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 2 }}>{sub}</div>
          </button>
        ))}
      </div>

      <div className="card">
        <div className="card-title">Worth knowing</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12, marginTop: 12 }}>
          {TIPS.map(t => (
            <div key={t.title}>
              <div style={{ fontSize: 12, fontWeight: 650, marginBottom: 4 }}>{t.title}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.55 }}>{t.body}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
