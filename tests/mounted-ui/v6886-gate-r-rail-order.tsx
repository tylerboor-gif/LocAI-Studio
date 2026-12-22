// v6.8.8.6 Gate R (Ty, 12-05): the Companion's right rail in one order for every brain card; "no strays, no orphaned text".
// v6.8.8.11 s5 Gate B (Ty 12-22, locked; rule 19: rewritten from Gate R's and 2B's order), top to bottom: Working mode, Conversation style, the brain
//   cards (MacGPT and Notes only under "More brains"), Deep brain (hybrid card only), the selected model's parameters, the cost line and the macOS
//   text (start), then the quiet pills: Tools (the model's own tools first, then the composer commands) and Wake phrases (ambient modes only). "How
//   TIA is set up" and the history row are gone. Usage rail: the Shortcuts and Readiness pills and the Diagnostics slot, the status, the links to her
//   pages, the retired notice, session usage last.
// jsdom has no layout: order is document order, never pixels (the browser layout is scripts/boot-check.mjs). The real TestLab / TaiAppHost
// mount and the real launcher store; every provider call is refused. $0, no network, made-up data only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { TestLab } from '../../src/pages/TestLab';
import { BannerSlot } from '../../src/components/TipsSlot';
import { idbPutStrict } from '../../src/utils/idb';
import { saveTaiTransportPreference } from '../../src/utils/tai/voicePrefs';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { setMemoryTransportForTests } from '../../src/utils/tai/memory/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
const g = globalThis as { getComputedStyle?: (el: Element) => unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = (el: Element) => ({ display: (el as HTMLElement).closest?.('[hidden]') ? 'none' : 'block', visibility: 'visible', getPropertyValue: () => '' });
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined, what = 'something to click') => { assert.ok(el, what); await act(async () => { (el as HTMLElement).click(); }); await settle(); };
const escape = (el: EventTarget) => { const e = document.createEvent('Event') as Event & { key: string }; e.initEvent('keydown', true, true); Object.defineProperty(e, 'key', { value: 'Escape' }); el.dispatchEvent(e); };
// The test DOM has no focus model: record focus() calls (as export-button-portal does). Never hand a DOM node to assert.equal:
// printing a linkedom node on failure never finishes.
const elementProto = Object.getPrototypeOf(Object.getPrototypeOf(document.createElement('button')));
let focusedNode: Element | null = null;
Object.defineProperty(elementProto, 'focus', { configurable: true, value(this: Element) { focusedNode = this; } });
Object.defineProperty(document, 'activeElement', { configurable: true, get: () => focusedNode });
const html = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ');

// The launcher: the real store for the Activity records; every other call answers like a stopped launcher (no provider, no network).
const realFetch = globalThis.fetch;
const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1' } as Record<string, string>)[k] });
const server = createServer(async (req, res) => {
  const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
  if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
});
await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
const port = (server.address() as { port: number }).port;
const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
setActivityTransportForTests(localFetch); setMemoryTransportForTests(localFetch);
globalThis.fetch = (async (input: RequestInfo | URL) => {
  const u = String(input);
  assert.ok(u.startsWith('/launcher/'), `no provider endpoint: ${u}`);
  if (/^\/launcher\/tai\/remote\/(inbox|stop)\b/.test(u)) return Response.json({ enabled: false, item: null, seq: 0 });
  if (/^\/launcher\/tai\/(activity|triggers)/.test(u)) return Response.json(/triggers/.test(u) ? { triggers: [], runs: [], pending: [], loadError: null, now: 0 } : { entries: [], retention: '1-year' });
  if (u.startsWith('/launcher/tai/memory/')) return Response.json({ error: 'not in this test' }, { status: 503 });
  return Response.json({ state: 'stopped', configured: { pythonExists: true, modelExists: true } });
}) as typeof fetch;

async function mountCompanion() {
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  const host = document.createElement('div'), rail = document.createElement('div'), usage = document.createElement('div');
  host.className = 'app-shell'; document.body.append(host, rail, usage);
  const root = createRoot(host);
  saveTaiTransportPreference('qwen-apple'); saveDeepBrain('pcc');
  await act(async () => root.render(<><BannerSlot /><TestLab active settingsRailEl={rail} usageRailEl={usage} onNavigate={async () => { throw Error('No automatic navigation'); }} /></>)); await settle(250);
  return { host, rail, usage, close: async () => { await act(async () => root.unmount()); host.remove(); rail.remove(); usage.remove(); saveTaiTransportPreference('qwen-apple'); } };
}
/** Document order of selectors inside one container: every one must exist, and each must come after the one before it. */
function assertOrder(within: Element, sels: string[], what: string) {
  const all = [...within.querySelectorAll('*')];   // the test DOM's compareDocumentPosition is not reliable; index in document order
  const at = sels.map(s => { const el = within.querySelector(s); assert.ok(el, `${what}: ${s} is present`); return all.indexOf(el!); });
  sels.forEach((s, i) => { if (i) assert.ok(at[i]! > at[i - 1]!, `${what}: ${s} comes after ${sels[i - 1]}`); });
}

