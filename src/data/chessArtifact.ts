// ── data/chessArtifact.ts (v6.6.6.8 AR2-08) — REFERENCE Chess vs Grok artifact ──
//
// Proof #1 of two (addendum §6): a known-good Runtime II artifact for the
// permanent $0 bridge canary. It is written exactly as a Hub-built artifact
// must be (window.locai + locai.runtime.json + locaiSelfTest). Its own legality
// check is UX ONLY and deliberately simpler (no castling / en passant); the
// benchmark oracle is utils/chessValidator.ts, which shares no code with this.
// Proof #2 is the owner smoke: the Hub BUILDS its own Chess artifact.

const RUNTIME_JSON = JSON.stringify({
  capabilities: ['state.read', 'state.write', 'model.invoke'],
  'model.invoke': { models: ['grok-4.7'], maxCallsPerSession: 40, maxSpendUsd: 0.5, maxOutputTokens: 120, structuredOutput: true, purpose: "Ask Grok for Black's next move." },
}, null, 2);

const CHESS_JS = `(function(){
  var FILES = 'abcdefgh', S = null, MODEL = 'grok-4.7';
  var SCHEMA = { type: 'object', required: ['from', 'to'], additionalProperties: false,
    properties: { from: { type: 'string', pattern: '^[a-h][1-8]$' }, to: { type: 'string', pattern: '^[a-h][1-8]$' }, promotion: { type: ['string', 'null'] } } };
  function fresh(){ var b = 'rnbqkbnr'.split('').concat(Array(8).fill('p'), Array(32).fill(''), Array(8).fill('P'), 'RNBQKBNR'.split('')); return { board: b, turn: 'w', history: [] }; }
  function idx(s){ return (8 - Number(s[1])) * 8 + FILES.indexOf(s[0]); }
  function white(p){ return p && p === p.toUpperCase(); }
  function mine(p, t){ return p && (t === 'w' ? white(p) : !white(p)); }
  /* UX-level legality only: piece movement, clear paths, own king not left in check. */
  function reach(b, f, t, turn){
    var p = b[f]; if (!mine(p, turn) || mine(b[t], turn)) return false;
    var fr = Math.floor(f / 8), fc = f % 8, tr = Math.floor(t / 8), tc = t % 8, dr = tr - fr, dc = tc - fc, k = p.toLowerCase();
    function clear(){ var sr = Math.sign(dr), sc = Math.sign(dc), n = Math.max(Math.abs(dr), Math.abs(dc)); for (var i = 1; i < n; i++) if (b[(fr + sr * i) * 8 + fc + sc * i]) return false; return true; }
    if (k === 'p') { var d = turn === 'w' ? -1 : 1, start = turn === 'w' ? 6 : 1;
      if (dc === 0 && dr === d && !b[t]) return true;
      if (dc === 0 && dr === 2 * d && fr === start && !b[t] && !b[f + 8 * d]) return true;
      return Math.abs(dc) === 1 && dr === d && !!b[t]; }
    if (k === 'n') return (Math.abs(dr) === 1 && Math.abs(dc) === 2) || (Math.abs(dr) === 2 && Math.abs(dc) === 1);
    if (k === 'k') return Math.max(Math.abs(dr), Math.abs(dc)) === 1;
    if (k === 'r') return (dr === 0 || dc === 0) && clear();
    if (k === 'b') return Math.abs(dr) === Math.abs(dc) && clear();
    if (k === 'q') return (dr === 0 || dc === 0 || Math.abs(dr) === Math.abs(dc)) && clear();
    return false;
  }
  function kingSafe(b, turn){ var k = b.indexOf(turn === 'w' ? 'K' : 'k'); var o = turn === 'w' ? 'b' : 'w';
    for (var i = 0; i < 64; i++) if (mine(b[i], o) && reach(b, i, k, o)) return false; return true; }
  function legal(st, from, to){ if (!/^[a-h][1-8]$/.test(from || '') || !/^[a-h][1-8]$/.test(to || '')) return false;
    var f = idx(from), t = idx(to); if (!reach(st.board, f, t, st.turn)) return false;
    var b = st.board.slice(); b[t] = b[f]; b[f] = ''; return kingSafe(b, st.turn); }
  function apply(m){ var f = idx(m.from), t = idx(m.to), p = S.board[f];
    if (p.toLowerCase() === 'p' && (t < 8 || t > 55)) p = S.turn === 'w' ? (m.promotion || 'q').toUpperCase() : (m.promotion || 'q').toLowerCase();
    S.board[t] = p; S.board[f] = ''; S.history.push(m.from + m.to); S.turn = S.turn === 'w' ? 'b' : 'w'; }
  function el(id){ return document.getElementById(id); }
  function status(t){ var s = el('status'); if (s) s.textContent = t; }
  function render(){ var out = ''; for (var r = 0; r < 8; r++) { for (var c = 0; c < 8; c++) out += (S.board[r * 8 + c] || '.') + ' '; out += '\\n'; }
    var b = el('board'); if (b) b.textContent = out; var h = el('history'); if (h) h.textContent = S.history.join(' '); }
  function describe(){ var rows = []; for (var r = 0; r < 8; r++) { var row = ''; for (var c = 0; c < 8; c++) row += S.board[r * 8 + c] || '.'; rows.push((8 - r) + ' ' + row); }
    return 'You play Black in a chess game. Uppercase = White, lowercase = Black, "." = empty. Board (rank 8 first):\\n' + rows.join('\\n') + '\\n  abcdefgh\\nMoves so far: ' + (S.history.join(' ') || '(none)') + '.\\nReply with ONLY JSON {"from":"e7","to":"e5","promotion":null} for Black\\'s next legal move.'; }
  /* ONE load per page: a second concurrent load must not reset a game that moved meanwhile. */
  var loading = null;
  function load(){ return loading || (loading = (async function(){ await window.locai.ready; var v = await window.locai.state.read(); S = v && v.board ? v : fresh(); render(); status(v ? 'Game restored for this revision.' : 'New game — this revision starts with fresh state.'); return S; })()); }
  async function save(){ await window.locai.state.write(S); }
  async function ownerMove(from, to){ if (S.turn !== 'w' || !legal(S, from, to)) { status('That move is not legal here.'); return { ok: false }; } apply({ from: from, to: to }); await save(); render(); return { ok: true }; }
  async function askGrok(){
    try {
      status('Asking Grok through LocAI…');
      var r = await window.locai.invokeModel({ model: MODEL, prompt: describe(), schema: SCHEMA, maxOutputTokens: 120 });
      var m = r.json;
      if (!legal(S, m.from, m.to)) { status('Grok proposed ' + m.from + m.to + ', which is not legal here. The board is unchanged.'); return { ok: false, illegal: m }; }
      apply(m); await save(); render(); status('Grok played ' + m.from + m.to + '.'); return { ok: true, move: m };
    } catch (e) { status('Blocked: ' + (e.code || 'error') + ' — ' + e.message); return { ok: false, code: e.code }; }
  }
  window.chessGame = { load: load, ownerMove: ownerMove, askGrok: askGrok, snapshot: function(){ return JSON.parse(JSON.stringify(S)); } };
  window.locaiSelfTest = async function(){ await load(); await ownerMove('e2', 'e4'); var reply = await askGrok(); return { exercised: ['state.read', 'state.write', 'model.invoke'], reply: reply }; };
  /* A normal FORM SUBMIT path — exactly what Hub-built artifacts write. The sandbox allows the
     submit event; preventDefault keeps it local (CSP form-action 'none' blocks native submission). */
  var form = el('move-form');
  if (form) form.addEventListener('submit', async function(e){ e.preventDefault(); var r = await ownerMove(el('from').value.trim(), el('to').value.trim()); if (r.ok) await askGrok(); });
  if (window.locai) window.locai.ready.then(load);
})();`;

