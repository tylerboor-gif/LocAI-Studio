/** v6.8.8.9 session 2, Gate G2 — the check-up skill "Uses her tools" (`uses-her-tools`), run in the launcher.
 *
 *  Why: no skill of the check-up tested choosing a tool or a Mac command, while that is what the deep seat now does. The
 *  cases are the probe's own (scripts/probe/probes/replay-readers-lib.mjs): the short list's 18 (twelve replay sentences
 *  and six made-up Mac commands) and the Mac-history list's (made-up Mac commands after a made-up history, two of them
 *  after a command that was not done), asked with the app's short list and judged by the same judge (`macRight`): an act is
 *  right when it is the sentence's act, and a command only when it names the right command.
 *
 *  Subjects: Qwen (free; through the launcher's own loopback route to the local worker) in every size, and Apple's
 *  private cloud in a Full check-up only (each case one call of its allowance, counted in the plan line before it starts;
 *  purpose `checkup`). Rows carry the case's id, his sentence (made up), the act wanted and the act read. */
import { appCode, pccToolLists, PCC_TOOLS_SET, MAC_SENTENCES, MAC_HISTORY_SENTENCES, DESK_DOC_SENTENCES, historyOf, contextsFor, macRight, macWrongWhy, qwenRead, pccRead } from '../probe/probes/replay-readers-lib.mjs';
import { loadReplayScript } from '../probe/probes/replay.mjs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TOOLS_SKILL = 'uses-her-tools';
const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
/** The cases in order, each with what it is asked with: `short` (the short list) or `history` (its made-up history). */
export function toolCases(script) {
  const contexts = contextsFor(script);
  const short = [...PCC_TOOLS_SET.map(id => contexts.find(c => c.turn.id === id)).filter(Boolean),
    ...MAC_SENTENCES.map((t, i) => ({ turn: t, before: MAC_SENTENCES.slice(0, i).map(x => ({ said: x.text, reply: '' })) }))].map(c => ({ ...c, list: 'short-mac' }));
  const history = MAC_HISTORY_SENTENCES.map(t => ({ turn: t, before: [], history: historyOf(t), list: 'mac-history' }));
  // v6.8.8.10 s4 (Gate C2): the desk and document sentences, each on its own (no conversation before it), on the desk-doc list.
  const deskDoc = DESK_DOC_SENTENCES.map(t => ({ turn: t, before: [], list: 'desk-doc' }));
  return [...short, ...history, ...deskDoc];
}
/** One judged row for the check-up's results. Pure. */
export const toolRow = (c, r) => ({ id: String(c.turn.id), input: String(c.turn.text).slice(0, 300), expected: c.turn.mac ? `${c.turn.act}: ${c.turn.mac.kind}` : c.turn.use ? `${c.turn.use.tool}: ${c.turn.use.kind}` : c.turn.act,
  // v6.8.8.10 s2 (B1): a wrong row says why in `actual` (macWrongWhy: the first difference, the values compared).
  actual: r.ok ? `${r.act === 'command' && r.mac ? `command: ${r.mac.kind}` : r.act}${macRight(c.turn, r) ? '' : ` (${macWrongWhy(c.turn, r) ?? 'wrong'})`}` : `not answered (${r.code})`, pass: !!r.ok && macRight(c.turn, r), ms: r.ms ?? null, ...(r.ok ? {} : { grade: 'not-run' }) });

/** Run the skill for one subject. `fetchImpl` reaches the launcher (its own loopback routes). */
export async function runToolsSkill({ subject, signal = null, now = () => Date.now(), onProgress = () => {}, fetchImpl, root = ROOT, app = null, today = null }) {
  if (subject !== 'qwen' && subject !== 'pcc') return { notRun: true, reason: `${TOOLS_SKILL} asks Qwen or the private cloud only` };
  const m = app ?? await appCode(root), lists = pccToolLists(m), started = now();
  const day = today ?? new Date(now()).toISOString().slice(0, 10), ctx = { fetchImpl, purpose: 'checkup' };
  const rows = [];
  for (const c of toolCases(loadReplayScript(root))) {
    if (signal?.aborted) return { cancelled: true, rows: [], summary: null, engine: 'launcher' };
    const list = lists.find(l => l.key === c.list);
    const r = subject === 'qwen' ? await qwenRead(ctx, m, c, day, list) : await pccRead(ctx, m, c, day, list);
    rows.push(toolRow(c, r)); onProgress({ done: rows.length });
    // Three failures before any answer: the subject is not there (not run, never "wrong").
    if (rows.length >= 3 && rows.every(x => x.grade === 'not-run')) return { notRun: true, reason: subject === 'qwen' ? 'Qwen did not answer (is she installed and able to start?)' : "Apple's private cloud did not answer", engine: 'launcher' };
  }
  return { cancelled: false, engine: 'launcher', rows, summary: { skillId: TOOLS_SKILL, subject, samples: rows.length, passed: rows.filter(r => r.pass).length, graded: rows.length, ms: now() - started } };
}
