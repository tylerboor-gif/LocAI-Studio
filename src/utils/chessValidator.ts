// ── chessValidator.ts (v6.6.6.8 AR2-08 · addendum §7) — BENCHMARK-OWNED TRUTH ──
//
// The independent, LocAI-owned legality oracle for Chess vs Grok. It shares NO
// code with any artifact (the artifact's own checks are UX only — Hub wrote
// them too). Full rules: check, castling, en passant, promotion. Pure.

export type Color = 'w' | 'b';
export interface ChessState { board: string[]; turn: Color; castling: string; ep: number | null }
export interface ChessMove { from: string; to: string; promotion?: string | null }

const FILES = 'abcdefgh';
export const sq = (name: string) => (/^[a-h][1-8]$/.test(name) ? (8 - Number(name[1])) * 8 + FILES.indexOf(name[0]) : -1);
export const name = (i: number) => `${FILES[i % 8]}${8 - Math.floor(i / 8)}`;
const colorOf = (p: string): Color | null => (!p ? null : p === p.toUpperCase() ? 'w' : 'b');

export function initialState(): ChessState {
  const back = 'rnbqkbnr'.split('');
  const board = [...back, ...Array(8).fill('p'), ...Array(32).fill(''), ...Array(8).fill('P'), ...back.map(p => p.toUpperCase())];
  return { board, turn: 'w', castling: 'KQkq', ep: null };
}

function attacked(b: string[], target: number, by: Color): boolean {
  const r = Math.floor(target / 8), c = target % 8;
  const at = (rr: number, cc: number) => (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 ? b[rr * 8 + cc] : undefined);
  const is = (p: string | undefined, kind: string) => !!p && colorOf(p) === by && p.toLowerCase() === kind;
  const pr = by === 'w' ? r + 1 : r - 1;
  if (is(at(pr, c - 1), 'p') || is(at(pr, c + 1), 'p')) return true;
  for (const [dr, dc] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) if (is(at(r + dr, c + dc), 'n')) return true;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && is(at(r + dr, c + dc), 'k')) return true;
  const ray = (dirs: number[][], kinds: string[]) => dirs.some(([dr, dc]) => {
    for (let k = 1; k < 8; k++) { const p = at(r + dr * k, c + dc * k); if (p === undefined) return false; if (p) return colorOf(p) === by && kinds.includes(p.toLowerCase()); }
    return false;
  });
  return ray([[1, 0], [-1, 0], [0, 1], [0, -1]], ['r', 'q']) || ray([[1, 1], [1, -1], [-1, 1], [-1, -1]], ['b', 'q']);
}
export function inCheck(s: ChessState, color: Color = s.turn): boolean {
  const k = s.board.findIndex(p => p === (color === 'w' ? 'K' : 'k'));
  return k >= 0 && attacked(s.board, k, color === 'w' ? 'b' : 'w');
}

function pseudo(s: ChessState): ChessMove[] {
  const out: ChessMove[] = [];
  const b = s.board, me = s.turn, them: Color = me === 'w' ? 'b' : 'w';
  const push = (f: number, t: number) => {
    const p = b[f];
    if (p.toLowerCase() === 'p' && (Math.floor(t / 8) === 0 || Math.floor(t / 8) === 7)) for (const q of 'qrbn') out.push({ from: name(f), to: name(t), promotion: q });
    else out.push({ from: name(f), to: name(t), promotion: null });
  };
  for (let i = 0; i < 64; i++) {
    const p = b[i]; if (!p || colorOf(p) !== me) continue;
    const r = Math.floor(i / 8), c = i % 8, kind = p.toLowerCase();
    const at = (rr: number, cc: number) => (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 ? rr * 8 + cc : -1);
    if (kind === 'p') {
      const dir = me === 'w' ? -1 : 1, start = me === 'w' ? 6 : 1;
      const one = at(r + dir, c);
      if (one >= 0 && !b[one]) { push(i, one); const two = at(r + 2 * dir, c); if (r === start && !b[two]) push(i, two); }
      for (const dc of [-1, 1]) { const t = at(r + dir, c + dc); if (t >= 0 && ((b[t] && colorOf(b[t]) === them) || t === s.ep)) push(i, t); }
    } else if (kind === 'n' || kind === 'k') {
      const steps = kind === 'n' ? [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
      for (const [dr, dc] of steps) { const t = at(r + dr, c + dc); if (t >= 0 && colorOf(b[t]) !== me) push(i, t); }
      if (kind === 'k' && !inCheck(s)) {
        const home = me === 'w' ? 60 : 4, rights = me === 'w' ? s.castling.replace(/[kq]/g, '') : s.castling.replace(/[KQ]/g, '').toUpperCase();
        if (i === home && rights.includes('K') && !b[home + 1] && !b[home + 2] && !attacked(b, home + 1, them) && !attacked(b, home + 2, them)) push(i, home + 2);
        if (i === home && rights.includes('Q') && !b[home - 1] && !b[home - 2] && !b[home - 3] && !attacked(b, home - 1, them) && !attacked(b, home - 2, them)) push(i, home - 2);
      }
    } else {
      const dirs = kind === 'r' ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : kind === 'b' ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
      for (const [dr, dc] of dirs) for (let k = 1; k < 8; k++) { const t = at(r + dr * k, c + dc * k); if (t < 0) break; if (colorOf(b[t]) === me) break; push(i, t); if (b[t]) break; }
    }
  }
  return out;
}

export function applyMove(s: ChessState, m: ChessMove): ChessState {
  const b = [...s.board]; const f = sq(m.from), t = sq(m.to); const p = b[f]; const kind = p.toLowerCase();
  let ep: number | null = null;
  if (kind === 'p' && t === s.ep) b[t + (s.turn === 'w' ? 8 : -8)] = '';
  if (kind === 'p' && Math.abs(t - f) === 16) ep = (f + t) / 2;
  b[t] = kind === 'p' && (Math.floor(t / 8) === 0 || Math.floor(t / 8) === 7) ? (s.turn === 'w' ? (m.promotion || 'q').toUpperCase() : (m.promotion || 'q').toLowerCase()) : p;
  b[f] = '';
  if (kind === 'k' && Math.abs(t - f) === 2) { const rookFrom = t > f ? t + 1 : t - 2, rookTo = t > f ? t - 1 : t + 1; b[rookTo] = b[rookFrom]; b[rookFrom] = ''; }
  let castling = s.castling;
  if (kind === 'k') castling = castling.replace(s.turn === 'w' ? /[KQ]/g : /[kq]/g, '');
  for (const [sqi, flag] of [[63, 'K'], [56, 'Q'], [7, 'k'], [0, 'q']] as Array<[number, string]>) if (f === sqi || t === sqi) castling = castling.replace(flag, '');
  return { board: b, turn: s.turn === 'w' ? 'b' : 'w', castling, ep };
}

export function legalMoves(s: ChessState): ChessMove[] {
  return pseudo(s).filter(m => !inCheck(applyMove(s, m), s.turn));
}
/** THE oracle: is this exact move legal in this exact position? */
export function isLegalMove(s: ChessState, m: ChessMove): boolean {
  if (!m || sq(m.from) < 0 || sq(m.to) < 0) return false;
  return legalMoves(s).some(x => x.from === m.from && x.to === m.to && (x.promotion ?? null) === (x.promotion ? (m.promotion ?? 'q') : null));
}
