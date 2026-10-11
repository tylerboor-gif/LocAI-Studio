import { useState } from 'react';
import type { ProviderKey } from '../types';
import {
  MCP_PRESETS,
  type McpServer, MCP_SUPPORT, validateServer, newServer, overlapWarnings,
} from '../utils/mcp';

// ── MCP panel (v4.7) ─────────────────────────────────────────────────────────
// Connect a remote MCP server and its tools become available to the model.
//
// The copy here does one job above all: make clear that this is NOT an agent
// rummaging through your files. The provider connects to the server from their
// own network and the result comes back in the conversation — the same shape as
// web search. That distinction is the difference between a feature Ty wants and
// one he explicitly does not.

export function McpPanel({ provider, servers, onChange, enabledTools }: {
  provider: ProviderKey;
  servers: McpServer[];
  onChange: (next: McpServer[]) => void;
  /** ToolIds currently switched on, for the overlap warning. */
  enabledTools: string[];
}) {
  const [draft, setDraft] = useState<McpServer | null>(null);
  const supported = MCP_SUPPORT[provider];
  const problems = draft ? validateServer(draft) : [];
  const blocking = problems.some(p => p.level === 'error');
  const overlaps = overlapWarnings(servers, enabledTools);

  if (!supported) {
    return (
      <div style={{ marginBottom: 14 }}>
        <div className="field-label" style={{ marginBottom: 8 }}>Connected servers</div>
        <div style={{
          fontSize: 11.5, color: 'var(--text-dim)', lineHeight: 1.6,
          padding: '9px 11px', borderRadius: 'var(--radius)',
          background: 'var(--bg3)', border: '1px solid var(--border)',
        }}>
          This provider cannot connect to external tool servers. Its models handle the
          protocol well, but the integration lives in their terminal app rather than the
          API this uses. Servers you add elsewhere are unaffected.
        </div>
      </div>
    );
  }

  return (
    <div style={{ marginBottom: 14 }}>
      <div className="field-label" style={{ marginBottom: 6 }}>Connected servers</div>
      <div style={{ fontSize: 10.5, color: 'var(--text-dimmer)', lineHeight: 1.55, marginBottom: 9 }}>
        An external service that gives the model extra tools — an issue tracker, a
        documentation search, a company system. <strong>The provider connects to it, not
        this app.</strong> Nothing runs on your machine and nothing on your disk is read;
        results come back in the conversation the same way web search does.
      </div>

      {servers.map(s => {
        const bad = validateServer(s).some(p => p.level === 'error');
        return (
          <div key={s.id} style={{
            padding: '8px 10px', borderRadius: 'var(--radius)', marginBottom: 6,
            background: 'var(--bg3)', border: '1px solid var(--border)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
          }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 500 }}>{s.label || '(unnamed)'}</div>
              <div style={{
                fontSize: 10, color: bad ? '#c0392b' : 'var(--text-dimmer)', marginTop: 1,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                fontFamily: 'var(--font-mono)',
              }}>{bad ? 'Address is not usable — edit or remove it' : s.url}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
              <button
                role="switch"
                aria-checked={s.enabled}
                aria-label={`${s.label || 'server'}: ${s.enabled ? 'connected' : 'not connected'}`}
                disabled={bad}
                onClick={() => onChange(servers.map(x => x.id === s.id ? { ...x, enabled: !x.enabled } : x))}
                style={{
                  width: 36, height: 20, borderRadius: 10, border: 'none', position: 'relative',
                  background: s.enabled ? 'var(--accent)' : 'var(--bg)',
                  outline: `1.5px solid ${s.enabled ? 'var(--accent)' : 'var(--border)'}`,
                  cursor: bad ? 'not-allowed' : 'pointer', transition: 'all .15s',
                }}
              >
                <div style={{
                  width: 14, height: 14, borderRadius: '50%', position: 'absolute', top: 2,
                  left: s.enabled ? 18 : 2, transition: 'left .15s',
                  background: s.enabled ? 'var(--accent-contrast)' : 'var(--text-dimmer)',
                }} />
              </button>
              <button
                onClick={() => onChange(servers.filter(x => x.id !== s.id))}
                title="Remove this server"
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-dimmer)', fontSize: 12 }}
              >✕</button>
            </div>
          </div>
        );
      })}

      {overlaps.map((w, i) => (
        <div key={i} style={{
          fontSize: 10.5, lineHeight: 1.5, marginBottom: 6, padding: '7px 9px',
          borderRadius: 'var(--radius)', color: 'var(--text-dim)',
          background: 'color-mix(in srgb, #d97706 12%, transparent)',
          border: '1px solid color-mix(in srgb, #d97706 30%, transparent)',
        }}>{w}</div>
      ))}

      {/* ── v5.2.4 · PRESETS ─────────────────────────────────────────────────
          Five servers that take a URL and nothing else. This existed as a
          research problem rather than a feature: nearly everything in the
          public connector directories authenticates with OAuth, which this app
          cannot do, so the ones that DO work were the hard thing to find.
          A preset fills the draft form — it does not add the server. The label,
          URL and token stay editable, the Add button is the same Add button,
          and a preset lands switched off like anything else. Adding your own
          server is unchanged and always available below. */}
      {!draft && (
        <div style={{ marginBottom: 8 }}>
          <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginBottom: 5 }}>
            Ready to use — no account needed unless noted
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {MCP_PRESETS.map(p => (
              <button
                key={p.label}
                title={p.blurb}
                onClick={() => setDraft({ ...newServer(), label: p.label, url: p.url })}
                style={{
                  fontSize: 10.5, padding: '4px 9px', borderRadius: 999, cursor: 'pointer',
                  background: 'var(--bg3)', border: '1px solid var(--border)', color: 'var(--text-dim)',
                }}
              >{p.label}{p.needsToken ? ' ⚿' : ''}{p.template ? ' ✎' : ''}</button>
            ))}
          </div>
        </div>
      )}

      {draft ? (
        <div style={{
          padding: '9px 10px', borderRadius: 'var(--radius)',
          background: 'var(--bg3)', border: '1px solid var(--border)',
        }}>
          {(() => {
            const preset = MCP_PRESETS.find(p => p.label === draft.label && p.url === draft.url);
            if (!preset) return null;
            return (
              <div style={{
                fontSize: 10, lineHeight: 1.5, color: 'var(--text-dim)', marginBottom: 6,
                padding: '6px 8px', borderRadius: 8,
                background: 'var(--bg)', border: '1px solid var(--border)',
              }}>
                {preset.blurb}
                {preset.template && <><br /><b>Edit the URL</b> before adding.</>}
                {preset.needsToken && <><br /><b>Paste a token</b> below or it will refuse the connection.</>}
              </div>
            );
          })()}
          <input
            value={draft.label}
            onChange={e => setDraft({ ...draft, label: e.target.value })}
            placeholder="Name it — e.g. Company docs"
            aria-label="Server name"
            style={{
              width: '100%', fontSize: 11.5, padding: '5px 8px', marginBottom: 5,
              borderRadius: 6, border: '1px solid var(--border)',
              background: 'var(--bg)', color: 'var(--text)',
            }}
          />
          <input
            value={draft.url}
            onChange={e => setDraft({ ...draft, url: e.target.value })}
            placeholder="https://example.com/mcp"
            aria-label="Server address"
            style={{
              width: '100%', fontSize: 11, padding: '5px 8px', marginBottom: 5,
              borderRadius: 6, border: '1px solid var(--border)',
              background: 'var(--bg)', color: 'var(--text)', fontFamily: 'var(--font-mono)',
            }}
          />
          <input
            value={draft.token ?? ''}
            onChange={e => setDraft({ ...draft, token: e.target.value })}
            type="password"
            placeholder="Access token, if the server needs one"
            aria-label="Access token"
            style={{
              width: '100%', fontSize: 11, padding: '5px 8px', marginBottom: 6,
              borderRadius: 6, border: '1px solid var(--border)',
              background: 'var(--bg)', color: 'var(--text)',
            }}
          />

          {problems.map((p, i) => (
            <div key={i} style={{
              fontSize: 10.5, lineHeight: 1.45, marginBottom: 5, padding: '5px 7px',
              borderRadius: 6, color: 'var(--text-dim)',
              background: p.level === 'error'
                ? 'color-mix(in srgb, #c0392b 12%, transparent)'
                : 'color-mix(in srgb, #d97706 10%, transparent)',
            }}>{p.level === 'error' ? '✕ ' : '! '}{p.text}</div>
          ))}

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              disabled={blocking}
              onClick={() => { onChange([...servers, draft]); setDraft(null); }}
              style={{
                flex: 1, fontSize: 11.5, padding: '6px 10px', borderRadius: 7, border: 'none',
                background: blocking ? 'var(--bg)' : 'var(--accent)',
                color: blocking ? 'var(--text-dimmer)' : 'var(--accent-contrast)',
                cursor: blocking ? 'not-allowed' : 'pointer', fontWeight: 600,
              }}
            >Add</button>
            <button
              onClick={() => setDraft(null)}
              style={{
                fontSize: 11.5, padding: '6px 10px', borderRadius: 7, cursor: 'pointer',
                background: 'none', border: '1px solid var(--border)', color: 'var(--text-dim)',
              }}
            >Cancel</button>
          </div>
          <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 6, lineHeight: 1.45 }}>
            Added servers stay switched off until you turn them on.
          </div>
        </div>
      ) : (
        <button
          onClick={() => setDraft(newServer())}
          style={{
            width: '100%', fontSize: 11, padding: '6px 10px', borderRadius: 7, cursor: 'pointer',
            background: 'var(--bg3)', border: '1px dashed var(--border)', color: 'var(--text-dim)',
          }}
        >+ Connect a server</button>
      )}
    </div>
  );
}
