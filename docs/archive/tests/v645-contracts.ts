// v6.4.5 focused $0 contracts. No network or provider calls.
import { readFileSync } from 'node:fs';
import { GLOBAL_DESTINATIONS, destinationFor } from '../src/globalNavigation';
import { providerSurfacesFor } from '../src/utils/providerSurfaces';
import { historyTarget } from '../src/utils/historyRouting';
import { alibabaContext, buildQwenImageSubmit } from '../src/utils/alibaba';
import { buildDeepSeekRequest } from '../src/utils/deepseek';
import { EMPTY_DESTINATION_MEMORY, rememberVisit } from '../src/utils/destinationMemory';

let passed = 0;
const test = (name: string, fn: () => void) => { try { fn(); passed++; console.log(`PASS ${name}`); } catch (e) { console.error(`FAIL ${name}\n  ${e instanceof Error ? e.message : String(e)}`); process.exitCode = 1; } };
const assert = (ok: unknown, message: string) => { if (!ok) throw new Error(message); };
const equal = (a: unknown, b: unknown, message: string) => assert(JSON.stringify(a) === JSON.stringify(b), `${message}: got ${JSON.stringify(a)}`);
const source = (p: string) => readFileSync(p, 'utf8');

test('Gallery is a provider-neutral global destination in the frozen order', () => {
  equal(GLOBAL_DESTINATIONS.map(x => x.id), ['generate','interact','projects','compare','hub','gallery','accounts','forge','comfy'], 'destination order');
  equal(destinationFor('gallery', 'xai'), 'gallery', 'Gallery classification');
  const nav = source('src/nav.ts');
  assert(!/page: 'gallery'/.test(nav), 'provider sidebars have no Gallery duplicates');
  equal(providerSurfacesFor('accounts', { xai: true }).find(x => x.id === 'xai')?.items.map(x => x.page), ['account','files'], 'xAI Files moved under Accounts');
  const memory = rememberVisit(EMPTY_DESTINATION_MEMORY, 'gallery', 'xai', 'gallery');
  assert(memory === EMPTY_DESTINATION_MEMORY, 'neutral Gallery does not mutate destination provider memory');
});

test('history routing prefers origin surface, then provider and mode, then legacy xAI', () => {
  equal(historyTarget({ originSurface: 'alibaba-image-edit', provider: 'alibaba', mode: 'text-to-image' }), 'alibaba-image-edit', 'origin wins');
  equal(historyTarget({ provider: 'zai', mode: 'text-to-image' }), 'zai-image', 'Z.ai fallback');
  equal(historyTarget({ provider: 'zai', mode: 'text-to-video' }), 'zai-video', 'CogVideo fallback');
  equal(historyTarget({ provider: 'alibaba', mode: 'text-to-image' }), 'alibaba-image', 'Qwen generation fallback');
  equal(historyTarget({ provider: 'alibaba', mode: 'image-to-image' }), 'alibaba-image-edit', 'Qwen edit fallback');
  equal(historyTarget({ provider: 'alibaba', mode: 'image-to-video' }), 'alibaba-video', 'Wan fallback');
  equal(historyTarget({ mode: 'video-extend' }), 'video-continue', 'legacy xAI fallback');
});

test('provider recipe crosses both archive write whitelists', () => {
  const storage = source('src/hooks/useStorage.ts');
  assert((storage.match(/providerRecipe:/g) ?? []).length >= 2, 'offload and ensureArchived preserve providerRecipe');
  assert(/audio:\$\{entry\.id\}/.test(storage) && /loadFullAudio/.test(storage), 'Wan reference audio has its own durable input tier');
  const gallery = source('src/pages/Gallery.tsx');
  assert(/rec\.inputCount && rec\.inputCount > 1/.test(gallery), 'all multi-source archive modes reconstruct their ordered input slots');
  assert(/providerRecipe\?: ProviderRecipe/.test(source('src/types.ts')), 'HistoryEntry declares the recipe');
});

test('Qwen sync request serializes count and complete recipe controls', () => {
  const resolved = alibabaContext({ apiKey: 'k', config: { region: 'ap-northeast-1', workspaceId: 'llm-test' } });
  if (!resolved.ok) throw new Error(resolved.error);
  const plan = buildQwenImageSubmit(resolved.ctx, { model: 'qwen-image-3.0', prompt: 'p', n: 6, seed: 9, watermark: true, promptExtend: false });
  const parameters = plan.body.parameters as Record<string, unknown>;
  equal(parameters.n, 6, 'n'); equal(parameters.seed, 9, 'seed'); equal(parameters.watermark, true, 'watermark'); equal(parameters.prompt_extend, false, 'prompt extension');
  assert(!Object.keys(plan.headers).some(k => /async/i.test(k)), 'sync path has no async header');
  let refused = false; try { buildQwenImageSubmit(resolved.ctx, { model: 'qwen-image-3.0', prompt: 'p', images: ['1','2','3','4'] }); } catch { refused = true; }
  assert(refused, 'more than three sources is refused, never truncated');
});

