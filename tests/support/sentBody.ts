// The request body the real Qwen responder sends for one private-cloud turn (a stand-in launcher; no model, no network).
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import type { TaiResponderContext } from '../../src/utils/tai/responder';

const PCC = { id: 'apple-private-cloud-compute', configSha256: 'fm-serve', runtime: 'fm-serve', runtimeVersion: 'macos-27', fixture: false, contextTokens: 0 };
export async function sentBody(context: Record<string, unknown>, say = 'Made-up sentence.'): Promise<{ messages: Array<{ role: string; content: string }>; tools?: unknown[] }> {
  let sent: any = null;
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input), body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', health: { identity: PCC } });
    if (!path.endsWith('/generate')) return json({ ok: true });
    sent = body;
    const frames = [{ type: 'started', identity: PCC }, { type: 'text', text: 'ok.' }, { type: 'completed', metrics: { completionMs: 1 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  const q = createQwenResponder({ fetchImpl, pollMs: 1, transport: 'pcc' } as never);
  await q.prepare!(new AbortController().signal);
  await q.respond(say, { turnIndex: 1, origin: 'typed', currentTurnId: 'b-1', sessionId: 'b', history: [], signal: new AbortController().signal, onText: () => {}, onRoute: () => {}, onReceipt: () => {}, ...context } as unknown as TaiResponderContext);
  await q.close?.();
  return sent;
}