const INDEX_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Chess vs Grok</title><link rel="stylesheet" href="styles.css"></head>
<body>
  <h1>Chess vs Grok</h1>
  <p class="note">You play White. After your move, this artifact asks Grok for Black's move through the LocAI host (your permission, your spend ceiling). Each revision starts with a fresh game.</p>
  <pre id="board" aria-label="Board"></pre>
  <p>Moves: <span id="history"></span></p>
  <form id="move-form"><label>From <input id="from" name="from" size="3" value="e2"></label> <label>To <input id="to" name="to" size="3" value="e4"></label> <button id="go" type="submit">Move</button></form>
  <p id="status" role="status"></p>
  <script src="chess.js"></script>
</body></html>`;

const STYLES = `body{font:15px system-ui,sans-serif;margin:16px;color:#222}pre{font:18px/1.4 ui-monospace,monospace;background:#f4f1ea;padding:10px;border-radius:8px;display:inline-block}.note{max-width:560px;color:#555}#status{font-weight:600}`;

export const CHESS_ARTIFACT_FILES: ReadonlyArray<{ name: string; text: string }> = [
  { name: 'index.html', text: INDEX_HTML },
  { name: 'chess.js', text: CHESS_JS },
  { name: 'styles.css', text: STYLES },
  { name: 'locai.runtime.json', text: RUNTIME_JSON },
];
