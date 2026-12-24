// ── TaiThought.tsx (v6.8.8.11 session 5, Gate A; Ty 12-22) — her thinking, opened from its neuron on the stage ──
// The inspector TaiDelivery opens beside the network when he clicks "Thinking…" or "Thought": who thought it, the thinking as it
// arrives (it follows the newest line while he is at its end) and Copy / Close. Shown, never spoken. The same text stays with the
// reply in Activity › Conversations (`ThoughtText` there too), which is where an earlier reply's thinking is read.
import { useState } from 'react';
import { Button, ButtonRow } from './ui';
import { useStickToBottom } from './tai/stageLayout';
import type { ThoughtNow } from '../utils/tai/turn/thoughtNow';

export const thoughtLabel = (t: Pick<ThoughtNow, 'active'>): string => (t.active ? 'Thinking…' : 'Thought');
/** Her thinking in readable pieces: a line that is only a bold title (Gemini's summaries open with one) is a heading, every other
 *  block a paragraph; the marks for bold are not shown. Pure. */
export function thoughtBlocks(text: string): Array<{ kind: 'title' | 'text'; text: string }> {
  const bare = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '$1').trim();
  return text.replace(/\r/g, '').split(/\n{2,}/).flatMap(block => {
    const m = /^\s*(?:\*\*([^*\n]+)\*\*|#{1,4}\s+([^\n]+))\s*(?:\n([\s\S]*))?$/.exec(block);
    return m ? [{ kind: 'title' as const, text: bare(m[1] ?? m[2] ?? '') }, ...(m[3]?.trim() ? [{ kind: 'text' as const, text: bare(m[3]) }] : [])] : block.trim() ? [{ kind: 'text' as const, text: bare(block) }] : [];
  });
}
export function ThoughtText({ text }: { text: string }) {
  return <>{thoughtBlocks(text).map((b, i) => b.kind === 'title' ? <strong key={i} className="tai-thought-title">{b.text}</strong> : <p key={i} className="tai-thought-text">{b.text}</p>)}</>;
}
export function ThoughtInspector({ thought, onClose }: { thought: ThoughtNow; onClose: () => void }) {
  const follow = useStickToBottom<HTMLDivElement>(thought.text.length), [copied, setCopied] = useState('');
  const copy = async () => { try { await navigator.clipboard.writeText(thought.text); setCopied('Copied.'); } catch { setCopied('This page could not copy it.'); } };
  return <article className="tai-thought-open" data-tai-thought-card={thought.turnId}>
    <p className="tai-drawer-pitch" data-tai-thought-model>{thought.model ? `${thought.model} · ` : ''}{thought.active ? 'Thinking' : 'Thought'}</p>
    <div className="tai-thought-scroll" ref={follow.ref} onScroll={follow.onScroll} tabIndex={0} role="region" aria-label="Her thinking" data-tai-thought-body><ThoughtText text={thought.text} /></div>
    <ButtonRow>
      <Button size="sm" variant="quiet" onClick={() => void copy()} data-tai-thought-copy>Copy</Button>
      <Button size="sm" variant="quiet" onClick={onClose} data-tai-thought-close title={thought.active ? undefined : 'Click Thought to read it again, until her next reply. It also stays with the reply in Activity › Conversations.'}>Close</Button>
      {copied && <span className="ui-note" role="status">{copied}</span>}
    </ButtonRow>
  </article>;
}
