import { useState } from 'react';
import type { ProviderKey } from '../types';
import { toolsFor } from '../utils/toolCapabilities';
import { STRUCTURED_SUPPORT } from '../utils/structuredOutput';

// ── Chat tips (v4.5) ─────────────────────────────────────────────────────────
// Ty's brief: intuitive enough for a layman, and tailored per provider.
//
// So every string here obeys two rules. It never uses a word from the API docs
// where an English word exists — "looks things up online", not "invokes the
// web_search server-side tool". And it says what it CANNOT do in the same
// breath as what it can, because the surprise is always the limit, never the
// feature. The provider-specific content is generated from the same registry
// that draws the switches, so a tip cannot describe a tool the tab does not
// have.

function Section({ title, subtitle, children, open, onToggle }: {
  title: string; subtitle: string; open: boolean; onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div style={{ borderBottom: '1px solid var(--border)' }}>
      <button
        onClick={onToggle}
        aria-expanded={open}
        style={{
          display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
          gap: 10, width: '100%', padding: '11px 0', background: 'none', border: 'none',
          cursor: 'pointer', textAlign: 'left', color: 'var(--text)',
        }}
      >
        <span style={{ minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 12.5, fontWeight: 620 }}>{title}</span>
          <span style={{ display: 'block', fontSize: 10.5, color: 'var(--text-dimmer)', marginTop: 2, lineHeight: 1.45 }}>
            {subtitle}
          </span>
        </span>
        <span aria-hidden style={{ fontSize: 10, color: 'var(--text-dimmer)', marginTop: 3 }}>{open ? '▾' : '▸'}</span>
      </button>
      {open && <div style={{ paddingBottom: 13, fontSize: 11.5, lineHeight: 1.65, color: 'var(--text-dim)' }}>{children}</div>}
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 9, marginBottom: 8 }}>
      <span style={{
        flex: 'none', width: 17, height: 17, borderRadius: 999, fontSize: 9.5, fontWeight: 700,
        background: 'var(--accent-bg)', color: 'var(--accent-text)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 1,
      }}>{n}</span>
      <span style={{ minWidth: 0 }}>{children}</span>
    </div>
  );
}

const PROVIDER_LABEL: Record<ProviderKey, string> = {
  xai: 'Grok', openai: 'GPT', gemini: 'Gemini', kimi: 'Kimi', anthropic: 'Claude',
  deepseek: 'DeepSeek', zai: 'GLM', alibaba: 'Qwen',
};

