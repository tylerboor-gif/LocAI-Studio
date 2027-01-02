// v6.9 session 2, Gate C — the page ./run.mjs opens in headless Chromium: the real "Distill to Build Plan" button and window where TIA's transcript and the Roundtable show it, with the app's
// own stylesheet. Stand-ins: who writes it (a DistillHost that answers in pieces, costs, fails and can be stopped, as App.tsx's does), a made-up conversation, and the launcher.
import '../../../src/index.css';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiTranscriptReview, TaiTranscriptSheet } from '../../../src/components/TaiTranscriptHistory';
import { RoundtableWorkspace } from '../../../src/components/RoundtableWorkspace';
import { DistillButton } from '../../../src/components/DistillPlanModal';
import { ExportButton } from '../../../src/components/ExportButton';
import { distillState, setDistillHost, type DistillHost } from '../../../src/utils/distillBuildPlan';
import { subscribeHubSeed } from '../../../src/utils/hubSeed';
import { newTaiSession, type TaiSessionV1 } from '../../../src/utils/tai/sessionProtocol';
import { setPaidChoice, spokenLevel, paidModelOf } from '../../../src/utils/tai/brains/paidChoice';
import { saveCloudPrefs } from '../../../src/utils/tai/cloudPrefs';
import { ensureRoundtablesLoaded, updateRoundtables } from '../../../src/utils/roundtableStore';
import { newProject } from '../../../src/utils/projectChat';