const CARDS = [
  { name: 'Apple Intelligence', id: 'apple-intelligence', pick: '[data-tai-model-card="apple-intelligence"] .taui-model-pick', title: 'Apple Intelligence', ambient: true },
  { name: 'Apple + Private Cloud', id: 'qwen-apple', pick: '[data-tai-model-card="qwen-apple"] .taui-model-pick', title: 'Apple + Private Cloud', ambient: true, brains: true },
  { name: 'MacGPT', id: 'macgpt', pick: '[data-tai-model-card="macgpt"] .taui-model-pick', title: 'MacGPT', ambient: false },
  { name: 'Grok Realtime', id: 'xai-realtime', pick: '[data-tai-model-card="xai-realtime"] .taui-model-pick', title: 'Grok Realtime', ambient: false },
  { name: 'Gemini Live Free', id: 'gemini-live-free', pick: '[data-tai-model-card="gemini-live-free"] .taui-model-pick', title: 'Gemini Live · Free profile', ambient: false },
  { name: 'Gemini Live Paid', id: 'gemini-live-paid', pick: '[data-tai-model-card="gemini-live-paid"] .taui-model-pick', title: 'Gemini Live · Paid profile', ambient: false },
  { name: 'Notes only', id: null, pick: '[data-tai-mode-option="text"]', title: null, ambient: false },
] as const;

