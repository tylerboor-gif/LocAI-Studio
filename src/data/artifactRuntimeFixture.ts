// ── artifactRuntimeFixture.ts (v6.6.6.4 Gate N) — THE TINY STATEFUL WEBSITE ──
//
// Three files, no framework, no network. Its only persistence is the declared
// Artifact Runtime bridge (`window.locaiArtifact.request('state.read' | 'state.write')`),
// so it proves the owner-smoke loop: open → interact → close → reopen the same
// revision → state restored; a NEW revision starts clean.
// Used by the deterministic Gate N suite and mirrored by the Hub preset below.

export const RUNTIME_FIXTURE_FILES: Array<{ name: string; text: string }> = [
  { name: 'index.html', text: `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Runtime II smoke</title><link rel="stylesheet" href="styles.css"></head>
<body>
  <main class="card">
    <h1>Runtime II smoke</h1>
    <p class="status" id="status">Loading saved state…</p>
    <div class="row"><button id="dec" type="button">−</button><output id="count">0</output><button id="inc" type="button">+</button></div>
    <label>Note <input id="note" placeholder="Type something, then close and reopen"></label>
    <button id="theme" type="button">Toggle theme</button>
  </main>
  <script src="app.js"></script>
</body></html>` },
  { name: 'styles.css', text: `body{font-family:system-ui,sans-serif;margin:0;padding:24px;background:#f4f4f5;color:#111}
body.dark{background:#111;color:#f4f4f5}
.card{max-width:420px;margin:auto;display:grid;gap:12px}
.row{display:flex;gap:12px;align-items:center}
output{font-size:28px;min-width:3ch;text-align:center}
button{padding:6px 12px}` },
  { name: 'app.js', text: `(function(){
  var state = { count: 0, note: '', dark: false };
  var $ = function(id){ return document.getElementById(id); };
  function render(){ $('count').textContent = String(state.count); $('note').value = state.note; document.body.classList.toggle('dark', state.dark); }
  function save(){ return window.locaiArtifact.request('state.write', { value: state }).then(function(){ $('status').textContent = 'Saved for this revision.'; }); }
  window.locaiArtifact.request('state.read').then(function(saved){
    if (saved && typeof saved === 'object') state = Object.assign(state, saved);
    $('status').textContent = saved ? 'Restored this revision\\'s saved state.' : 'New revision: starting clean.';
    render();
  }).catch(function(e){ $('status').textContent = 'State unavailable: ' + e.message; render(); });
  $('inc').onclick = function(){ state.count++; render(); save(); };
  $('dec').onclick = function(){ state.count--; render(); save(); };
  $('note').oninput = function(e){ state.note = e.target.value; save(); };
  $('theme').onclick = function(){ state.dark = !state.dark; render(); save(); };
})();` },
];
