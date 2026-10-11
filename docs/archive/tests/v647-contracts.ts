// v6.4.7 targeted $0 contracts. Production callsites, not helpers in isolation.
// No network, no paid provider call.
import { readFileSync } from 'node:fs';
import { effortFor } from '../src/utils/modelCapabilities';
import { qwenReasoningEffort, buildQwenTextRequest } from '../src/utils/alibaba';
import { formatUsd, USD_MAX_DECIMALS } from '../src/utils/hubCost';
import { STANCE_PRESETS, stanceRequirements, webSearchCapableSeats } from '../src/utils/roundtable';
import { searchPreparedProjectSources, loadValidPreparedIndex } from '../src/utils/documentSources';

let passed = 0;
const test = (name: string, fn: () => void) => {
  try { fn(); passed += 1; console.log(`PASS ${name}`); }
  catch (e) { console.error(`FAIL ${name}\n  ${e instanceof Error ? e.message : String(e)}`); process.exitCode = 1; }
};
const asyncTest = async (name: string, fn: () => unknown | Promise<unknown>) => {
  try { await fn(); passed += 1; console.log(`PASS ${name}`); }
  catch (e) { console.error(`FAIL ${name}\n  ${e instanceof Error ? e.message : String(e)}`); process.exitCode = 1; }
};
const assert = (ok: unknown, m: string) => { if (!ok) throw new Error(m); };
const equal = (a: unknown, b: unknown, m: string) => assert(JSON.stringify(a) === JSON.stringify(b), `${m}: got ${JSON.stringify(a)}`);

// ── §3 one vertical scroll owner for Generate ───────────────────────────────

test('ResultPanel holds no inline vertical scroll authority', () => {
  const raw = readFileSync('src/components/ResultPanel.tsx', 'utf8');
  /* Comments are stripped first: this file now EXPLAINS the retired contract at
     length, and prose describing `overflowY: auto` is not `overflowY: auto`.
     A substring test that cannot tell them apart is not a test. */
  const src = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert(!/overflowY\s*:/.test(src), 'no inline overflowY anywhere in the component');
  assert(!/overflow\s*:\s*'hidden'/.test(src.slice(0, src.indexOf('truth-zone'))), 'the outer pane no longer clips');
  assert(!/overscrollBehavior\s*:/.test(src), 'no inline overscroll authority');
  // The bounded branch may no longer impose a flex/height contract either.
  assert(!/bounded\s*\?\s*\{[^}]*flex/.test(src), 'bounded imposes no flex contract');
  assert(!/bounded\s*\?\s*\{[^}]*minHeight/.test(src), 'bounded imposes no height contract');
  // It survives only as a DOM marker the stylesheet and these tests can address.
  assert(/data-bounded=\{bounded/.test(src), 'bounded still marks the pane for CSS');
});

test('the central workspace is the only Generate scroll owner (v6.4.8)', () => {
  const css = readFileSync('src/styles/25-v648.css', 'utf8');
  assert(/overflow-y:\s*auto/.test(css) && /overflow-x:\s*hidden/.test(css), 'central workspace scrolls vertically only');
  assert(/\.generation-shell\s*\{[^}]*height:\s*auto[^}]*overflow:\s*visible/s.test(css), 'inner shell grows');
  assert(!/overflowY:/.test(readFileSync('src/components/GenerationShell.tsx', 'utf8')), 'no inline scroller');
});

// ── §4 Interact contracts ───────────────────────────────────────────────────

test('DeepSeek reasoning ladder and temperature gating', () => {
  const policy = effortFor('deepseek', 'deepseek-flash');
  equal(policy.levels, ['none', 'low', 'high', 'max'], 'Off/Low/High/Max');
  equal(policy.fallback, 'high', 'default High');
  assert(!policy.levels.includes('medium'), 'medium is a compatibility mapping, not a native tier');
  assert(!policy.levels.includes('extra'), 'nor is xhigh');
  // Temperature has no effect while thinking is on, and the UI says so.
  const caps = readFileSync('src/utils/modelCapabilities.ts', 'utf8');
  assert(/DeepSeek reasoning owns sampling while active/.test(caps), 'temperature is gated with an explanation');
});

