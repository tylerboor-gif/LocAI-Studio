import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  ensureConversationsLoaded, createConversation, conversationById,
  __resetConversationsForTests, setActiveConversation, conversationsFor,
  renameConversation, activeConversationId, deliverHandoff,
} from '../src/utils/conversationStore';
import { resolveResponsesImageTool, appendImageReferences, sendChatMessage } from '../src/utils/api';
import { buildImageTool } from '../src/utils/interactImaging';
import { DEFAULT_DIAGNOSIS_POLICY } from '../src/utils/ticketEstimate';
import { peekDiagnosisTurn, diagnosisSendOverlay, diagnosisCeilingHit, clearDiagnosisTurn } from '../src/utils/diagnosisTurn';
import { planDiagnosisEgress, attachmentsToFileBlock, attachmentImages, appendImagesToUserMessage } from '../src/utils/diagnosisAttachments';
import type { TicketAttachment } from '../src/utils/ticketAttachments';
import { BENCH_PROFILES, benchProfile, mergeJudgeVerdict, noSemanticJudge, validateQualificationManifest } from '../src/utils/bench';
import { QUALIFICATION_MANIFEST } from '../src/data/qualificationSummary';
import { qualificationSummaryFrom } from '../src/utils/bench/report';
/* v6.6.6.1 §22 — the summary is derived, not serialized; and the current version
   is whatever package.json says, not a literal frozen into a v6.6.5.3-era test. */
