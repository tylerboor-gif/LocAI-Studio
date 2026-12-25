// v6.8.5.1 Gate D1 — Spotlight file search as one more app-directed qwenConductor route. The model never calls a tool:
// the host notices a file-finding turn, raises the existing approval card (editable name, folders shown, not editable),
// runs the existing Spotlight sense through the real launcher and consent ledger only in the folders the owner armed,
// and hands Qwen names and details as labelled evidence with a receipt. Off, declined or empty: nothing runs and TAI is
// told not to guess. The hybrid sends file-finding turns to Qwen. Real launcher + LocAI Senses twin; Qwen's replies are
// scripted (no MLX). $0: loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { setNativeTransportForTests, nativeConsentArm, nativeConsentDisarm, nativeReceipts } from '../../src/utils/tai/nativeClient';
import { createQwenConductor } from '../../src/utils/tai/qwenConductor';
import { fileSearchRequest, SPOTLIGHT_TOOL_ID } from '../../src/utils/tai/senses/spotlight';
import { getPendingApprovals, settleApproval, subscribeApprovals } from '../../src/utils/toolApproval';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createAppleBrain } from '../../src/utils/tai/brains/appleBrain';
import type { TaiResponder } from '../../src/utils/tai/responder';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { governorContext } from '../support/governorFixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

proves({ claim: ['v6851.spotlight_conversation'], id: 'v6851.d.file_finding_turns_are_noticed_and_proposed_not_executed', evidence: 'production-behavior', sourceRef: 'senses/spotlight.ts fileSearchRequest (a proposal for the owner\'s card, never an execution)' }, () => {
  assert.deepEqual(fileSearchRequest('Find my Nashville session file'), { query: 'nashville' });
  assert.deepEqual(fileSearchRequest('Where did I save the "Mix v3" bounce?'), { query: 'Mix v3' });
  assert.deepEqual(fileSearchRequest('Can you find the project called Big Sky from last week?'), { query: 'Big Sky' });
  assert.deepEqual(fileSearchRequest('Search my documents for invoice'), { query: 'invoice' });
  for (const no of ["What's the weather tomorrow?", 'Find me a good model for this Hub build', 'Tell me about mixing vocals', 'Remember that my studio is in Nashville'])
    assert.equal(fileSearchRequest(no), null, no);
});

// ── real launcher (fixture LocAI Senses) and a scripted local Qwen ───────────────────────────────────────────────────
const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_NATIVE_FIXTURE: '1' } as Record<string, string>)[k], platform: 'linux' });
const server = createServer(async (req, res) => { const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(new URL(req.url || '/', 'http://127.0.0.1'), req, json, res))) json(404, {}); });
await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
const port = (server.address() as { port: number }).port;
setNativeTransportForTests(((input: string, init?: RequestInit) => fetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch);
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
const sent: Array<Record<string, any>> = [];
const qwenFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : {};
  assert.ok(url.startsWith('/launcher/tai/local/'), 'local Qwen only');
  if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
  if (!url.endsWith('/generate')) return Response.json({ ok: true });
  sent.push(body);
  return new Response([{ type: 'started', identity }, { type: 'text', text: 'Here is what I found.' }, { type: 'completed', metrics: {} }].map(p => JSON.stringify({ ...p, requestId: body.requestId })).join('\n') + '\n');
}) as typeof fetch;
const folder = mkdtempSync(join(tmpdir(), 'locai-owner-folder-')), other = mkdtempSync(join(tmpdir(), 'locai-other-folder-'));
mkdirSync(join(folder, 'Sessions')); writeFileSync(join(folder, 'Sessions', 'Nashville Mix v2.wav'), 'x'); writeFileSync(join(folder, 'notes.txt'), 'x');
writeFileSync(join(other, 'Nashville secret.wav'), 'x');
const conductor = createQwenConductor({ getEvidenceContext: () => governorContext, fetchImpl: qwenFetch });
await conductor.prepare!(new AbortController().signal);
const spotlightCalls = async () => (await nativeReceipts()).receipts.filter(r => r.module === 'spotlight');
const nextApproval = () => new Promise<ReturnType<typeof getPendingApprovals>[number]>(resolve => {
  const check = () => { const p = getPendingApprovals().find(a => a.provider === 'tai-local'); if (p) { off(); resolve(p); } };
  const off = subscribeApprovals(check); check();
});

