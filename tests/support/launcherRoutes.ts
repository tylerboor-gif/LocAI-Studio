// v6.8.6.6 Gate 5c — route-aware launcher checks for mounted UI tests. The v6.8.6.5 grid failures in tai-void-composer and
// v684-tai-stage came from counters that treated EVERY launcher request as a send, spend or mic start. Captured on the
// v6.8.6.6 branch: the composer test saw one POST /tai/pocket/trace (keep-ready's ids-only trace); the stage test saw
// GET /tai/pocket/voices and GET /tai/retired/background-presence. None of those sends, spends, records or opens anything.
//
// The contract stays as strong: every write (mic start, speech, model start or inference, consent change, capture, remote
// or trigger action, send) is PROHIBITED unless it is one of the named local readiness writes below; provider and spend
// endpoints are prohibited whatever their method. Reads, including long-poll waits, change nothing.
export interface LauncherCall { method: string; path: string }

/** Local, non-sending writes the app makes on its own: while TAI keeps a voice ready (ids and state words only), and v6.8.8.13 s4 as this
 *  window asks for the ticket of its own line to the launcher (TIA Link, loopback only; nothing of his is in it). */
export const BENIGN_LAUNCHER_WRITES: readonly string[] = ['/tai/pocket/trace', '/tai/pocket/settings', '/tai/link/ticket'];

/** Provider or spend endpoints — never allowed here, whatever the method. */
const PROVIDER = /^\/(?:providers?|proxy|openai|anthropic|xai|gemini|alibaba|spend)\b/i;

export const normalizeLauncherPath = (url: string) => url.replace(/^\/launcher/, '').split('?')[0];

/** Calls that would send, spend, start a mic or provider session, or mutate consent. */
export function prohibitedLauncherCalls(calls: readonly LauncherCall[]): LauncherCall[] {
  return calls.filter(c => {
    const path = normalizeLauncherPath(c.path), method = (c.method || 'GET').toUpperCase();
    if (PROVIDER.test(path)) return true;
    if (method === 'GET' || method === 'HEAD') return false;   // reads and long-poll waits (remote stop, trigger runner, consent status)
    return !BENIGN_LAUNCHER_WRITES.includes(path);
  });
}
