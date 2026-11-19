// v6.8.7.5 Gate 9 — the Roundtable writes the brief. briefFromRoundtable reads the agreed outcome (the chair's stated ASK and
// ACCEPTANCE when it wrote one, else the outcome text and its checklist) and carries dissent as open questions for the Lead;
// a READY_FOR_HUB chair is asked to write that brief. Mounted: a finished READY_FOR_HUB discussion in the REAL
// RoundtableWorkspace offers "Send to Hub as a brief", which opens the Send to Hub sheet (the same one the Files pane opens)
// with the brief filled in; "Start in the Hub" hands exactly that brief (and the picked files) to the Hub. $0 — no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { RoundtableWorkspace } from '../../src/components/RoundtableWorkspace';
import { newProject, saveProjects } from '../../src/utils/projectChat';
import { briefFromRoundtable, readStatedBrief, stanceById, verdictInstruction, HUB_BRIEF_INSTRUCTION, type RoundtableMessage } from '../../src/utils/roundtable';
import type { BriefJobRequest } from '../../src/utils/hubBrief';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
/* This DOM has no layout engine. */{ const proto = Object.getPrototypeOf(document.createElement('div')) as { scrollTo: () => void; scrollIntoView: () => void }; proto.scrollTo = () => {}; proto.scrollIntoView = () => {}; }

const human = (content: string): RoundtableMessage => ({ role: 'user', content } as RoundtableMessage);
const seat = (speaker: string, content: string): RoundtableMessage => ({ role: 'assistant', speaker, content } as RoundtableMessage);
const CHAIR = 'We agree on a small page.\n\nASK: Build a countdown timer page that starts at 5 seconds.\nACCEPTANCE:\n- It counts down from 5 to 0\n- It beeps at zero\n\nVERDICT: READY_FOR_HUB | CONFIDENCE: high';
const TRANSCRIPT = [human('Plan the timer page.'), seat('gpt', 'Use minutes, not seconds.\nDISSENT: minutes are easier to read'), seat('anthropic', CHAIR)];
const EDS = stanceById('engineering-design-sprint');
/* This DOM does not reflect a controlled field's value, so the value React rendered is read from its props. */
const valueOf = (el: Element | null) => { assert.ok(el, 'the field exists'); return (el as unknown as Record<string, { value?: string }>)[Object.keys(el).find(k => k.startsWith('__reactProps$'))!].value; };
const cfg = { participants: ['anthropic', 'gpt'] as never, builder: 'anthropic' as never };

proves({ claim: 'v6875.gate9.roundtable_brief', id: 'v6875.gate9.brief_from_the_agreed_outcome_with_dissent_as_open_questions', evidence: 'production-behavior', sourceRef: 'roundtable.briefFromRoundtable / readStatedBrief / verdictInstruction' }, () => {
  const b = briefFromRoundtable({ stance: EDS, cfg, transcript: TRANSCRIPT, sinceIndex: 0 });
  assert.deepEqual(b, { ask: 'Build a countdown timer page that starts at 5 seconds.', acceptance: ['It counts down from 5 to 0', 'It beeps at zero'], open: ['GPT dissented: minutes are easier to read'], verdict: 'READY_FOR_HUB', source: 'stated-brief' });
  /* No stated brief: the chair's outcome text is the ask, its checklist the acceptance lines; markers are dropped. */
  const plain = briefFromRoundtable({ stance: EDS, cfg, transcript: [human('Go.'), seat('anthropic', 'Make the timer page.\n- [ ] It counts down\n- [x] It beeps\nVERDICT: READY_FOR_HUB')], sinceIndex: 0 });
  assert.deepEqual([plain.ask, plain.acceptance, plain.source], ['Make the timer page.', ['It counts down', 'It beeps'], 'chair']);
  /* What you typed wins, and your unresolved lines join the room's dissent. */
  const typed = briefFromRoundtable({ stance: EDS, cfg, transcript: TRANSCRIPT, sinceIndex: 0, outcome: 'A stopwatch instead.', unresolved: '- Which colour?' });
  assert.deepEqual([typed.ask, typed.open, typed.source], ['A stopwatch instead.', ['GPT dissented: minutes are easier to read', 'Which colour?'], 'your-outcome']);
  /* A stance without a room verdict still writes a brief from the last reply. */
  const panel = briefFromRoundtable({ stance: stanceById('panel'), cfg, transcript: [human('Hi'), seat('gpt', 'Build a notes app.')], sinceIndex: 0 });
  assert.deepEqual([panel.ask, panel.source], ['Build a notes app.', 'last-reply']);
  assert.equal(briefFromRoundtable({ stance: EDS, cfg, transcript: [], sinceIndex: 0 }).source, 'none');
  assert.equal(readStatedBrief('no brief here'), null);
  /* A READY_FOR_HUB chair is asked for the brief; a stance without that verdict is not. */
  assert.ok(verdictInstruction(EDS, { finalRound: true, isChair: true }).includes(HUB_BRIEF_INSTRUCTION));
  assert.ok(!verdictInstruction(stanceById('design-sprint'), { finalRound: true, isChair: true }).includes(HUB_BRIEF_INSTRUCTION));
  assert.ok(!verdictInstruction(EDS, { finalRound: true, isChair: false }).includes(HUB_BRIEF_INSTRUCTION), 'only the chair writes it');
});