test('GLM-5.3 always reasons — no misleading Off', () => {
  const policy = effortFor('zai', 'glm-5.3-flash');
  equal(policy.levels, ['low', 'high', 'max'], 'Low/High/Max only');
  equal(policy.fallback, 'max', 'default Max');
  assert(!policy.levels.includes('none'), 'no Off: thinking cannot be disabled for this family');
  equal(effortFor('zai', 'glm-5.3').levels, ['low', 'high', 'max'], 'the family, not one id');
  // Not generalised to unrelated Z.ai models.
  equal(effortFor('zai', 'glm-image').levels, [], 'an unrelated model gets no invented dial');
});

test('Qwen3.8-Flash ladder maps to the provider vocabulary', () => {
  const policy = effortFor('alibaba', 'qwen3.8-flash');
  equal(policy.levels, ['none', 'low', 'medium', 'max'], 'Off/Low/Medium/Max');
  equal(policy.fallback, 'max', 'default Max');
  // LocAI's `max` is Alibaba's `xhigh`; the mapping lives at the serializer.
  equal(qwenReasoningEffort('max'), 'xhigh', 'max maps to xhigh');
  equal(qwenReasoningEffort('medium'), 'medium', 'medium passes through');
  equal(qwenReasoningEffort('none'), null, 'none means thinking off, not an effort value');
  const body = buildQwenTextRequest(
    { model: 'qwen3.8-flash', messages: [{ role: 'user', content: 'hi' }] },
    { reasoningRung: 'max' },
  );
  equal(body.reasoning_effort, 'xhigh', 'the wire carries the provider value');
  assert(!('thinking_budget' in body), 'effort and budget are mutually exclusive — never both');
  const off = buildQwenTextRequest(
    { model: 'qwen3.8-flash', messages: [{ role: 'user', content: 'hi' }] },
    { reasoningRung: 'none' },
  );
  equal(off.enable_thinking, false, 'Off disables thinking');
  assert(!off.reasoning_effort, 'and sends no effort value');
});

test('Interact rail order is Model then Parameters then System prompt then Tools', () => {
  const panel = readFileSync('src/components/ChatConfigPanel.tsx', 'utf8');
  const model = panel.indexOf('>Model</div>');
  const params = panel.indexOf('>Parameters</div>');
  const system = panel.indexOf('>System prompt</div>');
  const tools = panel.indexOf('<ToolsSection');
  assert(model > 0 && params > model, 'Parameters follows Model');
  assert(system > params, 'System prompt follows Parameters');
  assert(tools > system, 'Tools last');
});

test('new Interact spaces resolve the shared accent variables', () => {
  const css = readFileSync('src/styles/24-v647.css', 'utf8');
  const block = css.slice(css.indexOf('.app-shell[data-space="deepseek"],'));
  for (const v of ['--accent:', '--accent-bg:', '--accent-text:', '--accent-contrast:']) {
    assert(block.includes(v), `${v} is projected for the new spaces`);
  }
  assert(/var\(--space-accent\)/.test(block), 'from the existing provider tint authority');
  assert(!/#[0-9a-f]{6}/i.test(block.slice(0, block.indexOf('}'))) || /--accent-contrast:\s*#ffffff/.test(block),
    'no scattered colour literals beyond the contrast token');
});

// ── §5 prepared retrieval at the production callsites ───────────────────────

