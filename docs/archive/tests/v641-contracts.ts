// v6.4.1 deterministic touched-path suite. $0: no network/provider/browser.
import { readFileSync } from 'node:fs';
import { GLOBAL_DESTINATIONS, destinationFor } from '../src/globalNavigation.ts';
import { buildProviderConnections, PROVIDER_CONNECTIONS } from '../src/utils/providerConnections.ts';
import { normalizeResponseFunctionTools } from '../src/utils/responseTools.ts';

let passed = 0;
const test = (name: string, fn: () => void) => {
  try { fn(); passed += 1; console.log(`PASS ${name}`); }
  catch (e) { console.error(`FAIL ${name}\n  ${e instanceof Error ? e.message : String(e)}`); process.exitCode = 1; }
};
const assert = (ok: unknown, message: string) => { if (!ok) throw new Error(message); };
const equal = (a: unknown, b: unknown, message: string) => assert(JSON.stringify(a) === JSON.stringify(b), `${message}: ${JSON.stringify(a)}`);
const source = (file: string) => readFileSync(file, 'utf8');

test('topbar destination order is frozen', () => {
  equal(GLOBAL_DESTINATIONS.map(x => x.label), ['Generate', 'Interact', 'Projects', 'Compare', 'Hub', 'Gallery', 'Accounts', 'Forge', 'unComfy'], 'wrong order');
  assert(source('src/components/StudioTopBar.tsx').includes('GLOBAL_DESTINATIONS.map'), 'topbar does not render the registry');
});

test('logical destination classification preserves provider-native pages', () => {
  equal(destinationFor('video-composer', 'xai'), 'generate', 'Composer');
  equal(destinationFor('gpt-chat', 'gpt'), 'interact', 'GPT chat');
  equal(destinationFor('connections', 'xai'), 'accounts', 'Connections');
  equal(destinationFor('hub-account', 'hub'), 'hub', 'Hub Account');
});

test('all eight provider connections are independently locked', () => {
  const states = buildProviderConnections({ xai: 'xai-test', gemini: 'g-test' });
  equal(states.map(x => x.id), ['xai', 'openai', 'gemini', 'anthropic', 'kimi', 'deepseek', 'zai', 'alibaba'], 'provider order');
  assert(states.find(x => x.id === 'xai')?.connected, 'xAI should be connected');
  assert(states.find(x => x.id === 'openai')?.locked, 'OpenAI should be locked');
  assert(PROVIDER_CONNECTIONS.every(x => x.capabilities.length && x.models), 'registry missing roster/capability facts');
});

test('Hub Kimi function tools use valid Responses shapes', () => {
  const tools = normalizeResponseFunctionTools([
    { name: 'read_file', description: 'Read', parameters: { type: 'object', properties: {} } },
    { type: 'function', name: 'memory', parameters: { type: 'object' } },
    { type: 'function', function: { name: 'wrapped', description: 'Wrapped', parameters: { type: 'object' } } },
    { type: 'web_search' }, { type: '' },
  ]);
  equal(tools.map(t => [t.type, t.name]), [['function', 'read_file'], ['function', 'memory'], ['function', 'wrapped']], 'normalized tool shape');
  assert(source('src/utils/api.ts').includes('tools.push(...normalizeResponseFunctionTools(opts.appTools))'), 'production Responses path does not use normalizer');
});

test('Projects persist work evidence and last active chat', () => {
  const types = source('src/utils/projectChat.ts');
  const ui = source('src/components/ProjectWorkspace.tsx');
  assert(types.includes("workLog?: import('./workLog').WorkLogEntry[]"), 'message has no durable work log');
  assert(types.includes('lastActiveChatId?: string'), 'project has no last-active chat');
  assert(ui.includes('activity={m.workLog}') && ui.includes('archivedEntries='), 'history does not render archived evidence');
  assert(ui.includes("useState<'home' | 'chat'>('chat')"), 'Projects still force Project Home');
});

test('Hub preserves failed runs and gates stale plans', () => {
  const ui = source('src/components/HubWorkspace.tsx');
  const engine = source('src/utils/hub.ts');
  for (const label of ['Retry blocked', 'Edit task', 'Return to Plan', 'Update Plan']) assert(ui.includes(label), `missing ${label}`);
  assert(engine.includes('if (job.planStale)'), 'engine can run a stale plan');
  assert(!ui.includes("if (active && job) clearAttention('hub')"), 'opening Hub must not clear unrelated semantic attention');
  assert(engine.includes("requestAttention('hub', 'plan-approval'") && engine.includes("requestAttention('hub', 'verifier'"), 'semantic attention reasons are not wired');
});

test('Ollama discovery is passive until explicit start', () => {
  const ui = source('src/components/HubWorkspace.tsx');
  assert(ui.includes('useEffect(() => { void ollamaStatus()'), 'mount does not use passive status');
  assert(ui.includes('Discover / start Ollama'), 'explicit start control missing');
});

test('settings rail separates pointer and keyboard state', () => {
  const ui = source('src/components/SettingsRail.tsx');
  assert(ui.includes('onPointerDownCapture={() => setKeyboardOpen(false)}'), 'pointer click can leave rail sticky');
  assert(ui.includes("matches(':focus-visible')"), 'keyboard intent is not preserved');
});

console.log(`v6.4.1 contracts: ${passed}/8 passed ($0).`);
