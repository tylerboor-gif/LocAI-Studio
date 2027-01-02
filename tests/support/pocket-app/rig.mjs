// v6.8.8.14 session 1 — a pretend Mac for TIA's iPhone app: the real TIA Link and Remote access (which serves the app as the launcher does,
// at /remote/), a scripted mind, a LocAI Voice stand-in that takes its rules from scripts/tai-native/remote-ears.mjs (house rule 22), and a
// front that does what `tailscale serve` does: forwards, and says who it is. Used by ./run.mjs.
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTiaLink } from '../../../scripts/remote/tia-link.mjs';
import { createRemoteTai } from '../../../scripts/remote/remote-tai.mjs';
import { createRemoteEars, REMOTE_PROBLEMS } from '../../../scripts/tai-native/remote-ears.mjs';

export const SAID = 'What does my afternoon look like?';
const REPLY = 'Two things, boss. The design review is at two, and Sam is at half past four. You are free in between.';
const CARDS = {
  plain: { capabilityId: 'sense.reminders.create', arguments: { title: 'Pick up the parking pass', due: 'Friday, 8:00 AM', list: 'Errands' } },
  send: { capabilityId: 'mail.send', arguments: { to: 'Sam', subject: 'Friday' }, effect: 'send' },
};
const listen = server => new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port)));
const freePort = async () => { const s = createServer(); const port = await listen(s); await new Promise(r => s.close(r)); return port; };