test('all three production search paths reach one prepared authority', () => {
  const projects = readFileSync('src/utils/projectModel.ts', 'utf8');
  assert(/searchPreparedProjectSources\(/.test(projects), 'Projects search_sources is prepared-aware');
  assert(/export async function runProjectSourceTool/.test(projects), 'and awaits it');
  const roundtable = readFileSync('src/components/RoundtableWorkspace.tsx', 'utf8');
  assert(/searchPreparedProjectSources\(/.test(roundtable), 'the Roundtable seat tool path is too');
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert(/searchPreparedProjectSources\(/.test(hub), 'and the Hub worker file-tool path');
  // No second index/database was introduced.
  const docs = readFileSync('src/utils/documentSources.ts', 'utf8');
  assert(/projectDeepWorkKey\(file\.id\)/.test(docs), 'it reads the existing persisted index');
  // The fallback is the SAME raw scan, injected — not a reimplementation.
  assert(/rawSearch:/.test(docs) || /rawSearch\(/.test(docs), 'raw fallback is injected by the caller');
  for (const f of ['src/utils/projectModel.ts', 'src/components/RoundtableWorkspace.tsx', 'src/utils/hub.ts']) {
    const src = readFileSync(f, 'utf8');
    const call = src.slice(src.indexOf('searchPreparedProjectSources('));
    assert(/searchProjectSources\s*[,)]/.test(call.slice(0, 400)),
      `${f} passes the existing raw scan as fallback rather than a second implementation`);
  }
});

await (async () => {
  const chunkIndex = (sourceId: string, sourceName: string, hash: string, text: string) => ({
    manifest: {
      version: 1 as const, sourceId, sourceHash: hash, producedAt: Date.now(),
      producer: 'locai-deep-work' as const, provider: 'local' as const,
      model: 'deterministic-lexical-v1' as const, authority: 'derived-observation' as const,
      stale: false, profile: 'general' as never, chunkCount: 1,
    },
    chunks: [{ locator: { sourceId, sourceName, lineStart: 4, lineEnd: 9 }, text }],
  });

  await asyncTest('a prepared index answers, and says that it did', async () => {
    const seen: string[] = [];
    const raw = (files: Array<{ name: string }>) => { seen.push(...files.map(f => f.name)); return 'raw result'; };
    const outcome = await searchPreparedProjectSources(
      [{ id: 'f1', name: 'book.docx', text: 'the buried fact lives here', sourceHash: 'h1' }],
      'buried fact', 10, raw,
      { loadIndex: async () => ({ index: chunkIndex('f1', 'book.docx', 'h1', 'the buried fact lives here') }) },
    );
    equal(outcome.path, 'prepared', 'answered from the prepared index');
    equal(seen, [], 'the raw scan was not consulted');
    assert(outcome.text.includes('lines 4-9'), 'a locator survives into the tool result');
    assert(/\[retrieval: prepared index: book\.docx\]/.test(outcome.text), 'provenance is stated, not implied');
  });

  await asyncTest('a stale index never wins over the current source', async () => {
    const outcome = await searchPreparedProjectSources(
      [{ id: 'f1', name: 'book.docx', text: 'edited since preparation', sourceHash: 'h2' }],
      'edited', 10, () => 'raw result',
      { loadIndex: async () => ({ index: null, reason: 'stale-index' }) },
    );
    equal(outcome.path, 'raw-fallback', 'fell back');
    equal(outcome.fallbackSources, [{ name: 'book.docx', reason: 'stale-index' }], 'and recorded why');
    assert(/out of date/.test(outcome.text), 'the staleness is visible in the result');
    assert(outcome.text.includes('raw result'), 'the raw scan answered instead');
  });

  await asyncTest('no index falls back silently-but-observably', async () => {
    const outcome = await searchPreparedProjectSources(
      [{ id: 'f1', name: 'notes.txt', text: 'plain text', sourceHash: 'h1' }],
      'plain', 10, () => 'raw result',
      { loadIndex: async () => ({ index: null, reason: 'no-index' }) },
    );
    equal(outcome.path, 'raw-fallback', 'preparation stays optional');
    assert(/not prepared/.test(outcome.text), 'and the model is told which it is holding');
  });

  await asyncTest('a mixed room reports both paths', async () => {
    const outcome = await searchPreparedProjectSources(
      [
        { id: 'f1', name: 'book.docx', text: 'buried fact', sourceHash: 'h1' },
        { id: 'f2', name: 'notes.txt', text: 'buried fact', sourceHash: 'h9' },
      ],
      'buried', 10, () => 'raw result',
      {
        loadIndex: async (file) => (file.id === 'f1'
          ? { index: chunkIndex('f1', 'book.docx', 'h1', 'buried fact') }
          : { index: null, reason: 'no-index' }),
      },
    );
    equal(outcome.path, 'mixed', 'both paths were used');
    equal(outcome.preparedSources, ['book.docx'], 'prepared source named');
    equal(outcome.fallbackSources.map(f => f.name), ['notes.txt'], 'fallback source named');
  });

  await asyncTest('an empty query is refused before any search runs', async () => {
    let called = false;
    const outcome = await searchPreparedProjectSources(
      [{ id: 'f1', name: 'a.txt', text: 'x' }], '   ', 10,
      () => { called = true; return 'raw'; },
    );
    assert(!called, 'no scan is run for an empty query');
    assert(/needs a word or phrase/.test(outcome.text), 'and it says so');
  });
})();

// ── §6 Preview ──────────────────────────────────────────────────────────────

test('DOCX Original renders locally, and a failure does not crash Preview', () => {
  const view = readFileSync('src/components/DocxOriginalView.tsx', 'utf8');
  // Dynamic import, so the renderer is only fetched when a DOCX Original is
  // actually opened rather than loaded into every session's bundle.
  assert(/import\('docx-preview'\)/.test(view), 'uses the pinned local renderer, lazily');
  assert(/renderAsync\(/.test(view), 'through its stable entry point');
  assert(/blob\.arrayBuffer\(\)/.test(view), 'from the preserved original bytes');
  assert(/replaceChildren\(\)/.test(view), 'and cleans up its DOM between files');
  assert(/Original download/.test(view), 'a render failure offers the original instead of crashing');
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  equal(pkg.dependencies['docx-preview'], '0.4.0', 'pinned exactly, not a range');
  const notices = readFileSync('THIRD_PARTY_NOTICES.md', 'utf8');
  assert(/Apache License 2\.0/.test(notices), 'Apache-2.0 attribution is carried');
  // PDF Original is untouched, and parsing is unaffected.
  const pane = readFileSync('src/components/PreviewPane.tsx', 'utf8');
  assert(/PdfOriginalView blob=/.test(pane), 'PDF uses local original bytes');
  assert(/DocxOriginalView/.test(pane), 'DOCX gets the renderer');
});

test('Jump To scrolls the Preview body, not the document', () => {
  const pane = readFileSync('src/components/PreviewPane.tsx', 'utf8');
  assert(!/document\.getElementById\(id\)\?\.scrollIntoView/.test(pane), 'the global lookup is gone');
  assert(/bodyRef\.current/.test(pane), 'it queries inside this preview');
  assert(/body\.scrollTo\(/.test(pane), 'and scrolls the preview body');
  assert(/ref=\{bodyRef\}/.test(pane), 'which is the element that actually scrolls');
});

test('Preview Close is reachable at the left, beside the title', () => {
  const pane = readFileSync('src/components/PreviewPane.tsx', 'utf8');
  const close = pane.indexOf('preview-close');
  const title = pane.indexOf('preview-title');
  assert(close > 0 && close < title, 'Close precedes the title in the markup');
  const css = readFileSync('src/styles/24-v647.css', 'utf8');
  assert(/\.preview-head[^}]*flex-wrap:\s*wrap/.test(css), 'the toolbar wraps rather than hiding controls');
  assert(/\.preview-head \.preview-close \{ order: 0; \}/.test(css), 'and Close is ordered first');
});

// ── §7 Roundtable editorial stance ──────────────────────────────────────────

test('the editorial stance is prepared-source first and generic', () => {
  const stance = STANCE_PRESETS.find(s => s.id === 'editorial')!;
  assert(stance, 'the stance exists');
  assert(/search_sources/.test(stance.prompt) && /read_file/.test(stance.prompt),
    'it starts from search plus exact reads');
  assert(/do not ask for the whole document/i.test(stance.prompt), 'rather than the whole manuscript');
  assert(/locator/i.test(stance.prompt), 'and requires source locators');
  assert(!/\bbook\b/i.test(stance.name), 'the name stays generic, not "Book Mode"');
  assert(/NOBODY OVERWRITES THE ORIGINAL/.test(stance.prompt), 'the source is never overwritten');
  equal(stance.setup?.builderArtifact, 'EDITORIAL_SESSION_NOTES.md', 'the Builder writes session notes');
  assert(/a smaller room may combine them/i.test(stance.prompt), 'lenses do not assume four seats');
});

test('stance requirements are stated, never silently satisfied', () => {
  const stance = STANCE_PRESETS.find(s => s.id === 'editorial')!;
  const noTools = () => [];
  const withSearch = (p: string) => (p === 'gemini' ? [{ id: 'webSearch' }] : []);
  const seats = [
    { speaker: 'gpt' as never, providerKey: 'openai' as never, model: 'gpt-5.6' },
    { speaker: 'gemini' as never, providerKey: 'gemini' as never, model: 'gemini-3-pro' },
  ];

  // No search-capable seat, no builder → two stated requirements, nothing changed.
  const missing = stanceRequirements(stance, { seats, builder: null, tools: noTools });
  equal(missing.map(r => r.kind).sort(), ['builder', 'web-search'], 'both requirements are surfaced');
  assert(/seat a web-search-capable model/.test(missing.find(r => r.kind === 'web-search')!.message),
    'the web search requirement names the fix');
  assert(/Choose one Builder/.test(missing.find(r => r.kind === 'builder')!.message), 'so does the builder one');

  // A verified search seat satisfies it; capability is read, never inferred.
  equal(webSearchCapableSeats(seats, withSearch as never), ['gemini'], 'only the verified seat qualifies');
  const withBuilder = stanceRequirements(stance, { seats, builder: 'gpt' as never, tools: withSearch as never });
  equal(withBuilder, [], 'a properly configured room has no outstanding requirements');

  // The stance itself must not carry seating instructions.
  assert(!/add a provider|seat a model automatically/i.test(stance.prompt), 'the stance arranges nothing');
});

// ── §13 adaptive spend display ──────────────────────────────────────────────

test('nonzero spend never renders as zero', () => {
  equal(formatUsd(0), '$0.00', 'a true zero is still zero');
  equal(formatUsd(0.25), '$0.25', 'ordinary amounts keep two decimals');
  equal(formatUsd(1.5), '$1.50', 'and trailing precision');
  equal(formatUsd(0.001), '$0.001', 'the Qwen smoke scale is visible');
  equal(formatUsd(0.0004), '$0.0004', 'and below it');
  equal(formatUsd(0.000001), '$0.000001', `down to ${USD_MAX_DECIMALS} decimals`);
  equal(formatUsd(0.00000005), '<$0.000001', 'below that it says so rather than zero');
  equal(formatUsd(Number.NaN), 'rate unknown', 'unknown stays unknown, never free');
  equal(formatUsd(0.0010), '$0.001', 'meaningless trailing zeros are trimmed');
  // The old contract rounded a real charge to a false zero.
  assert(formatUsd(0.0004) !== '$0.000', 'the v6.4.6 rounding defect cannot return');
});

console.log(`v6.4.7 contracts: ${passed}/${passed + (process.exitCode ? 1 : 0)} reported ($0).`);