await provesAsync({ claim: 'v6875.gate9.roundtable_brief', id: 'v6875.gate9.send_to_hub_writes_the_brief_and_starts_it', evidence: ['production-mount', 'production-behavior'], sourceRef: 'RoundtableWorkspace room verdict (READY_FOR_HUB) / Files › Send to Hub → RoundtableBriefFields → onStartHubJob (App: requestBriefJob → HubWorkspace → hubCommands.start)' }, async () => {
  const p = newProject('Timer room');
  p.roundtable = { participants: ['anthropic', 'gpt'], builder: 'anthropic', stanceId: 'engineering-design-sprint', models: { anthropic: 'claude-sonnet-5-5', gpt: 'gpt-6.1-sol' }, rounds: 1 } as never;
  const REF = { kind: 'repository', repositorySnapshot: 'snap1', path: 'src/timer.ts', lineStart: 3, lineEnd: 9, seat: 'Claude' };
  p.chats[0].messages = [...TRANSCRIPT.slice(0, 2), { ...TRANSCRIPT[2], sourceRefs: [REF] }] as never;
  p.files = [{ id: 'f1', name: 'DESIGN.md', text: '# Timer\nFive seconds.', bytes: 21, addedAt: 1 } as never];
  await saveProjects('compare', [p]);
  const started: BriefJobRequest[] = [];
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host);
  const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
  await act(async () => root.render(<RoundtableWorkspace connections={[]} available={['anthropic', 'gpt'] as never} models={{ anthropic: [{ id: 'claude-sonnet-5-5', label: 'Claude' }], gpt: [{ id: 'gpt-6.1-sol', label: 'GPT' }] } as never}
    runSpeaker={async () => {}} onStartHubJob={req => { started.push(req); }} />));
  await settle(120);
  try {
    const offer = host.querySelector('[data-room-verdict="READY_FOR_HUB"] [data-rt-ready-for-hub]') as HTMLButtonElement;
    assert.ok(offer, 'a READY_FOR_HUB verdict offers the brief');
    await act(async () => offer.click()); await settle();
    const brief = document.querySelector('[data-rt-brief]')!;
    assert.equal(brief.getAttribute('data-rt-brief'), 'stated-brief');
    assert.equal(valueOf(brief.querySelector('[data-rt-brief-ask]')), 'Build a countdown timer page that starts at 5 seconds.');
    assert.equal(valueOf(brief.querySelector('[data-rt-brief-acceptance]')), 'It counts down from 5 to 0\nIt beeps at zero');
    assert.equal(valueOf(brief.querySelector('[data-rt-brief-open]')), 'GPT dissented: minutes are easier to read');
    assert.ok(![...document.querySelectorAll('.hub-sheet button')].some(b => b.textContent === 'Open Hub draft'), 'the old hand set-up button is gone (Ty, 2026-11-19)');
    const start = document.querySelector('[data-rt-brief-start]') as HTMLButtonElement;
    assert.ok(start && !start.disabled);
    await act(async () => start.click()); await settle();
    assert.equal(started.length, 1);
    const { handoff, ...req } = started[0];
    assert.deepEqual({ ...req, files: req.files.map(f => f.name) }, { name: 'Timer room → crew', ask: 'Build a countdown timer page that starts at 5 seconds.', acceptance: ['It counts down from 5 to 0', 'It beeps at zero'], open: ['GPT dissented: minutes are easier to read'], files: ['DESIGN.md'] });
    assert.deepEqual(handoff!.evidence, [REF], 'the real source evidence behind the latest answers travels with the brief');
    assert.deepEqual([handoff!.outcome, handoff!.dissent, handoff!.files], ['Build a countdown timer page that starts at 5 seconds.', ['GPT dissented: minutes are easier to read'], [{ name: 'DESIGN.md' }]]);
    assert.equal(document.querySelector('[data-rt-brief]'), null, 'the sheet closes');
  } finally { await act(async () => root.unmount()); host.remove(); }
});

finishEvidenceSuite('v6.8.7.5 Gate 9 · the Roundtable writes the brief · $0');