test('Qwen workflows and negative prompt library are exact-tab scoped', () => {
  const nav = source('src/nav.ts'); const app = source('src/App.tsx'); const image = source('src/pages/ProviderImage.tsx');
  assert(nav.includes("page: 'alibaba-image'") && nav.includes("page: 'alibaba-image-edit'"), 'two sidebar workflows');
  assert(app.includes("savePrompt(text, 'alibaba-image-edit'") && app.includes("target: 'negative'"), 'negative prompts save to the exact tab');
  assert(/secondaryPrompt=\{isQwen \? negative/.test(image), 'negative prompt is a full composer field');
});

test('DeepSeek reasoning serializes nested effort and omits active temperature', () => {
  const high = buildDeepSeekRequest([{ role: 'user', content: 'hi' }], { model: 'deepseek-flash', temperature: .7, reasoningEffort: 'high' }).body;
  equal(high.reasoning, { effort: 'high' }, 'nested reasoning'); assert(high.temperature === undefined, 'temperature omitted while reasoning active');
  equal(buildDeepSeekRequest([{ role: 'user', content: 'hi' }], { model: 'deepseek-flash', reasoningEffort: 'low' }).body.reasoning, { effort: 'low' }, 'low');
  equal(buildDeepSeekRequest([{ role: 'user', content: 'hi' }], { model: 'deepseek-flash', reasoningEffort: 'max' }).body.reasoning, { effort: 'max' }, 'max');
  const off = buildDeepSeekRequest([{ role: 'user', content: 'hi' }], { model: 'deepseek-flash', temperature: .7, reasoningEffort: 'none' }).body;
  equal(off.reasoning, { effort: 'none' }, 'off wire value'); equal(off.temperature, .7, 'temperature remains available when off');
  const capability = source('src/utils/modelCapabilities.ts');
  assert(/provider === 'deepseek' && opts\?\.reasoning/.test(capability), 'the shared rail disables temperature while DeepSeek reasoning is active');
});

test('shared geometry and persistent UI corrections have one authority', () => {
  const shell = source('src/components/GenerationShell.tsx'); const css = source('src/styles/25-v648.css'); const old = source('src/styles/07-welcome-comb.css'); const sidebar = source('src/components/StudioSidebar.tsx');
  assert(/className="generation-shell"/.test(shell) && /generation-result-slot/.test(shell), 'result slot is bounded by shared shell');
  assert(/\.main-content:has\([^}]*overflow:\s*auto/s.test(css), 'central generation shell owns scrolling');
  assert(/\.generation-shell \.result-panel[^}]*overflow:\s*visible/s.test(css), 'result panel stays ordinary content');
  assert(!/\.topbar > \*:not\(\.comb\),/.test(old), 'legacy selector cannot force Quick Ask into flow');
  assert(/b\.left - h\.left \+ host\.scrollLeft/.test(sidebar), 'marker X follows selected row geometry');
});

test('Projects use canonical connections, creation order, and header Home action', () => {
  const project = source('src/components/ProjectWorkspace.tsx'); const app = source('src/App.tsx');
  assert(/connections=\{providerConnections\}/.test(app), 'App passes canonical connection truth');
  assert(!/buildProviderConnections|storedAuxiliaryCredentials|readStoredConfigs/.test(project), 'workspace does not reconstruct connection truth');
  assert((project.match(/b\.createdAt - a\.createdAt/g) ?? []).length >= 2, 'projects and chats sort by creation time');
  assert(project.indexOf('placeholder={`New project') < project.indexOf("return [...projects].sort"), 'new Project field precedes its list');
  assert(project.indexOf('placeholder="New chat…"') < project.indexOf('{ownChats.map'), 'new Chat field precedes its list');
  const head = project.slice(project.indexOf('<div className="pw-head">'), project.indexOf('<ProjectSpendChip'));
  assert(head.includes('Home / Overview'), 'Home action sits in chat header');
  assert(!project.slice(project.indexOf('width: 178'), project.indexOf('{/* ── Chat')).includes('Home / Overview'), 'Home action left the rail');
});

test('Squad separates model classes and recommendation rows have four columns', () => {
  const hub = source('src/components/HubAccount.tsx'); const css = source('src/styles/19-v642.css');
  assert(hub.includes('Crew models') && hub.includes('Creative services'), 'two visual classes');
  assert(/grid-template-columns:\s*26px minmax\(0, 1fr\) max-content max-content/.test(css), 'rank, identity, score and action have explicit columns');
});

console.log(`v6.4.5 contracts: ${passed}/${passed + (process.exitCode ? 1 : 0)} reported ($0).`);