const m = await mountCompanion();
try {
  const ctx = () => m.rail.querySelector('[data-tai-contextual-settings]')!;
  const names = (sel: string) => [...m.rail.querySelectorAll(sel)].map(e => e.getAttribute('data-tai-model-card') ?? e.textContent);
  for (const card of CARDS) {
    await provesAsync({ claim: undefined as never, id: `v6886.r.rail_order_${(card.id ?? 'text').replace(/-/g, '_')}`, evidence: ['production-mount'], sourceRef: 'TaiCompanion TaiStage rail order; TaiConversation cardsPanel / sessionStartPanel / historyPanel / tools; TaiModelSettings; TaiModelTools' }, async () => {
      if (!m.rail.querySelector(card.pick)) await click(m.rail.querySelector('[data-tai-more-brains]'), `${card.name}: More brains`);
      await click(m.rail.querySelector(card.pick), `${card.name}: its card can be chosen`);
      const rail = ctx();
      assert.ok(rail, 'the Companion settings are in the right rail');
      const fail = (s: string) => `${card.name}: ${s}`;

      // The sections this card has, in the rail's order; each must follow the one before it, and the ones it does not have must be absent.
      const has = {
        params: !!card.id, start: card.id !== null, brains: !!(card as { brains?: boolean }).brains, wake: card.ambient,
      };
      const sels = ['h3', '[data-tai-working-mode]', '[data-tai-behavior-fold]', '[data-taui-session="cards"]', '[data-taui-session="cards"] [data-tai-mode-selector]',
        ...(has.brains ? ['[data-tai-brain-settings]'] : []), '[data-tai-model-settings]',
        '[data-taui-session="start"]', ...(has.start ? ['[data-taui-session="start"] [data-tai-disclosure]'] : []),
        '[data-tai-rail-folds="session"]', '[data-tai-rail-fold="tools"]', ...(has.wake ? ['[data-tai-rail-fold="wake"]'] : [])];
      assertOrder(rail, sels, fail('the rail'));
      // The quiet pills close the settings rail; nothing of a fold is mounted until asked; no setup recap, no history row, no Diagnostics pill.
      assert.equal(rail.lastElementChild!.getAttribute('data-tai-rail-folds'), 'session', fail('the pills are the last block of the settings rail'));
      assert.equal(rail.querySelectorAll('[data-tai-setup], [data-taui-session="history"], [data-tai-history-link], [data-tai-tools], [data-tai-wake-phrases]').length, 0, fail('none of the old blocks'));
      assert.equal(rail.querySelectorAll('[data-tai-diagnostics]').length, 0, fail('no Diagnostics pill in the settings rail'));

      // The usage rail: the Shortcuts and Readiness pills, the Diagnostics slot, the TIA status, the links, then (when it shows) the retired notice and the session usage last.
      assertOrder(m.usage, ['[data-tai-rail-fold="shortcuts"]', '[data-tai-rail-fold="readiness"]', '[data-tai-diagnostics-slot]', '[data-tai-rail-status]', '[data-tai-rail-links]',
        ...(m.usage.querySelector('[data-tai-background-presence-retired]') ? ['[data-tai-background-presence-retired]'] : []), '[data-tai-usage-session]'], fail('the usage rail'));
      assert.equal(m.usage.querySelectorAll('[data-tai-diagnostics-slot]').length, 1, fail('one Diagnostics slot'));
      // When diagnostics exist the pill is inside the slot (it needs a voice-engines panel or a session turn with a generation receipt, neither of
      // which this mount has; v6886-s2b-rail-diagnostics.tsx mounts the pill itself). Here: a pill, if there is one, is only ever in the slot.
      for (const pill of m.usage.querySelectorAll('[data-tai-diagnostics]')) assert.ok(pill.closest('[data-tai-diagnostics-slot]'), fail('a Diagnostics pill is inside the slot'));
      assert.equal(document.querySelectorAll('[data-tai-diagnostics]').length, m.usage.querySelectorAll('[data-tai-diagnostics-slot] [data-tai-diagnostics]').length, fail('and nowhere else on the page'));
      assert.deepEqual([...rail.querySelectorAll('[data-taui-session]')].map(e => e.getAttribute('data-taui-session')), ['cards', 'start'], fail('the session is two parts, in that order'));
      assert.equal(rail.querySelector('[data-tai-model-settings]')!.getAttribute('data-tai-model-settings') === 'none', !has.params, fail('a model card has parameters; Notes only has the one "nothing to configure" line'));
      if (!has.params) assert.equal(rail.querySelectorAll('[data-tai-model-settings] h4, [data-tai-model-settings] input, [data-tai-model-settings] .field-label').length, 0, fail('and no heading or control'));
      assert.equal(!!rail.querySelector('[data-tai-brain-settings]'), has.brains, fail('Brains only on the Apple + Private Cloud card'));
      assert.equal(!!rail.querySelector('[data-tai-rail-fold="wake"]'), has.wake, fail('Wake phrases only for the ambient modes'));
      assert.equal(!!rail.querySelector('[data-tai-disclosure]'), has.start, fail('the cost and privacy text is absent for Notes only'));
      if (has.start) assert.ok(rail.querySelector('[data-taui-session="start"] [data-tai-disclosure]'), fail('the disclosure is in the start part'));
      assert.match(rail.querySelector('[data-tai-mode-selector]')!.getAttribute('data-tai-picked') ?? '', new RegExp(`^${card.id ?? 'text'}$`), fail('the chosen card is the picked one'));

      // The parameters section names its card.
      if (card.id) {
        const p = rail.querySelector('[data-tai-model-settings]')!;
        assert.equal(p.getAttribute('data-tai-model-settings'), card.id, fail('the parameters are this card\'s'));
        const h4s = [...p.querySelectorAll('h4')];
        assert.equal(h4s.length, 1, fail('one heading in the parameters'));
        assert.equal(h4s[0]!.textContent, `${card.title} · parameters`, fail('the heading names the card'));
        assert.equal([...p.querySelectorAll('.field-label')].filter(e => /^Parameters/.test(e.textContent!.trim())).length, 0, fail('no stray "Parameters" field-label'));
        assert.doesNotMatch(html(p), /The voice is chosen below/, fail('the old pointer line is gone'));
      }

      // One Tools section, behind its pill: the model's tools first, then the composer commands. No "Model tools" anywhere.
      await click(rail.querySelector('[data-tai-rail-fold="tools"] .ui-detail-pill'), fail('the Tools pill'));
      const pop = document.querySelector('.ui-popover')!; assert.ok(pop, fail('it opens a popover'));
      const toolsEls = pop.querySelectorAll('section[data-tai-tools]');
      assert.equal(toolsEls.length, 1, fail('exactly one Tools section'));
      assert.equal(document.querySelectorAll('[data-tai-tools]').length, 1, fail('and nothing else carries the Tools marker'));
      const tools = toolsEls[0]!;
      assert.equal(tools.querySelector('h4')!.textContent, 'Tools', fail('its heading'));
      // The old "Model tools" block is gone. Two cards (Apple Intelligence, MacGPT) have a fact row of that name (modelConfig.ts tools[].label); it is data inside the Tools section, never a heading.
      for (const e of [...rail.querySelectorAll('*'), ...pop.querySelectorAll('*')]) if (e.children.length === 0 || e.tagName === 'DT') if (/Model tools/.test(e.textContent!)) assert.ok(e.tagName === 'DT' && e.closest('section[data-tai-tools] [data-tai-model-tools]'), fail(`"Model tools" appears only as a fact row inside the Tools section (found <${e.tagName.toLowerCase()}>)`));
      assert.equal([...rail.querySelectorAll('p, h3, h4, .field-label, label, legend')].filter(e => e.textContent!.trim() === 'Model tools').length, 0, fail('no element titled Model tools'));
      const mt = tools.querySelectorAll('[data-tai-model-tools]');
      if (card.id) {
        assert.equal(mt.length, 1, fail('the card\'s tools are in the Tools section'));
        assert.equal(mt[0]!.getAttribute('data-tai-model-tools'), card.id, fail('and are the chosen card\'s'));
        assert.ok(mt[0]!.textContent!.trim().length > 0, fail('and say something'));
        assert.equal(document.querySelectorAll('[data-tai-model-tools]').length, 1, fail('only once'));
        const help = tools.querySelector('[data-tl-command-help]');
        assert.ok(help, fail('the composer commands are in the Tools section'));
        assertOrder(tools, ['[data-tai-model-tools]', '[data-tl-command-help]'], fail('Tools'));
      } else {
        assert.equal(mt.length, 0, fail('Notes only has no model, so no model tools'));
        assert.equal(document.querySelectorAll('[data-tai-model-tools]').length, 0, fail('none anywhere'));
      }

      await click(document.querySelector('.ui-popover [aria-label*="Close"]'), fail('close Tools'));
      // No caret fold anywhere in the rail.
      assert.equal(rail.querySelectorAll('details, summary, .ui-disclosure, .ui-disclosure-button').length, 0, fail('no fold in the rail'));
      assert.equal(m.rail.querySelectorAll('details, summary, .ui-disclosure, .ui-disclosure-button').length, 0, fail('no fold in the rail container'));
    });
  }

  await provesAsync({ claim: undefined as never, id: 'v6886.r.her_voice_cards_never_say_apple_voice_on_their_subtext', evidence: ['production-mount'], sourceRef: 'TaiAppHost taiCards ← cardVoiceLine; TaiConversation brainCard' }, async () => {
    if (!m.rail.querySelector('[data-tai-model-card="macgpt"]')) await click(m.rail.querySelector('[data-tai-more-brains]'), 'More brains');
    for (const id of ['apple-intelligence', 'qwen-apple', 'macgpt']) {   // v6.8.8.9 s2 (rule 19, E2): the Qwen card is retired
      const el = m.rail.querySelector(`[data-tai-model-card="${id}"]`)!;
      assert.ok(el, `${id} is shown`);
      assert.doesNotMatch(html(el), /Apple voice/, `${id}: the card line names the voice, not "Apple voice"`);
      assert.doesNotMatch(html(el), /Qwen speech · Apple/, `${id}: nor the old speech label`);
    }
    // Grok and Gemini keep their own words.
    assert.match(html(m.rail.querySelector('[data-tai-model-card="xai-realtime"]')), /Grok/, 'Grok has its own voice');
    assert.match(html(m.rail.querySelector('[data-tai-model-card="gemini-live-free"]')), /Gemini/, 'Gemini has its own voice');
    // The voice chooser in the rail is TIA's voice for the local cards.
    await click(m.rail.querySelector('[data-tai-model-card="apple-intelligence"] .taui-model-pick'));
    assert.doesNotMatch(html(m.rail.querySelector('[data-taui-session="start"]')), /Apple voice|Qwen speech · Apple/, 'the voice pill is not labelled Apple voice');
  });
} finally { await m.close(); }
setActivityTransportForTests(null); setMemoryTransportForTests(null); globalThis.fetch = realFetch;
services.shutdown(); await services.tai?.native.shutdown(); await new Promise<void>(r => server.close(() => r()));
finishEvidenceSuite('v6.8.8.6 Gate R — one rail order for every brain card, one Tools section, no folds, no stray text (no pixels claimed)');
