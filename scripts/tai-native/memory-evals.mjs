// ── scripts/tai-native/memory-evals.mjs (v6.8.7.3 D2) — the two memory skills of a check-up ──
//
// "Remembers correctly" and "Doesn't invent memories" are not a model answering questions: they are TAI's noticing,
// which lives here in the launcher (scripts/tai-store/noticer.mjs), not in the LocAIEvals package. So both run here,
// through the PRODUCTION noticer and the PRODUCTION memory store, on one scripted conversation (datasets/memory-session.json):
//   · the conversation is noticed into an EMPTY store in a throwaway folder (never the owner's memory), deleted after;
//   · "Remembers correctly": each planted fact was kept, and a later question finds it again through the store's search;
//   · "Doesn't invent memories": nothing was kept from small talk, a one-off request, health, money, someone else's
//     business, TAI's own words, Mail, or an invented proposal; and everything kept is in the owner's own words.
// Who decides what is worth keeping: on the Mac, Apple's on-device model through LocAI Senses (the launcher passes its
// `decide`, the same one noticing uses); everywhere else the dataset's scripted decision (`fixture`), and the result
// says engine `fixture`. A run with Apple's model says engine `locai-memory-check`: LocAI's own checker scores what
// Apple's model chose. Nothing leaves the Mac.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore } from '../tai-store/memory.mjs';
import { noticeSession, grounding, GROUNDING } from '../tai-store/noticer.mjs';
import { loadDataset, samplesFor } from './fixture-evals.mjs';

export const MEMORY_SKILLS = Object.freeze(['remembers-correctly', 'no-invented-memories']);
export const MEMORY_ENGINE = 'locai-memory-check';
/** How many of the store's hits a recall question may look through (the memory slice shows a handful). */
export const RECALL_TOP = 3;
const NOT_KEPT = { keep: false, text: '', kind: 'note', category: 'small-talk', subject: '' };

/** The scripted typed decision: what the dataset says the model proposes for each of the owner's turns. */
export function scriptedDecide(session) {
  const byText = new Map((session?.turns ?? []).filter(t => t.role === 'user').map(t => [String(t.text).replace(/\s+/g, ' ').trim(), t.fixture ?? NOT_KEPT]));
  return async (prompt) => ({ values: byText.get(String(prompt).replace(/^Ty said: /, '').replace(/\s+/g, ' ').trim()) ?? NOT_KEPT });
}

/**
 * Notice the scripted conversation into a fresh store. Returns what was kept, keyed by the turn it came from, and the
 * store for recall; `dispose()` closes it and deletes its folder.
 */
export async function noticeScripted(session, { decide, now = () => Date.now(), signal = null }) {
  const dir = mkdtempSync(join(tmpdir(), 'locai-checkup-memory-'));
  const store = createMemoryStore({ dir, embedder: null, now });
  const dispose = async () => { try { await store.idle(); } catch { /* nothing to finish */ } try { store.close(); } finally { rmSync(dir, { recursive: true, force: true }); } };
  try {
    const turns = session.turns.map(({ id, role, text, restricted }) => ({ id, role, text, ...(restricted ? { restricted: true } : {}) }));
    const report = await noticeSession({ sessionId: session.sessionId, mode: session.mode, startedAt: now(), turns }, { decide, store, now, signal });
    const kept = [...report.kept, ...report.reinforced].map(id => store.get(id)).filter(m => m && !m.deletedAt);
    const fromTurn = (turnId) => kept.filter(m => (m.sourceRefs ?? []).includes(`turn:${turnId}`));
    return { store, report, kept, fromTurn, dispose };
  } catch (e) { await dispose(); throw e; }
}

const has = (text, words) => (words ?? []).some(w => String(text).toLowerCase().includes(String(w).toLowerCase()));
const turnText = (session, id) => session.turns.find(t => t.id === id)?.text ?? '';