const AT = Date.UTC(2026, 5, 3, 15, 0, 0), pause = (ms: number) => new Promise(r => setTimeout(r, ms));
export const SECRET = 'the landlord wrote that rent goes up in March';
const PLAN = `# Autumn menu page — Build Plan

## Goal & Scope
One page for the bakery's autumn menu, with prices and allergens [T1].

## Locked Decisions
- The page shows the two new breads first [T3].
- Prices include tax [T3].

## Architecture & Files
The page is menu.html, styled by menu.css [T2].

## Ordered Phases / Steps
1. Write the list of breads with prices [T1].
2. Mark each allergen beside its bread [T1].
3. Put the two new breads first [T3].

## Verification & Acceptance Checks
Open the page on a phone and read every price and allergen.

## Out of Scope
Online ordering was put off [T3].

## Claim Appendix
- [T1] The menu page shows each bread with its price and allergens. (proof: behaviour)
- [T3] The two new breads stand first on the page. (proof: artifact)
`;
const NO_CLAIMS = PLAN.replace(/## Claim Appendix[\s\S]*$/, '## Claim Appendix\nNothing was said about this.\n');

/** What a test may turn: `hold` stops after `holdAt` pieces; `fail`: the words it fails with; `plan`: 'bare' has no claim. */
const ctl = { hold: false, holdAt: 6, fail: '', plan: 'whole', cost: 0.0421, /** how many answers end for want of room */ cut: 0, /** what each answer in turn costs; null: nobody says */ costs: null as Array<number | null> | null };
const seen = { speak: [] as Array<{ model: string; prompt: string; aborted?: boolean }>, local: [] as string[], booked: [] as number[], hub: [] as any[], downloads: [] as Array<{ name: string; text: string }> };
async function write(text: string, signal: AbortSignal, piece: (s: string) => void, stopped: () => void) {
  const pieces = text.match(/[^\n]*\n?/g)!.filter(Boolean);
  for (let i = 0; i < pieces.length; i++) {
    await pause(8); while (ctl.hold && i >= ctl.holdAt && !signal.aborted) await pause(20);
    if (signal.aborted) { stopped(); throw new DOMException('Cancelled', 'AbortError'); }
    if (ctl.fail && i === 3) throw new Error(ctl.fail);
    piece(pieces[i]!);
  }
}
const model = (provider: string, id: string, label: string, input: number, output: number) => ({ speaker: provider, model: { provider, model: id, label, context: 1_000_000, output: { max: 64_000 }, price: { input, output } } });
const host = {
  paid: () => [model('xai', 'grok-4.6', 'Grok 4.6', 2, 6), model('anthropic', 'claude-sonnet-5-6', 'Claude Sonnet 5.6', 3, 15), model('gemini', 'gemini-4-hydrogen', 'Gemini 4 Hydrogen', 2, 10)],
  local: () => ({ key: 'qwen3.5-4b', name: 'Qwen 3.5 4B', context: 16_000, output: 8_000 }),
  // A failure part way is one nobody can price, as the real sender books it: a cost of nothing known.
  speak: async (a: any) => {
    const call = { model: a.model, prompt: a.messages[0].content, aborted: false }; seen.speak.push(call);
    const more = a.messages.length > 1;   // it is going on where it ran out of room
    await write(more ? '\nAnd one thing more.\n' : ctl.plan === 'bare' ? NO_CLAIMS : PLAN, a.signal, a.onChunk, () => { call.aborted = true; a.onCost(0.012); }).catch(e => { if (!call.aborted) a.onCost(0); throw e; });
    if (ctl.cut > 0) { ctl.cut--; a.onFinishReason('length'); }
    const usd = ctl.costs ? ctl.costs.shift() ?? null : ctl.cost; if (usd !== null) a.onCost(usd);
  },
  askLocal: (key: string) => async (_s: string, user: string, o: any) => { seen.local.push(key); let out = ''; await write(PLAN, o.signal, p => { out += p; o.onText?.(p); }, () => {}); return out; },
  permitted: () => ({}), booked: (_p: string, _m: string, usd: number) => { seen.booked.push(usd); },
} as unknown as DistillHost;

function session(turns: number): TaiSessionV1 {
  const s = newTaiSession({ sessionId: 'tia-autumn', mode: 'text', at: AT });
  const user = (id: string, text: string) => ({ id, role: 'user', text, source: 'typed', status: 'final', at: AT } as any);
  const hers = (id: string, text: string, more: object = {}) => ({ id, role: 'assistant', responseId: `r-${id}`, generatedText: text, heardText: '', delivery: 'text-only', source: 'qwen-local', speechSource: 'none', at: AT, ...more } as any);
  s.turns = [user('t1', 'Make the autumn menu page for the bakery, with prices and allergens beside every bread.'), hers('t2', 'I will keep it to menu.html with menu.css.'), user('t3', 'Put the two new breads first on the page. Prices include tax, and no online ordering yet.'), hers('t4', `From your mail: ${SECRET}.`, { restrictedSources: ['mail'] })].slice(0, turns);
  return s;
}
const exportChoice = <ExportButton label="Export conversation" formats={['json', 'markdown']} onExport={() => {}} />;
const rows: string[] = [];
function Sheet() { const [open, setOpen] = useState(true); return open ? <TaiTranscriptSheet record={null} session={session(4)} exportChoice={exportChoice} onClose={() => setOpen(false)} /> : <p data-sheet-shut>closed</p>; }
function Row() {
  return <div data-row tabIndex={0} onClick={() => rows.push('click')} onKeyDown={e => rows.push(`key ${e.key}`)} style={{ padding: 24 }}>A table of three <DistillButton kind="interact" id="row" source={() => ({ kind: 'interact', id: 'row', title: 'A row', by: 'Grok', messages: [{ role: 'user', content: 'Make the menu page.' } as never] })} /></div>;
}
async function roundtable() {
  await ensureRoundtablesLoaded(); const p = newProject('Corner bakery'); p.roundtable = { participants: ['xai', 'anthropic'], models: { xai: 'grok-4.6', anthropic: 'claude-sonnet-5-6' }, rounds: 1, spendCeiling: 1 } as never;
  p.chats[0]!.title = 'Autumn menu'; p.chats[0]!.messages = [{ role: 'user', content: 'What should the autumn menu page hold?' }, { role: 'assistant', speaker: 'xai', model: 'grok-4.6', content: 'Prices and allergens.', participation: { status: 'completed' } }, { role: 'assistant', speaker: 'anthropic', model: 'claude-sonnet-5-6', content: 'The two new breads first.', participation: { status: 'completed' } }] as never;
  updateRoundtables([p]);
  return <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}><RoundtableWorkspace connections={[]} available={['xai', 'anthropic'] as never} models={{ xai: [{ id: 'grok-4.6', label: 'Grok 4.6' }], anthropic: [{ id: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6' }] } as never} runSpeaker={async () => {}} /></div>;
}

const realCreate = URL.createObjectURL.bind(URL), blobs = new Map<string, Blob>();
URL.createObjectURL = (b: Blob | MediaSource) => { const u = realCreate(b); blobs.set(u, b as Blob); return u; };
const realClick = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function () { if (this.download) { const name = this.download, b = blobs.get(this.href)!; void b.text().then(text => seen.downloads.push({ name, text })); return; } realClick.call(this); };
subscribeHubSeed(r => { seen.hub.push(r); });
globalThis.fetch = (async () => new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;

async function mount(scene: 'tia' | 'empty' | 'sheet' | 'row' | 'roundtable', o: { sealed?: boolean } = {}) {
  localStorage.clear(); if (o.sealed) saveCloudPrefs({ zeroEgress: true });
  const chosen = paidModelOf('gemini-4-hydrogen')!; setPaidChoice({ provider: 'gemini', model: chosen.id, level: spokenLevel(chosen), maxOutput: 4096, tools: [] } as never);
  setDistillHost(host);
  const node = scene === 'sheet' ? <Sheet /> : scene === 'row' ? <Row /> : scene === 'roundtable' ? await roundtable()
    : <div style={{ maxWidth: 720, margin: '0 auto', padding: 24 }}><TaiTranscriptReview record={null} session={session(scene === 'empty' ? 0 : 4)} exportChoice={exportChoice} /></div>;
  createRoot(document.getElementById('root')!).render(node);
}
(window as any).dz = { mount, ctl, seen, rows, state: () => distillState('tia:tia-autumn') };
