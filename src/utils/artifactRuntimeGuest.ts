// ── artifactRuntimeGuest.ts (v6.6.6.8 AR2 · addendum §1) — `window.locai` v2 ──
//
// The VERSIONED guest API that Hub-built artifacts call. Artifacts never write
// postMessage plumbing. The host posts ONE init message carrying a
// host-created MessagePort plus the session identity (session id, host nonce,
// artifact id, revision); every call then travels on that port, correlated by
// request id. The first valid init wins; the API object is frozen.
//
//   await locai.ready
//   await locai.invokeModel({ model, prompt | messages, schema?, maxOutputTokens? })
//   await locai.invokeTool({ tool: 'web.search', input: { query } })
//   await locai.readFile({ path, source?: 'artifact' | 'workspace' })
//   await locai.state.read() / locai.state.write(value)
//
// A call rejects with an Error whose `.code` is the host's structured denial
// code and `.detail` the full error (sentToProvider / billed).

export const RUNTIME_GUEST_JS = `(function(){
  if (window.locai) return;
  var port = null, ident = null, n = 0, pending = new Map(), waiters = [];
  var ready = new Promise(function(res){ waiters.push(res); });
  addEventListener('message', function(e){
    var d = e.data;
    if (port || !d || d.type !== 'locai-runtime-init' || d.v !== 2 || !e.ports || !e.ports[0]) return;
    if (typeof parent !== 'undefined' && e.source && e.source !== parent) return;
    port = e.ports[0];
    ident = { sessionId: d.sessionId, nonce: d.nonce, artifactId: d.artifactId, revision: d.revision };
    port.onmessage = function(ev){
      var r = ev.data; if (!r || r.type !== 'runtime.response') return;
      var q = pending.get(r.requestId); if (!q) return; pending.delete(r.requestId);
      if (r.status === 'completed') q.resolve(r.result);
      else { var err = new Error(r.error && r.error.reason || r.status); err.code = r.error && r.error.code || r.status; err.detail = r.error; q.reject(err); }
    };
    if (port.start) port.start();
    waiters.forEach(function(w){ w(ident); });
  });
  function call(capability, payload){
    return ready.then(function(){
      return new Promise(function(resolve, reject){
        var requestId = 'q' + Date.now().toString(36) + '_' + (++n).toString(36);
        pending.set(requestId, { resolve: resolve, reject: reject });
        port.postMessage({ v: 2, type: 'runtime.request', requestId: requestId, sessionId: ident.sessionId, nonce: ident.nonce,
          artifactId: ident.artifactId, revision: ident.revision, capability: capability, payload: payload || {}, at: Date.now() });
      });
    });
  }
  var api = Object.freeze({
    version: 2,
    ready: ready,
    /* v6.8.7.5 Gate 5 — how many host calls are still in flight, so the acceptance driver can tell the page has settled. */
    pending: function(){ return pending.size; },
    invokeModel: function(o){ return call('model.invoke', o); },
    invokeTool: function(o){ return call('tool.invoke', o); },
    readFile: function(o){ return call('file.read', o); },
    state: Object.freeze({ read: function(){ return call('state.read', {}); }, write: function(v){ return call('state.write', { value: v }); } })
  });
  Object.defineProperty(window, 'locai', { value: api, writable: false, configurable: false });
})();`;

export const RUNTIME_GUEST_SHIM = `<script data-locai-runtime="2">${RUNTIME_GUEST_JS}</script>`;
