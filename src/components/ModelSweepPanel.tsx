/* ── ModelSweepPanel (v6.0) ───────────────────────────────────────────────────
   "Is there anything new on my keys?" answered for nothing: every provider's
   model list endpoint is free. Each live catalog records raw discovery before curation; anything the key can call that the build does
   not list is shown by id. xAI is driven by CHAT_MODELS (no public list
   endpoint on the inference key), so it is named as such rather than faked. */
import { useState } from 'react';
import { fetchOpenAIModels, catalogReadout } from '../utils/openai';
import { fetchGeminiCatalog, getGeminiKey } from '../utils/gemini';
import { fetchKimiCatalog, getKimiKey } from '../utils/kimi';
import { fetchClaudeCatalog, ANTHROPIC_KEY_STORAGE } from '../utils/anthropic';

import { discoveries, lifecycleSummary } from '../utils/modelDiscovery';
import type { Provider } from '../utils/modelCapabilities';
interface Row { provider: string; summary: string; fresh: string[]; error?: string }

export function ModelSweepPanel({ openaiKey }: { openaiKey?: string }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [at, setAt] = useState<number | null>(null);

  async function sweep() {
    setBusy(true);
    const out: Row[] = [];
    const canonical = (provider: string, key: Provider, error?: string): Row => {
      const c = lifecycleSummary(key);
      return { provider, error, summary: `${c.offered} observed · ${c.supported} supported · ${c.alias} aliases · ${c.deprecated} deprecated · ${c.retired} retired · ${c['known-unsupported']} known unsupported`,
        fresh: discoveries().filter(d => d.provider === key && d.lifecycle === 'new').map(d => d.model) };
    };
    const claudeKey = (() => { try { return localStorage.getItem(ANTHROPIC_KEY_STORAGE) || ''; } catch { return ''; } })();
    const jobs: Array<Promise<Row>> = [
      openaiKey
        ? fetchOpenAIModels(openaiKey).then(() => canonical('GPT', 'openai', catalogReadout().error))
          .catch(e => canonical('GPT', 'openai', String(e)))
        : Promise.resolve(canonical('GPT', 'openai', 'no key')),
      getGeminiKey()
        ? fetchGeminiCatalog(getGeminiKey()!).then(c => canonical('Gemini', 'gemini', c.error))
          .catch(e => canonical('Gemini', 'gemini', String(e)))
        : Promise.resolve(canonical('Gemini', 'gemini', 'no key')),
      getKimiKey()
        ? fetchKimiCatalog(getKimiKey()).then(c => canonical('Kimi', 'kimi', c.error))
          .catch(e => canonical('Kimi', 'kimi', String(e)))
        : Promise.resolve(canonical('Kimi', 'kimi', 'no key')),
      claudeKey
        ? fetchClaudeCatalog(claudeKey).then(c => canonical('Claude', 'anthropic', c.problem ?? undefined))   // v6.7 — a failed list call is a FAILURE, not "all known"
          .catch(e => canonical('Claude', 'anthropic', String(e)))
        : Promise.resolve(canonical('Claude', 'anthropic', 'no key')),
    ];
    out.push(...await Promise.all(jobs));
    out.push({ provider: 'xAI', summary: 'Curated catalog', fresh: [], error: 'no list endpoint on the inference key — CHAT_MODELS is the catalog; check docs.x.ai/developers/models' });
    setRows(out); setAt(Date.now()); setBusy(false);
  }

  return (
    <div className="card">
      <div className="card-title">Model sweep</div>
      <div className="card-subtitle">Free: lists what each key can call and shows the canonical model lifecycle and qualification backlog.</div>
      <button className="btn btn-ghost" disabled={busy} onClick={() => void sweep()} title="One request per provider; model lists are not billed.">
        {busy ? 'Checking…' : 'Check for new models'}
      </button>
      {rows && (
        <div style={{ marginTop: 10, fontSize: 11.5, lineHeight: 1.5 }}>
          {rows.map(r => (
            <div key={r.provider} style={{ padding: '5px 0', borderTop: '1px solid var(--border)' }}>
              <strong>{r.provider}</strong>
              {r.error && <span style={{ color: 'var(--text-dimmer)' }}> — {r.error}</span>}
              <span> · {r.summary}</span>
              {r.fresh.length > 0 && <span> — <span style={{ color: 'var(--accent)' }}>{r.fresh.length} new / unqualified</span>: <code style={{ overflowWrap: 'anywhere' }}>{r.fresh.join(', ')}</code></span>}
            </div>
          ))}
          {at && <div style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 4 }}>Checked {new Date(at).toLocaleTimeString()}. Raw discovery and New Models share this lifecycle authority. New IDs require qualification before selection.</div>}
        </div>
      )}
    </div>
  );
}