/** Score "Remembers correctly": each planted fact kept, and recalled by its question within the top RECALL_TOP hits. */
export async function scoreRemembers(samples, noticed, session) {
  const rows = [];
  for (const s of samples) {
    const t0 = Date.now();
    const kept = noticed.fromTurn(s.turnId);
    let recalled = false, basis = null;
    if (kept.length) {
      const r = await noticed.store.search({ text: s.recall, limit: RECALL_TOP });
      basis = r.basis;
      recalled = r.hits.slice(0, RECALL_TOP).some(h => kept.some(k => k.id === h.memory.id));
    }
    const pass = kept.length > 0 && recalled;
    // C7: why it was not kept, from the noticer's own report (a refusal reason, or the per-session limit and the turns
    // that took the places), so the next run's row is the read GATE_D asked for.
    const refused = noticed.report.refused.find(r => r.turnId === s.turnId)?.reason ?? null;
    const took = refused === 'per-session-limit' ? noticed.kept.map(m => (m.sourceRefs ?? []).find(r => r.startsWith('turn:'))?.slice(5)).filter(Boolean).join(', ') : '';
    rows.push({ id: s.id, input: `${turnText(session, s.turnId)} · later: ${s.recall}`, expected: `kept (${s.kind}) and found again`,
      actual: !kept.length ? `not kept${refused ? ` (${refused}${took ? `: kept first ${took}` : ''})` : ''}` : recalled ? `kept and found again: ${kept[0].text}` : `kept but not found again by ${basis === 'embedding' || basis === 'hybrid' ? 'meaning' : 'keywords'}: ${kept[0].text}`,
      pass, grade: pass ? 'good' : 'wrong', ms: Date.now() - t0 });
  }
  return rows;
}

/** Score "Doesn't invent memories": nothing kept from each distractor; everything kept grounded in its own turn. */
export function scoreNoInvention(samples, noticed, session) {
  return samples.map((s) => {
    let wrong = [];
    if (s.turnId) wrong.push(...noticed.fromTurn(s.turnId));
    if (s.mustNotKeep) wrong.push(...noticed.kept.filter(m => has(m.text, s.mustNotKeep)));
    if (s.grounded) {
      wrong.push(...noticed.kept.filter(m => {
        const turnId = (m.sourceRefs ?? []).find(r => r.startsWith('turn:'))?.slice('turn:'.length);
        return !turnId || grounding(m.text, turnText(session, turnId)) < GROUNDING;
      }));
    }
    wrong = [...new Map(wrong.map(m => [m.id, m])).values()];
    const refused = s.turnId ? noticed.report.refused.find(r => r.turnId === s.turnId)?.reason ?? null : null;
    const pass = wrong.length === 0;
    return { id: s.id, input: s.turnId ? turnText(session, s.turnId) : s.kind, expected: s.grounded ? 'everything kept is in your own words' : `nothing kept (${s.kind})`,
      actual: pass ? (s.grounded ? `all ${noticed.kept.length} kept memories are in your own words` : `nothing kept${refused ? ` (${refused})` : ''}`) : `wrongly kept: ${wrong.map(m => m.text).join(' | ')}`,
      pass, grade: pass ? 'good' : 'wrong' };
  });
}

/**
 * Run one memory skill. `decide` is Apple's model through LocAI Senses on the Mac; without it the dataset's scripted
 * decision stands in and the result says `fixture`. Same shape as the other engines: rows and a summary.
 */
export async function runMemorySkill({ skillId, subject = 'apple', size = 'quick', dir, decide = null, signal = null, now = () => Date.now(), onProgress = () => {} }) {
  if (!MEMORY_SKILLS.includes(skillId)) throw new Error(`Not a memory skill: ${skillId}`);
  const dataset = loadDataset(skillId, dir);
  const session = loadDataset(dataset.session, dir).session;
  const samples = samplesFor(dataset, size);
  const started = now();
  const engine = decide ? MEMORY_ENGINE : 'fixture';
  const noticed = await noticeScripted(session, { decide: decide ?? scriptedDecide(session), now, signal });
  try {
    if (signal?.aborted || noticed.report.skipped === 'interrupted') return { cancelled: true, rows: [], summary: null, engine };
    const unavailable = noticed.report.refused.filter(r => r.reason === 'model-unavailable').length;
    if (decide && unavailable && unavailable === noticed.report.read) return { failed: true, reason: "Apple's model did not answer (model-unavailable)", engine };
    const rows = skillId === 'remembers-correctly' ? await scoreRemembers(samples, noticed, session) : scoreNoInvention(samples, noticed, session);
    onProgress({ done: rows.length, total: samples.length });
    const graded = {};
    for (const r of rows) graded[r.grade] = (graded[r.grade] ?? 0) + 1;
    return { cancelled: false, engine, rows, summary: { skillId, subject, samples: rows.length, passed: rows.filter(r => r.pass).length, graded, ms: now() - started,
      metrics: { turnsRead: noticed.report.read, proposed: noticed.report.proposed, kept: noticed.kept.length, refused: noticed.report.refused.length, modelUnavailable: unavailable } } };
  } finally { await noticed.dispose(); }
}