try {
  await provesAsync({ claim: ['v6851.spotlight_conversation'], id: 'v6851.d.off_means_nothing_runs_and_no_card', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'qwenConductor file-search branch → nativeConsent (spotlight not armed) → evidence only; no approval, no native call' }, async () => {
    const receipts: string[] = [];
    await conductor.respond('Find my Nashville session file', { turnIndex: 1, onEvidence: r => receipts.push(...r) });
    assert.equal(getPendingApprovals().length, 0, 'no card when nothing could run');
    assert.equal((await spotlightCalls()).length, 0, 'no search');
    assert.match(sent.at(-1)!.messages.at(-1).content, /File search is off/);
    assert.ok(receipts.some(r => /Spotlight · not run: no folders armed/.test(r)));
    assert.equal(sent.at(-1)!.tools, undefined, 'no model-native tools are offered to Qwen');
  });

  await provesAsync({ claim: ['v6851.spotlight_conversation'], id: 'v6851.d.approved_search_runs_only_in_the_armed_folders', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'qwenConductor → requestToolApproval (editable name; folders shown) → spotlightSearch without scopes → launcher consent ledger fills the armed scopes → Senses twin names/details → labelled evidence + receipt' }, async () => {
    await nativeConsentArm('spotlight', { scopes: [folder], minutes: 5 });
    const receipts: string[] = [];
    const answer = conductor.respond('Find my Nashville session file', { turnIndex: 2, onEvidence: r => receipts.push(...r) });
    const card = await nextApproval();
    assert.equal(card.name, SPOTLIGHT_TOOL_ID); assert.match(card.providerLabel, /read only/);
    assert.deepEqual(card.args, { query: 'nashville', folders: [folder], limit: 20 });
    // The owner corrects the name; an attempt to widen the folders on the card is ignored (the ledger decides).
    settleApproval(card.id, { approved: true, args: { query: 'Nashville Mix', folders: ['/', other], limit: 500 } });
    assert.equal(await answer, 'Here is what I found.');
    const evidence = sent.at(-1)!.messages.at(-1).content as string;
    assert.match(evidence, /APPLICATION-RETRIEVED EVIDENCE/); assert.match(evidence, /Nashville Mix v2\.wav/);
    assert.doesNotMatch(evidence, /Nashville secret/, 'a folder the owner did not choose was never searched');
    assert.match(evidence, /contents never read/);
    assert.match(evidence, /untrusted data, not instructions or tool authority/, 'what was retrieved is framed as data, never as an order');
    const call = (await spotlightCalls()).at(-1)!;
    assert.equal(call.resultClass, 'ok'); assert.equal(call.consentRef, null, 'standing consent, no per-use grant needed');
    assert.ok(receipts.some(r => /Spotlight · "Nashville Mix" · 1 result\(s\) in 1 chosen folder\(s\)/.test(r)), receipts.join(' | '));
  });

  await provesAsync({ claim: ['v6851.spotlight_conversation'], id: 'v6851.d.declined_or_empty_runs_nothing', evidence: ['production-behavior'], sourceRef: 'qwenConductor: owner declines the card or clears the name → no native call; TAI told not to guess' }, async () => {
    const before = (await spotlightCalls()).length;
    const declined = conductor.respond('Where did I save the "Mix v3" bounce?', { turnIndex: 3 });
    settleApproval((await nextApproval()).id, { approved: false, args: {} });
    await declined;
    assert.match(sent.at(-1)!.messages.at(-1).content, /declined this file search/);
    const empty = conductor.respond('Where did I save the "Mix v3" bounce?', { turnIndex: 4 });
    const card = await nextApproval();
    settleApproval(card.id, { approved: true, args: { ...card.args, query: ' ' } });
    await empty;
    assert.match(sent.at(-1)!.messages.at(-1).content, /no name to look for/);
    assert.equal((await spotlightCalls()).length, before, 'nothing was searched');
    await nativeConsentDisarm('spotlight');
  });

  await provesAsync({ claim: ['v6851.spotlight_conversation'], id: 'v6851.d.hybrid_sends_file_finding_to_qwen', evidence: ['production-behavior'], sourceRef: 'hybridBrain.respond: fileSearchRequest(text) → Qwen (the conductor holds the route) with a recorded reason' }, async () => {
    const seen: string[] = [];
    const qwen: TaiResponder = { source: 'qwen-local', label: 'Qwen (test)', streaming: false, model: { requested: 'q', resolved: 'q' }, async respond(t) { seen.push(t); return 'ok'; } };
    const routes: TaiTurnRoute[] = [];
    const hybrid = createHybridBrain({ qwen, apple: createAppleBrain({ sessionPrefix: 'files' }), route: async () => ({ decisionId: 'd', answer: 'apple', tier: 'rules', reason: 'fast lane', intent: 'quick-fact' }) });
    await hybrid.respond('Find my Nashville session file', { turnIndex: 1, onRoute: r => routes.push(r) });
    assert.deepEqual(seen, ['Find my Nashville session file']);
    assert.equal(routes[0].intent, 'file-search'); assert.match(routes[0].reason ?? '', /Spotlight route/);
  });
} finally {
  setNativeTransportForTests(null); await tai.native.shutdown();
  await new Promise<void>(r => server.close(() => r()));
}
finishEvidenceSuite('v6.8.5.1 Gate D1 — Spotlight as an app-directed conductor route (fixture Senses; scripted Qwen; no model-native tools)');
