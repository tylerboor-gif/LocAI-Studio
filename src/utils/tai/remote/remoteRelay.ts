// ── remoteRelay.ts (v6.8.6.3 Stage 2 Gate D) — remote turns run through TAI's normal typed path, on the Mac ───────────
// TAI's controller, brains and governed dispatcher live in this LocAI window on the Mac. The launcher's Remote TAI
// listener (scripts/remote/remote-tai.mjs) queues what a paired phone sends; this relay long-polls that queue through the
// LOCAL launcher (behind the D0 boundary), and for each item:
//   · turn: sets the remote turn context (provenance, Mac look-senses off unless allowed, approvals asked on the phone),
//     submits the text exactly like a typed turn (the host's submitTypedTurn: the selected LOCAL option may start with
//     no microphone; paid/Live options keep their own Start), waits for TAI's reply to finish, and returns its text;
//   · Stop (its own channel, watched while a turn runs): interrupts TAI's current reply at once (the host's Stop control).
// One item at a time. Nothing here grants authority: every action is the dispatcher's, under the capability contract.
import type { TaiSessionV1 } from '../sessionProtocol';
import type { TypedTurnOutcome } from '../typedTurn';
import { setRemoteTurnContext, type RemoteTurnContext } from './remoteContext';

type Fetch = typeof fetch;
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
export interface RemoteRelayDeps {
  submit: (text: string) => Promise<TypedTurnOutcome>;
  session: () => TaiSessionV1;
  stop: () => void | Promise<void>;
  /** A short capability summary for the phone's "What TAI can do" (no words, no data). */
  capabilities?: () => Promise<Array<{ id: string; title: string; effect: string; enabled: boolean; readiness: string }>>;
  fetchImpl?: Fetch;
  /** Test seams. */
  replyTimeoutMs?: number; idleRetryMs?: number;
}
type Item = { kind: 'turn'; id: string; text: string; deviceId: string; deviceName: string; lookSenses: boolean };

export function startRemoteRelay(d: RemoteRelayDeps): () => void {
  const f: Fetch = d.fetchImpl ?? ((...a) => fetch(...a));
  let stopped = false, lastSnapshot = 0;
  const post = (path: string, body: unknown) => f(`/launcher/tai/remote/${path}`, { method: 'POST', headers: HEADERS, body: JSON.stringify(body) });
  // Never keeps a process alive by itself (Node tests), and never spins: an answer that is not a real long-poll reply
  // (no `enabled` flag, or back sooner than a second with nothing in it) waits before asking again.
  const pause = (ms: number) => new Promise<void>(r => { const t = setTimeout(r, ms) as unknown as { unref?: () => void }; t.unref?.(); });

  const approverFor = (deviceId: string): RemoteTurnContext['approve'] => async (capability, args) => {
    const summary = JSON.stringify(args ?? {}).slice(0, 600);
    const r = await post('approval', { deviceId, title: capability.title, effect: capability.effect, summary });
    if (!r.ok) return { approved: false, by: 'no answer' };
    const { id } = await r.json() as { id: string };
    for (let i = 0; i < 20 && !stopped; i++) {
      const a = await (await f(`/launcher/tai/remote/approval?id=${encodeURIComponent(id)}&wait=20000`, { headers: HEADERS })).json().catch(() => ({})) as { decision?: string | null };
      if (a.decision === 'approved') return { approved: true };
      if (a.decision === 'declined') return { approved: false };
    }
    return { approved: false, by: 'no answer' };
  };

  async function replyFor(turnId: string, done: Promise<void> | undefined): Promise<string | null> {
    await done?.catch(() => undefined);
    const end = Date.now() + (d.replyTimeoutMs ?? 120_000);
    for (;;) {
      const s = d.session(), i = s.turns.findIndex(t => t.id === turnId);
      const reply = i >= 0 ? s.turns.slice(i + 1).find(t => t.role === 'assistant') : undefined;
      if (reply && reply.role === 'assistant' && !s.activeResponseId) return reply.generatedText || reply.heardText || '';
      if (Date.now() > end || stopped) return reply && reply.role === 'assistant' ? reply.generatedText || null : null;
      await pause(150);
    }
  }

  async function handle(item: Item) {
    setRemoteTurnContext({ deviceId: item.deviceId, deviceName: item.deviceName, lookSenses: item.lookSenses === true, approve: approverFor(item.deviceId) });
    try {
      const out = await d.submit(item.text);
      if (!out.accepted || !out.turnId) { await post('outbox', { id: item.id, status: 'refused', reason: out.reason ?? 'TAI did not take the message.' }); return; }
      const reply = await replyFor(out.turnId, out.done);
      await post('outbox', reply != null ? { id: item.id, status: 'answered', reply } : { id: item.id, status: 'failed', reason: 'TAI did not finish a reply in time.' });
    } catch (e) {
      await post('outbox', { id: item.id, status: 'failed', reason: String((e as Error)?.message ?? e).slice(0, 200) }).catch(() => undefined);
    } finally { setRemoteTurnContext(null); }
  }

  // Stop: its own long poll, independent of the turn loop, so it interrupts the turn in progress at once.
  void (async () => {
    let seen: number | null = null;
    while (!stopped) {
      try {
        const r = await f(`/launcher/tai/remote/stop?after=${seen ?? 0}&wait=${seen == null ? 0 : 20000}`, { headers: HEADERS });
        const b = await r.json().catch(() => ({})) as { seq?: number; enabled?: boolean };
        if (!r.ok || typeof b.seq !== 'number' || typeof b.enabled !== 'boolean') { await pause(d.idleRetryMs ?? 15_000); continue; }
        if (seen != null && b.seq > seen) await d.stop();
        seen = b.seq;
        if (b.enabled === false) await pause(d.idleRetryMs ?? 15_000);
        else if (seen != null && b.seq === seen) await pause(250);   // a long poll that returned early with nothing new
      } catch { await pause(d.idleRetryMs ?? 15_000); }
    }
  })();
  void (async () => {
    while (!stopped) {
      try {
        if (d.capabilities && Date.now() - lastSnapshot > 120_000) { lastSnapshot = Date.now(); void d.capabilities().then(items => post('snapshot', { items })).catch(() => undefined); }
        const asked = Date.now();
        const r = await f('/launcher/tai/remote/inbox?wait=20000', { headers: HEADERS });
        const b = await r.json().catch(() => ({})) as { item?: Item | null; enabled?: boolean };
        if (!r.ok || b.enabled !== true) { await pause(d.idleRetryMs ?? 15_000); continue; }
        if (b.item) await handle(b.item);
        else if (Date.now() - asked < 1000) await pause(1000);
      } catch { await pause(d.idleRetryMs ?? 15_000); }
    }
  })();
  return () => { stopped = true; setRemoteTurnContext(null); };
}