/** `pocket`: the packed app, shared by the rigs of one run so it is packed once. */
export async function startRig({ pocket, /** v6.8.8.14 s3: a real Shelf, the push service's stand-in and how long a test notice waits (./mac.mjs) */ shelf, pushFetch, testNoticeMs, times = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'locai-pocket-app-')), inner = await freePort();
  const S = { zero: null, mac: null, voiceDead: false, settled: [], controls: [], /** v6.8.8.14 s2: while ./window.mjs holds her, what she says goes by it */ say: null, pictures: [] }, cards = new Map(), ears = createRemoteEars();
  let link, remote, heard = 0;
  const invoke = async (op, a) => {
    const bad = c => { if (c) throw Object.assign(new Error(REMOTE_PROBLEMS[c]), { code: c }); }, now = Date.now();
    if (S.voiceDead && op === 'holdForRemote') throw Object.assign(new Error('It did not start.'), { code: 'unavailable' });
    if (op === 'holdForRemote') { ears.hold(a.reason, 'idle', now); heard = 0; }
    else if (op === 'releaseFromRemote') return { next: ears.release(true), macWas: 'idle' };
    else if (op === 'remoteAudioStart') bad(ears.startAudio(a.sampleRate, a.channels, now));
    else if (op === 'remoteAudioChunk') {
      bad(ears.chunk(a.seq, Buffer.from(a.pcmBase64, 'base64').length, now));
      if (++heard === 6) link.voiceEvent({ type: 'partial', turnId: `u${now}`, text: 'What does my' });
      if (heard === 14) link.voiceEvent({ type: 'final', turnId: `u${now}`, text: SAID, provisional: false });
    } else if (op === 'remoteAudioEnd') bad(ears.endAudio(now));
    return {};
  };
  const pause = ms => new Promise(r => setTimeout(r, ms));
  const mind = { available: () => true, async ask(kind, b) {
    if (kind === 'turn') {
      await pause(0);
      const turnId = `t-${b.id}`, responseId = `r-${b.id}`, say = (t, x) => (S.say ?? ((a, c) => link.fromHome(a, c)))(t, x); if (b.picture) S.pictures.push(b.picture);
      say('turn.user', { turnId, text: b.text, from: `from ${b.deviceName}`, asked: b.id, where: 'home', startedAt: Date.now() });
      say('response.started', { responseId, turnId, where: 'home', startedAt: Date.now() });
      await pause(300); say('response.route', { responseId, label: 'Qwen, on your Mac', onThisMac: true });
      let index = 0;
      for (const sentence of REPLY.split(/(?<=\. )/)) {
        for (const word of sentence.split(/(?<= )/)) { say('response.delta', { responseId, text: word }); await pause(60); }
        say('response.sentence', { responseId, index: index++, text: sentence, voice: 'pocket:paul' });
      }
      say('response.completed', { responseId, text: REPLY });
      await remote.handleLocal(new URL('http://x/tai/remote/outbox'), { method: 'POST' }, () => {}, async () => ({ body: { id: b.id, status: 'answered', reply: REPLY } }));
      return { ok: true };
    }
    if (kind === 'approval.check') { const c = cards.get(b.requestId); return c ? { ok: true, result: { capabilityId: c.capabilityId, arguments: c.arguments } } : { ok: false }; }
    if (kind === 'approval.settle') { S.settled.push({ requestId: b.requestId, approved: b.approved }); link.fromHome('approval.settled', { requestId: b.requestId, outcome: b.approved ? 'approved' : 'declined', by: b.by }); return { ok: true }; }
    if (kind === 'control') { S.controls.push({ control: b.control, value: b.value }); return { ok: true, result: { control: b.control, value: false } }; }
    return { ok: true };
  } };
  link = createTiaLink({ dir, version: '6.8.8.13', egress: () => S.zero, home: mind, invokeVoice: invoke, macListening: async () => S.mac,
    setZeroEgress: async () => { S.zero = 'switch'; setTimeout(() => link.enforceRemote(), 20); }, times, ...(shelf ? { shelf } : {}),
    synthesize: async ({ text }, on, signal) => {   // about three seconds of a tone for her voice
      for (let k = 0; k < text.length / 14 && !signal.aborted; k++) {
        const n = 4800, pcm = Buffer.alloc(n * 2);
        for (let i = 0; i < n; i++) pcm.writeInt16LE(Math.round(Math.sin((k * n + i) * 2 * Math.PI * 220 / 24000) * 6000), i * 2);
        on({ sampleRate: 24000, pcm16: pcm.toString('base64') }); await pause(30);
      }
    } });
  remote = createRemoteTai({ dir, port: inner, link, egress: () => S.zero, ...(pocket ? { pocket } : {}), ...(pushFetch ? { pushFetch, testNoticeMs } : {}) });
  const mac = (path, body) => new Promise(r => remote.handleLocal(new URL(`http://x/tai/remote/${path}`), { method: body === undefined ? 'GET' : 'POST' }, (code, b) => r(b), async () => ({ body })));
  await mac('settings', { ownerLogin: 'owner@example.com', enabled: true });

  const served = h => ({ ...h, 'tailscale-user-login': 'owner@example.com', 'x-forwarded-for': '100.64.0.7' }), socks = new Set();
  const front = createServer((q, s) => {
    const r = request({ host: '127.0.0.1', port: inner, path: q.url, method: q.method, headers: served(q.headers) }, x => { s.writeHead(x.statusCode, x.headers); x.pipe(s); x.on('error', () => s.destroy()); });
    r.on('error', () => { if (!s.headersSent) s.destroy(); }); q.pipe(r);   // v6.9 S2 (Gate 0): refused while the phone still sends its picture: the answer has begun, and goes through
  });
  front.on('upgrade', (q, s, head) => {
    const c = connect(inner, '127.0.0.1', () => { c.write(`GET ${q.url} HTTP/1.1\r\n${Object.entries(served(q.headers)).map(([k, v]) => `${k}: ${v}\r\n`).join('')}\r\n`); c.write(head); s.pipe(c); c.pipe(s); });
    socks.add(s); socks.add(c); c.on('error', () => s.destroy()); s.on('error', () => c.destroy()); s.on('close', () => c.destroy());
  });
  const port = await listen(front);
  fill(link);

  return {
    url: `http://127.0.0.1:${port}/remote/`, state: S, /** v6.8.8.14 s2: for ./window.mjs */ link, remote, mind,
    code: async () => (await mac('pair/start', {})).code,
    mac: () => mac('state'), /** v6.8.8.14 s2: a setting of his on the Mac, e.g. the phone's daily limit */ set: body => mac('settings', body),
    confirm: id => mac('pair/confirm', { id, match: true }),
    card(id, kind = 'plain') { const c = CARDS[kind]; cards.set(id, c); const at = Date.now(); link.fromHome('approval.asked', { requestId: id, ...c, shown: '', tier: 'unknown', macOnly: true, at, expiresAt: at }); },
    settleElsewhere: id => link.fromHome('approval.settled', { requestId: id, outcome: 'approved', by: 'your Mac' }),
    earsHeld: () => ears.held,
    zero(on) { S.zero = on ? 'switch' : null; link.enforceRemote(); },
    macListening(on) { S.mac = on ? { ambient: false } : null; if (on) link.voiceEvent({ type: 'micStarted', input: { name: 'MacBook Pro Microphone' } }); },
    async close() {
      try { await mac('settings', { enabled: false }); link.shutdown(); } finally {
        for (const x of socks) x.destroy(); front.closeAllConnections(); await new Promise(r => front.close(r));
        try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* the system's temp folder */ }
      }
    },
  };
}

