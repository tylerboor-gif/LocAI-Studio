// ── scripts/locai-openai-live-broker.mjs (v6.8.8.13 session 5, Gate B2) — the launcher makes a GPT Live session for the page ──
//   GET  /tai/openai/live-status   is a session possible? Asks nothing of OpenAI.
//   POST /tai/openai/live-session  the page's WebRTC offer in, OpenAI's answer out. This is where billing starts.
// The key is used once, here, and never sent back: when LocAI Vault holds it the page has only Vault's mark, and `fetchImpl`
// (locai-local-services.mjs viaVault) has Vault put the key on the request. Zero-egress is asked first and fails closed. The
// session itself is built here, from openai-live-wire.mjs: the page names a voice, an eagerness and her tools, never a model.
import { guardRequest, readBoundedJson } from './locai-local-services.mjs';
import { openaiLiveSession, OPENAI_LIVE_URL } from './openai-live-wire.mjs';
import { ZERO_EGRESS_CODE, ZERO_EGRESS_UNREADABLE } from './zero-egress.mjs';

const BODY_KEYS = Object.freeze(['purpose', 'apiKey', 'audioEgressConsent', 'capMs', 'sdp', 'persona', 'voice', 'eagerness', 'tools']);
const SDP_MAX = 64 * 1024;
const NEVER_REACHED = Object.freeze(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH', 'UND_ERR_CONNECT_TIMEOUT']);
/** The longest session he can choose (as Gemini Live's). LocAI stops it there; OpenAI is not told of a limit. */
const CAP_MAX_MS = 5 * 60_000;
const keyOk = (k) => typeof k === 'string' && !!k.trim() && k.length <= 4096 && !/[\r\n]/.test(k);
const sdpOk = (s) => typeof s === 'string' && s.startsWith('v=0') && s.length <= SDP_MAX && /^m=audio /m.test(s);

export function createOpenaiLiveBroker({ fetchImpl = fetch, now = () => Date.now(), egress = () => null } = {}) {
  let lastMade = -Infinity;
  async function handle(url, req, json) {
    if (!url.pathname.startsWith('/tai/openai/')) return false;
    const refuse = (code, body) => { json(code, body); return true; };
    const status = url.pathname === '/tai/openai/live-status';
    const guard = guardRequest(req, { mutating: !status });
    if (!guard.ok) return refuse(guard.code, { kind: 'broker', error: guard.error });
    if (status) return refuse(200, { kind: 'broker', reachable: true, keySource: url.searchParams.get('browserKey') === '1' ? 'loopback-request' : 'none', providerContacted: false });
    if (url.pathname !== '/tai/openai/live-session') return refuse(404, { kind: 'broker', error: 'Unknown GPT Live route' });
    const { body, error } = await readBoundedJson(req, 256 * 1024);
    if (error || !body || body.purpose !== 'tai-live-session' || body.audioEgressConsent !== true || Object.keys(body).some(k => !BODY_KEYS.includes(k))
      || !sdpOk(body.sdp) || !Number.isFinite(body.capMs) || body.capMs <= 0 || body.capMs > CAP_MAX_MS)
      return refuse(422, { kind: 'broker', error: 'A GPT Live session is made only for a conversation you started, with a time limit. Nothing was sent.' });
    if (!keyOk(body.apiKey)) return refuse(412, { kind: 'broker', error: 'No OpenAI key available. Connect OpenAI in LocAI; nothing was sent.' });
    let session;
    try { session = openaiLiveSession({ persona: body.persona, voice: body.voice, eagerness: body.eagerness, tools: body.tools ?? [] }); }
    catch { return refuse(422, { kind: 'broker', error: 'Invalid GPT Live setup. Nothing was sent.' }); }
    let why;
    try { why = await egress(); } catch { why = ZERO_EGRESS_UNREADABLE; }   // a setting that cannot be read keeps everything here
    if (why) return refuse(403, { kind: 'broker', code: ZERO_EGRESS_CODE, error: `${why} No GPT Live session was started.` });
    if (now() - lastMade < 3000) return refuse(429, { kind: 'broker', error: 'One GPT Live session per 3 seconds.' });
    lastMade = now();
    let r;
    const late = AbortSignal.timeout(15_000);   // read below by itself: Vault's client gives an ended call another name
    try {
      r = await fetchImpl(OPENAI_LIVE_URL, { method: 'POST', redirect: 'error', signal: late,
        headers: { Authorization: `Bearer ${body.apiKey.trim()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ session, transport: { type: 'webrtc', sdp: body.sdp } }) });
    } catch (e) {
      if (e?.code === ZERO_EGRESS_CODE) return refuse(403, { kind: 'broker', code: ZERO_EGRESS_CODE, error: `${e.message} No GPT Live session was started.` });
      // Vault says itself that it never sent. A call that ran out of time may have reached OpenAI, and a session made is billed: `maybeMade`.
      if (e?.requestSent === false) return refuse(502, { kind: 'transport', error: `${e.message} Nothing was sent to OpenAI.` });
      if (late.aborted) return refuse(502, { kind: 'transport', maybeMade: true, error: 'OpenAI did not answer in 15 seconds. If a session was made there, it is billed for 15 seconds.' });
      // A connection that was never made asked for nothing; one that was made and then lost may have.
      if (NEVER_REACHED.includes(e?.cause?.code)) return refuse(502, { kind: 'transport', error: `LocAI could not reach OpenAI (${e.cause.code}). Nothing was sent.` });
      return refuse(502, { kind: 'transport', maybeMade: true, error: 'The connection to OpenAI was lost before it answered. If a session was made there, it is billed for 15 seconds.' });
    }
    const raw = await r.json().catch(() => null);
    if (!r.ok) {
      const code = typeof raw?.error?.code === 'string' ? raw.error.code.slice(0, 80) : undefined;
      return refuse(r.status === 401 || r.status === 403 || r.status === 429 ? r.status : 502, { kind: 'upstream', upstreamStatus: r.status, ...(code ? { providerCode: code } : {}),
        error: `OpenAI refused the GPT Live session (HTTP ${r.status}${code ? `, ${code}` : ''}). Nothing falls back to another provider.` });
    }
    const id = raw?.session?.id, answer = raw?.transport?.sdp;
    if (typeof id !== 'string' || !id || id.length > 512 || !(typeof answer === 'string' && answer.startsWith('v=0') && answer.length <= SDP_MAX))
      return refuse(502, { kind: 'malformed', maybeMade: true, error: 'OpenAI answered in a shape LocAI does not know. If a session was made there, it is billed for 15 seconds.' });
    return refuse(200, { kind: 'ok', sessionId: id, sdp: answer, model: session.model });
  }
  return { handle };
}
