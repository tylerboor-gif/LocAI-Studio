// v6.8.8.9 session 3 (0.4): a scripted LocAI Voice behind the launcher's /tai/speech/* routes, for mounted tests that start a
// spoken session (the Apple speech adapter) with no Mac. It takes the commands LocAI Voice may be sent from
// scripts/tai-native/native-operations.mjs (module `voice`, rule 22): a command the real gate would refuse is answered 422, so a
// test cannot pass on a command the Mac would turn away. Made-up behaviour: `hello` answers `ready`; `speak` plays and ends at once, unless `lasting` is set: then she goes on
// speaking (no `ttsEnded`) until something stops her.
import { operationsOf } from '../../scripts/tai-native/native-operations.mjs';

export interface SpeechStandIn { handle(path: string, init?: RequestInit): Response | null; commands: Array<Record<string, unknown>>; refused: string[]; lasting?: boolean; }
export function speechStandIn(): SpeechStandIn {
  const allowed = new Set<string>(operationsOf('voice') ?? []);
  const commands: Array<Record<string, unknown>> = [], refused: string[] = [];
  let push: ((e: Record<string, unknown>) => void) | null = null;
  const send = (e: Record<string, unknown>) => queueMicrotask(() => setTimeout(() => push?.(e), 1));
  const voice: SpeechStandIn = { commands, refused, handle(path, init) {
    if (!path.startsWith('/tai/speech/')) return null;
    if (path === '/tai/speech/events') {
      const enc = new TextEncoder();
      return new Response(new ReadableStream({ start(c) {
        push = e => { try { c.enqueue(enc.encode(JSON.stringify(e) + '\n')); } catch { /* closed */ } };
        init?.signal?.addEventListener('abort', () => { push = null; try { c.close(); } catch { /* closed */ } }, { once: true });
      } }), { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
    }
    if (path === '/tai/speech/status') return Response.json({ running: true, ready: true, built: true, building: false });
    if (path === '/tai/speech/launch') return Response.json({ ok: true, running: true, building: false });
    if (path === '/tai/speech/voices') return Response.json({ voices: [{ id: 'native-a', label: 'Installed A' }] });
    if (path === '/tai/speech/command') {
      const body = (init?.body ? JSON.parse(String(init.body)) : {}) as Record<string, unknown>, cmd = String(body.cmd);
      if (!allowed.has(cmd)) { refused.push(cmd); return Response.json({ error: `LocAI Voice has no operation "${cmd}"` }, { status: 422 }); }
      commands.push(body);
      if (cmd === 'hello') send({ type: 'ready', transcriberAvailable: true });
      if (cmd === 'start') send({ type: 'micStarted', at: Date.now() });
      if (cmd === 'voices') send({ type: 'voices', voices: [{ id: 'native-a', label: 'Installed A' }] });
      if (cmd === 'speak') { const id = String(body.utteranceId); send({ type: 'ttsStarted', utteranceId: id, at: Date.now() }); if (!voice.lasting) setTimeout(() => push?.({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: String(body.text ?? ''), heardMs: 5, at: Date.now() }), 6); }
      return Response.json({ ok: true, running: true });
    }
    return Response.json({ ok: true });
  } };
  return voice;
}