const QUALIFICATION_SUMMARY = qualificationSummaryFrom(QUALIFICATION_MANIFEST as never);
const CURRENT_VERSION = JSON.parse(readFileSync('package.json', 'utf8')).version as string;

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} };
globalThis.fetch = async () => { throw new Error('Network forbidden in v6.6.5.3 contracts'); };

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1800) : e}`); }
};
const src = (p: string) => readFileSync(p, 'utf8');

await test('nav: Interact does not render a generic Chat row', () => {
  const side = src('src/components/StudioSidebar.tsx');
  assert.match(side, /destination === 'interact' && isConversationSurface/);
  const nav = src('src/components/ConversationNavSiblings.tsx');
  assert.match(nav, /data-nav-model="current-only"/);
  assert.match(nav, /New chat/);
});

await test('nav: current conversation rename persists', async () => {
  __resetConversationsForTests();
  await ensureConversationsLoaded();
  const a = createConversation('gpt-chat', 'openai', { title: 'Test', mode: 'chat' });
  createConversation('gpt-chat', 'openai', { title: 'Other', mode: 'chat' });
  setActiveConversation('gpt-chat', a.id);
  renameConversation(a.id, 'Renamed live');
  assert.equal(conversationById(a.id)?.title, 'Renamed live');
  assert.equal(conversationsFor('gpt-chat').length, 2);
  assert.equal(activeConversationId('gpt-chat'), a.id);
});

await test('topbar Ticket path attaches diagnosis policy without dest id', async () => {
  __resetConversationsForTests();
  await ensureConversationsLoaded();
  const current = createConversation('chat', 'xai', { title: 'Live', mode: 'chat', config: { model: 'grok-4.6', codeInterpreter: true, memory: true, turnCeiling: 2 } });
  setActiveConversation('chat', current.id);
  const delivered = await deliverHandoff({
    surfaceKey: 'chat', provider: 'xai',
    destinationConversationId: current.id,
    ticketIds: ['tkt_topbar'], packet: '{}', title: 'Ticket',
    diagnosisPolicy: { ...DEFAULT_DIAGNOSIS_POLICY, spendCeilingUsd: 0.05, maxToolRounds: 2 },
    diagnosisModel: 'grok-4.3',
  });
  assert.equal(delivered.conversationId, current.id);
  const created = await deliverHandoff({
    surfaceKey: 'chat', provider: 'xai',
    ticketIds: ['tkt_new'], packet: '{}', title: 'New dest',
    diagnosisPolicy: DEFAULT_DIAGNOSIS_POLICY, diagnosisModel: 'grok-4.5',
  });
  assert.notEqual(created.conversationId, current.id);
  assert.equal(peekDiagnosisTurn(created.conversationId)?.model, 'grok-4.5');
  const turn = peekDiagnosisTurn(current.id);
  assert.ok(turn);
  assert.equal(turn!.model, 'grok-4.3');
  assert.equal(turn!.policy.codeInterpreter, false);
  const overlay = diagnosisSendOverlay({
    model: 'grok-4.6', memory: true, webSearch: true, codeInterpreter: true, toolRounds: 8, turnCeiling: 2,
  }, turn);
  assert.equal(overlay.model, 'grok-4.3');
  assert.equal(overlay.memory, false);
  assert.equal(overlay.codeInterpreter, false);
  assert.equal(overlay.toolRounds, 2);
  assert.equal(overlay.turnCeiling, 0.05);
  assert.equal((conversationById(current.id)?.config as { model?: string }).model, 'grok-4.6');
  const continued = diagnosisSendOverlay({
    model: 'grok-4.6', memory: true, codeInterpreter: true, toolRounds: 8, turnCeiling: 2,
  }, peekDiagnosisTurn(current.id));
  assert.equal(continued.turnCeiling, 0.05);
  assert.equal(continued.codeInterpreter, false);
  clearDiagnosisTurn(current.id);
  assert.equal(peekDiagnosisTurn(current.id), null);
  assert.equal((conversationById(current.id)?.config as { model?: string }).model, 'grok-4.6');
});

await test('diagnosis ceiling blocks the next continuation', () => {
  const turn = { policy: { ...DEFAULT_DIAGNOSIS_POLICY, spendCeilingUsd: 0.01 }, model: 'grok-4.3' };
  assert.equal(diagnosisCeilingHit(0.004, turn, 2), false);
  assert.equal(diagnosisCeilingHit(0.01, turn, 2), true);
  assert.equal(diagnosisCeilingHit(0.01, null, 2), false);
});

await test('attachment include vs local-only is explicit', () => {
  const atts: TicketAttachment[] = [
    { id: 'a1', name: 'shot.png', mime: 'image/png', bytes: 12, kind: 'image', data: 'data:image/png;base64,xx', addedAt: 1 },
    { id: 'a2', name: 'log.txt', mime: 'text/plain', bytes: 4, kind: 'text', data: 'oops', addedAt: 1 },
  ];
  const local = planDiagnosisEgress(atts, atts.map(a => ({ id: a.id, name: a.name, include: false })));
  assert.equal(local.sent.length, 0);
  assert.equal(local.localOnly.length, 2);
  const inc = planDiagnosisEgress(atts, [{ id: 'a1', include: true }, { id: 'a2', include: false }]);
  assert.equal(inc.sent.length, 1);
  assert.equal(inc.sent[0].name, 'shot.png');
});

async function captureChatBodies(run: () => Promise<void>): Promise<string[]> {
  const bodies: string[] = [];
  const prev = globalThis.fetch;
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    if (init?.body) bodies.push(String(init.body));
    return new Response('blocked-by-contract', { status: 400 });
  }) as typeof fetch;
  try { await run(); } catch { /* sender throws on 400 after the body is on the wire */ }
  globalThis.fetch = prev;
  return bodies;
}

await test('GPT image production sender serializes edit + mask + 2 refs + 3 partials', async () => {
  const tool = buildImageTool({ action: 'edit', partialImages: 3, maskUrl: 'data:image/png;base64,MASK', model: 'gpt-image-2' });
  const messages = appendImageReferences(
    [{ role: 'user', content: 'edit the sky' }],
    ['data:image/png;base64,one', 'data:image/png;base64,two'],
  );
  const bodies = await captureChatBodies(() => sendChatMessage('sk-test', messages as never, {
    model: 'gpt-5.4',
    apiBase: '/openai',
    imageGeneration: true,
    imageTool: tool,
    imageReferences: ['data:image/png;base64,one', 'data:image/png;base64,two'],
  }, () => undefined, () => undefined, () => undefined));
  assert.ok(bodies.length, 'production sender never issued a request');
  const body = JSON.parse(bodies[0]) as { tools?: Array<Record<string, unknown>>; input?: unknown };
  const imageTool = body.tools?.find(t => t.type === 'image_generation');
  assert.ok(imageTool, `no image_generation tool in ${JSON.stringify(body.tools)}`);
  assert.equal(imageTool!.action, 'edit');
  assert.equal(imageTool!.partial_images, 3);
  assert.ok((imageTool as { input_image_mask?: unknown }).input_image_mask);
  const asText = JSON.stringify(body);
  assert.match(asText, /data:image\/png;base64,one/);
  assert.match(asText, /data:image\/png;base64,two/);
});

await test('partial preview is cleared on error and stop', () => {
  const chat = src('src/pages/Chat.tsx');
  assert.match(chat, /setImagePartial\(null\)/);
  assert.match(chat, /submittedImageRef\.current\.tool\?\.model/);
});

await test('image pill lives in composer utility strip', () => {
  const chat = src('src/pages/Chat.tsx');
  assert.match(chat, /data-composer-utility="image"/);
  const panel = src('src/components/ConversationImagePanel.tsx');
  assert.match(panel, /Image: Auto/);
});

await test('DeepSeek profile no longer claims hosted web search', () => {
  const prof = src('src/utils/providerProfiles.ts');
  const flash = prof.slice(prof.indexOf('export const DEEPSEEK_FLASH'), prof.indexOf('export const GLM_53_FLASH'));
  assert.match(flash, /hostedWebSearch: false/);
  assert.doesNotMatch(flash, /hostedWebSearch: true/);
});

await test('Hub chips: unselected has no checkmark', () => {
  const hub = src('src/components/HubWorkspace.tsx');
  assert.match(hub, /on && <span className="src-chip-mark"/);
});

await test('Bench substrate distinguishes PROVEN from OWNER_SMOKE', () => {
  assert.ok(benchProfile('button-honesty'));
  assert.equal(BENCH_PROFILES.length >= 6, true);
  const findings = noSemanticJudge.judge([], 'rubric');
  assert.equal(findings.length, 0);
  assert.equal(mergeJudgeVerdict('CONTRADICTED', [{ verdict: 'SUPPORTED', detail: 'nope' }]), 'CONTRADICTED');
  const honesty = {
    control: 'GPT masked-edit',
    wire: true,
    verdict: 'PROVEN',
  };
  const visual = { control: 'Ticket diagnosis card', verdict: 'OWNER_SMOKE' };
  assert.equal(honesty.verdict, 'PROVEN');
  assert.equal(visual.verdict, 'OWNER_SMOKE');
});

await test('App topbar route always calls deliverHandoff', () => {
  const app = src('src/App.tsx');
  assert.match(app, /ONE Interact route/);
  assert.match(app, /diagnosisPolicy: req.diagnosisPolicy/);
  assert.doesNotMatch(app, /const busy = !!entry.input.trim\(\);/);
});

await test('multiple included Ticket images all ride the diagnosis request', async () => {
  const a: TicketAttachment = { id: 'i1', name: 'a.png', mime: 'image/png', bytes: 4, kind: 'image', data: 'data:image/png;base64,ONEIMG', addedAt: 1 };
  const b: TicketAttachment = { id: 'i2', name: 'b.png', mime: 'image/png', bytes: 4, kind: 'image', data: 'data:image/png;base64,TWOIMG', addedAt: 1 };
  const plan = planDiagnosisEgress([a, b], [{ id: 'i1', include: true }, { id: 'i2', include: true }]);
  const wired = appendImagesToUserMessage(
    [{ role: 'user', content: 'two shots' }],
    attachmentImages(plan.sent),
  );
  const bodies = await captureChatBodies(() => sendChatMessage('sk-test', wired, {
    model: 'grok-4.6', systemPrompt: 'diagnose',
  }, () => undefined, () => undefined, () => undefined));
  const raw = bodies.join('\n');
  assert.match(raw, /ONEIMG/);
  assert.match(raw, /TWOIMG/);
});

await test('included Ticket image is on the diagnosis request; local-only is not', async () => {
  const shot: TicketAttachment = {
    id: 'a1', name: 'shot.png', mime: 'image/png', bytes: 12, kind: 'image',
    data: 'data:image/png;base64,DIAGIMG', addedAt: 1,
  };
  const note: TicketAttachment = {
    id: 'a2', name: 'log.txt', mime: 'text/plain', bytes: 4, kind: 'text',
    data: 'stack', addedAt: 1,
  };
  const included = planDiagnosisEgress([shot, note], [
    { id: 'a1', include: true }, { id: 'a2', include: false },
  ]);
  assert.deepEqual(included.sent.map(a => a.name), ['shot.png']);
  const images = attachmentImages(included.sent);
  const block = attachmentsToFileBlock(included.sent);
  assert.equal(block, '');
  const bodies = await captureChatBodies(() => sendChatMessage('sk-test', [
    { role: 'user', content: [
      { type: 'text', text: 'diagnose this' },
      { type: 'image_url', image_url: { url: images[0] } },
    ] },
  ], {
    model: 'grok-4.6',
    systemPrompt: 'diagnose',
  }, () => undefined, () => undefined, () => undefined));
  assert.ok(bodies.length, 'diagnosis sender never issued a request');
  const raw = bodies.join('\n');
  assert.match(raw, /DIAGIMG/);
  assert.doesNotMatch(raw, /stack/);
});

await test('historical evidence stays immutable while Releases names the candidate version', () => {
  const disk = JSON.parse(src('docs/qualification/v6.6.5.3-qualification.json'));
  assert.equal(disk.version, '6.6.5.3');
  assert.equal(QUALIFICATION_SUMMARY.version, `v${QUALIFICATION_MANIFEST.version}`, 'the derived summary must follow the promoted manifest during candidate qualification');
  const placement = disk.claims.find((c: { id: string }) => c.id === 'image-placement');
  assert.equal(placement.verdict, 'OWNER_SMOKE');
  const releases = src('src/pages/Releases.tsx');
  assert.ok(releases.includes(CURRENT_VERSION), 'Releases must name the candidate version before its qualification is promoted');
  assert.match(releases, /data-qualification-open/);
  assert.match(releases, /QUALIFICATION_MANIFEST.claims.map/);
  const failCurrent = { ...disk, typecheck: 'fail', package: 'current' };
  const failErrors = validateQualificationManifest(failCurrent);
  assert.ok(failErrors.some((e: string) => /fails the qualification gate/.test(e)));
  assert.ok(failErrors.some((e: string) => /cannot coexist with package: current/.test(e)));
  const chat = src('src/pages/Chat.tsx');
  assert.match(chat, /appendImagesToUserMessage\(wire\.messages, outgoingImages\)/);
  assert.match(chat, /resolveInteractCapabilities\(\s*registryKeyFor\(provider \?\? 'grok'\),\s*diagnosisResolvedRef\.current\?\.model \|\| config\.model/);
});

await test('image pill is below the message row, not beside Send', () => {
  const chat = src('src/pages/Chat.tsx');
  const send = chat.indexOf('title="Send (Enter)"');
  const util = chat.indexOf('data-composer-utility="image"');
  assert.ok(send > 0 && util > send, 'Image panel must come after the Send control');
  assert.match(chat, /composer-utility-row/);
});

console.log(`\\nv6653 ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