/** What her mind has already said of itself, so every screen has something on it. */
function fill(link) {
  const n = Date.now(), say = (t, b) => link.fromHome(t, b);
  say('brains', { chosen: { id: 'local:qwen3.5-4b', name: 'Qwen 3.5 4B + Apple', paid: false }, list: [{ id: 'apple', name: 'Apple on-device' }, { id: 'local:qwen3.5-4b', name: 'Qwen 3.5 4B + Apple' }, { id: 'pcc', name: 'Apple + Private Cloud' }, { id: 'paid:claude-sonnet-5-6', name: 'Claude Sonnet 5.6', kind: 'paid', paid: true }, { id: 'paid:gemini-4-argon', name: 'Gemini 4 Argon', kind: 'paid', paid: true }] });
  say('controls', { zeroEgress: false, switches: [{ id: 'cap:mail', label: 'Read Mail', on: true, group: 'Mac & files' }, { id: 'cap:calendar', label: 'Read your calendar', on: true, group: 'Mac & files' }, { id: 'cap:locai_code', label: 'Read LocAI’s source code', on: false, group: 'Mac & files' }, { id: 'hands:type', label: 'Type in other apps', on: false, group: 'Hands' }, { id: 'paid:brains', label: 'Paid brains', on: true, group: 'Cloud' }] });
  say('today', { items: [{ id: 'l1', kind: 'yours', line: 'Send Sam the parking dates before Friday', at: n - 3600e3 }, { id: 'l2', kind: 'hers', line: 'Find a lot under a hundred dollars', at: n - 7200e3 }, { id: 'l3', kind: 'noted', line: 'The design review moved to two', at: n - 9000e3 }] });
  say('errand', { errands: [{ id: 'e1', line: 'Watching for Sam’s reply', state: 'finding' }] });
  say('sleep', { at: n - 8 * 3600e3, looked: { turns: 14, memories: 212 }, changes: [{ id: 'c1', at: n - 8 * 3600e3, kind: 'memory-rewrite', text: 'You take your coffee black now', reason: 'Was: with oat milk. You said so twice.' }] });
  say('memory', { count: 212 });
  say('needs', { needs: [{ id: 'hub:j1:result', kind: 'hub-finished', urgency: 'soon', line: '“Tip calculator” has a result ready for your review.', target: { space: 'hub', view: 'hub', id: 'j1' }, at: n - 1200e3 }] });
  say('visual', { state: 'idle' });
  say('turn.user', { turnId: 'm1', text: 'Remind me what I said about the parking', where: 'window', startedAt: n - 5 * 3600e3 });
  say('response.started', { responseId: 'mr1', turnId: 'm1', where: 'window', startedAt: n - 5 * 3600e3 });
  say('response.route', { responseId: 'mr1', label: 'Qwen, on your Mac' });
  say('response.completed', { responseId: 'mr1', text: 'You wanted the Central lot, Friday to Monday, and nothing over a hundred dollars.' });
  say('notice', { id: 'no1', text: 'Sam wrote back about Friday.', at: n - 600e3, kind: 'said' });
}