export function ChatTips({ provider }: { provider: ProviderKey }) {
  const [open, setOpen] = useState<string | null>('tools');
  const specs = toolsFor(provider);
  const who = PROVIDER_LABEL[provider];
  const enforced = STRUCTURED_SUPPORT[provider];
  const toggle = (id: string) => setOpen(o => (o === id ? null : id));

  return (
    <div style={{ padding: '0 2px' }}>
      {/* ── TOOLS ─────────────────────────────────────────────────────────── */}
      <Section
        title="Tools — letting it do things"
        subtitle={specs.length
          ? `${who} has ${specs.length} built in. They are off until you switch them on.`
          : `${who} has none. It answers from what it already knows.`}
        open={open === 'tools'}
        onToggle={() => toggle('tools')}
      >
        <p style={{ marginBottom: 10 }}>
          By default a model only knows what it learned during training. A <strong>tool</strong> lets it
          go and do something first — look something up, run a calculation — and then answer using
          what it found. You turn them on in the settings rail on the right.
        </p>

        {specs.length === 0 ? (
          <p style={{
            padding: '8px 10px', borderRadius: 'var(--radius)',
            background: 'var(--bg3)', border: '1px solid var(--border)',
          }}>
            {who} has no built-in tools. That is not a fault — it is a reasoning model, and it is
            good at thinking through what you give it. If you need current facts, paste them in,
            or ask on a tab that can search.
          </p>
        ) : (
          <>
            {specs.map(t => (
              <div key={t.id} style={{
                padding: '8px 10px', borderRadius: 'var(--radius)', marginBottom: 6,
                background: 'var(--bg3)', border: '1px solid var(--border)',
              }}>
                <div style={{ fontWeight: 600, fontSize: 11.5, color: 'var(--text)' }}>
                  <span aria-hidden>{t.glyph}</span> {t.label}
                </div>
                <div style={{ marginTop: 3 }}>{t.blurb}</div>
                <div style={{ marginTop: 4, color: 'var(--text-dimmer)', fontSize: 10.5 }}>{t.detail}</div>
              </div>
            ))}
            <p style={{ marginTop: 10 }}>
              <strong>Two things worth knowing.</strong> Tools cost money per use on top of the
              conversation, so leave off what you do not need. And they run on the provider's
              machines, not yours — none of them can see your files, your archive or your keys.
            </p>
          </>
        )}
      </Section>

      {/* ── STRUCTURED OUTPUT ─────────────────────────────────────────────── */}
      <Section
        title="Answer shape — getting a form, not an essay"
        subtitle={enforced
          ? `${who} can guarantee the exact shape you ask for.`
          : `${who} cannot guarantee a shape. You can still ask, and it usually obliges.`}
        open={open === 'schema'}
        onToggle={() => toggle('schema')}
      >
        <p style={{ marginBottom: 10 }}>
          Normally you get prose. Sometimes you want the same fields every time — a verdict and a
          confidence, or a name and a date and a summary — so you can compare answers or paste
          them somewhere else. That is what <strong>Answer shape</strong> in the settings rail is for.
        </p>

        <div style={{ fontWeight: 620, color: 'var(--text)', margin: '12px 0 8px', fontSize: 11.5 }}>
          How to build one
        </div>
        <Step n={1}>Open the settings rail and find <strong>Answer shape</strong>.</Step>
        <Step n={2}>
          Start from a template if one fits — <em>Verdict</em>, <em>Pull out facts</em>,
          <em> Score something</em>. They are working examples you can edit.
        </Step>
        <Step n={3}>
          Name each field and pick its type. <strong>Text</strong> for words, <strong>Whole</strong> for
          a count, <strong>Choice</strong> when you want one of a fixed set, <strong>List</strong> for
          several short answers.
        </Step>
        <Step n={4}>
          Write a description for every field. This is the single biggest thing that improves the
          result — the model reads it. "Date in YYYY-MM-DD" gets you a date; leaving it blank gets
          you whatever it assumed.
        </Step>
        <Step n={5}>
          Untick <strong>Always present</strong> for anything optional. Tick <strong>Can be empty</strong>
          {' '}when "there isn't one" is a legitimate answer — otherwise the model invents a value
          rather than leave a gap.
        </Step>
        <Step n={6}>Press <strong>Add to prompt</strong>. The instruction goes into the message box; edit it freely.</Step>

        <div style={{ fontWeight: 620, color: 'var(--text)', margin: '12px 0 6px', fontSize: 11.5 }}>
          Why one might get rejected
        </div>
        <p style={{ marginBottom: 8 }}>
          Providers are strict, and the errors are unhelpful. The builder is designed so you cannot
          make these mistakes — but they are the reasons behind its rules:
        </p>
        <ul style={{ paddingLeft: 17, margin: 0 }}>
          <li style={{ marginBottom: 4 }}>A <strong>Choice</strong> field with no choices in it is rejected outright. Add options or switch the type.</li>
          <li style={{ marginBottom: 4 }}>Two fields with the same name is an error — the second would overwrite the first.</li>
          <li style={{ marginBottom: 4 }}>Names get tidied automatically: spaces and punctuation become underscores, and a name starting with a digit gets a prefix.</li>
          <li style={{ marginBottom: 4 }}>Past roughly <strong>64 fields</strong>, or <strong>256 options</strong> in one choice, the guarantee weakens and the model starts approximating.</li>
          <li>"Can be empty" is not the same as optional. Optional means the field may be absent; can-be-empty means it is there but holds nothing.</li>
        </ul>

        {!enforced && (
          <p style={{
            marginTop: 10, padding: '8px 10px', borderRadius: 'var(--radius)',
            background: 'color-mix(in srgb, #d97706 12%, transparent)',
            border: '1px solid color-mix(in srgb, #d97706 30%, transparent)',
          }}>
            On {who} this is a polite request rather than an enforced contract. It usually comes back
            right. If you need it to be right <em>every</em> time, ask on a tab that can enforce it.
          </p>
        )}
      </Section>

      {/* ── SLASH ─────────────────────────────────────────────────────────── */}
      <Section
        title="The / menu — shortcuts while you type"
        subtitle="Type a slash at the start of the message box."
        open={open === 'slash'}
        onToggle={() => toggle('slash')}
      >
        <p style={{ marginBottom: 10 }}>
          Type <code style={{
            fontFamily: 'var(--font-mono)', fontSize: 11, padding: '1px 4px',
            borderRadius: 4, background: 'var(--bg3)',
          }}>/</code> at the <strong>start</strong> of an empty message box and a menu appears.
          Keep typing to filter, arrow keys to move, Enter to pick. It rewrites what you have
          written rather than sending anything.
        </p>
        <p style={{ marginBottom: 10 }}>
          The list changes per tab, because the tabs can do different things. On this one you will
          see {specs.length
            ? <>shortcuts for {who}'s {specs.length === 1 ? 'tool' : `${specs.length} tools`}</>
            : <>no tool shortcuts, because {who} has none</>}, plus the answer-shape shortcut and the
          general framing helpers.
        </p>
        <p style={{
          padding: '8px 10px', borderRadius: 'var(--radius)',
          background: 'var(--bg3)', border: '1px solid var(--border)',
        }}>
          <strong>A slash command never switches a tool on.</strong> It writes the request; you still
          have to flip the switch in the settings rail. Turning on something billable because you
          typed a slash would be a nasty surprise, so it does not happen.
        </p>
      </Section>
    </div>
  );
}
