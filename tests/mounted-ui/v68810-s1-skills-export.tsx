// v6.8.8.10 session 1 (0.5) mounted: Check-up › Scoreboard shows each brain's latest Conversation replay with its own Export CSV
// beside it, named by the brain's display name, and the run card's finish line names the brains that ran. Made-up results, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { CheckResults } from '../../src/components/insights/CheckResults';
import { CheckRunCard } from '../../src/components/insights/CheckRunCard';
import type { CheckRun } from '../../src/components/insights/useCheckRun';
import { REPLAY_TURNS, type ReplayResult } from '../../src/utils/tai/telemetry/replay';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const NOW = Date.UTC(2026, 10, 12);

const replay = (): ReplayResult => ({
  progress: { done: REPLAY_TURNS.length, total: REPLAY_TURNS.length, state: 'finished', part: 'replay', elapsedMs: 1 }, since: NOW, records: [], errandsCancelled: 0,
  judged: REPLAY_TURNS.map(t => ({ id: t.id, conversation: t.conversation, act: t.act, found: 0, right: false, checks: [{ name: 'found', ok: false, why: 'x' }] })),
} as unknown as ReplayResult);
const runs = [
  { check: 'replay', brainId: 'local:qwen3.5-4b', name: 'Qwen 3.5 4B', at: NOW, state: 'done', replay: replay() },
  { check: 'replay', brainId: 'local:gemma4-e4b', name: 'Gemma 4 E4B', at: NOW, state: 'done', replay: replay() },
];
const fake = (over: Partial<CheckRun> = {}) => ({ runs, lastCheckup: null, list: null, failed: null, running: false, ...over }) as unknown as CheckRun;
const mount = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

await provesAsync({ ...C, id: 'v68810.s1.skills.export_csv_beside_each_brains_replay', sourceRef: 'CheckResults.tsx, ConversationReplay.tsx ReplayResults' }, async () => {
  const m = await mount(<CheckResults run={fake()} />);
  try {
    // v6.8.8.11 s5 (Gate C4, rule 19): one card per run; the card names the brain and carries its Export CSV; its detail opens on demand.
    const cards = [...m.host.querySelectorAll('[data-sk-run-row]')];
    assert.equal(cards.length, 2, 'one result card per brain');
    for (const [i, name] of ['Qwen 3.5 4B', 'Gemma 4 E4B'].entries()) {
      const card = cards[i]!;
      assert.ok(card.textContent!.includes(name) && card.textContent!.includes('Conversation replay') && card.textContent!.includes('Finished'), 'the card names the brain, the check and its state');
      const ex = card.querySelector('[data-sk-export-replay]');
      assert.ok(ex, `${name}: an Export control sits inside its own result`);
      assert.equal(ex!.textContent, 'Export CSV');
      assert.match(ex!.getAttribute('aria-label') ?? '', new RegExp(name), 'the control says whose result it exports');
      assert.ok(card.querySelector(`[data-sk-replay-brain="${card.getAttribute('data-sk-run-row')}"]`), 'and its sentences are one press away');
    }
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v68810.s1.skills.finish_line_names_the_brain', sourceRef: 'CheckRunCard.tsx' }, async () => {
  const m = await mount(<CheckRunCard run={fake({ options: [], check: 'replay', line: '', setCheck: () => undefined, setPicked: () => undefined, start: () => undefined, stop: () => undefined, all: { id: 'all' } } as never)} />);
  try {
    const line = m.host.querySelector('[data-ins-check-done]')?.textContent ?? '';
    assert.match(line, /Qwen 3\.5 4B: finished/); assert.match(line, /Gemma 4 E4B: finished/);
  } finally { await m.unmount(); }
});

finishEvidenceSuite('v68810-s1-skills-export');
