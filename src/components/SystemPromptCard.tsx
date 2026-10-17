// ── components/SystemPromptCard.tsx (v5.2.7.1) ───────────────────────────────
//
// The Account tab's answer to "what is this app putting in front of my model?"
// See utils/systemPrompts.ts for why that question deserved an answer.

import { useEffect, useState } from 'react';
import {
  systemPromptDefs, systemPromptFor, setSystemPrompt, isOverridden,
  subscribeSystemPrompts, legacyChatPrompts,
} from '../utils/systemPrompts';
import { InstructionRegistry } from './InstructionRegistry';

export function SystemPromptCard({ provider, label }: { provider: string; label: string }) {
  const [, bump] = useState(0);
  useEffect(() => subscribeSystemPrompts(() => bump(n => n + 1)), []);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const defs = systemPromptDefs(provider);
  const legacy = legacyChatPrompts();

  return (
    <div className="card">
      <div className="card-title">Core system prompts</div>
      <div className="card-subtitle">
        Text this app adds to your requests to {label} before your own message. It is sent on
        every turn, you are billed for it as input, and it shapes every answer you read — so
        it is here rather than only in the code.
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
        {defs.map(d => {
          const value = systemPromptFor(d.id, d.fallback);
          const overridden = isOverridden(d.id);
          return (
            <div key={d.id} data-system-prompt-id={d.id} className="mem-row">
              <div className="mem-head" style={{ cursor: 'default' }}>
                <span className="mem-name">{d.label}</span>
                <span className="mem-prov">{d.where}</span>
                {overridden && <span className="wlog-count">edited</span>}
              </div>
              <div className="mem-body">
                {editing === d.id ? (
                  <>
                    <textarea
                      className="mem-edit"
                      value={draft}
                      onChange={e => setDraft(e.target.value)}
                      spellCheck={false}
                    />
                    <div className="mem-actions">
                      <span className="mem-prov">
                        {draft.length.toLocaleString()} characters · roughly
                        {' '}{Math.round(draft.length / 4).toLocaleString()} tokens on every turn
                      </span>
                      <button
                        className="btn btn-ghost"
                        onClick={() => { setSystemPrompt(d.id, draft); setEditing(null); }}
                      >Save</button>
                      <button className="btn btn-ghost" onClick={() => setEditing(null)}>Cancel</button>
                    </div>
                  </>
                ) : (
                  <>
                    <pre className="mem-pre"><code>{value}</code></pre>
                    {d.id === 'chat' && legacy.length > 0 && <details className="account-legacy-prompts">
                      <summary>{legacy.some(p => p.active) ? 'Active legacy provider overrides' : 'Retained legacy provider overrides'}</summary>
                      <p>Earlier provider edits are preserved below. Saving or resetting this shared prompt applies it to every provider; these values remain available for reference.</p>
                      {legacy.map(p => <div key={p.provider}><strong>{p.provider}</strong><pre className="mem-pre"><code>{p.text}</code></pre></div>)}
                    </details>}
                    {d.derived && (
                      /* Shown, not editable — and SAID so. An account page that
                         listed only the editable half would be exactly the
                         partial account this card exists to replace. */
                      <p className="wlog-note" style={{ marginTop: 8 }}>
                        <b>Also sent, composed per turn:</b> {d.derived}
                      </p>
                    )}
                    <div className="mem-actions">
                      {/* v5.3.2.2 — no Edit where the transport ignores an
                          override. An editable field that is never read is the
                          lying control this page exists to remove. */}
                      {d.readOnly ? (
                        <span className="mem-prov">
                          Not editable — this surface sends no system prompt of its own.
                        </span>
                      ) : (
                        <button
                          className="btn btn-ghost"
                          onClick={() => { setEditing(d.id); setDraft(value); }}
                        >Edit</button>
                      )}
                      {(overridden || (d.id === 'chat' && legacy.some(p => p.active))) && (
                        <button
                          className="btn btn-ghost"
                          onClick={() => setSystemPrompt(d.id, '')}
                        >Reset to default</button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {provider === 'all' && <InstructionRegistry />}
    </div>
  );
}
